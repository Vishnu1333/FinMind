from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
import logging
import pydantic
import time
from typing import List, Optional

from .. import db as database, models
from ..dependencies import get_current_user
from ..agent.orchestrator import AssistantOrchestrator

router = APIRouter(prefix="/assistant", tags=["assistant"])
logger = logging.getLogger("finmind.assistant")


class ChatRequest(pydantic.BaseModel):
    message: str = pydantic.Field(..., min_length=1, max_length=2000)
    privacy_sensitive: bool = False
    # "voice" when the message is a speech transcript. Voice can never confirm
    # an irreversible action (see AssistantOrchestrator.handle).
    input_mode: str = pydantic.Field("text", pattern="^(text|voice)$")
    # None/omitted: search the web only when a question needs current
    # information. False: never search. True: also search general questions.
    web_search: Optional[bool] = None


class StepResult(pydantic.BaseModel):
    tool: str
    kind: str
    text_lines: list = []
    extra: dict = {}

    class Config:
        orm_mode = True


class PendingAction(pydantic.BaseModel):
    type: str
    last_four: str
    card_id: int


class Citation(pydantic.BaseModel):
    index: int
    title: str
    url: str
    source: Optional[str] = None
    published_date: Optional[str] = None


class Provenance(pydantic.BaseModel):
    # verified_data | ai_explanation | web_verified | unverified_model |
    # local_model | deterministic_fallback | policy | unable_to_verify
    type: str
    label: str
    source: str
    verified: List[str] = []
    citations: List[Citation] = []
    notes: List[str] = []
    search_queries: List[str] = []
    search_provider: Optional[str] = None
    region: Optional[str] = None
    checked_at: str


class ChatResponse(pydantic.BaseModel):
    response: str
    grounded: bool = False
    intent: str = "UNKNOWN"
    intents: list = []
    provider: str = "deterministic"
    refused: bool = False
    actions: list = []
    steps: list = []
    # How the answer was produced: "direct" (tool data, no language model),
    # "llm" (Gemini explanation over tool data), "fallback" (Gemini unavailable,
    # deterministic answer), "privacy" (privacy mode, no cloud call), "policy".
    route: Optional[str] = None
    # FINANCIAL_DATA | FINANCIAL_REASONING | FINANCIAL_ACTION | DOCUMENT_QUERY |
    # CURRENT_GENERAL_INFORMATION | GENERAL_KNOWLEDGE | GREETING_OR_SMALL_TALK | OUT_OF_SCOPE
    route_class: Optional[str] = None
    # Exactly where the answer came from; grounded is true only when this
    # evidence was actually checked.
    provenance: Optional[Provenance] = None
    latency_ms: Optional[int] = None


@router.post("/chat", response_model=ChatResponse)
def chat_with_assistant(
    request: ChatRequest,
    current_user: models.User = Depends(get_current_user),
    db: Session = Depends(database.get_db),
):
    """Authenticated assistant endpoint.

    The user message is resolved to deterministic intents and executed through
    controlled, business-scoped tools. The response is grounded in verified
    tool output; the LLM only provides the natural-language explanation layer
    (when a provider is available and permitted by the privacy policy).
    """
    if not current_user.business_id:
        raise HTTPException(status_code=403, detail="User not associated with a business")

    orchestrator = AssistantOrchestrator(db)
    started = time.perf_counter()
    try:
        result = orchestrator.handle(
            user=current_user,
            message=request.message,
            privacy_sensitive=request.privacy_sensitive,
            input_mode=request.input_mode,
            web_search_mode=request.web_search,
        )
    except Exception:
        logger.exception("assistant request failed")
        raise HTTPException(status_code=500, detail="The assistant could not process this request.")
    result["latency_ms"] = int((time.perf_counter() - started) * 1000)
    logger.info(
        "assistant route=%s class=%s provider=%s provenance=%s latency_ms=%d intents=%s",
        result.get("route"), result.get("route_class"), result.get("provider"),
        (result.get("provenance") or {}).get("type"), result["latency_ms"], result.get("intents"),
    )

    # Normalise steps for the response contract (JSON-safe, compact).
    _BULKY_KEYS = {
        "anomalies", "sources", "breakdown", "merchants", "notifications",
        "tickets", "cards", "accounts", "runway", "evidence",
    }
    safe_steps = []
    for step in result.get("steps", []):
        safe_steps.append({
            "tool": step.get("tool"),
            "kind": step.get("kind"),
            "text_lines": step.get("text_lines", []),
            "data": {
                k: v for k, v in step.items()
                if k not in _BULKY_KEYS and k not in ("tool", "kind", "text_lines")
                and isinstance(v, (str, int, float, bool, type(None)))
            },
        })

    return ChatResponse(
        response=result["response"],
        grounded=result.get("grounded", False),
        intent=result.get("intent", "UNKNOWN"),
        intents=result.get("intents", []),
        provider=result.get("provider", "deterministic"),
        refused=result.get("refused", False),
        actions=result.get("actions", []),
        steps=safe_steps,
        route=result.get("route"),
        route_class=result.get("route_class"),
        provenance=result.get("provenance"),
        latency_ms=result.get("latency_ms"),
    )
