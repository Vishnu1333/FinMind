"""Everyday banking: transfers, payees, scheduled payments, budgets, goals,
card controls, statements and recurring-bill detection."""

import os
import sys
from datetime import date, datetime, timedelta, timezone
from decimal import Decimal

import pytest

PROJECT_ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
if PROJECT_ROOT not in sys.path:
    sys.path.insert(0, PROJECT_ROOT)

from fastapi.testclient import TestClient  # noqa: E402

from backend.app import models  # noqa: E402
from backend.app.auth_utils import hash_password  # noqa: E402
from backend.app.db import SessionLocal  # noqa: E402
from backend.app.dependencies import get_current_user  # noqa: E402
from backend.app.main import app  # noqa: E402
from backend.app.services import banking_service as bank  # noqa: E402

PASSWORD = "Correct-Horse-9"


@pytest.fixture()
def db():
    s = SessionLocal()
    yield s
    s.close()


def _setup(db, name, email):
    b = models.Business(name=name)
    db.add(b)
    db.flush()
    u = models.User(email=email, hashed_password=hash_password(PASSWORD), business_id=b.id)
    db.add(u)
    db.flush()
    op = models.Account(user_id=u.id, business_id=b.id, name="Operating Account", balance=Decimal("20000.00"))
    sv = models.Account(user_id=u.id, business_id=b.id, name="Business Savings", balance=Decimal("5000.00"))
    db.add_all([op, sv])
    db.flush()
    card = models.Card(business_id=b.id, last_four="4821", status="active")
    db.add(card)
    db.commit()
    for o in (u, op, sv, card):
        db.refresh(o)
    return {"user": u, "op": op, "sv": sv, "card": card}


@pytest.fixture()
def env(db):
    return _setup(db, "Alpha Trading", "alpha_bank@finmind.com"), _setup(db, "Beta Supplies", "beta_bank@finmind.com")


@pytest.fixture()
def client(env):
    state = {"user": env[0]["user"]}
    app.dependency_overrides[get_current_user] = lambda: state["user"]
    c = TestClient(app)
    c.state = state
    yield c
    app.dependency_overrides.pop(get_current_user, None)


def _bal(db, acct_id):
    db.expire_all()
    return Decimal(db.get(models.Account, acct_id).balance)


def _payee(client, **kw):
    body = {"name": "Metro Wholesale", "bank": "Maybank", "account_number": "5140 1234 5678", **kw}
    r = client.post("/banking/payees", json=body)
    assert r.status_code == 201, r.text
    return r.json()


# ---------------------------------------------------------------- transfers

def test_internal_transfer_moves_money_and_writes_ledger(client, env, db):
    a = env[0]
    r = client.post("/banking/transfers", json={"from_account_id": a["op"].id, "to_account_id": a["sv"].id,
                                                "amount": "1250.50", "reference": "Tax reserve"})
    assert r.status_code == 201, r.text
    assert r.json()["from_balance"] == 18749.50 and r.json()["to_balance"] == 6250.50
    assert _bal(db, a["op"].id) == Decimal("18749.50")
    assert _bal(db, a["sv"].id) == Decimal("6250.50")
    txs = db.query(models.Transaction).filter(models.Transaction.account_id.in_([a["op"].id, a["sv"].id])).all()
    assert sorted(t.type for t in txs) == ["credit", "debit"]
    assert all("Tax reserve" in t.description for t in txs)
    ledger = {le.account_id: le.running_balance for le in db.query(models.LedgerEntry).all()}
    assert ledger[a["op"].id] == Decimal("18749.50") and ledger[a["sv"].id] == Decimal("6250.50")


def test_transfer_never_overdraws(client, env, db):
    a = env[0]
    r = client.post("/banking/transfers", json={"from_account_id": a["sv"].id, "to_account_id": a["op"].id, "amount": "5000.01"})
    assert r.status_code == 409 and "Not enough money" in r.json()["detail"]
    assert _bal(db, a["sv"].id) == Decimal("5000.00")
    assert db.query(models.Transaction).count() == 0


