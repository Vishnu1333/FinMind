# FinMind Dataset, Model and Backend Architecture Reference

**Purpose:** factual technical reference for the FinMind application, model-training experiments and project documentation.  
**Source of truth:** the checked-in training scripts, manifests, training reports, model registry and backend services.  
**Important:** a model being trained or present in the registry does not automatically mean it is exposed by a production API.

## 1. Project summary

FinMind is an academic SME financial-intelligence prototype. Its main application combines:

1. Financial workspace: business-scoped accounts, transactions, cards, notifications and support.
2. Financial analysis: cash-flow aggregation, spending analytics and cash-runway estimates.
3. Forecasting: RNN, LSTM and GRU candidates compared against classical baselines; GRU is selected for the documented 30-day recursive task.
4. Anomaly review: a trained Isolation Forest score combined with evidence calculated from an individual business's own transaction history.
5. Document intelligence: PDF/text extraction, classification, chunking, embeddings and hybrid retrieval components.
6. Controlled AI assistant: deterministic privacy/policy checks, intent routing and backend tools, with Gemini cloud processing where allowed and Ollama local processing for privacy-sensitive requests.

The application is a prototype using public, synthetic and demonstration data. It is not a regulated bank and is not a source of regulated financial advice.

## 2. The six datasets and why each is used

The six datasets are not merged into one universal training table. They support three separate problem families. Two datasets are used for each family so the project can evaluate different data shapes and behaviours.

| # | Dataset | Source | Raw rows | Task | Why it is included |
|---|---|---|---:|---|---|
| 1 | Online Retail (UCI 352) | UCI Machine Learning Repository | 541,909 | Daily revenue forecasting | Provides dated retail invoice-line data that can be aggregated to daily revenue and used to study temporal patterns. |
| 2 | Sample Superstore | Tableau sample dataset, accessed through a Kaggle mirror | 9,994 | Daily sales forecasting | Provides a second retail sales series from a different period and scale for pooled model training and a cross-series generalisation check. |
| 3 | PaySim | Kaggle ealaxi/paysim1; PaySim simulator research | 6,362,620 | Supervised fraud classification and anomaly experiments | Supplies large-scale synthetic mobile-money transactions with a fraud label, suitable for testing fraud-learning workflows. |
| 4 | ULB Credit Card Fraud | Kaggle mlg-ulb/creditcardfraud; Worldline and ULB research data | 284,807 | Supervised fraud classification and unsupervised anomaly experiments | Supplies highly imbalanced, anonymised transaction features and a separate fraud label, providing a materially different fraud benchmark. |
| 5 | Default of Credit Card Clients (Taiwan, 2005) | UCI dataset; also mirrored in Kaggle | 30,000 | Credit-risk classification | Provides customer credit, repayment and billing attributes with a next-month default target. |
| 6 | Statlog German Credit | UCI Machine Learning Repository (dataset 144) | 1,000 | Credit-risk classification | Provides a smaller tabular credit-risk dataset with a good/bad credit target for a second risk-modelling experiment. |

### Dataset sources and citations

- Online Retail: https://archive.ics.uci.edu/dataset/352/online+retail
- Sample Superstore mirror: https://www.kaggle.com/datasets/vivek468/superstore-dataset-final (original sample associated with Tableau Public sample data: https://public.tableau.com/app/resources/sample-data)
- PaySim: https://www.kaggle.com/datasets/ealaxi/paysim1
- ULB Credit Card Fraud: https://www.kaggle.com/datasets/mlg-ulb/creditcardfraud
- Default of Credit Card Clients: https://archive.ics.uci.edu/dataset/350/default+credit+card+clients
- Statlog German Credit: https://archive.ics.uci.edu/dataset/144/statlog+german+credit+data

Use the licence statements in the repository's corresponding `data/manifests/*_manifest.json` files. Re-check the dataset provider's current licence before redistribution. Do not add raw datasets to GitHub unless the licence and repository size policy allow it.

