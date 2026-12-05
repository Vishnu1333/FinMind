/**
 * Browser side of the multimodal assistant: media capture, client-side image
 * preparation, WAV encoding, speech output and the Live voice client.
 *
 * Nothing here holds a permanent API key. The Live client connects with a
 * short-lived, single-use token issued by the FinMind backend, whose model,
 * system prompt and tools are locked server-side.
 */
import { api, ApiError, uploadWithProgress } from './api';

// ------------------------------------------------------------------ types

export interface Capabilities {
  cloud: {
    configured: boolean;
    transcription: boolean;
    vision: boolean;
    live_voice: boolean;
    live_max_seconds: number;
    live_remaining_today_seconds: number;
  };
  local: { transcription: boolean; vision: boolean; vision_model: string | null; vision_model_reachable: boolean };
  image_search: { method: string; label: string };
  limits: { image_max_bytes: number; audio_max_bytes: number; requests_per_minute: number };
  languages: { code: string; name: string }[];
}

export interface Field {
  name: string;
  value: string;
  confidence: 'high' | 'medium' | 'low' | string;
  note?: string;
}

export interface VisionRead {
  document_type: string;
  answer: string;
  fields: Field[];
  line_items: { description?: string; amount?: string; quantity?: string }[];
  transactions: Record<string, string>[];
  observations: string[];
  unreadable: string[];
  provider: string;
  model: string;
}

export interface RelatedRecord {
  transaction_id: number;
  date: string | null;
  merchant: string;
  amount: string;
  type: string;
  merchant_matches: boolean;
}

export interface VisionResponse extends VisionRead {
  verification: 'unverified';
  verification_note: string;
  checks: { check: string; ok: boolean; detail?: string }[];
  embedded_instructions: string[];
  injection_warning: boolean;
  related_records: RelatedRecord[];
  related_records_note: string | null;
  image: { width: number; height: number; format: string; bytes: number; warnings: string[] };
  duplicate: boolean;
  latency_ms: number;
  provider_latency_ms: number;
  request_id: string;
  privacy: boolean;
}

export interface PhotoSearchResult {
  document_id: number;
  filename: string;
  document_type: string;
  uploaded_at: string | null;
  score: number;
  matched: { kind: string; value: string }[];
  snippet: string;
  strength: 'strong' | 'partial';
}

export interface PhotoSearchResponse {
  terms: Record<string, string[]>;
  results: PhotoSearchResult[];
  method: string;
  method_label: string;
  message: string | null;
  read: VisionRead;
  image: { warnings: string[] };
  duplicate: boolean;
  latency_ms: number;
  read_latency_ms: number;
  retrieval_latency_ms: number;
  request_id: string;
}

export interface TranscriptResponse {
  text: string;
  english: string;
  language: string;
  provider: string;
  model: string;
  audio_seconds: number;
  latency_ms: number;
  request_id: string;
}

export interface LiveSession {
  token: string;
  ws_url: string;
  model: string;
  setup: Record<string, unknown>;
  max_seconds: number;
  expires_at: string;
  input_sample_rate: number;
  output_sample_rate: number;
  token_ms: number;
  remaining_today_seconds: number;
}

export type Lang = 'en' | 'te' | 'auto';

// -------------------------------------------------------------- API calls

export const mm = {
  capabilities: () => api.get<Capabilities>('/assistant/capabilities'),

  transcribe: (wav: Blob, language: Lang, privacy: boolean) => {
    const f = new FormData();
    f.append('audio', wav, 'speech.wav');
    f.append('language', language);
    f.append('privacy_sensitive', String(privacy));
    return uploadWithProgress<TranscriptResponse>('/assistant/transcribe', f, () => {});
  },

  vision: (image: Blob, question: string, privacy: boolean, onProgress: (f: number) => void) => {
    const f = new FormData();
    f.append('image', image, 'photo.jpg');
    f.append('question', question);
    f.append('privacy_sensitive', String(privacy));
    return uploadWithProgress<VisionResponse>('/assistant/vision', f, onProgress);
  },

  photoSearch: (image: Blob, privacy: boolean, onProgress: (f: number) => void) => {
    const f = new FormData();
    f.append('image', image, 'photo.jpg');
    f.append('privacy_sensitive', String(privacy));
    return uploadWithProgress<PhotoSearchResponse>('/assistant/image-search', f, onProgress);
  },

  liveSession: () => api.post<LiveSession>('/assistant/live/session', { privacy_sensitive: false }),

  liveTool: (name: string, args: Record<string, unknown>) =>
    api.post<Record<string, unknown>>('/assistant/live/tool', { name, args }),

  clearMediaCache: () => api.delete<{ removed: number; stored_media: number }>('/assistant/media-cache'),
};

