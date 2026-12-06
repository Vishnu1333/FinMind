"""Multimodal assistant endpoints: voice transcription, image understanding,
Search with Photo, and Live-voice sessions.

Security model
* Every endpoint requires an authenticated user with a business; the
  business is taken from the token, never from the request.
* Uploads are validated from their bytes (see multimodal/media.py), read
  with a hard size cap, processed in memory and never stored.
* Logs carry the request id, sizes, latency and model only — never audio,
  images, transcripts or extracted values.
* Privacy mode routes to local providers only; if none is available the
  endpoint answers 409 with an explanation instead of using the cloud.
* Image-derived values are labelled unverified and kept apart from the
  database records they might match.
"""
from __future__ import annotations

import hashlib
import logging
import threading
import time
from collections import OrderedDict
from typing import Any, Dict, Optional

from fastapi import APIRouter, Depends, File, Form, HTTPException, Request, UploadFile
import pydantic
from sqlalchemy.orm import Session

from .. import db as database, models
from ..config import (
    AUDIO_MAX_BYTES,
    IMAGE_MAX_BYTES,
    LIVE_DAILY_SECONDS_PER_USER,
    LIVE_MAX_SESSION_SECONDS,
    MULTIMODAL_RATE_PER_MINUTE,
    OLLAMA_VISION_MODEL,
)
from ..dependencies import get_current_user
from ..multimodal import image_search
from ..multimodal.media import MediaError, prepare_audio, prepare_image
from ..multimodal.providers import (
    LIVE_ALLOWED_TOOLS,
    GeminiLiveVoice,
    LocalWhisperTranscription,
    ProviderQuota,
    ProviderUnavailable,
    VisionResult,
    consistency_checks,
    detect_injection,
    gemini_configured,
    match_verified_records,
    ollama_model_capabilities,
    sanitize_fields,
    transcription_provider,
    vision_provider,
)
from ..multimodal.safety import live_budget, rate_limiter

router = APIRouter(prefix="/assistant", tags=["assistant-multimodal"])
logger = logging.getLogger("finmind.multimodal")


# ----------------------------------------------------------------- helpers

def _rid(request: Request) -> str:
    return getattr(request.state, "request_id", "") or request.headers.get("x-request-id", "")


def _business(user: models.User) -> int:
    if not user.business_id:
        raise HTTPException(status_code=403, detail="User not associated with a business")
    return user.business_id


def _limit(user: models.User, bucket: str, request: Request):
    ok, retry = rate_limiter.allow(user.id, bucket, MULTIMODAL_RATE_PER_MINUTE)
    if not ok:
        raise HTTPException(
            status_code=429,
            detail=f"Too many requests. Please wait {retry} seconds. (request {_rid(request)})",
            headers={"Retry-After": str(retry)},
        )


def _read_capped(upload: UploadFile, cap: int) -> bytes:
    data = upload.file.read(cap + 1)
    if len(data) > cap:
        raise MediaError(f"The file is larger than {cap // (1024 * 1024)} MB.", 413)
    return data


def _provider_error(exc: Exception, request: Request):
    if isinstance(exc, MediaError):
        raise HTTPException(status_code=exc.status, detail=str(exc))
    if isinstance(exc, ProviderQuota):
        raise HTTPException(
            status_code=503,
            detail=f"The AI provider's usage limit has been reached for now. Please try again later. (request {_rid(request)})",
        )
    if isinstance(exc, ProviderUnavailable):
        raise HTTPException(status_code=409, detail=str(exc))
    raise exc


