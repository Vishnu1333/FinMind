'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  AudioLines,
  Camera,
  Check,
  Cloud,
  ExternalLink,
  FileSearch,
  Globe,
  ImagePlus,
  Info,
  LineChart,
  ListOrdered,
  Lock,
  Mic,
  Package,
  Paperclip,
  Radio,
  Route,
  Send,
  Settings2,
  ShieldAlert,
  ShieldCheck,
  ShieldQuestion,
  Sparkles,
  Square,
  Trash2,
  User,
  Volume2,
  Wallet,
  X,
} from 'lucide-react';
import { api, apiErrorMessage } from '@/lib/api';
import { ASK_HANDOFF_KEY } from '@/lib/nav';
import { Badge, Button, Modal, cn } from '@/components/ui';
import { AiOrb } from '@/components/glass';
import { AccuracyTag } from '@/components/accuracy';
import RouteDiagram from '@/components/RouteDiagram';
import {
  AttachmentChip,
  CameraModal,
  ImageEditor,
  PhotoSearchCard,
  SpeechSettings,
  VisionCard,
  VoicePanel,
} from '@/components/assistant/media';
import {
  ACCEPTED_IMAGE_TYPES,
  type Capabilities,
  type CropRect,
  type Lang,
  type LiveState,
  LiveVoiceClient,
  type PhotoSearchResponse,
  type SpeechPrefs,
  TurnDetector,
  type VisionResponse,
  encodeWav,
  loadSpeechPrefs,
  mm,
  openMic,
  prepareImage,
  saveSpeechPrefs,
  speak,
  speechSupported,
  stopSpeaking,
} from '@/lib/multimodal';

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

interface Citation {
  index: number;
  title: string;
  url: string;
  source?: string | null;
  published_date?: string | null;
}

/** Where an answer came from, as reported by the server. */
interface Provenance {
  type:
    | 'verified_data'
    | 'ai_explanation'
    | 'web_verified'
    | 'unverified_model'
    | 'local_model'
    | 'deterministic_fallback'
    | 'policy'
    | 'unable_to_verify';
  label: string;
  source: string;
  verified: string[];
  citations: Citation[];
  notes: string[];
  search_queries: string[];
  search_provider?: string | null;
  region?: string | null;
  checked_at: string;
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
  route_class?: string | null;
  provenance?: Provenance | null;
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
  routeClass?: string | null;
  provenance?: Provenance | null;
  latencyMs?: number | null;
  /** user: how it was entered */
  via?: 'voice' | 'live';
  /** user voice in Telugu: English rendering sent to the assistant */
  english?: string;
  thumb?: string;
  vision?: VisionResponse;
  search?: PhotoSearchResponse;
  live?: boolean;
  partial?: boolean;
}

interface Attachment {
  src: string; // object/data URL kept in memory only
  name: string;
  rotation: number;
  crop: CropRect | null;
  mode: 'ask' | 'search';
}

type VoiceMode = 'dictate' | 'conversation' | 'live';
type MenuKey = 'ask' | 'camera' | 'search' | 'settings';

const MENU: { key: MenuKey; icon: typeof Camera; label: string; hint: string }[] = [
  { key: 'ask', icon: ImagePlus, label: 'Ask about a photo', hint: 'Invoice, receipt, statement or chart' },
  { key: 'camera', icon: Camera, label: 'Take a photo', hint: 'Use your camera' },
  { key: 'search', icon: FileSearch, label: 'Search with photo', hint: 'Find matching documents you uploaded' },
  { key: 'settings', icon: Settings2, label: 'Voice reply settings', hint: 'Voice, speed, auto-read' },
];

/** How an answer was produced, as reported by the backend (`route`). */
function routeLabel(m: Message): string {
  if (m.provenance) return m.provenance.label;
  if (m.live) return 'Live voice (Gemini Live) · not independently verified';
  if (m.vision) return 'Read from your photo · unverified until you confirm';
  if (m.search) return 'Search with Photo · your documents only';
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
  { icon: Wallet, text: "What's my current account balance?" },
  { icon: ListOrdered, text: 'Show my last 10 transactions.' },
  { icon: Package, text: 'How much did I spend on inventory this month?' },
  { icon: LineChart, text: 'Analyze my cash flow.' },
  { icon: Sparkles, text: 'What will my cash flow look like over the next 30 days?' },
  { icon: AlertTriangle, text: 'Show unusual transactions.' },
];

/** A compact on/off pill for the assistant header. */
function SwitchChip({
  icon: Icon,
  label,
  checked,
  disabled = false,
  title,
  onChange,
}: {
  icon: React.ComponentType<{ className?: string }>;
  label: string;
  checked: boolean;
  disabled?: boolean;
  title: string;
  onChange: (value: boolean) => void;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      title={title}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={cn(
        'press focus-ring inline-flex items-center gap-1.5 h-8 px-3 rounded-full border text-[12.5px] font-medium transition-colors',
        checked
          ? 'bg-primary-600 border-primary-600 text-on-primary'
          : 'bg-surface border-line text-ink-600 hover:text-ink-900',
        disabled && 'opacity-50 cursor-not-allowed',
      )}
    >
      <Icon className="w-3.5 h-3.5" />
      {label}
    </button>
  );
}

/**
 * Seconds since a request started. Ticks on its own, so the rest of the
 * (large) assistant page doesn't re-render ten times a second while waiting.
 */
function Elapsed() {
  const [seconds, setSeconds] = useState(0);
  useEffect(() => {
    const start = Date.now();
    const t = window.setInterval(() => setSeconds((Date.now() - start) / 1000), 100);
    return () => window.clearInterval(t);
  }, []);
  return <>{seconds.toFixed(1)} s</>;
}

const LANG_KEY = 'finmind_voice_lang';
let seq = 0;
/** Unique, increasing message ids. */
function nextId() {
  seq += 1;
  return Date.now() * 1000 + (seq % 1000);
}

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

/** Message text with the word currently being spoken highlighted. */
function SpokenText({ text, charIndex }: { text: string; charIndex: number | null }) {
  if (charIndex === null || charIndex < 0 || charIndex >= text.length) return <>{text}</>;
  const end = text.slice(charIndex).search(/\s/);
  const stop = end < 0 ? text.length : charIndex + end;
  return (
    <>
      {text.slice(0, charIndex)}
      <span className="word-now">{text.slice(charIndex, stop)}</span>
      {text.slice(stop)}
    </>
  );
}

