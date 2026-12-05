'use client';

/**
 * Interactive model explorer: an original vector concept diagram for each of
 * the nine architectures FinMind trained or compared, plus the matching
 * registry entries and their real measured metrics. Diagrams explain the idea
 * of each model; they are not drawings of the exact trained weights.
 */
import { useState } from 'react';
import { cn } from '@/components/ui';

type Tone = 'primary' | 'accent' | 'positive' | 'caution' | 'neutral';

const FILL: Record<Tone, [string, string, string]> = {
  primary: ['var(--primary-50)', 'var(--primary-500)', 'var(--primary-600)'],
  accent: ['color-mix(in srgb, var(--accent-400) 16%, var(--surface))', 'var(--accent-600)', 'var(--accent-600)'],
  positive: ['var(--positive-50)', 'var(--positive-500)', 'var(--positive-600)'],
  caution: ['var(--caution-50)', 'var(--caution-500)', 'var(--caution-600)'],
  neutral: ['var(--surface)', 'var(--ink-300)', 'var(--ink-800)'],
};

function Box({ x, y, w = 70, h = 34, label, sub, tone = 'neutral', i = 0 }: { x: number; y: number; w?: number; h?: number; label: string; sub?: string; tone?: Tone; i?: number }) {
  const [f, s, t] = FILL[tone];
  return (
    <g className="diagram-node" style={{ animationDelay: `${i * 60}ms` }}>
      <rect x={x} y={y} width={w} height={h} rx={9} fill={f} stroke={s} strokeWidth={1.2} />
      <text x={x + w / 2} y={y + (sub ? h / 2 - 2 : h / 2 + 4)} textAnchor="middle" fontSize={11} fontWeight={600} fill={t}>
        {label}
      </text>
      {sub && (
        <text x={x + w / 2} y={y + h / 2 + 10} textAnchor="middle" fontSize={8.5} fill="var(--ink-500)">
          {sub}
        </text>
      )}
    </g>
  );
}

function Gate({ x, y, label, tone = 'caution', i = 0 }: { x: number; y: number; label: string; tone?: Tone; i?: number }) {
  const [f, s, t] = FILL[tone];
  return (
    <g className="diagram-node" style={{ animationDelay: `${i * 60}ms` }}>
      <circle cx={x} cy={y} r={13} fill={f} stroke={s} strokeWidth={1.2} />
      <text x={x} y={y + 4} textAnchor="middle" fontSize={10.5} fontWeight={700} fill={t}>
        {label}
      </text>
    </g>
  );
}

function Edge({ d, i = 0, flow = false, dashed = false }: { d: string; i?: number; flow?: boolean; dashed?: boolean }) {
  return (
    <>
      <path
        d={d}
        fill="none"
        stroke="var(--ink-400)"
        strokeWidth={1.3}
        markerEnd="url(#mx-arrow)"
        strokeDasharray={dashed ? '4 4' : undefined}
        className={dashed ? undefined : 'diagram-edge'}
        style={{ ['--dash' as string]: 320, animationDelay: `${150 + i * 70}ms` }}
      />
      {flow && <path d={d} fill="none" stroke="var(--primary-500)" strokeWidth={2} className="flow-path" />}
    </>
  );
}

function Caption({ x, y, children }: { x: number; y: number; children: string }) {
  return (
    <text x={x} y={y} textAnchor="middle" fontSize={9.5} fill="var(--ink-500)">
      {children}
    </text>
  );
}

/* --------------------------- concept diagrams --------------------------- */

const RNN = () => (
  <>
    {[0, 1, 2].map((k) => (
      <g key={k}>
        <Box x={40 + k * 110} y={66} w={66} label="tanh cell" tone="primary" i={k} />
        <Box x={48 + k * 110} y={138} w={50} h={26} label={`x(t${k === 2 ? '' : k === 1 ? '−1' : '−2'})`} i={k + 3} />
        <Edge d={`M ${73 + k * 110} 138 L ${73 + k * 110} 102`} i={k} />
      </g>
    ))}
    <Edge d="M 106 83 L 150 83" i={3} flow />
    <Edge d="M 216 83 L 260 83" i={4} flow />
    <Edge d="M 326 83 L 362 83" i={5} />
    <Box x={364} y={66} w={60} label="ŷ next" tone="positive" i={6} />
    <Caption x={212} y={40}>one hidden state h carried from step to step</Caption>
  </>
);