// ------------------------------------------------------- image preparation

export const ACCEPTED_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const MAX_SIDE = 2048;

export interface CropRect {
  x: number; // fractions of the (rotated) image, 0..1
  y: number;
  w: number;
  h: number;
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('This file could not be read as an image.'));
    img.src = src;
  });
}

/**
 * Rotate, crop and downscale on the device, then re-encode as JPEG. Re-encoding
 * also drops EXIF metadata (location, camera serial) before anything is sent.
 */
export async function prepareImage(src: string, rotation = 0, crop?: CropRect | null): Promise<Blob> {
  const img = await loadImage(src);
  const turn = ((rotation % 360) + 360) % 360;
  const rw = turn % 180 === 0 ? img.naturalWidth : img.naturalHeight;
  const rh = turn % 180 === 0 ? img.naturalHeight : img.naturalWidth;

  // 1. rotate onto a full-size canvas
  const rot = document.createElement('canvas');
  rot.width = rw;
  rot.height = rh;
  const rc = rot.getContext('2d')!;
  rc.translate(rw / 2, rh / 2);
  rc.rotate((turn * Math.PI) / 180);
  rc.drawImage(img, -img.naturalWidth / 2, -img.naturalHeight / 2);

  // 2. crop + scale
  const c = crop ?? { x: 0, y: 0, w: 1, h: 1 };
  const sx = Math.round(c.x * rw), sy = Math.round(c.y * rh);
  const sw = Math.max(1, Math.round(c.w * rw)), sh = Math.max(1, Math.round(c.h * rh));
  const scale = Math.min(1, MAX_SIDE / Math.max(sw, sh));
  const out = document.createElement('canvas');
  out.width = Math.round(sw * scale);
  out.height = Math.round(sh * scale);
  const oc = out.getContext('2d')!;
  oc.imageSmoothingQuality = 'high';
  oc.drawImage(rot, sx, sy, sw, sh, 0, 0, out.width, out.height);
  return new Promise((resolve, reject) =>
    out.toBlob((b) => (b ? resolve(b) : reject(new Error('Could not prepare the image.'))), 'image/jpeg', 0.9),
  );
}

// ---------------------------------------------------------- audio capture

const WORKLET = `
class PcmTap extends AudioWorkletProcessor {
  process(inputs) {
    const ch = inputs[0] && inputs[0][0];
    if (ch) this.port.postMessage(ch.slice(0));
    return true;
  }
}
registerProcessor('pcm-tap', PcmTap);
`;

let workletUrl: string | null = null;

/** Resample Float32 PCM from `from` Hz to `to` Hz (linear; fine for speech). */
function resample(data: Float32Array, from: number, to: number): Float32Array {
  if (from === to) return data;
  const ratio = from / to;
  const out = new Float32Array(Math.floor(data.length / ratio));
  for (let i = 0; i < out.length; i++) {
    const p = i * ratio;
    const i0 = Math.floor(p);
    const i1 = Math.min(i0 + 1, data.length - 1);
    out[i] = data[i0] + (data[i1] - data[i0]) * (p - i0);
  }
  return out;
}

export function floatToPcm16(data: Float32Array): Int16Array {
  const out = new Int16Array(data.length);
  for (let i = 0; i < data.length; i++) {
    const s = Math.max(-1, Math.min(1, data[i]));
    out[i] = s < 0 ? s * 0x8000 : s * 0x7fff;
  }
  return out;
}

