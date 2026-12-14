'use client';

import { useEffect, useState } from 'react';

import { api } from '@/lib/api';

function cn(...parts: Array<string | false | null | undefined>) {
  return parts.filter(Boolean).join(' ');
}

/**
 * A small corner label saying how much each part of FinMind can be trusted.
 *
 * - records: figures are added up from what the business recorded — exact.
 * - forecast / anomaly / fraud / risk: the model's measured test score, read
 *   from the model registry via /predictions/model-scores. Never estimated.
 * - ai / photo: language and vision models have no measured score here, so the
 *   label says what they do instead of showing a number.
 */
export type AccuracyKind = 'records' | 'forecast' | 'anomaly' | 'fraud' | 'risk' | 'ai' | 'photo' | 'documents';

interface Score {
  model: string;
  metric: 'r2' | 'roc_auc';
  value: number;
  test_size?: number | null;
  dataset?: string | null;
}
type Scores = Partial<Record<'forecast' | 'anomaly' | 'fraud' | 'credit_risk', Score | null>>;

let cached: Promise<Scores> | null = null;
function loadScores(): Promise<Scores> {
  if (!cached) {
    cached = api.get<Scores>('/predictions/model-scores').catch(() => {
      cached = null; // try again next time
      return {};
    });
  }
  return cached;
}

function useScores(needed: boolean): Scores | null {
  const [scores, setScores] = useState<Scores | null>(null);
  useEffect(() => {
    if (!needed) return;
    let live = true;
    void loadScores().then((s) => live && setScores(s));
    return () => {
      live = false;
    };
  }, [needed]);
  return scores;
}

function rows(n?: number | null): string {
  if (!n) return '';
  return n >= 1000 ? ` · ${Math.round(n / 1000)}k test rows` : ` · ${n} test points`;
}

function describe(kind: AccuracyKind, scores: Scores | null): { text: string; title: string; tone: 'exact' | 'model' | 'none' } {
  const model = (s: Score | null | undefined, name: string) => {
    if (!s) return { text: `${name} · score loading`, title: '', tone: 'model' as const };
    const metric = s.metric === 'r2' ? `R² ${s.value.toFixed(2)}` : `AUC ${s.value.toFixed(2)}`;
    const meaning =
      s.metric === 'r2'
        ? 'R² is how much of the day-to-day change the forecast explained on held-out data (1.00 = perfect, 0 = no better than the average).'
        : 'ROC-AUC is how well the model ranks unusual items above normal ones on held-out data (1.00 = perfect, 0.50 = chance).';
    return {
      text: `${name} · ${metric}${rows(s.test_size)}`,
      title: `${s.model}. ${meaning}${s.dataset ? ` Tested on: ${s.dataset}.` : ''}`,
      tone: 'model' as const,
    };
  };
  switch (kind) {
    case 'records':
      return { text: 'Exact · from your records', title: 'Calculated directly from the money you recorded. No model or estimate is involved.', tone: 'exact' };
    case 'forecast':
      return model(scores?.forecast, 'Forecast model');
    case 'anomaly':
      return model(scores?.anomaly, 'Anomaly model');
    case 'fraud':
      return model(scores?.fraud, 'Fraud model');
    case 'risk':
      return model(scores?.credit_risk, 'Risk model');
    case 'ai':
      return {
        text: 'Figures verified · AI wording not scored',
        title: 'Numbers come from FinMind’s own tools over your records; the AI only words the answer. Language models have no single accuracy score.',
        tone: 'none',
      };
    case 'documents':
      return {
        text: 'Read from your files · not scored',
        title: 'Text is extracted from the PDFs and text files you upload. There is no measured accuracy score for it; answers quote the passages they come from.',
        tone: 'none',
      };
    case 'photo':
      return { text: 'Photo reading · check before saving', title: 'Text read from photos has no measured accuracy score here. Check what it found before you save it.', tone: 'none' };
  }
}

export function AccuracyTag({ kind, className }: { kind: AccuracyKind; className?: string }) {
  const scores = useScores(kind !== 'records' && kind !== 'ai' && kind !== 'photo' && kind !== 'documents');
  const { text, title, tone } = describe(kind, scores);
  return (
    <span
      title={title}
      className={cn('inline-flex items-center gap-1 whitespace-nowrap text-[10.5px] leading-none text-ink-400 select-none', className)}
    >
      <span
        aria-hidden
        className={cn(
          'w-1.5 h-1.5 rounded-full shrink-0',
          tone === 'exact' ? 'bg-positive-500' : tone === 'model' ? 'bg-primary-500' : 'bg-ink-300',
        )}
      />
      {text}
    </span>
  );
}