const LSTM = () => (
  <>
    <Edge d="M 30 46 L 400 46" i={0} flow />
    <Caption x={215} y={34}>cell state c — the long-term memory path</Caption>
    <Gate x={120} y={46} label="×" tone="neutral" i={1} />
    <Gate x={210} y={46} label="+" tone="neutral" i={2} />
    <Gate x={90} y={110} label="σ" i={3} />
    <Gate x={170} y={110} label="σ" i={4} />
    <Gate x={210} y={110} label="tanh" tone="accent" i={5} />
    <Gate x={300} y={110} label="σ" i={6} />
    <Edge d="M 90 97 L 116 58" i={2} />
    <Edge d="M 170 97 L 204 58" i={3} />
    <Edge d="M 210 97 L 210 60" i={4} />
    <Edge d="M 300 97 L 330 80" i={5} />
    <Box x={318} y={66} w={86} h={28} label="h = o·tanh(c)" tone="positive" i={7} />
    <Caption x={90} y={140}>forget</Caption>
    <Caption x={190} y={140}>input + candidate</Caption>
    <Caption x={300} y={140}>output</Caption>
    <Edge d="M 40 160 L 380 160" i={6} dashed />
    <Caption x={210} y={176}>inputs: previous h + today&apos;s scaled value</Caption>
  </>
);

const GRU = () => (
  <>
    <Edge d="M 30 50 L 286 50" i={0} flow />
    <Edge d="M 314 50 L 400 50" i={6} />
    <Caption x={215} y={36}>hidden state h — blended, not overwritten</Caption>
    <Gate x={110} y={115} label="r" i={1} />
    <Gate x={200} y={115} label="z" i={2} />
    <Box x={250} y={98} w={70} label="h̃ candidate" tone="accent" i={3} />
    <Gate x={300} y={50} label="⊕" tone="neutral" i={4} />
    <Edge d="M 110 102 L 110 64" i={1} />
    <Edge d="M 200 102 L 290 60" i={2} />
    <Edge d="M 285 98 L 298 64" i={3} />
    <Box x={330} y={98} w={90} h={30} label="(1−z)·h + z·h̃" tone="positive" i={5} />
    <Edge d="M 312 60 L 360 98" i={5} />
    <Caption x={110} y={148}>reset gate r</Caption>
    <Caption x={200} y={148}>update gate z</Caption>
    <Caption x={210} y={176}>fewer gates than LSTM → fewer parameters; served live</Caption>
  </>
);

const AR14 = () => (
  <>
    {Array.from({ length: 14 }).map((_, k) => (
      <rect
        key={k}
        x={20 + k * 19}
        y={70}
        width={15}
        height={30}
        rx={3}
        className="diagram-node"
        style={{ animationDelay: `${k * 25}ms` }}
        fill="var(--primary-50)"
        stroke="var(--primary-500)"
        strokeWidth={1}
      />
    ))}
    <Caption x={150} y={60}>y(t−14) … y(t−1)</Caption>
    <Edge d="M 290 85 L 318 85" i={2} flow />
    <Box x={320} y={66} w={68} label="Σ wᵢ·y + b" tone="accent" i={3} />
    <Edge d="M 388 85 L 400 85" i={4} />
    <Caption x={210} y={130}>one learned weight per lag, fitted by pooled least squares</Caption>
    <Caption x={210} y={146}>a linear baseline the neural models must beat</Caption>
  </>
);

const MA7 = () => (
  <>
    {Array.from({ length: 7 }).map((_, k) => (
      <rect
        key={k}
        x={60 + k * 28}
        y={70}
        width={22}
        height={30}
        rx={4}
        className="diagram-node"
        style={{ animationDelay: `${k * 40}ms` }}
        fill="var(--surface-soft)"
        stroke="var(--ink-300)"
      />
    ))}
    <Caption x={146} y={60}>last 7 days</Caption>
    <Edge d="M 260 85 L 296 85" i={2} flow />
    <Box x={298} y={66} w={80} label="mean of 7" tone="primary" i={3} />
    <Caption x={210} y={130}>no training — a comparison baseline</Caption>
  </>
);

const NAIVE = () => (
  <>
    <Box x={110} y={66} w={70} label="y(t)" sub="today" i={0} />
    <Edge d="M 180 83 L 236 83" i={1} flow />
    <Box x={238} y={66} w={80} label="ŷ(t+1) = y(t)" tone="primary" i={2} />
    <Caption x={210} y={130}>tomorrow equals today — the simplest possible baseline</Caption>
  </>
);

const IFOREST = () => (
  <>
    <Box x={175} y={14} w={70} h={28} label="random split" tone="primary" i={0} />
    <Edge d="M 195 42 L 120 68" i={1} />
    <Edge d="M 225 42 L 300 68" i={1} />
    <Box x={262} y={68} w={76} h={28} label="isolated ✓" tone="caution" i={2} />
    <Box x={85} y={68} w={70} h={28} label="split" tone="primary" i={2} />
    <Edge d="M 105 96 L 70 122" i={2} />
    <Edge d="M 135 96 L 170 122" i={2} />
    <Box x={35} y={122} w={70} h={26} label="split" i={3} />
    <Box x={140} y={122} w={70} h={26} label="split…" i={3} />
    <Caption x={300} y={116}>short path → unusual</Caption>
    <Caption x={120} y={168}>normal points need many splits to isolate</Caption>
  </>
);

