'use client';

import { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  AlertTriangle,
  BookOpen,
  Boxes,
  Database,
  ExternalLink,
  FlaskConical,
  GitBranch,
  Layers,
  Network,
  ShieldCheck,
} from 'lucide-react';
import { useApi } from '@/hooks/useApi';
import { Badge, Card, CardHeader, Tabs, cn } from '@/components/ui';
import { ErrorState, PageHeader, PageSkeleton } from '@/components/states';
import { CHART_COLORS, ChartTooltip, axisProps, gridProps } from '@/components/charts';
import FlowDiagram from '@/components/lab/FlowDiagram';
import ModelExplorer from '@/components/lab/ModelExplorer';
import { Reveal } from '@/components/glass';
import {
  ANOMALY_DIAGRAM,
  ASSISTANT_DIAGRAM,
  MULTIMODAL_DIAGRAM,
  CAVEATS,
  DATASET_MAP_DIAGRAM,
  DATASET_MODELS,
  WORKFLOW_PIPELINES,
  DATASET_TEXT,
  DOCUMENT_DIAGRAM,
  FORECAST_DIAGRAM,
  LIMITATIONS,
  MODEL_FAMILIES,
  PIPELINE_STEPS,
  SYSTEM_DIAGRAM,
  WORKFLOW_LABEL,
  type Workflow,
} from '@/components/lab/content';

/* -------------------------------------------------------------------------- */
/* API contract (backend/app/api/intelligence_lab.py)                          */
/* -------------------------------------------------------------------------- */

type Scalar = string | number | boolean | null;

interface Dataset {
  id: string;
  workflow: Workflow;
  name: string | null;
  organisation: string;
  source: string;
  source_url: string;
  citation: string | null;
  rows: number | null;
  columns: number | null;
  task: string | null;
  target: string | null;
  license: string | null;
  download_date: string | null;
  feature_count: number | null;
  features_preview: string[];
  transformation_decisions: Record<string, Scalar>;
  prepared_note: string | null;
  quality: {
    columns: number | null;
    missing_total_cells: number | null;
    exact_duplicate_rows: number | null;
    positive_rate: number | null;
    target: string | null;
  } | null;
  manifest_path: string;
  quality_report_path: string;
  available: boolean;
}

type ServingState =
  | 'live'
  | 'candidate'
  | 'baseline'
  | 'experimental'
  | 'artifact_only'
  | 'evaluation_only'
  | 'deprecated'
  | string;

interface ClassMetrics {
  precision?: number;
  recall?: number;
  f1?: number;
  pr_auc?: number;
  roc_auc?: number;
  n?: number;
  n_positive?: number;
}

interface RegMetrics {
  mae?: number;
  rmse?: number;
  r2?: number;
  n?: number;
}

interface Model {
  id: string;
  model_type: string | null;
  task: string | null;
  dataset: string | null;
  target: string | null;
  status: string | null;
  selected: boolean;
  serving: { state: ServingState; note: string };
  trained_at: string | null;
  feature_count: number | null;
  features_preview: string[];
  hyperparameters: Record<string, Scalar>;
  training: Record<string, Scalar>;
  metrics: (ClassMetrics & Record<string, unknown>) | Record<string, RegMetrics>;
  all_candidates_test_metrics: Record<string, ClassMetrics> | null;
  leakage_audit_passed: boolean | null;
}

interface Summary {
  datasets: Dataset[];
  models: Model[];
  training: {
    forecasting: {
      protocol: Record<string, Scalar>;
      selection: { metric: string; scores: Record<string, number>; selected: string } | null;
      random_seed: number | null;
      series: Record<string, { days: number; date_range: string[]; windows: Record<string, number>; leakage_audit_passed: boolean }>;
    };
    fraud: {
      split_fractions: Record<string, number> | null;
      random_seed: number | null;
      paysim: { split: Record<string, Scalar>; duplicate_audit_passed: boolean | null; row_identity_duplicates_total: number | null };
      ulb: { split: Record<string, Scalar>; duplicate_audit_passed: boolean | null; row_identity_duplicates_total: number | null };
    };
    credit_risk: { split_rule: string | null; random_seed: number | null };
  };
  sources: string[];
}

/* -------------------------------------------------------------------------- */
/* Helpers                                                                     */
/* -------------------------------------------------------------------------- */

const REPO = 'https://github.com/Vishnu1333/FinMind/blob/main/';

const fmtInt = (n: number | null | undefined) => (n == null ? '—' : n.toLocaleString('en-MY'));
const fmt3 = (n: number | null | undefined) => (n == null ? '—' : n.toFixed(3));
const pct = (n: number | null | undefined, d = 2) => (n == null ? '—' : `${(n * 100).toFixed(d)}%`);

const SERVING_TONE: Record<string, 'positive' | 'primary' | 'neutral' | 'caution' | 'negative'> = {
  live: 'positive',
  candidate: 'primary',
  baseline: 'neutral',
  experimental: 'caution',
  artifact_only: 'neutral',
  evaluation_only: 'neutral',
  deprecated: 'negative',
};

const SERVING_LABEL: Record<string, string> = {
  live: 'Live',
  candidate: 'Candidate',
  baseline: 'Baseline',
  experimental: 'Experimental',
  artifact_only: 'Artifact only',
  evaluation_only: 'Evaluation only',
  deprecated: 'Deprecated',
};

