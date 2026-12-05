/**
 * Explanatory text for the Intelligence Lab. Every NUMBER shown in the Lab
 * comes from the /intelligence-lab/summary API (registry, manifests and
 * training reports); this file only holds descriptions and diagram layouts.
 */
import type { DiagramEdge, DiagramNode } from './FlowDiagram';

export type Workflow = 'forecasting' | 'fraud' | 'credit_risk';

export const WORKFLOW_LABEL: Record<Workflow, string> = {
  forecasting: 'Cash-flow forecasting',
  fraud: 'Fraud & anomaly experiments',
  credit_risk: 'Credit risk',
};

export const DATASET_TEXT: Record<
  string,
  { why: string; preprocessing: string[]; split: string }
> = {
  online_retail: {
    why: 'Real daily transactions of a UK online retailer: a realistic SME revenue series with seasonality and quiet periods.',
    preprocessing: [
      'Aggregated to one revenue value per day (Quantity × UnitPrice).',
      'Cancelled invoices, returns and non-positive prices excluded from revenue.',
      'Calendar gaps filled with zero-revenue days so the series is continuous.',
      'Z-score scaling fitted on the training segment only.',
    ],
    split: 'Chronological 70 / 15 / 15, no shuffling.',
  },
  superstore: {
    why: 'A four-year daily sales series from a different business type, so the forecaster is not tuned to one shop only.',
    preprocessing: [
      'Order lines aggregated to daily sales.',
      'Missing calendar days filled with zero sales.',
      'Z-score scaling fitted on the training segment only.',
    ],
    split: 'Chronological 70 / 15 / 15, no shuffling.',
  },
  paysim: {
    why: 'Labelled mobile-money transactions at scale (6.36 M rows), with realistic transaction types and rare fraud.',
    preprocessing: [
      'Post-transaction balance fields removed (the dataset authors warn they leak the label).',
      'isFlaggedFraud excluded from predictors.',
      'Log amount, transaction type code and cyclic hour / day-of-week features.',
      'Scaler fitted on training rows only; threshold tuned on validation only.',
    ],
    split: 'Chronological by the simulation step column.',
  },
  ulb: {
    why: 'Real card transactions (anonymised as PCA components) with only 0.17 % fraud: a hard, imbalanced benchmark.',
    preprocessing: [
      'Time is used only to order the data and is excluded as a feature.',
      'Amount plus the 28 PCA components V1–V28 as inputs.',
      'Scaler fitted on training rows only; threshold tuned on validation only.',
    ],
    split: 'Chronological by exact Time boundaries.',
  },
  uci_default: {
    why: 'Repayment history of 30,000 credit-card clients, a standard credit-default benchmark.',
    preprocessing: [
      'Demographic, bill and payment-history columns as features.',
      'StandardScaler fitted on training rows only.',
    ],
    split: 'Stratified random 70 / 15 / 15, seed 42 (snapshot data, no timestamps).',
  },
  german_credit: {
    why: 'A small, classic credit-risk dataset that tests whether the approach works with very little data.',
    preprocessing: [
      'Categorical attributes encoded; numeric attributes scaled.',
      'StandardScaler fitted on training rows only.',
    ],
    split: 'Stratified random 70 / 15 / 15, seed 42 (snapshot data, no timestamps).',
  },
};

export interface ModelFamily {
  name: string;
  registryIds: string[];
  workflow: Workflow | 'anomaly';
  learns: string;
  inputs: string;
  metric: string;
}