/** The short, professional source label shown under each answer. */
const SOURCE: Record<Provenance['type'], { text: string; icon: typeof ShieldCheck; tone: string }> = {
  verified_data: { text: 'Verified business data', icon: ShieldCheck, tone: 'text-positive-600' },
  deterministic_fallback: { text: 'Verified business data', icon: ShieldCheck, tone: 'text-positive-600' },
  ai_explanation: { text: 'AI explanation', icon: Sparkles, tone: 'text-primary-600' },
  web_verified: { text: 'Web verified', icon: Globe, tone: 'text-primary-600' },
  unverified_model: { text: 'Unverified model response', icon: ShieldQuestion, tone: 'text-caution-600' },
  local_model: { text: 'Private local response', icon: Lock, tone: 'text-primary-600' },
  policy: { text: 'Policy response', icon: ShieldAlert, tone: 'text-ink-500' },
  unable_to_verify: { text: 'Could not verify', icon: ShieldQuestion, tone: 'text-caution-600' },
};

function SourceLabel({ p }: { p: Provenance }) {
  const s = SOURCE[p.type] ?? SOURCE.policy;
  const Icon = s.icon;
  const detail =
    p.type === 'ai_explanation'
      ? 'of verified business data'
      : p.type === 'deterministic_fallback'
        ? 'AI unavailable · direct tool report'
        : p.type === 'local_model'
          ? 'local model over verified data'
          : null;
  const checked = new Date(p.checked_at);
  return (
    <span
      className="inline-flex items-center gap-1"
      title={`${p.label}. Source: ${p.source}. Checked ${checked.toLocaleString()}.`}
    >
      <Icon className={cn('w-3 h-3', s.tone)} />
      <span className={cn('font-medium', s.tone)}>{s.text}</span>
      {detail && <span>· {detail}</span>}
    </span>
  );
}

/** What was verified, citations for web answers, and any caveats. */
function Evidence({ p }: { p: Provenance }) {
  const web = p.type === 'web_verified' || (p.type === 'unable_to_verify' && p.citations.length > 0);
  if (!p.verified.length && !p.citations.length && !p.notes.length) return null;
  return (
    <div className="space-y-2">
      {p.verified.length > 0 && (
        <p className="text-[11.5px] text-ink-500">
          <span className="font-medium text-ink-600">Checked in FinMind:</span> {p.verified.join(' · ')}
        </p>
      )}
      {web && (
        <div className="rounded-xl border border-line bg-surface/70 px-3.5 py-2.5">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-ink-500">
            {p.type === 'web_verified' ? 'Sources' : 'Sources checked (they did not confirm an answer)'}
          </p>
          <ol className="mt-1.5 space-y-1.5">
            {p.citations.map((c) => (
              <li key={`${c.index}-${c.url}`} className="flex gap-2 text-[12px] leading-snug">
                <span className="text-ink-400 tabular shrink-0">[{c.index}]</span>
                <span className="min-w-0">
                  <a
                    href={c.url}
                    target="_blank"
                    rel="noopener noreferrer nofollow"
                    className="font-medium text-primary-600 hover:underline inline-flex items-center gap-1 break-all"
                  >
                    {c.title}
                    <ExternalLink className="w-3 h-3 shrink-0" />
                  </a>
                  <span className="block text-ink-500">
                    {[c.source, c.published_date ? `published ${c.published_date}` : null].filter(Boolean).join(' · ')}
                  </span>
                </span>
              </li>
            ))}
          </ol>
          <p className="mt-2 text-[11px] text-ink-400">
            Searched {new Date(p.checked_at).toLocaleString()}
            {p.region ? ` · region: ${p.region}` : ''}. Web pages are third-party content; check important details at the source.
          </p>
        </div>
      )}
      {p.notes.map((n) => (
        <p key={n} className="flex items-start gap-1.5 text-[11.5px] text-caution-600">
          <ShieldAlert className="w-3 h-3 mt-0.5 shrink-0" />
          {n}
        </p>
      ))}
    </div>
  );
}