def test_transfer_rejects_bad_input(client, env):
    a = env[0]
    same = client.post("/banking/transfers", json={"from_account_id": a["op"].id, "to_account_id": a["op"].id, "amount": "10"})
    assert same.status_code == 400
    zero = client.post("/banking/transfers", json={"from_account_id": a["op"].id, "to_account_id": a["sv"].id, "amount": "0"})
    assert zero.status_code == 422
    both = client.post("/banking/transfers", json={"from_account_id": a["op"].id, "amount": "10"})
    assert both.status_code == 400


def test_cannot_touch_another_business_account(client, env, db):
    a, b = env
    r = client.post("/banking/transfers", json={"from_account_id": b["op"].id, "to_account_id": a["op"].id, "amount": "100"})
    assert r.status_code == 404
    r = client.post("/banking/transfers", json={"from_account_id": a["op"].id, "to_account_id": b["op"].id, "amount": "100"})
    assert r.status_code == 404
    assert _bal(db, b["op"].id) == Decimal("20000.00")


# ------------------------------------------------------------------ payees

def test_payee_validation_masking_and_duplicates(client):
    bad = client.post("/banking/payees", json={"name": "X Co", "bank": "CIMB", "account_number": "12ab"})
    assert bad.status_code == 422
    p = _payee(client)
    assert p["account_masked"] == "····5678" and "account_number" not in p
    dup = client.post("/banking/payees", json={"name": "Again", "bank": "Maybank", "account_number": "514012345678"})
    assert dup.status_code == 409


def test_payee_payment_debits_and_notifies(client, env, db):
    a = env[0]
    p = _payee(client)
    r = client.post("/banking/transfers", json={"from_account_id": a["op"].id, "payee_id": p["id"], "amount": "800",
                                                "reference": "INV-2026-0412"})
    assert r.status_code == 201, r.text
    assert _bal(db, a["op"].id) == Decimal("19200.00")
    tx = db.query(models.Transaction).one()
    assert tx.type == "debit" and tx.merchant == "Metro Wholesale"
    assert db.query(models.Notification).filter(models.Notification.title == "Payment sent").count() == 1


def test_large_payee_payment_needs_password(client, env, db):
    a = env[0]
    p = _payee(client)
    body = {"from_account_id": a["op"].id, "payee_id": p["id"], "amount": "10000"}
    assert client.post("/banking/transfers", json=body).status_code == 403
    assert client.post("/banking/transfers", json={**body, "password": "wrong"}).status_code == 403
    assert _bal(db, a["op"].id) == Decimal("20000.00")
    ok = client.post("/banking/transfers", json={**body, "password": PASSWORD})
    assert ok.status_code == 201
    assert _bal(db, a["op"].id) == Decimal("10000.00")


def test_daily_payee_limit(client, env, db, monkeypatch):
    a = env[0]
    monkeypatch.setattr(bank, "DAILY_PAYEE_LIMIT", Decimal("1000"))
    p = _payee(client)
    assert client.post("/banking/transfers", json={"from_account_id": a["op"].id, "payee_id": p["id"], "amount": "700"}).status_code == 201
    r = client.post("/banking/transfers", json={"from_account_id": a["op"].id, "payee_id": p["id"], "amount": "400"})
    assert r.status_code == 409 and "daily limit" in r.json()["detail"]
    assert client.get("/banking/limits").json()["remaining_today"] == 300.0


def test_cannot_pay_another_business_payee(client, env):
    a = env[0]
    p = _payee(client)
    client.state["user"] = env[1]["user"]
    r = client.post("/banking/transfers", json={"from_account_id": env[1]["op"].id, "payee_id": p["id"], "amount": "10"})
    assert r.status_code == 404
    assert client.get("/banking/payees").json() == []


# -------------------------------------------------------- scheduled payments

def test_add_period_clamps_month_end():
    assert bank.add_period(date(2026, 1, 31), "monthly") == date(2026, 2, 28)
    assert bank.add_period(date(2026, 12, 15), "monthly") == date(2027, 1, 15)
    assert bank.add_period(date(2026, 3, 1), "weekly") == date(2026, 3, 8)
    assert bank.add_period(date(2026, 3, 1), "once") is None


