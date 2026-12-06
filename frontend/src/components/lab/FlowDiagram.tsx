'use client';

import { cn } from '@/components/ui';
import { useId, useMemo, useState } from 'react';

export type NodeTone = 'primary' | 'accent' | 'positive' | 'caution' | 'neutral' | 'negative';

export interface DiagramNode {
  id: string;
  x: number;
  y: number;
  w?: number;
  h?: number;
  label: string;
  sub?: string;
  tone?: NodeTone;
}

export interface DiagramEdge {
  from: string;
  to: string;
  label?: string;
  dashed?: boolean;
}

const TONES: Record<NodeTone, { fill: string; stroke: string; text: string }> = {
  primary: { fill: 'var(--primary-50)', stroke: 'var(--primary-500)', text: 'var(--primary-600)' },
  accent: { fill: 'color-mix(in srgb, var(--accent-400) 14%, var(--surface))', stroke: 'var(--accent-600)', text: 'var(--accent-600)' },
  positive: { fill: 'var(--positive-50)', stroke: 'var(--positive-500)', text: 'var(--positive-600)' },
  caution: { fill: 'var(--caution-50)', stroke: 'var(--caution-500)', text: 'var(--caution-600)' },
  negative: { fill: 'var(--negative-50)', stroke: 'var(--negative-500)', text: 'var(--negative-600)' },
  neutral: { fill: 'var(--surface)', stroke: 'var(--ink-300)', text: 'var(--ink-800)' },
};

const DEFAULT_W = 150;
const DEFAULT_H = 54;

function anchor(n: DiagramNode, towards: DiagramNode) {
  const w = n.w ?? DEFAULT_W;
  const h = n.h ?? DEFAULT_H;
  const cx = n.x + w / 2;
  const cy = n.y + h / 2;
  const tx = towards.x + (towards.w ?? DEFAULT_W) / 2;
  const ty = towards.y + (towards.h ?? DEFAULT_H) / 2;
  const dx = tx - cx;
  const dy = ty - cy;
  // leave from the side facing the other node
  if (Math.abs(dx) * h > Math.abs(dy) * w) {
    return { x: cx + Math.sign(dx) * (w / 2), y: cy };
  }
  return { x: cx, y: cy + Math.sign(dy) * (h / 2) };
}

/**
 * Crisp, theme-aware SVG flow diagram. Nodes fade in one after another and
 * edges draw once on first view (both disabled for reduced motion).
 */
