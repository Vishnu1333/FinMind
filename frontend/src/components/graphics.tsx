'use client';

/**
 * Original FinMind graphics. All colours come from theme tokens;
 * motion is transform/opacity or stroke-dash only and is removed under
 * prefers-reduced-motion (globals.css).
 */
import { useId } from 'react';
import { cn } from '@/components/ui';

/**
 * Fixed backdrop behind every page: a soft light from the top, a faint dot
 * grid and a glowing horizon arc. It is painted once and never animates,
 * so the blurred chrome above it costs nothing while the page is idle.
 */
export function AmbientBackdrop() {
  return (
    <div className="ambient-backdrop" aria-hidden>
      <div className="depth-grid" />
      <div className="horizon" />
    </div>
  );
}

/* Fixed (not random) so server and client render identically. [left %, top %, size px, delay s] */
const STARS: [number, number, number, number][] = [
  [8, 22, 2, 0], [18, 64, 1.5, 1.8], [31, 14, 1.5, 3.1], [44, 78, 2, 0.9], [57, 30, 1.5, 2.4],
  [66, 8, 2, 4.2], [78, 52, 1.5, 1.2], [88, 18, 2, 3.6], [93, 70, 1.5, 0.4], [24, 40, 1, 2.9],
];

/**
 * Hero graphic shared by the dashboard and the sign-in pages: a glowing
 * horizon, tilted orbit rings with lights travelling on them, a few
 * twinkling stars and a light sweep. Every moving part is an HTML layer
 * animated with transform or opacity only, so the GPU compositor runs it
 * and the main thread stays idle. Decorative only (aria-hidden).
 */
export function HeroGraphic({ className }: { className?: string }) {
  return (
    <div className={cn('hero-graphic', className)} aria-hidden>
      <div className="hg-horizon" />
      <div className="hg-orbits">
        <div className="hg-ring hg-ring-1">
          <span className="hg-spin" style={{ animationDuration: '22s' }}>
            <i className="hg-light" />
          </span>
        </div>
        <div className="hg-ring hg-ring-2">
          <span className="hg-spin" style={{ animationDuration: '34s', animationDirection: 'reverse' }}>
            <i className="hg-light hg-light-sm" />
          </span>
        </div>
        <div className="hg-ring hg-ring-3">
          <span className="hg-spin" style={{ animationDuration: '48s' }}>
            <i className="hg-light hg-light-sm" />
          </span>
        </div>
      </div>
      {STARS.map(([x, y, s, d], i) => (
        <i key={i} className="hg-star" style={{ left: `${x}%`, top: `${y}%`, width: s, height: s, animationDelay: `${d}s` }} />
      ))}
      <div className="hg-sheen" />
      <div className="dot-field absolute inset-x-0 bottom-0 h-1/3" />
    </div>
  );
}

/** Two flat bank cards floating gently (brand panel). Transform-only motion; decorative. */
export function FloatingCards({ className }: { className?: string }) {
  return (
    <div className={cn('hg-cards', className)} aria-hidden>
      <div className="hg-card hg-card-back" />
      <div className="hg-card hg-card-front">
        <span className="hg-chip" />
        <span className="hg-card-brand">FinMind Business</span>
        <span className="hg-card-dots">•••• •••• ••••</span>
      </div>
    </div>
  );
}

/** Small decorative emblem for page headers: a glass tile with an icon. */
export function PageEmblem({ children }: { children: React.ReactNode }) {
  return (
    <span className="relative inline-flex shrink-0">
      <span className="emblem-halo" aria-hidden />
      <span className="glass-tinted relative inline-flex w-11 h-11 rounded-2xl items-center justify-center text-primary-600">
        {children}
      </span>
    </span>
  );
}

/**
 * Tiny trend line for a KPI tile. Draws once when it mounts; values come
 * from the caller's real series (nothing is generated here).
 */
