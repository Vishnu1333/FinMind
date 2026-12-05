# FinMind multimodal assistant: voice, photos and Live voice

Branch `feature/multimodal-assistant`, stacked on `feature/ocean-glass-redesign`.
All measurements below were taken on 5–6 December 2026 against the local backend
(FastAPI on Python 3.9, PostgreSQL) and the Gemini API free tier, on one Mac.

## What was added

| Capability | How it works | Status |
|---|---|---|
| Voice input (dictation) | AudioWorklet captures 16 kHz PCM → WAV → `POST /assistant/transcribe` → editable text in the message box | Verified (English, Telugu) |
| Telugu + code-switching | Plain-text transcription prompt (JSON output was found to romanize Telugu), then a text-only translation to English for the orchestrator. Both the Telugu text and the English line are shown | Verified |
| Voice conversation | Listen → end-of-turn detection → transcribe → answer → speak → listen. Speaking over the reply stops it (barge-in) | Verified, speech playback stubbed (see gaps) |
| Live voice | Gemini Live over WebSocket with a single-use token from `POST /assistant/live/session`; model, system prompt and tools are locked into the token by the server. Tool calls are executed by `POST /assistant/live/tool` (read-only allowlist, business from the login token). Listening / Thinking / Speaking / Connecting states, session timer, Interrupt and End | Verified |
| Voice replies | Browser `speechSynthesis`: Listen/Stop on every answer, word highlighting, voice/speed/auto-read/mute settings remembered on the device. Privacy mode lists on-device voices only | Built; audible playback not verified |
| Photos | Upload, drag-and-drop, paste, camera (getUserMedia window on desktop, `capture` input on phones); rotate and crop; resized and re-encoded on the device, which strips EXIF | Verified |
| Reading documents | Invoices, receipts, bank statements, charts → fields with confidence, all marked **Unverified · read from image** until the user reviews and confirms. Confirmation is local only: nothing is written to records | Verified |
| Backend checks | Subtotal + tax = total, line items = subtotal, opening + credits − debits = closing are computed by FinMind code, not the model. Account/card numbers are masked | Verified |
| Matching records | Transactions of the same business with the same amount (last 180 days), shown separately as verified database records | Verified |
| Search with Photo | Photo → fields → matched against the text of the business's own uploaded documents. **Text-based**: no image-embedding model is configured, and the UI says so | Verified |
| Prompt-injection defence | Text in images is data; the vision path has no tool access. Instructions aimed at an AI are detected and shown as a warning | Verified |
| Privacy mode | No media goes to the cloud. Local Whisper / Ollama vision are used only if installed and, for Ollama, only if the model reports the `vision` capability. Otherwise the feature says it is unavailable; there is no silent cloud fallback | Verified (unavailable path; no local models installed) |
| Voice safety | A spoken "confirm" cannot block a card (`input_mode: "voice"` is refused for CONFIRM); Live voice has no write tools | Verified (tests) |
| Deletion | "Delete media" removes photos from the conversation and deletes this business's cached readings on the server (`DELETE /assistant/media-cache`). Raw photos and recordings are never stored | Verified |

Email-and-password sign-in is unchanged. OTP and Gmail SMTP were not reintroduced. The Gemini
API key stays on the server. The browser only ever receives a short-lived, single-use Live token.

## Architecture

```
mic ──(live)──▶ Live token (backend, locked setup) ──▶ Gemini Live ──tool call──▶ /live/tool ──▶ verified data
mic ──(record)─▶ privacy gate ─▶ validation ─▶ transcription ─▶ orchestrator ─▶ verified data
photo/camera ──▶ privacy gate ─▶ validation ─▶ vision reader ─▶ backend checks ─▶ Search with Photo ─▶ own documents
```

The same diagram appears in the app under **Intelligence Lab → Architecture → Voice and photo assistant**.

Provider abstraction (`backend/app/multimodal/providers.py`):

| Interface | Cloud | Local (privacy mode) |
|---|---|---|
| TranscriptionProvider | `GeminiTranscription` (gemini-3.5-transcribe for English; flash-lite chain for Telugu/auto) | `LocalWhisperTranscription` (faster-whisper, if `LOCAL_STT_MODEL` is set) |
| VisionProvider | `GeminiVision` (structured output) | `OllamaVision` (only if the model reports `vision`) |
| VoiceProvider | `GeminiLiveVoice` (ephemeral tokens) | none: Live is off in privacy mode |
| SpeechOutputProvider | Live session audio | browser `speechSynthesis` (on-device voices only in privacy mode) |
| ImageSearchProvider | `image_search.search_documents` (OCR text + metadata, business-scoped) | same, with local vision |