class _TTLCache:
    """Small in-memory cache of *derived* results (never raw media) so a
    duplicate upload of the same photo doesn't spend provider quota again."""

    def __init__(self, size: int = 64, ttl: float = 600.0):
        self.size, self.ttl = size, ttl
        self._d: "OrderedDict[str, tuple]" = OrderedDict()
        self._lock = threading.Lock()

    def get(self, key: str) -> Optional[Any]:
        with self._lock:
            hit = self._d.get(key)
            if not hit or time.monotonic() - hit[0] > self.ttl:
                self._d.pop(key, None)
                return None
            self._d.move_to_end(key)
            return hit[1]

    def put(self, key: str, value: Any, owner: Optional[int] = None):
        with self._lock:
            self._d[key] = (time.monotonic(), value, owner)
            self._d.move_to_end(key)
            while len(self._d) > self.size:
                self._d.popitem(last=False)

    def clear(self):
        with self._lock:
            self._d.clear()

    def clear_owner(self, owner: int) -> int:
        with self._lock:
            keys = [k for k, v in self._d.items() if v[2] == owner]
            for k in keys:
                del self._d[k]
            return len(keys)


vision_cache = _TTLCache()


def _vision_payload(res: VisionResult) -> Dict[str, Any]:
    return {
        "document_type": res.document_type,
        "answer": res.answer,
        "fields": res.fields,
        "line_items": res.line_items,
        "transactions": res.transactions,
        "observations": res.observations,
        "unreadable": res.unreadable,
        "provider": res.provider,
        "model": res.model,
    }


def _analyze(db: Session, user: models.User, data: bytes, question: str, privacy: bool, request: Request):
    """Shared by /vision and /image-search. Returns (VisionResult, image meta, cached)."""
    img = prepare_image(data)
    key = hashlib.sha256(
        f"{user.business_id}|{img.sha256}|{question.strip().lower()}|{int(privacy)}".encode()
    ).hexdigest()
    cached = vision_cache.get(key)
    if cached is not None:
        return cached, img, True
    res = vision_provider(privacy).analyze(img.jpeg, question)
    sanitize_fields(res)
    vision_cache.put(key, res, user.business_id)
    return res, img, False


# ------------------------------------------------------------ capabilities

@router.get("/capabilities")
def capabilities(current_user: models.User = Depends(get_current_user)):
    """What this server can do right now, so the UI can be honest about it."""
    _business(current_user)
    ollama_caps = ollama_model_capabilities(OLLAMA_VISION_MODEL) if OLLAMA_VISION_MODEL else None
    live = GeminiLiveVoice.enabled()
    return {
        "cloud": {
            "configured": gemini_configured(),
            "transcription": gemini_configured(),
            "vision": gemini_configured(),
            "live_voice": live,
            "live_max_seconds": LIVE_MAX_SESSION_SECONDS if live else 0,
            "live_remaining_today_seconds": live_budget.remaining(current_user.id, LIVE_DAILY_SECONDS_PER_USER) if live else 0,
        },
        "local": {
            "transcription": LocalWhisperTranscription.available(),
            "vision": bool(ollama_caps and "vision" in ollama_caps),
            "vision_model": OLLAMA_VISION_MODEL or None,
            "vision_model_reachable": ollama_caps is not None,
        },
        "image_search": {"method": image_search.METHOD, "label": image_search.METHOD_LABEL},
        "limits": {
            "image_max_bytes": IMAGE_MAX_BYTES,
            "audio_max_bytes": AUDIO_MAX_BYTES,
            "requests_per_minute": MULTIMODAL_RATE_PER_MINUTE,
        },
        "languages": [{"code": "en", "name": "English"}, {"code": "te", "name": "Telugu"}, {"code": "auto", "name": "Auto-detect"}],
    }


# ------------------------------------------------------------ transcription

