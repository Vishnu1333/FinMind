# FinMind Ocean Glass — redesign and before/after report

Branch: `feature/ocean-glass-redesign` (stacked on `feature/ui-refresh-intelligence-lab`, commit `c50fdfa`).
Brief: `FINMIND_LIQUID_GLASS_MOTION_PROMPT.md`, `FINMIND_FRONTEND_AI_REFRESH_MASTER_PROMPT.md`,
`FINMIND_DATASET_MODEL_ARCHITECTURE.md` (branch `docs/finmind-ui-ai-and-model-architecture`).

Screenshots of every page, in light and dark, desktop and mobile: [`docs/screenshots/ocean-glass/`](screenshots/ocean-glass/).

---

## 1. Design system

| Token | Light | Dark |
|---|---|---|
| Canvas | `#F2F7FC` | `#071321` |
| Surface | `#FFFFFF` | `#0D1B2B` |
| Elevated / tint | `#EAF3FF` | `#12243A` |
| Primary | `#2878E8` | `#78B7FF` |
| Text | `#10243D` | `#EEF5FD` |
| Secondary text | `#64758B` | `#A8B9CC` |

* **Theme modes:** Light, Dark and System, remembered in `localStorage` (`finmind-theme`). They are applied by an inline script before first paint, so there is no flash. System follows `prefers-color-scheme` live.
* **Glass is used only on the functional layer:**
  * floating sidebar, toolbar, mobile drawer
  * ⌘K command palette, user menu, dialogs and their headers
  * chart tooltips, the transactions filter bar, the assistant command dock, the document drop zone
  * Ask-AI launcher, suggestion chips
* **Solid surfaces:** financial numbers, tables, charts and body text stay on opaque cards, for legibility and contrast.
* **Materials** (`globals.css`, `@layer components`): `glass` / `glass-strong` / `glass-tinted` / `glass-clear`. Each combines:
  * an edge highlight and a top specular line
  * a pointer-follow highlight (`useSpecular`), for fine pointers only, written at most once per animation frame
  * a single sweep highlight on the Ask-AI launcher
* **Blur use** is limited to small floating elements. There are no full-page or continuously animated blurs. The `@supports` fallback gives opaque surfaces when `backdrop-filter` is unavailable.
* **Graphics:** original SVG only (`components/graphics.tsx`, `RouteDiagram.tsx`, `lab/ModelExplorer.tsx`):
  * ocean ribbons backdrop, paused when the tab is hidden
  * login and register hero art, page emblems
  * routing diagram, model architecture diagrams
  * No stock images. Every chart uses Recharts with real API data.
* **New components:**
  * `glass.tsx`: GlassPanel, Reveal, AnimatedNumber, ProgressBar, AiOrb, `useReducedMotion`
  * `CommandPalette.tsx`
  * `RouteDiagram.tsx`
  * `lib/nav.ts`: one navigation source for the sidebar, drawer, palette and titles

## 2. Motion

| Motion | Where | Driven by |
|---|---|---|
| Page enter (fade + settle) | every route | route change |
| Spring press, hover lift | buttons, cards | user input |
| Sliding nav indicator | sidebar, tabs | active route / tab |
| KPI count-up | dashboard, accounts | **only when the value changes**; re-renders never restart it |
| Line draw, area, bar and donut growth | all charts | data arrival (`useChartMotion`) |
| Staggered reveal | card grids, Lab sections | first entry into the viewport |
| AI orb + elapsed-seconds counter | assistant | a real in-flight request |
| Routing path animation | assistant routing panel | the reply's `route` / `provider` fields from the backend |
| Upload progress | documents | real XHR byte progress, then the server's final status. The server-side pipeline runs synchronously in one request, so its stages are **not** animated as if they were tracked. |
| Ring pulse (once) | top anomaly / insight cards | first render only |

## 3. Accessibility

* **Reduced motion** (`prefers-reduced-motion`): every keyframe animation and transition is disabled. Charts render without animation and numbers show their final value.
  * Measured: 0 running animations among the animated elements on the dashboard.