function ServingBadge({ state }: { state: ServingState }) {
  return <Badge tone={SERVING_TONE[state] ?? 'neutral'}>{SERVING_LABEL[state] ?? state}</Badge>;
}

function humanKey(k: string) {
  return k.replace(/_/g, ' ').replace(/\bpct\b/, '%');
}

function Section({ icon, title, children, subtitle }: { icon: React.ReactNode; title: string; subtitle?: string; children: React.ReactNode }) {
  return (
    <section className="space-y-4">
      <div className="flex items-start gap-3">
        <span className="w-9 h-9 rounded-xl bg-primary-50 text-primary-600 flex items-center justify-center shrink-0">{icon}</span>
        <div>
          <h2 className="text-[16px] font-semibold text-ink-950">{title}</h2>
          {subtitle && <p className="text-[13px] text-ink-500 mt-0.5 max-w-3xl">{subtitle}</p>}
        </div>
      </div>
      {children}
    </section>
  );
}

const TABS = [
  { id: 'overview', label: 'Overview', icon: <Layers className="w-3.5 h-3.5" /> },
  { id: 'datasets', label: 'Datasets', icon: <Database className="w-3.5 h-3.5" /> },
  { id: 'models', label: 'Models', icon: <Boxes className="w-3.5 h-3.5" /> },
  { id: 'training', label: 'Training', icon: <GitBranch className="w-3.5 h-3.5" /> },
  { id: 'results', label: 'Results', icon: <FlaskConical className="w-3.5 h-3.5" /> },
  { id: 'architecture', label: 'Architecture', icon: <Network className="w-3.5 h-3.5" /> },
  { id: 'limits', label: 'Limitations', icon: <AlertTriangle className="w-3.5 h-3.5" /> },
];

/* -------------------------------------------------------------------------- */
/* Page                                                                        */
/* -------------------------------------------------------------------------- */

export default function IntelligenceLabPage() {
  const { data, loading, error, refetch } = useApi<Summary>('/intelligence-lab/summary');
  const [tab, setTab] = useState('overview');

  return (
    <div className="space-y-6">
      <PageHeader icon={<FlaskConical className="w-5 h-5" />} eyebrow="Project · research"
        title="Intelligence Lab"
        subtitle="How FinMind's models were built: the six public datasets, every model family, training protocol, results and limitations."
      />
      <Tabs tabs={TABS} active={tab} onChange={setTab} />

      {loading ? (
        <PageSkeleton />
      ) : error || !data ? (
        <Card>
          <ErrorState message={error ?? 'The project reports could not be loaded.'} onRetry={refetch} />
        </Card>
      ) : (
        <div key={tab} className="animate-fade-up space-y-8">
          {tab === 'overview' && <Overview data={data} />}
          {tab === 'datasets' && <Datasets data={data} />}
          {tab === 'models' && <Models data={data} />}
          {tab === 'training' && <Training data={data} />}
          {tab === 'results' && <Results data={data} />}
          {tab === 'architecture' && <Architecture />}
          {tab === 'limits' && <Limitations />}
          <p className="text-[11.5px] text-ink-400">
            Figures are read live from {data.sources.length} repository files, including{' '}
            <code className="text-ink-500">data/models/registry.json</code> and the dataset manifests. Public research data only;
            no customer records are shown.
          </p>
        </div>
      )}
    </div>
  );
}

/* ------------------------------- Overview -------------------------------- */

function Overview({ data }: { data: Summary }) {
  const totalRows = data.datasets.reduce((s, d) => s + (d.rows ?? 0), 0);
  const live = data.models.filter((m) => m.serving.state === 'live');
  const evaluated = data.models.filter((m) => m.serving.state !== 'deprecated');
  const stats = [
    { label: 'Public datasets', value: String(data.datasets.length), sub: 'in three separate workflows' },
    { label: 'Raw records', value: fmtInt(totalRows), sub: 'before preprocessing' },
    { label: 'Models evaluated', value: String(evaluated.length), sub: 'including baselines' },
    { label: 'Served live', value: String(live.length), sub: live.map((m) => m.model_type).join(' · ') },
  ];
  return (
    <>
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {stats.map((s, i) => (
          <Card key={s.label} className={cn('p-5 animate-fade-up', `stagger-${i + 1}`)}>
            <p className="text-[12px] font-medium uppercase tracking-wide text-ink-500">{s.label}</p>
            <p className="tabular mt-2 text-[24px] font-semibold tracking-tight text-ink-950">{s.value}</p>
            <p className="text-[12px] text-ink-500 mt-1 truncate" title={s.sub}>{s.sub}</p>
          </Card>
        ))}
      </div>

      <Section icon={<Layers className="w-4.5 h-4.5" />} title="What FinMind does" subtitle="A money tracker for small businesses, with six sub-systems that share one backend and one business-scoped database.">
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {[
            ['Financial management', 'Accounts, transactions, cards and cash flow for each business.'],
            ['Deep-learning forecasting', 'A GRU forecasts 14–90 days of net cash flow from the business\'s own history.'],
            ['Anomaly detection', 'Isolation Forest plus statistical evidence flags unusual payments for review.'],
            ['Document intelligence', 'Uploaded PDFs and text are chunked and stored for search with evidence.'],
            ['AI assistant', 'Answers come from backend tools; Gemini explains, privacy mode stays local.'],
            ['Security & privacy', 'JWT sessions, bcrypt passwords, business isolation, deterministic privacy gate.'],
          ].map(([t, d], i) => (
            <Card key={t} hover className={cn('p-4 animate-fade-up', `stagger-${(i % 6) + 1}`)}>
              <p className="text-[13.5px] font-semibold text-ink-900">{t}</p>
              <p className="text-[12.5px] text-ink-500 mt-1 leading-relaxed">{d}</p>
            </Card>
          ))}
        </div>
      </Section>

      <Section icon={<Network className="w-4.5 h-4.5" />} title="System architecture">
        <Card className="p-4 sm:p-6 overflow-x-auto">
          <FlowDiagram interactive title="FinMind system architecture" nodes={SYSTEM_DIAGRAM.nodes} edges={SYSTEM_DIAGRAM.edges} width={SYSTEM_DIAGRAM.w} height={SYSTEM_DIAGRAM.h} className="min-w-[640px]" />
        </Card>
      </Section>

      <Section icon={<Boxes className="w-4.5 h-4.5" />} title="Model status at a glance">
        <Card className="overflow-x-auto">
          <ModelTable models={data.models} />
        </Card>
      </Section>
    </>
  );
}

