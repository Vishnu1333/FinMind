# Master Agent Prompt — FinMind Professional UI, Dark Mode, Fast AI and Intelligence Lab

Copy this prompt into the coding agent working on the FinMind repository. The goal is a complete, polished implementation in the existing codebase, not a mockup or disconnected demo.

## Project and branch

Repository: https://github.com/Vishnu1333/FinMind  
Primary branch: `main`  
Current stack: Next.js 16.3.6, React 19.2.8, TypeScript, Tailwind CSS 4, Lucide React, Recharts; Python FastAPI backend; PostgreSQL with pgvector; Alembic; Python ML/DL pipelines.

Before editing:
1. Inspect the current repository and current branch; do not assume older branches or old OTP code still exist.
2. Read `docs/FINMIND_DATASET_MODEL_ARCHITECTURE.md`, `data/reports/ML_TRAINING_REPORT.md`, `data/models/registry.json`, all six dataset manifests, `frontend/src/app/globals.css`, the shared UI components, AppShell, API hooks/client, backend services, and existing tests.
3. Treat the source code, training reports and registry as the implementation truth. Keep a concise baseline report of existing routes, reusable components, current API contracts, broken features and current build/test results.
4. Create a feature branch. Do not commit directly to `main`.

## A. Main outcome

Transform FinMind into a premium, professional SME banking and financial-intelligence application with:
- A refined light theme using white, very light blue, icy blue surfaces and deep navy text.
- A complete, consistent dark theme with deep navy/blue-black surfaces and readable high-contrast text.
- Elegant, smooth, aesthetic micro-animations and clear motion hierarchy.
- High-definition graphics using crisp SVG, responsive Recharts visualisations, subtle gradients and polished iconography.
- Fully working pages connected to the existing FastAPI backend.
- A responsive and accessible experience across desktop, tablet and mobile.
- A dedicated **FinMind Intelligence Lab** section containing detailed project information about all six datasets, all model families, training workflows, architecture, model results and limitations.
- A faster, more reliable AI assistant grounded in verified backend tools.

Do not build a static visual-only dashboard. Do not replace real API data with hard-coded demo figures. Preserve existing financial data and backend semantics.

## B. Visual design direction — premium banking, not playful

Use a calm, high-trust financial technology design. The result should feel like a modern digital business bank and analytics terminal, not a gaming dashboard, crypto landing page or cartoon application.

### Light theme palette

Use a token-driven palette similar to:
- App canvas: `#F4F8FC`
- Primary surface: `#FFFFFF`
- Soft blue surface: `#EAF3FF`
- Hover/selected blue: `#DCEBFF`
- Primary blue: `#2563EB`
- Deep navy: `#10233F`
- Main text: `#132238`
- Muted text: `#64748B`
- Border: `#DCE6F1`
- Positive: accessible emerald green
- Negative: accessible red
- Warning: accessible amber

### Dark theme palette

Define a complete dark token set:
- App canvas: `#071321`
- Primary surface: `#0D1B2A`
- Elevated surface: `#12243A`
- Soft surface: `#172D47`
- Primary blue: a readable bright blue such as `#60A5FA`
- Main text: `#EAF2FB`
- Muted text: `#A8B8CC`
- Border: `#233A53`
- Positive/negative/warning colors adjusted for dark contrast.

All colors must be CSS variables/design tokens. Do not sprinkle hard-coded hex values through components. Test all states in both themes: page, sidebar, header, charts, tables, form fields, selects, dialogs, toasts, popovers, tooltips, skeletons, empty states, errors, badges, dropdowns and upload panels.

### Typography and layout

- Use the existing font setup unless there is a demonstrable rendering problem.
- Use strong hierarchy, comfortable line-height and tabular numerals for financial values.
- Keep page titles, cards, chart labels and tables consistently aligned.
- Use a predictable spacing scale, 12–20 px card radius and restrained shadows.
- Prefer whitespace and strong grouping over excessive borders.
- Ensure responsive tables and cards never overflow horizontally.
- Make important financial totals easy to scan; do not use oversized decorative numbers that obscure context.

## C. Motion and high-definition graphics

Use smooth, restrained animations that reinforce information hierarchy:
- Page transition: short fade plus 6–10 px vertical settle.
- KPI cards: subtle sequential fade-in.
- Charts: draw/reveal smoothly on first entry, with no continuous motion.
- Sidebar: smooth width/active-indicator transition.
- Buttons: 120–180 ms color/shadow/press feedback.
- Tabs and segmented controls: animated indicator.
- Loading: elegant skeleton shimmer and accessible progress feedback.
- Assistant: refined typing indicator and streaming text reveal where supported.
- Diagram nodes in the Intelligence Lab: subtle sequential reveal and hover focus.
- Theme toggle: brief cross-fade, no flash of unthemed content.

