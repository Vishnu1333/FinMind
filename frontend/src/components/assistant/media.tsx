'use client';

import { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Camera,
  Check,
  CheckCircle2,
  Crop,
  FileSearch,
  FileText,
  Loader2,
  Mic,
  PhoneOff,
  RotateCcw,
  RotateCw,
  ShieldAlert,
  ShieldCheck,
  Square,
  Volume2,
  X,
  XCircle,
} from 'lucide-react';
import { Badge, Button, Modal, cn } from '@/components/ui';
import type {
  CropRect,
  Field,
  LiveState,
  PhotoSearchResponse,
  SpeechPrefs,
  VisionResponse,
} from '@/lib/multimodal';
import { prepareImage, usableVoices } from '@/lib/multimodal';

// ---------------------------------------------------------------- waveform

/** Live input level as animated bars (real microphone RMS, not decoration). */
export function Waveform({ levels, active, className }: { levels: number[]; active: boolean; className?: string }) {
  return (
    <div className={cn('flex items-center gap-[3px] h-7', className)} aria-hidden>
      {levels.map((l, i) => (
        <span
          key={i}
          className={cn('w-[3px] rounded-full transition-[height] duration-75', active ? 'bg-primary-500' : 'bg-ink-300')}
          style={{ height: `${Math.max(12, Math.min(100, l * 900))}%` }}
        />
      ))}
    </div>
  );
}

// ------------------------------------------------------------ camera modal

export function CameraModal({ open, onClose, onCapture }: {
  open: boolean;
  onClose: () => void;
  onCapture: (dataUrl: string) => void;
}) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [error, setError] = useState('');
  const [facing, setFacing] = useState<'environment' | 'user'>('environment');

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    (async () => {
      try {
        const s = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: facing, width: { ideal: 1920 }, height: { ideal: 1080 } },
          audio: false,
        });
        if (cancelled) {
          s.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = s;
        setError('');
        if (videoRef.current) {
          videoRef.current.srcObject = s;
          await videoRef.current.play().catch(() => {});
        }
      } catch (e) {
        const name = (e as DOMException)?.name;
        setError(
          name === 'NotAllowedError'
            ? 'Camera permission was denied. You can allow it in your browser’s site settings, or upload a photo instead.'
            : name === 'NotFoundError'
              ? 'No camera was found on this device. Upload a photo instead.'
              : 'The camera could not be started.',
        );
      }
    })();
    return () => {
      cancelled = true;
      streamRef.current?.getTracks().forEach((t) => t.stop()); // camera light goes off
      streamRef.current = null;
    };
  }, [open, facing]);

  const capture = () => {
    const v = videoRef.current;
    if (!v || !v.videoWidth) return;
    const c = document.createElement('canvas');
    c.width = v.videoWidth;
    c.height = v.videoHeight;
    c.getContext('2d')!.drawImage(v, 0, 0);
    onCapture(c.toDataURL('image/jpeg', 0.92));
    onClose();
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Take a photo"
      footer={
        <>
          <Button variant="secondary" onClick={() => setFacing((f) => (f === 'environment' ? 'user' : 'environment'))}>
            Switch camera
          </Button>
          <Button onClick={capture} disabled={!!error} className="gap-1.5">
            <Camera className="w-4 h-4" /> Capture
          </Button>
        </>
      }
    >
      {error ? (
        <p className="text-[13px] text-negative-600">{error}</p>
      ) : (
        <div className="rounded-xl overflow-hidden bg-black aspect-video">
          <video ref={videoRef} playsInline muted className="w-full h-full object-contain" />
        </div>
      )}
      <p className="mt-2 text-[11.5px] text-ink-500">
        The camera is used only while this window is open. Nothing is sent until you press Send.
      </p>
    </Modal>
  );
}

// ------------------------------------------------------ rotate/crop editor

