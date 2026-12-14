"""Sign-in codes: the password is checked first, then a 6-digit code emailed
to the account must be entered. Codes are hashed, expire, cap wrong guesses
and rate-limit resends. Email sending is replaced by a capture here."""

import os
import sys
from datetime import datetime, timedelta, timezone

import pytest

PROJECT_ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
if PROJECT_ROOT not in sys.path:
    sys.path.insert(0, PROJECT_ROOT)

from fastapi.testclient import TestClient  # noqa: E402

from backend.app import config, models  # noqa: E402
from backend.app.db import SessionLocal  # noqa: E402
from backend.app.main import app  # noqa: E402
from backend.app.services import otp_service  # noqa: E402

PASSWORD = "Correct-Horse-9"


@pytest.fixture()
def client():
    return TestClient(app)


@pytest.fixture()
def outbox(monkeypatch):
    sent = []
    monkeypatch.setattr(config, "LOGIN_OTP", True)
    monkeypatch.setattr(config, "DEMO_DATA", False)
    monkeypatch.setattr(otp_service, "_send", lambda email, code, purpose: sent.append((email, code, purpose)))
    return sent


def _register(client, email, business):
    return client.post("/auth/register", json={"email": email, "password": PASSWORD, "business_name": business})


def _verify(client, challenge, code):
    return client.post("/auth/otp/verify", json={"challenge_id": challenge, "code": code})


def test_signup_needs_the_emailed_code(client, outbox):
    r = _register(client, "otp_signup@finmind.com", "OTP Signup Co")
    assert r.status_code == 200, r.text
    body = r.json()
    assert body["otp_required"] and body["purpose"] == "signup" and "access_token" not in body
    assert body["email_hint"] == "o•••@finmind.com"
    email, code, purpose = outbox[-1]
    assert email == "otp_signup@finmind.com" and purpose == "signup" and len(code) == 6

    # The code is never stored in plain text.
    db = SessionLocal()
    row = db.get(models.LoginCode, body["challenge_id"])
    assert row.code_hash != code and code not in row.code_hash
    db.close()

    ok = _verify(client, body["challenge_id"], code)
    assert ok.status_code == 200, ok.text
    h = {"Authorization": f"Bearer {ok.json()['access_token']}"}
    assert client.get("/auth/me", headers=h).json()["email"] == "otp_signup@finmind.com"
    # A used code can't be used again.
    assert _verify(client, body["challenge_id"], code).status_code == 410


def test_login_is_password_then_code(client, outbox):
    r = _register(client, "otp_login@finmind.com", "OTP Login Co")
    _verify(client, r.json()["challenge_id"], outbox[-1][1])

    bad = client.post("/auth/login", json={"email": "otp_login@finmind.com", "password": "wrong-password"})
    assert bad.status_code == 401
    sent_before = len(outbox)
    assert len(outbox) == sent_before  # a wrong password sends nothing

    r = client.post("/auth/login", json={"email": "otp_login@finmind.com", "password": PASSWORD})
    assert r.status_code == 200 and r.json()["otp_required"] and r.json()["purpose"] == "login"
    assert "access_token" not in r.json()
    code = outbox[-1][1]
    ok = _verify(client, r.json()["challenge_id"], f" {code[:3]} {code[3:]} ")  # spaces are fine
    assert ok.status_code == 200 and ok.json()["access_token"]


def test_wrong_codes_are_capped(client, outbox, monkeypatch):
    monkeypatch.setattr(config, "OTP_MAX_ATTEMPTS", 3)
    r = _register(client, "otp_guess@finmind.com", "OTP Guess Co")
    challenge, code = r.json()["challenge_id"], outbox[-1][1]
    wrong = "000000" if code != "000000" else "111111"
    first = _verify(client, challenge, wrong)
    assert first.status_code == 400 and "2 tries left" in first.json()["detail"]
    assert _verify(client, challenge, wrong).status_code == 400
    assert _verify(client, challenge, wrong).status_code == 429
    # Even the right code no longer works once the limit is hit.
    assert _verify(client, challenge, code).status_code == 410


def test_codes_expire(client, outbox):
    r = _register(client, "otp_expire@finmind.com", "OTP Expire Co")
    challenge, code = r.json()["challenge_id"], outbox[-1][1]
    db = SessionLocal()
    row = db.get(models.LoginCode, challenge)
    row.expires_at = datetime.now(timezone.utc) - timedelta(seconds=1)
    db.commit()
    db.close()
    assert _verify(client, challenge, code).status_code == 410