export const MODEL_FAMILIES: ModelFamily[] = [
  {
    name: 'GRU (gated recurrent unit)',
    registryIds: ['finmind_gru'],
    workflow: 'forecasting',
    learns: 'Uses update and reset gates to decide how much of the last 14 days to keep when predicting the next day.',
    inputs: '14-day window of the scaled daily value.',
    metric: 'Pooled recursive 30-day scaled MAE (lower is better).',
  },
  {
    name: 'LSTM (long short-term memory)',
    registryIds: ['finmind_lstm'],
    workflow: 'forecasting',
    learns: 'A cell state with input, forget and output gates carries longer patterns through the window.',
    inputs: '14-day window of the scaled daily value.',
    metric: 'Pooled recursive 30-day scaled MAE.',
  },
  {
    name: 'Simple RNN',
    registryIds: ['finmind_rnn'],
    workflow: 'forecasting',
    learns: 'One hidden state updated day by day; the simplest recurrent model.',
    inputs: '14-day window of the scaled daily value.',
    metric: 'Pooled recursive 30-day scaled MAE.',
  },
  {
    name: 'AR(14) autoregression',
    registryIds: ['finmind_ar14'],
    workflow: 'forecasting',
    learns: 'A linear weighted sum of the last 14 days, fitted in closed form (least squares).',
    inputs: '14 lagged values.',
    metric: 'Pooled recursive 30-day scaled MAE.',
  },
  {
    name: 'Moving average (7) and naïve baselines',
    registryIds: ['finmind_ma7', 'finmind_naive'],
    workflow: 'forecasting',
    learns: 'No learning: repeat the last value, or the mean of the last 7 days. Any useful model must beat these.',
    inputs: 'Recent history only.',
    metric: 'Pooled recursive 30-day scaled MAE.',
  },
  {
    name: 'HistGradientBoosting classifier',
    registryIds: ['finmind_fraud_paysim', 'finmind_fraud_ulb_hgb', 'finmind_risk_credit'],
    workflow: 'fraud',
    learns: 'Hundreds of small decision trees, each correcting the previous ones; handles non-linear patterns.',
    inputs: 'Transaction features (fraud) or client attributes (credit).',
    metric: 'Precision, recall, F1, PR-AUC and ROC-AUC on a held-out test set.',
  },
  {
    name: 'Logistic regression',
    registryIds: ['finmind_fraud_ulb', 'finmind_risk_german'],
    workflow: 'fraud',
    learns: 'A weighted linear score turned into a probability; simple and easy to explain.',
    inputs: 'Scaled numeric features.',
    metric: 'Precision, recall, F1, PR-AUC and ROC-AUC.',
  },
  {
    name: 'Isolation Forest',
    registryIds: ['finmind_anomaly', 'finmind_fraud_ulb_iforest'],
    workflow: 'anomaly',
    learns: 'Unsupervised: random trees isolate unusual points quickly, so a short path means "unusual". No labels needed.',
    inputs: 'Log amount and time-of-day / day-of-week features (live model).',
    metric: 'ROC-AUC and PR-AUC against the fraud labels (for evaluation only).',
  },
];

export const PIPELINE_STEPS = [
  'Dataset source',
  'Validation & quality report',
  'Cleaning & transformation',
  'Feature engineering',
  'Train / validation / test split',
  'Scaler fitted on train only',
  'Model training',
  'Early stopping / candidate selection',
  'Held-out test evaluation',
  'Registry + checksum',
  'Inference service',
];

// ---------------------------------------------------------------------------
// Diagrams (coordinates in SVG user units)
// ---------------------------------------------------------------------------

export const SYSTEM_DIAGRAM: { nodes: DiagramNode[]; edges: DiagramEdge[]; w: number; h: number } = {
  w: 900,
  h: 330,
  nodes: [
    { id: 'ui', x: 20, y: 138, label: 'Next.js / React', sub: 'TypeScript frontend', tone: 'primary' },
    { id: 'api', x: 220, y: 138, label: 'FastAPI', sub: 'JWT, business scope', tone: 'primary' },
    { id: 'svc', x: 430, y: 40, label: 'Domain services', sub: 'accounts · analytics', tone: 'neutral' },
    { id: 'ml', x: 430, y: 138, label: 'ML inference', sub: 'forecast · anomaly', tone: 'accent' },
    { id: 'agent', x: 430, y: 236, label: 'Assistant', sub: 'orchestrator + tools', tone: 'caution' },
    { id: 'db', x: 680, y: 20, w: 190, label: 'PostgreSQL + pgvector', sub: 'records · embeddings', tone: 'positive' },
    { id: 'reg', x: 680, y: 118, w: 190, label: 'Model registry', sub: 'checksum-verified artifacts', tone: 'accent' },
    { id: 'gem', x: 680, y: 206, w: 190, h: 46, label: 'Gemini (cloud)', tone: 'neutral' },
    { id: 'oll', x: 680, y: 266, w: 190, h: 46, label: 'Ollama (local)', tone: 'neutral' },
  ],
  edges: [
    { from: 'ui', to: 'api', label: 'HTTPS' },
    { from: 'api', to: 'svc' },
    { from: 'api', to: 'ml' },
    { from: 'api', to: 'agent' },
    { from: 'svc', to: 'db' },
    { from: 'ml', to: 'reg' },
    { from: 'agent', to: 'gem', label: 'non-private' },
    { from: 'agent', to: 'oll', dashed: true },
  ],
};