### 2.1 Online Retail preprocessing

- Raw source: UCI dataset 352, 541,909 invoice-line records, CC BY 4.0 as recorded in the manifest.
- Aggregate completed positive-quantity, positive-price sales into daily revenue: `sum(Quantity × UnitPrice)`.
- Exclude cancelled invoices (invoice number beginning with C), negative-quantity returns, and non-positive unit-price artefacts from the revenue target. These rows remain in the raw source; the pipeline documents the exclusions rather than deleting source records.
- Retain rows with missing CustomerID where otherwise valid.
- Fill calendar gaps with genuine zero-activity days.
- Processed forecasting series: 374 daily observations, 2010-12-01 to 2011-12-09.

### 2.2 Sample Superstore preprocessing

- Raw source: 9,994 rows and 21 columns, sourced from a Tableau Sample Superstore file via a Kaggle mirror. The manifest describes this as public sample data for educational use.
- Aggregate `Sales` by `Order Date` to form daily sales.
- Keep zero-activity dates as zero-sales days; the manifest records 221 calendar gaps filled.
- Processed forecasting series: 1,458 daily observations, 2014-01-03 to 2017-12-30.
- Preserve its native dollar units in dataset-specific evaluation; do not silently combine dollars and pounds as if they were the same currency.

### 2.3 PaySim preprocessing

- Raw source: 6,362,620 simulated mobile-money transactions.
- Target: `isFraud`.
- Features include log amount, transaction type encoding, pre-transaction origin/destination balances and cyclical time features.
- Exclude post-transaction balance fields and `isFlaggedFraud` from predictors because they can leak target or post-event information.
- For temporal evaluation, split by the dataset's `step` boundary (one step represents one hour).
- The same source also supports the live-schema Isolation Forest training experiment.

### 2.4 ULB Credit Card Fraud preprocessing

- Raw source: 284,807 anonymised card transactions, 31 columns.
- Target: `Class`.
- Predictors use `Amount` and anonymised `V1`–`V28` features.
- Exclude `Time` from the model feature set because it can act as a dataset-position/time leakage signal.
- Use chronological boundaries on exact Time values so records sharing a timestamp do not cross train/validation/test splits.
- Fit all scalers on the training split only. Audit raw-row identity across splits; feature-vector collisions between distinct transactions are informational, not automatically leakage.

### 2.5 Default of Credit Card Clients preprocessing

- Raw source: 30,000 customer snapshots and 25 columns, Taiwan 2005.
- Target: `default.payment.next.month`.
- Use the credit limit, demographic, repayment-status, bill and payment attributes documented in the manifest.
- There are no observation timestamps suitable for a temporal split; use the documented stratified random split instead.
- Fit `StandardScaler` on the training subset only.

### 2.6 Statlog German Credit preprocessing

- Raw source: 1,000 records and 21 columns from UCI dataset 144.
- Target: credit-risk label (the manifest describes 1 as bad).
- Use the tabular financial, account, employment and demographic attributes documented in the manifest.
- There are no time-series timestamps; use a stratified random split.
- Fit `StandardScaler` on training data only.

## 3. Three independent training workflows

```text
                       SIX PUBLIC DATASETS
                              |
             +----------------+----------------+
             |                |                |
        FORECASTING        FRAUD /          CREDIT RISK
         2 datasets       ANOMALY             2 datasets
                          2 datasets
             |                |                |
      Daily aggregation   Fraud features    Tabular feature
      + time windows      + leakage checks  encoding/scaling
             |                |                |
      RNN / LSTM / GRU    HGB / Logistic    HGB / Logistic
      AR / MA / Naive     Isolation Forest   validation selection
             |                |                |
      30-day recursive   precision/recall/  precision/recall/
      scaled MAE test       F1 / PR-AUC       F1 / PR-AUC
             |                |                |
      GRU selected        fraud artifacts    risk artifacts
                          + live anomaly
                          artifact
```