const HGB = () => (
  <>
    {[0, 1, 2].map((k) => (
      <g key={k}>
        <Box x={22 + k * 92} y={56} w={70} h={30} label={`tree ${k + 1}`} tone="primary" i={k} />
        {k < 2 && <Edge d={`M ${92 + k * 92} 71 L ${112 + k * 92} 71`} i={k} />}
      </g>
    ))}
    <text x={300} y={76} fontSize={14} fill="var(--ink-500)">
      …
    </text>
    <Edge d="M 316 71 L 336 71" i={3} flow />
    <Box x={338} y={54} w={74} h={34} label="σ(Σ trees)" sub="probability" tone="positive" i={4} />
    <Caption x={160} y={112}>each small tree corrects the errors of the ones before it</Caption>
    <Caption x={160} y={128}>features are binned into histograms → fast on large tables</Caption>
  </>
);

const LOGREG = () => {
  const pts = [
    [70, 60, 0], [95, 85, 0], [60, 100, 0], [110, 55, 0], [85, 120, 0], [125, 95, 0],
    [230, 70, 1], [255, 105, 1], [210, 130, 1], [270, 60, 1], [240, 140, 1], [190, 150, 1],
  ];
  return (
    <>
      <rect x={40} y={30} width={260} height={140} rx={10} fill="var(--surface-soft)" opacity={0.5} />
      {pts.map(([x, y, c], k) => (
        <circle
          key={k}
          cx={x}
          cy={y}
          r={5}
          className="diagram-node"
          style={{ animationDelay: `${k * 30}ms` }}
          fill={c ? 'var(--negative-500)' : 'var(--primary-500)'}
          opacity={0.85}
        />
      ))}
      <Edge d="M 120 168 L 220 34" i={1} />
      <Caption x={170} y={186}>linear decision boundary w·x + b = 0</Caption>
      <path d="M 320 150 C 350 150, 355 60, 395 60" fill="none" stroke="var(--positive-500)" strokeWidth={2} className="diagram-edge" style={{ ['--dash' as string]: 200 }} />
      <Caption x={360} y={172}>σ → probability</Caption>
    </>
  );
};

export const ARCHITECTURES: {
  id: string;
  name: string;
  group: 'Forecasting' | 'Anomaly' | 'Classification';
  registryIds: string[];
  summary: string;
  Diagram: () => React.ReactElement;
}[] = [
  { id: 'gru', name: 'GRU', group: 'Forecasting', registryIds: ['finmind_gru'], summary: 'Gated recurrent unit. Two gates decide how much of the past to keep and how much to update each day. Selected by the lowest pooled recursive 30-day scaled MAE and served live.', Diagram: GRU },
  { id: 'lstm', name: 'LSTM', group: 'Forecasting', registryIds: ['finmind_lstm'], summary: 'Long short-term memory. A separate cell state with forget, input and output gates carries information over long sequences. Trained and evaluated; not selected.', Diagram: LSTM },
  { id: 'rnn', name: 'RNN', group: 'Forecasting', registryIds: ['finmind_rnn'], summary: 'Simple recurrent network over the last 14 scaled days. One hidden state is updated at every step. Trained and evaluated; not selected.', Diagram: RNN },
  { id: 'ar14', name: 'AR(14)', group: 'Forecasting', registryIds: ['finmind_ar14'], summary: 'Autoregression on the previous 14 days, fitted by pooled least squares. A strong linear baseline.', Diagram: AR14 },
  { id: 'ma7', name: 'Moving average (7)', group: 'Forecasting', registryIds: ['finmind_ma7'], summary: 'The mean of the last seven days. No training; used only for comparison.', Diagram: MA7 },
  { id: 'naive', name: 'Naive', group: 'Forecasting', registryIds: ['finmind_naive'], summary: 'Tomorrow equals today. The floor every model has to beat.', Diagram: NAIVE },
  { id: 'iforest', name: 'Isolation Forest', group: 'Anomaly', registryIds: ['finmind_anomaly', 'finmind_fraud_ulb_iforest'], summary: 'Unsupervised. Random trees isolate points; unusual points are isolated in fewer splits. The PaySim model is served live, combined with business-relative statistical evidence.', Diagram: IFOREST },
  { id: 'hgb', name: 'HistGradientBoosting', group: 'Classification', registryIds: ['finmind_fraud_paysim', 'finmind_fraud_ulb_hgb', 'finmind_risk_credit'], summary: 'Supervised boosted trees on histogram-binned features. Used for fraud experiments and credit risk; experimental or artifact-only, not called by a live API.', Diagram: HGB },
  { id: 'logreg', name: 'Logistic Regression', group: 'Classification', registryIds: ['finmind_fraud_ulb', 'finmind_risk_german'], summary: 'A linear score passed through a sigmoid. Interpretable baseline for fraud (ULB) and credit risk (German Credit).', Diagram: LOGREG },
];

