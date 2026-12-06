# UI, AI-assistant and Intelligence Lab refresh — implementation report

This report covers the work done against `docs/FINMIND_FRONTEND_AI_REFRESH_MASTER_PROMPT.md` (added in PR #3).

## 1. Visual refresh and themes

- **Tokens.** `frontend/src/app/globals.css` defines every colour as a CSS variable, mapped into Tailwind 4 with `@theme inline`.
  - Light values (white / icy blue / deep navy) sit on `:root`; a full dark set sits on `[data-theme="dark"]`.
  - Charts read `--chart-*` variables, so Recharts follows the theme without re-rendering.
- **Switcher.** `ThemeToggle` offers Light / Dark / System and appears in the header, the mobile drawer and Settings → Appearance.
  - The choice is stored in `localStorage` under the key `finmind-theme`.
  - "System" follows the OS setting live.
  - A small inline script in `<head>` sets `data-theme` before first paint, so the page never flashes the wrong theme.
- **Motion.** Motion is restrained:
  - page fade-in on route change
  - a sliding tab indicator
  - a short theme cross-fade
  - staggered card reveal
  - diagram edges that draw in

  All of it is turned off under `prefers-reduced-motion: reduce`.
- **Routes.** All existing routes were restyled to use the tokens; no route was removed. Hard-coded hex gradients were replaced with themed classes.

## 2. Intelligence Lab (`/intelligence-lab`)

- **Backend.** `GET /intelligence-lab/summary` (auth required, `backend/app/api/intelligence_lab.py`) builds its answer only from files already in the repository:
  - the six dataset manifests and their quality reports
  - the three training reports
  - `data/models/registry.json`

  It never exposes checksums or artifact paths. Results are cached per process and reloaded when the files change.
- **Frontend.** The page has seven tabs: Overview, Datasets (exactly six), Models, Training pipeline, Results, Architecture and Limitations.
  - Results charts and tables come from the registry and reports, not hard-coded numbers.
  - Deprecated models are hidden from result charts.
- **Serving states** are shown as they really are:

  | State | Models |
  |---|---|
  | live | `finmind_gru` forecaster, `finmind_anomaly` (IsolationForest) |
  | experimental | supervised fraud models |
  | artifact only | credit-risk models |
  | baselines | ma7, naive |

- **Diagrams.** Architecture diagrams are theme-aware SVG (`frontend/src/components/lab/FlowDiagram.tsx`):
  - system
  - forecasting
  - anomaly
  - document
  - assistant
  - dataset map
- **Caveats.** The page states the required caveats, for example:
  - R² is not accuracy.
  - Forecast MAE is on scaled values, not RM.
  - Fraud metrics come from public benchmark data, not FinMind customers.

## 3. Assistant speed and safety

| Change | Where |
|---|---|
| Plain look-ups (balance, accounts, transactions, cards, notifications, tickets, documents, runway, spending by category) are answered straight from the database tools, with no language-model call. A message that asks *why / explain / should / compare* or refers back to earlier turns still goes to Gemini. | `agent/orchestrator.py` (`is_direct_request`) |
| Privacy mode (the toggle or a "keep this private" style marker) never calls Gemini — unchanged in spirit, now covered by tests. | `agent/orchestrator.py` |
| Each Gemini turn has an overall deadline (`GEMINI_AGENT_DEADLINE_SECONDS`, default 20 s). Per-request timeouts and retry back-off are capped by the time left. | `agent/gemini_agent.py`, `ai/gemini_provider.py` |
| **Bug fix:** tool results containing `Decimal` or dates crashed every Gemini tool round (`Object of type Decimal is not JSON serializable`), so the assistant always fell back after ~13–16 s. | `ai/gemini_provider.py` (`_json_default`) |
| Every reply carries `route` (`direct`, `llm`, `fallback`, `privacy`, `policy`) and `latency_ms`. The chat UI shows the route, e.g. "Direct from your data · no AI model used". | `api/assistant.py`, `app/assistant/page.tsx` |
| Every HTTP response carries `X-Request-ID` and `Server-Timing`, and is logged to `finmind.access`. | `main.py` |

OTP login was **not** restored.

## 4. Measured latency

Measured with `scripts/perf/measure_latency.py` against a local backend and PostgreSQL on the development Mac. Runs: 15 per dashboard endpoint and privacy question, 4–5 per default-path question. Times are p50 / p95 in milliseconds.

| Path | Before | After |
|---|---|---|
| `/analytics/summary` | 23.6 / 26.7 | 23.9 / 29.0 |
| `/analytics/cash-flow/daily` | 6.6 / 7.2 | 9.1 / 19.9 |
| `/analytics/spending` | 10.4 / 14.3 | 11.0 / 14.4 |
| `/transactions?limit=10` | 7.0 / 7.5 | 7.0 / 7.9 |
| `/predictions/forecast?days=30` | 4.2 / 8.7 | 4.5 / 4.8 |
| `/predictions/anomalies` | 22.2 / 58.0 | 23.0 / 30.9 |
| `/intelligence-lab/summary` | 4.2 / 5.5 | 4.0 / 4.4 |
| Assistant, privacy mode, simple question | 11.3 / 24.3 | 9.3 / 16.4 |
| **Assistant, default, simple question** | **21,387 / 39,475** | **8.1 / 9.3** |
| Assistant, default, open question | 13,116 / 20,770 | 20,096 / 20,111 |

How to read the last two rows:

- **Simple questions** are now about 2,500× faster at p50, because they no longer wait for Gemini.
- **Open questions** still depend on the Gemini network round trip.
  - Before the fix, every one of them failed on the `Decimal` bug and fell back.
  - After the fix, Gemini produces real answers. During this measurement, though, 4 of 5 calls hit read timeouts from this network and were stopped at the 20 s deadline, then answered by the deterministic engine.
  - p95 is now bounded by the deadline instead of growing with retries (the old p95 for simple questions reached 39 s).
  - Treat the open-question numbers as dependent on the network and the Gemini API, and re-measure on the deployment network.

The dashboard endpoints were already fast; they did not change materially. The differences are within run-to-run noise.

## 5. Tests

- `backend/tests/test_assistant_routing.py` (new, 19 tests) covers:
  - the direct-request classifier
  - balance skips Gemini
  - open question uses Gemini
  - privacy toggle and privacy marker never call Gemini
  - truthful fallback route
  - a prompt-injection attempt to switch `business_id`
  - the deadline caps per-request timeouts
  - an expired deadline makes no request
  - the Intelligence Lab summary has six datasets with correct serving states and no checksums
  - the `Decimal` serialisation regression
- **Full backend suite:** 171 passed, 1 failed. The failure is `test_ml_pipeline.py::TestDatasets::test_manifests_match_reality`, which needs the raw PaySim zip. That file is not in the repository (large raw data is kept out of Git), and the test failed before this work as well.
- **Frontend:** `npm run lint` is clean and `npm run build` succeeds (21 routes).

### Not verified

- Document upload end to end with a live embedding provider.
- A full pass at mobile widths (the layout was checked at desktop width in light and dark; the mobile drawer has the theme switcher).
- The link from the Lab to `docs/FINMIND_DATASET_MODEL_ARCHITECTURE.md` returns 404 until PR #3 is merged.

## 6. Files

**New**
- `backend/app/api/intelligence_lab.py`
- `backend/tests/test_assistant_routing.py`
- `frontend/src/app/intelligence-lab/page.tsx`
- `frontend/src/components/lab/FlowDiagram.tsx`
- `frontend/src/components/lab/content.ts`
- `frontend/src/components/ThemeToggle.tsx`
- `frontend/src/lib/theme.tsx`
- `scripts/perf/measure_latency.py`
- `docs/UI_AI_REFRESH_REPORT.md`

**Changed**
- **Backend:** `main.py`, `api/assistant.py`, `agent/orchestrator.py`, `agent/gemini_agent.py`, `ai/gemini_provider.py`
- **Frontend:**
  - `globals.css`, `layout.tsx`
  - `components/ui.tsx`, `components/charts.tsx`, `components/layout/AppShell.tsx`, `components/KnowledgeSearch.tsx`
  - `lib/api.ts`
  - pages: accounts, analytics, assistant, cards, cash-flow, help-desk, login, predictions, settings
- **Docs:** `README.md`
