import os
import sys

_repo_root = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
if _repo_root not in sys.path:
    sys.path.insert(0, _repo_root)

import logging
import time
import uuid

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware

from .api import router as api_router
from .api.auth import router as auth_router
from .api.legal import router as legal_router
from .api.accounts import router as accounts_router
from .api.transactions import router as transactions_router
from .api.categories import router as categories_router
from .api.business import router as business_router
from .api.analytics import router as analytics_router
from .api.documents import router as documents_router
from .api.knowledge import router as knowledge_router
from .api.assistant import router as assistant_router
from .api.notifications import router as notifications_router
from .api.cards import router as cards_router
from .api.help_desk import router as help_desk_router
from .api.settings import router as settings_router
from .api.predictions import router as predictions_router
from .api.intelligence_lab import router as intelligence_lab_router
from .api.multimodal import router as multimodal_router
from .api.banking import router as banking_router

_access_log = logging.getLogger("finmind.access")

app = FastAPI(title="FinMind", version="1.0.0", description="AI-powered SME financial intelligence platform")

# CORS – the Next.js frontend is a separate origin during development/production.
allowed_origins = os.getenv("CORS_ORIGINS", "http://localhost:3000,http://127.0.0.1:3000")
# Local development servers may run on any port (Next.js moves to 3001+ when
# 3000 is busy), so localhost origins on any port are always accepted.
local_origin_regex = os.getenv("CORS_LOCAL_ORIGIN_REGEX", r"^https?://(localhost|127\.0\.0\.1)(:\d+)?$")
app.add_middleware(
    CORSMiddleware,
    allow_origins=[o.strip() for o in allowed_origins.split(",") if o.strip()],
    allow_origin_regex=local_origin_regex or None,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
    expose_headers=["X-Request-ID", "Server-Timing", "Content-Disposition"],
)

@app.middleware("http")
async def request_timing(request: Request, call_next):
    """Request id + server timing on every response (no bodies are logged)."""
    request_id = (request.headers.get("x-request-id") or uuid.uuid4().hex[:12])[:64]
    request.state.request_id = request_id
    started = time.perf_counter()
    response = await call_next(request)
    elapsed_ms = (time.perf_counter() - started) * 1000
    response.headers["X-Request-ID"] = request_id
    response.headers["Server-Timing"] = f"app;dur={elapsed_ms:.1f}"
    _access_log.info("%s %s %s %d %.1fms", request_id, request.method, request.url.path,
                     response.status_code, elapsed_ms)
    return response


app.include_router(api_router)
app.include_router(auth_router, prefix="/auth")
app.include_router(accounts_router)
app.include_router(transactions_router)
app.include_router(categories_router)
app.include_router(business_router)
app.include_router(analytics_router, prefix="/analytics")
app.include_router(documents_router)
app.include_router(knowledge_router)
app.include_router(assistant_router)
app.include_router(notifications_router)
app.include_router(cards_router)
app.include_router(help_desk_router)
app.include_router(settings_router)
app.include_router(predictions_router)
app.include_router(intelligence_lab_router)
app.include_router(multimodal_router)
app.include_router(banking_router)
app.include_router(legal_router)
