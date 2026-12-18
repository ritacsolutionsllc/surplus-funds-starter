# Surplus Funds Scraper — Railway Deployment Prompt

## Service Overview
**Name:** `surplus-funds-scraper`
**Type:** Python background worker (async)
**Schedule:** Cron every 6 hours (configurable via `SCHEDULE_CRON`)
**Purpose:** Poll county surplus fund portals, download PDFs, extract leads, upsert to Supabase

---

## Dockerfile
```dockerfile
FROM python:3.11-slim

# Install system dependencies for Playwright/Chromium
RUN apt-get update && apt-get install -y \
    wget \
    gnupg \
    ca-certificates \
    libnss3 \
    libnspr4 \
    libatk1.0-0 \
    libatk-bridge2.0-0 \
    libcups2 \
    libdrm2 \
    libxkbcommon0 \
    libxcomposite1 \
    libxdamage1 \
    libxfixes3 \
    libxrandr2 \
    libgbm1 \
    libasound2 \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app

# Install Python dependencies
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

# Install Playwright Chromium
RUN playwright install chromium
RUN playwright install-deps chromium

# Copy worker code
COPY worker.py .

# Run worker
CMD ["python", "worker.py"]
```

---

## Railway Configuration

### Environment Variables (Required)
| Variable | Description | Example |
|----------|-------------|---------|
| `SUPABASE_URL` | Supabase project URL | `https://xxxxx.supabase.co` |
| `SUPABASE_SERVICE_KEY` | Service role key (bypasses RLS) | `eyJhbGciOiJIUzI1NiIs...` |
| `RECORD_HASH_SECRET` | 32-byte hex for HMAC record deduplication | `a1b2c3d4...` (64 hex chars) |
| `SCRAPE_TIMEOUT_MS` | Playwright timeout per source | `45000` |

### Environment Variables (Optional)
| Variable | Default | Description |
|----------|---------|-------------|
| `SCHEDULE_CRON` | `0 */6 * * *` | Cron schedule (every 6 hours) |
| `LOG_LEVEL` | `INFO` | `DEBUG`, `INFO`, `WARNING`, `ERROR` |
| `MAX_CONCURRENT_SOURCES` | `3` | Parallel browser instances |

---

## Supabase Schema Requirements

The worker expects these tables (created by migrations):

```sql
-- county_sources (source definitions)
CREATE TABLE county_sources (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  state_code TEXT NOT NULL,           -- 'FL', 'CA', 'TX'
  county_name TEXT NOT NULL,          -- 'Miami-Dade'
  portal_url TEXT NOT NULL,           -- 'https://www.miamidadeclerk.com/surplus.pdf'
  source_type TEXT NOT NULL DEFAULT 'pdf', -- 'pdf' or 'portal'
  is_active BOOLEAN DEFAULT true,
  frequency_hours INTEGER DEFAULT 6,
  last_sha256 TEXT,                   -- content hash for change detection
  last_scraped_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- surplus_leads (public lead data)
CREATE TABLE surplus_leads (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  county_source_id UUID REFERENCES county_sources(id),
  record_hash TEXT UNIQUE NOT NULL,   -- HMAC(state|county|case) for deduplication
  state_code TEXT NOT NULL,
  county_name TEXT NOT NULL,
  case_number TEXT NOT NULL,
  parcel_id TEXT,
  surplus_amount NUMERIC(12,2) NOT NULL,
  status TEXT DEFAULT 'open',         -- 'open', 'claimed', 'expired'
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- surplus_lead_details (PII - separate table for RLS)
CREATE TABLE surplus_lead_details (
  lead_id UUID PRIMARY KEY REFERENCES surplus_leads(id) ON DELETE CASCADE,
  owner_name TEXT,
  mailing_address TEXT,
  property_address TEXT,
  raw_metadata JSONB DEFAULT '{}'::jsonb,
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- scraper_runs (audit log)
CREATE TABLE scraper_runs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  source_id UUID REFERENCES county_sources(id),
  status TEXT NOT NULL,               -- 'running', 'success', 'failed', 'partial'
  records_found INTEGER DEFAULT 0,
  records_new INTEGER DEFAULT 0,
  records_updated INTEGER DEFAULT 0,
  error_message TEXT,
  started_at TIMESTAMPTZ DEFAULT NOW(),
  finished_at TIMESTAMPTZ
);
```

