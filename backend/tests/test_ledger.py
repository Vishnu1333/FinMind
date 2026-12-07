"""Money tracker: real sign-ups start empty, users add their own accounts and
transactions, balances stay right when entries are back-dated or removed, and
a user can delete their own account and data."""

import os
import sys
from datetime import datetime, timedelta, timezone
from decimal import Decimal

import pytest

PROJECT_ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
if PROJECT_ROOT not in sys.path:
    sys.path.insert(0, PROJECT_ROOT)

from fastapi.testclient import TestClient  # noqa: E402

from backend.app import config, models  # noqa: E402
from backend.app.db import SessionLocal  # noqa: E402
from backend.app.main import app  # noqa: E402

PASSWORD = "Correct-Horse-9"


@pytest.fixture()
def client():
    return TestClient(app)


@pytest.fixture()
def db():
    s = SessionLocal()
    yield s
    s.close()


@pytest.fixture(autouse=True)
def real_signups(monkeypatch):
    monkeypatch.setattr(config, "DEMO_DATA", False)


def _signup(client, business, email):
    r = client.post("/auth/register", json={"email": email, "password": PASSWORD, "business_name": business})
    assert r.status_code in (200, 201), r.text
    return {"Authorization": f"Bearer {r.json()['access_token']}"}


def _balances(client, h):
    r = client.get("/analytics/accounts", headers=h)
    assert r.status_code == 200, r.text
    body = r.json()
    rows = body if isinstance(body, list) else body.get("accounts", body)
    return {a["name"]: Decimal(str(a["balance"])) for a in rows}


def _category(db, name):
    return db.query(models.Category).filter(models.Category.name == name).first().id


def test_real_signup_starts_empty(client, db):
    h = _signup(client, "Empty Start Sdn Bhd", "empty_start@finmind.com")
    assert client.get("/accounts", headers=h).json() == []
    assert client.get("/transactions", headers=h).json() == []
    assert client.get("/cards", headers=h).json() == []
    # Categories exist so the user can label what they record.
    assert _category(db, "Sales") and _category(db, "Rent")


def test_add_accounts_and_transactions_drive_balances(client, db):
    h = _signup(client, "Tracker One", "tracker_one@finmind.com")
    r = client.post("/accounts", json={"name": "Maybank Current", "opening_balance": 1000}, headers=h)
    assert r.status_code == 201, r.text
    acct = r.json()["id"]
    assert _balances(client, h) == {"Maybank Current": Decimal("1000.00")}

    now = datetime.now(timezone.utc)
    sale = client.post("/transactions", headers=h, json={
        "account_id": acct, "amount": 250.5, "type": "credit",
        "category_id": _category(db, "Sales"), "description": "Market stall", "timestamp": now.isoformat(),
    })
    assert sale.status_code == 201, sale.text
    assert sale.json()["category_name"] == "Sales"

    # A back-dated expense must slot in before the sale and still give the right total.
    rent = client.post("/transactions", headers=h, json={
        "account_id": acct, "amount": 400, "type": "debit",
        "category_id": _category(db, "Rent"), "description": "Shop rent",
        "timestamp": (now - timedelta(days=3)).isoformat(),
    })
    assert rent.status_code == 201, rent.text
    assert _balances(client, h) == {"Maybank Current": Decimal("850.50")}

    entries = (
        db.query(models.LedgerEntry)
        .filter(models.LedgerEntry.account_id == acct)
        .order_by(models.LedgerEntry.entry_date)
        .all()
    )
    assert [Decimal(e.running_balance) for e in entries] == [Decimal("600.00"), Decimal("850.50")]

    # The analytics the charts read come from these entries.
    spend = client.get("/analytics/spending", headers=h, params={"start": (now - timedelta(days=30)).isoformat()}).json()
    assert Decimal(str(spend["total"])) == Decimal("400.00")

    # Removing the rent replays the ledger back to opening + sale.
    assert client.delete(f"/transactions/{rent.json()['id']}", headers=h).status_code == 204
    assert _balances(client, h) == {"Maybank Current": Decimal("1250.50")}


