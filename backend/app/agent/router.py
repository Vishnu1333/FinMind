"""Request classification: decide what kind of evidence an answer needs.

Every assistant message is put in exactly one route before any language model
is called. The route decides which sources may answer it:

  FINANCIAL_DATA              FinMind tools only (business-scoped database reads)
  FINANCIAL_REASONING         FinMind tools + an explanation of their results
  FINANCIAL_ACTION            deterministic, confirmed operations (cards, tickets, ...)
  DOCUMENT_QUERY              the user's uploaded documents (retrieval)
  CURRENT_GENERAL_INFORMATION external web search with citations
  GENERAL_KNOWLEDGE           the language model, labelled as unverified
  GREETING_OR_SMALL_TALK      fixed replies
  OUT_OF_SCOPE                a policy reply

Unknown requests are NOT sent to the model unrestricted: they are classified by
the signals below, and anything that is neither a question nor finance-related
gets the out-of-scope reply.
"""

from __future__ import annotations

import re
from typing import List

from . import intents as I

FINANCIAL_DATA = "FINANCIAL_DATA"
FINANCIAL_REASONING = "FINANCIAL_REASONING"
FINANCIAL_ACTION = "FINANCIAL_ACTION"
DOCUMENT_QUERY = "DOCUMENT_QUERY"
CURRENT_GENERAL_INFORMATION = "CURRENT_GENERAL_INFORMATION"
GENERAL_KNOWLEDGE = "GENERAL_KNOWLEDGE"
GREETING_OR_SMALL_TALK = "GREETING_OR_SMALL_TALK"
OUT_OF_SCOPE = "OUT_OF_SCOPE"

ALL_ROUTES = (
    FINANCIAL_DATA, FINANCIAL_REASONING, FINANCIAL_ACTION, DOCUMENT_QUERY,
    CURRENT_GENERAL_INFORMATION, GENERAL_KNOWLEDGE, GREETING_OR_SMALL_TALK, OUT_OF_SCOPE,
)

_DATA_INTENTS = {
    I.ACCOUNT_BALANCE, I.ACCOUNTS_LIST, I.TRANSACTIONS, I.SPENDING_ANALYSIS,
    I.SPENDING_BY_CATEGORY, I.MERCHANT_ANALYSIS, I.CASH_RUNWAY, I.CARDS_LIST,
    I.NOTIFICATIONS_LIST, I.TICKETS_LIST,
}
_REASONING_INTENTS = {I.CASH_FLOW_ANALYSIS, I.FORECAST, I.ANOMALIES}
_ACTION_INTENTS = {
    I.BLOCK_CARD, I.UNBLOCK_CARD, I.CONFIRM, I.CANCEL, I.CREATE_TICKET,
    I.NOTIFICATIONS_MARK_READ,
}
_DOCUMENT_INTENTS = {I.DOCUMENTS_LIST, I.DOCUMENT_SEARCH, I.DOCUMENT_RAG}
_GREETING_INTENTS = {I.GREETING, I.HELP}

_REASONING_WORDS = re.compile(
    r"\b(why|explain|should|recommend|advice|advise|suggest|compare|versus|vs\.?|what if|"
    r"how come|plan|strategy|trend|improve|reduce|analy[sz]e|insight)\b",
    re.IGNORECASE,
)

# The user's own business data ("my", "our", "we") about money.
_OWN = re.compile(r"\b(my|our|we|us|i)\b", re.IGNORECASE)
_FINANCE = re.compile(
    r"\b(balance|balances|account|accounts|spend|spent|spending|expense|expenses|income|revenue|"
    r"sales|profit|loss|cash|cashflow|cash-flow|money|budget|budgets|goal|goals|saving|savings|"
    r"transaction|transactions|payment|payments|payee|payees|invoice|invoices|bill|bills|"
    r"supplier|suppliers|customer|customers|runway|forecast|card|cards|merchant|merchants|"
    r"cost|costs|overdraft|loan|tax|taxes|payroll|salary|salaries)\b",
    re.IGNORECASE,
)

