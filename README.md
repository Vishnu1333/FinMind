# FinMind — AI-Powered Financial Intelligence Platform

FinMind is a deep-learning-based, multi-agent financial intelligence platform designed to help small and medium-sized businesses (SMEs) understand their finances, monitor transactions, forecast cash flow, and identify unusual financial activity.

## Project Overview

FinMind brings financial data management, analytics, machine-learning insights, and an AI assistant into one platform. It is designed to support clearer financial decision-making through accessible dashboards and intelligent analysis.

## Core Capabilities

- **Financial management:** manage accounts and transactions.
- **Cash-flow insights:** review financial activity and cash-flow trends.
- **Forecasting:** generate predictive insights from historical financial data.
- **Anomaly detection:** identify potentially unusual transactions or patterns.
- **Analytics dashboard:** view financial summaries and indicators.
- **AI financial assistant:** interact with financial information using natural-language questions, by text or voice (English and Telugu, including Gemini Live two-way voice), and ask about photos of invoices, receipts, statements and charts. Values read from photos stay unverified until you confirm them. See `docs/MULTIMODAL_ASSISTANT_REPORT.md`.
- **Document intelligence:** support workflows involving financial documents.
- **Intelligence Lab:** an in-app page (`/intelligence-lab`) that explains the six datasets, the model registry, the training pipeline, measured results and known limitations, read live from `data/manifests`, `data/reports` and `data/models/registry.json`.
- **Light, dark and system themes:** switch from the header or Settings → Appearance; the choice is remembered and applied before first paint.

> The availability of each capability depends on the current implementation and configured services.

## Technology Stack

| Layer | Technologies |
|---|---|
| Frontend | Next.js, React, TypeScript |
| Backend API | Python, FastAPI |
| Database | PostgreSQL, pgvector |
| Machine Learning | PyTorch; time-series and anomaly-detection components |
| AI integration | Gemini API and Ollama (where configured) |
| Migrations | Alembic |
| Deployment | Vercel for the frontend; a separate host is required for the API and database |

## Repository Structure

```text
FinMind/
├── alembic/          # Database migration configuration
├── backend/          # FastAPI application and services
├── data/             # Data assets, schemas, models, and manifests
├── docs/             # Project documentation
├── frontend/         # Next.js application
├── mobile/           # Expo app for iPhone and Android
├── ml/               # Machine-learning code
├── scripts/          # Setup, ingestion, and training utilities
├── requirements.txt  # Python dependencies
└── README.md
```

## Getting Started

### 1. Clone the repository

```bash
git clone https://github.com/Vishnu1333/FinMind.git
cd FinMind
```

### 2. Configure environment variables

Create local environment files using the example files provided by the project, where available. Add database connection details and required API credentials locally.

**Do not commit `.env` files, passwords, API keys, or other secrets.**

### 3. Set up the backend

Use the project's Python requirements and setup instructions:

```bash
python -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
```

Review `START_COMMANDS.txt`, the backend documentation, and migration configuration for the exact database and server startup commands for your environment.

### 4. Set up the frontend

```bash
cd frontend
npm install
```

Use the scripts defined in `frontend/package.json` to run or build the application.

## Deployment Notes

- Deploy the **frontend** from the `frontend` directory on Vercel.
- Deploy the **FastAPI backend** separately on a Python-compatible hosting platform.
- Provision PostgreSQL (and pgvector if required) separately.
- Configure the frontend API URL, backend CORS origins, database credentials, and AI provider credentials in the appropriate hosting environment variables.
- Never put private backend credentials in client-exposed variables.

## Performance check

With the backend running, measure p50/p95 latency for the dashboard endpoints and the assistant:

```bash
FINMIND_TOKEN=<jwt> python3 scripts/perf/measure_latency.py --runs 15 --llm-runs 5 --out perf.json
```

See `docs/UI_AI_REFRESH_REPORT.md` for the before/after numbers and what changed.

## Interface

The frontend follows a clean, Apple-inspired design: white and light blue in the light theme, true black and blue in the dark theme, the system font, and plain surfaces with soft shadows. The dashboard opens with your total balance and a balance chart rebuilt from your real transactions. The page backdrop is painted once and never animates; looping animations move with transform or opacity only, so pages stay smooth. Voice dictation, voice conversation and Live voice open a full-screen voice panel with a light wave that follows your microphone. Motion respects reduced-motion and reduced-transparency settings. Light, Dark and System themes are available in Settings. Press ⌘K / Ctrl+K anywhere to jump to a page or ask FinMind AI.