Do NOT use bouncing, cartoon movement, parallax overload, spinning objects, autoplaying GIFs, confetti, animated mascots, excessive pulse/glow effects or perpetual chart movement.

Implementation requirements:
- Prefer CSS transforms/opacity and existing CSS tooling. Use the already-installed libraries before adding dependencies.
- Do not add a large animation dependency unless there is a clear need and the bundle impact is measured.
- Use SVG for custom architecture diagrams, dataset flow diagrams, model diagrams and decorative banking/analytics illustrations.
- Use Recharts for actual data-driven charts; provide legends, units, axis labels, accessible tooltips and empty/loading/error states.
- Respect `prefers-reduced-motion: reduce`; remove nonessential motion for users who request reduced motion.
- Avoid layout shifts and animations that delay interaction or hurt low-powered devices.
- Aim for 60 fps on normal devices, but profile actual performance rather than claiming it without measurement.

## D. Complete theme system

Implement a real theme switcher in the AppShell/header:
- Options: Light, Dark and System.
- Persist the chosen preference in localStorage or the existing preference mechanism.
- System follows `prefers-color-scheme`.
- Apply theme before hydration/first paint to prevent a bright flash in dark mode.
- Use semantic CSS variables and avoid selectors that only theme the body while leaving nested components bright.
- Charts must switch grid, axis, tooltip, legend and series contrast correctly.
- Ensure browser autofill and native controls remain readable.
- Test theme changes on every existing route, not only the dashboard.

## E. Pages and user experience

Audit every existing route and upgrade it consistently. Preserve working features and route paths.

### Core banking workspace
1. Dashboard: balance, 30-day income/expenses/net, cash flow chart, spending breakdown, forecast preview, recent transactions, actionable insights.
2. Accounts: account cards, balances, activity and reconciled totals.
3. Transactions: responsive searchable table, type/category/date filters, clear empty/loading/error states.
4. Cards: active/blocked state and guarded irreversible actions.
5. Cash Flow: daily net series, weekly income versus expense and runway estimate with visible caveats.
6. Analytics: category, merchant and weekly trends.
7. Predictions: 14/30/60/90-day views, selected model, prediction chart, forecast provenance, training context and error metrics.
8. Anomalies: flagged items, reasons, model scores, evidence and a clear “review, not verdict” explanation.
9. Documents: upload status, supported formats/size, document library and Ask Documents tab.
10. FinMind AI: suggested questions, conversation history if supported, privacy mode, visible source/tool labels and graceful fallback.
11. Notifications, Help Desk and Settings.

### Interaction requirements
- All buttons, filters, dropdowns, links and toggles must have working actions.
- Keep the current API client and hooks unless there is a real defect.
- Use real API data and typed response contracts.
- Never add fake totals, fake transaction data or fake “success” confirmations.
- Display meaningful loading, no-data, permission, validation, network and server-error states.
- Make forms accessible with labels, validation summaries and keyboard navigation.
- Keep user/business scope enforced server-side.

## F. New dedicated section: FinMind Intelligence Lab

Create an in-app read-only section called **Intelligence Lab** or **Model & Dataset Explorer**, with its own navigation entry and route such as `/intelligence-lab`. It should be a polished project-information area, separate from the normal SME workflow but within the same application.

It must not expose raw customer data, credentials, training files or private artefacts. It must explain the project's public research data and model design in a transparent, educational way.

Build these tabs or sections:

### 1. Overview
- Explain FinMind's purpose and the six sub-systems.
- Show a clear high-level architecture diagram: Next.js/React frontend → FastAPI → domain and AI services → PostgreSQL/pgvector, trained model registry, Gemini and Ollama.
- Mark which model artifacts are served, experimental, or artifact-only.

### 2. Dataset Explorer — exactly six used datasets
Create six dataset cards and a comparison table:
1. Online Retail — UCI 352 — 541,909 raw rows — daily revenue forecasting.
2. Sample Superstore — Tableau sample via Kaggle mirror — 9,994 raw rows — daily sales forecasting.
3. PaySim — ealaxi/paysim1 — 6,362,620 raw rows — fraud classification and anomaly experiments.
4. ULB Credit Card Fraud — mlg-ulb/creditcardfraud — 284,807 raw rows — fraud classification and anomaly experiments.
5. Default of Credit Card Clients — UCI/Taiwan — 30,000 raw rows — credit-risk classification.
6. Statlog German Credit — UCI 144 — 1,000 raw rows — credit-risk classification.

For each card show:
- Source organisation and public source link.
- Raw row count and available feature/target summary.
- Task and reason it was selected.
- Preprocessing and feature transformations.
- Split strategy.
- Licence as recorded in the manifest, with a reminder to check source licence before redistribution.
- A link to its repository manifest and data quality report.