def test_validation(client):
    h = _signup(client, "Tracker Two", "tracker_two@finmind.com")
    acct = client.post("/accounts", json={"name": "Cash", "opening_balance": 0}, headers=h).json()["id"]
    dup = client.post("/accounts", json={"name": "cash", "opening_balance": 5}, headers=h)
    assert dup.status_code == 409
    future = (datetime.now(timezone.utc) + timedelta(days=2)).isoformat()
    r = client.post("/transactions", headers=h, json={"account_id": acct, "amount": 10, "type": "debit", "timestamp": future})
    assert r.status_code == 400
    assert client.post("/transactions", headers=h, json={"account_id": acct, "amount": 0, "type": "debit"}).status_code == 422
    assert client.post("/transactions", headers=h, json={"account_id": acct, "amount": 5, "type": "gift"}).status_code == 422
    # A credit card can start below zero.
    card = client.post("/accounts", json={"name": "Credit card", "opening_balance": -320.4}, headers=h)
    assert card.status_code == 201 and card.json()["balance"] == -320.4


def test_businesses_cannot_touch_each_other(client):
    a = _signup(client, "Alpha Tracker", "alpha_tracker@finmind.com")
    b = _signup(client, "Beta Tracker", "beta_tracker@finmind.com")
    acct = client.post("/accounts", json={"name": "Alpha Bank", "opening_balance": 100}, headers=a).json()["id"]
    tx = client.post("/transactions", headers=a, json={"account_id": acct, "amount": 20, "type": "debit"}).json()["id"]
    assert client.post("/transactions", headers=b, json={"account_id": acct, "amount": 5, "type": "debit"}).status_code == 404
    assert client.delete(f"/transactions/{tx}", headers=b).status_code == 404
    assert client.delete(f"/accounts/{acct}", headers=b).status_code == 404
    assert _balances(client, a) == {"Alpha Bank": Decimal("80.00")}


def test_delete_my_account_removes_everything(client, db):
    h = _signup(client, "Leaving Soon", "leaving_soon@finmind.com")
    acct = client.post("/accounts", json={"name": "Wallet", "opening_balance": 50}, headers=h).json()["id"]
    client.post("/transactions", headers=h, json={"account_id": acct, "amount": 5, "type": "debit"})
    business_id = db.query(models.User).filter_by(email="leaving_soon@finmind.com").one().business_id

    assert client.post("/auth/delete-account", headers=h, json={"password": "wrong"}).status_code == 401
    assert client.post("/auth/delete-account", headers=h, json={"password": PASSWORD}).status_code == 204

    db.expire_all()
    assert db.query(models.User).filter_by(email="leaving_soon@finmind.com").count() == 0
    assert db.get(models.Business, business_id) is None
    assert db.query(models.Account).filter_by(business_id=business_id).count() == 0
    assert db.query(models.Notification).filter_by(business_id=business_id).count() == 0
    assert db.query(models.Transaction).filter(models.Transaction.account_id == acct).count() == 0
    # The old token no longer works, and the email can sign up again.
    assert client.get("/accounts", headers=h).status_code == 401
    _signup(client, "Leaving Soon", "leaving_soon@finmind.com")


def test_demo_data_still_available_when_switched_on(client, monkeypatch):
    monkeypatch.setattr(config, "DEMO_DATA", True)
    h = _signup(client, "Demo Switch", "demo_switch@finmind.com")
    assert len(client.get("/accounts", headers=h).json()) == 2


def test_unlabelled_spending_counts_as_other(client):
    h = _signup(client, "Tracker Three", "tracker_three@finmind.com")
    acct = client.post("/accounts", json={"name": "Cash", "opening_balance": 300}, headers=h).json()["id"]
    r = client.post("/transactions", headers=h, json={"account_id": acct, "amount": 42, "type": "debit"})
    assert r.status_code == 201 and r.json()["category_name"] == "Other"
    spend = client.get("/analytics/spending", headers=h).json()
    assert [(b["category_name"], Decimal(str(b["amount"]))) for b in spend["breakdown"]] == [("Other", Decimal("42.00"))]
