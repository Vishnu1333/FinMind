"""Public pages the App Store listing links to: the privacy policy and a
support page. No sign-in is needed, and the pages hold no user data."""

import html
import os

from fastapi import APIRouter
from fastapi.responses import HTMLResponse

router = APIRouter(tags=["legal"])

_STYLE = """
body{font:16px/1.55 -apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;max-width:720px;margin:40px auto;padding:0 20px;color:#1d1d1f}
h1{font-size:30px;margin-bottom:4px}h2{font-size:20px;margin-top:32px}p.meta{color:#6e6e73;margin-top:0}
@media (prefers-color-scheme:dark){body{background:#000;color:#f5f5f7}p.meta{color:#a1a1a6}a{color:#2997ff}}
"""


def _contact() -> str:
    email = os.getenv("SUPPORT_EMAIL", "").strip()
    if email:
        safe = html.escape(email)
        return f'<a href="mailto:{safe}">{safe}</a>'
    return "the support address on FinMind's App Store page"


def _page(title: str, body: str) -> HTMLResponse:
    return HTMLResponse(
        f'<!DOCTYPE html><html lang="en"><head><meta charset="utf-8">'
        f'<meta name="viewport" content="width=device-width,initial-scale=1">'
        f"<title>{title} · FinMind</title><style>{_STYLE}</style></head><body>{body}</body></html>"
    )


@router.get("/privacy", response_class=HTMLResponse, include_in_schema=False)
def privacy_policy() -> HTMLResponse:
    updated = html.escape(os.getenv("PRIVACY_POLICY_UPDATED", "7 December 2026"))
    return _page("Privacy policy", f"""
<h1>FinMind privacy policy</h1>
<p class="meta">Last updated {updated}</p>
<p>FinMind is a money tracker for small businesses. You record your accounts and the money that goes in and out, and FinMind keeps the totals, charts, budgets and forecasts. FinMind is not a bank. It does not connect to your bank and never moves money.</p>

<h2>What we keep</h2>
<ul>
<li><b>Your sign-in:</b> your email address and your business name. Your password is stored only as a one-way hash.</li>
<li><b>What you record:</b> accounts, balances, money in and out, categories, budgets, goals, bills and payees you enter, and documents you upload.</li>
<li><b>Assistant conversations:</b> the questions you ask FinMind AI, so it can answer follow-ups.</li>
<li><b>Basic server logs:</b> the time, address and outcome of requests, kept to run and secure the service. Request bodies are not logged.</li>
</ul>
<p>We do not use advertising, trackers or analytics SDKs, and we do not sell or share your data for advertising.</p>

<h2>FinMind AI</h2>
<p>To answer a question, the FinMind server may send the question and the relevant figures to Google's Gemini service. With <b>Private mode</b> turned on in the Assistant, the answer is made on the FinMind server only and nothing goes to a cloud AI. Web search is only used for general questions, never with your business records, and never in Private mode.</p>

<h2>Where it is stored</h2>
<p>Your data is stored in FinMind's database and sent over encrypted connections (HTTPS). On your phone, the app keeps only your sign-in tokens, in the system's secure storage.</p>

<h2>Deleting your data</h2>
<p>In the app, open <b>More → Delete account</b> and confirm with your password. This permanently deletes your business, accounts, everything you recorded, budgets, goals, documents and assistant history. It cannot be undone.</p>

<h2>Children</h2>
<p>FinMind is meant for businesses and is not directed at children.</p>

<h2>Contact</h2>
<p>Questions about privacy: {_contact()}.</p>
""")


@router.get("/support", response_class=HTMLResponse, include_in_schema=False)
def support_page() -> HTMLResponse:
    return _page("Support", f"""
<h1>FinMind support</h1>
<p>FinMind helps you track the money your business records: add your accounts, record money in and out, and see balances, charts, budgets and forecasts.</p>
<h2>Common questions</h2>
<p><b>Does FinMind connect to my bank?</b> No. You record what happens, and FinMind keeps the totals. It never moves money.</p>
<p><b>How do I fix a wrong entry?</b> Open Transactions, tap the entry and choose Delete transaction, then record it again.</p>
<p><b>How do I delete my account?</b> More → Delete account, then confirm with your password.</p>
<h2>Contact</h2>
<p>Write to {_contact()}.</p>
<p><a href="/privacy">Privacy policy</a></p>
""")