### Media validation and limits (backend)

* Images: JPEG/PNG/WebP by **file signature** (the extension and declared type are ignored), ≤ 8 MB,
  ≤ 40 MP, ≥ 64 px per side, decoded with Pillow, orientation fixed, downscaled to 2048 px and
  re-encoded (strips metadata). Blurry photos get a warning.
* Audio: WAV/WebM/Ogg/M4A by signature, ≤ 6 MB, 0.3–90 s.
* 12 media requests per minute per user (429 with `Retry-After`), 60 Live tool calls per minute.
* Live: 300 s per session, 900 s per user per day. Each session reserves its full length up
  front, because audio flows browser → Google and the server cannot see the real duration.
  The allowance is in memory, so it resets when the backend restarts.
* Every response carries `X-Request-ID` and `Server-Timing`. Logs record sizes, timings and
  providers, never transcripts, image text or audio.

## Setup

Add to the backend `.env` (never commit it):

| Variable | Default | Purpose |
|---|---|---|
| `GEMINI_API_KEY` | — | Already used by the assistant; also enables cloud voice and photos |
| `GEMINI_LIVE_ENABLED` | `false` | Set `true` to offer Live voice |
| `GEMINI_LIVE_MODEL` | `gemini-4-live` | Live model |
| `GEMINI_LIVE_VOICE` | `Kore` | Live voice name |
| `LIVE_MAX_SESSION_SECONDS` | `300` | Per-session cap |
| `LIVE_DAILY_SECONDS_PER_USER` | `900` | Daily Live allowance |
| `GEMINI_VISION_MODELS` | `gemini-3.5-flash-lite,gemini-3.6-flash,gemini-3.1-flash-lite` | Tried in order (quota fallback) |
| `GEMINI_TRANSCRIBE_MODEL` | `gemini-3.5-transcribe` | English speech-to-text |
| `GEMINI_MULTILINGUAL_STT_MODELS` | `gemini-3.5-flash-lite,gemini-3.6-flash` | Telugu / auto |
| `MULTIMODAL_TIMEOUT_SECONDS` | `25` | Provider deadline |
| `MULTIMODAL_RATE_PER_MINUTE` | `12` | Media requests per user per minute |
| `IMAGE_MAX_BYTES` / `AUDIO_MAX_BYTES` | 8 MB / 6 MB | Upload caps |
| `OLLAMA_VISION_MODEL` | empty | Vision-capable Ollama model for private photo reading (for example one pulled with `ollama pull`) |
| `LOCAL_STT_MODEL` | empty | faster-whisper model size (for example `small`) for private voice; requires `pip install faster-whisper` |

The frontend needs no new variables. Microphone and camera access need a secure origin
(`localhost` or HTTPS).

## Tests

Backend (`pytest backend/tests` from the repository root):

| | Before | After |
|---|---|---|
| Passed | 179 | **235** |
| Failed | 1 | 1 |

The one failure is the same pre-existing one in both runs:
`test_manifests_match_reality` needs `data/raw/ealaxi_paysim1/paysim1.zip`, which is not in the checkout.

New: `backend/tests/test_multimodal.py` (49 tests) and one test in `test_agent.py`. They cover:
* image formats, wrong signature (415), fake extension, truncated, tiny, oversized (413), EXIF removal
* audio formats and duration limits
* privacy mode never calling Gemini for vision, transcription, photo search or Live
* Ollama model without `vision` refused, Ollama unreachable refused
* unverified labelling and backend arithmetic checks
* masking, injection detection and de-duplication
* the vision path never calling tools
* duplicate cache, and the cache being per business
* deleting the cache clears only the caller's business
* quota → 503
* related records and photo search isolated by business (a `business_id` in the form is ignored)
* Telugu transcription using no JSON schema and translating romanized output
* rate limits; Live disabled, daily budget, budget refund when a session fails
* `block_card` rejected by the Live tool relay, and the Live tool using the token's business
* spoken "confirm" refused while the on-screen confirmation still works

