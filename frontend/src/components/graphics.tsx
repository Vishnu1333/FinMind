'use client';

/**
 * Original Ocean Glass vector graphics. All colours come from theme tokens;
 * motion is transform/opacity or stroke-dash only and is removed under
 * prefers-reduced-motion (globals.css).
 */
import { useEffect, useId, useState } from 'react';

/** Fixed, very low-contrast ambient light and drifting ribbons behind the app. */
export function OceanBackdrop() {
  const [paused, setPaused] = useState(false);
  useEffect(() => {
    const onVis = () => setPaused(document.hidden);
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
  }, []);
  return (
    <div className="ocean-backdrop" aria-hidden data-paused={paused ? 'true' : 'false'}>
      <div className="aurora aurora-1" />
      <div className="aurora aurora-2" />
      <div className="aurora aurora-3" />
      <div className="aurora aurora-4" />
      <div className="depth-grid" />
      <svg viewBox="0 0 1600 900" preserveAspectRatio="none">
        <path
          className="ribbon"
          d="M0 220 C 260 140, 520 330, 820 250 S 1340 120, 1600 210 L1600 300 C 1340 220, 1080 360, 820 330 S 260 240, 0 320 Z"
          fill="var(--ribbon-1)"
        />
        <path
          className="ribbon ribbon-2"
          d="M0 640 C 300 560, 640 720, 960 640 S 1400 540, 1600 600 L1600 660 C 1380 620, 1120 760, 900 720 S 300 640, 0 700 Z"
          fill="var(--ribbon-2)"
        />
        <path
          className="ribbon ribbon-3"
          d="M0 250 C 300 190, 560 300, 840 262 S 1360 160, 1600 232"
          fill="none"
          stroke="var(--ribbon-3)"
          strokeWidth="1.2"
        />
      </svg>
    </div>
  );
}

/* Fixed (not random) so server and client render identically. */
const PARTICLES = [
  { x: 210, y: 200, r: 1.4, rise: 9, delay: 0, dx: 12, peak: 0.7 },
  { x: 268, y: 214, r: 1, rise: 11, delay: 2.2, dx: -8, peak: 0.55 },
  { x: 318, y: 196, r: 1.8, rise: 8, delay: 4.1, dx: 16, peak: 0.8 },
  { x: 356, y: 210, r: 1.2, rise: 12, delay: 1.3, dx: -12, peak: 0.6 },
  { x: 404, y: 204, r: 1.6, rise: 10, delay: 5.6, dx: 10, peak: 0.75 },
  { x: 446, y: 216, r: 1, rise: 9.5, delay: 3.2, dx: -6, peak: 0.5 },
  { x: 484, y: 198, r: 1.3, rise: 13, delay: 6.8, dx: 8, peak: 0.65 },
  { x: 238, y: 190, r: 0.9, rise: 10.5, delay: 7.4, dx: 6, peak: 0.5 },
];

/**
 * Dashboard hero illustration: layered translucent ribbons, a soft light
 * field and a few flowing data streams converging on a node. Decorative only
 * (aria-hidden); it never carries numbers.
 */
export function FinancialHeroArt({ className }: { className?: string }) {
  const id = useId().replace(/:/g, '');
  return (
    <svg viewBox="0 0 520 220" className={className} aria-hidden preserveAspectRatio="xMidYMid slice">
      <defs>
        <linearGradient id={`${id}-r1`} x1="0" x2="1" y1="0" y2="0">
          <stop offset="0" stopColor="#45b8ee" stopOpacity="0" />
          <stop offset="0.45" stopColor="#45b8ee" stopOpacity="0.42" />
          <stop offset="1" stopColor="#78b7ff" stopOpacity="0.08" />
        </linearGradient>
        <linearGradient id={`${id}-r2`} x1="0" x2="1" y1="0" y2="0">
          <stop offset="0" stopColor="#2878e8" stopOpacity="0" />
          <stop offset="0.6" stopColor="#2878e8" stopOpacity="0.5" />
          <stop offset="1" stopColor="#2878e8" stopOpacity="0.05" />
        </linearGradient>
        <radialGradient id={`${id}-glow`} cx="0.72" cy="0.42" r="0.5">
          <stop offset="0" stopColor="#9fd4ff" stopOpacity="0.55" />
          <stop offset="1" stopColor="#9fd4ff" stopOpacity="0" />
        </radialGradient>
        <linearGradient id={`${id}-line`} x1="0" x2="1">
          <stop offset="0" stopColor="#bfe3ff" stopOpacity="0.2" />
          <stop offset="1" stopColor="#ffffff" stopOpacity="0.95" />
        </linearGradient>
      </defs>
      <rect width="520" height="220" fill={`url(#${id}-glow)`} />
      <g className="ribbon">
        <path d="M-20 150 C 90 100, 180 190, 300 140 S 470 70, 560 110 L560 150 C 460 120, 380 200, 290 180 S 90 140, -20 190 Z" fill={`url(#${id}-r1)`} />
      </g>
      <g className="ribbon ribbon-2">
        <path d="M-20 175 C 120 140, 220 215, 340 175 S 480 120, 560 150 L560 175 C 470 160, 400 230, 320 210 S 110 170, -20 215 Z" fill={`url(#${id}-r2)`} />
      </g>
      {/* data streams */}
      {[
        'M20 40 C 140 40, 220 110, 372 92',
        'M20 92 C 150 92, 240 92, 372 92',
        'M20 144 C 140 144, 230 80, 372 92',
      ].map((d, i) => (
        <g key={d}>
          <path d={d} fill="none" stroke="#9fd4ff" strokeOpacity="0.18" strokeWidth="1.2" />
          <path
            d={d}
            fill="none"
            stroke="#d6eeff"
            strokeOpacity="0.75"
            strokeWidth="1.4"
            strokeLinecap="round"
            className="flow-path"
            style={{ animationDuration: `${1.4 + i * 0.35}s` }}
          />
        </g>
      ))}
      {/* trend line drawing in */}
      <path
        d="M372 92 C 400 88, 410 70, 432 72 S 466 50, 500 34"
        fill="none"
        stroke={`url(#${id}-line)`}
        strokeWidth="2.4"
        strokeLinecap="round"
        className="diagram-edge"
        style={{ ['--dash' as string]: 160, strokeDasharray: 160 }}
      />
      {/* light particles rising through the scene */}
      {PARTICLES.map((p, i) => (
        <circle
          key={i}
          className="particle"
          cx={p.x}
          cy={p.y}
          r={p.r}
          fill="#e6f5ff"
          style={{ ['--rise' as string]: `${p.rise}s`, ['--delay' as string]: `${p.delay}s`, ['--dx' as string]: `${p.dx}px`, ['--peak' as string]: p.peak }}
        />
      ))}
      <circle className="ping-ring" cx="372" cy="92" r="11" fill="none" stroke="#bfe6ff" strokeWidth="1" />
      <circle className="ping-ring ping-ring-2" cx="372" cy="92" r="11" fill="none" stroke="#bfe6ff" strokeWidth="1" />
      <circle cx="372" cy="92" r="11" fill="#ffffff" fillOpacity="0.12" stroke="#ffffff" strokeOpacity="0.55" />
      <circle cx="372" cy="92" r="4" fill="#ffffff" />
      <circle className="ping-ring" cx="500" cy="34" r="6" fill="none" stroke="#ffffff" strokeOpacity="0.7" strokeWidth="1" />
      <circle cx="500" cy="34" r="3.5" fill="#ffffff" />
    </svg>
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