Important: mention that the six datasets are assigned to three different workflows, not concatenated into one training table. Two are for forecasting, two for fraud/anomaly experiments and two for credit risk.

### 3. Model Explorer
Show model families with plain-English descriptions:
- Forecasting: RNN, LSTM, GRU, AR(14), MA(7), naïve last-value baseline.
- Fraud experiments: HistGradientBoostingClassifier and Logistic Regression.
- Anomaly: IsolationForest.
- Credit risk: HistGradientBoosting and Logistic Regression.
Explain what each model learns, its task, input features at a high level, evaluation metric and current serving status.

### 4. Training Pipeline
Create a visual step-by-step pipeline:
Dataset source → data validation/quality → cleaning and transformation → feature engineering → train/validation/test split → train-only scaler → model training → validation/early stopping or candidate selection → held-out evaluation → registry/checksum → inference service.

Give separate diagrams for:
- Forecasting chronological split and 14-day sequence pipeline.
- PaySim and ULB fraud feature and time-split pipeline.
- Credit-risk stratified split pipeline.

Forecasting protocol:
- Per-series chronological 70/15/15 split; no shuffle.
- Z-score scaler fitted on training data only.
- 14-day context window.
- RNN/LSTM/GRU recurrent models trained on pooled training windows from both retail series.
- Seed 42; hidden size 16; Adam learning rate 0.03; max 150 epochs; patience 15; gradient clipping ±5; MSE loss.
- Model selection by pooled recursive 30-day scaled test MAE.
- AR(14), MA(7), naive are comparison baselines.
- State that GRU is selected because it produced the lowest recorded 30-day recursive scaled MAE.

Fraud protocol:
- PaySim uses chronological `step` boundaries.
- ULB uses exact chronological `Time` boundaries; Time is excluded as a feature.
- Exclude PaySim post-transaction balance fields and `isFlaggedFraud` from model predictors.
- Scalers fit on training only; thresholds tuned on validation only; duplicate/leakage audits documented.

Credit-risk protocol:
- Both datasets are timestamp-free snapshot datasets.
- Stratified 70/15/15 split, seed 42.
- StandardScaler fitted on training rows only.
- Candidate selection by validation PR-AUC.

### 5. Evaluation results
Use actual repository reports and model registry, not hard-coded copied numbers. Show:
- Forecast candidate comparison using scaled MAE/RMSE/R².
- Fraud precision, recall, F1, PR-AUC and ROC-AUC.
- Credit-risk precision, recall, F1, PR-AUC and ROC-AUC.
- Per-dataset caveats and model status.

Critical wording:
- R² = 0.2664 is not 26.64% accuracy.
- MAE is scaled for the pooled selection metric; it is not an RM currency value.
- ULB low precision means false alerts need human review.
- PaySim and ULB are separate datasets and results should not be compared as if class balance were identical.
- Credit-risk artifacts are currently `artifact_only`, not live API predictions.
- Supervised fraud experiment artifacts must not be presented as the live fraud engine unless confirmed by actual service code.
- Live anomaly service uses IsolationForest with business-relative statistical evidence.
- Forecasting service loads a registered artifact and does not train models on each user request.
- Gemini and Ollama are inference providers; they were not trained on these six datasets.

### 6. Architecture
Add interactive, crisp SVG diagrams:
- Whole system architecture.
- Forecast inference path.
- Fraud/anomaly path.
- Document ingestion and retrieval flow.
- Assistant orchestration/privacy path.
- Dataset-to-model mapping.

### 7. Limitations and evidence
Show what is live, experimental, not wired, unverified or future work. Do not hide limitations. Do not state that RAG/document retrieval works successfully if no successful execution evidence exists. Do not show unverified metrics as production guarantees.

## G. Fast AI assistant and backend performance

The AI assistant must feel responsive, but must never invent data to appear fast.

### Target architecture
1. User request → deterministic privacy/policy check.
2. Intent resolver identifies simple structured requests versus language-generation requests.
3. Simple intents call only the necessary backend tool, then return verified data without an unnecessary LLM call.
4. Complex natural-language requests may call Gemini, with bounded context and tools.
5. Privacy-sensitive requests route to Ollama/local processing only; fail closed if local processing is unavailable.
6. If the language provider is unavailable, return a truthful deterministic result from backend tools when possible.
7. The frontend should display the tool/data verification status and distinguish a fallback answer from a model-generated explanation.