export const FORECAST_DIAGRAM = {
  w: 900,
  h: 150,
  nodes: [
    { id: 'tx', x: 10, y: 48, w: 140, label: 'Transactions', sub: 'this business only', tone: 'neutral' },
    { id: 'daily', x: 185, y: 48, w: 140, label: 'Daily net series', sub: 'calendar filled', tone: 'neutral' },
    { id: 'scale', x: 360, y: 48, w: 140, label: 'Z-score', sub: 'business history', tone: 'primary' },
    { id: 'gru', x: 535, y: 48, w: 150, label: 'Registered GRU', sub: 'loaded once', tone: 'accent' },
    { id: 'out', x: 720, y: 48, w: 165, label: '14–90 day forecast', sub: 'recursive + provenance', tone: 'positive' },
  ] as DiagramNode[],
  edges: [
    { from: 'tx', to: 'daily' },
    { from: 'daily', to: 'scale' },
    { from: 'scale', to: 'gru', label: 'last 14 days' },
    { from: 'gru', to: 'out' },
  ] as DiagramEdge[],
};

export const ANOMALY_DIAGRAM = {
  w: 900,
  h: 190,
  nodes: [
    { id: 'tx', x: 10, y: 66, w: 140, label: 'Debit transaction', tone: 'neutral' },
    { id: 'if', x: 200, y: 10, w: 170, label: 'Isolation Forest', sub: 'finmind_anomaly', tone: 'accent' },
    { id: 'stat', x: 200, y: 122, w: 170, label: 'Statistical evidence', sub: 'z-score · ×median · hour', tone: 'primary' },
    { id: 'dup', x: 420, y: 122, w: 160, label: 'Duplicate check', sub: '72-hour window', tone: 'neutral' },
    { id: 'rule', x: 420, y: 10, w: 160, label: 'Decision rule', sub: 'flag AND evidence', tone: 'caution' },
    { id: 'out', x: 640, y: 66, w: 240, label: 'Flag for review', sub: 'with plain-English reasons', tone: 'negative' },
  ] as DiagramNode[],
  edges: [
    { from: 'tx', to: 'if' },
    { from: 'tx', to: 'stat' },
    { from: 'if', to: 'rule' },
    { from: 'stat', to: 'rule' },
    { from: 'stat', to: 'dup', dashed: true },
    { from: 'rule', to: 'out' },
    { from: 'dup', to: 'out' },
  ] as DiagramEdge[],
};

export const DOCUMENT_DIAGRAM = {
  w: 900,
  h: 150,
  nodes: [
    { id: 'up', x: 10, y: 48, w: 130, label: 'Upload', sub: 'PDF / TXT ≤ 5 MB', tone: 'neutral' },
    { id: 'ex', x: 170, y: 48, w: 130, label: 'Extraction', sub: 'page-aware', tone: 'primary' },
    { id: 'cl', x: 330, y: 48, w: 130, label: 'Classification', sub: 'rule-based', tone: 'primary' },
    { id: 'ch', x: 490, y: 48, w: 130, label: 'Chunking', sub: '1,000 / 200 overlap', tone: 'primary' },
    { id: 'em', x: 650, y: 48, w: 110, label: 'Embedding', tone: 'accent' },
    { id: 'db', x: 785, y: 48, w: 105, label: 'pgvector', tone: 'positive' },
  ] as DiagramNode[],
  edges: [
    { from: 'up', to: 'ex' },
    { from: 'ex', to: 'cl' },
    { from: 'cl', to: 'ch' },
    { from: 'ch', to: 'em' },
    { from: 'em', to: 'db' },
  ] as DiagramEdge[],
};