export default function FlowDiagram({
  nodes,
  edges,
  width,
  height,
  title,
  className,
  interactive = false,
}: {
  nodes: DiagramNode[];
  edges: DiagramEdge[];
  width: number;
  height: number;
  title: string;
  className?: string;
  /** Hover or focus a node to trace everything connected to it. */
  interactive?: boolean;
}) {
  const uid = useId().replace(/:/g, '');
  const byId = Object.fromEntries(nodes.map((n) => [n.id, n]));
  const [focus, setFocus] = useState<string | null>(null);

  // Nodes reachable upstream and downstream of the focused node.
  const lit = useMemo(() => {
    if (!focus) return null;
    const set = new Set<string>([focus]);
    const walk = (dir: 'down' | 'up') => {
      const stack = [focus];
      while (stack.length) {
        const cur = stack.pop()!;
        for (const e of edges) {
          const [a, b] = dir === 'down' ? [e.from, e.to] : [e.to, e.from];
          if (a === cur && !set.has(b)) {
            set.add(b);
            stack.push(b);
          }
        }
      }
    };
    walk('down');
    walk('up');
    return set;
  }, [focus, edges]);

  return (
    <div className={className}>
      <svg
        viewBox={`0 0 ${width} ${height}`}
        role="img"
        aria-label={title}
        className="w-full h-auto"
        style={{ maxHeight: height * 1.15 }}
      >
        <title>{title}</title>
        <defs>
          <marker id={`arrow-${uid}`} viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
            <path d="M0 0 L10 5 L0 10 z" fill="var(--ink-400)" />
          </marker>
        </defs>

        {edges.map((e, i) => {
          const a = byId[e.from];
          const b = byId[e.to];
          if (!a || !b) return null;
          const p1 = anchor(a, b);
          const p2 = anchor(b, a);
          const len = Math.hypot(p2.x - p1.x, p2.y - p1.y);
          const horizontal = Math.abs(p2.x - p1.x) >= Math.abs(p2.y - p1.y);
          const mid = horizontal ? (p1.x + p2.x) / 2 : (p1.y + p2.y) / 2;
          const d = horizontal
            ? `M${p1.x} ${p1.y} C${mid} ${p1.y} ${mid} ${p2.y} ${p2.x} ${p2.y}`
            : `M${p1.x} ${p1.y} C${p1.x} ${mid} ${p2.x} ${mid} ${p2.x} ${p2.y}`;
          const edgeLit = lit ? lit.has(e.from) && lit.has(e.to) : false;
          return (
            <g key={`${e.from}-${e.to}-${i}`} className={cn(lit && !edgeLit && 'dimmed')} style={{ transition: 'opacity 200ms ease' }}>
              <path
                d={d}
                fill="none"
                stroke="var(--ink-400)"
                strokeWidth={1.4}
                strokeDasharray={e.dashed ? '4 4' : undefined}
                className={e.dashed ? undefined : 'diagram-edge'}
                style={{ ['--dash' as string]: Math.ceil(len * 1.3), animationDelay: `${120 + i * 60}ms` }}
                markerEnd={`url(#arrow-${uid})`}
              />
              {edgeLit && (
                <path d={d} fill="none" stroke="var(--primary-500)" strokeWidth={2.2} strokeLinecap="round" className="flow-path" />
              )}
              {e.label && (
                <text
                  x={(p1.x + p2.x) / 2}
                  y={(p1.y + p2.y) / 2 - 6}
                  textAnchor="middle"
                  fontSize={10.5}
                  fill="var(--ink-500)"
                  style={{ paintOrder: 'stroke', stroke: 'var(--canvas)', strokeWidth: 4 }}
                >
                  {e.label}
                </text>
              )}
            </g>
          );
        })}

        {nodes.map((n, i) => {
          const t = TONES[n.tone ?? 'neutral'];
          const w = n.w ?? DEFAULT_W;
          const h = n.h ?? DEFAULT_H;
          return (
            <g
              key={n.id}
              className={cn('diagram-node', lit && !lit.has(n.id) && 'dimmed', interactive && 'cursor-pointer outline-none')}
              style={{ animationDelay: `${i * 70}ms` }}
              tabIndex={interactive ? 0 : undefined}
              role={interactive ? 'button' : undefined}
              aria-label={interactive ? `${n.label}: highlight connections` : undefined}
              onMouseEnter={interactive ? () => setFocus(n.id) : undefined}
              onMouseLeave={interactive ? () => setFocus(null) : undefined}
              onFocus={interactive ? () => setFocus(n.id) : undefined}
              onBlur={interactive ? () => setFocus(null) : undefined}
            >
              <rect
                x={n.x}
                y={n.y}
                width={w}
                height={h}
                rx={12}
                fill={t.fill}
                stroke={focus === n.id ? 'var(--primary-500)' : t.stroke}
                strokeWidth={focus === n.id ? 2.2 : 1.2}
              />
              <text
                x={n.x + w / 2}
                y={n.y + (n.sub ? h / 2 - 3 : h / 2 + 4)}
                textAnchor="middle"
                fontSize={12.5}
                fontWeight={600}
                fill={t.text}
              >
                {n.label}
              </text>
              {n.sub && (
                <text x={n.x + w / 2} y={n.y + h / 2 + 13} textAnchor="middle" fontSize={10.5} fill="var(--ink-500)">
                  {n.sub}
                </text>
              )}
            </g>
          );
        })}
      </svg>
    </div>
  );
}
