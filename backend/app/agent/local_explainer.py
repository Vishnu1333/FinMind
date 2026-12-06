"""Local (on-device) explanation for privacy-mode answers.

Privacy-sensitive requests never reach a cloud provider. When a local Ollama
server is running, a reasoning question in privacy mode may get a short
natural-language explanation of the *already verified* tool results from the
local model. If Ollama is not reachable, slow or returns nothing, the caller
keeps the deterministic tool report — the answer is never invented.

The provider used here is OllamaProvider directly (not the provider manager),
so there is no code path that could fall back to Gemini.
"""
from __future__ import annotations

import logging
import os
import threading
import time
import urllib.request
from typing import Dict, List, Optional

from ..ai.ollama_provider import OllamaProvider
from ..config import OLLAMA_BASE_URL
from .responder import PROVENANCE_LABEL, _LLM_SYSTEM_PROMPT

logger = logging.getLogger(__name__)

PROBE_TIMEOUT_SECONDS = float(os.getenv("OLLAMA_PROBE_TIMEOUT", "0.4"))
PROBE_CACHE_SECONDS = 30.0
LOCAL_EXPLAIN_TIMEOUT_SECONDS = float(os.getenv("PRIVACY_LOCAL_LLM_TIMEOUT", "15"))

_probe_lock = threading.Lock()
_probe_state = {"checked_at": 0.0, "ok": False}


def _disabled() -> bool:
    return os.getenv("FINMIND_DISABLE_LOCAL_LLM", "").lower() in ("1", "true", "yes")


def ollama_reachable() -> bool:
    """Cheap, cached reachability check so an absent Ollama adds no latency."""
    now = time.monotonic()
    with _probe_lock:
        if now - _probe_state["checked_at"] < PROBE_CACHE_SECONDS:
            return bool(_probe_state["ok"])
    ok = False
    try:
        with urllib.request.urlopen(f"{OLLAMA_BASE_URL}/api/tags", timeout=PROBE_TIMEOUT_SECONDS) as r:
            ok = 200 <= r.status < 300
    except Exception:
        ok = False
    with _probe_lock:
        _probe_state.update(checked_at=time.monotonic(), ok=ok)
    return ok


def explain_locally(message: str, steps: List[Dict], provider: Optional[OllamaProvider] = None) -> Optional[str]:
    """Return a local-model explanation of verified steps, or None."""
    if _disabled() or not steps:
        return None
    if provider is None:
        if not ollama_reachable():
            return None
        provider = OllamaProvider(timeout=LOCAL_EXPLAIN_TIMEOUT_SECONDS)
    facts = []
    for step in steps:
        kind = PROVENANCE_LABEL.get(step.get("kind"), "Result")
        facts.append(f"[{kind}] " + "\n".join(step.get("text_lines", [])))
    prompt = (
        f"User asked: {message}\n\n"
        "Verified results from FinMind tools:\n" + "\n\n".join(facts) + "\n\n"
        "Write the final answer for the user now."
    )
    try:
        response = provider.generate(prompt=prompt, system_prompt=_LLM_SYSTEM_PROMPT, temperature=0.2)
    except Exception as exc:  # unreachable, timed out, bad response
        logger.info("Local explanation unavailable, keeping the tool report: %s", exc)
        return None
    text = (response.text or "").strip()
    return text or None
