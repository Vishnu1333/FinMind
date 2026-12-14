from fastapi import APIRouter, Depends, HTTPException, status, Request
from pydantic import BaseModel, Field

from fastapi.security import OAuth2PasswordBearer
from pydantic import EmailStr
from sqlalchemy import func
from sqlalchemy.orm import Session

from ..db import get_db
from .. import models
from .. import schemas
from ..auth_utils import hash_password, verify_password
from ..jwt_utils import create_access_token, create_refresh_token, decode_token, JWT_ISSUER, JWT_AUDIENCE

router = APIRouter()

oauth_scheme = OAuth2PasswordBearer(tokenUrl="/auth/login")

def _norm_email(email: str) -> str:
    return (email or "").strip().lower()


def _get_user_by_email(db: Session, email: str):
    # Emails match whatever their capitals: "Ann@X.com" and "ann@x.com" are one account.
    return db.query(models.User).filter(func.lower(models.User.email) == _norm_email(email)).first()

def _get_user_by_id(db: Session, user_id: int):
    return db.query(models.User).filter(models.User.id == user_id).first()

def get_current_user(token: str = Depends(oauth_scheme), db: Session = Depends(get_db)):
    try:
        payload = decode_token(token)
    except Exception:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Could not validate credentials")
    if payload.get("type") == "refresh":
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Refresh token not allowed here")
    user_id = int(payload.get("sub"))
    user = _get_user_by_id(db, user_id)
    if not user:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="User not found")
    return user

def _tokens(user: models.User) -> dict:
    access_token = create_access_token({"sub": str(user.id), "business_id": user.business_id})
    refresh_token = create_refresh_token(user.id)
    return schemas.Token(access_token=access_token, refresh_token=refresh_token).model_dump()


def _remove_user(db: Session, user: models.User) -> None:
    """Delete a user, and their business too if nobody else uses it."""
    others = (
        db.query(models.User)
        .filter(models.User.business_id == user.business_id, models.User.id != user.id)
        .count()
    )
    business = db.query(models.Business).filter(models.Business.id == user.business_id).first()
    if business is not None and others == 0:
        db.delete(business)  # database cascades remove everything that belongs to it
    else:
        db.delete(user)


def _challenge(db: Session, user: models.User, purpose: str) -> dict:
    from ..services import otp_service
    try:
        return otp_service.start(db, user, purpose).body()
    except otp_service.OtpError as e:
        raise HTTPException(status_code=e.status, detail=e.message)


@router.post("/register")
def register(user_in: schemas.UserCreate, db: Session = Depends(get_db)):
    """Create the account. With sign-in codes on, the reply asks for the code
    emailed to the new address instead of returning tokens straight away."""
    from .. import config
    existing = _get_user_by_email(db, user_in.email)
    if existing is not None:
        if config.LOGIN_OTP and not existing.email_verified:
            # Never confirmed: whoever made it didn't own the inbox, so the
            # address is free again for the person who does.
            _remove_user(db, existing)
            db.commit()
        else:
            raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="An account with this email already exists")
    # Ensure business name uniqueness
    existing_business = db.query(models.Business).filter(models.Business.name == user_in.business_name).first()
    if existing_business:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="A business with this name already exists")
    # Create business
    business = models.Business(name=user_in.business_name)
    db.add(business)
    db.flush()  # obtain business.id without committing yet
    # Create user with hashed password
    user = models.User(
        email=_norm_email(user_in.email),
        hashed_password=hash_password(user_in.password),
        business_id=business.id,
        email_verified=not config.LOGIN_OTP,
    )
    db.add(user)
    db.commit()
    db.refresh(user)

    # Set up the new business. Demo data (simulated accounts and history) is
    # only added when DEMO_DATA is switched on; real users start empty.
    from ..services.provisioning_service import ProvisioningService
    ProvisioningService(db).provision(business, user, demo=config.DEMO_DATA)

    if config.LOGIN_OTP:
        try:
            return _challenge(db, user, "signup")
        except HTTPException:
            # The code couldn't be sent: don't leave an account nobody can finish.
            _remove_user(db, user)
            db.commit()
            raise
    return _tokens(user)

@router.post("/login")
def login(user_in: schemas.UserLogin, db: Session = Depends(get_db)):
    """Check the password. With sign-in codes on, the reply asks for the code
    emailed to the account; tokens come from /auth/otp/verify."""
    from .. import config
    user = _get_user_by_email(db, user_in.email)
    if not user or not verify_password(user_in.password, user.hashed_password):
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid credentials")
    if config.LOGIN_OTP:
        return _challenge(db, user, "signup" if not user.email_verified else "login")
    return _tokens(user)


