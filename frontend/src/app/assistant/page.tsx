'use client';

import { useEffect, useRef, useState } from 'react';
import { Send, ShieldCheck, User, ShieldAlert, Check, X, Lock, Cloud, Route } from 'lucide-react';
import { api, apiErrorMessage } from '@/lib/api';
import { ASK_HANDOFF_KEY } from '@/lib/nav';
import { Button, Badge, Card, Toggle, cn } from '@/components/ui';
import { AiOrb, useSpecular } from '@/components/glass';
import RouteDiagram from '@/components/RouteDiagram';

interface Step {
  tool: string;
  kind: string;
  text_lines: string[];
}

interface PendingAction {
  type: string;
  last_four: string;
  card_id: number;
}

interface AssistantReply {
  response: string;
  grounded: boolean;
  intent: string;
  intents: string[];
  provider: string;
  refused: boolean;
  actions: PendingAction[];
  steps: Step[];
  route?: string | null;
  latency_ms?: number | null;
}

interface Message {
  id: number;
  role: 'user' | 'assistant';
  content: string;
  steps?: Step[];
  actions?: PendingAction[];
  provider?: string;
  grounded?: boolean;
  refused?: boolean;
  acted?: boolean;
  route?: string | null;
  latencyMs?: number | null;
}

/** How an answer was produced, as reported by the backend (`route`). */
function routeLabel(m: Message): string {
  switch (m.route) {
    case 'direct':
      return 'Direct from your data · no AI model used';
    case 'llm':
      return 'AI explanation of verified data';
    case 'fallback':
      return 'AI unavailable · direct tool report';
    case 'privacy':
      return m.provider === 'ollama' ? 'Privacy mode · local model (Ollama) explained verified data' : 'Privacy mode · no cloud AI';
    case 'policy':
      return 'Policy response';
    default:
      return m.provider === 'gemini' || m.provider === 'llm' ? 'AI explanation of verified data' : 'Direct tool report';
  }
}

const KIND_TONE: Record<string, string> = {
  DATA: 'bg-ink-100 text-ink-600',
  CALCULATION: 'bg-primary-50 text-primary-600',
  PREDICTION: 'bg-primary-50 text-accent-600',
  EVIDENCE: 'bg-positive-50 text-positive-600',
  STATUS: 'bg-caution-50 text-caution-600',
};

const SUGGESTIONS = [
  "What's my current account balance?",
  'Show my last 10 transactions.',
  'How much did I spend on inventory this month?',
  'Analyze my cash flow.',
  'What will my cash flow look like over the next 30 days?',
  'Show unusual transactions.',
  'Show my notifications.',
  'Show my cards.',
];

function StepCard({ step }: { step: Step }) {
  return (
    <div className="rounded-xl border border-line bg-surface-elevated px-4 py-3 animate-fade-up">
      <div className="flex items-center gap-2 mb-2">
        <span
          className={cn(
            'px-2 py-0.5 rounded-full text-[10.5px] font-bold uppercase tracking-wide',
            KIND_TONE[step.kind] ?? 'bg-ink-100 text-ink-600',
          )}
        >
          {step.kind}
        </span>
        <span className="text-[11px] text-ink-400 font-medium">{step.tool.replace(/_/g, ' ')}</span>
      </div>
      <ul className="space-y-1">
        {step.text_lines.map((line, i) => (
          <li key={i} className="text-[12.5px] text-ink-600 leading-relaxed whitespace-pre-wrap">
            {line}
          </li>
        ))}
      </ul>
    </div>
  );
}

