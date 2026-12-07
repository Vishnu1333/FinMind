# Centralized configuration for the FinMind application

# Currency used across the demo (hard‑coded as per locked decision)
CURRENCY = "MYR"

# ==============================================================
# Machine‑learning configuration (Phase 6)
# ==============================================================
# Directory where trained models and scalers are persisted (outside source control)
MODEL_STORAGE_PATH = "backend/model_store"

# Forecasting hyper‑parameters – read from environment variables with sensible defaults
import os

FORECAST_LOOKBACK_DAYS = int(os.getenv("FORECAST_LOOKBACK_DAYS", "30"))
FORECAST_HORIZON_DAYS = int(os.getenv("FORECAST_HORIZON_DAYS", "14"))
FORECAST_EPOCHS = int(os.getenv("FORECAST_EPOCHS", "20"))
FORECAST_BATCH_SIZE = int(os.getenv("FORECAST_BATCH_SIZE", "16"))
FORECAST_LEARNING_RATE = float(os.getenv("FORECAST_LEARNING_RATE", "0.001"))

# Random seed for reproducibility of deterministic pipelines
RANDOM_SEED = int(os.getenv("RANDOM_SEED", "42"))

# Embedding configuration for Document Intelligence (Phase 7)
EMBEDDING_PROVIDER = os.getenv('EMBEDDING_PROVIDER', 'openai')
EMBEDDING_API_KEY = os.getenv('EMBEDDING_API_KEY', '')
CHUNK_SIZE = int(os.getenv('CHUNK_SIZE', '500'))  # characters
CHUNK_OVERLAP = int(os.getenv('CHUNK_OVERLAP', '50'))
VECTOR_TOP_K = int(os.getenv('VECTOR_TOP_K', '5'))

# AI Provider Configuration (Block 5)
AI_PROVIDER_MODE = os.getenv("AI_PROVIDER_MODE", "auto")
GEMINI_MODEL = os.getenv("GEMINI_MODEL", "gemini-3.6-flash")
# Ordered fallback models tried when the primary model is unavailable
# (capacity 503/429, or the primary is rotated out). All verified working.
GEMINI_FALLBACK_MODELS = [
    m.strip()
    for m in os.getenv(
        "GEMINI_FALLBACK_MODELS",
        "gemini-3.8-flash,gemini-flash-latest,gemini-flash-lite-latest",
    ).split(",")
    if m.strip()
]
OLLAMA_BASE_URL = os.getenv("OLLAMA_BASE_URL", "http://localhost:11434")
OLLAMA_MODEL = os.getenv("OLLAMA_MODEL", "llama3")


# ---------------------------------------------------------------------------
# Multimodal assistant (voice + images). All Gemini calls stay server-side;
# the browser only ever receives a short-lived, single-use Live token.
# ---------------------------------------------------------------------------
def _csv(name: str, default: str):
    return [m.strip() for m in os.getenv(name, default).split(",") if m.strip()]


def _flag(name: str, default: str = "false") -> bool:
    return os.getenv(name, default).strip().lower() in ("1", "true", "yes", "on")


# Image understanding: tried in order; each model has its own quota.
GEMINI_VISION_MODELS = _csv("GEMINI_VISION_MODELS", "gemini-3.5-flash-lite,gemini-3.6-flash,gemini-3.1-flash-lite")
# English speech-to-text: the dedicated transcription model (fast).
GEMINI_TRANSCRIBE_MODEL = os.getenv("GEMINI_TRANSCRIBE_MODEL", "gemini-3.5-transcribe")
# Telugu / mixed-language / auto-detect speech-to-text: a general model that
# follows a language hint (the transcription model ignores hints).
GEMINI_MULTILINGUAL_STT_MODELS = _csv("GEMINI_MULTILINGUAL_STT_MODELS", "gemini-3.5-flash-lite,gemini-3.6-flash")
MULTIMODAL_TIMEOUT_SECONDS = float(os.getenv("MULTIMODAL_TIMEOUT_SECONDS", "25"))

# Live (real-time, two-way) voice. Off unless explicitly enabled: it is billed
# per minute on paid tiers, and on the free tier Google may use the data to
# improve its products.
GEMINI_LIVE_ENABLED = _flag("GEMINI_LIVE_ENABLED", "false")
GEMINI_LIVE_MODEL = os.getenv("GEMINI_LIVE_MODEL", "gemini-4-live")
GEMINI_LIVE_VOICE = os.getenv("GEMINI_LIVE_VOICE", "Kore")
LIVE_MAX_SESSION_SECONDS = int(os.getenv("LIVE_MAX_SESSION_SECONDS", "300"))
LIVE_DAILY_SECONDS_PER_USER = int(os.getenv("LIVE_DAILY_SECONDS_PER_USER", "900"))

# Local (privacy mode) providers. Empty = not configured.
OLLAMA_VISION_MODEL = os.getenv("OLLAMA_VISION_MODEL", "").strip()
LOCAL_STT_MODEL = os.getenv("LOCAL_STT_MODEL", "").strip()  # faster-whisper model name, if installed

# Upload limits (validated on the server from the bytes, not the filename).
IMAGE_MAX_BYTES = int(os.getenv("IMAGE_MAX_BYTES", str(8 * 1024 * 1024)))
IMAGE_MAX_PIXELS = int(os.getenv("IMAGE_MAX_PIXELS", str(40_000_000)))
IMAGE_MIN_SIDE = int(os.getenv("IMAGE_MIN_SIDE", "64"))
IMAGE_PROCESS_MAX_SIDE = int(os.getenv("IMAGE_PROCESS_MAX_SIDE", "2048"))
AUDIO_MAX_BYTES = int(os.getenv("AUDIO_MAX_BYTES", str(6 * 1024 * 1024)))
AUDIO_MAX_SECONDS = int(os.getenv("AUDIO_MAX_SECONDS", "90"))
# Per-user requests per minute for audio / image / live-token endpoints.
MULTIMODAL_RATE_PER_MINUTE = int(os.getenv("MULTIMODAL_RATE_PER_MINUTE", "12"))


# ---------------------------------------------------------------------------
# Demo data. When true, every new sign-up gets two starter accounts with
# opening balances, two virtual cards and ~6 months of generated history (the
# original simulated-bank demo). Off by default: a real user starts with no
# accounts and adds their own.
# ---------------------------------------------------------------------------
DEMO_DATA = _flag("DEMO_DATA", "false")