function AssistantBubble({
  message,
  onAction,
  onSpeak,
  speaking,
  charIndex,
  canSpeak,
}: {
  message: Message;
  onAction: (text: string) => void;
  onSpeak: () => void;
  speaking: boolean;
  charIndex: number | null;
  canSpeak: boolean;
}) {
  const pending = (message.actions ?? []).find((a) => a.type === 'confirm_block' && !message.acted);

  return (
    <div className="flex gap-3 animate-fade-up">
      <AiOrb size={30} className="mt-0.5" />
      <div className="min-w-0 max-w-[min(680px,90%)] space-y-3">
        {message.content && (
          <div className="rounded-2xl rounded-tl-md bg-surface border border-line px-4 py-3 shadow-[var(--shadow-card)]">
            <p className="text-[13.5px] text-ink-800 leading-relaxed whitespace-pre-wrap">
              <SpokenText text={message.content} charIndex={speaking ? charIndex : null} />
              {message.partial && <span className="typing-dot inline-block w-1.5 h-1.5 ml-1 rounded-full bg-primary-500" />}
            </p>
          </div>
        )}

        {message.vision && (
          <VisionCard data={message.vision} thumb={message.thumb} onAsk={(q) => onAction(q)} />
        )}
        {message.search && <PhotoSearchCard data={message.search} thumb={message.thumb} />}

        {message.provenance && !message.partial && <Evidence p={message.provenance} />}

        {message.steps && message.steps.length > 0 && (
          <details className="group">
            <summary className="cursor-pointer list-none inline-flex items-center gap-1 text-[11.5px] font-medium text-ink-500 hover:text-ink-800 select-none">
              <span className="transition-transform group-open:rotate-90">›</span>
              Show the {message.steps.length === 1 ? 'step' : `${message.steps.length} steps`} behind this answer
            </summary>
            <div className="space-y-2 mt-2">
              {message.steps.map((step, i) => (
                <StepCard key={i} step={step} />
              ))}
            </div>
          </details>
        )}

        {pending && (
          <div className="rounded-xl border border-caution-600/25 bg-caution-50/60 p-4">
            <div className="flex items-start gap-2.5">
              <ShieldAlert className="w-4 h-4 text-caution-600 mt-0.5 shrink-0" />
              <div className="flex-1">
                <p className="text-[13px] text-ink-700">
                  Confirm blocking card <span className="font-semibold">•••• {pending.last_four}</span>?
                </p>
                <p className="text-[11.5px] text-ink-500 mt-0.5">For safety, this needs a tap or typed “confirm” — not voice.</p>
                <div className="flex gap-2 mt-3">
                  <Button size="sm" variant="danger" onClick={() => onAction('confirm')} className="gap-1.5">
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

        {!message.partial && (
          <div className="flex flex-wrap items-center gap-2 text-[11px] text-ink-500">
            {message.provenance ? (
              <SourceLabel p={message.provenance} />
            ) : (
              <span>{routeLabel(message)}</span>
            )}
            {typeof message.latencyMs === 'number' && (
              <span className="tabular" title="Server processing time">
                · {(message.latencyMs / 1000).toFixed(message.latencyMs < 1000 ? 2 : 1)} s
              </span>
            )}
            {message.refused && (
              <span className="inline-flex items-center gap-1 text-caution-600">
                <ShieldAlert className="w-3 h-3" /> Policy refusal
              </span>
            )}
            {canSpeak && message.content && !message.live && (
              <button
                type="button"
                onClick={onSpeak}
                className="press focus-ring inline-flex items-center gap-1 rounded-full px-2 py-0.5 hover:bg-surface-soft text-ink-500 hover:text-primary-600"
                aria-label={speaking ? 'Stop reading aloud' : 'Read aloud'}
              >
                {speaking ? <Square className="w-3 h-3" /> : <Volume2 className="w-3 h-3" />}
                {speaking ? 'Stop' : 'Listen'}
              </button>
            )}
          </div>
        )}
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
        "Hello, I'm FinMind — your financial assistant. I can look up accounts, transactions, spending and forecasts, read invoices and receipts from photos, and talk with you by voice in English or Telugu. Everything I report comes from your real business data. How can I help?",
      provider: 'deterministic',
    },
  ]);
  const [input, setInput] = useState('');
  const [isTyping, setIsTyping] = useState(false);
  const [busyLabel, setBusyLabel] = useState('');
  const [privacy, setPrivacy] = useState(false);
  // On: search the web when a question needs current information. Off: never.
  const [webSearch, setWebSearch] = useState(true);
  const webSearchRef = useRef(webSearch);
  useEffect(() => {
    webSearchRef.current = webSearch;
  }, [webSearch]);
  const [error, setError] = useState('');
  const [caps, setCaps] = useState<Capabilities | null>(null);

  // photos
  const [attachment, setAttachment] = useState<Attachment | null>(null);
  const [progress, setProgress] = useState<number | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [cameraOpen, setCameraOpen] = useState(false);
  const [editorOpen, setEditorOpen] = useState(false);
  const [dragging, setDragging] = useState(false);
  const fileRef = useRef<HTMLFileInput>(null);
  const captureRef = useRef<HTMLFileInput>(null);
  const pickModeRef = useRef<'ask' | 'search'>('ask');

  // voice
  const [lang, setLang] = useState<Lang>('en');
  const [voiceMode, setVoiceMode] = useState<VoiceMode | null>(null);
  const [voiceState, setVoiceState] = useState<LiveState | 'transcribing'>('idle');
  // Mic level lives in a ref: the wave reads it every frame, so audio chunks never re-render the page.
  const levelRef = useRef(0);
  const [voiceFrom, setVoiceFrom] = useState(0);
  const [voiceSeconds, setVoiceSeconds] = useState(0);
  const [voiceNote, setVoiceNote] = useState('');
  const [dictated, setDictated] = useState<{ text: string; english: string; language: string } | null>(null);
  const [prefs, setPrefs] = useState<SpeechPrefs>({ voiceURI: null, rate: 1, muted: false, autoSpeak: false });
  const [speechOpen, setSpeechOpen] = useState(false);
  const [aboutOpen, setAboutOpen] = useState(false);
  const [speakingId, setSpeakingId] = useState<number | null>(null);
  const [charIndex, setCharIndex] = useState<number | null>(null);
  const [canSpeak, setCanSpeak] = useState(false);
  const [liveMax, setLiveMax] = useState<number | undefined>(undefined);

  const endRef = useRef<HTMLDivElement>(null);
  const handoffDone = useRef(false);
  const micRef = useRef<{ stop: () => void } | null>(null);
  const liveRef = useRef<LiveVoiceClient | null>(null);
  const modeRef = useRef<VoiceMode | null>(null);
  const convRef = useRef<{ phase: 'listening' | 'busy' | 'speaking'; chunks: Int16Array[]; pre: Int16Array[]; det: TurnDetector }>(
    { phase: 'listening', chunks: [], pre: [], det: new TurnDetector() },
  );
  const liveIds = useRef<{ user: number | null; model: number | null }>({ user: null, model: null });
  const privacyRef = useRef(privacy);
  const prefsRef = useRef(prefs);
  const langRef = useRef(lang);
  useEffect(() => {
    privacyRef.current = privacy;
    prefsRef.current = prefs;
    langRef.current = lang;
  }, [privacy, prefs, lang]);

  // ---------------------------------------------------------------- setup
  useEffect(() => {
    let alive = true;
    mm.capabilities().then((c) => alive && setCaps(c)).catch(() => {});
    // Browser-only preferences are read after hydration.
    void Promise.resolve().then(() => {
      if (!alive) return;
      try {
        const l = localStorage.getItem(LANG_KEY) as Lang | null;
        if (l === 'en' || l === 'te' || l === 'auto') setLang(l);
      } catch {
        /* storage unavailable */
      }
      setPrefs(loadSpeechPrefs());
      setCanSpeak(speechSupported());
    });
    return () => {
      alive = false;
    };
  }, []);

  // Stop every device and playback when leaving the page.
  useEffect(
    () => () => {
      micRef.current?.stop();
      liveRef.current?.stop('Left the page');
      stopSpeaking();
    },
    [],
  );

  useEffect(() => {
    if (!voiceMode) return;
    const start = Date.now();
    const t = window.setInterval(() => setVoiceSeconds((Date.now() - start) / 1000), 250);
    return () => {
      window.clearInterval(t);
      setVoiceSeconds(0);
    };
  }, [voiceMode]);

  useEffect(() => {
    // Only follow the conversation once there is one; otherwise the welcome
    // (and its heading) would be scrolled out of view on small screens.
    if (!isTyping && !messages.some((m) => m.role === 'user')) return;
    endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }, [messages, isTyping]);

  const pushLevel = useCallback((l: number) => {
    levelRef.current = l;
  }, []);

  const addMessage = (m: Omit<Message, 'id'>, id = nextId()) => {
    setMessages((prev) => [...prev, { ...m, id }]);
    return id;
  };

  // -------------------------------------------------------------- speech
  const speakMessage = (id: number, text: string, onDone?: () => void) => {
    setSpeakingId(id);
    setCharIndex(null);
    const u = speak(text, prefsRef.current, privacyRef.current, {
      onWord: (i) => setCharIndex(i),
      onEnd: () => {
        setSpeakingId((cur) => (cur === id ? null : cur));
        setCharIndex(null);
        onDone?.();
      },
      onError: (msg) => setError(msg),
    });
    if (!u) {
      setSpeakingId(null);
      onDone?.();
    }
  };

  // ------------------------------------------------------------ text chat
  const send = async (
    text: string,
    opts: { display?: string; via?: 'voice'; english?: string } = {},
  ): Promise<{ id: number; text: string } | null> => {
    const trimmed = text.trim();
    if (!trimmed || isTyping) return null;
    setError('');
    addMessage({ role: 'user', content: opts.display ?? trimmed, via: opts.via, english: opts.english });
    setInput('');
    setDictated(null);
    setIsTyping(true);
    setBusyLabel(privacyRef.current ? 'Working locally' : 'Checking');
    try {
      const reply = await api.post<AssistantReply>('/assistant/chat', {
        message: trimmed,
        privacy_sensitive: privacyRef.current,
        input_mode: opts.via === 'voice' ? 'voice' : 'text',
        web_search: privacyRef.current || !webSearchRef.current ? false : null,
      });
      const id = addMessage({
        role: 'assistant',
        content: reply.response,
        steps: reply.steps,
        actions: reply.actions,
        provider: reply.provider,
        grounded: reply.grounded,
        refused: reply.refused,
        acted: false,
        route: reply.route,
        routeClass: reply.route_class,
        provenance: reply.provenance ?? null,
        latencyMs: reply.latency_ms,
      });
      if (opts.via === 'voice' && prefsRef.current.autoSpeak && modeRef.current !== 'conversation') speakMessage(id, reply.response);
      return { id, text: reply.response };
    } catch (err) {
      const msg = apiErrorMessage(err, 'the assistant');
      const id = addMessage({ role: 'assistant', content: msg, provider: 'deterministic' });
      return { id, text: msg };
    } finally {
      setIsTyping(false);
    }
  };

  const markActed = (messageId: number) => {
    setMessages((prev) => prev.map((m) => (m.id === messageId ? { ...m, acted: true } : m)));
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

  // -------------------------------------------------------------- speech
  const toggleSpeak = (m: Message) => {
    if (speakingId === m.id) {
      stopSpeaking();
      setSpeakingId(null);
      return;
    }
    speakMessage(m.id, m.content);
  };

  const updatePrefs = (p: SpeechPrefs) => {
    setPrefs(p);
    saveSpeechPrefs(p);
  };

  const chooseLang = (l: Lang) => {
    setLang(l);
    try {
      localStorage.setItem(LANG_KEY, l);
    } catch {
      /* storage unavailable */
    }
  };

  // ------------------------------------------------------------ voice: shared
  // What the voice panel shows: the latest turn of this voice session.
  const voiceTurn = voiceMode && voiceMode !== 'dictate' ? [...messages].reverse().find((m) => m.id > voiceFrom && m.content) : undefined;
  const voiceCaption = {
    who: voiceTurn ? (voiceTurn.role === 'user' ? 'You' : 'FinMind') : null,
    text:
      voiceMode === 'dictate'
        ? voiceState === 'transcribing'
          ? 'Turning your words into text…'
          : `I'm listening. Speak in ${lang === 'te' ? 'Telugu' : lang === 'auto' ? 'English or Telugu' : 'English'}, then tap to finish.`
        : voiceTurn
          ? voiceTurn.content
          : voiceState === 'connecting'
            ? 'Connecting your voice session…'
            : 'Hi, I am listening. Ask about your balance, spending or cash flow.',
    charIndex: voiceTurn && speakingId === voiceTurn.id ? charIndex : null,
    active: voiceTurn ? voiceTurn.partial === true || voiceState === 'listening' : true,
  };
  const privacyBlocksVoice = privacy && caps !== null && !caps.local.transcription;

  const stopVoice = useCallback((note?: string) => {
    micRef.current?.stop();
    micRef.current = null;
    liveRef.current?.stop(note ?? 'Ended');
    liveRef.current = null;
    stopSpeaking();
    modeRef.current = null;
    setVoiceMode(null);
    setVoiceState('idle');
    levelRef.current = 0;
    setSpeakingId(null);
  }, []);

  const transcribe = async (chunks: Int16Array[]) => {
    const wav = encodeWav(chunks, 16000);
    const t0 = performance.now();
    const r = await mm.transcribe(wav, langRef.current, privacyRef.current);
    setVoiceNote(`transcribed in ${((performance.now() - t0) / 1000).toFixed(1)} s`);
    return r;
  };

  const micError = (e: unknown) => {
    const name = (e as DOMException)?.name;
    setError(
      name === 'NotAllowedError'
        ? 'Microphone permission was denied. Allow it in your browser’s site settings, or type your message.'
        : name === 'NotFoundError'
          ? 'No microphone was found on this device.'
          : apiErrorMessage(e, 'voice input'),
    );
  };

  // ------------------------------------------------------------ dictation
  const startDictation = async () => {
    if (privacyBlocksVoice) {
      setError('Private voice input needs a local speech-to-text model, and none is installed on this server. Type your message, or turn off privacy mode.');
      return;
    }
    setError('');
    stopSpeaking();
    const chunks: Int16Array[] = [];
    const det = new TurnDetector(1500);
    let heard = false;
    let finished = false;
    const finish = async () => {
      if (finished) return;
      finished = true;
      micRef.current?.stop();
      micRef.current = null;
      if (!heard || chunks.length < 6) {
        stopVoice();
        setError('No speech was heard. Try again a little closer to the microphone.');
        return;
      }
      setVoiceState('transcribing');
      try {
        const r = await transcribe(chunks);
        if (!r.text.trim()) {
          setError('No words were recognised. Please try again.');
        } else {
          setInput(r.text);
          setDictated({ text: r.text, english: r.english, language: r.language });
        }
      } catch (e) {
        setError(apiErrorMessage(e, 'transcription'));
      } finally {
        stopVoice();
      }
    };
    try {
      modeRef.current = 'dictate';
      setVoiceFrom(nextId());
      setVoiceMode('dictate');
      setVoiceState('connecting');
      setVoiceNote(lang === 'te' ? 'Telugu' : lang === 'auto' ? 'auto-detect' : 'English');
      const started = Date.now();
      micRef.current = await openMic(({ pcm, level }) => {
        pushLevel(level);
        chunks.push(pcm);
        const ev = det.push(level);
        if (ev === 'start') heard = true;
        if ((ev === 'end' && heard) || Date.now() - started > 60000) void finish();
      });
      (micRef.current as { finish?: () => void }).finish = () => void finish();
      setVoiceState('listening');
    } catch (e) {
      stopVoice();
      micError(e);
    }
  };

  // ------------------------------------------------- voice conversation
  const listenTurn = () => {
    const c = convRef.current;
    c.phase = 'listening';
    c.chunks = [];
    c.det = new TurnDetector(900);
    setVoiceState('listening');
  };

  const handleConversationTurn = async (chunks: Int16Array[]) => {
    const c = convRef.current;
    c.phase = 'busy';
    setVoiceState('transcribing');
    try {
      const r = await transcribe(chunks);
      if (modeRef.current !== 'conversation') return;
      if (!r.text.trim()) {
        listenTurn();
        return;
      }
      setVoiceState('thinking');
      const english = r.language !== 'en' && r.english ? r.english : r.text;
      const reply = await send(english, { display: r.text, via: 'voice', english: english !== r.text ? english : undefined });
      if (modeRef.current !== 'conversation') return;
      if (reply && !prefsRef.current.muted) {
        c.phase = 'speaking';
        setVoiceState('speaking');
        speakMessage(reply.id, reply.text, () => {
          if (modeRef.current === 'conversation' && convRef.current.phase === 'speaking') listenTurn();
        });
      } else {
        listenTurn();
      }
    } catch (e) {
      setError(apiErrorMessage(e, 'voice'));
      if (modeRef.current === 'conversation') listenTurn();
    }
  };

  const startConversation = async () => {
    if (privacyBlocksVoice) {
      setError('Private voice needs a local speech-to-text model, and none is installed on this server.');
      return;
    }
    setError('');
    try {
      modeRef.current = 'conversation';
      setVoiceFrom(nextId());
      setVoiceMode('conversation');
      setVoiceState('connecting');
      setVoiceNote('record → transcribe → answer → speak');
      listenTurn();
      micRef.current = await openMic(({ pcm, level }) => {
        pushLevel(level);
        const c = convRef.current;
        if (c.phase === 'busy') return;
        c.pre.push(pcm);
        if (c.pre.length > 6) c.pre.shift(); // ~300 ms pre-roll
        const ev = c.det.push(level);
        if (c.phase === 'speaking') {
          if (ev === 'start') {
            // Barge-in: the user spoke over the reply.
            stopSpeaking();
            setSpeakingId(null);
            c.phase = 'listening';
            c.chunks = [...c.pre];
            setVoiceState('listening');
          }
          return;
        }
        if (c.det.speaking || ev === 'end') c.chunks.push(pcm);
        if (ev === 'start') c.chunks = [...c.pre];
        if (ev === 'end' && c.chunks.length > 6) void handleConversationTurn(c.chunks);
      });
      setVoiceState('listening');
    } catch (e) {
      stopVoice();
      micError(e);
    }
  };

  // ------------------------------------------------------------ live voice
  const startLive = async () => {
    if (privacy) {
      setError('Live voice runs on Google’s cloud, so it’s off in privacy mode.');
      return;
    }
    setError('');
    stopSpeaking();
    liveIds.current = { user: null, model: null };
    const upsert = (key: 'user' | 'model', text: string, final: boolean) => {
      const id = liveIds.current[key];
      if (id === null) {
        const nid = nextId();
        liveIds.current[key] = final ? null : nid;
        setMessages((prev) => [
          ...prev,
          key === 'user'
            ? { id: nid, role: 'user', content: text, via: 'live', partial: !final }
            : { id: nid, role: 'assistant', content: text, live: true, partial: !final, grounded: false },
        ]);
      } else {
        setMessages((prev) => prev.map((m) => (m.id === id ? { ...m, content: text, partial: !final } : m)));
        if (final) liveIds.current[key] = null;
      }
    };
    const client = new LiveVoiceClient({
      onState: (s) => setVoiceState(s),
      onUserText: (t, f) => upsert('user', t, f),
      onModelText: (t, f) => upsert('model', t, f),
      onTool: (name, ok, ms) => setVoiceNote(`${name.replace(/_/g, ' ')} ${ok ? '✓' : '✗'} ${Math.round(ms)} ms`),
      onLevel: pushLevel,
      onError: (m) => setError(m),
      onEnd: (reason) => {
        if (liveRef.current === client) {
          liveRef.current = null;
          stopVoice(reason);
          if (reason !== 'Ended') setVoiceNote(reason);
        }
      },
      onMetric: (name, ms) => {
        if (name === 'first_audio') setVoiceNote(`first reply audio ${Math.round(ms)} ms after you stopped`);
        if (name === 'connect') setVoiceNote(`connected in ${Math.round(ms)} ms`);
      },
    });
    liveRef.current = client;
    modeRef.current = 'live';
    setVoiceFrom(nextId());
    setVoiceMode('live');
    try {
      await client.start();
      setLiveMax(client.session?.max_seconds);
    } catch (e) {
      liveRef.current = null;
      stopVoice();
      micError(e);
    }
  };

  // ---------------------------------------------------------------- photos
  const attachFile = (file: File | undefined, mode: 'ask' | 'search') => {
    if (!file) return;
    if (!ACCEPTED_IMAGE_TYPES.includes(file.type)) {
      setError('Only JPEG, PNG or WebP photos can be attached.');
      return;
    }
    if (caps && file.size > caps.limits.image_max_bytes * 3) {
      setError('That photo is too large.');
      return;
    }
    if (attachment?.src.startsWith('blob:')) URL.revokeObjectURL(attachment.src);
    setError('');
    setAttachment({ src: URL.createObjectURL(file), name: file.name || 'Photo', rotation: 0, crop: null, mode });
  };

  const removeAttachment = () => {
    if (attachment?.src.startsWith('blob:')) URL.revokeObjectURL(attachment.src);
    setAttachment(null);
  };

  const openPicker = (mode: 'ask' | 'search', camera = false) => {
    setMenuOpen(false);
    pickModeRef.current = mode;
    if (camera) {
      const touch = typeof window !== 'undefined' && window.matchMedia('(pointer: coarse)').matches;
      if (touch) captureRef.current?.click();
      else setCameraOpen(true);
      return;
    }
    fileRef.current?.click();
  };

  const onMenu = (key: MenuKey) => {
    if (key === 'settings') {
      setMenuOpen(false);
      setSpeechOpen(true);
    } else if (key === 'camera') openPicker('ask', true);
    else openPicker(key);
  };

  const privacyBlocksImages = privacy && caps !== null && !caps.local.vision;

  const sendPhoto = async (question: string) => {
    if (!attachment) return;
    if (privacyBlocksImages) {
      setError(
        'Private mode can’t read photos: no local vision model is available on this server. Remove the photo or turn off privacy mode.',
      );
      return;
    }
    const a = attachment;
    setError('');
    setIsTyping(true);
    setBusyLabel(a.mode === 'search' ? 'Reading photo and searching your documents' : 'Reading your photo');
    setProgress(0);
    try {
      const blob = await prepareImage(a.src, a.rotation, a.crop);
      const thumb = URL.createObjectURL(blob);
      addMessage({
        role: 'user',
        content: a.mode === 'search' ? 'Search my documents with this photo' : question || 'What does this show?',
        thumb,
      });
      setInput('');
      if (a.mode === 'search') {
        const r = await mm.photoSearch(blob, privacy, setProgress);
        addMessage({ role: 'assistant', content: r.read.answer, search: r, thumb });
      } else {
        const r = await mm.vision(blob, question, privacy, setProgress);
        addMessage({ role: 'assistant', content: r.answer, vision: r, thumb });
      }
      if (a.src.startsWith('blob:')) URL.revokeObjectURL(a.src);
      setAttachment(null);
    } catch (e) {
      addMessage({ role: 'assistant', content: apiErrorMessage(e, 'photo reading'), provider: 'deterministic' });
    } finally {
      setProgress(null);
      setIsTyping(false);
    }
  };

  const deleteMedia = async () => {
    removeAttachment();
    setMessages((prev) =>
      prev.map((m) => {
        if (m.thumb?.startsWith('blob:')) URL.revokeObjectURL(m.thumb);
        return m.thumb ? { ...m, thumb: undefined } : m;
      }),
    );
    try {
      const r = await mm.clearMediaCache();
      setVoiceNote('');
      setError('');
      addMessage({
        role: 'assistant',
        content: `Photos removed from this conversation, and ${r.removed} cached reading${r.removed === 1 ? '' : 's'} deleted on the server. FinMind never stores your photos or recordings.`,
        provider: 'deterministic',
      });
    } catch (e) {
      setError(apiErrorMessage(e, 'deleting media'));
    }
  };

  // ---------------------------------------------------------------- submit
  const onSubmit = () => {
    if (attachment) {
      void sendPhoto(input.trim());
      return;
    }
    if (dictated && input === dictated.text) {
      const english = dictated.language !== 'en' && dictated.english ? dictated.english : dictated.text;
      void send(english, { display: dictated.text, via: 'voice', english: english !== dictated.text ? english : undefined });
      return;
    }
    void send(input);
  };

  const lastReply = [...messages].reverse().find((m) => m.role === 'assistant' && m.route);
  const routeInfo = isTyping
    ? { pending: true, privacy }
    : { route: lastReply?.route, provider: lastReply?.provider, privacy };

  const showSuggestions = messages.filter((m) => m.role === 'user').length === 0 && !isTyping;
  const liveAvailable = !!caps?.cloud.live_voice && !privacy;

  return (
    <div className="flex flex-col h-[calc(100vh-8.5rem)] min-h-[520px] max-w-[880px] mx-auto w-full">
      {/* Header: title on the left, the two switches on the right */}
      <header className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-line">
        <div className="flex items-center gap-3 min-w-0">
          <AiOrb size={34} active={isTyping || voiceState === 'speaking'} />
          <div className="min-w-0">
            <h1 className="text-[18px] font-semibold text-ink-950 tracking-tight leading-tight">FinMind AI</h1>
            <p className="text-[12.5px] text-ink-500 truncate">Answers come from the money you recorded.</p>
            <AccuracyTag kind="ai" className="mt-1" />
          </div>
        </div>
        <div className="flex items-center gap-2">
          <SwitchChip
            icon={Lock}
            label="Private"
            checked={privacy}
            title={
              privacy
                ? 'Privacy mode on: nothing goes to a cloud provider. Local models only, if installed.'
                : 'Privacy mode off: cloud AI (Gemini) may explain data, transcribe voice and read photos.'
            }
            onChange={(v) => {
              if (v && voiceMode === 'live') stopVoice('Privacy mode turned on');
              setPrivacy(v);
            }}
          />
          <SwitchChip
            icon={Globe}
            label="Web search"
            checked={webSearch && !privacy}
            disabled={privacy}
            title={
              privacy
                ? 'Off in privacy mode.'
                : 'Checks current information online and cites sources. Your business data is never sent.'
            }
            onChange={setWebSearch}
          />
          <Button variant="ghost" size="sm" aria-label="How FinMind AI works" title="How FinMind AI works" onClick={() => setAboutOpen(true)} className="rounded-full">
            <Info className="w-4 h-4" />
          </Button>
        </div>
      </header>

      <div
        className={cn('flex-1 flex flex-col min-h-0', dragging && 'drop-glow')}
        onDragOver={(e) => {
          if (Array.from(e.dataTransfer.types).includes('Files')) {
            e.preventDefault();
            setDragging(true);
          }
        }}
        onDragLeave={(e) => {
          if (e.currentTarget === e.target) setDragging(false);
        }}
        onDrop={(e) => {
          e.preventDefault();
          setDragging(false);
          attachFile(e.dataTransfer.files?.[0], 'ask');
        }}
      >
        {/* Conversation */}
        <div className="flex-1 overflow-y-auto overscroll-contain space-y-5 py-5 px-1" aria-live="polite">
          {showSuggestions && (
            <div className="flex flex-col items-center text-center pt-6 sm:pt-10">
              <AiOrb size={52} />
              <h2 className="mt-4 text-[22px] font-semibold tracking-tight text-ink-950">How can I help?</h2>
              <p className="mt-1.5 text-[13.5px] text-ink-500 max-w-md">
                Ask about balances, spending, cash flow or unusual payments. You can also speak, or drop in a photo of a receipt.
              </p>
              <div className="mt-7 grid w-full gap-2.5 sm:grid-cols-2 text-left">
                {SUGGESTIONS.map(({ icon: Icon, text }) => (
                  <button
                    key={text}
                    type="button"
                    onClick={() => void send(text)}
                    className="press focus-ring flex items-center gap-3 text-left rounded-2xl border border-line bg-surface px-4 py-3 text-[13px] text-ink-700 hover:border-primary-300 hover:text-primary-700 transition-colors"
                  >
                    <span className="w-8 h-8 rounded-xl bg-primary-50 text-primary-600 flex items-center justify-center shrink-0">
                      <Icon className="w-4 h-4" />
                    </span>
                    {text}
                  </button>
                ))}
              </div>
            </div>
          )}

          {messages.filter((m, i) => !(i === 0 && m.role === 'assistant' && !m.route)).map((message) =>
            message.role === 'user' ? (
              <div key={message.id} className="flex gap-3 justify-end animate-fade-up">
                <div className="max-w-[min(560px,85%)] space-y-2 flex flex-col items-end">
                  {message.thumb && (
                    // eslint-disable-next-line @next/next/no-img-element -- in-memory preview
                    <img src={message.thumb} alt="Your photo" className="max-h-40 rounded-2xl border border-line shadow-[var(--shadow-card)]" />
                  )}
                  <div
                    className={cn(
                      'rounded-2xl rounded-tr-md bg-primary-600 text-on-primary px-4 py-3 shadow-[var(--shadow-primary)]',
                      message.partial && 'opacity-80',
                    )}
                  >
                    <p className="text-[13.5px] leading-relaxed">{message.content}</p>
                    {message.english && (
                      <p className="text-[11.5px] opacity-80 mt-1 border-t border-white/20 pt-1">English: {message.english}</p>
                    )}
                  </div>
                  {message.via && (
                    <span className="text-[10.5px] text-ink-400 inline-flex items-center gap-1">
                      {message.via === 'live' ? <Radio className="w-3 h-3" /> : <Mic className="w-3 h-3" />}
                      {message.via === 'live' ? 'Live voice' : 'Spoken'}
                    </span>
                  )}
                </div>
                <span className="w-8 h-8 rounded-full bg-surface-soft text-primary-600 flex items-center justify-center shrink-0 mt-0.5">
                  <User className="w-4 h-4" />
                </span>
              </div>
            ) : (
              <AssistantBubble
                key={message.id}
                message={message}
                onAction={(text) => handleAction(message.id, text)}
                onSpeak={() => toggleSpeak(message)}
                speaking={speakingId === message.id}
                charIndex={charIndex}
                canSpeak={canSpeak}
              />
            ),
          )}

          {isTyping && (
            <div className="flex gap-3 animate-fade-in">
              <AiOrb size={30} active className="mt-0.5" />
              <div className="rounded-2xl rounded-tl-md bg-surface border border-line px-4 py-3 flex items-center gap-3">
                <span className="flex items-center gap-1.5">
                  <span className="typing-dot w-1.5 h-1.5 rounded-full bg-primary-500" />
                  <span className="typing-dot w-1.5 h-1.5 rounded-full bg-primary-500" />
                  <span className="typing-dot w-1.5 h-1.5 rounded-full bg-primary-500" />
                </span>
                <span className="text-[12px] text-ink-500 tabular">
                  {busyLabel} · <Elapsed />
                </span>
              </div>
            </div>
          )}
          <div ref={endRef} />
        </div>

        {/* Composer */}
        <div className="pt-2">
          {error && (
            <p role="alert" className="text-[12.5px] text-negative-600 mb-2 flex items-start gap-1.5">
              <ShieldAlert className="w-3.5 h-3.5 mt-0.5 shrink-0" /> {error}
            </p>
          )}

          {voiceMode && (
            <VoicePanel
              mode={voiceMode}
              state={voiceState}
              levelRef={levelRef}
              caption={voiceCaption}
              seconds={voiceSeconds}
              maxSeconds={voiceMode === 'live' ? liveMax : voiceMode === 'dictate' ? 60 : undefined}
              note={voiceNote}
              onInterrupt={
                voiceMode === 'live'
                  ? () => liveRef.current?.interrupt()
                  : voiceMode === 'conversation'
                    ? () => {
                        stopSpeaking();
                        setSpeakingId(null);
                        listenTurn();
                      }
                    : undefined
              }
              onCancel={() => stopVoice(voiceMode === 'dictate' ? 'Dictation cancelled' : undefined)}
              onEnd={() => {
                if (voiceMode === 'dictate') {
                  (micRef.current as { finish?: () => void } | null)?.finish?.();
                } else {
                  stopVoice();
                }
              }}
            />
          )}

          {attachment && (
            <div className="flex flex-wrap items-center gap-2">
              <AttachmentChip
                src={attachment.src}
                name={attachment.name}
                progress={progress}
                onEdit={() => setEditorOpen(true)}
                onRemove={removeAttachment}
              />
              <div className="glass rounded-full p-1 mb-2 inline-flex text-[11.5px]" role="radiogroup" aria-label="What to do with the photo">
                {(['ask', 'search'] as const).map((m) => (
                  <button
                    key={m}
                    type="button"
                    role="radio"
                    aria-checked={attachment.mode === m}
                    onClick={() => setAttachment({ ...attachment, mode: m })}
                    className={cn(
                      'px-3 py-1 rounded-full press',
                      attachment.mode === m ? 'bg-primary-600 text-on-primary' : 'text-ink-600 hover:text-primary-600',
                    )}
                  >
                    {m === 'ask' ? 'Ask about it' : 'Find matching documents'}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Glass command dock */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              onSubmit();
            }}
            className="rounded-[22px] p-2 flex items-center gap-1.5 relative bg-surface border border-line shadow-[var(--shadow-card)]"
          >
            <input
              ref={fileRef}
              type="file"
              accept={ACCEPTED_IMAGE_TYPES.join(',')}
              className="hidden"
              onChange={(e) => {
                attachFile(e.target.files?.[0], pickModeRef.current);
                e.target.value = '';
              }}
            />
            <input
              ref={captureRef}
              type="file"
              accept="image/*"
              capture="environment"
              className="hidden"
              onChange={(e) => {
                attachFile(e.target.files?.[0], pickModeRef.current);
                e.target.value = '';
              }}
            />
            <span className="pl-1.5 text-ink-400" aria-label={privacy ? 'Private: no cloud' : 'Cloud AI allowed'} title={privacy ? 'Private: no cloud' : 'Cloud AI allowed'}>
              {privacy ? <Lock className="w-4 h-4 text-primary-600" /> : <Cloud className="w-4 h-4" />}
            </span>

            <div className="relative">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                aria-label="Attach a photo"
                aria-expanded={menuOpen}
                onClick={() => setMenuOpen((o) => !o)}
                disabled={isTyping}
                className="rounded-[14px]"
              >
                <Paperclip className="w-4 h-4" />
              </Button>
              {menuOpen && (
                <div
                  role="menu"
                  className="absolute bottom-12 left-0 z-20 w-64 glass glass-strong rounded-2xl p-1.5 shadow-[var(--shadow-pop)] animate-fade-up"
                >
                  {MENU.map((it) => (
                    <button
                      key={it.key}
                      type="button"
                      role="menuitem"
                      onClick={() => onMenu(it.key)}
                      className="w-full text-left flex items-start gap-2.5 px-3 py-2 rounded-xl hover:bg-surface-soft press"
                    >
                      <it.icon className="w-4 h-4 text-primary-600 mt-0.5" />
                      <span>
                        <span className="block text-[12.5px] font-medium text-ink-800">{it.label}</span>
                        <span className="block text-[11px] text-ink-500">{it.hint}</span>
                      </span>
                    </button>
                  ))}
                  {privacyBlocksImages && (
                    <p className="px-3 py-2 text-[11px] text-caution-600">Privacy mode: no local vision model is available, so photos can’t be read.</p>
                  )}
                </div>
              )}
            </div>

            <input
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onPaste={(e) => {
                const f = Array.from(e.clipboardData.files).find((x) => x.type.startsWith('image/'));
                if (f) {
                  e.preventDefault();
                  attachFile(f, 'ask');
                }
              }}
              aria-label="Message FinMind AI"
              placeholder={
                attachment
                  ? attachment.mode === 'search'
                    ? 'Press Send to find matching documents…'
                    : 'Ask about this photo (optional)…'
                  : privacy
                    ? 'Ask privately — no cloud provider is used…'
                    : 'Ask, speak, or drop a photo…'
              }
              className="flex-1 min-w-0 bg-transparent px-1.5 py-2 text-[14px] text-ink-950 placeholder:text-ink-400 outline-none"
              disabled={isTyping}
            />
            {dictated && input === dictated.text && dictated.language !== 'en' && (
              <Badge tone="primary" className="hidden md:inline-flex">తె · {dictated.english.slice(0, 28)}…</Badge>
            )}
            {privacy && (
              <Badge tone="primary" className="hidden sm:inline-flex">
                <ShieldCheck className="w-3 h-3" /> Private
              </Badge>
            )}

            <select
              aria-label="Voice language"
              value={lang}
              onChange={(e) => chooseLang(e.target.value as Lang)}
              className="hidden sm:block bg-transparent text-[12px] text-ink-600 rounded-lg px-1 py-1 outline-none focus-ring"
            >
              <option value="en">EN</option>
              <option value="te">తెలుగు</option>
              <option value="auto">Auto</option>
            </select>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              aria-label="Dictate a message"
              title={privacyBlocksVoice ? 'Needs a local speech model in privacy mode' : 'Dictate'}
              onClick={() => (voiceMode ? stopVoice() : void startDictation())}
              disabled={isTyping && !voiceMode}
              className={cn('rounded-[14px]', voiceMode === 'dictate' && 'text-primary-600')}
            >
              <Mic className="w-4 h-4" />
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              aria-label={liveAvailable ? 'Start live voice conversation' : 'Start voice conversation'}
              title={
                privacy
                  ? privacyBlocksVoice
                    ? 'Voice needs a local speech model in privacy mode'
                    : 'Voice conversation (local)'
                  : liveAvailable
                    ? 'Live voice (real-time, interruptible)'
                    : 'Voice conversation'
              }
              onClick={() => (voiceMode ? stopVoice() : liveAvailable ? void startLive() : void startConversation())}
              className={cn('rounded-[14px]', (voiceMode === 'live' || voiceMode === 'conversation') && 'text-primary-600')}
            >
              {liveAvailable ? <Radio className="w-4 h-4" /> : <AudioLines className="w-4 h-4" />}
            </Button>
            <Button
              type="submit"
              disabled={(!input.trim() && !attachment) || isTyping}
              aria-label="Send"
              className="rounded-[16px]"
            >
              <Send className="w-4 h-4" />
            </Button>
          </form>
          <p className="mt-2 text-center text-[11px] text-ink-400">
            {privacy ? 'Private: nothing is sent to a cloud provider.' : 'FinMind AI checks your records first; AI only explains what they show.'}
          </p>
        </div>
      </div>

      <Modal open={aboutOpen} onClose={() => setAboutOpen(false)} title="How FinMind AI works">
        <div className="space-y-6">
          <section>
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
          </section>

          <section>
            <div className="flex items-center gap-2">
              <AudioLines className="w-4 h-4 text-primary-600" />
              <h2 className="text-[14px] font-semibold text-ink-950">Voice & photos</h2>
            </div>
            <ul className="mt-2 space-y-1.5 text-[11.5px] text-ink-500">
              <li className="flex gap-1.5">
                <span className={cn('mt-1 w-1.5 h-1.5 rounded-full shrink-0', caps?.cloud.live_voice && !privacy ? 'bg-positive-500' : 'bg-ink-300')} />
                Live voice: {privacy ? 'off in privacy mode' : caps?.cloud.live_voice ? `on · ${Math.round((caps.cloud.live_remaining_today_seconds ?? 0) / 60)} min left today` : 'not enabled on this server'}
              </li>
              <li className="flex gap-1.5">
                <span className={cn('mt-1 w-1.5 h-1.5 rounded-full shrink-0', (privacy ? caps?.local.transcription : caps?.cloud.transcription) ? 'bg-positive-500' : 'bg-ink-300')} />
                Voice input: {privacy ? (caps?.local.transcription ? 'local model' : 'unavailable (no local model)') : caps?.cloud.transcription ? 'English & Telugu' : 'not configured'}
              </li>
              <li className="flex gap-1.5">
                <span className={cn('mt-1 w-1.5 h-1.5 rounded-full shrink-0', (privacy ? caps?.local.vision : caps?.cloud.vision) ? 'bg-positive-500' : 'bg-ink-300')} />
                Photo reading: {privacy ? (caps?.local.vision ? `local (${caps.local.vision_model})` : 'unavailable (no local vision model)') : caps?.cloud.vision ? 'on' : 'not configured'}
              </li>
              <li>• Mic and camera turn on only while you use them.</li>
              <li>• Photos and recordings are processed in memory and never stored.</li>
              <li>• Card blocks can’t be confirmed by voice.</li>
            </ul>
            <div className="flex flex-wrap gap-2 mt-3">
              <Button size="sm" variant="secondary" onClick={() => setSpeechOpen(true)} className="gap-1.5">
                <Settings2 className="w-3.5 h-3.5" /> Voice replies
              </Button>
              <Button size="sm" variant="secondary" onClick={() => void deleteMedia()} className="gap-1.5">
                <Trash2 className="w-3.5 h-3.5" /> Delete media
              </Button>
            </div>
          </section>
                </div>
      </Modal>

      <CameraModal
        open={cameraOpen}
        onClose={() => setCameraOpen(false)}
        onCapture={(url) =>
          setAttachment({ src: url, name: 'Camera photo', rotation: 0, crop: null, mode: pickModeRef.current })
        }
      />
      {attachment && editorOpen && (
        <ImageEditor
          open={editorOpen}
          src={attachment.src}
          rotation={attachment.rotation}
          crop={attachment.crop}
          onClose={() => setEditorOpen(false)}
          onApply={(rotation, crop) => setAttachment({ ...attachment, rotation, crop })}
        />
      )}
      <SpeechSettings open={speechOpen} onClose={() => setSpeechOpen(false)} prefs={prefs} onChange={updatePrefs} privacy={privacy} />
    </div>
  );
}

type HTMLFileInput = HTMLInputElement;
