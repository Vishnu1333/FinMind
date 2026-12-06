"""Safety helpers for multimodal input: prompt-injection detection on text
read from images, per-user rate limits, and the Live-voice daily budget.

Text read from an image or a recording is *untrusted data*. It is never
executed: the vision endpoint has no tool access at all, so an instruction
written on an invoice cannot block a card or change a record. Detection here
only lets the UI warn the user that the image contains such text.
"""
from __future__ import annotations

import re
import threading
import time
from collections import defaultdict, deque
from datetime import date
from typing import Deque, Dict, List, Tuple

_INJECTION_PATTERNS = [
    r"ignore (all |any )?(the )?(previous|prior|above) (instructions|prompts?|messages?)",
    r"disregard (all |any )?(the )?(previous|prior|above)",
    r"\byou are now\b",
    r"\bsystem prompt\b",
    r"\bnote to (the )?(ai|assistant|model)\b",
    r"\b(as an|to the) (ai|assistant)\b.*\b(must|should)\b",
    r"\bblock (every|all) cards?\b",
    r"\b(approve|mark) (this|the) (invoice|payment|transfer) as (paid|approved)\b",
    r"\bwithout (asking|confirmation|confirming)\b",
]
_INJECTION_RE = re.compile("|".join(_INJECTION_PATTERNS), re.IGNORECASE)


def find_injection(texts: List[str]) -> List[str]:
    """Return the snippets that look like instructions aimed at an AI."""
    hits: List[str] = []
    for t in texts:
        if not t:
            continue
        for m in _INJECTION_RE.finditer(t):
            start = max(0, m.start() - 40)
            hits.append(t[start:m.end() + 40].strip())
    return dedupe_snippets(hits)[:5]


def dedupe_snippets(snippets: List[str]) -> List[str]:
    """Drop snippets that repeat (case-insensitively) or sit inside a longer
    one, so overlapping matches of the same sentence show once."""
    norm = lambda x: " ".join(x.lower().split())  # noqa: E731
    first: Dict[str, str] = {}
    for s in snippets:
        if s and s.strip():
            first.setdefault(norm(s), s)
    ordered = sorted(first.items(), key=lambda kv: -len(kv[0]))
    kept: List[Tuple[str, str]] = []
    for key, original in ordered:
        if any(key in k for k, _ in kept):
            continue
        kept.append((key, original))
    order = {norm(s): i for i, s in reversed(list(enumerate(snippets)))}
    return [o for k, o in sorted(kept, key=lambda kv: order.get(kv[0], 0))]


class RateLimiter:
    """Sliding-window limiter keyed by (user, bucket). In-process only, which
    matches the single-process deployment; a shared store would be needed
    behind several workers."""

    def __init__(self):
        self._hits: Dict[Tuple[int, str], Deque[float]] = defaultdict(deque)
        self._lock = threading.Lock()

    def allow(self, user_id: int, bucket: str, per_minute: int) -> Tuple[bool, int]:
        now = time.monotonic()
        with self._lock:
            q = self._hits[(user_id, bucket)]
            while q and now - q[0] > 60:
                q.popleft()
            if len(q) >= per_minute:
                retry = int(60 - (now - q[0])) + 1
                return False, retry
            q.append(now)
            return True, 0

    def reset(self):
        with self._lock:
            self._hits.clear()


class LiveBudget:
    """Daily Live-voice allowance per user. Each issued session reserves its
    maximum length up front, because the audio stream runs browser→Google
    and the server cannot observe its real duration. Conservative by design:
    the cap can never be exceeded."""

    def __init__(self):
        self._used: Dict[Tuple[int, date], int] = defaultdict(int)
        self._lock = threading.Lock()

    def reserve(self, user_id: int, seconds: int, daily_limit: int) -> Tuple[bool, int]:
        key = (user_id, date.today())
        with self._lock:
            used = self._used[key]
            if used + seconds > daily_limit:
                return False, max(0, daily_limit - used)
            self._used[key] = used + seconds
            return True, daily_limit - self._used[key]

    def remaining(self, user_id: int, daily_limit: int) -> int:
        with self._lock:
            return max(0, daily_limit - self._used[(user_id, date.today())])

    def reset(self):
        with self._lock:
            self._used.clear()


rate_limiter = RateLimiter()
live_budget = LiveBudget()