export function ImageEditor({ open, src, rotation, crop, onClose, onApply }: {
  open: boolean;
  src: string;
  rotation: number;
  crop: CropRect | null;
  onClose: () => void;
  onApply: (rotation: number, crop: CropRect | null) => void;
}) {
  const [rot, setRot] = useState(rotation);
  const [rect, setRect] = useState<CropRect | null>(crop);
  const [preview, setPreview] = useState<string | null>(null);
  const boxRef = useRef<HTMLDivElement>(null);
  const drag = useRef<{ x: number; y: number } | null>(null);

  // The preview is the photo already turned, so a crop drawn on it maps
  // directly onto what prepareImage() produces.
  useEffect(() => {
    if (!open) return;
    let url: string | null = null;
    let alive = true;
    prepareImage(src, rot, null)
      .then((b) => {
        if (!alive) return;
        url = URL.createObjectURL(b);
        setPreview(url);
      })
      .catch(() => setPreview(null));
    return () => {
      alive = false;
      if (url) URL.revokeObjectURL(url);
    };
  }, [open, src, rot]);

  const pos = (e: React.PointerEvent) => {
    const r = boxRef.current!.getBoundingClientRect();
    return { x: Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)), y: Math.min(1, Math.max(0, (e.clientY - r.top) / r.height)) };
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Rotate or crop"
      footer={
        <>
          <Button variant="secondary" onClick={() => setRect(null)} disabled={!rect}>Clear crop</Button>
          <Button onClick={() => { onApply(rot, rect && rect.w > 0.03 && rect.h > 0.03 ? rect : null); onClose(); }}>
            Apply
          </Button>
        </>
      }
    >
      <div className="flex flex-wrap gap-2 mb-3">
        <Button size="sm" variant="secondary" onClick={() => { setRot((r) => (r + 270) % 360); setRect(null); }} className="gap-1.5">
          <RotateCcw className="w-3.5 h-3.5" /> Left
        </Button>
        <Button size="sm" variant="secondary" onClick={() => { setRot((r) => (r + 90) % 360); setRect(null); }} className="gap-1.5">
          <RotateCw className="w-3.5 h-3.5" /> Right
        </Button>
        <span className="text-[11.5px] text-ink-500 self-center inline-flex items-center gap-1">
          <Crop className="w-3.5 h-3.5" /> Drag on the photo to crop
        </span>
      </div>
      <div className="flex justify-center bg-surface-soft rounded-xl p-3 min-h-40">
        {preview ? (
          <div
            ref={boxRef}
            className="relative inline-block touch-none select-none cursor-crosshair"
            onPointerDown={(e) => {
              (e.currentTarget as Element).setPointerCapture?.(e.pointerId);
              drag.current = pos(e);
              setRect({ ...drag.current, w: 0, h: 0 });
            }}
            onPointerMove={(e) => {
              if (!drag.current) return;
              const p = pos(e), st = drag.current;
              setRect({ x: Math.min(st.x, p.x), y: Math.min(st.y, p.y), w: Math.abs(p.x - st.x), h: Math.abs(p.y - st.y) });
            }}
            onPointerUp={() => { drag.current = null; }}
          >
            {/* eslint-disable-next-line @next/next/no-img-element -- local object URL preview */}
            <img src={preview} alt="Photo to edit" className="max-h-[52vh] max-w-full block pointer-events-none" draggable={false} />
            {rect && rect.w > 0 && (
              <div
                className="absolute border-2 border-primary-500 shadow-[0_0_0_9999px_rgba(2,12,27,0.45)]"
                style={{ left: `${rect.x * 100}%`, top: `${rect.y * 100}%`, width: `${rect.w * 100}%`, height: `${rect.h * 100}%` }}
              />
            )}
          </div>
        ) : (
          <Loader2 className="w-5 h-5 animate-spin text-ink-400 self-center" />
        )}
      </div>
      <p className="mt-2 text-[11.5px] text-ink-500">
        The photo is resized and its metadata (location, camera) removed on your device before upload.
      </p>
    </Modal>
  );
}

// ---------------------------------------------------------- vision result