* **Reduced transparency:** honours the OS setting (`prefers-reduced-transparency`) and offers a user option in Settings → Appearance (`finmind-transparency`).
  * Measured: 5 glass elements, 0 with `backdrop-filter`.
* **Keyboard:**
  * skip link; visible `:focus-visible` rings
  * the palette opens with ⌘K / Ctrl+K, has arrow-key navigation, and closes with Esc
  * dialogs trap and restore focus and close with Esc
  * Lab diagram nodes are focusable, and focus traces the path just as hover does
* **Contrast:** text sits on solid surfaces. The secondary-text tokens were chosen for ≥ 4.5:1 on their surfaces, and the login hero text was lightened.
* **Responsive layout:** there is no horizontal overflow on any of the 15 app routes at 360, 375 or 768 px. The mobile drawer opens and lists the full navigation.

## 4. Pages

All 15 app pages plus login and register were restyled:

* Dashboard, Accounts, Transactions, Cards, Cash Flow, Analytics, Predictions, Anomalies
* FinMind AI, Documents, Ask Documents (`/knowledge`, now in the sidebar)
* Help Desk, Notifications, Intelligence Lab, Settings

### Intelligence Lab

* **Dataset Explorer:** each of the 6 datasets now shows its source, records, why it was chosen, features, the cleaning record from its manifest, preprocessing, and the models trained on it with their real metrics.
* **Model Explorer** covers 9 architectures:
  * RNN, LSTM, GRU, AR(14), moving average, naive
  * Isolation Forest, HistGradientBoosting, logistic regression
  * Each has an interactive diagram and its registry entries.
  * Serving state is marked as live, experimental or artifact-only.
  * Forecasting shows scaled MAE; R² is labelled "fit measure, not accuracy".
* **Pipelines:** the training pipeline plus separate end-to-end pipelines for forecasting, fraud and credit risk. Diagrams trace the path upstream and downstream on hover or focus.

### Wording corrected to match the models (pre-existing claims that were inaccurate)

* **Forecast:**
  * Before: "trained on N days of this business's transactions".
  * Now: the GRU was *trained offline on public daily series* and is *applied to* the business's history. It was chosen by lowest holdout error (scaled MAE, not RM), and no confidence band is shown.
* **Anomalies:**
  * Before: "trained on your own history".
  * Now: Isolation Forest trained on public PaySim data, plus statistical evidence from the business's history. A flag is a prompt to review, not proof of fraud.

## 5. Backend changes

| Change | File | Why |
|---|---|---|
| Chat API now returns `route` and `latency_ms` | `api/assistant.py` | They were computed but dropped from `ChatResponse`, so the UI always received `null` |
| Direct-route note | `agent/responder.py` | A direct (no-LLM) answer said "the natural-language layer is offline"; it now says it was answered directly from verified data |
| Privacy mode → local Ollama only | `agent/local_explainer.py`, `agent/orchestrator.py` | See below |
| Upload validation before any DB write | `api/documents.py` | 415 for unsupported types, 413 over 5 MB, 400 for empty files |

**How privacy mode reaches Ollama:**
* A privacy-mode reasoning question may get a short explanation of the *already verified* tool results from a local Ollama model.
* It calls `OllamaProvider` directly, never the provider manager, so there is no code path to Gemini.
* Reachability is probed with a 0.4 s timeout and cached for 30 s, and generation has a 15 s timeout.
* On any failure it keeps the deterministic tool report.
* It can be disabled with `FINMIND_DISABLE_LOCAL_LLM`.

Cloud-allowed reasoning questions still go to Gemini with its existing bounded timeout.

**Streaming:** not added. The backend providers do not stream, so the UI shows a real elapsed-time indicator rather than a simulated token stream.

Tests added to `backend/tests/test_assistant_routing.py`:
* privacy → local model (5 tests: used when available, never Gemini, falls back when unreachable or empty, disabled flag)
* upload validation (415 creates no document; 413)
* chat API contract (`route`, integer `latency_ms`, direct-route note)

## 6. Verification