function ModelTable({ models }: { models: Model[] }) {
  return (
    <table className="w-full text-[13px] min-w-[640px]">
      <thead>
        <tr className="border-b border-line bg-surface-soft/60 text-left text-[11.5px] uppercase tracking-wide text-ink-500">
          <th className="px-5 py-2.5 font-semibold">Registry entry</th>
          <th className="px-3 py-2.5 font-semibold">Model</th>
          <th className="px-3 py-2.5 font-semibold">Task</th>
          <th className="px-3 py-2.5 font-semibold">Status</th>
        </tr>
      </thead>
      <tbody className="divide-y divide-line">
        {models.map((m) => (
          <tr key={m.id} className="hover:bg-surface-soft/50 transition-colors">
            <td className="px-5 py-2.5 font-mono text-[12px] text-ink-700">{m.id}</td>
            <td className="px-3 py-2.5 text-ink-900">{m.model_type}</td>
            <td className="px-3 py-2.5 text-ink-500">{m.task ? humanKey(m.task) : '—'}</td>
            <td className="px-3 py-2.5"><ServingBadge state={m.serving.state} /></td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/* ------------------------------- Datasets -------------------------------- */

function Datasets({ data }: { data: Summary }) {
  const models = data.models;
  return (
    <>
      <Card className="p-4 flex items-start gap-3 bg-primary-50/60 border-primary-500/25">
        <GitBranch className="w-4.5 h-4.5 text-primary-600 mt-0.5 shrink-0" />
        <p className="text-[13px] text-ink-700 leading-relaxed">
          The six datasets are <strong>not merged into one table</strong>. Each pair feeds its own workflow: two for
          forecasting, two for fraud and anomaly experiments, and two for credit risk.
        </p>
      </Card>

      <Card className="overflow-x-auto">
        <table className="w-full text-[13px] min-w-[720px]">
          <thead>
            <tr className="border-b border-line bg-surface-soft/60 text-left text-[11.5px] uppercase tracking-wide text-ink-500">
              <th className="px-5 py-2.5 font-semibold">Dataset</th>
              <th className="px-3 py-2.5 font-semibold">Workflow</th>
              <th className="px-3 py-2.5 font-semibold text-right">Raw rows</th>
              <th className="px-3 py-2.5 font-semibold text-right">Columns</th>
              <th className="px-3 py-2.5 font-semibold">Target</th>
              <th className="px-3 py-2.5 font-semibold">Licence</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {data.datasets.map((d) => (
              <tr key={d.id} className="hover:bg-surface-soft/50 transition-colors">
                <td className="px-5 py-2.5 font-medium text-ink-900">{d.name}</td>
                <td className="px-3 py-2.5 text-ink-600">{WORKFLOW_LABEL[d.workflow]}</td>
                <td className="px-3 py-2.5 text-right tabular text-ink-900">{fmtInt(d.rows)}</td>
                <td className="px-3 py-2.5 text-right tabular text-ink-600">{fmtInt(d.columns)}</td>
                <td className="px-3 py-2.5 text-ink-600">{d.target ?? '—'}</td>
                <td className="px-3 py-2.5 text-ink-500 text-[12px]">{d.license ?? '—'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>

      <div className="grid lg:grid-cols-2 gap-4">
        {data.datasets.map((d, i) => {
          const text = DATASET_TEXT[d.id];
          return (
            <Card key={d.id} hover className={cn('p-5 flex flex-col animate-fade-up', `stagger-${(i % 6) + 1}`)}>
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <h3 className="text-[15px] font-semibold text-ink-950">{d.name}</h3>
                  <p className="text-[12.5px] text-ink-500 mt-0.5">{d.organisation}</p>
                </div>
                <Badge tone={d.workflow === 'forecasting' ? 'primary' : d.workflow === 'fraud' ? 'caution' : 'neutral'}>
                  {WORKFLOW_LABEL[d.workflow]}
                </Badge>
              </div>

              <dl className="grid grid-cols-3 gap-3 mt-4">
                <div className="rounded-xl bg-surface-soft/70 px-3 py-2">
                  <dt className="text-[11px] uppercase tracking-wide text-ink-500">Raw rows</dt>
                  <dd className="tabular text-[15px] font-semibold text-ink-950">{fmtInt(d.rows)}</dd>
                </div>
                <div className="rounded-xl bg-surface-soft/70 px-3 py-2">
                  <dt className="text-[11px] uppercase tracking-wide text-ink-500">Features</dt>
                  <dd className="tabular text-[15px] font-semibold text-ink-950">{fmtInt(d.feature_count)}</dd>
                </div>
                <div className="rounded-xl bg-surface-soft/70 px-3 py-2">
                  <dt className="text-[11px] uppercase tracking-wide text-ink-500">
                    {d.quality?.positive_rate != null ? 'Positive rate' : 'Missing cells'}
                  </dt>
                  <dd className="tabular text-[15px] font-semibold text-ink-950">
                    {d.quality?.positive_rate != null ? pct(d.quality.positive_rate) : fmtInt(d.quality?.missing_total_cells)}
                  </dd>
                </div>
              </dl>

              {text && (
                <div className="mt-4 space-y-3 text-[12.5px] leading-relaxed">
                  <p className="text-ink-700"><span className="font-semibold text-ink-900">Why it was chosen. </span>{text.why}</p>
                  <div>
                    <p className="font-semibold text-ink-900">Preprocessing</p>
                    <ul className="mt-1 space-y-1 text-ink-600 list-disc pl-4">
                      {text.preprocessing.map((p) => <li key={p}>{p}</li>)}
                    </ul>
                  </div>
                  <p className="text-ink-700"><span className="font-semibold text-ink-900">Split. </span>{text.split}</p>
                </div>
              )}

              {Object.entries(d.transformation_decisions ?? {}).some(([, v]) => typeof v === 'number') && (
                <details className="mt-3 group rounded-xl border border-line/70 bg-surface-soft/40 px-3 py-2">
                  <summary className="cursor-pointer text-[12.5px] font-semibold text-ink-900 list-none flex items-center justify-between">
                    Cleaning record (from the manifest)
                    <span className="text-ink-400 transition-transform group-open:rotate-180">⌄</span>
                  </summary>
                  <dl className="mt-2 grid grid-cols-[1fr_auto] gap-x-3 gap-y-1 text-[12px]">
                    {Object.entries(d.transformation_decisions)
                      .filter(([, v]) => typeof v === 'number')
                      .slice(0, 10)
                      .map(([k, v]) => (
                        <div key={k} className="contents">
                          <dt className="text-ink-600">{humanKey(k)}</dt>
                          <dd className="tabular text-right text-ink-900">{fmtInt(v as number)}</dd>
                        </div>
                      ))}
                  </dl>
                </details>
              )}

              {(DATASET_MODELS[d.id] ?? []).length > 0 && (
                <div className="mt-3">
                  <p className="text-[12.5px] font-semibold text-ink-900">Training purpose &amp; evaluation</p>
                  <p className="text-[12px] text-ink-600 mt-0.5">
                    {d.task ? humanKey(d.task) : WORKFLOW_LABEL[d.workflow]} — target: {d.target ?? '—'}
                  </p>
                  <ul className="mt-1.5 space-y-1">
                    {(DATASET_MODELS[d.id] ?? [])
                      .map((id) => models.find((m) => m.id === id))
                      .filter((m): m is Model => !!m)
                      .map((m) => {
                        const rec = (m.metrics as Record<string, RegMetrics>).pooled_recursive_30d_scaled;
                        const cls = m.metrics as ClassMetrics;
                        return (
                          <li key={m.id} className="flex items-center justify-between gap-2 text-[11.5px]">
                            <span className="text-ink-700 truncate">
                              {m.model_type} <ServingBadge state={m.serving.state} />
                            </span>
                            <span className="tabular text-ink-500 shrink-0">
                              {rec
                                ? `scaled MAE ${fmt3(rec.mae)}`
                                : `PR-AUC ${fmt3(cls.pr_auc)} · ROC-AUC ${fmt3(cls.roc_auc)}`}
                            </span>
                          </li>
                        );
                      })}
                  </ul>
                  {d.workflow === 'forecasting' && (
                    <p className="text-[11px] text-ink-400 mt-1">Forecasting metrics are pooled over both retail series.</p>
                  )}
                </div>
              )}

              {d.features_preview.length > 0 && (
                <div className="mt-3 flex flex-wrap gap-1.5">
                  {d.features_preview.slice(0, 8).map((f) => (
                    <span key={f} className="rounded-md bg-ink-100/80 px-2 py-0.5 font-mono text-[11px] text-ink-600">{f}</span>
                  ))}
                  {(d.feature_count ?? 0) > 8 && <span className="text-[11px] text-ink-400 self-center">+{(d.feature_count ?? 0) - 8} more</span>}
                </div>
              )}

              <div className="mt-auto pt-4 border-t border-line mt-4 text-[12px] text-ink-500 space-y-1.5">
                <p>
                  Licence (as recorded): <span className="text-ink-700">{d.license ?? '—'}</span>. Check the source licence before
                  redistributing.
                </p>
                <div className="flex flex-wrap gap-x-4 gap-y-1">
                  <a href={d.source_url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-primary-600 hover:underline">
                    Public source <ExternalLink className="w-3 h-3" />
                  </a>
                  <a href={REPO + d.manifest_path} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-primary-600 hover:underline">
                    Manifest <ExternalLink className="w-3 h-3" />
                  </a>
                  <a href={REPO + d.quality_report_path} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-primary-600 hover:underline">
                    Quality report <ExternalLink className="w-3 h-3" />
                  </a>
                </div>
              </div>
            </Card>
          );
        })}
      </div>
    </>
  );
}

/* -------------------------------- Models --------------------------------- */

function Models({ data }: { data: Summary }) {
  const byId = useMemo(() => Object.fromEntries(data.models.map((m) => [m.id, m])), [data.models]);
  return (
    <>
      <ModelExplorer models={data.models as unknown as Parameters<typeof ModelExplorer>[0]['models']} />
      <h3 className="text-[15px] font-semibold text-ink-950 pt-2">Model families and registry entries</h3>
      <div className="grid lg:grid-cols-2 gap-4">
        {MODEL_FAMILIES.map((f, i) => {
          const entries = f.registryIds.map((id) => byId[id]).filter(Boolean) as Model[];
          return (
            <Card key={f.name} hover className={cn('p-5 animate-fade-up', `stagger-${(i % 6) + 1}`)}>
              <h3 className="text-[15px] font-semibold text-ink-950">{f.name}</h3>
              <p className="text-[12.5px] text-ink-700 mt-2 leading-relaxed">{f.learns}</p>
              <dl className="mt-3 grid grid-cols-[88px_1fr] gap-x-3 gap-y-1.5 text-[12.5px]">
                <dt className="text-ink-500">Inputs</dt>
                <dd className="text-ink-700">{f.inputs}</dd>
                <dt className="text-ink-500">Measured by</dt>
                <dd className="text-ink-700">{f.metric}</dd>
              </dl>
              <div className="mt-4 space-y-2">
                {entries.map((m) => (
                  <div key={m.id} className="flex items-start justify-between gap-3 rounded-xl bg-surface-soft/60 px-3 py-2">
                    <div className="min-w-0">
                      <p className="font-mono text-[11.5px] text-ink-700">{m.id}</p>
                      <p className="text-[11.5px] text-ink-500 truncate" title={m.dataset ?? ''}>{m.dataset}</p>
                      <p className="text-[11.5px] text-ink-500 mt-0.5">{m.serving.note}</p>
                    </div>
                    <ServingBadge state={m.serving.state} />
                  </div>
                ))}
              </div>
            </Card>
          );
        })}
      </div>
      <Card className="p-4 text-[12.5px] text-ink-600 leading-relaxed">
        <strong className="text-ink-900">Gemini and Ollama</strong> are language-model providers used by the assistant to explain
        answers. They were not trained on these datasets; every number they mention comes from FinMind&apos;s backend tools.
      </Card>
    </>
  );
}

/* ------------------------------- Training -------------------------------- */

function PipelineStrip() {
  return (
    <ol className="flex flex-wrap gap-2">
      {PIPELINE_STEPS.map((s, i) => (
        <li key={s} className={cn('flex items-center gap-2 animate-fade-up', `stagger-${(i % 6) + 1}`)}>
          <span className="flex items-center gap-2 rounded-xl border border-line bg-surface px-3 py-2 text-[12.5px] text-ink-800 shadow-[var(--shadow-card)]">
            <span className="tabular w-5 h-5 rounded-full bg-primary-50 text-primary-600 text-[11px] font-semibold flex items-center justify-center">{i + 1}</span>
            {s}
          </span>
          {i < PIPELINE_STEPS.length - 1 && <span aria-hidden className="text-ink-300">→</span>}
        </li>
      ))}
    </ol>
  );
}

function KV({ rows }: { rows: [string, React.ReactNode][] }) {
  return (
    <dl className="grid grid-cols-[minmax(120px,40%)_1fr] gap-x-4 gap-y-2 text-[12.5px]">
      {rows.map(([k, v]) => (
        <div key={k} className="contents">
          <dt className="text-ink-500">{k}</dt>
          <dd className="text-ink-800">{v}</dd>
        </div>
      ))}
    </dl>
  );
}

function Training({ data }: { data: Summary }) {
  const fc = data.training.forecasting;
  const gru = data.models.find((m) => m.id === 'finmind_gru');
  const hp = gru?.hyperparameters ?? {};
  const tr = gru?.training ?? {};
  const fr = data.training.fraud;
  const split = (p: { split: Record<string, Scalar> }) =>
    Object.entries(p.split)
      .map(([k, v]) => `${humanKey(k)}: ${typeof v === 'number' ? v.toLocaleString('en-MY') : v}`)
      .join(' · ');

  return (
    <>
      <Section icon={<GitBranch className="w-4.5 h-4.5" />} title="Common pipeline" subtitle="Every workflow follows the same order. The test set is used once, at the end.">
        <PipelineStrip />
      </Section>

      <div className="space-y-4">
        {WORKFLOW_PIPELINES.map((w, wi) => (
          <Reveal key={w.id} delay={wi * 80}>
            <Card className="p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-[15px] font-semibold text-ink-950">{w.title} pipeline</h3>
                <span className="text-[12px] text-ink-500">{w.outcome}</span>
              </div>
              <ol className="mt-4 grid grid-cols-3 sm:grid-cols-5 xl:grid-cols-9 gap-2">
                {w.steps.map((st, i) => (
                  <li
                    key={st.label}
                    className={cn(
                      'relative rounded-xl border px-2.5 py-2 animate-fade-up',
                      `stagger-${Math.min(i + 1, 6)}`,
                      w.tone === 'primary'
                        ? 'border-primary-500/25 bg-primary-50/50'
                        : w.tone === 'caution'
                          ? 'border-caution-500/25 bg-caution-50/50'
                          : 'border-accent-600/25 bg-surface-soft/60',
                    )}
                  >
                    <p className="text-[10.5px] font-semibold uppercase tracking-wide text-ink-500">
                      {i + 1}. {st.label}
                    </p>
                    <p className="text-[11.5px] text-ink-800 leading-snug mt-0.5">{st.detail}</p>
                  </li>
                ))}
              </ol>
              <div className="mt-3 h-1 rounded-full bg-ink-100 overflow-hidden" aria-hidden>
                <div className="h-full w-full grow-x brand-gradient" style={{ animationDuration: '1.4s' }} />
              </div>
            </Card>
          </Reveal>
        ))}
      </div>

      <div className="grid xl:grid-cols-3 gap-4">
        <Card className="p-5">
          <CardHeader accuracy="forecast" className="px-0 pt-0" title="Forecasting protocol" subtitle="Online Retail + Sample Superstore" />
          <KV
            rows={[
              ['Split', String(fc.protocol.split ?? '—').replace(/0\.15000+\d*/, '0.15')],
              ['Shuffling', String(fc.protocol.shuffling ?? '—')],
              ['Scaler', String(fc.protocol.scaler ?? '—')],
              ['Context window', `${fc.protocol.seq_len ?? '—'} days`],
              ['Seed', String(fc.random_seed ?? hp.random_seed ?? '—')],
              ['Hidden size', String(hp.hidden_size ?? '—')],
              ['Optimiser', `${hp.optimizer ?? '—'}, lr ${hp.lr ?? '—'}`],
              ['Epochs', `max ${hp.max_epochs ?? '—'}, patience ${hp.patience ?? '—'} (best epoch ${tr.best_epoch ?? '—'})`],
              ['Gradient clip', `±${hp.gradient_clip ?? '—'}`],
              ['Loss', String(hp.loss ?? '—')],
              ['Selection', String(fc.protocol.selection_metric ?? '—')],
            ]}
          />
          <div className="mt-4 space-y-1.5">
            {Object.entries(fc.series).map(([k, s]) => (
              <p key={k} className="text-[12px] text-ink-500">
                <span className="font-medium text-ink-700">{humanKey(k)}</span>: {fmtInt(s.days)} days ({s.date_range?.join(' → ')}),
                windows {s.windows?.train}/{s.windows?.val}/{s.windows?.test}
                {s.leakage_audit_passed && <ShieldCheck className="inline w-3.5 h-3.5 ml-1 text-positive-600" aria-label="leakage audit passed" />}
              </p>
            ))}
          </div>
        </Card>

        <Card className="p-5">
          <CardHeader accuracy="fraud" className="px-0 pt-0" title="Fraud protocol" subtitle="PaySim and ULB, trained separately" />
          <KV
            rows={[
              ['PaySim split', 'Chronological by step'],
              ['PaySim boundaries', split(fr.paysim) || '—'],
              ['ULB split', 'Chronological by exact Time; Time not a feature'],
              ['ULB boundaries', split(fr.ulb) || '—'],
              ['Excluded', 'Post-transaction balances, isFlaggedFraud'],
              ['Scaling', 'Fitted on training rows only'],
              ['Threshold', 'Tuned on validation only'],
              ['Duplicate audit', fr.paysim.duplicate_audit_passed && fr.ulb.duplicate_audit_passed ? `Passed (${fr.paysim.row_identity_duplicates_total ?? 0} cross-split duplicates)` : 'See report'],
            ]}
          />
        </Card>

        <Card className="p-5">
          <CardHeader accuracy="risk" className="px-0 pt-0" title="Credit-risk protocol" subtitle="UCI Default and German Credit" />
          <KV
            rows={[
              ['Data type', 'Snapshot tables, no timestamps'],
              ['Split', `${data.training.credit_risk.split_rule ?? 'stratified'} 70 / 15 / 15`],
              ['Seed', String(data.training.credit_risk.random_seed ?? '—')],
              ['Scaler', 'StandardScaler fitted on training rows only'],
              ['Selection', 'Validation PR-AUC'],
              ['Candidates', 'HistGradientBoosting, Logistic Regression'],
            ]}
          />
        </Card>
      </div>

      <Section icon={<Network className="w-4.5 h-4.5" />} title="Dataset-to-model mapping" subtitle="Hover or focus (Tab) a dataset, workflow or model to trace its path. The six datasets are never combined into one model.">
        <Card className="p-4 sm:p-6 overflow-x-auto">
          <FlowDiagram interactive title="Which dataset trains which model" nodes={DATASET_MAP_DIAGRAM.nodes} edges={DATASET_MAP_DIAGRAM.edges} width={DATASET_MAP_DIAGRAM.w} height={DATASET_MAP_DIAGRAM.h} className="min-w-[640px]" />
        </Card>
      </Section>
    </>
  );
}

/* -------------------------------- Results -------------------------------- */

function Results({ data }: { data: Summary }) {
  const sel = data.training.forecasting.selection;
  const forecastRows = data.models
    .filter((m) => m.task === 'forecasting' && m.serving.state !== 'deprecated')
    .map((m) => {
      const r = (m.metrics as Record<string, RegMetrics>).pooled_recursive_30d_scaled ?? {};
      return { name: (m.model_type ?? m.id).replace(' pooled OLS', ''), id: m.id, mae: r.mae, rmse: r.rmse, r2: r.r2, selected: m.selected, state: m.serving.state };
    })
    .sort((a, b) => (a.mae ?? 99) - (b.mae ?? 99));

  const isClass = (m: Model) => m.task !== 'forecasting' && m.serving.state !== 'deprecated';
  const classRows = data.models.filter(isClass).map((m) => {
    const c = m.metrics as ClassMetrics;
    return { id: m.id, name: m.model_type ?? m.id, dataset: m.dataset ?? '', task: m.task ?? '', state: m.serving.state, ...c };
  });
  const chartRows = classRows.map((r) => ({
    name: r.id.replace('finmind_', ''),
    Precision: r.precision,
    Recall: r.recall,
    F1: r.f1,
    'PR-AUC': r.pr_auc,
  }));
  const gru = forecastRows.find((r) => r.id === 'finmind_gru');

  return (
    <>
      <Section
        icon={<FlaskConical className="w-4.5 h-4.5" />}
        title="Forecast candidates"
        subtitle={`Selection metric: pooled recursive 30-day scaled MAE on the held-out test period. Selected: ${sel?.selected?.toUpperCase() ?? '—'}.`}
      >
        <div className="grid xl:grid-cols-5 gap-4">
          <Card className="p-5 xl:col-span-3">
            <div className="h-72">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={forecastRows} margin={{ top: 8, right: 8, bottom: 4, left: -8 }}>
                  <CartesianGrid {...gridProps} />
                  <XAxis dataKey="name" {...axisProps} interval={0} tick={{ ...axisProps.tick, fontSize: 10.5 }} />
                  <YAxis {...axisProps} label={{ value: 'scaled MAE', angle: -90, position: 'insideLeft', offset: 18, fill: 'var(--chart-axis)', fontSize: 11 }} />
                  <Tooltip content={<ChartTooltip formatter={(v) => v.toFixed(3)} />} cursor={{ fill: 'var(--surface-soft)' }} />
                  <Bar dataKey="mae" name="Scaled MAE" radius={[6, 6, 0, 0]} fill={CHART_COLORS.net} animationDuration={700} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </Card>
          <Card className="xl:col-span-2 overflow-x-auto">
            <table className="w-full text-[12.5px]">
              <thead>
                <tr className="border-b border-line text-left text-[11px] uppercase tracking-wide text-ink-500">
                  <th className="px-4 py-2.5 font-semibold">Model</th>
                  <th className="px-2 py-2.5 font-semibold text-right">MAE</th>
                  <th className="px-2 py-2.5 font-semibold text-right">RMSE</th>
                  <th className="px-4 py-2.5 font-semibold text-right">R²</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {forecastRows.map((r) => (
                  <tr key={r.id} className={cn(r.selected && 'bg-positive-50/60')}>
                    <td className="px-4 py-2 text-ink-900">
                      {r.name} {r.selected && <Badge tone="positive" className="ml-1">selected</Badge>}
                    </td>
                    <td className="px-2 py-2 text-right tabular">{fmt3(r.mae)}</td>
                    <td className="px-2 py-2 text-right tabular">{fmt3(r.rmse)}</td>
                    <td className="px-4 py-2 text-right tabular">{fmt3(r.r2)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>
        </div>
        {gru?.mae != null && (
          <p className="text-[12.5px] text-ink-600">
            The GRU was selected because it had the lowest recorded recursive 30-day scaled MAE ({fmt3(gru.mae)}). Its R² of{' '}
            {fmt3(gru.r2)} is a regression fit measure, not an accuracy percentage.
          </p>
        )}
      </Section>

      <Section icon={<ShieldCheck className="w-4.5 h-4.5" />} title="Classification results" subtitle="Held-out test set. Fraud and credit datasets are imbalanced, so precision, recall, F1 and PR-AUC matter more than accuracy.">
        <Card className="p-5">
          <div className="h-80">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartRows} margin={{ top: 8, right: 8, bottom: 4, left: -16 }}>
                <CartesianGrid {...gridProps} />
                <XAxis dataKey="name" {...axisProps} interval={0} tick={{ ...axisProps.tick, fontSize: 10 }} />
                <YAxis {...axisProps} domain={[0, 1]} />
                <Tooltip content={<ChartTooltip formatter={(v) => v.toFixed(3)} />} cursor={{ fill: 'var(--surface-soft)' }} />
                <Legend wrapperStyle={{ fontSize: 12, color: 'var(--ink-600)' }} />
                <Bar dataKey="Precision" fill={CHART_COLORS.palette[0]} radius={[4, 4, 0, 0]} animationDuration={700} />
                <Bar dataKey="Recall" fill={CHART_COLORS.palette[2]} radius={[4, 4, 0, 0]} animationDuration={700} />
                <Bar dataKey="F1" fill={CHART_COLORS.palette[4]} radius={[4, 4, 0, 0]} animationDuration={700} />
                <Bar dataKey="PR-AUC" fill={CHART_COLORS.palette[6]} radius={[4, 4, 0, 0]} animationDuration={700} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>
        <Card className="overflow-x-auto">
          <table className="w-full text-[12.5px] min-w-[860px]">
            <thead>
              <tr className="border-b border-line bg-surface-soft/60 text-left text-[11px] uppercase tracking-wide text-ink-500">
                <th className="px-5 py-2.5 font-semibold">Registry entry</th>
                <th className="px-3 py-2.5 font-semibold">Dataset</th>
                <th className="px-2 py-2.5 font-semibold text-right">Precision</th>
                <th className="px-2 py-2.5 font-semibold text-right">Recall</th>
                <th className="px-2 py-2.5 font-semibold text-right">F1</th>
                <th className="px-2 py-2.5 font-semibold text-right">PR-AUC</th>
                <th className="px-2 py-2.5 font-semibold text-right">ROC-AUC</th>
                <th className="px-2 py-2.5 font-semibold text-right">Test n (pos.)</th>
                <th className="px-5 py-2.5 font-semibold">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {classRows.map((r) => (
                <tr key={r.id} className="hover:bg-surface-soft/50 transition-colors">
                  <td className="px-5 py-2 font-mono text-[11.5px] text-ink-700">{r.id}</td>
                  <td className="px-3 py-2 text-ink-600 max-w-[220px] truncate" title={r.dataset}>{r.dataset}</td>
                  <td className="px-2 py-2 text-right tabular">{fmt3(r.precision)}</td>
                  <td className="px-2 py-2 text-right tabular">{fmt3(r.recall)}</td>
                  <td className="px-2 py-2 text-right tabular">{fmt3(r.f1)}</td>
                  <td className="px-2 py-2 text-right tabular">{fmt3(r.pr_auc)}</td>
                  <td className="px-2 py-2 text-right tabular">{fmt3(r.roc_auc)}</td>
                  <td className="px-2 py-2 text-right tabular text-ink-500">{fmtInt(r.n)} ({fmtInt(r.n_positive)})</td>
                  <td className="px-5 py-2"><ServingBadge state={r.state} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      </Section>

      <Card className="p-5 border-caution-500/30 bg-caution-50/50">
        <p className="text-[13px] font-semibold text-ink-900 flex items-center gap-2"><AlertTriangle className="w-4 h-4 text-caution-600" /> How to read these numbers</p>
        <ul className="mt-2 space-y-1.5 text-[12.5px] text-ink-700 list-disc pl-5">
          {CAVEATS.map((c) => <li key={c}>{c}</li>)}
        </ul>
      </Card>
    </>
  );
}

/* ------------------------------ Architecture ----------------------------- */

function Architecture() {
  const diagrams = [
    { title: 'Whole system', d: SYSTEM_DIAGRAM, note: 'The frontend only talks to FastAPI. Every query is scoped to the business in the user\'s token.' },
    { title: 'Forecast inference path', d: FORECAST_DIAGRAM, note: 'The registered GRU is loaded once per process and checksum-verified. Forecasts use the business\'s own history.' },
    { title: 'Anomaly path', d: ANOMALY_DIAGRAM, note: 'A model flag is only shown when statistics back it up; extreme outliers and duplicates are reported on their own.' },
    { title: 'Document ingestion', d: DOCUMENT_DIAGRAM, note: 'Failures set the document status to "error" with the reason, so nothing is wrongly marked as processed.' },
    { title: 'Assistant orchestration and privacy', d: ASSISTANT_DIAGRAM, note: 'Privacy and refusal rules run before any model. In privacy mode no cloud provider is called; answers come from the deterministic engine, optionally explained by a local Ollama model when one is running. Hover a node to trace its path.' },
    { title: 'Voice and photo assistant', d: MULTIMODAL_DIAGRAM, note: 'Live voice streams browser → Gemini with a short-lived token whose prompt and tools are locked by the server; tool calls run in FinMind against the signed-in business only. Recordings and photos pass the privacy gate and validation, are read by a provider, and every figure is checked by backend code. Media is processed in memory and never stored.' },
  ];
  return (
    <div className="space-y-6">
      {diagrams.map(({ title, d, note }) => (
        <Card key={title} className="p-5 overflow-x-auto">
          <CardHeader className="px-0 pt-0" title={title} subtitle={note} />
          <FlowDiagram interactive title={title} nodes={d.nodes} edges={d.edges} width={d.w} height={d.h} className="min-w-[640px]" />
        </Card>
      ))}
    </div>
  );
}

/* ------------------------------ Limitations ------------------------------ */

const LIMIT_TONE = {
  live: { tone: 'positive' as const, label: 'Live' },
  experimental: { tone: 'caution' as const, label: 'Experimental' },
  not_wired: { tone: 'neutral' as const, label: 'Not wired' },
  unverified: { tone: 'negative' as const, label: 'Limited / unverified' },
  future: { tone: 'primary' as const, label: 'Future work' },
};

function Limitations() {
  return (
    <div className="grid md:grid-cols-2 gap-4">
      {LIMITATIONS.map((l, i) => (
        <Card key={l.title} className={cn('p-5 animate-fade-up', `stagger-${(i % 6) + 1}`)}>
          <div className="flex items-center justify-between gap-3">
            <h3 className="text-[14px] font-semibold text-ink-950">{l.title}</h3>
            <Badge tone={LIMIT_TONE[l.status].tone}>{LIMIT_TONE[l.status].label}</Badge>
          </div>
          <p className="text-[12.5px] text-ink-600 mt-2 leading-relaxed">{l.text}</p>
        </Card>
      ))}
      <Card className="p-5 md:col-span-2 flex items-start gap-3">
        <BookOpen className="w-4.5 h-4.5 text-primary-600 mt-0.5 shrink-0" />
        <p className="text-[12.5px] text-ink-600 leading-relaxed">
          Full details: <a className="text-primary-600 hover:underline" href={`${REPO}data/reports/ML_TRAINING_REPORT.md`} target="_blank" rel="noreferrer">ML training report</a>{' '}
          and <a className="text-primary-600 hover:underline" href={`${REPO}docs/FINMIND_DATASET_MODEL_ARCHITECTURE.md`} target="_blank" rel="noreferrer">dataset and model architecture</a>.
        </p>
      </Card>
    </div>
  );
}