class OtpVerifyRequest(BaseModel):
    challenge_id: str = Field(..., min_length=1, max_length=128)
    code: str = Field(..., min_length=1, max_length=16)


class OtpResendRequest(BaseModel):
    challenge_id: str = Field(..., min_length=1, max_length=128)


@router.post("/otp/verify", response_model=schemas.Token)
def otp_verify(body: OtpVerifyRequest, db: Session = Depends(get_db)):
    """Finish signing in with the emailed code."""
    from ..services import otp_service
    try:
        user = otp_service.verify(db, body.challenge_id, body.code, purposes=("login", "signup"))
    except otp_service.OtpError as e:
        raise HTTPException(status_code=e.status, detail=e.message)
    return _tokens(user)


@router.post("/otp/resend")
def otp_resend(body: OtpResendRequest, db: Session = Depends(get_db)):
    """Send a fresh code for the same sign-in."""
    from ..services import otp_service
    try:
        return otp_service.resend(db, body.challenge_id).body()
    except otp_service.OtpError as e:
        raise HTTPException(status_code=e.status, detail=e.message)

class ForgotPasswordRequest(BaseModel):
    email: EmailStr


class ResetPasswordRequest(BaseModel):
    challenge_id: str = Field(..., min_length=1, max_length=128)
    code: str = Field(..., min_length=1, max_length=16)
    new_password: str = Field(..., min_length=8, max_length=128)


@router.post("/password/forgot")
def forgot_password(body: ForgotPasswordRequest, db: Session = Depends(get_db)):
    """Email a 6-digit code for choosing a new password. The reply looks the
    same whether or not the email has an account, so it can't be used to find
    out who uses FinMind; for an unknown email no code is sent and any code
    entered is refused."""
    import secrets
    from .. import config
    from ..services import otp_service
    user = _get_user_by_email(db, body.email)
    if user is not None:
        return _challenge(db, user, "reset")
    return otp_service.Challenge(
        secrets.token_urlsafe(32),
        otp_service.email_hint(_norm_email(body.email)),
        config.OTP_TTL_SECONDS,
        config.OTP_RESEND_SECONDS,
        "reset",
    ).body()


@router.post("/password/reset", response_model=schemas.Token)
def reset_password(body: ResetPasswordRequest, db: Session = Depends(get_db)):
    """Set a new password with the emailed code, then sign in."""
    from ..services import otp_service
    try:
        user = otp_service.verify(db, body.challenge_id, body.code, purposes=("reset",))
    except otp_service.OtpError as e:
        raise HTTPException(status_code=e.status, detail=e.message)
    user.hashed_password = hash_password(body.new_password)
    db.commit()
    return _tokens(user)


@router.get("/me", response_model=schemas.MeResponse)
def read_me(current_user: models.User = Depends(get_current_user)):
    return schemas.MeResponse(
        id=current_user.id,
        email=current_user.email,
        business_id=current_user.business_id,
        business_name=current_user.business.name,
    )

class RefreshRequest(BaseModel):
    refresh_token: str

@router.post("/refresh", response_model=schemas.Token)
def refresh_token(payload: RefreshRequest, db: Session = Depends(get_db)):
    try:
        token_data = decode_token(payload.refresh_token)
    except Exception:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid refresh token")
    if token_data.get("type") != "refresh":
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Token is not a refresh token")
    user_id = int(token_data.get("sub"))
    user = _get_user_by_id(db, user_id)
    if not user:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="User not found")
    access_token = create_access_token({"sub": str(user.id), "business_id": user.business_id})
    new_refresh = create_refresh_token(user.id)
    return schemas.Token(access_token=access_token, refresh_token=new_refresh)

@router.post("/logout")
def logout():
    # Stateless logout – client just discards tokens. Endpoint kept for consistency.
    return {"detail": "Logged out"}


class DeleteAccountRequest(BaseModel):
    password: str


@router.post("/delete-account", status_code=status.HTTP_204_NO_CONTENT)
def delete_my_account(
    body: DeleteAccountRequest,
    current_user: models.User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Permanently delete the signed-in user and, if they are its only user,
    their business with every account, transaction, document and setting.

    The password is asked again so a borrowed, unlocked phone can't do this.
    """
    if not verify_password(body.password, current_user.hashed_password):
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="That password isn't right.")
    _remove_user(db, current_user)
    db.commit()