export function encodeWav(chunks: Int16Array[], rate: number): Blob {
  const samples = chunks.reduce((n, c) => n + c.length, 0);
  const buf = new ArrayBuffer(44 + samples * 2);
  const v = new DataView(buf);
  const w = (o: number, s: string) => [...s].forEach((ch, i) => v.setUint8(o + i, ch.charCodeAt(0)));
  w(0, 'RIFF');
  v.setUint32(4, 36 + samples * 2, true);
  w(8, 'WAVE');
  w(12, 'fmt ');
  v.setUint32(16, 16, true);
  v.setUint16(20, 1, true);
  v.setUint16(22, 1, true);
  v.setUint32(24, rate, true);
  v.setUint32(28, rate * 2, true);
  v.setUint16(32, 2, true);
  v.setUint16(34, 16, true);
  w(36, 'data');
  v.setUint32(40, samples * 2, true);
  let o = 44;
  for (const c of chunks) for (let i = 0; i < c.length; i++, o += 2) v.setInt16(o, c[i], true);
  return new Blob([buf], { type: 'audio/wav' });
}

export function bytesToBase64(bytes: Uint8Array): string {
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
}

export interface MicFrame {
  pcm: Int16Array; // 16 kHz mono
  level: number; // RMS 0..1
}

/**
 * Opens the microphone (only when called) and streams 16 kHz PCM16 frames.
 * `stop()` ends every track so the browser's recording indicator turns off.
 */
export async function openMic(onFrame: (f: MicFrame) => void): Promise<{ stop: () => void; rate: number }> {
  if (!navigator.mediaDevices?.getUserMedia) throw new Error('This browser cannot record audio.');
  const stream = await navigator.mediaDevices.getUserMedia({
    audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true },
  });
  let ctx: AudioContext;
  try {
    ctx = new AudioContext({ sampleRate: 16000 });
  } catch {
    ctx = new AudioContext();
  }
  try {
    if (!workletUrl) workletUrl = URL.createObjectURL(new Blob([WORKLET], { type: 'application/javascript' }));
    await ctx.audioWorklet.addModule(workletUrl);
  } catch (e) {
    stream.getTracks().forEach((t) => t.stop());
    void ctx.close();
    throw e;
  }
  const src = ctx.createMediaStreamSource(stream);
  const node = new AudioWorkletNode(ctx, 'pcm-tap');
  const mute = ctx.createGain();
  mute.gain.value = 0;
  src.connect(node);
  node.connect(mute).connect(ctx.destination);
  const rate = ctx.sampleRate;
  let pending: Float32Array[] = [];
  let pendingLen = 0;
  const frameLen = Math.round(rate * 0.05); // 50 ms frames
  node.port.onmessage = (e: MessageEvent<Float32Array>) => {
    pending.push(e.data);
    pendingLen += e.data.length;
    if (pendingLen < frameLen) return;
    const joined = new Float32Array(pendingLen);
    let o = 0;
    for (const p of pending) {
      joined.set(p, o);
      o += p.length;
    }
    pending = [];
    pendingLen = 0;
    let sum = 0;
    for (let i = 0; i < joined.length; i++) sum += joined[i] * joined[i];
    onFrame({ pcm: floatToPcm16(resample(joined, rate, 16000)), level: Math.sqrt(sum / joined.length) });
  };
  if (ctx.state === 'suspended') await ctx.resume();
  return {
    rate,
    stop: () => {
      node.port.onmessage = null;
      try {
        src.disconnect();
        node.disconnect();
      } catch {
        /* already disconnected */
      }
      stream.getTracks().forEach((t) => t.stop());
      void ctx.close();
    },
  };
}

/**
 * Energy-based end-of-turn detector with an adaptive noise floor.
 * Speech starts after ~150 ms above threshold; the turn ends after
 * `silenceMs` below it.
 */