interface ExplorerModel {
  id: string;
  model_type: string | null;
  dataset: string | null;
  serving: { state: string; note: string };
  metrics: Record<string, unknown>;
}

const num = (v: unknown) => (typeof v === 'number' ? v : null);

function MetricLine({ m }: { m: ExplorerModel }) {
  const rec = m.metrics?.pooled_recursive_30d_scaled as Record<string, unknown> | undefined;
  if (rec) {
    return (
      <span className="tabular">
        30-day recursive scaled MAE <b className="text-ink-950">{num(rec.mae)?.toFixed(3) ?? '—'}</b> · R²{' '}
        {num(rec.r2)?.toFixed(3) ?? '—'} <span className="text-ink-400">(fit measure, not accuracy)</span>
      </span>
    );
  }
  const pr = num(m.metrics?.pr_auc);
  const roc = num(m.metrics?.roc_auc);
  const f1 = num(m.metrics?.f1);
  return (
    <span className="tabular">
      PR-AUC <b className="text-ink-950">{pr?.toFixed(3) ?? '—'}</b> · ROC-AUC {roc?.toFixed(3) ?? '—'} · F1 {f1?.toFixed(3) ?? '—'}
    </span>
  );
}

const STATE_STYLE: Record<string, string> = {
  live: 'bg-positive-50 text-positive-600',
  experimental: 'bg-caution-50 text-caution-600',
  artifact_only: 'bg-ink-100 text-ink-700',
  candidate: 'bg-primary-50 text-primary-600',
  baseline: 'bg-surface-soft text-ink-600',
  evaluation_only: 'bg-ink-100 text-ink-600',
};

export default function ModelExplorer({ models }: { models: ExplorerModel[] }) {
  const [active, setActive] = useState('gru');
  const arch = ARCHITECTURES.find((a) => a.id === active) ?? ARCHITECTURES[0];
  const entries = arch.registryIds.map((id) => models.find((m) => m.id === id)).filter(Boolean) as ExplorerModel[];
  const Diagram = arch.Diagram;

  return (
    <div className="rounded-[18px] bg-surface border border-line shadow-[var(--shadow-card)] overflow-hidden">
      <div className="glass-tinted glass-specular !rounded-none !border-0 !border-b !border-line !shadow-none px-5 py-3">
        <div role="tablist" aria-label="Model architectures" className="flex flex-wrap gap-1.5">
          {ARCHITECTURES.map((a) => (
            <button
              key={a.id}
              role="tab"
              aria-selected={a.id === active}
              onClick={() => setActive(a.id)}
              className={cn(
                'press focus-ring h-8 px-3 rounded-full text-[12.5px] font-medium',
                a.id === active ? 'bg-primary-600 text-on-primary shadow-[var(--shadow-primary)]' : 'text-ink-600 hover:text-ink-950 hover:bg-surface/70',
              )}
            >
              {a.name}
            </button>
          ))}
        </div>
      </div>
      <div className="grid lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)] gap-6 p-5">
        <div className="rounded-2xl bg-surface-elevated border border-line p-3">
          <svg key={arch.id} viewBox="0 0 430 196" className="w-full h-auto" role="img" aria-label={`${arch.name} concept diagram`}>
            <defs>
              <marker id="mx-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
                <path d="M0 0 L10 5 L0 10 z" fill="var(--ink-400)" />
              </marker>
            </defs>
            <Diagram />
          </svg>
        </div>
        <div key={`t-${arch.id}`} className="animate-fade-up">
          <p className="text-[11px] font-semibold uppercase tracking-[0.1em] text-primary-600">{arch.group}</p>
          <h3 className="text-[18px] font-semibold text-ink-950 mt-0.5">{arch.name}</h3>
          <p className="text-[13px] text-ink-700 leading-relaxed mt-2">{arch.summary}</p>
          <div className="mt-4 space-y-2">
            {entries.map((m) => (
              <div key={m.id} className="rounded-xl bg-surface-soft/60 border border-line/70 px-3 py-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-[11.5px] text-ink-700">{m.id}</span>
                  <span className={cn('px-2 py-0.5 rounded-full text-[10.5px] font-semibold', STATE_STYLE[m.serving.state] ?? 'bg-ink-100 text-ink-600')}>
                    {m.serving.state.replace('_', ' ')}
                  </span>
                </div>
                <p className="text-[11.5px] text-ink-500 mt-0.5 truncate" title={m.dataset ?? ''}>
                  {m.dataset}
                </p>
                <p className="text-[12px] text-ink-600 mt-1">
                  <MetricLine m={m} />
                </p>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