export function Sparkline({
  values,
  tone = 'primary',
  className,
  label,
}: {
  values: number[];
  tone?: 'primary' | 'positive' | 'negative';
  className?: string;
  label?: string;
}) {
  const id = useId().replace(/:/g, '');
  const pts = values.filter((v) => Number.isFinite(v));
  if (pts.length < 2) return null;
  const W = 120;
  const H = 36;
  const min = Math.min(...pts);
  const max = Math.max(...pts);
  const span = max - min || 1;
  const xy = pts.map((v, i) => [(i / (pts.length - 1)) * W, H - 3 - ((v - min) / span) * (H - 8)] as const);
  // smooth with a simple Catmull-Rom → Bézier conversion
  let d = `M ${xy[0][0].toFixed(1)} ${xy[0][1].toFixed(1)}`;
  for (let i = 0; i < xy.length - 1; i++) {
    const p0 = xy[Math.max(0, i - 1)];
    const p1 = xy[i];
    const p2 = xy[i + 1];
    const p3 = xy[Math.min(xy.length - 1, i + 2)];
    const c1x = p1[0] + (p2[0] - p0[0]) / 6;
    const c1y = p1[1] + (p2[1] - p0[1]) / 6;
    const c2x = p2[0] - (p3[0] - p1[0]) / 6;
    const c2y = p2[1] - (p3[1] - p1[1]) / 6;
    d += ` C ${c1x.toFixed(1)} ${c1y.toFixed(1)}, ${c2x.toFixed(1)} ${c2y.toFixed(1)}, ${p2[0].toFixed(1)} ${p2[1].toFixed(1)}`;
  }
  const color = tone === 'positive' ? 'var(--chart-income)' : tone === 'negative' ? 'var(--chart-expense)' : 'var(--chart-net)';
  const last = xy[xy.length - 1];
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className={className} role={label ? 'img' : undefined} aria-label={label} aria-hidden={label ? undefined : true} preserveAspectRatio="none" overflow="visible">
      <defs>
        <linearGradient id={`${id}-a`} x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor={color} stopOpacity="0.28" />
          <stop offset="1" stopColor={color} stopOpacity="0" />
        </linearGradient>
      </defs>
      <path className="spark-area" d={`${d} L ${W} ${H} L 0 ${H} Z`} fill={`url(#${id}-a)`} />
      <path className="spark-line" d={d} pathLength={1} fill="none" stroke={color} strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
      <circle className="spark-dot" cx={last[0]} cy={last[1]} r={2.6} fill={color} stroke="var(--surface)" strokeWidth={1.4} />
    </svg>
  );
}

/**
 * Empty-state illustration: a glass tile floating inside slowly turning
 * orbits. Decorative; the empty state's text carries the meaning.
 */
export function EmptyIllustration({ children }: { children: React.ReactNode }) {
  return (
    <div className="relative w-28 h-28 mb-3" aria-hidden>
      <svg viewBox="0 0 112 112" className="absolute inset-0 w-full h-full">
        <circle cx="56" cy="56" r="52" fill="var(--primary-50)" opacity="0.55" />
        <g className="orbit">
          <circle cx="56" cy="56" r="46" fill="none" stroke="var(--line-strong)" strokeDasharray="2 6" />
          <circle cx="102" cy="56" r="3" fill="var(--primary-500)" />
        </g>
        <g className="orbit orbit-reverse">
          <circle cx="56" cy="56" r="34" fill="none" stroke="var(--line)" strokeDasharray="1 5" />
          <circle cx="56" cy="22" r="2.2" fill="var(--chart-2)" />
          <circle cx="32" cy="80" r="1.8" fill="var(--chart-3)" />
        </g>
      </svg>
      <div className="float-y absolute inset-0 flex items-center justify-center">
        <div className="glass-tinted w-14 h-14 rounded-2xl text-primary-600 flex items-center justify-center">{children}</div>
      </div>
    </div>
  );
}