export const ASSISTANT_DIAGRAM = {
  w: 900,
  h: 230,
  nodes: [
    { id: 'msg', x: 10, y: 88, w: 120, label: 'Message', tone: 'neutral' },
    { id: 'pol', x: 165, y: 88, w: 150, label: 'Privacy & policy', sub: 'deterministic, first', tone: 'caution' },
    { id: 'int', x: 350, y: 88, w: 140, label: 'Intent resolver', tone: 'primary' },
    { id: 'gem', x: 530, y: 14, w: 170, label: 'Gemini + tools', sub: 'bounded rounds, timeout', tone: 'accent' },
    { id: 'det', x: 530, y: 162, w: 170, label: 'Deterministic engine', sub: 'privacy / fallback', tone: 'positive' },
    { id: 'tools', x: 740, y: 88, w: 150, label: 'Backend tools', sub: 'business-scoped data', tone: 'neutral' },
  ] as DiagramNode[],
  edges: [
    { from: 'msg', to: 'pol' },
    { from: 'pol', to: 'int', label: 'refuse unsafe' },
    { from: 'int', to: 'gem', label: 'cloud allowed' },
    { from: 'int', to: 'det', label: 'private' },
    { from: 'gem', to: 'tools' },
    { from: 'det', to: 'tools' },
  ] as DiagramEdge[],
};

export const MULTIMODAL_DIAGRAM = {
  w: 940,
  h: 400,
  nodes: [
    { id: 'mic', x: 10, y: 14, w: 150, label: 'Microphone', sub: 'AudioWorklet · 16 kHz PCM', tone: 'neutral' },
    { id: 'cam', x: 10, y: 150, w: 150, label: 'Photo / camera', sub: 'rotate · crop · EXIF removed', tone: 'neutral' },
    { id: 'gate', x: 205, y: 150, w: 170, label: 'Privacy gate', sub: 'no cloud when private', tone: 'caution' },
    { id: 'val', x: 205, y: 282, w: 170, label: 'Media validation', sub: 'size · signature · pixels · rate', tone: 'caution' },
    { id: 'tok', x: 205, y: 14, w: 170, label: 'Live token', sub: 'single-use, setup locked', tone: 'caution' },
    { id: 'live', x: 420, y: 14, w: 170, label: 'Gemini Live', sub: 'voice in/out · barge-in', tone: 'accent' },
    { id: 'stt', x: 420, y: 106, w: 170, label: 'Transcription', sub: 'Gemini · local Whisper', tone: 'accent' },
    { id: 'vis', x: 420, y: 216, w: 170, label: 'Vision reader', sub: 'Gemini · local Ollama', tone: 'accent' },
    { id: 'chk', x: 420, y: 326, w: 170, label: 'Backend checks', sub: 'math · injection · masking', tone: 'positive' },
    { id: 'orch', x: 640, y: 106, w: 160, label: 'Orchestrator', sub: 'voice can’t confirm', tone: 'primary' },
    { id: 'relay', x: 640, y: 14, w: 160, label: 'Tool relay', sub: 'read-only allowlist', tone: 'primary' },
    { id: 'srch', x: 640, y: 236, w: 160, label: 'Search with Photo', sub: 'OCR text · own docs', tone: 'primary' },
    { id: 'db', x: 840, y: 150, w: 90, h: 70, label: 'Verified data', sub: 'by business', tone: 'positive' },
  ] as DiagramNode[],
  edges: [
    { from: 'mic', to: 'tok', label: 'live' },
    { from: 'tok', to: 'live' },
    { from: 'live', to: 'relay', label: 'tool call' },
    { from: 'relay', to: 'db' },
    { from: 'mic', to: 'gate', label: 'record', dashed: true },
    { from: 'cam', to: 'gate' },
    { from: 'gate', to: 'val' },
    { from: 'val', to: 'stt' },
    { from: 'val', to: 'vis' },
    { from: 'stt', to: 'orch', label: 'text' },
    { from: 'orch', to: 'db' },
    { from: 'vis', to: 'chk' },
    { from: 'chk', to: 'srch' },
    { from: 'srch', to: 'db' },
  ] as DiagramEdge[],
};