function AssistantBubble({ message, onAction }: { message: Message; onAction: (text: string) => void }) {
  const pending = (message.actions ?? []).find((a) => a.type === 'confirm_block' && !message.acted);

  return (
    <div className="flex gap-3 animate-fade-up">
      <AiOrb size={30} className="mt-0.5" />
      <div className="min-w-0 max-w-[min(680px,90%)] space-y-3">
        <div className="rounded-2xl rounded-tl-md bg-surface border border-line px-4 py-3 shadow-[var(--shadow-card)]">
          <p className="text-[13.5px] text-ink-800 leading-relaxed whitespace-pre-wrap">
            {message.content}
          </p>
        </div>

        {message.steps && message.steps.length > 0 && (
          <div className="space-y-2">
            {message.steps.map((step, i) => (
              <StepCard key={i} step={step} />
            ))}
          </div>
        )}

        {pending && (
          <div className="rounded-xl border border-caution-600/25 bg-caution-50/60 p-4">
            <div className="flex items-start gap-2.5">
              <ShieldAlert className="w-4 h-4 text-caution-600 mt-0.5 shrink-0" />
              <div className="flex-1">
                <p className="text-[13px] text-ink-700">
                  Confirm blocking card <span className="font-semibold">•••• {pending.last_four}</span>?
                </p>
                <div className="flex gap-2 mt-3">
                  <Button
                    size="sm"
                    variant="danger"
                    onClick={() => onAction('confirm')}
                    className="gap-1.5"
                  >
                    <Check className="w-3.5 h-3.5" />
                    Yes, block it
                  </Button>
                  <Button size="sm" variant="secondary" onClick={() => onAction('cancel')}>
                    <X className="w-3.5 h-3.5" />
                    Cancel
                  </Button>
                </div>
              </div>
            </div>
          </div>
        )}

        <div className="flex flex-wrap items-center gap-2 text-[11px] text-ink-500">
          {message.grounded && (
            <span className="inline-flex items-center gap-1">
              <ShieldCheck className="w-3 h-3" /> Verified data
            </span>
          )}
          <span>{routeLabel(message)}</span>
          {typeof message.latencyMs === 'number' && (
            <span className="tabular" title="Server processing time">· {(message.latencyMs / 1000).toFixed(message.latencyMs < 1000 ? 2 : 1)} s</span>
          )}
          {message.refused && (
            <span className="inline-flex items-center gap-1 text-caution-600">
              <ShieldAlert className="w-3 h-3" /> Policy refusal
            </span>
          )}
        </div>
      </div>
    </div>
  );
}