---

## County Source Examples (Insert via Supabase Dashboard)

```sql
-- Florida - Miami-Dade
INSERT INTO county_sources (state_code, county_name, portal_url, source_type, frequency_hours)
VALUES ('FL', 'Miami-Dade', 'https://www.miamidadeclerk.com/surplus.pdf', 'pdf', 6);

-- Florida - Broward
INSERT INTO county_sources (state_code, county_name, portal_url, source_type, frequency_hours)
VALUES ('FL', 'Broward', 'https://www.browardclerk.org/surplus.pdf', 'pdf', 6);

-- California - Los Angeles
INSERT INTO county_sources (state_code, county_name, portal_url, source_type, frequency_hours)
VALUES ('CA', 'Los Angeles', 'https://ttc.lacounty.gov/surplus-funds.pdf', 'pdf', 12);

-- Texas - Harris County
INSERT INTO county_sources (state_code, county_name, portal_url, source_type, frequency_hours)
VALUES ('TX', 'Harris', 'https://www.harriscountyclerk.org/surplus.pdf', 'pdf', 6);
```

---

## Deployment Steps

### 1. Create Railway Service
```bash
# In Railway dashboard:
# 1. New Service → Dockerfile
# 2. Connect GitHub repo: ritacsolutionsllc/surplus-funds-starter
# 3. Set Dockerfile path: scraper/Dockerfile
# 4. Set context: scraper/
```

### 2. Add Environment Variables
```
SUPABASE_URL=https://your-project.supabase.co
SUPABASE_SERVICE_KEY=your-service-role-key
RECORD_HASH_SECRET=your-32-byte-hex-secret
SCRAPE_TIMEOUT_MS=45000
SCHEDULE_CRON=0 */6 * * *
LOG_LEVEL=INFO
```

### 3. Add Cron Job (Railway)
```
Schedule: 0 */6 * * * (every 6 hours)
Command: python worker.py
```

Or use Railway's built-in cron:
```
railway cron add "0 */6 * * *" "python worker.py"
```

### 4. Verify Deployment
```bash
# Check logs
railway logs -f

# Manual trigger
railway run python worker.py
```

---

## Monitoring & Alerting

### Health Checks
- **Success**: Logs show "Found X active county sources" + "Extracted Y records from [county]"
- **Failure**: Logs show exception tracebacks
- **No-op**: "No content change for [county] (sha256=...)"

### Key Metrics to Watch
| Metric | Target |
|--------|--------|
| Scraper run duration | < 5 min per source |
| Records extracted per run | > 0 (varies by county) |
| SHA256 change detection | Working (logs "No content change") |
| HMAC deduplication | No duplicate `record_hash` errors |

### Railway Alerts
- Set up alert on `scraper_runs` table: `status = 'failed'` → Slack/email
- Alert if no runs in 24h (cron not firing)

---

## Troubleshooting

| Issue | Fix |
|-------|-----|
| `Playwright` browser not found | `playwright install chromium` in Dockerfile |
| `Timeout` fetching PDF | Increase `SCRAPE_TIMEOUT_MS` to 60000+ |
| `No records extracted` | County PDF structure changed → update `extract_records_from_pdf()` |
| `Duplicate record_hash` | HMAC working correctly (expected) |
| `Supabase RLS error` | Use `SUPABASE_SERVICE_KEY` (service role), not anon key |
| `Memory OOM` | Reduce `MAX_CONCURRENT_SOURCES` to 1-2 |

---

## Local Development

```bash
cd scraper
python -m venv venv
source venv/bin/activate
pip install -r requirements.txt
playwright install chromium
playwright install-deps chromium

# Set env vars
export SUPABASE_URL=...
export SUPABASE_SERVICE_KEY=...
export RECORD_HASH_SECRET=...

# Run once
python worker.py
```

---

## Scaling Notes
- **Single worker** handles ~50 county sources at 6-hour intervals
- **Parallelism**: `MAX_CONCURRENT_SOURCES=3` balances memory vs speed
- **Horizontal scale**: Deploy multiple worker replicas with different county subsets
- **State partitioning**: Split by state (FL worker, CA worker, TX worker)