@router.post("/transcribe")
def transcribe(
    request: Request,
    audio: UploadFile = File(...),
    language: str = Form("en"),
    privacy_sensitive: bool = Form(False),
    current_user: models.User = Depends(get_current_user),
):
    _business(current_user)
    _limit(current_user, "audio", request)
    if language not in ("en", "te", "auto"):
        raise HTTPException(status_code=400, detail="Language must be en, te or auto.")
    started = time.perf_counter()
    try:
        clip = prepare_audio(_read_capped(audio, AUDIO_MAX_BYTES))
        tr = transcription_provider(privacy_sensitive).transcribe(clip.data, clip.mime, language)
    except (MediaError, ProviderUnavailable, ProviderQuota) as exc:
        _provider_error(exc, request)
    total_ms = int((time.perf_counter() - started) * 1000)
    logger.info("transcribe rid=%s bytes=%d secs=%s lang=%s provider=%s model=%s ms=%d",
                _rid(request), len(clip.data), clip.seconds, language, tr.provider, tr.model, total_ms)
    return {
        "text": tr.text,
        "english": tr.english,
        "language": tr.language,
        "provider": tr.provider,
        "model": tr.model,
        "audio_seconds": clip.seconds,
        "latency_ms": total_ms,
        "request_id": _rid(request),
        "privacy": privacy_sensitive,
    }


# ------------------------------------------------------------------ vision

@router.post("/vision")
def vision(
    request: Request,
    image: UploadFile = File(...),
    question: str = Form(""),
    privacy_sensitive: bool = Form(False),
    current_user: models.User = Depends(get_current_user),
    db: Session = Depends(database.get_db),
):
    business_id = _business(current_user)
    _limit(current_user, "image", request)
    if len(question) > 1000:
        raise HTTPException(status_code=400, detail="The question is too long.")
    started = time.perf_counter()
    try:
        res, img, cached = _analyze(db, current_user, _read_capped(image, IMAGE_MAX_BYTES), question, privacy_sensitive, request)
    except (MediaError, ProviderUnavailable, ProviderQuota) as exc:
        _provider_error(exc, request)
    checks = consistency_checks(res)
    injection = detect_injection(res)
    related = match_verified_records(db, business_id, res)
    total_ms = int((time.perf_counter() - started) * 1000)
    logger.info("vision rid=%s bytes=%d %dx%d provider=%s model=%s cached=%s fields=%d ms=%d",
                _rid(request), img.original_bytes, img.width, img.height, res.provider, res.model, cached,
                len(res.fields), total_ms)
    payload = _vision_payload(res)
    payload.update({
        "verification": "unverified",
        "verification_note": (
            "Values read from the image are unverified until you confirm them. They are not added to your "
            "records, and nothing is paid, approved or changed."
        ),
        "checks": checks,
        "embedded_instructions": injection,
        "injection_warning": bool(injection),
        "related_records": related,
        "related_records_note": "These are transactions in your FinMind account (verified database records) with the same amount."
        if related else None,
        "image": {"width": img.width, "height": img.height, "format": img.source_format,
                  "bytes": img.original_bytes, "warnings": img.warnings},
        "duplicate": cached,
        "latency_ms": total_ms,
        "provider_latency_ms": res.latency_ms if not cached else 0,
        "request_id": _rid(request),
        "privacy": privacy_sensitive,
    })
    return payload


@router.delete("/media-cache")
def delete_media_cache(request: Request, current_user: models.User = Depends(get_current_user)):
    """Forget every derived image result cached for this business. Raw images
    and audio are never stored, so this is all FinMind holds from uploads."""
    removed = vision_cache.clear_owner(_business(current_user))
    logger.info("media_cache_cleared rid=%s removed=%d", _rid(request), removed)
    return {"removed": removed, "stored_media": 0}


# ------------------------------------------------------- search with photo

