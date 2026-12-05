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
      <circle cx="372" cy="92" r="11" fill="#ffffff" fillOpacity="0.12" stroke="#ffffff" strokeOpacity="0.55" />
      <circle cx="372" cy="92" r="4" fill="#ffffff" />
      <circle cx="500" cy="34" r="3.5" fill="#ffffff" />
    </svg>
  );
}

/** Small decorative emblem for page headers: a glass tile with an icon. */
export function PageEmblem({ children }: { children: React.ReactNode }) {
  return (
    <span className="glass-tinted glass-specular relative inline-flex w-11 h-11 rounded-2xl items-center justify-center text-primary-600 shrink-0">
      {children}
    </span>
  );
}