def test_scheduled_payments_run_when_due(client, env, db):
    a = env[0]
    today = date.today()
    monthly = client.post("/banking/scheduled", json={"from_account_id": a["op"].id, "to_account_id": a["sv"].id,
                                                      "amount": "300", "frequency": "monthly", "start_date": today.isoformat()})
    once = client.post("/banking/scheduled", json={"from_account_id": a["op"].id, "to_account_id": a["sv"].id,
                                                   "amount": "200", "frequency": "once", "start_date": today.isoformat()})
    later = client.post("/banking/scheduled", json={"from_account_id": a["op"].id, "to_account_id": a["sv"].id, "amount": "50",
                                                    "frequency": "once", "start_date": (today + timedelta(days=3)).isoformat()})
    assert monthly.status_code == once.status_code == later.status_code == 201
    run = client.post("/banking/scheduled/run-due").json()["processed"]
    assert sorted(p["ok"] for p in run) == [True, True] and len(run) == 2
    assert _bal(db, a["op"].id) == Decimal("19500.00")
    rows = {s["id"]: s for s in client.get("/banking/scheduled").json()}
    assert rows[monthly.json()["id"]]["next_date"] == bank.add_period(today, "monthly").isoformat()
    assert rows[once.json()["id"]]["status"] == "completed"
    assert rows[later.json()["id"]]["status"] == "active" and rows[later.json()["id"]]["runs"] == 0
    # running again the same day does nothing more
    assert client.post("/banking/scheduled/run-due").json()["processed"] == []


def test_scheduled_payment_fails_cleanly_without_funds(client, env, db):
    a = env[0]
    s = client.post("/banking/scheduled", json={"from_account_id": a["sv"].id, "to_account_id": a["op"].id, "amount": "9000",
                                                "frequency": "once", "start_date": date.today().isoformat()}).json()
    run = client.post("/banking/scheduled/run-due").json()["processed"]
    assert run[0]["ok"] is False
    row = [x for x in client.get("/banking/scheduled").json() if x["id"] == s["id"]][0]
    assert row["status"] == "failed" and "Not enough money" in row["last_error"]
    assert _bal(db, a["sv"].id) == Decimal("5000.00")
    assert db.query(models.Notification).filter(models.Notification.title == "Scheduled payment failed").count() == 1


def test_scheduled_validation_and_cancel(client, env):
    a = env[0]
    past = client.post("/banking/scheduled", json={"from_account_id": a["op"].id, "to_account_id": a["sv"].id, "amount": "10",
                                                   "start_date": (date.today() - timedelta(days=1)).isoformat()})
    assert past.status_code == 400
    s = client.post("/banking/scheduled", json={"from_account_id": a["op"].id, "to_account_id": a["sv"].id, "amount": "10",
                                                "frequency": "weekly", "start_date": (date.today() + timedelta(days=1)).isoformat()}).json()
    assert client.post(f"/banking/scheduled/{s['id']}/cancel").json()["status"] == "cancelled"
    client.state["user"] = env[1]["user"]
    assert client.post(f"/banking/scheduled/{s['id']}/cancel").status_code == 404


# ------------------------------------------------------------------ budgets

def _spend(db, acct, amount, category, merchant="Shop", when=None):
    cat = db.query(models.Category).filter(models.Category.name == category).first() or models.Category(name=category)
    db.add(cat)
    db.flush()
    db.add(models.Transaction(account_id=acct.id, amount=Decimal(amount), description=merchant, merchant=merchant,
                              timestamp=when or datetime.now(timezone.utc), type="debit", category_id=cat.id))
    db.commit()
    return cat


def test_budgets_track_this_months_spending(client, env, db):
    a = env[0]
    cat = _spend(db, a["op"], "600", "Marketing")
    _spend(db, a["op"], "999", "Marketing", when=datetime.now(timezone.utc) - timedelta(days=40))  # last month
    _spend(db, env[1]["op"], "777", "Marketing")  # other business
    assert client.put(f"/banking/budgets/{cat.id}", json={"monthly_limit": "500"}).status_code == 200
    data = client.get("/banking/budgets").json()
    row = [b for b in data["budgets"] if b["category"] == "Marketing"][0]
    assert row["spent"] == 600.0 and row["limit"] == 500.0 and row["status"] == "over"
    assert not any(b["category"] in ("Sales", "Transfer") for b in data["budgets"])
    assert client.delete(f"/banking/budgets/{cat.id}").json()["deleted"] == 1


# ------------------------------------------------------------ savings goals