## Banking features

These work on the simulated bank accounts. Every movement of money is posted as a transaction with a ledger entry, and an account can never go below zero.

* **Payments** (`/payments`): move money between your own accounts or pay a saved payee. Payee account numbers are shown masked. Payments of RM 10,000 or more ask for your account password again, payments to payees are capped at RM 50,000 a day, and a single payment is capped at RM 1,000,000.
* **Scheduled payments**: one-off, weekly or monthly. Payments that are due run when the Payments page opens; if one fails (for example, not enough money), it is marked failed and you get a notification. It is not retried silently.
* **Budgets and goals** (`/budgets`): monthly limits per spending category with a projection to month end, savings goals that earmark money in an account, and a list of bills and subscriptions found from repeated charges.
* **Card controls** (`/cards`): freeze a card, turn online, contactless and ATM use on or off, and set a daily limit. These are stored settings, because the simulation has no card network to enforce them.
* **Statements** (`/accounts`): download a CSV statement for any date range, with running balances and totals.

The API is under `/banking` (`backend/app/api/banking.py`); tests are in `backend/tests/test_banking.py`.

* The earlier Ocean Glass redesign (accessibility notes and measurements): `docs/OCEAN_GLASS_REDESIGN_REPORT.md`
* Screenshots of the earlier Ocean Glass pages: `docs/screenshots/ocean-glass/`

## Mobile app

`mobile/` holds the FinMind app for iPhone and Android, built with Expo. It has Home, Payments, Budgets, Assistant, Cards, Transactions and Notifications, all running on the same backend. To try it on your phone with Expo Go, see `mobile/README.md`.

## How FinMind AI answers

Every question is first put into one route: business data, financial reasoning, a financial action, uploaded documents, current public information, general knowledge, small talk, or out of scope. The route decides what may answer it:

* **Your business data** comes only from FinMind's tools, scoped to your business. If Gemini answers a business question without checking any data, that answer is discarded and the verified tool report (or an honest "couldn't verify") is shown instead.
* **Current information** (release dates, exchange rates, regulations, news) is answered from a real web search with numbered citations. Citations that don't match a retrieved page are removed, differing dates between sources are pointed out, and an answer with no supporting source is reported as unverified. Only the question is sent to the search provider, never business records.
* **General knowledge** is answered by Gemini and labelled as an unverified model response.
* **Private mode** never uses web search or a cloud AI.

Each answer shows where it came from: Verified business data, AI explanation, Web verified, Unverified model response, Private local response, Policy response or Could not verify.

Web search settings (server-side only):

| Variable | Default | Meaning |
| --- | --- | --- |
| `WEB_SEARCH_ENABLED` | `true` | Turn web search off completely |
| `WEB_SEARCH_PROVIDER` | `auto` | `gemini` (Google Search grounding with `GEMINI_API_KEY`), `brave` (`BRAVE_SEARCH_API_KEY`), or `auto` (Brave if its key is set, else Gemini) |
| `WEB_SEARCH_MAX_PER_HOUR` | `30` | Searches per user per hour |
| `WEB_SEARCH_TIMEOUT_SECONDS` | `15` | Time limit for one search |
| `WEB_SEARCH_REGION` | `Malaysia` | Region whose dates are given first |

Google Search grounding needs a Gemini plan that includes grounded requests; on a plan without it, FinMind says the search limit was reached instead of guessing.

## Voice and photos

FinMind AI accepts voice (dictation, voice conversation, and Gemini Live when `GEMINI_LIVE_ENABLED=true`) and photos (upload, drag-and-drop, camera, Search with Photo). The Gemini key stays on the server; Live voice uses single-use tokens issued by the backend. Privacy mode never sends audio or images to the cloud.

* Setup variables, architecture, tests and measurements: `docs/MULTIMODAL_ASSISTANT_REPORT.md`
* Screenshots: `docs/screenshots/multimodal/`

## Data and Model Assets

Large raw datasets, generated outputs, local virtual environments, dependency folders, and secrets should be stored outside Git where appropriate. Follow the repository's `.gitignore` rules and the data instructions in the project documentation.

## Project Status

This repository contains the FinMind project source. Features that rely on external services, database setup, datasets, or trained model artifacts may require additional configuration before they can run.

## Author

**Vishnu Vardhan Chilakacharla**

## License

No license has been specified yet. Unless a license is added, the repository's contents remain subject to the applicable default copyright rules.