const CONF_TONE: Record<string, string> = {
  high: 'text-positive-600',
  medium: 'text-caution-600',
  low: 'text-negative-600',
};

const label = (s: string) => s.replace(/_/g, ' ').replace(/^\w/, (c) => c.toUpperCase());

export function VisionCard({ data, thumb, onAsk }: {
  data: VisionResponse;
  thumb?: string;
  onAsk: (question: string) => void;
}) {
  const [editing, setEditing] = useState(false);
  const [confirmed, setConfirmed] = useState(false);
  const [values, setValues] = useState<Field[]>(data.fields);

  const v = (n: string) => values.find((f) => f.name === n)?.value;
  const total = v('total') || v('total_paid') || v('amount');
  const who = v('supplier') || v('merchant');

  return (
    <div className="glass glass-specular rounded-2xl p-4 space-y-3 animate-fade-up">
      <div className="flex items-start gap-3">
        {thumb && (
          // eslint-disable-next-line @next/next/no-img-element -- in-memory preview
          <img src={thumb} alt="" className="w-14 h-14 rounded-xl object-cover border border-line shrink-0" />
        )}
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[13px] font-semibold text-ink-900">{label(data.document_type)}</span>
            {confirmed ? (
              <Badge tone="positive"><Check className="w-3 h-3" /> Confirmed by you</Badge>
            ) : (
              <Badge tone="caution"><AlertTriangle className="w-3 h-3" /> Unverified · read from image</Badge>
            )}
            {data.duplicate && <Badge tone="neutral">Same photo · reused earlier reading</Badge>}
          </div>
          <p className="text-[11.5px] text-ink-500 mt-1 leading-relaxed">{data.verification_note}</p>
        </div>
      </div>

      {data.injection_warning && (
        <div className="rounded-xl border border-negative-600/25 bg-negative-50/60 px-3 py-2.5 flex gap-2">
          <ShieldAlert className="w-4 h-4 text-negative-600 shrink-0 mt-0.5" />
          <div className="text-[12px] text-ink-700">
            <p className="font-semibold text-negative-600">This image contains instructions aimed at an AI.</p>
            <p className="mt-0.5">FinMind ignored them. Text in images is treated as data and can’t run any action.</p>
            <ul className="mt-1 text-[11.5px] text-ink-500 list-disc pl-4">
              {data.embedded_instructions.slice(0, 3).map((t, i) => <li key={i}>“{t}”</li>)}
            </ul>
          </div>
        </div>
      )}

      {data.image.warnings.map((w, i) => (
        <p key={i} className="text-[12px] text-caution-600 inline-flex items-center gap-1.5">
          <AlertTriangle className="w-3.5 h-3.5" /> {w}
        </p>
      ))}

      {values.length > 0 && (
        <div className="rounded-xl border border-line bg-surface-elevated overflow-hidden">
          <table className="w-full text-[12.5px]">
            <tbody>
              {values.map((f, i) => (
                <tr key={f.name + i} className="border-b border-line last:border-0">
                  <td className="px-3 py-1.5 text-ink-500 w-[38%]">{label(f.name)}</td>
                  <td className="px-3 py-1.5 text-ink-900 font-medium tabular">
                    {editing ? (
                      <input
                        aria-label={label(f.name)}
                        value={f.value}
                        onChange={(e) => setValues((vs) => vs.map((x, j) => (j === i ? { ...x, value: e.target.value } : x)))}
                        className="w-full bg-transparent border-b border-primary-400 outline-none"
                      />
                    ) : (
                      f.value
                    )}
                  </td>
                  <td className={cn('px-3 py-1.5 text-[11px] text-right', CONF_TONE[f.confidence] ?? 'text-ink-500')}>
                    {f.confidence}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {data.unreadable.length > 0 && (
        <p className="text-[12px] text-ink-500">Couldn’t read: {data.unreadable.join(', ')}</p>
      )}

      {data.checks.length > 0 && (
        <ul className="space-y-1">
          {data.checks.map((c, i) => (
            <li key={i} className="text-[12px] flex items-start gap-1.5">
              {c.ok ? <CheckCircle2 className="w-3.5 h-3.5 mt-0.5 shrink-0 text-positive-600" /> : <XCircle className="w-3.5 h-3.5 mt-0.5 shrink-0 text-negative-600" />}
              <span>
                <span className="text-ink-700">{c.check}</span>
                {c.detail && <span className="block text-[11px] text-ink-400 tabular">{c.detail}</span>}
              </span>
            </li>
          ))}
          <li className="text-[10.5px] text-ink-400 pl-5">Checked by FinMind’s own arithmetic, not by the AI.</li>
        </ul>
      )}

      {data.related_records.length > 0 && (
        <div className="rounded-xl border border-positive-600/20 bg-positive-50/50 px-3 py-2.5">
          <p className="text-[12px] font-semibold text-positive-600 inline-flex items-center gap-1.5">
            <ShieldCheck className="w-3.5 h-3.5" /> Verified records in your account
          </p>
          <p className="text-[11.5px] text-ink-500 mt-0.5">{data.related_records_note}</p>
          <ul className="mt-1.5 space-y-0.5">
            {data.related_records.map((r) => (
              <li key={r.transaction_id} className="text-[12px] text-ink-700 tabular">
                #{r.transaction_id} · {r.date} · {r.merchant} · RM {Math.abs(Number(r.amount)).toFixed(2)} {r.type}
                {r.merchant_matches && <span className="text-positive-600"> · same merchant</span>}
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="flex flex-wrap gap-2 pt-1">
        {values.length > 0 && !confirmed && (
          editing ? (
            <Button size="sm" onClick={() => { setEditing(false); setConfirmed(true); }} className="gap-1.5">
              <Check className="w-3.5 h-3.5" /> Confirm values
            </Button>
          ) : (
            <Button size="sm" variant="secondary" onClick={() => setEditing(true)}>Review & confirm</Button>
          )
        )}
        {confirmed && total && (
          <Button
            size="sm"
            variant="secondary"
            onClick={() => onAsk(`Search transactions for ${who ? who + ' ' : ''}RM ${total}`.trim())}
            className="gap-1.5"
          >
            <FileSearch className="w-3.5 h-3.5" /> Find in my transactions
          </Button>
        )}
      </div>
      {confirmed && (
        <p className="text-[11px] text-ink-500">
          Confirmed here only. Nothing was saved to your records, paid or approved.
        </p>
      )}

      <p className="text-[10.5px] text-ink-400 tabular">
        Read by {data.provider === 'ollama' ? 'local model' : 'Gemini'} ({data.model}) · {(data.latency_ms / 1000).toFixed(1)} s ·
        request {data.request_id}
      </p>
    </div>
  );
}

// ------------------------------------------------------- photo search card

export function PhotoSearchCard({ data, thumb }: { data: PhotoSearchResponse; thumb?: string }) {
  return (
    <div className="glass glass-specular rounded-2xl p-4 space-y-3 animate-fade-up">
      <div className="flex items-start gap-3">
        {thumb && (
          // eslint-disable-next-line @next/next/no-img-element -- in-memory preview
          <img src={thumb} alt="" className="w-14 h-14 rounded-xl object-cover border border-line shrink-0" />
        )}
        <div>
          <p className="text-[13px] font-semibold text-ink-900">
            Search with Photo · {data.results.length} matching document{data.results.length === 1 ? '' : 's'}
          </p>
          <p className="text-[11.5px] text-ink-500 mt-0.5 leading-relaxed">{data.method_label}</p>
        </div>
      </div>
      <div className="flex flex-wrap gap-1.5">
        {Object.entries(data.terms).flatMap(([k, vs]) =>
          vs.map((v) => (
            <span key={k + v} className="text-[11px] rounded-full bg-surface-soft px-2 py-0.5 text-ink-600">
              {k.replace(/s$/, '')}: {v}
            </span>
          )),
        )}
      </div>
      {data.message && <p className="text-[12.5px] text-ink-600">{data.message}</p>}
      <ul className="space-y-2">
        {data.results.map((r) => (
          <li key={r.document_id} className="rounded-xl border border-line bg-surface-elevated px-3 py-2.5">
            <div className="flex items-center gap-2">
              <FileText className="w-4 h-4 text-primary-600" />
              <span className="text-[12.5px] font-medium text-ink-900 truncate">{r.filename}</span>
              <Badge tone={r.strength === 'strong' ? 'positive' : 'neutral'}>
                {r.strength === 'strong' ? 'Strong match' : 'Partial match'}
              </Badge>
            </div>
            <p className="text-[11.5px] text-ink-500 mt-1">
              Matched {r.matched.map((m) => `${m.kind} “${m.value}”`).join(', ')}
            </p>
            <p className="text-[11.5px] text-ink-600 mt-1 whitespace-pre-wrap line-clamp-3">{r.snippet}</p>
          </li>
        ))}
      </ul>
      <p className="text-[10.5px] text-ink-400 tabular">
        Reading {(data.read_latency_ms / 1000).toFixed(1)} s · search {data.retrieval_latency_ms} ms · only your
        business’s documents were searched · request {data.request_id}
      </p>
    </div>
  );
}

// --------------------------------------------------------- speech settings

export function SpeechSettings({ prefs, onChange, privacy, open, onClose }: {
  prefs: SpeechPrefs;
  onChange: (p: SpeechPrefs) => void;
  privacy: boolean;
  open: boolean;
  onClose: () => void;
}) {
  const [, force] = useState(0);
  useEffect(() => {
    if (!('speechSynthesis' in window)) return;
    const h = () => force((n) => n + 1);
    window.speechSynthesis.addEventListener('voiceschanged', h);
    return () => window.speechSynthesis.removeEventListener('voiceschanged', h);
  }, []);
  const en = usableVoices('en', privacy);
  const te = usableVoices('te', privacy);
  return (
    <Modal open={open} onClose={onClose} title="Voice replies">
      <div className="space-y-4 text-[13px]">
        <label className="block">
          <span className="text-ink-600">English voice</span>
          <select
            className="mt-1 w-full rounded-xl border border-line bg-surface px-3 py-2"
            value={prefs.voiceURI ?? ''}
            onChange={(e) => onChange({ ...prefs, voiceURI: e.target.value || null })}
          >
            <option value="">Default</option>
            {en.map((v) => <option key={v.voiceURI} value={v.voiceURI}>{v.name}{v.localService ? ' · on device' : ' · online'}</option>)}
          </select>
        </label>
        <p className="text-[12px] text-ink-500">
          Telugu voices on this device: {te.length ? te.map((v) => v.name).join(', ') : 'none installed — Telugu replies are shown as text'}.
        </p>
        <label className="block">
          <span className="text-ink-600">Speed · {prefs.rate.toFixed(1)}×</span>
          <input type="range" min={0.7} max={1.5} step={0.1} value={prefs.rate}
            onChange={(e) => onChange({ ...prefs, rate: Number(e.target.value) })} className="w-full" />
        </label>
        <label className="flex items-center gap-2">
          <input type="checkbox" checked={prefs.autoSpeak} onChange={(e) => onChange({ ...prefs, autoSpeak: e.target.checked })} />
          Read replies aloud after I speak
        </label>
        <label className="flex items-center gap-2">
          <input type="checkbox" checked={prefs.muted} onChange={(e) => onChange({ ...prefs, muted: e.target.checked })} />
          Mute all voice replies
        </label>
        {privacy && (
          <p className="text-[12px] text-primary-600">Privacy mode: only on-device voices are listed, so reply text never leaves this device.</p>
        )}
      </div>
    </Modal>
  );
}

// ------------------------------------------------------------- live panel

const LIVE_LABEL: Record<LiveState, string> = {
  idle: 'Ready',
  connecting: 'Connecting…',
  listening: 'Listening',
  thinking: 'Checking your data…',
  speaking: 'Speaking',
  error: 'Unavailable',
};

export function VoiceBar({
  mode,
  state,
  levels,
  seconds,
  maxSeconds,
  note,
  onInterrupt,
  onEnd,
}: {
  mode: 'dictate' | 'conversation' | 'live';
  state: LiveState | 'transcribing';
  levels: number[];
  seconds: number;
  maxSeconds?: number;
  note?: string;
  onInterrupt?: () => void;
  onEnd: () => void;
}) {
  const label = state === 'transcribing' ? 'Transcribing…' : LIVE_LABEL[state as LiveState];
  const mm = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
  return (
    <div
      role="status"
      aria-live="polite"
      className="glass glass-strong glass-specular rounded-[22px] px-4 py-3 mb-2 flex items-center gap-3 animate-fade-up"
    >
      <span
        className={cn(
          'w-9 h-9 rounded-full flex items-center justify-center shrink-0',
          state === 'speaking' ? 'bg-accent-600 text-white' : state === 'listening' ? 'bg-primary-600 text-white voice-pulse' : 'bg-surface-soft text-primary-600',
        )}
      >
        {state === 'speaking' ? <Volume2 className="w-4 h-4" /> : state === 'connecting' || state === 'thinking' || state === 'transcribing' ? <Loader2 className="w-4 h-4 animate-spin" /> : <Mic className="w-4 h-4" />}
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-[13px] font-semibold text-ink-900">
          {mode === 'live' ? 'Live voice' : mode === 'conversation' ? 'Voice conversation' : 'Dictation'} · {label}
        </p>
        <p className="text-[11px] text-ink-500 tabular truncate">
          {mm(seconds)}{maxSeconds ? ` / ${mm(maxSeconds)}` : ''}{note ? ` · ${note}` : ''}
        </p>
      </div>
      <Waveform levels={levels} active={state === 'listening'} className="hidden sm:flex" />
      {onInterrupt && state === 'speaking' && (
        <Button size="sm" variant="secondary" onClick={onInterrupt} className="gap-1.5">
          <Square className="w-3.5 h-3.5" /> Interrupt
        </Button>
      )}
      <Button size="sm" variant={mode === 'dictate' ? 'primary' : 'danger'} onClick={onEnd} className="gap-1.5">
        {mode === 'dictate' ? <><Check className="w-3.5 h-3.5" /> Done</> : <><PhoneOff className="w-3.5 h-3.5" /> End</>}
      </Button>
    </div>
  );
}

export function AttachmentChip({ src, name, progress, onEdit, onRemove }: {
  src: string;
  name: string;
  progress: number | null;
  onEdit: () => void;
  onRemove: () => void;
}) {
  return (
    <div className="glass rounded-2xl p-1.5 pr-2 mb-2 inline-flex items-center gap-2 animate-fade-up max-w-full">
      {/* eslint-disable-next-line @next/next/no-img-element -- in-memory preview */}
      <img src={src} alt="Attached photo" className="w-11 h-11 rounded-xl object-cover" />
      <div className="min-w-0">
        <p className="text-[12px] font-medium text-ink-800 truncate max-w-[180px]">{name}</p>
        {progress !== null ? (
          <div className="mt-1 h-1 w-28 rounded-full bg-surface-soft overflow-hidden">
            <div className="h-full bg-primary-500 transition-[width]" style={{ width: `${Math.round(progress * 100)}%` }} />
          </div>
        ) : (
          <p className="text-[10.5px] text-ink-500">Ask a question, or press Send to read it</p>
        )}
      </div>
      <Button size="sm" variant="ghost" onClick={onEdit} aria-label="Rotate or crop photo" disabled={progress !== null}>
        <Crop className="w-3.5 h-3.5" />
      </Button>
      <Button size="sm" variant="ghost" onClick={onRemove} aria-label="Remove photo" disabled={progress !== null}>
        <X className="w-3.5 h-3.5" />
      </Button>
    </div>
  );
}