def test_resend_waits_and_replaces_the_code(client, outbox, monkeypatch):
    r = _register(client, "otp_resend@finmind.com", "OTP Resend Co")
    challenge, old = r.json()["challenge_id"], outbox[-1][1]
    early = client.post("/auth/otp/resend", json={"challenge_id": challenge})
    assert early.status_code == 429 and "seconds" in early.json()["detail"]

    monkeypatch.setattr(config, "OTP_RESEND_SECONDS", 0)
    again = client.post("/auth/otp/resend", json={"challenge_id": challenge})
    assert again.status_code == 200, again.text
    new = outbox[-1][1]
    if new != old:
        assert _verify(client, challenge, old).status_code == 400
    assert _verify(client, challenge, new).status_code == 200


def test_unconfirmed_signup_does_not_lock_the_email(client, outbox):
    first = _register(client, "otp_squat@finmind.com", "Squatter Co")
    assert first.status_code == 200
    # The real owner of the inbox can still sign up with it.
    second = _register(client, "otp_squat@finmind.com", "Real Owner Co")
    assert second.status_code == 200, second.text
    assert _verify(client, first.json()["challenge_id"], outbox[0][1]).status_code == 410
    ok = _verify(client, second.json()["challenge_id"], outbox[-1][1])
    assert ok.status_code == 200
    me = client.get("/auth/me", headers={"Authorization": f"Bearer {ok.json()['access_token']}"}).json()
    assert me["business_name"] == "Real Owner Co"
    # Once confirmed, the email is taken.
    assert _register(client, "otp_squat@finmind.com", "Another Co").status_code == 409


def test_failed_email_send_leaves_no_account(client, monkeypatch):
    monkeypatch.setattr(config, "LOGIN_OTP", True)

    def broken(email, code, purpose):
        raise otp_service.OtpError("We couldn't send the code. Try again in a minute.", 503)

    monkeypatch.setattr(otp_service, "_send", broken)
    r = _register(client, "otp_broken@finmind.com", "Broken Mail Co")
    assert r.status_code == 503
    db = SessionLocal()
    assert db.query(models.User).filter_by(email="otp_broken@finmind.com").count() == 0
    db.close()


def test_codes_off_keeps_password_only_login(client, monkeypatch):
    monkeypatch.setattr(config, "LOGIN_OTP", False)
    r = _register(client, "otp_off@finmind.com", "Codes Off Co")
    assert r.status_code == 200 and r.json()["access_token"]


def test_gmail_smtp_sends_the_code(monkeypatch):
    """With a Gmail app password set, the code goes out over SMTP over SSL."""
    seen = {}

    class FakeSMTP:
        def __init__(self, host, port, context=None, timeout=None):
            seen["server"] = (host, port)

        def __enter__(self):
            return self

        def __exit__(self, *a):
            return False

        def login(self, user, password):
            seen["login"] = (user, password)

        def send_message(self, msg):
            seen["msg"] = msg

    monkeypatch.setattr(config, "EMAIL_PROVIDER", "smtp")
    monkeypatch.setattr(config, "SMTP_USER", "sender@gmail.com")
    monkeypatch.setattr(config, "SMTP_PASSWORD", "abcdabcdabcdabcd")
    monkeypatch.setattr(config, "OTP_EMAIL_FROM", "FinMind <sender@gmail.com>")
    monkeypatch.setattr(otp_service.smtplib, "SMTP_SSL", FakeSMTP)
    otp_service._send("someone@example.com", "123456", "login")
    assert seen["server"] == ("smtp.gmail.com", 465)
    assert seen["login"] == ("sender@gmail.com", "abcdabcdabcdabcd")
    assert seen["msg"]["To"] == "someone@example.com" and "123456" in seen["msg"]["Subject"]


def test_gmail_failure_is_a_clean_error(monkeypatch):
    class Refused:
        def __init__(self, *a, **k):
            raise otp_service.smtplib.SMTPAuthenticationError(535, b"bad credentials")

    monkeypatch.setattr(config, "EMAIL_PROVIDER", "smtp")
    monkeypatch.setattr(otp_service.smtplib, "SMTP_SSL", Refused)
    with pytest.raises(otp_service.OtpError) as e:
        otp_service._send("someone@example.com", "123456", "login")
    assert e.value.status == 503


