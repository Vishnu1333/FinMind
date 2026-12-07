from fastapi import APIRouter, Depends, HTTPException, status, Query
from sqlalchemy.orm import Session
from typing import List, Optional

from .. import models, db as database
from ..auth_utils import verify_password
from ..dependencies import get_current_user

router = APIRouter()

# Response schemas
from pydantic import BaseModel
from datetime import datetime

class AccountResponse(BaseModel):
    id: int
    name: str
    balance: float
    business_id: int
    created_at: datetime

    class Config:
        orm_mode = True

@router.get("/accounts", response_model=List[AccountResponse])
def list_accounts(current_user: models.User = Depends(get_current_user), db: Session = Depends(database.get_db)):
    accounts = db.query(models.Account).filter(models.Account.business_id == current_user.business_id).all()
    return accounts

@router.get("/accounts/{account_id}", response_model=AccountResponse)
def get_account(account_id: int, current_user: models.User = Depends(get_current_user), db: Session = Depends(database.get_db)):
    account = (
        db.query(models.Account)
        .filter(models.Account.id == account_id, models.Account.business_id == current_user.business_id)
        .first()
    )
    if not account:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Account not found")
    return account


# ---------------------------------------------------------------------------
# Accounts the user adds themselves (money tracker)
# ---------------------------------------------------------------------------
from pydantic import Field

from ..services import ledger_service


class AccountCreate(BaseModel):
    name: str = Field(..., min_length=1, max_length=60)
    # What the account holds today. May be negative (e.g. a credit card).
    opening_balance: float = 0


@router.post("/accounts", response_model=AccountResponse, status_code=status.HTTP_201_CREATED)
def create_account(
    body: AccountCreate,
    current_user: models.User = Depends(get_current_user),
    db: Session = Depends(database.get_db),
):
    try:
        return ledger_service.create_account(db, current_user, body.name, body.opening_balance)
    except ledger_service.LedgerError as e:
        raise HTTPException(status_code=e.status, detail=e.message)


@router.delete("/accounts/{account_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_account(
    account_id: int,
    current_user: models.User = Depends(get_current_user),
    db: Session = Depends(database.get_db),
):
    """Delete an account and everything recorded in it."""
    try:
        ledger_service.delete_account(db, current_user.business_id, account_id)
    except ledger_service.LedgerError as e:
        raise HTTPException(status_code=e.status, detail=e.message)