| Check | Result |
|---|---|
| `npm run lint` | clean |
| `next build` (production) | success, 21 static routes, TypeScript passes |
| Backend `pytest` | **179 passed, 1 failed**. The failure (`test_manifests_match_reality`) is pre-existing: the PaySim zip is not present locally |
| Every route, light + dark, desktop (1440×900) | rendered and captured; **0 console errors** |
| Sidebar collapse | the Collapse button narrows the sidebar to an icon rail with content reflowing (observed in the headless run) |
| Mobile 375 px (4 pages + drawer) | captured; drawer opens and lists the navigation |
| Overflow at 360 / 375 / 768 px, all 15 routes | none |
| System theme follows OS dark/light | yes (`dark` → `light`) |
| Reduced motion | 0 running animations |
| Reduced transparency (user option) | `data-transparency="reduced"`, 0 blurred glass elements |
| ⌘K palette | opens, closes on Esc, returns focus to the trigger |
| Assistant direct route | returns `route: "direct"` in 0.04 s; the routing panel lights the tools → engine path and the label reads "Direct from your data · no AI model used" ([screenshot](screenshots/ocean-glass/assistant-direct-route.jpg)) |
| Assistant privacy mode, live, Ollama not running | `route: "privacy"`, provider `deterministic`, 7 ms server time; no Gemini call |
| Assistant reasoning route | Gemini, `route: "llm"`; the panel lights the Gemini path |

### Frontend performance

Both builds were measured by the same script:
* `next start` production build, headless Chrome, 1280×800, warm cache
* median of 3 loads, local backend
* times in ms from navigation start
* baseline = commit `c50fdfa` built the same way

| Page | FCP before → after | LCP before → after | Long tasks | CLS | API done before → after |
|---|---|---|---|---|---|
| Dashboard | 36 → 40 | 128 → **204** | 0 → 0 | 0 → 0 | 116 → 151 |
| Analytics | 32 → 32 | 112 → 120 | 0 → 0 | 0 → 0 | 63 → 73 |
| Predictions | 36 → 28 | 64 → 96 | 0 → 0 | 0 → 0 | 51 → 61 |
| Intelligence Lab | 32 → 40 | 64 → 88 | 0 → 0 | 0 → 0 | 57 → 66 |
| Transactions | 32 → 40 | 76 → 76 | 0 → 0 | 0 → 0 | 71 → 83 |
| Assistant | 28 → 32 | 60 → 76 | 0 → 0 | 0 → 0 | 33 → 36 |

* **JS bundle** (all chunks): 1,325,161 → 1,392,479 bytes raw (+5.1 %); 382,937 → 402,968 bytes gzipped (+5.2 %, +20 KB).
* **Dashboard LCP** rose by about 75 ms. The largest element is now the hero, which enters with the page animation. This is still far below the 2.5 s "good" threshold.
* There are no long tasks and no layout shift on any page.
* API completion differences are within run-to-run noise on the local backend; the API calls per page are unchanged.

### Backend and assistant latency

Measured with `scripts/perf/measure_latency.py`, p50 in ms, local backend.

| Request | Before | After |
|---|---|---|
| `/analytics/summary` | 23.9 | 21.7 |
| `/predictions/anomalies` | 23.0 | 26.6 |
| Assistant, simple question (direct) | 8.1 | 10.1 |
| Assistant, simple question in privacy mode | 9.3 | 12.3 |
| Assistant, open question (Gemini) | 20,096 | 19,539 |

* Simple questions are still answered without any model in about 10 ms.
* Open questions are dominated by the Gemini call and its bounded timeout. Some runs time out and fall back to the deterministic report, which is shown as `fallback` in the UI.

## 7. Not verified or not done

* **Real Ollama run.** Ollama is not installed or running on the test machine. The privacy → local-model path is covered by unit tests with a fake provider, and the no-Ollama path was checked live: privacy mode returns the deterministic report and never calls Gemini.
* **End-to-end document upload with embeddings** was not re-run in this pass. The validation paths (415/413/400) are covered by tests.
* **Streaming** responses were not implemented (see §5).
* **Screen-reader testing** was not done with VoiceOver; the checks were structural (ARIA roles, labels, focus order).
* **The pre-existing failing test** `test_manifests_match_reality` needs the PaySim archive and was not changed.

## 8. Revision 2 — more natural glass, more graphics and motion