export const DATASET_MAP_DIAGRAM = {
  w: 900,
  h: 300,
  nodes: [
    { id: 'or', x: 10, y: 10, w: 190, h: 44, label: 'Online Retail', tone: 'neutral' },
    { id: 'ss', x: 10, y: 60, w: 190, h: 44, label: 'Sample Superstore', tone: 'neutral' },
    { id: 'ps', x: 10, y: 128, w: 190, h: 44, label: 'PaySim', tone: 'neutral' },
    { id: 'ulb', x: 10, y: 178, w: 190, h: 44, label: 'ULB Credit Card Fraud', tone: 'neutral' },
    { id: 'uci', x: 10, y: 228, w: 190, h: 30, label: 'UCI Default', tone: 'neutral' },
    { id: 'ger', x: 10, y: 264, w: 190, h: 30, label: 'German Credit', tone: 'neutral' },
    { id: 'wf', x: 300, y: 35, w: 200, label: 'Forecasting workflow', sub: 'pooled daily series', tone: 'primary' },
    { id: 'wr', x: 300, y: 150, w: 200, label: 'Fraud / anomaly workflow', sub: 'separate per dataset', tone: 'caution' },
    { id: 'wc', x: 300, y: 236, w: 200, label: 'Credit-risk workflow', sub: 'separate per dataset', tone: 'accent' },
    { id: 'mf', x: 600, y: 35, w: 280, label: 'RNN · LSTM · GRU · AR(14)', sub: 'GRU served live', tone: 'positive' },
    { id: 'mr', x: 600, y: 150, w: 280, label: 'HistGB · LogReg · Isolation Forest', sub: 'IForest (PaySim) served live', tone: 'positive' },
    { id: 'mc', x: 600, y: 236, w: 280, label: 'HistGB · LogReg', sub: 'artifact only', tone: 'neutral' },
  ] as DiagramNode[],
  edges: [
    { from: 'or', to: 'wf' },
    { from: 'ss', to: 'wf' },
    { from: 'ps', to: 'wr' },
    { from: 'ulb', to: 'wr' },
    { from: 'uci', to: 'wc' },
    { from: 'ger', to: 'wc' },
    { from: 'wf', to: 'mf' },
    { from: 'wr', to: 'mr' },
    { from: 'wc', to: 'mc' },
  ] as DiagramEdge[],
};

export const LIMITATIONS: { status: 'live' | 'experimental' | 'not_wired' | 'unverified' | 'future'; title: string; text: string }[] = [
  { status: 'live', title: 'Cash-flow forecasting', text: 'The registry-selected GRU is loaded once per process and forecasts from each business\'s own history. It is never retrained on a request.' },
  { status: 'live', title: 'Anomaly flags', text: 'The PaySim-trained Isolation Forest is combined with business-relative statistics. A flag is a prompt for review, not a verdict of fraud.' },
  { status: 'experimental', title: 'Supervised fraud classifiers', text: 'PaySim and ULB classifiers are public-dataset experiments. No live API route calls them, because FinMind transactions do not carry the same features.' },
  { status: 'not_wired', title: 'Credit-risk models', text: 'Stored as artifacts only. FinMind has no live credit-application data, so no page uses them.' },
  { status: 'unverified', title: 'Document question answering', text: 'Upload, extraction, chunking and storage are implemented. Without an embedding API key a hash-based vector is used, which is not semantic, so answer quality depends on keyword matching.' },
  { status: 'unverified', title: 'Two-factor authentication', text: 'The Settings toggle stores a preference only. Sign-in uses email and password with short-lived JWT tokens.' },
  { status: 'live', title: 'Voice and photo assistant', text: 'English and Telugu voice input (Gemini), Gemini Live two-way voice with interruption, and photo reading for invoices, receipts, statements and charts. Values read from photos stay labelled unverified until the user confirms them, and are never written to records.' },
  { status: 'unverified', title: 'Search with Photo', text: 'Text-based: the photo is read into fields and matched against the text of the business\'s own documents. No image-embedding model is configured, so it does not compare pictures.' },
  { status: 'not_wired', title: 'Private voice and photos', text: 'Privacy mode never sends media to the cloud. It needs a local speech model (faster-whisper) and a vision-capable Ollama model; neither is installed on this server, so private voice and photo reading report themselves unavailable.' },
  { status: 'future', title: 'User study', text: 'No SME field trial or user-acceptance test has been run yet.' },
];

