"""Emailed one-time sign-in codes.

The password is checked first. Then a 6-digit code goes to the account's email
and must be entered within a few minutes. Only a keyed hash of the code is
stored, wrong guesses are capped, and resends are rate limited so the feature
can't be used to flood someone's inbox.

Codes are sent through Resend's or Brevo's HTTPS API, or over SMTP (a Gmail account with an
app password). Outside production, with neither set up, the code is written to
the server log instead so local development works without an email account.
Production refuses to start without one.
"""

import hashlib
from html import escape as html_escape
import hmac
import logging
import secrets
import smtplib
import ssl
from dataclasses import dataclass
from datetime import datetime, timedelta, timezone
from email.message import EmailMessage
from email.utils import parseaddr

import httpx
from sqlalchemy.orm import Session

from .. import config, models
from ..jwt_utils import JWT_PRIVATE_KEY

log = logging.getLogger("finmind.otp")

RESEND_URL = "https://api.resend.com/emails"
BREVO_URL = "https://api.brevo.com/v3/smtp/email"


class OtpError(Exception):
    def __init__(self, message: str, status: int = 400):
        super().__init__(message)
        self.message = message
        self.status = status


@dataclass
class Challenge:
    challenge_id: str
    email_hint: str
    expires_in: int
    resend_in: int
    purpose: str

    def body(self) -> dict:
        return {
            "otp_required": True,
            "challenge_id": self.challenge_id,
            "email_hint": self.email_hint,
            "expires_in": self.expires_in,
            "resend_in": self.resend_in,
            "purpose": self.purpose,
        }


def _now() -> datetime:
    return datetime.now(timezone.utc)


def _aware(value: datetime) -> datetime:
    return value if value.tzinfo else value.replace(tzinfo=timezone.utc)


def _hash(challenge_id: str, code: str) -> str:
    return hmac.new(JWT_PRIVATE_KEY.encode(), f"{challenge_id}:{code}".encode(), hashlib.sha256).hexdigest()


def _new_code() -> str:
    return f"{secrets.randbelow(1_000_000):06d}"


def email_hint(email: str) -> str:
    """t•••@example.com, so the user can tell which inbox to check."""
    name, _, domain = email.partition("@")
    return f"{name[:1]}•••@{domain}" if domain else "your email"