Feedback was that the glass looked artificial and that the site needed more graphics and animation.

**Why the first glass looked fake, and what changed** (`globals.css`, the materials section):

| Before | Now |
|---|---|
| Milky white fill at 62 % (dark 58 %) | Mostly clear: 40 % fill, with blur 18 px, saturation 185 % and a slight brightness lift on what is behind |
| Flat 1 px white border, the same on every edge | A gradient rim of light: brightest top-left where the light enters, fading out, with a faint reflection bottom-right (masked ring that follows the corner radius) |
| Glossy band over the top 38 % | Removed. Thickness now comes from a soft inner edge glow and a darker inner base, plus a contact shadow |
| Perfectly flat digital surface | Fine static grain (one cached SVG noise tile, overlay blend) |
| A shine sweeping across the Ask button every 9 s | Plays only on hover |
| Pale, almost uniform backdrop, so there was nothing to refract | Four slowly drifting aurora light pools (radial gradients moved with `transform` only, no blur filter) and a faint depth grid near the top |

**New graphics**

* **KPI sparklines** on the dashboard (income, expenses, cumulative net), drawn from the real 30-day daily series. The line draws, the area fades in, then the end point appears.
* **Dashboard hero:** light particles rising through the scene, and pulse rings on the live data node and the trend end.
* **Empty states:** a glass tile floating inside slowly turning orbits (Help Desk, Notifications, Documents and others).
* **Page emblems:** a halo that blooms once when a page opens.
* **Bank cards:** 3D pointer tilt (up to ±7°) with an iridescent sheen that follows the pointer.

**New motion**

* **Route changes** use the browser View Transitions API (React `<ViewTransition>`): the old page settles out and the new one rises in. The sidebar and toolbar stay live. Browsers without the API keep the CSS page-enter.
* **Cards rise into place as they scroll into view.** This is a scroll-driven CSS animation (`animation-timeline: view()`) with no JavaScript; cards already on screen show immediately.
* **List rows** cascade in on first load: transactions, notifications, tickets, recent activity.
* **Small touches:**
  * nav icons tilt on hover
  * the bell rings once when there are unread notifications
  * light glides across primary buttons on hover
  * the chart hover dot pops in
* `fade-up` now animates the separate `translate` property, so it no longer overrides hover lift or tilt, which use `transform`.

**Fixes found along the way**

* **Bank card layout:** the card number and "Block card" button wrapped at three cards per row. The grid now sizes columns at 340 px minimum.
* **Predictions loading:**
  * It said "Training forecast models on your transaction history…", but nothing is trained at load: the registered GRU is applied. It now says "Running the forecast model…".
  * Its skeleton now mirrors the loaded layout, so the page no longer jumps. Layout shift fell from 0.056 to 0.009.

**Checks after revision 2**

* lint clean; production build passes; 0 console errors on every page in light and dark
* reduced motion: 38 animated elements checked, 0 running
* reduced transparency: 0 blurred glass elements; grain and pointer light are off
* no horizontal overflow at 360, 375 or 768 px
* ⌘K palette and mobile drawer work; navigation runs through the View Transitions API

Performance, same harness as §6 (production build, median of 3), revision 1 → revision 2:

| Page | LCP (ms) | Long tasks | CLS |
|---|---|---|---|
| Dashboard | 204 → 76 | 0 → 0 | 0 → 0.006 |
| Analytics | 120 → 68 | 0 → 0 | 0 → 0 |
| Predictions | 96 → 84 | 0 → 0 | 0 → 0.009 (after the skeleton fix) |
| Intelligence Lab | 88 → 84 | 0 → 0 | 0 → 0 |
| Transactions | 76 → 84 | 0 → 0 | 0 → 0 |
| Assistant | 76 → 124 | 0 → 0 | 0 → 0 |

* **JS:** 402,968 → 405,639 bytes gzipped (+2.7 KB).
* **Dashboard LCP** fell because the page-enter animation no longer delays the hero; route changes are animated by view transitions instead.
* **The aurora** animates continuously but only through `transform`, on the compositor, so it adds no long tasks. It pauses when the tab is hidden and is off under reduced motion or reduced transparency.
