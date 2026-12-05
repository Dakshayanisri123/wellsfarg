# SynthForge – Configurable Synthetic Data Generator

**Tagline:** *Design. Generate. Validate. Test.*  
Developed for the **Wells Fargo CodeITOn Hackathon 2026**.

SynthForge is a full-featured enterprise SaaS frontend for designing schemas, configuring entity relationships, injecting traceable anomalies, generating reproducible synthetic datasets, validating data quality, and exporting multi-format artifacts.

---

## Features & Lifecycle

`IMPORT SCHEMA → DEFINE RELATIONSHIPS → CONFIGURE RULES → INJECT ANOMALIES → GENERATE DATA → PREVIEW → VALIDATE → EXPORT`

1. **Dashboard (`/`)** – Workspace KPIs, interactive pipeline stepper, recent generation history with one-click Replay, and 4 quick-start scenario templates (**Relational ETL**, **Streaming Events**, **API Payloads**, **Web Forms**).
2. **Schema Studio (`/schema-studio`)** – Manual multi-entity schema builder supporting 12 data types (`Integer`, `Decimal`, `String`, `Boolean`, `Date`, `Timestamp`, `UUID`, `Email`, `URL`, `Enum`, `Array`, `Nested JSON object`), field reordering, constraints/keys, plus a real **JSON Schema** and **SQL DDL** importer with syntax diagnostics and downloadable samples.
3. **Relationship Builder (`/relationships`)** – Visual entity-relationship diagram (`CUSTOMERS → ACCOUNTS → TRANSACTIONS`), `1:1`, `1:N`, and `N:M` key linking, type-compatibility validation, and orphan-record warnings.
4. **Scenario Lab & Anomaly Control Center (`/scenario-lab`)** – 9 generation profiles, 5 statistical distributions (`Uniform`, `Normal`, `Weighted`, `Sequential`, `Skewed`), cross-field business rules, valid/defective percentage slider, 20 configurable defect & anomaly types, and Anomaly Ledger audit specification.
5. **Generation Studio (`/generation`)** – Deterministic seeded PRNG reproducibility, per-entity record count overrides, output format selection (`CSV`, `JSON`, `JSONL`, `SQL INSERT`, `XML`, `Parquet` backend-ready), and job replay.
6. **Data Preview (`/preview`)** – Multi-entity tabs, search, sorting, column/validity/anomaly filters, pagination, Before & After clean-vs-defective diff comparison, and clickable defective cells revealing the exact Anomaly Ledger record.
7. **Quality Inspector (`/quality`)** – 10 quality metrics, Expected vs. Unexpected defect reconciliation, Recharts visualizations, Smart Anomaly Heatmap, individual validation checks, and downloadable `quality_report.html`.
8. **Export Center (`/export`)** – File previews, individual downloads (`csv`, `json`, `jsonl`, `sql`, `xml`, `schema.json`, `config.json`, `anomaly_ledger.csv`, `manifest.json`, `quality_report.html`), and full `.zip` package export.

---

## Technology Stack

- **React 18** + **Vite 6** (JavaScript)
- **CSS3** modular design system (`src/styles/` — no Tailwind CSS)
- **React Router DOM** (`react-router-dom`)
- **Axios** (`axios`) centralized in `src/services/api.js`
- **Recharts** (`recharts`)
- **Lucide React** (`lucide-react`)

---

## Installation & Running Locally

### Prerequisites
- Node.js 18+ (tested with Node 24.11.0 / npm 11.6.1)

### Setup & Run

```bash
# 1. Install dependencies
npm install

# 2. Configure environment variables (optional, defaults to http://localhost:8000)
# Edit .env if your FastAPI backend runs on a different port:
# VITE_API_BASE_URL=http://localhost:8000

# 3. Start development server
npm run dev

# 4. Build for production
npm run build
```

> **Note for Windows PowerShell:** If script execution policy restricts `npm`, run `npm.cmd install`, `npm.cmd run dev`, or `npm.cmd run build`.

---

## Demo Mode vs. FastAPI Backend Integration

- **Demo Mode (Default):** Clearly labeled in the top bar and Generation Studio. Runs a deterministic client-side synthetic engine (`src/utils/syntheticEngine.js`) so every workflow, chart, validation check, and file download works immediately without a live backend.
- **Live FastAPI Mode:** Toggle **Demo Mode → Live FastAPI** in the top bar or **Workspace Settings** to dispatch requests via Axios (`src/services/`) to `VITE_API_BASE_URL`. If the backend is unreachable, SynthForge displays explicit connection errors and never fakes successful backend operations.

### Proposed FastAPI Endpoints
- `GET /api/schemas`, `POST /api/schemas`, `PUT /api/schemas/{schema_id}`, `POST /api/schemas/import`
- `POST /api/relationships`, `POST /api/scenarios`
- `POST /api/generate`, `GET /api/generate/{job_id}`
- `GET /api/datasets/{dataset_id}/preview`, `POST /api/datasets/{dataset_id}/validate`, `GET /api/datasets/{dataset_id}/report`, `GET /api/datasets/{dataset_id}/download`
- `GET /api/history`