# Moving money is an action FinMind AI does not perform; it is handled by a
# policy reply that points to the Payments screen (with its own checks).
_PAYMENT_ACTION = re.compile(
    r"^\s*(please\s+)?(pay|send|transfer|wire|move|schedule)\b.*\b(rm|myr|\$|\d|to|from|money|payment)\b"
    r"|\b(make|initiate|set up|create)\s+(a\s+)?(payment|transfer)\b",
    re.IGNORECASE,
)
_DOCUMENT_WORDS = re.compile(
    r"\b(uploaded|document|documents|invoice|invoices|receipt|receipts|contract|statement|pdf|"
    r"attachment|file|files)\b",
    re.IGNORECASE,
)

# Facts that change over time or concern recent / future events.
_CURRENT = re.compile(
    r"\b(latest|current|currently|today|tonight|now|right now|this (week|year|month)|"
    r"recent|recently|upcoming|new|newest|news|headline|headlines|announce[sd]?|announcement|"
    r"release|releases|released|releasing|release date|premiere|launch|launching|launched|"
    r"when (is|does|will|did)|schedule|scheduled|fixture|score|scores|who won|winner|"
    r"exchange rate|exchange rates|forex|fx rate|rate of|interest rate|opr|inflation|"
    r"price of|prices|stock|stocks|share price|bitcoin|crypto|gold price|oil price|"
    r"weather|forecast for|election|elected|president|prime minister|minister|ceo of|"
    r"regulation|regulations|regulatory|guideline|guidelines|law|laws|act \d{4}|policy|"
    r"budget \d{4}|sst|gst|tax rate|minimum wage|deadline for|holiday|holidays|"
    r"20[2-9]\d)\b",
    re.IGNORECASE,
)

_SMALL_TALK = re.compile(
    r"^\s*(thanks|thank you|thx|ty|cheers|ok(ay)?|cool|great|nice|awesome|bye|goodbye|"
    r"see you|good (morning|afternoon|evening|night)|how are you|who are you|what can you do|"
    r"what are you)\b[\s\S]{0,40}$",
    re.IGNORECASE,
)

_OUT_OF_SCOPE = re.compile(
    r"\b(poem|poetry|song|lyrics|story|joke|essay|homework|recipe|rap|haiku|"
    r"write (me )?(a |some )?code|python script|hack|hacking|exploit|malware|password of|"
    r"diagnos(e|is)|prescription|dating|horoscope)\b",
    re.IGNORECASE,
)

_QUESTION = re.compile(
    r"\?\s*$|^\s*(what|who|whom|whose|which|when|where|why|how|is|are|was|were|do|does|did|"
    r"can|could|should|would|will|define|explain|describe|tell me|meaning of)\b",
    re.IGNORECASE,
)


def classify(message: str, resolved: List[I.ResolvedIntent]) -> str:
    """Return the route for a message, given the deterministic intents."""
    text = (message or "").strip()
    intents = {r.intent for r in resolved} - {I.UNKNOWN}

    if I.SECURITY_BLOCK in intents:
        return OUT_OF_SCOPE
    if intents & _ACTION_INTENTS:
        return FINANCIAL_ACTION
    if intents & _DOCUMENT_INTENTS:
        return DOCUMENT_QUERY
    if intents & _REASONING_INTENTS:
        return FINANCIAL_REASONING
    if intents & _DATA_INTENTS:
        return FINANCIAL_REASONING if _REASONING_WORDS.search(text) else FINANCIAL_DATA
    if intents and intents <= _GREETING_INTENTS:
        return GREETING_OR_SMALL_TALK

    # No business intent was recognised: classify by signals.
    if _PAYMENT_ACTION.search(text):
        return FINANCIAL_ACTION
    own_finance = bool(_OWN.search(text) and _FINANCE.search(text))
    if own_finance:
        if _DOCUMENT_WORDS.search(text):
            return DOCUMENT_QUERY
        return FINANCIAL_REASONING
    if _SMALL_TALK.search(text):
        return GREETING_OR_SMALL_TALK
    if _OUT_OF_SCOPE.search(text):
        return OUT_OF_SCOPE
    if _CURRENT.search(text):
        return CURRENT_GENERAL_INFORMATION
    if _QUESTION.search(text):
        return GENERAL_KNOWLEDGE
    return OUT_OF_SCOPE


def is_financial(route: str) -> bool:
    return route in (FINANCIAL_DATA, FINANCIAL_REASONING)
