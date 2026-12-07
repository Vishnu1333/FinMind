"""Accounts and transactions the user records themselves.

FinMind is a money tracker: users add their own accounts (with the balance
they hold today) and record money in and out. Every change goes through the
same ledger the rest of the app reads, so balances, analytics, budgets and
forecasts all come from what the user entered.

The ledger keeps a running balance per entry. A transaction can be back-dated,
so after any add or delete the account's entries are replayed in date order
from its opening balance. The opening balance is not stored separately: it is
the account's current balance minus the net of its recorded transactions.
"""

from __future__ import annotations

from datetime import datetime, timedelta, timezone
from decimal import Decimal, InvalidOperation, ROUND_HALF_UP
from typing import Optional

from sqlalchemy.orm import Session

from .. import models

MAX_AMOUNT = Decimal("1000000000.00")  # fits Numeric(12, 2)
NAME_MAX = 60
TEXT_MAX = 120


class LedgerError(Exception):
    def __init__(self, message: str, status: int = 400):
        super().__init__(message)
        self.message = message
        self.status = status


def _q(value: Decimal) -> Decimal:
    return value.quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)


def _money(value, *, allow_zero: bool, allow_negative: bool = False) -> Decimal:
    try:
        amount = _q(Decimal(str(value)))
    except (InvalidOperation, ValueError, TypeError):
        raise LedgerError("Enter a valid amount.")
    if amount.is_nan() or amount.is_infinite():
        raise LedgerError("Enter a valid amount.")
    if not allow_negative and amount < 0:
        raise LedgerError("The amount can't be negative.")
    if not allow_zero and amount == 0:
        raise LedgerError("The amount must be more than 0.00.")
    if abs(amount) >= MAX_AMOUNT:
        raise LedgerError("That amount is too large.")
    return amount


def _clean(text: Optional[str], limit: int) -> Optional[str]:
    if text is None:
        return None
    text = " ".join(text.split())
    return text[:limit] or None


def _delta(tx: models.Transaction) -> Decimal:
    amount = Decimal(tx.amount)
    return amount if tx.type == models.TransactionType.CREDIT else -amount


def _lock_account(db: Session, business_id: int, account_id: int) -> models.Account:
    account = (
        db.query(models.Account)
        .filter(models.Account.id == account_id, models.Account.business_id == business_id)
        .with_for_update()
        .first()
    )
    if not account:
        raise LedgerError("Account not found.", 404)
    return account


def _opening_balance(db: Session, account: models.Account) -> Decimal:
    txs = db.query(models.Transaction).filter(models.Transaction.account_id == account.id).all()
    return Decimal(account.balance or 0) - sum((_delta(t) for t in txs), Decimal("0"))


def _replay(db: Session, account: models.Account, opening: Decimal) -> None:
    """Rewrite the account's running balances in date order from ``opening``."""
    db.flush()
    txs = (
        db.query(models.Transaction)
        .filter(models.Transaction.account_id == account.id)
        .order_by(models.Transaction.timestamp.asc(), models.Transaction.id.asc())
        .all()
    )
    entries = {
        e.transaction_id: e
        for e in db.query(models.LedgerEntry).filter(models.LedgerEntry.account_id == account.id).all()
    }
    balance = opening
    for tx in txs:
        balance = _q(balance + _delta(tx))
        entry = entries.get(tx.id)
        if entry is None:
            db.add(
                models.LedgerEntry(
                    transaction_id=tx.id,
                    account_id=account.id,
                    amount=tx.amount,
                    running_balance=balance,
                    entry_date=tx.timestamp,
                )
            )
        else:
            entry.amount = tx.amount
            entry.running_balance = balance
            entry.entry_date = tx.timestamp
    account.balance = _q(balance)


# ---------------------------------------------------------------------------
# Accounts
# ---------------------------------------------------------------------------
def create_account(db: Session, user: models.User, name: str, opening_balance) -> models.Account:
    clean = _clean(name, NAME_MAX)
    if not clean:
        raise LedgerError("Give the account a name.")
    taken = (
        db.query(models.Account)
        .filter(models.Account.business_id == user.business_id, models.Account.name.ilike(clean))
        .first()
    )
    if taken:
        raise LedgerError("You already have an account with that name.", 409)
    opening = _money(opening_balance, allow_zero=True, allow_negative=True)
    account = models.Account(user_id=user.id, business_id=user.business_id, name=clean, balance=opening)
    db.add(account)
    db.commit()
    db.refresh(account)
    return account


def delete_account(db: Session, business_id: int, account_id: int) -> None:
    account = _lock_account(db, business_id, account_id)
    db.delete(account)
    db.commit()


# ---------------------------------------------------------------------------
# Transactions
# ---------------------------------------------------------------------------
def add_transaction(
    db: Session,
    business_id: int,
    account_id: int,
    amount,
    type_: str,
    category_id: Optional[int],
    description: Optional[str],
    when: Optional[datetime],
) -> models.Transaction:
    if type_ not in (models.TransactionType.CREDIT, models.TransactionType.DEBIT):
        raise LedgerError("Choose money in or money out.")
    value = _money(amount, allow_zero=False)

    now = datetime.now(timezone.utc)
    if when is None:
        when = now
    elif when.tzinfo is None:
        when = when.replace(tzinfo=timezone.utc)
    if when > now + timedelta(minutes=5):
        raise LedgerError("The date can't be in the future.")
    if when < now - timedelta(days=366 * 10):
        raise LedgerError("The date is too far in the past.")

    category = None
    if category_id is not None:
        category = db.query(models.Category).filter(models.Category.id == category_id).first()
        if not category:
            raise LedgerError("Category not found.", 404)
    else:
        # Unlabelled entries still count in the category charts and budgets.
        category = db.query(models.Category).filter(models.Category.name == "Other").first()

    text = _clean(description, TEXT_MAX)
    account = _lock_account(db, business_id, account_id)
    opening = _opening_balance(db, account)
    tx = models.Transaction(
        account_id=account.id,
        amount=value,
        description=text,
        merchant=text,
        timestamp=when,
        type=type_,
        category_id=category.id if category else None,
    )
    db.add(tx)
    _replay(db, account, opening)
    db.commit()
    db.refresh(tx)
    return tx


def delete_transaction(db: Session, business_id: int, transaction_id: int) -> None:
    tx = (
        db.query(models.Transaction)
        .join(models.Account)
        .filter(models.Transaction.id == transaction_id, models.Account.business_id == business_id)
        .first()
    )
    if not tx:
        raise LedgerError("Transaction not found.", 404)
    account = _lock_account(db, business_id, tx.account_id)
    opening = _opening_balance(db, account)
    db.delete(tx)
    _replay(db, account, opening)
    db.commit()