export class TurnDetector {
  private floor = 0.008;
  private speechMs = 0;
  private quietMs = 0;
  speaking = false;
  constructor(private silenceMs = 900, private frameMs = 50) {}
  threshold() {
    return Math.max(0.02, this.floor * 3);
  }
  /** returns 'start' | 'end' | null */
  push(level: number): 'start' | 'end' | null {
    if (!this.speaking) this.floor = this.floor * 0.95 + Math.min(level, 0.05) * 0.05;
    const loud = level > this.threshold();
    if (loud) {
      this.speechMs += this.frameMs;
      this.quietMs = 0;
      if (!this.speaking && this.speechMs >= 150) {
        this.speaking = true;
        return 'start';
      }
    } else {
      this.quietMs += this.frameMs;
      if (!this.speaking) this.speechMs = 0;
      if (this.speaking && this.quietMs >= this.silenceMs) {
        this.speaking = false;
        this.speechMs = 0;
        return 'end';
      }
    }
    return null;
  }
}

// -------------------------------------------------------------- speech out

export interface SpeechPrefs {
  voiceURI: string | null;
  rate: number;
  muted: boolean;
  autoSpeak: boolean;
}

const PREFS_KEY = 'finmind_speech_prefs';

export function loadSpeechPrefs(): SpeechPrefs {
  const d: SpeechPrefs = { voiceURI: null, rate: 1, muted: false, autoSpeak: false };
  try {
    return { ...d, ...JSON.parse(localStorage.getItem(PREFS_KEY) || '{}') };
  } catch {
    return d;
  }
}

export function saveSpeechPrefs(p: SpeechPrefs) {
  try {
    localStorage.setItem(PREFS_KEY, JSON.stringify(p));
  } catch {
    /* storage unavailable */
  }
}

export function speechSupported() {
  return typeof window !== 'undefined' && 'speechSynthesis' in window;
}

/** Voices usable for a language. In privacy mode only on-device voices
 * (`localService`) are allowed, so the text never leaves the device. */
export function usableVoices(lang: string, privacy: boolean): SpeechSynthesisVoice[] {
  if (!speechSupported()) return [];
  const all = window.speechSynthesis.getVoices();
  const want = lang === 'te' ? 'te' : 'en';
  return all.filter((v) => v.lang.toLowerCase().startsWith(want) && (!privacy || v.localService));
}

/** Script-aware: text containing Telugu letters is spoken with a Telugu voice. */
export function textLang(text: string): 'te' | 'en' {
  return /[ఀ-౿]/.test(text) ? 'te' : 'en';
}