export default function AssistantPage() {
  const [messages, setMessages] = useState<Message[]>([
    {
      id: 0,
      role: 'assistant',
      content:
        "Hello, I'm FinMind — your financial assistant. I can look up accounts, transactions, spending and forecasts, and I can manage cards, notifications and support tickets. Everything I report comes from your real business data. How can I help?",
      provider: 'deterministic',
    },
  ]);
  const [input, setInput] = useState('');
  const [isTyping, setIsTyping] = useState(false);
  const [privacy, setPrivacy] = useState(false);
  const [error, setError] = useState('');
  const [elapsed, setElapsed] = useState(0);
  const endRef = useRef<HTMLDivElement>(null);
  const dockRef = useSpecular<HTMLFormElement>();
  const handoffDone = useRef(false);

  // Real elapsed time while a request is in flight (no simulated progress).
  useEffect(() => {
    if (!isTyping) return;
    const start = Date.now();
    const t = window.setInterval(() => setElapsed((Date.now() - start) / 1000), 100);
    return () => {
      window.clearInterval(t);
      setElapsed(0);
    };
  }, [isTyping]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }, [messages, isTyping]);

  const send = async (text: string) => {
    const trimmed = text.trim();
    if (!trimmed || isTyping) return;
    setError('');
    const userMessage: Message = { id: Date.now(), role: 'user', content: trimmed };
    setMessages((prev) => [...prev, userMessage]);
    setInput('');
    setIsTyping(true);

    try {
      const reply = await api.post<AssistantReply>('/assistant/chat', {
        message: trimmed,
        privacy_sensitive: privacy,
      });
      setMessages((prev) => [
        ...prev,
        {
          id: Date.now() + 1,
          role: 'assistant',
          content: reply.response,
          steps: reply.steps,
          actions: reply.actions,
          provider: reply.provider,
          grounded: reply.grounded,
          refused: reply.refused,
          acted: false,
          route: reply.route,
          latencyMs: reply.latency_ms,
        },
      ]);
    } catch (err) {
      setMessages((prev) => [
        ...prev,
        {
          id: Date.now() + 1,
          role: 'assistant',
          content: apiErrorMessage(err, 'the assistant'),
          provider: 'deterministic',
        },
      ]);
    } finally {
      setIsTyping(false);
    }
  };

  const markActed = (messageId: number) => {
    setMessages((prev) =>
      prev.map((m) => (m.id === messageId ? { ...m, acted: true } : m)),
    );
  };

  const handleAction = (sourceMessageId: number, text: string) => {
    markActed(sourceMessageId);
    void send(text);
  };

  // A question handed over from the ⌘K palette is sent once on arrival.
  useEffect(() => {
    if (handoffDone.current) return;
    handoffDone.current = true;
    let q: string | null = null;
    try {
      q = sessionStorage.getItem(ASK_HANDOFF_KEY);
      sessionStorage.removeItem(ASK_HANDOFF_KEY);
    } catch {
      /* storage unavailable */
    }
    if (q) void send(q);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- run once on mount
  }, []);

  const lastReply = [...messages].reverse().find((m) => m.role === 'assistant' && m.route);
  const routeInfo = isTyping
    ? { pending: true, privacy }
    : { route: lastReply?.route, provider: lastReply?.provider, privacy };

  const showSuggestions =
    messages.filter((m) => m.role === 'user').length === 0 && !isTyping;

  return (
    <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_320px] animate-fade-up">
      <div className="flex flex-col h-[calc(100vh-10.5rem)] min-h-[540px] min-w-0">
        {/* Header */}
        <div className="ocean-panel rounded-[24px] px-5 sm:px-6 py-5 mb-4 relative overflow-hidden shadow-[var(--shadow-pop)]">
          <div className="hero-glow absolute -top-16 -right-10 w-64 h-64 rounded-full opacity-40 blur-3xl" aria-hidden />
          <div className="relative flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-center gap-3.5">
              <AiOrb size={42} active={isTyping} />
              <div>
                <h1 className="text-[19px] font-semibold text-white tracking-tight">FinMind AI</h1>
                <p className="text-[12.5px] text-[#c9d7e7] mt-0.5">
                  Verified backend tools first. Language models only explain verified results.
                </p>
              </div>
            </div>
            <div className="rounded-2xl bg-white/[0.08] border border-white/[0.14] px-4 py-3 sm:w-[300px] [&_*]:!text-white [&_.text-ink-500]:!text-[#c9d7e7]">
              <Toggle
                checked={privacy}
                onChange={setPrivacy}
                label="Privacy mode"
                description={
                  privacy
                    ? 'Never sent to a cloud provider. Local model only, if one is running.'
                    : 'Cloud AI (Gemini) may explain verified data.'
                }
              />
            </div>
          </div>
        </div>

        {/* Messages */}
        <div className="flex-1 overflow-y-auto space-y-5 px-1 pb-4" aria-live="polite">
          {showSuggestions && (
            <div className="flex flex-wrap gap-2 pt-1">
              {SUGGESTIONS.map((s, i) => (
                <button
                  key={s}
                  onClick={() => void send(s)}
                  className={cn(
                    'press focus-ring glass glass-specular rounded-full px-3.5 py-1.5 text-[12.5px] text-ink-700 hover:text-primary-600 animate-fade-up',
                    `stagger-${Math.min(i + 1, 6)}`,
                  )}
                >
                  {s}
                </button>
              ))}
            </div>
          )}

          {messages.map((message) =>
            message.role === 'user' ? (
              <div key={message.id} className="flex gap-3 justify-end animate-fade-up">
                <div className="max-w-[min(560px,85%)] rounded-2xl rounded-tr-md bg-primary-600 text-on-primary px-4 py-3 shadow-[var(--shadow-primary)]">
                  <p className="text-[13.5px] leading-relaxed">{message.content}</p>
                </div>
                <span className="w-8 h-8 rounded-full bg-surface-soft text-primary-600 flex items-center justify-center shrink-0 mt-0.5">
                  <User className="w-4 h-4" />
                </span>
              </div>
            ) : (
              <AssistantBubble key={message.id} message={message} onAction={(text) => handleAction(message.id, text)} />
            ),
          )}

          {isTyping && (
            <div className="flex gap-3 animate-fade-in">
              <AiOrb size={30} active className="mt-0.5" />
              <div className="glass glass-specular rounded-2xl rounded-tl-md px-4 py-3 flex items-center gap-3">
                <span className="flex items-center gap-1.5">
                  <span className="typing-dot w-1.5 h-1.5 rounded-full bg-primary-500" />
                  <span className="typing-dot w-1.5 h-1.5 rounded-full bg-primary-500" />
                  <span className="typing-dot w-1.5 h-1.5 rounded-full bg-primary-500" />
                </span>
                <span className="text-[12px] text-ink-500 tabular">
                  {privacy ? 'Working locally' : 'Checking your data'} · {elapsed.toFixed(1)} s
                </span>
              </div>
            </div>
          )}
          <div ref={endRef} />
        </div>

        {error && <p className="text-[12.5px] text-negative-600 mb-2">{error}</p>}

        {/* Glass command dock */}
        <form
          ref={dockRef}
          onSubmit={(e) => {
            e.preventDefault();
            void send(input);
          }}
          className="glass glass-strong glass-specular glass-pointer rounded-[22px] p-2 flex items-center gap-2"
        >
          <span className="pl-2 text-ink-400" aria-hidden>
            {privacy ? <Lock className="w-4 h-4" /> : <Cloud className="w-4 h-4" />}
          </span>
          <input
            value={input}
            onChange={(e) => setInput(e.target.value)}
            aria-label="Message FinMind AI"
            placeholder={privacy ? 'Ask privately — no cloud provider is used…' : 'Ask about your finances, documents, cards…'}
            className="flex-1 bg-transparent px-1.5 py-2 text-[14px] text-ink-950 placeholder:text-ink-400 outline-none"
            disabled={isTyping}
          />
          {privacy && (
            <Badge tone="primary" className="hidden sm:inline-flex">
              <ShieldCheck className="w-3 h-3" /> Private
            </Badge>
          )}
          <Button type="submit" disabled={!input.trim() || isTyping} aria-label="Send" className="rounded-[16px]">
            <Send className="w-4 h-4" />
          </Button>
        </form>
      </div>

      {/* Routing panel — driven by real reply metadata */}
      <aside className="hidden xl:block">
        <Card className="p-5 sticky top-24">
          <div className="flex items-center gap-2">
            <Route className="w-4 h-4 text-primary-600" />
            <h2 className="text-[14px] font-semibold text-ink-950">How this answer was routed</h2>
          </div>
          <p className="text-[12px] text-ink-500 mt-1 leading-relaxed">
            {isTyping
              ? 'Privacy gate and intent resolver run first; the rest of the path appears when the server replies.'
              : lastReply
                ? `${routeLabel(lastReply)}${typeof lastReply.latencyMs === 'number' ? ` · ${(lastReply.latencyMs / 1000).toFixed(2)} s on the server` : ''}.`
                : 'Ask a question to see the path your request takes.'}
          </p>
          <RouteDiagram info={routeInfo} className="mt-3" />
          <ul className="mt-3 space-y-1.5 text-[11.5px] text-ink-500">
            <li>• Simple look-ups are answered by backend tools without a language model.</li>
            <li>• Privacy mode never calls Gemini; a local Ollama model is used only if it is running.</li>
            <li>• The business is always taken from your login, never from the message.</li>
          </ul>
        </Card>
      </aside>
    </div>
  );
}