export const CAVEATS = [
  'R² = 0.2664 for the GRU is a regression fit measure. It is not "26.64 % accuracy".',
  'MAE values are on the z-scored (scaled) series used for model selection. They are not ringgit amounts.',
  'ULB fraud models have low precision at the chosen threshold, so their alerts would need human review.',
  'PaySim and ULB have very different fraud rates. Do not compare their scores as if the class balance were the same.',
  'Gemini and Ollama are inference providers only. They were not trained on these six datasets.',
];

// ---------------------------------------------------------------------------
// Separate pipelines per workflow (datasets are never merged across workflows)
// ---------------------------------------------------------------------------
export const WORKFLOW_PIPELINES: {
  id: Workflow;
  title: string;
  tone: 'primary' | 'caution' | 'accent';
  outcome: string;
  steps: { label: string; detail: string }[];
}[] = [
  {
    id: 'forecasting',
    title: 'Forecasting',
    tone: 'primary',
    outcome: 'GRU selected and served live by the forecast service.',
    steps: [
      { label: 'Collect', detail: 'Online Retail + Sample Superstore' },
      { label: 'Clean', detail: 'daily revenue; gaps filled with 0' },
      { label: 'Features', detail: '14-day windows, z-score on train' },
      { label: 'Split', detail: 'chronological 70/15/15' },
      { label: 'Train', detail: 'RNN · LSTM · GRU · AR(14)' },
      { label: 'Validate', detail: 'early stopping on validation' },
      { label: 'Evaluate', detail: '30-day recursive scaled MAE' },
      { label: 'Registry', detail: 'checksum-verified artifact' },
      { label: 'Inference', detail: 'your business history in' },
    ],
  },
  {
    id: 'fraud',
    title: 'Fraud / anomaly',
    tone: 'caution',
    outcome: 'Isolation Forest (PaySim) served live with statistical evidence; supervised models experimental.',
    steps: [
      { label: 'Collect', detail: 'PaySim and ULB, separately' },
      { label: 'Clean', detail: 'leaky balance fields dropped' },
      { label: 'Features', detail: 'log amount, cyclic time / V1–V28' },
      { label: 'Split', detail: 'chronological by step / Time' },
      { label: 'Train', detail: 'IForest · HistGB · LogReg' },
      { label: 'Validate', detail: 'threshold tuned on validation' },
      { label: 'Evaluate', detail: 'PR-AUC on held-out test' },
      { label: 'Registry', detail: 'artifacts + audit flags' },
      { label: 'Inference', detail: 'IForest + evidence rules' },
    ],
  },
  {
    id: 'credit_risk',
    title: 'Credit risk',
    tone: 'accent',
    outcome: 'Artifacts only — no live API scores credit risk.',
    steps: [
      { label: 'Collect', detail: 'UCI Default and German Credit' },
      { label: 'Clean', detail: 'encode categoricals' },
      { label: 'Features', detail: 'scaled on train only' },
      { label: 'Split', detail: 'stratified 70/15/15, seed 42' },
      { label: 'Train', detail: 'HistGB · LogReg' },
      { label: 'Validate', detail: 'model choice on validation' },
      { label: 'Evaluate', detail: 'PR-AUC · ROC-AUC on test' },
      { label: 'Registry', detail: 'artifact stored' },
      { label: 'Inference', detail: 'not served' },
    ],
  },
];

/** Which registry models were trained/evaluated on each dataset. */
export const DATASET_MODELS: Record<string, string[]> = {
  online_retail: ['finmind_gru', 'finmind_lstm', 'finmind_rnn', 'finmind_ar14', 'finmind_ma7', 'finmind_naive'],
  superstore: ['finmind_gru', 'finmind_lstm', 'finmind_rnn', 'finmind_ar14', 'finmind_ma7', 'finmind_naive'],
  paysim: ['finmind_anomaly', 'finmind_fraud_paysim'],
  ulb: ['finmind_fraud_ulb', 'finmind_fraud_ulb_hgb', 'finmind_fraud_ulb_iforest'],
  uci_default: ['finmind_risk_credit'],
  german_credit: ['finmind_risk_german'],
};
