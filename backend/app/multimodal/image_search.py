"""Search with Photo.

    photo → validation → OCR / visual understanding (vision provider)
          → structured fields → query terms
          → business-scoped retrieval over the business's own documents
          → ranking → evidence validation → results

Method: text-based. The photo is read into fields (invoice number, supplier,
amounts, dates) and those are matched against the text of the business's
uploaded documents (exact identifier/amount matches plus PostgreSQL full-text
search on names). No image embeddings are used: none is configured, and the
existing document embeddings are content hashes with no semantic meaning, so
presenting vector similarity here would be misleading.

Only documents whose ``business_id`` equals the authenticated user's business
are ever queried, and every returned chunk passes the evidence validator.
"""
from __future__ import annotations

import re
from typing import Any, Dict, List, Optional, Tuple

from sqlalchemy import or_
from sqlalchemy.orm import Session

from ..documents.retrieval.evidence_validator import EvidenceValidator
from ..models.document_models import Document, DocumentChunk
from .providers import VisionResult, _money

METHOD = "ocr_text"
METHOD_LABEL = (
    "Text-based search: FinMind read the text in your photo and matched it against the text of your own "
    "uploaded documents. It does not compare pictures (no image-embedding model is configured)."
)

ID_FIELDS = ("invoice_number", "receipt_number", "reference", "document_number", "po_number")
NAME_FIELDS = ("supplier", "merchant", "vendor", "issuer", "bill_to")
AMOUNT_FIELDS = ("total", "subtotal", "tax", "amount", "total_paid", "closing_balance")
DATE_FIELDS = ("invoice_date", "due_date", "purchase_date", "date", "statement_period")
_STOP = {"sdn", "bhd", "ltd", "the", "and", "company", "enterprise", "plc", "inc", "llc", "co"}


def _fields(result: VisionResult) -> Dict[str, str]:
    return {str(f["name"]).lower(): str(f.get("value") or "").strip() for f in result.fields if f.get("value")}


def build_terms(result: VisionResult) -> Dict[str, List[str]]:
    f = _fields(result)
    ids = [f[k] for k in ID_FIELDS if f.get(k)]
    names = [f[k] for k in NAME_FIELDS if f.get(k)]
    amounts: List[str] = []
    for k in AMOUNT_FIELDS:
        m = _money(f.get(k))
        if m is not None and m != 0:
            amounts.append(f"{abs(m):.2f}")
            if abs(m) >= 1000:
                amounts.append(f"{abs(m):,.2f}")
    dates = [f[k] for k in DATE_FIELDS if f.get(k)]
    dedup = lambda xs: list(dict.fromkeys(x for x in xs if len(x) >= 2))  # noqa: E731
    return {"ids": dedup(ids), "names": dedup(names), "amounts": dedup(amounts), "dates": dedup(dates)}


def _name_tokens(names: List[str]) -> List[str]:
    toks: List[str] = []
    for n in names:
        toks += [t for t in re.findall(r"[A-Za-z]{3,}", n) if t.lower() not in _STOP]
    return list(dict.fromkeys(t.lower() for t in toks))


def _snippet(text: str, needle: str, width: int = 110) -> str:
    i = text.lower().find(needle.lower())
    if i < 0:
        return text[:width * 2].strip()
    start = max(0, i - width)
    end = min(len(text), i + len(needle) + width)
    return ("…" if start else "") + text[start:end].strip() + ("…" if end < len(text) else "")


def search_documents(db: Session, business_id: int, result: VisionResult, limit: int = 8) -> Dict[str, Any]:
    terms = build_terms(result)
    tokens = _name_tokens(terms["names"])
    if not (terms["ids"] or terms["amounts"] or tokens):
        return {"terms": terms, "results": [], "method": METHOD, "method_label": METHOD_LABEL,
                "message": "FinMind couldn't read an invoice number, amount or name from this photo to search with."}

    likes = [DocumentChunk.text.ilike(f"%{t}%") for t in terms["ids"] + terms["amounts"]]
    likes += [DocumentChunk.text.ilike(f"%{t}%") for t in tokens]
    likes += [Document.filename.ilike(f"%{t}%") for t in terms["ids"]]
    rows: List[Tuple[DocumentChunk, Document]] = (
        db.query(DocumentChunk, Document)
        .join(Document, Document.id == DocumentChunk.document_id)
        .filter(Document.business_id == business_id)  # business isolation
        .filter(or_(*likes))
        .limit(400)
        .all()
    )

    scored: Dict[int, Dict[str, Any]] = {}
    for chunk, doc in rows:
        text = chunk.text or ""
        low = text.lower()
        matched: List[Tuple[str, str]] = []
        score = 0.0
        for t in terms["ids"]:
            if t.lower() in low or t.lower() in (doc.filename or "").lower():
                matched.append(("identifier", t)); score += 6
        for t in terms["amounts"]:
            if re.search(rf"(?<![\d.]){re.escape(t)}(?!\d)", text):
                matched.append(("amount", t)); score += 3
        hit_tokens = [t for t in tokens if re.search(rf"\b{re.escape(t)}\b", low)]
        if hit_tokens:
            matched.append(("name", " ".join(hit_tokens)))
            score += 2 * len(hit_tokens) / max(1, len(tokens)) * 2
        for d in terms["dates"]:
            if d.lower() in low:
                matched.append(("date", d)); score += 1
        if score <= 0:
            continue
        best = scored.get(doc.id)
        if best is None or score > best["score"]:
            needle = next((v for k, v in matched if k in ("identifier", "amount")), matched[0][1].split(" ")[0])
            scored[doc.id] = {
                "document_id": doc.id,
                "filename": doc.filename,
                "document_type": doc.document_type,
                "uploaded_at": doc.uploaded_at.isoformat() if doc.uploaded_at else None,
                "chunk_id": chunk.id,
                "score": round(score, 2),
                "matched": [{"kind": k, "value": v} for k, v in matched],
                "snippet": _snippet(text, needle),
            }

    results: List[Dict[str, Any]] = []
    for r in sorted(scored.values(), key=lambda x: -x["score"]):
        try:
            EvidenceValidator.validate(db, chunk_id=r["chunk_id"], business_id=business_id)
        except Exception:
            continue  # never return evidence that fails validation
        kinds = {m["kind"] for m in r["matched"]}
        r["strength"] = "strong" if "identifier" in kinds or {"amount", "name"} <= kinds else "partial"
        results.append(r)
        if len(results) >= limit:
            break
    return {
        "terms": terms,
        "results": results,
        "method": METHOD,
        "method_label": METHOD_LABEL,
        "message": None if results else "No document in your workspace matches the details read from this photo.",
    }