export function speak(
  text: string,
  prefs: SpeechPrefs,
  privacy: boolean,
  handlers: { onWord?: (charIndex: number) => void; onEnd?: () => void; onError?: (msg: string) => void } = {},
): SpeechSynthesisUtterance | null {
  if (!speechSupported() || prefs.muted) return null;
  const lang = textLang(text);
  const voices = usableVoices(lang, privacy);
  const voice = voices.find((v) => v.voiceURI === prefs.voiceURI) ?? voices[0];
  if (!voice && (privacy || lang === 'te')) {
    handlers.onError?.(
      lang === 'te'
        ? 'No Telugu voice is installed on this device, so this reply can’t be read aloud.'
        : 'No on-device voice is available, so privacy mode can’t read this aloud.',
    );
    return null;
  }
  window.speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text.replace(/[•*_#`]/g, ' '));
  if (voice) u.voice = voice;
  u.lang = voice?.lang ?? (lang === 'te' ? 'te-IN' : 'en-US');
  u.rate = prefs.rate;
  u.onboundary = (e) => {
    if (e.name === 'word') handlers.onWord?.(e.charIndex);
  };
  u.onend = () => handlers.onEnd?.();
  u.onerror = (e) => {
    if (e.error !== 'interrupted' && e.error !== 'canceled') handlers.onError?.('Speech playback failed.');
    handlers.onEnd?.();
  };
  window.speechSynthesis.speak(u);
  return u;
}

export function stopSpeaking() {
  if (speechSupported()) window.speechSynthesis.cancel();
}

// ------------------------------------------------------------- live voice

export type LiveState = 'idle' | 'connecting' | 'listening' | 'thinking' | 'speaking' | 'error';

export interface LiveEvents {
  onState: (s: LiveState) => void;
  onUserText: (text: string, final: boolean) => void;
  onModelText: (text: string, final: boolean) => void;
  onTool: (name: string, ok: boolean, ms: number) => void;
  onLevel: (level: number) => void;
  onError: (msg: string) => void;
  onEnd: (reason: string) => void;
  onMetric: (name: string, ms: number) => void;
}

/**
 * Two-way voice with Gemini Live. Audio streams browser → Google directly
 * with an ephemeral token; tool calls are executed by the FinMind backend
 * (read-only allowlist, business from the login token).
 */
export class LiveVoiceClient {
  private ws: WebSocket | null = null;
  private mic: { stop: () => void } | null = null;
  private out: AudioContext | null = null;
  private playHead = 0;
  private sources = new Set<AudioBufferSourceNode>();
  private timer: number | null = null;
  private ended = false;
  private userBuf = '';
  private modelBuf = '';
  private lastUserAudioAt = 0;
  private firstAudioPending = false;
  state: LiveState = 'idle';
  session: LiveSession | null = null;
  startedAt = 0;

  constructor(private ev: LiveEvents) {}

  private set(s: LiveState) {
    if (this.state !== s) {
      this.state = s;
      this.ev.onState(s);
    }
  }

  async start() {
    this.set('connecting');
    const t0 = performance.now();
    try {
      this.session = await mm.liveSession();
    } catch (e) {
      this.set('error');
      throw e;
    }
    this.ev.onMetric('token', performance.now() - t0);
    this.out = new AudioContext({ sampleRate: this.session.output_sample_rate });
    await this.out.resume();
    const ws = new WebSocket(`${this.session.ws_url}?access_token=${encodeURIComponent(this.session.token)}`);
    this.ws = ws;
    const t1 = performance.now();
    await new Promise<void>((resolve, reject) => {
      const to = window.setTimeout(() => reject(new Error('Live voice took too long to connect.')), 15000);
      ws.onopen = () => ws.send(JSON.stringify({ setup: this.session!.setup }));
      ws.onerror = () => {
        window.clearTimeout(to);
        reject(new Error('Could not connect to live voice.'));
      };
      ws.onclose = (e) => {
        window.clearTimeout(to);
        reject(new Error(e.reason || 'Live voice connection closed.'));
      };
      ws.onmessage = async (m) => {
        const msg = JSON.parse(typeof m.data === 'string' ? m.data : await (m.data as Blob).text());
        if (msg.setupComplete) {
          window.clearTimeout(to);
          resolve();
        }
      };
    });
    this.ev.onMetric('connect', performance.now() - t1);
    ws.onmessage = (m) => void this.onMessage(m);
    ws.onclose = (e) => this.finish(e.reason ? `Connection closed: ${e.reason}` : 'Connection closed');
    ws.onerror = () => this.ev.onError('Live voice connection error.');

    this.mic = await openMic(({ pcm, level }) => {
      this.ev.onLevel(level);
      if (level > 0.03) this.lastUserAudioAt = performance.now();
      if (ws.readyState === WebSocket.OPEN) {
        ws.send(JSON.stringify({
          realtimeInput: {
            audio: { data: bytesToBase64(new Uint8Array(pcm.buffer)), mimeType: 'audio/pcm;rate=16000' },
          },
        }));
      }
    });
    this.startedAt = Date.now();
    this.timer = window.setTimeout(() => this.stop('Session time limit reached'), this.session.max_seconds * 1000);
    this.set('listening');
  }

  private flushUser(final: boolean) {
    if (this.userBuf.trim()) this.ev.onUserText(this.userBuf.trim(), final);
    if (final) this.userBuf = '';
  }

  private async onMessage(m: MessageEvent) {
    const msg = JSON.parse(typeof m.data === 'string' ? m.data : await (m.data as Blob).text());
    if (msg.toolCall) {
      this.set('thinking');
      this.flushUser(true);
      const responses = [];
      for (const fc of msg.toolCall.functionCalls ?? []) {
        const t = performance.now();
        let response: Record<string, unknown>;
        try {
          response = await mm.liveTool(fc.name, fc.args ?? {});
        } catch (e) {
          response = { success: false, error: e instanceof ApiError ? e.message : 'Tool failed' };
        }
        this.ev.onTool(fc.name, Boolean(response.success), performance.now() - t);
        responses.push({ id: fc.id, name: fc.name, response });
      }
      this.ws?.send(JSON.stringify({ toolResponse: { functionResponses: responses } }));
      return;
    }
    if (msg.goAway) {
      this.stop('The live session is ending (server time limit).');
      return;
    }
    const sc = msg.serverContent;
    if (!sc) return;
    if (sc.inputTranscription?.text) {
      this.userBuf += sc.inputTranscription.text;
      this.flushUser(false);
      this.firstAudioPending = true;
    }
    if (sc.interrupted) {
      // Barge-in: the user spoke over the answer. Drop queued audio now.
      this.stopPlayback();
      if (this.modelBuf.trim()) this.ev.onModelText(this.modelBuf.trim() + ' …', true);
      this.modelBuf = '';
      this.set('listening');
    }
    if (sc.outputTranscription?.text) {
      this.modelBuf += sc.outputTranscription.text;
      this.ev.onModelText(this.modelBuf.trim(), false);
    }
    for (const p of sc.modelTurn?.parts ?? []) {
      if (p.inlineData?.data) {
        this.flushUser(true);
        if (this.firstAudioPending && this.lastUserAudioAt) {
          this.ev.onMetric('first_audio', performance.now() - this.lastUserAudioAt);
          this.firstAudioPending = false;
        }
        this.play(p.inlineData.data);
      }
    }
    if (sc.turnComplete && this.modelBuf.trim()) {
      this.ev.onModelText(this.modelBuf.trim(), true);
      this.modelBuf = '';
    }
  }

  private play(b64: string) {
    if (!this.out) return;
    const bin = atob(b64);
    const pcm = new Int16Array(bin.length / 2);
    for (let i = 0; i < pcm.length; i++) {
      const lo = bin.charCodeAt(i * 2), hi = bin.charCodeAt(i * 2 + 1);
      const v = (hi << 8) | lo;
      pcm[i] = v >= 0x8000 ? v - 0x10000 : v;
    }
    const buf = this.out.createBuffer(1, pcm.length, this.session!.output_sample_rate);
    const ch = buf.getChannelData(0);
    for (let i = 0; i < pcm.length; i++) ch[i] = pcm[i] / 0x8000;
    const src = this.out.createBufferSource();
    src.buffer = buf;
    src.connect(this.out.destination);
    const now = this.out.currentTime;
    this.playHead = Math.max(this.playHead, now + 0.03);
    src.start(this.playHead);
    this.playHead += buf.duration;
    this.sources.add(src);
    this.set('speaking');
    src.onended = () => {
      this.sources.delete(src);
      if (this.sources.size === 0 && this.state === 'speaking') this.set('listening');
    };
  }

  private stopPlayback() {
    for (const s of this.sources) {
      try {
        s.stop();
      } catch {
        /* already stopped */
      }
    }
    this.sources.clear();
    this.playHead = 0;
  }

  /** User pressed "interrupt": stop audio locally right away. */
  interrupt() {
    this.stopPlayback();
    this.set('listening');
  }

  private finish(reason: string) {
    if (this.ended) return;
    this.ended = true;
    if (this.timer) window.clearTimeout(this.timer);
    this.mic?.stop();
    this.mic = null;
    this.stopPlayback();
    void this.out?.close();
    this.out = null;
    this.set('idle');
    this.ev.onEnd(reason);
  }

  stop(reason = 'Ended') {
    try {
      this.ws?.close();
    } catch {
      /* already closed */
    }
    this.finish(reason);
  }
}