The three workflows are deliberately separate:
- Forecasting uses two daily retail series.
- Fraud/anomaly experiments use two labelled transaction datasets.
- Credit-risk experiments use two labelled customer-level credit datasets.

A dataset is not passed to every model. Each dataset is assigned to the task for which its fields and target are appropriate.

## 4. Forecasting models and exact training protocol

### Candidates

- Vanilla RNN, implemented with NumPy and backpropagation through time (BPTT).
- LSTM, implemented with NumPy and BPTT.
- GRU, implemented with NumPy and BPTT.
- AR(14), pooled ordinary least squares.
- Naive last-value baseline.
- Moving Average (7) baseline.

### Protocol

1. Build one daily value series per retail dataset.
2. Make 14-day sliding windows; the target is the next day's value.
3. Split each series chronologically into 70% training, 15% validation and 15% test. Do not shuffle temporal observations.
4. Fit z-score statistics on the training segment only.
5. Pool the train windows from both series to train each recurrent candidate; pool validation windows for early stopping.
6. Use seed 42, hidden size 16, Adam learning rate 0.03, maximum 150 epochs, patience 15, full-batch training, MSE loss and gradient clipping at ±5.
7. Restore the best validation weights.
8. Evaluate both one-step predictions and a recursive 30-day forecast from the test boundary.
9. Select using pooled recursive 30-day scaled test MAE because it matches the product's multi-step forecasting objective.

### Recorded pooled test results

Lower scaled MAE is better. These are scaled regression errors, not accuracy percentages and not amounts in RM.

| Candidate | 1-step MAE | Recursive 30-day MAE | Recursive RMSE | Recursive R² |
|---|---:|---:|---:|---:|
| RNN | 1.0166 | 0.805266 | 1.0060 | 0.1371 |
| LSTM | 1.0578 | 0.907826 | 1.0474 | 0.0646 |
| **GRU (selected)** | **0.9880** | **0.751233** | **0.9276** | **0.2664** |
| AR(14) | **0.9599** | 0.874622 | 1.0567 | 0.0479 |
| Naive last value | 1.3178 | 1.361155 | 1.8338 | -1.8675 |
| Moving Average (7) | 1.0416 | 0.858088 | 1.0237 | 0.1065 |

AR(14) is the strongest one-step predictor in this test, but GRU is best on the selected recursive 30-day metric. GRU's R² of 0.2664 is not 26.64% accuracy. R² measures explained variance and may be negative.

### Per-series caution

The GRU's 30-day per-series results differ:
- Online Retail: MAE 13,789.27 in its original revenue units; R² 0.375.
- Sample Superstore: MAE 1,511.08 in its original sales units; R² -0.59.

The different native currencies and weak result on the noisier Superstore series must be disclosed. The pooled scaled metric is for model selection, not a universal claim of SME forecast accuracy.

### Generalisation check

The training report records that pooled training improved the Online Retail test series but degraded the Sample Superstore test series. Therefore, adding a second dataset did not automatically improve every series. State this nuance; do not claim that more datasets always improve accuracy.

## 5. Fraud and anomaly models

### Supervised fraud experiments

- PaySim: HistGradientBoostingClassifier, trained against `isFraud`.
- ULB: Logistic Regression and HistGradientBoostingClassifier candidates, trained against `Class`.
- PaySim split: chronological `step` boundaries.
- ULB split: chronological exact-Time boundaries.
- Scalers fit on training data only; F1 thresholds tuned on validation, never on test.
- Leakage audits verify that identical raw records do not span splits.

Recorded held-out metrics:

| Model | Dataset | Precision | Recall | F1 | PR-AUC | ROC-AUC |
|---|---|---:|---:|---:|---:|---:|
| HistGradientBoosting | PaySim | 0.800 | 0.927 | 0.859 | 0.960 | 0.998 |
| Logistic Regression | ULB | 0.120 | 0.815 | 0.209 | 0.716 | 0.977 |
| HistGradientBoosting | ULB | 0.127 | 0.833 | 0.221 | 0.754 | 0.944 |