@router.post("/image-search")
def search_with_photo(
    request: Request,
    image: UploadFile = File(...),
    privacy_sensitive: bool = Form(False),
    current_user: models.User = Depends(get_current_user),
    db: Session = Depends(database.get_db),
):
    business_id = _business(current_user)
    _limit(current_user, "image", request)
    started = time.perf_counter()
    try:
        res, img, cached = _analyze(
            db, current_user, _read_capped(image, IMAGE_MAX_BYTES),
            "Read the identifying details of this document: number, supplier or merchant, dates and amounts.",
            privacy_sensitive, request,
        )
    except (MediaError, ProviderUnavailable, ProviderQuota) as exc:
        _provider_error(exc, request)
    t_read = int((time.perf_counter() - started) * 1000)
    t0 = time.perf_counter()
    found = image_search.search_documents(db, business_id, res)
    t_search = int((time.perf_counter() - t0) * 1000)
    logger.info("image_search rid=%s provider=%s cached=%s results=%d read_ms=%d search_ms=%d",
                _rid(request), res.provider, cached, len(found["results"]), t_read, t_search)
    return {
        **found,
        "read": _vision_payload(res),
        "image": {"warnings": img.warnings},
        "duplicate": cached,
        "latency_ms": t_read + t_search,
        "read_latency_ms": t_read,
        "retrieval_latency_ms": t_search,
        "request_id": _rid(request),
        "privacy": privacy_sensitive,
    }


# -------------------------------------------------------------- live voice

class LiveSessionRequest(pydantic.BaseModel):
    privacy_sensitive: bool = False


@router.post("/live/session")
def live_session(
    body: LiveSessionRequest,
    request: Request,
    current_user: models.User = Depends(get_current_user),
):
    _business(current_user)
    if body.privacy_sensitive:
        raise HTTPException(
            status_code=409,
            detail="Live voice runs on Google's cloud, so it is off in privacy mode. Turn privacy mode off to use it.",
        )
    if not GeminiLiveVoice.enabled():
        raise HTTPException(status_code=409, detail="Live voice is turned off on this server.")
    _limit(current_user, "live", request)
    ok, remaining = live_budget.reserve(current_user.id, LIVE_MAX_SESSION_SECONDS, LIVE_DAILY_SECONDS_PER_USER)
    if not ok:
        raise HTTPException(
            status_code=429,
            detail="You've used today's live voice allowance. Voice messages (record and send) still work.",
        )
    try:
        session = GeminiLiveVoice().issue()
    except (ProviderUnavailable, ProviderQuota) as exc:
        live_budget.reserve(current_user.id, -LIVE_MAX_SESSION_SECONDS, LIVE_DAILY_SECONDS_PER_USER)  # refund
        _provider_error(exc, request)
    logger.info("live_session rid=%s user=%d token_ms=%d remaining=%d",
                _rid(request), current_user.id, session["token_ms"], remaining)
    session["remaining_today_seconds"] = remaining
    session["request_id"] = _rid(request)
    return session


class LiveToolRequest(pydantic.BaseModel):
    name: str
    args: Dict[str, Any] = {}


@router.post("/live/tool")
def live_tool(
    body: LiveToolRequest,
    request: Request,
    current_user: models.User = Depends(get_current_user),
    db: Session = Depends(database.get_db),
):
    """Runs one verified, read-only backend tool for a live voice session.
    The business comes from the caller's token; write actions (card blocks,
    tickets, marking notifications) are not available by voice."""
    business_id = _business(current_user)
    ok, retry = rate_limiter.allow(current_user.id, "live-tool", 60)
    if not ok:
        raise HTTPException(status_code=429, detail=f"Too many tool calls. Wait {retry} seconds.")
    if body.name not in LIVE_ALLOWED_TOOLS:
        return {"success": False, "error": "This action isn't available by voice. Use the FinMind app, where it needs confirmation."}
    from ..agent.tools import TOOL_REGISTRY

    started = time.perf_counter()
    try:
        result = TOOL_REGISTRY[body.name](db, business_id, dict(body.args or {}))
    except Exception:
        logger.exception("live tool failed rid=%s tool=%s", _rid(request), body.name)
        return {"success": False, "error": "The tool could not run."}
    ms = int((time.perf_counter() - started) * 1000)
    logger.info("live_tool rid=%s tool=%s ok=%s ms=%d", _rid(request), body.name, result.get("success"), ms)
    if not result.get("success"):
        return {"success": False, "error": result.get("message", "No result.")}
    return {
        "success": True,
        "source": result.get("source"),
        "verified": True,
        "facts": (result.get("text_lines") or [])[:40],
        "latency_ms": ms,
    }