### Performance work
- Profile first and produce before/after measurements.
- Do not train models in request handlers.
- Cache/checksum-verify and load ML artifacts once per process.
- Avoid blocking I/O inside async request handlers; use safe bounded thread offloading where needed.
- Keep database sessions thread-safe and preserve transaction semantics.
- Add/verify indexes for hot query predicates and business-scoped joins.
- Paginate large tables and cap assistant tool result sizes.
- Parallelise only independent read-only tool calls and use bounded concurrency.
- Add finite provider timeouts, cancellation handling and a concise retry policy.
- Bound LLM context length, tool iterations and output tokens.
- Stream tokens only when the provider and API contract support it; do not break existing structured response JSON.
- Cache only safe, read-only, business-scoped responses. Never leak data between business IDs.
- Add request IDs, stage timings, structured error logs and p50/p95 measurements.
- Do not promise exact response times without measured production data.

### AI correctness and security
- Numeric financial answers must come from backend services/tools, not model arithmetic alone.
- The assistant cannot change its business_id from prompt content.
- The privacy gate must run before any cloud call.
- Keep irreversible card operations deterministic and explicit; do not add an unblock tool.
- Add prompt-injection and untrusted-document-content tests.
- Never log secrets, complete financial records or sensitive user messages unnecessarily.
- Keep API keys in server environment variables only. Never expose them through `NEXT_PUBLIC_*`, source code or committed files.

## H. Authentication and removed OTP feature

The project no longer includes the experimental email OTP / Gmail SMTP feature. Do not restore it.

- Document and maintain only the standard email-and-password login and the session/token mechanism that currently exists in the code.
- Remove stale OTP/Gmail/App Password references from UI, architecture, API docs, screenshots and tests if any remain.
- Do not claim 2FA is enforced if the settings UI only stores a preference.
- Do not change authentication behaviour as part of a visual redesign unless a separately tested security fix is required.

## I. Document upload and RAG

Inspect the current implementation before making any claims or changes:
- The UI currently advertises PDF or plain text up to 5 MB and the file input accepts `.pdf,.txt`.
- Verify matching backend validation in DocumentService and extraction code.
- Show supported formats and maximum size clearly.
- Validate extension, MIME/type signature and size on the server.
- Keep processing stages and failure reasons visible.
- Ensure failed processing is reflected in document status and does not leave misleading “processed” records.
- Preserve business-scoped document isolation.
- Verify the configured embedding provider. Do not call a hash-vector fallback semantic embeddings; label its limitations accurately.
- Test upload → extraction → chunking → embedding → database persistence → retrieval → evidence validation end-to-end.
- If no actual embedding provider is configured or integration fails, show a clear unavailable/error state, not a fake success.

## J. Code quality, compatibility and non-regression

- Keep the existing Next.js/React/TypeScript/FastAPI architecture.
- Keep the existing typed API client and response contracts wherever possible.
- Avoid major framework migrations and unnecessary dependency additions.
- Keep existing routes functioning.
- Use shared components for cards, tables, forms, modals, chart shells, loading states and empty states.
- Use semantic HTML, keyboard operation, visible focus indicators and accessible contrast.
- Test at mobile, tablet and desktop widths.
- Do not add sample financial records to production data.
- Never commit `.env`, API keys, app passwords, JWT keys, database URLs, customer data or raw licensed datasets.

## K. Required verification

Before marking the work complete:
1. Run frontend lint and production build.
2. Run backend unit/integration tests relevant to the changed code.
3. Run existing ML/model registry tests if model-loading/inference code changed.
4. Test all routes and theme states.
5. Test upload size/type rejection and a valid PDF/TXT path using test fixtures.
6. Test AI deterministic tool requests, Gemini-unavailable fallback and local privacy mode.
7. Verify that privacy-sensitive requests do not call Gemini.
8. Verify that model artifacts are not retrained per request.
9. Measure dashboard API latency, simple assistant latency and LLM latency separately.
10. Capture before/after p50 and p95 measurements and identify external provider/network time.
11. Inspect browser console, network failures, accessibility and responsive overflow.
12. Confirm removed OTP functionality has not been reintroduced.
13. Document tests that were not run; never fabricate pass results.

## L. Expected deliverables

1. A redesigned, responsive FinMind frontend with a light blue/white theme.
2. A complete, usable dark mode.
3. Restrained, smooth, aesthetic animations and crisp high-definition SVG/chart graphics.
4. A dedicated Intelligence Lab / Model & Dataset Explorer with complete six-dataset and model information.
5. Backend AI latency/correctness improvements with measured results.
6. Updated architecture diagrams and developer documentation.
7. Updated README navigation to the new documentation.
8. A list of all changed files and a concise before/after test report.
9. A feature branch and a pull request to `main`; do not merge automatically.

## M. Final instruction

Build the actual implementation in the existing FinMind project. Do not stop after writing a plan or producing a screenshot. Do not replace real integrations with mocked data. Preserve project identity and existing core financial behaviour. If a feature cannot be verified, say so and mark it as pending rather than pretending it works.