These results are dataset-specific; do not compare them as if the class distributions were identical. ULB's low precision means many alerts are false positives. PR-AUC, precision, recall and F1 are more informative than raw accuracy for highly imbalanced fraud data.

### Live anomaly service

- The in-application AnomalyService uses the checksum-verified `finmind_anomaly` IsolationForest artifact.
- It builds the matching six-feature schema: `log_amount`, `hour_sin`, `hour_cos`, `dow_sin`, `dow_cos`, `is_weekend`.
- The global artifact supplies an anomaly score; business-relative statistical evidence (z-score/spending deviation, unusual hour, duplicates and related reasons) is used to confirm and explain a flag.
- The model is loaded/cached for inference; training is not performed during a user request.
- A flag means “review this transaction,” not “fraud proven.”

The recorded PaySim-based IsolationForest benchmark has low recall (0.014) and F1 (0.026) as a standalone fraud classifier. Do not advertise the IsolationForest benchmark as a high-accuracy fraud classifier.

## 6. Credit-risk models

Two tabular credit-risk artifacts are trained for research/evaluation:

| Dataset | Selected artifact | Precision | Recall | F1 | PR-AUC | ROC-AUC |
|---|---|---:|---:|---:|---:|---:|
| Default of Credit Card Clients | HistGradientBoosting | 0.493 | 0.565 | 0.527 | 0.539 | 0.770 |
| Statlog German Credit | Logistic Regression | 0.542 | 0.578 | 0.559 | 0.529 | 0.734 |

- Split: stratified 70/15/15, seed 42, as there are no timestamps in these snapshot datasets.
- StandardScaler is fitted only on training data.
- Candidate selection is based on validation PR-AUC.
- The registry marks these models as `artifact_only`; they are validated research artifacts but are **not wired to the live FinMind API**, because the business data schema does not contain the required credit-risk feature set.

Do not show these credit-risk scores as live application predictions.

## 7. What is actually served by the application?

| Capability | Current implementation evidence | Scope statement |
|---|---|---|
| Cash-flow forecasting | `backend/app/services/forecast_service.py` loads registry-selected, checksum-verified artifacts and performs recursive inference using a business's own transaction history. | Served feature. Requires sufficient history; service currently declares a 60-day minimum and a maximum horizon of 90 days. No training occurs on request. |
| Anomaly review | `backend/app/services/anomaly_service.py` loads the IsolationForest artifact and combines it with business-relative evidence. | Served feature. Flags require human review and are not fraud verdicts. |
| Supervised PaySim/ULB fraud models | Training scripts and model registry contain validated experimental artifacts. | Research/benchmark artifacts; do not imply these classifiers are wired to live transaction inference unless code proves otherwise. |
| Credit-risk classifiers | Registry and training reports contain validated artifacts. | Artifact-only; not wired to live API due missing business credit-feature schema. |
| RAG/document intelligence | Backend has upload, extraction, classification, chunking, embedding, retrieval and evidence-validation modules. | Describe implementation and deployment/test state separately. A configured embedding provider is needed for meaningful semantic embeddings; inspect the current provider before claiming semantic retrieval quality. |
| Gemini / Ollama assistant | Assistant orchestrator calls backend tools, uses deterministic privacy and policy checks, supports cloud-allowed Gemini calls and local privacy-mode routing. | LLMs are inference providers, not trained on the six datasets. The assistant should not generate financial values independently of verified backend tools. |

### Authentication scope

The experimental one-time email/OTP sign-in was removed from the project scope because it did not work correctly and time did not permit a fix. Current documentation must describe only the standard email-and-password login and session mechanism present in the source. Do not restore or claim OTP, Gmail SMTP or email verification. The settings UI may record a two-factor preference, but the report says two-factor enforcement is not actually active; do not imply it is enforced.

## 8. Backend and AI architecture