Frontend: `eslint` clean, `tsc --noEmit` clean, `next build` succeeds.

### End-to-end runs (real backend, real Gemini, headless Chrome)

Headless Chrome on macOS never resolves `getUserMedia`, even with its fake-device flags. The
harness therefore injects a test MediaStream (a WAV file for the microphone, a canvas
showing the invoice for the camera). Everything after the permission prompt is the real code
path: AudioWorklet, end-of-turn detection, WAV encoding, upload, transcription, chat, and
Live streaming. In the conversation run `speechSynthesis` was stubbed.

| Flow | Result |
|---|---|
| Photo question | Invoice read (INV-2026-0412, total 205.45); both arithmetic checks pass; verified transaction #5598 matched; review & confirm works; Delete media removed 2 in-memory images and 1 cached server reading |
| Search with Photo | 1 strong match (the uploaded copy of the invoice), matched on number, amounts and supplier |
| English dictation | "What is my current account balance?" → verified balance; mic track stopped afterwards |
| Telugu dictation | "నా ఖాతా బ్యాలెన్స్ ఎంత?" with "English: What is my account balance?" → verified balance |
| Voice conversation | Two full turns listen → transcribe → answer → speak → listen; End stops the mic |
| Live voice | Connected, called `get_account_balance` through the backend, spoke the verified figure; the looping test audio spoke over the answer and Gemini interrupted it (barge-in) |
| Camera | Camera track on only while the window is open, stopped after Capture; rotate/crop editor opens on the captured photo |

Screenshots: `docs/screenshots/multimodal/`.

## Measurements

### Latency (backend endpoints, local)

| Step | Result |
|---|---|
| Text assistant, direct look-up (baseline path, unchanged) | p50 9 ms (n=10) |
| Rejecting an invalid image (415) | p50 4 ms (n=5) |
| English transcription, 2 s clip | p50 809 ms, 553–970 ms (n=4) |
| Telugu transcription + translation, 1.9 s clip | 3.9 s (two model calls) |
| Photo reading, invoice | p50 2.7 s end to end, 2.4–3.4 s (n=3); provider p50 2.6 s |
| Same photo again (cache) | p50 29 ms (n=3), no provider call |
| Search with Photo | 3.0 s total: reading 3.0 s, retrieval 18 ms |
| Live token from backend | 487–494 ms |
| Live WebSocket connect + setup | 2.7–2.9 s |
| Live tool relay (balance) | 38 ms |
| Live first reply audio after end of speech | 684 ms (script, exact end-of-speech); 1.75 s in the UI run (measured from the last loud audio frame) |

Provider time dominates every media path. Gemini free-tier quota (20 requests per model per day
on this key) was exhausted for the larger flash models during development; the model chain falls
back to flash-lite, and when all models are exhausted the API answers 503 with a clear message.

### Page performance (production builds, `/assistant`, median of 3, 1280×800)

| | Before (base commit) | After |
|---|---|---|
| First Contentful Paint | 32 ms | 32 ms |
| Largest Contentful Paint | 100 ms | 104 ms |
| Cumulative Layout Shift | 0 | 0 |
| Long tasks | 0 | 0 |
| Initial JS (gzip) | 200.7 KB | 216.1 KB (+15.4 KB) |
| API calls on load | 2 | 3 (+ capabilities) |

The dashboard was unchanged (LCP 80 ms in both builds).

## Known gaps (not verified)

* Real browser permission prompts for the microphone and camera (shimmed in automation).
* Audible `speechSynthesis` playback and word highlighting (headless has no audio output;
  stubbed in the conversation run). Whether a Telugu voice exists depends on the device; when
  none is installed the app says so instead of reading Telugu with an English voice.
* Private voice and private photo reading: neither faster-whisper nor a vision-capable Ollama model
  is installed here, so only the "unavailable" path was exercised.
* WebM/Ogg/M4A uploads are accepted by validation, but only WAV was sent end to end (the app itself always sends WAV).
* Live voice on Safari and on phones was not tested.
* The Live daily allowance and media rate limits are per process and in memory.
* Telugu quality depends on the model: on one run the transcript came back romanized. It is now
  always translated, so the answer is still right, but the displayed text may be in Latin script.
