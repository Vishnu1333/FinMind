'use client';

import { useReducedMotion } from '@/components/glass';

/**
 * Chart colours are CSS variables (see globals.css), so every Recharts series,
 * grid line and axis label follows the active light/dark theme.
 */
export const CHART_COLORS = {
  income: 'var(--chart-income)',
  expenses: 'var(--chart-expense)',
  net: 'var(--chart-net)',
  forecast: 'var(--chart-forecast)',
  primary: 'var(--chart-net)',
  reference: 'var(--chart-ref)',
  palette: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((i) => `var(--chart-${i})`),
};

export const axisProps = {
  stroke: 'transparent',
  tick: { fill: 'var(--chart-axis)', fontSize: 11 },
  tickLine: false,
  axisLine: false,
};

export const gridProps = {
  stroke: 'var(--chart-grid)',
  strokeDasharray: '4 4',
  vertical: false,
};

/**
 * Shared Recharts entry animation: lines draw and bars/arcs grow once on
 * mount (Recharts does not replay on hover), and nothing animates under
 * prefers-reduced-motion.
 */
export function useChartMotion(duration = 900) {
  const reduced = useReducedMotion();
  return {
    isAnimationActive: !reduced,
    animationDuration: duration,
    animationEasing: 'ease-out' as const,
  };
}

interface TooltipEntry {
  name?: string | number;
  value?: string | number;
  color?: string;
}

/** Compact glass tooltip with strong text contrast, used by every chart. */
export function ChartTooltip({
  active,
  payload,
  label,
  formatter,
}: {
  active?: boolean;
  payload?: TooltipEntry[];
  label?: string | number;
  formatter?: (value: number) => string;
}) {
  if (!active || !payload || payload.length === 0) return null;
  return (
    <div className="glass glass-strong rounded-2xl px-3.5 py-2.5 min-w-[140px]">
      {label !== undefined && (
        <p className="text-[11px] font-semibold text-ink-400 uppercase tracking-wide mb-1.5">
          {label}
        </p>
      )}
      <div className="space-y-1">
        {payload.map((entry: TooltipEntry, i: number) => (
          <div key={i} className="flex items-center justify-between gap-4 text-[12.5px]">
            <span className="flex items-center gap-1.5 text-ink-600">
              <span
                className="w-2 h-2 rounded-full"
                style={{ background: (entry.color as string) || 'var(--chart-net)' }}
              />
              {entry.name}
            </span>
            <span className="tabular font-semibold text-ink-950">
              {formatter
                ? formatter(Number(entry.value))
                : Number(entry.value).toLocaleString('en-MY')}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