```text
Next.js 16 / React 19 / TypeScript frontend
  | HTTPS + signed session token
  v
Python FastAPI routers
  | authenticated user + business_id scope
  +--> financial services --> PostgreSQL
  +--> analytics services --> PostgreSQL aggregates
  +--> ForecastService --> cached registry artifact (GRU) --> forecast output
  +--> AnomalyService --> cached IsolationForest + business evidence
  +--> DocumentService --> extract / classify / chunk / embed
  |                        --> PostgreSQL + pgvector / hybrid retrieval
  +--> AssistantOrchestrator
         | deterministic privacy / policy gates
         | intent resolution
         | authorized backend tools
         +--> Gemini (cloud-allowed requests only)
         +--> Ollama (local privacy mode)
         +--> deterministic verified result if provider unavailable
```

Important design principles:
- The browser must not access PostgreSQL directly.
- Derive business scope from the authenticated session/token, not user-supplied chat text.
- Keep financial amounts and transaction facts sourced from backend tools.
- Privacy-sensitive requests must not be sent to cloud providers.
- Safety-critical controls (including irreversible card blocking and refusal to unblock) remain deterministic and server-side.
- Load trained artifacts once, verify checksums and reuse them; do not train models during API requests.
- Keep raw datasets, model binaries, private credentials and customer financial data out of public Git commits.

## 9. Performance engineering requirements for the AI assistant

“Fast” must be measured, not promised. The implementation agent should:

1. Profile the current request path before modifying it; record latency by stage (API, database/tool, model provider, serialization and frontend rendering).
2. Keep simple, deterministic financial intents on the backend-tool path and avoid an unnecessary Gemini round-trip for known intents such as current balance, recent transactions or a standard forecast.
3. Use Gemini only when natural-language interpretation or synthesis is genuinely required; set bounded request timeouts, bounded conversation history and a small maximum tool-call count.
4. Use local deterministic fallback for verified tool results when the provider is unavailable; never fabricate an AI answer or financial number.
5. Ensure synchronous/blocking work does not block the FastAPI event loop. Use bounded thread offloading for unavoidable blocking I/O; do not blindly convert the whole codebase or break SQLAlchemy session safety.
6. Add pagination and bounded result sizes to database-backed list and search endpoints; inspect query plans and indexes for hot paths.
7. Reuse loaded model artifacts and embedding clients; avoid loading a model on every request.
8. Cache only safe, business-scoped, read-only results with short TTLs and correct invalidation. Never share cached financial data across businesses.
9. Stream assistant text only if the configured provider and current API contract support it; retain the existing structured tool result and verified status.
10. Add request IDs, structured latency logs and failure reasons. Report measured p50/p95 latency and provider latency separately; do not claim a fixed response time on an external network.

## 10. Key repository source files

- Forecast training: `ml/training/train_forecast_models.py`
- Fraud training: `ml/training/train_fraud_models.py`
- Credit-risk training: `ml/training/train_risk_models.py`
- Training overview: `data/reports/ML_TRAINING_REPORT.md`
- Machine-readable reports: `data/reports/training/*.json`
- Dataset manifests: `data/manifests/*_manifest.json`
- Model registry: `data/models/registry.json`
- Forecast service: `backend/app/services/forecast_service.py`
- Anomaly service: `backend/app/services/anomaly_service.py`
- Assistant orchestrator: `backend/app/agent/orchestrator.py`
- Document upload API: `backend/app/api/documents.py`
- Frontend app routes: `frontend/src/app/*`
- Theme tokens and motion: `frontend/src/app/globals.css`

## 11. Accuracy and reporting rules

- Never call regression R² “accuracy percentage.”
- Never mix scaled MAE with currency amounts.
- Never imply the six datasets are merged into one model.
- Never say all model artifacts are deployed; distinguish live services from artifact-only experiments.
- Never claim user acceptance, penetration or document-retrieval testing passed without execution evidence.
- Never describe OTP as an implemented feature.
- Do not call anomaly flags proven fraud.
- Use the model registry and reports as the source of truth for exact metrics.
