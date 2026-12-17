import { PDFDocument, StandardFonts, rgb } from "pdf-lib";

export interface StateSurplusRule {
  state_code: string;
  state_name: string;
  max_finder_fee_percent: number | null;
  waiting_period_days: number | null;
  statutory_citation: string | null;
}

export interface FeeCapCheckResult {
  allowed: boolean;
  requestedFeePercent: number;
  maxFeePercent: number | null;
  statutoryCitation: string | null;
  reason?: string;
}

export interface ClaimPacketInput {
  leadId: string;
  stateCode: string;
  countyName: string;
  caseNumber: string;
  parcelId: string | null;
  saleDate: string | null;
  surplusAmount: number;
  claimDeadline: string | null;
  ownerName: string;
  coOwnerName: string | null;
  mailingAddress: string | null;
  propertyAddress: string | null;
  proposedFeePercent: number;
  rule: StateSurplusRule | null;
}

const DEFAULT_MAX_FEE_CAPS: Record<string, { maxPercent: number; citation: string }> = {
  FL: { maxPercent: 12, citation: "Fla. Stat. § 45.033 / § 197.582" },
  CA: { maxPercent: 10, citation: "Cal. Civ. Code § 2924j / Rev. & Tax. Code § 4675" },
  TX: { maxPercent: 25, citation: "Tex. Prop. Code § 74.507" },
  GA: { maxPercent: 5, citation: "O.C.G.A. § 44-12-240" },
  NY: { maxPercent: 15, citation: "N.Y. Aband. Prop. Law § 1416" },
};

export function checkStateFeeCap(
  stateCode: string,
  proposedFeePercent: number,
  dbRule?: StateSurplusRule | null
): FeeCapCheckResult {
  if (!Number.isFinite(proposedFeePercent) || proposedFeePercent < 0 || proposedFeePercent > 100) {
    return {
      allowed: false,
      requestedFeePercent: proposedFeePercent,
      maxFeePercent: null,
      statutoryCitation: dbRule?.statutory_citation ?? null,
      reason: "Proposed fee percentage must be between 0 and 100.",
    };
  }

  const normalizedState = stateCode.trim().toUpperCase();
  const fallback = DEFAULT_MAX_FEE_CAPS[normalizedState];
  const maxFeePercent = dbRule?.max_finder_fee_percent ?? fallback?.maxPercent ?? null;
  const statutoryCitation = dbRule?.statutory_citation ?? fallback?.citation ?? null;

  if (maxFeePercent !== null && proposedFeePercent > maxFeePercent) {
    return {
      allowed: false,
      requestedFeePercent: proposedFeePercent,
      maxFeePercent,
      statutoryCitation,
      reason: `Proposed fee (${proposedFeePercent}%) exceeds ${normalizedState} statutory cap of ${maxFeePercent}%${
        statutoryCitation ? ` (${statutoryCitation})` : ""
      }.`,
    };
  }

  return {
    allowed: true,
    requestedFeePercent: proposedFeePercent,
    maxFeePercent,
    statutoryCitation,
  };
}

export async function generateClaimPacketPdf(input: ClaimPacketInput): Promise<Uint8Array> {
  const feeCheck = checkStateFeeCap(input.stateCode, input.proposedFeePercent, input.rule);
  if (!feeCheck.allowed) {
    throw new Error(feeCheck.reason ?? "State fee cap validation failed.");
  }

  const pdfDoc = await PDFDocument.create();
  const page = pdfDoc.addPage([612, 792]);
  const fontRegular = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const fontBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);

  const margin = 50;
  let y = 740;

  const drawText = (
    text: string,
    opts: { size?: number; bold?: boolean; color?: [number, number, number]; indent?: number } = {}
  ) => {
    const size = opts.size ?? 11;
    const font = opts.bold ? fontBold : fontRegular;
    const [r, g, b] = opts.color ?? [0.06, 0.09, 0.16];
    page.drawText(text, {
      x: margin + (opts.indent ?? 0),
      y,
      size,
      font,
      color: rgb(r, g, b),
    });
    y -= size + 7;
  };

  const drawDivider = () => {
    page.drawLine({
      start: { x: margin, y: y + 4 },
      end: { x: 612 - margin, y: y + 4 },
      thickness: 0.75,
      color: rgb(0.82, 0.85, 0.9),
    });
    y -= 12;
  };

  drawText("SURPLUS FUNDS CLAIM & AUTHORIZATION PACKET", { size: 16, bold: true });
  drawText(`Generated: ${new Date().toISOString().slice(0, 10)}  |  Lead ID: ${input.leadId}`, {
    size: 9,
    color: [0.39, 0.45, 0.55],
  });
  drawDivider();

  drawText("1. Case & Surplus Summary", { size: 13, bold: true });
  drawText(`Jurisdiction: ${input.countyName} County, ${input.stateCode.toUpperCase()}`);
  drawText(`Case / Docket Number: ${input.caseNumber}`);
  drawText(`Parcel ID: ${input.parcelId ?? "N/A"}`);
  drawText(`Sale Date: ${input.saleDate ?? "N/A"}`);
  drawText(`Claim Deadline: ${input.claimDeadline ?? "Verify with County Clerk / Treasurer"}`);
  drawText(
    `Estimated Surplus Amount: $${input.surplusAmount.toLocaleString("en-US", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })}`,
    { bold: true }
  );
  y -= 8;

  drawText("2. Claimant & Property Information", { size: 13, bold: true });
  drawText(`Primary Owner / Claimant: ${input.ownerName}`);
  if (input.coOwnerName) {
    drawText(`Co-Owner: ${input.coOwnerName}`);
  }
  drawText(`Property Address: ${input.propertyAddress ?? "On file with county"}`);
  drawText(`Last Known Mailing Address: ${input.mailingAddress ?? "On file with county"}`);
  y -= 8;

  drawText("3. Statutory Fee-Cap Compliance", { size: 13, bold: true });
  drawText(`Proposed Recovery Fee: ${input.proposedFeePercent.toFixed(2)}%`);
  drawText(
    `State Maximum Cap: ${
      feeCheck.maxFeePercent !== null ? `${feeCheck.maxFeePercent.toFixed(2)}%` : "No statutory cap recorded"
    }`
  );
  if (feeCheck.statutoryCitation) {
    drawText(`Statutory Reference: ${feeCheck.statutoryCitation}`);
  }
  drawText("Status: COMPLIANT WITH APPLICABLE STATE FEE CAP", {
    bold: true,
    color: [0.05, 0.45, 0.25],
  });
  y -= 12;

  drawDivider();
  drawText("4. Claimant Authorization & Signature", { size: 13, bold: true });
  drawText(
    "I hereby declare that I am the rightful claimant (or authorized heir/representative) for the"
  );
  drawText(
    "surplus funds identified above and authorize filing of the required claim documentation."
  );
  y -= 28;

  page.drawLine({
    start: { x: margin, y },
    end: { x: margin + 240, y },
    thickness: 0.75,
    color: rgb(0.2, 0.25, 0.33),
  });
  page.drawLine({
    start: { x: margin + 280, y },
    end: { x: margin + 450, y },
    thickness: 0.75,
    color: rgb(0.2, 0.25, 0.33),
  });
  y -= 14;
  page.drawText("Claimant Signature", { x: margin, y, size: 9, font: fontRegular });
  page.drawText("Date", { x: margin + 280, y, size: 9, font: fontRegular });

  return pdfDoc.save();
}
