"""Sample data: a signed-in user can add example accounts and history to their
own business for a demo, and remove it again without touching their own data."""

import os
import sys

PROJECT_ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
if PROJECT_ROOT not in sys.path:
    sys.path.insert(0, PROJECT_ROOT)

from fastapi.testclient import TestClient  # noqa: E402

from backend.app import config  # noqa: E402
from backend.app.main import app  # noqa: E402

client = TestClient(app)


def _signup(monkeypatch, email, business):
    monkeypatch.setattr(config, "LOGIN_OTP", False)
    monkeypatch.setattr(config, "DEMO_DATA", False)
    r = client.post("/auth/register", json={"email": email, "password": "Sample-Pass-1", "business_name": business})
    assert r.status_code == 200, r.text
    return {"Authorization": f"Bearer {r.json()['access_token']}"}


def test_add_and_remove_sample_data(monkeypatch):
    h = _signup(monkeypatch, "sample_owner@finmind.com", "Sample Owner Co")
    own = client.post("/accounts", json={"name": "My Cash", "opening_balance": 100}, headers=h)
    assert own.status_code in (200, 201), own.text

    assert client.get("/business/sample-data", headers=h).json()["loaded"] is False
    r = client.post("/business/sample-data", headers=h)
    assert r.status_code == 200, r.text
    body = r.json()
    assert body["loaded"] and body["accounts"] == 2 and body["transactions"] > 200 and body["cards"] == 2
    cards = client.get("/cards", headers=h).json()
    assert sorted(c["last_four"] for c in cards) == ["4821", "9932"]

    names = [a["name"] for a in client.get("/accounts", headers=h).json()]
    assert "My Cash" in names and sum(n.startswith("Sample · ") for n in names) == 2

    # Only once.
    assert client.post("/business/sample-data", headers=h).status_code == 409

    gone = client.delete("/business/sample-data", headers=h)
    assert gone.status_code == 200 and gone.json()["removed"]["accounts"] == 2 and gone.json()["loaded"] is False
    assert gone.json()["removed"]["cards"] == 2
    names = [a["name"] for a in client.get("/accounts", headers=h).json()]
    assert names == ["My Cash"]
    assert client.get("/cards", headers=h).json() == []


def test_older_sample_set_gets_its_cards(monkeypatch):
    """Sample data loaded before cards existed shows "Load" again and only adds the cards."""
    from backend.app import models
    from backend.app.db import SessionLocal

    h = _signup(monkeypatch, "sample_old@finmind.com", "Sample Old Co")
    assert client.post("/business/sample-data", headers=h).status_code == 200
    me = client.get("/auth/me", headers=h).json()
    db = SessionLocal()
    db.query(models.Card).filter(models.Card.business_id == me["business_id"]).delete()
    db.commit()
    db.close()
    status_ = client.get("/business/sample-data", headers=h).json()
    assert status_["loaded"] is False and status_["accounts"] == 2 and status_["cards"] == 0
    again = client.post("/business/sample-data", headers=h).json()
    assert again["loaded"] and again["accounts"] == 2 and again["cards"] == 2


def test_sample_data_stays_in_its_own_business(monkeypatch):
    a = _signup(monkeypatch, "sample_a@finmind.com", "Sample A Co")
    b = _signup(monkeypatch, "sample_b@finmind.com", "Sample B Co")
    assert client.post("/business/sample-data", headers=a).status_code == 200
    assert client.get("/business/sample-data", headers=b).json()["loaded"] is False
    assert client.get("/accounts", headers=b).json() == []
    # B removing "its" sample data leaves A's alone.
    client.delete("/business/sample-data", headers=b)
    assert client.get("/business/sample-data", headers=a).json()["loaded"] is True


def test_sample_data_needs_sign_in():
    assert client.post("/business/sample-data").status_code == 401


def test_model_scores_come_from_the_registry(monkeypatch):
    import json

    h = _signup(monkeypatch, "scores_owner@finmind.com", "Scores Owner Co")
    r = client.get("/predictions/model-scores", headers=h)
    assert r.status_code == 200, r.text
    body = r.json()
    registry = json.load(open(os.path.join(PROJECT_ROOT, "data", "models", "registry.json")))
    selected = next(e for e in registry.values() if e.get("task") == "forecasting" and e.get("selected"))
    assert body["forecast"]["value"] == round(selected["metrics"]["pooled_recursive_30d_scaled"]["r2"], 3)
    assert body["forecast"]["metric"] == "r2" and body["forecast"]["test_size"] == 60
    assert body["anomaly"]["value"] == round(registry["finmind_anomaly"]["metrics"]["roc_auc"], 3)
    assert client.get("/predictions/model-scores").status_code == 401
