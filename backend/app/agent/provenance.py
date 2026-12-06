"""Where an assistant answer came from, stated precisely.

``grounded`` is True only when the evidence an answer needs was actually
checked: FinMind tool results for business questions, or retrieved web sources
with valid citations for current information. A language-model reply with no
tool execution is never described as coming from the user's data.
"""

from __future__ import annotations

from datetime import datetime, timezone
from typing import Dict, List, Optional

VERIFIED_DATA = "verified_data"            # read directly from the FinMind database
AI_EXPLANATION = "ai_explanation"          # Gemini explaining verified FinMind tool results
WEB_VERIFIED = "web_verified"              # answer built from retrieved web sources, cited
UNVERIFIED_MODEL = "unverified_model"      # Gemini general answer, not independently checked
LOCAL_MODEL = "local_model"                # Ollama on the FinMind server, over verified results
DETERMINISTIC_FALLBACK = "deterministic_fallback"  # Gemini unavailable; tool report shown
POLICY = "policy"                          # a fixed policy / safety reply
UNABLE_TO_VERIFY = "unable_to_verify"      # the needed evidence was not available

LABELS = {
    VERIFIED_DATA: "Directly verified from FinMind database",
    AI_EXPLANATION: "Gemini explanation of verified FinMind data",
    WEB_VERIFIED: "Web-searched with external citations",
    UNVERIFIED_MODEL: "Gemini-generated, not independently verified",
    LOCAL_MODEL: "Ollama local response",
    DETERMINISTIC_FALLBACK: "Deterministic fallback",
    POLICY: "Policy response",
    UNABLE_TO_VERIFY: "Unable to verify",
}

GROUNDED_TYPES = {VERIFIED_DATA, AI_EXPLANATION, WEB_VERIFIED, LOCAL_MODEL, DETERMINISTIC_FALLBACK}

# What a tool's successful result verifies, in plain words.
TOOL_VERIFIES = {
    "get_account_balance": "Account balances",
    "get_accounts": "Accounts",
    "get_account_details": "Accounts",
    "search_transactions": "Transactions",
    "get_anomaly_details": "Unusual transactions (model scores)",
    "get_card_status": "Cards",
    "get_helpdesk_ticket": "Support tickets",
    "get_transactions": "Transactions",
    "analyze_spending": "Spending totals",
    "analyze_spending_by_category": "Spending by category",
    "analyze_merchants": "Spending by merchant",
    "analyze_cash_flow": "Cash flow (income and expenses)",
    "get_cash_runway": "Cash runway",
    "get_forecast": "Cash-flow forecast (model prediction, not history)",
    "get_anomalies": "Unusual transactions (model scores)",
    "list_documents": "Uploaded documents",
    "search_knowledge": "Uploaded documents",
    "get_notifications": "Notifications",
    "mark_notification_read": "Notifications",
    "list_helpdesk_tickets": "Support tickets",
    "create_helpdesk_ticket": "Support tickets",
    "list_cards": "Cards",
    "block_card": "Cards",
}


def now_iso() -> str:
    return datetime.now(timezone.utc).replace(microsecond=0).isoformat()


def verified_items(steps: List[Dict]) -> List[str]:
    """Plain-language list of what successful tool steps verified."""
    out: List[str] = []
    for s in steps or []:
        if s.get("failed") or s.get("tool") == "policy":
            continue
        if s.get("grounded") is False:  # e.g. a document search that found no evidence
            continue
        label = TOOL_VERIFIES.get(s.get("tool") or "")
        if label and label not in out:
            out.append(label)
    return out


def has_tool_evidence(steps: List[Dict]) -> bool:
    return bool(verified_items(steps))


def build(
    type_: str,
    *,
    steps: Optional[List[Dict]] = None,
    citations: Optional[List[Dict]] = None,
    notes: Optional[List[str]] = None,
    search_queries: Optional[List[str]] = None,
    region: Optional[str] = None,
    search_provider: Optional[str] = None,
    verified: Optional[List[str]] = None,
) -> Dict:
    verified = list(verified) if verified is not None else verified_items(steps or [])
    source = {
        VERIFIED_DATA: "FinMind database",
        AI_EXPLANATION: "FinMind database, explained by Gemini",
        WEB_VERIFIED: "External web sources",
        UNVERIFIED_MODEL: "Gemini (model knowledge)",
        LOCAL_MODEL: "FinMind database, explained by a local model",
        DETERMINISTIC_FALLBACK: "FinMind database",
        POLICY: "FinMind policy",
        UNABLE_TO_VERIFY: "None",
    }[type_]
    return {
        "type": type_,
        "label": LABELS[type_],
        "source": source,
        "verified": verified,
        "citations": citations or [],
        "notes": notes or [],
        "search_queries": search_queries or [],
        "search_provider": search_provider,
        "region": region,
        "checked_at": now_iso(),
    }


def is_grounded(prov: Dict) -> bool:
    if prov["type"] == WEB_VERIFIED:
        return bool(prov.get("citations"))
    if prov["type"] in (VERIFIED_DATA, AI_EXPLANATION, LOCAL_MODEL, DETERMINISTIC_FALLBACK):
        return bool(prov.get("verified"))
    return False