def _send(email: str, code: str, purpose: str) -> None:
    minutes = max(1, config.OTP_TTL_SECONDS // 60)
    subject = f"{code} is your FinMind code"
    lead = {
        "signup": "Confirm your email to finish creating your FinMind account.",
        "reset": "Use this code to choose a new FinMind password.",
    }.get(purpose, "Use this code to finish signing in to FinMind.")
    if purpose == "reset":
        footer = "If you didn't ask for a new password, ignore this email; your password stays the same."
    elif purpose == "signup":
        footer = "If you didn't create a FinMind account, ignore this email."
    else:
        footer = "If this wasn't you, ignore this email. Someone entered your password, so consider changing it."
    text = f"{lead}\n\nYour code: {code}\n\nIt expires in {minutes} minutes. {footer}"
    html = (
        f'<div style="font-family:-apple-system,Segoe UI,sans-serif;max-width:480px">'
        f"<p>{lead}</p>"
        f'<p style="font-size:32px;font-weight:700;letter-spacing:6px;margin:24px 0">{code}</p>'
        f"<p>It expires in {minutes} minutes.</p>"
        f'<p style="color:#6e6e73;font-size:13px">{html_escape(footer)}</p></div>'
    )
    if config.EMAIL_PROVIDER == "smtp":
        _send_smtp(email, subject, text, html)
        return
    if config.EMAIL_PROVIDER == "brevo":
        _send_brevo(email, subject, text, html)
        return
    if config.EMAIL_PROVIDER != "resend":
        if config.APP_ENV == "production":  # config refuses to load this way; belt and braces
            raise OtpError("Sign-in codes can't be sent right now. Try again later.", 503)
        log.warning("No email sender is set up; development sign-in code for %s is %s", email_hint(email), code)
        return
    try:
        r = httpx.post(
            RESEND_URL,
            headers={"Authorization": f"Bearer {config.RESEND_API_KEY}"},
            json={"from": config.OTP_EMAIL_FROM, "to": [email], "subject": subject, "text": text, "html": html},
            timeout=10,
        )
    except httpx.HTTPError as e:
        log.error("Resend request failed: %s", type(e).__name__)
        raise OtpError("We couldn't send the code. Try again in a minute.", 503)
    if r.status_code >= 300:
        log.error("Resend rejected the email: HTTP %s", r.status_code)
        raise OtpError("We couldn't send the code. Try again in a minute.", 503)


def _send_brevo(email: str, subject: str, text: str, html: str) -> None:
    name, address = parseaddr(config.OTP_EMAIL_FROM)
    try:
        r = httpx.post(
            BREVO_URL,
            headers={"api-key": config.BREVO_API_KEY, "accept": "application/json"},
            json={
                "sender": {"name": name or "FinMind", "email": address},
                "to": [{"email": email}],
                "subject": subject,
                "textContent": text,
                "htmlContent": html,
            },
            timeout=10,
        )
    except httpx.HTTPError as e:
        log.error("Brevo request failed: %s", type(e).__name__)
        raise OtpError("We couldn't send the code. Try again in a minute.", 503)
    if r.status_code >= 300:
        # Brevo's reply says why (wrong key, IP not authorised, sender not
        # confirmed...). It holds no secrets, so log it to make fixes quick.
        try:
            body = r.json()
            reason = (body.get("message") or body.get("code") or "") if isinstance(body, dict) else ""
        except Exception:  # not JSON, or no body at all
            reason = ""
        log.error("Brevo rejected the email: HTTP %s %s", r.status_code, str(reason)[:300])
        raise OtpError("We couldn't send the code. Try again in a minute.", 503)


def _send_smtp(email: str, subject: str, text: str, html: str) -> None:
    msg = EmailMessage()
    msg["Subject"] = subject
    msg["From"] = config.OTP_EMAIL_FROM
    msg["To"] = email
    msg.set_content(text)
    msg.add_alternative(html, subtype="html")
    try:
        if config.SMTP_PORT == 465:
            with smtplib.SMTP_SSL(config.SMTP_HOST, 465, context=ssl.create_default_context(), timeout=15) as s:
                s.login(config.SMTP_USER, config.SMTP_PASSWORD)
                s.send_message(msg)
        else:
            with smtplib.SMTP(config.SMTP_HOST, config.SMTP_PORT, timeout=15) as s:
                s.starttls(context=ssl.create_default_context())
                s.login(config.SMTP_USER, config.SMTP_PASSWORD)
                s.send_message(msg)
    except (smtplib.SMTPException, OSError) as e:
        # Never log the password or the code; the error type is enough.
        log.error("SMTP send failed: %s", type(e).__name__)
        raise OtpError("We couldn't send the code. Try again in a minute.", 503)


def start(db: Session, user: models.User, purpose: str) -> Challenge:
    """Create a challenge for this user and email the code."""
    now = _now()
    recent = (
        db.query(models.LoginCode)
        .filter(models.LoginCode.email == user.email, models.LoginCode.created_at >= now - timedelta(hours=1))
        .count()
    )
    if recent >= config.OTP_MAX_PER_HOUR:
        raise OtpError("Too many codes were asked for. Wait a while and try again.", 429)

    # Only the newest challenge for a user stays usable.
    db.query(models.LoginCode).filter(
        models.LoginCode.user_id == user.id, models.LoginCode.consumed_at.is_(None)
    ).update({models.LoginCode.consumed_at: now}, synchronize_session=False)

    challenge_id = secrets.token_urlsafe(32)
    code = _new_code()
    row = models.LoginCode(
        id=challenge_id,
        user_id=user.id,
        email=user.email,
        purpose=purpose,
        code_hash=_hash(challenge_id, code),
        attempts=0,
        sends=1,
        expires_at=now + timedelta(seconds=config.OTP_TTL_SECONDS),
        last_sent_at=now,
    )
    db.add(row)
    db.flush()
    try:
        _send(user.email, code, purpose)
    except OtpError:
        db.rollback()
        raise
    db.commit()
    return Challenge(challenge_id, email_hint(user.email), config.OTP_TTL_SECONDS, config.OTP_RESEND_SECONDS, purpose)


def _usable(db: Session, challenge_id: str) -> models.LoginCode:
    row = db.get(models.LoginCode, challenge_id) if challenge_id else None
    if row is None or row.consumed_at is not None or _aware(row.expires_at) <= _now():
        raise OtpError("This code has expired. Sign in again to get a new one.", 410)
    return row


def resend(db: Session, challenge_id: str) -> Challenge:
    row = _usable(db, challenge_id)
    now = _now()
    wait = config.OTP_RESEND_SECONDS - int((now - _aware(row.last_sent_at)).total_seconds())
    if wait > 0:
        raise OtpError(f"You can ask for a new code in {wait} seconds.", 429)
    if row.sends >= config.OTP_MAX_SENDS:
        raise OtpError("Too many codes were sent. Sign in again to start over.", 429)
    code = _new_code()
    row.code_hash = _hash(row.id, code)
    row.attempts = 0
    row.sends += 1
    row.last_sent_at = now
    row.expires_at = now + timedelta(seconds=config.OTP_TTL_SECONDS)
    _send(row.email, code, row.purpose)
    db.commit()
    return Challenge(row.id, email_hint(row.email), config.OTP_TTL_SECONDS, config.OTP_RESEND_SECONDS, row.purpose)


def verify(db: Session, challenge_id: str, code: str, purposes: tuple = ("login", "signup")) -> models.User:
    """Check the code; on success the challenge is used up and the email counts as verified.
    A code only works for what it was sent for: a password-reset code can't
    sign someone in without setting a new password, and the other way round."""
    row = _usable(db, challenge_id)
    if row.purpose not in purposes:
        raise OtpError("This code has expired. Sign in again to get a new one.", 410)
    if row.attempts >= config.OTP_MAX_ATTEMPTS:
        raise OtpError("Too many wrong codes. Sign in again to get a new one.", 429)
    cleaned = "".join(ch for ch in (code or "") if ch.isdigit())
    if len(cleaned) != 6 or not hmac.compare_digest(row.code_hash, _hash(row.id, cleaned)):
        row.attempts += 1
        left = config.OTP_MAX_ATTEMPTS - row.attempts
        if left <= 0:
            row.consumed_at = _now()
        db.commit()
        if left <= 0:
            raise OtpError("Too many wrong codes. Sign in again to get a new one.", 429)
        raise OtpError(f"That code isn't right. {left} {'try' if left == 1 else 'tries'} left.", 400)
    user = db.get(models.User, row.user_id)
    if user is None:
        raise OtpError("This code has expired. Sign in again to get a new one.", 410)
    row.consumed_at = _now()
    user.email_verified = True
    db.commit()
    return user