def test_goal_contribution_moves_money_and_respects_earmarks(client, env, db):
    a = env[0]
    g = client.post("/banking/goals", json={"name": "New delivery van", "target_amount": "30000", "account_id": a["sv"].id,
                                            "target_date": (date.today() + timedelta(days=200)).isoformat()}).json()
    r = client.post(f"/banking/goals/{g['id']}/contribute", json={"amount": "2000", "from_account_id": a["op"].id})
    assert r.status_code == 200 and r.json()["saved_amount"] == 2000.0
    assert _bal(db, a["sv"].id) == Decimal("7000.00") and _bal(db, a["op"].id) == Decimal("18000.00")
    # only 5,000 of the savings account is still free
    too_much = client.post(f"/banking/goals/{g['id']}/contribute", json={"amount": "5000.01"})
    assert too_much.status_code == 409
    rel = client.post(f"/banking/goals/{g['id']}/release", json={"amount": "500"}).json()
    assert rel["saved_amount"] == 1500.0 and rel["monthly_needed"] > 0
    assert client.post(f"/banking/goals/{g['id']}/release", json={"amount": "9999"}).status_code == 409


# ------------------------------------------------------------ card controls

def test_card_freeze_and_controls(client, env, db):
    a = env[0]
    ctl = client.get("/banking/cards/controls").json()
    assert ctl[0]["frozen"] is False and ctl[0]["daily_limit"] == 5000.0
    r = client.put(f"/banking/cards/{a['card'].id}/controls", json={"frozen": True, "online_payments": False, "daily_limit": "1500"})
    assert r.status_code == 200
    assert r.json()["frozen"] is True and r.json()["online_payments"] is False and r.json()["daily_limit"] == 1500.0
    assert db.query(models.Notification).filter(models.Notification.title == "Card frozen").count() == 1
    assert client.put(f"/banking/cards/{a['card'].id}/controls", json={"daily_limit": "999999"}).status_code == 422
    client.state["user"] = env[1]["user"]
    assert client.put(f"/banking/cards/{a['card'].id}/controls", json={"frozen": False}).status_code == 404


def test_blocked_card_controls_are_locked(client, env, db):
    a = env[0]
    a["card"].status = "blocked"
    db.merge(a["card"])
    db.commit()
    assert client.put(f"/banking/cards/{a['card'].id}/controls", json={"frozen": False}).status_code == 409


# --------------------------------------------------------------- statements

def test_statement_csv(client, env, db):
    a = env[0]
    p = _payee(client, name="=HYPERLINK(evil)")
    client.post("/banking/transfers", json={"from_account_id": a["op"].id, "payee_id": p["id"], "amount": "100"})
    client.post("/banking/transfers", json={"from_account_id": a["op"].id, "to_account_id": a["sv"].id, "amount": "50"})
    r = client.get(f"/banking/statements/{a['op'].id}.csv")
    assert r.status_code == 200 and r.headers["content-type"].startswith("text/csv")
    body = r.text
    assert "Balance (RM)" in body and "19900.00" in body and "19850.00" in body
    assert "'=HYPERLINK(evil)" in body  # formula neutralised
    assert "Total money out,,,,,150.00" in body
    client.state["user"] = env[1]["user"]
    assert client.get(f"/banking/statements/{a['op'].id}.csv").status_code == 404


# ----------------------------------------------------------- recurring bills

def test_recurring_bills_detected_from_real_history(client, env, db):
    a = env[0]
    now = datetime.now(timezone.utc)
    for i in range(4):
        _spend(db, a["op"], "350.00", "Utilities", merchant="Tenaga Nasional", when=now - timedelta(days=30 * i + 2))
    for d, amt in [(3, "20"), (50, "900"), (70, "45")]:
        _spend(db, a["op"], amt, "Supplies", merchant="OfficeHub", when=now - timedelta(days=d))
    data = client.get("/banking/recurring").json()
    names = [i["merchant"] for i in data["items"]]
    assert names == ["Tenaga Nasional"]
    item = data["items"][0]
    assert item["cadence"] == "monthly" and item["average_amount"] == 350.0 and item["occurrences"] == 4
    client.state["user"] = env[1]["user"]
    assert client.get("/banking/recurring").json()["items"] == []
