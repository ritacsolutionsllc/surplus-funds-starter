import asyncio
import hashlib
import hmac
import io
import logging
import os
import re
from datetime import datetime, timezone
from typing import Any

import pdfplumber
from dotenv import load_dotenv
from playwright.async_api import async_playwright
from supabase import Client, create_client

load_dotenv()

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(levelname)s] %(message)s",
)
logger = logging.getLogger("surplus-worker")


def get_env(name: str) -> str:
    value = os.getenv(name)
    if not value:
        raise RuntimeError(f"Missing required environment variable: {name}")
    return value


def compute_sha256(content: bytes) -> str:
    return hashlib.sha256(content).hexdigest()


def compute_record_hash(secret: str, state_code: str, county_name: str, case_number: str) -> str:
    canonical = f"{state_code.upper()}|{county_name.strip().lower()}|{case_number.strip().upper()}"
    return hmac.new(secret.encode("utf-8"), canonical.encode("utf-8"), hashlib.sha256).hexdigest()


def parse_currency(value: str | None) -> float | None:
    if not value:
        return None
    cleaned = re.sub(r"[^0-9.]", "", value)
    if not cleaned:
        return None
    try:
        return round(float(cleaned), 2)
    except ValueError:
        return None


def extract_records_from_pdf(pdf_bytes: bytes, state_code: str, county_name: str) -> list[dict[str, Any]]:
    """Extract surplus fund rows from county PDF tables or structured text."""
    records: list[dict[str, Any]] = []
    with pdfplumber.open(io.BytesIO(pdf_bytes)) as pdf:
        for page in pdf.pages:
            tables = page.extract_tables() or []
            for table in tables:
                if len(table) < 2:
                    continue
                headers = [str(cell or "").strip().lower() for cell in table[0]]
                for row in table[1:]:
                    cells = [str(cell or "").strip() for cell in row]
                    if not any(cells):
                        continue
                    row_map = dict(zip(headers, cells))

                    case_number = (
                        row_map.get("case number")
                        or row_map.get("case #")
                        or row_map.get("docket")
                        or cells[0]
                    )
                    amount_raw = (
                        row_map.get("surplus")
                        or row_map.get("surplus amount")
                        or row_map.get("amount")
                        or (cells[-1] if cells else None)
                    )
                    amount = parse_currency(amount_raw)
                    if not case_number or amount is None or amount <= 0:
                        continue

                    owner_name = (
                        row_map.get("owner")
                        or row_map.get("owner name")
                        or row_map.get("defendant")
                        or "Unknown Owner"
                    )

                    records.append(
                        {
                            "state_code": state_code.upper(),
                            "county_name": county_name,
                            "case_number": case_number,
                            "parcel_id": row_map.get("parcel") or row_map.get("parcel id"),
                            "sale_date": row_map.get("sale date"),
                            "surplus_amount": amount,
                            "owner_name": owner_name,
                            "mailing_address": row_map.get("mailing address"),
                            "property_address": row_map.get("property address"),
                            "raw_metadata": row_map,
                        }
                    )
    return records


async def download_source_bytes(portal_url: str, source_type: str, timeout_ms: int) -> bytes:
    """Download PDF or portal content via Playwright."""
    async with async_playwright() as p:
        browser = await p.chromium.launch(headless=True)
        context = await browser.new_context(accept_downloads=True)
        page = await context.new_page()
        try:
            if source_type == "pdf":
                response = await page.request.get(portal_url, timeout=timeout_ms)
                if not response.ok:
                    raise RuntimeError(f"HTTP {response.status} fetching {portal_url}")
                return await response.body()

            await page.goto(portal_url, wait_until="networkidle", timeout=timeout_ms)
            pdf_link = page.locator("a[href$='.pdf']").first
            if await pdf_link.count() > 0:
                async with page.expect_download(timeout=timeout_ms) as download_info:
                    await pdf_link.click()
                download = await download_info.value
                path = await download.path()
                if path:
                    with open(path, "rb") as f:
                        return f.read()

            return (await page.content()).encode("utf-8")
        finally:
            await browser.close()


async def process_source(supabase: Client, source: dict[str, Any], hash_secret: str, timeout_ms: int) -> None:
    source_id = source["id"]
    state_code = source["state_code"]
    county_name = source["county_name"]
    portal_url = source["portal_url"]
    source_type = source["source_type"]

    logger.info("Checking %s (%s, %s)", portal_url, county_name, state_code)
    content = await download_source_bytes(portal_url, source_type, timeout_ms)
    digest = compute_sha256(content)

    if source.get("last_sha256") == digest:
        logger.info("No content change for %s (sha256=%s)", county_name, digest[:12])
        return

    records = extract_records_from_pdf(content, state_code, county_name) if source_type == "pdf" else []
    logger.info("Extracted %d records from %s", len(records), county_name)

    for rec in records:
        record_hash = compute_record_hash(
            hash_secret,
            rec["state_code"],
            rec["county_name"],
            rec["case_number"],
        )

        lead_res = (
            supabase.table("surplus_leads")
            .upsert(
                {
                    "county_source_id": source_id,
                    "record_hash": record_hash,
                    "state_code": rec["state_code"],
                    "county_name": rec["county_name"],
                    "case_number": rec["case_number"],
                    "parcel_id": rec["parcel_id"],
                    "surplus_amount": rec["surplus_amount"],
                    "status": "open",
                },
                on_conflict="record_hash",
            )
            .execute()
        )

        lead_rows = lead_res.data or []
        if not lead_rows:
            continue
        lead_id = lead_rows[0]["id"]

        supabase.table("surplus_lead_details").upsert(
            {
                "lead_id": lead_id,
                "owner_name": rec["owner_name"],
                "mailing_address": rec["mailing_address"],
                "property_address": rec["property_address"],
                "raw_metadata": rec["raw_metadata"],
            },
            on_conflict="lead_id",
        ).execute()

    supabase.table("county_sources").update(
        {
            "last_sha256": digest,
            "last_scraped_at": datetime.now(timezone.utc).isoformat(),
        }
    ).eq("id", source_id).execute()


async def main() -> None:
    supabase_url = get_env("SUPABASE_URL")
    supabase_key = get_env("SUPABASE_SERVICE_KEY")
    hash_secret = get_env("RECORD_HASH_SECRET")
    timeout_ms = int(os.getenv("SCRAPE_TIMEOUT_MS", "45000"))

    supabase = create_client(supabase_url, supabase_key)
    res = supabase.table("county_sources").select("*").eq("is_active", True).execute()
    sources = res.data or []

    logger.info("Found %d active county sources", len(sources))
    for source in sources:
        try:
            await process_source(supabase, source, hash_secret, timeout_ms)
        except Exception as exc:
            logger.exception("Failed processing source %s: %s", source.get("portal_url"), exc)


if __name__ == "__main__":
    asyncio.run(main())
