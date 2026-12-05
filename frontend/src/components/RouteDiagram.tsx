'use client';

/**
 * Animated routing diagram for FinMind AI. The highlighted path is derived
 * only from the backend's reply metadata (`route`, `provider`) — never
 * guessed. While a request is in flight only the steps that always run first
 * (privacy gate → intent resolver) are animated.
 */
import { cn } from '@/components/ui';

type NodeId = 'msg' | 'gate' | 'intent' | 'gemini' | 'tools' | 'ollama' | 'engine' | 'answer';
type EdgeId = `${NodeId}-${NodeId}`;

const NODES: Record<NodeId, { x: number; y: number; label: string; sub: string }> = {
  msg: { x: 160, y: 26, label: 'Your message', sub: 'business from your login' },
  gate: { x: 160, y: 88, label: 'Privacy & policy gate', sub: 'deterministic, runs first' },
  intent: { x: 160, y: 150, label: 'Intent resolver', sub: 'simple vs. reasoning' },
  gemini: { x: 58, y: 222, label: 'Gemini', sub: 'cloud · bounded' },
  tools: { x: 160, y: 222, label: 'Backend tools', sub: 'verified data' },
  ollama: { x: 262, y: 222, label: 'Ollama', sub: 'local model' },
  engine: { x: 160, y: 292, label: 'Deterministic engine', sub: 'tool report' },
  answer: { x: 160, y: 360, label: 'Verified answer', sub: 'with evidence' },
};

const EDGES: EdgeId[] = [
  'msg-gate',
  'gate-intent',
  'intent-gemini',
  'intent-tools',
  'gemini-tools',
  'tools-ollama',
  'tools-engine',
  'gemini-answer',
  'ollama-answer',
  'engine-answer',
  'gate-answer',
];

function edgePath(id: EdgeId) {
  const [a, b] = id.split('-') as [NodeId, NodeId];
  const A = NODES[a];
  const B = NODES[b];
  if (id === 'gate-answer') return `M ${A.x + 80} ${A.y} C 318 ${A.y}, 318 ${B.y}, ${B.x + 80} ${B.y}`;
  if (A.y === B.y) {
    const dir = B.x > A.x ? 1 : -1;
    return `M ${A.x + dir * 44} ${A.y} L ${B.x - dir * 44} ${B.y}`;
  }
  const y1 = A.y + 17;
  const y2 = B.y - 17;
  const my = (y1 + y2) / 2;
  return `M ${A.x} ${y1} C ${A.x} ${my}, ${B.x} ${my}, ${B.x} ${y2}`;
}

export interface RouteInfo {
  route?: string | null;
  provider?: string | null;
  pending?: boolean;
  privacy?: boolean;
}

function activePath(info: RouteInfo): { edges: EdgeId[]; failed: EdgeId[]; blocked: NodeId[] } {
  if (info.pending) return { edges: ['msg-gate', 'gate-intent'], failed: [], blocked: info.privacy ? ['gemini'] : [] };
  switch (info.route) {
    case 'direct':
      return { edges: ['msg-gate', 'gate-intent', 'intent-tools', 'tools-engine', 'engine-answer'], failed: [], blocked: [] };
    case 'llm':
      return { edges: ['msg-gate', 'gate-intent', 'intent-gemini', 'gemini-tools', 'gemini-answer'], failed: [], blocked: [] };
    case 'fallback':
      return {
        edges: ['msg-gate', 'gate-intent', 'intent-tools', 'tools-engine', 'engine-answer'],
        failed: ['intent-gemini'],
        blocked: [],
      };
    case 'privacy':
      return info.provider === 'ollama'
        ? { edges: ['msg-gate', 'gate-intent', 'intent-tools', 'tools-ollama', 'ollama-answer'], failed: [], blocked: ['gemini'] }
        : { edges: ['msg-gate', 'gate-intent', 'intent-tools', 'tools-engine', 'engine-answer'], failed: [], blocked: ['gemini'] };
    case 'policy':
      return { edges: ['msg-gate', 'gate-answer'], failed: [], blocked: [] };
    default:
      return { edges: [], failed: [], blocked: [] };
  }
}

export default function RouteDiagram({ info, className }: { info: RouteInfo; className?: string }) {
  const { edges, failed, blocked } = activePath(info);
  const activeNodes = new Set<NodeId>();
  edges.forEach((e) => e.split('-').forEach((n) => activeNodes.add(n as NodeId)));
  const idle = edges.length === 0;

  return (
    <svg viewBox="0 0 320 390" className={cn('w-full h-auto', className)} role="img" aria-label="How the last answer was routed">
      <defs>
        <marker id="rd-arrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
          <path d="M0 0 L10 5 L0 10 z" fill="var(--primary-500)" />
        </marker>
      </defs>
      {EDGES.map((id) => {
        const on = edges.includes(id);
        const bad = failed.includes(id);
        return (
          <g key={id}>
            <path d={edgePath(id)} fill="none" stroke="var(--line-strong)" strokeWidth={1.2} strokeDasharray={id === 'gate-answer' ? '3 4' : undefined} />
            {(on || bad) && (
              <path
                d={edgePath(id)}
                fill="none"
                stroke={bad ? 'var(--negative-500)' : 'var(--primary-500)'}
                strokeWidth={2.2}
                strokeLinecap="round"
                className={bad ? undefined : 'flow-path'}
                strokeDasharray={bad ? '4 4' : undefined}
                markerEnd={bad ? undefined : 'url(#rd-arrow)'}
              />
            )}
          </g>
        );
      })}
      {(Object.keys(NODES) as NodeId[]).map((id, i) => {
        const n = NODES[id];
        const on = activeNodes.has(id);
        const isBlocked = blocked.includes(id);
        const w = id === 'gemini' || id === 'tools' || id === 'ollama' ? 88 : 160;
        return (
          <g
            key={id}
            className="diagram-node"
            style={{ animationDelay: `${i * 50}ms`, opacity: idle || on ? 1 : 0.45 }}
          >
            <rect
              x={n.x - w / 2}
              y={n.y - 17}
              width={w}
              height={34}
              rx={11}
              fill={on ? 'var(--primary-50)' : 'var(--surface)'}
              stroke={isBlocked ? 'var(--negative-500)' : on ? 'var(--primary-500)' : 'var(--line)'}
              strokeWidth={on ? 1.6 : 1}
              strokeDasharray={isBlocked ? '4 3' : undefined}
            />
            <text x={n.x} y={n.y - 2} textAnchor="middle" fontSize={11} fontWeight={600} fill="var(--ink-950)">
              {n.label}
            </text>
            <text x={n.x} y={n.y + 10} textAnchor="middle" fontSize={8.5} fill={isBlocked ? 'var(--negative-600)' : 'var(--ink-500)'}>
              {isBlocked ? 'blocked · privacy' : n.sub}
            </text>
          </g>
        );
      })}
    </svg>
  );
}