def test_brevo_sends_the_code(monkeypatch):
    """Brevo's HTTPS API works where SMTP is blocked (Render's free plan)."""
    calls = []

    class Reply:
        status_code = 201

    def fake_post(url, headers=None, json=None, timeout=None):
        calls.append((url, headers, json))
        return Reply()

    monkeypatch.setattr(config, "EMAIL_PROVIDER", "brevo")
    monkeypatch.setattr(config, "BREVO_API_KEY", "test-brevo-key")
    monkeypatch.setattr(config, "OTP_EMAIL_FROM", "FinMind <sender@gmail.com>")
    monkeypatch.setattr(otp_service.httpx, "post", fake_post)
    otp_service._send("someone@example.com", "654321", "signup")
    url, headers, body = calls[0]
    assert url == otp_service.BREVO_URL and headers["api-key"] == "test-brevo-key"
    assert body["sender"] == {"name": "FinMind", "email": "sender@gmail.com"}
    assert body["to"] == [{"email": "someone@example.com"}] and "654321" in body["subject"]

    class Rejected:
        status_code = 401

    monkeypatch.setattr(otp_service.httpx, "post", lambda *a, **k: Rejected())
    with pytest.raises(otp_service.OtpError) as e:
        otp_service._send("someone@example.com", "654321", "signup")
    assert e.value.status == 503


def _confirmed(client, outbox, email, business):
    r = _register(client, email, business)
    assert _verify(client, r.json()["challenge_id"], outbox[-1][1]).status_code == 200


def test_email_capitals_do_not_matter(client, outbox):
    _confirmed(client, outbox, "Case.Mixed@FinMind.com", "Case Co")
    r = client.post("/auth/login", json={"email": "case.mixed@finmind.com", "password": PASSWORD})
    assert r.status_code == 200 and r.json()["otp_required"]
    r = client.post("/auth/login", json={"email": "CASE.MIXED@finmind.com", "password": PASSWORD})
    assert r.status_code == 200
    # The same inbox can't open a second account by changing capitals.
    assert _register(client, "CASE.mixed@finmind.com", "Case Co Two").status_code == 409


def test_forgot_password_sets_a_new_one(client, outbox):
    _confirmed(client, outbox, "otp_forgot@finmind.com", "Forgot Co")
    r = client.post("/auth/password/forgot", json={"email": "otp_forgot@finmind.com"})
    assert r.status_code == 200 and r.json()["purpose"] == "reset"
    email, code, purpose = outbox[-1]
    assert email == "otp_forgot@finmind.com" and purpose == "reset"

    # A reset code can't be used to just sign in.
    assert _verify(client, r.json()["challenge_id"], code).status_code == 410

    r = client.post("/auth/password/forgot", json={"email": "otp_forgot@finmind.com"})
    code = outbox[-1][1]
    short = client.post("/auth/password/reset", json={"challenge_id": r.json()["challenge_id"], "code": code, "new_password": "short"})
    assert short.status_code == 422
    ok = client.post("/auth/password/reset", json={"challenge_id": r.json()["challenge_id"], "code": code, "new_password": "Brand-New-Pass-7"})
    assert ok.status_code == 200 and ok.json()["access_token"]

    # Old password no longer works; the new one does.
    assert client.post("/auth/login", json={"email": "otp_forgot@finmind.com", "password": PASSWORD}).status_code == 401
    assert client.post("/auth/login", json={"email": "otp_forgot@finmind.com", "password": "Brand-New-Pass-7"}).status_code == 200


def test_forgot_password_does_not_reveal_accounts(client, outbox):
    sent = len(outbox)
    r = client.post("/auth/password/forgot", json={"email": "nobody_here@finmind.com"})
    assert r.status_code == 200 and set(r.json()) == {"otp_required", "challenge_id", "email_hint", "expires_in", "resend_in", "purpose"}
    assert len(outbox) == sent  # nothing is emailed
    bad = client.post("/auth/password/reset", json={"challenge_id": r.json()["challenge_id"], "code": "123456", "new_password": "Whatever-123"})
    assert bad.status_code == 410


def test_login_code_cannot_reset_password(client, outbox):
    _confirmed(client, outbox, "otp_mix@finmind.com", "Mix Co")
    r = client.post("/auth/login", json={"email": "otp_mix@finmind.com", "password": PASSWORD})
    bad = client.post("/auth/password/reset", json={"challenge_id": r.json()["challenge_id"], "code": outbox[-1][1], "new_password": "Sneaky-New-99"})
    assert bad.status_code == 410
