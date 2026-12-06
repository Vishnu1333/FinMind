"""Money movement for the simulated banking environment.

Every transfer or payment is posted the same way the provisioning history is:
a ``Transaction`` row plus a ``LedgerEntry`` carrying the running balance,
and the account balance is updated in the same database transaction. Accounts
are locked in id order (SELECT ... FOR UPDATE) so two concurrent transfers can
neither overdraw an account nor deadlock.
"""

from __future__ import annotations

import calendar
import statistics
from collections import defaultdict
from dataclasses import dataclass
from datetime import date, datetime, timedelta, timezone
from decimal import Decimal, ROUND_HALF_UP
from typing import Dict, List, Optional

from sqlalchemy import func
from sqlalchemy.orm import Session

from .. import models

MAX_SINGLE = Decimal("1000000.00")
# Payments to other people above this need the account password again (step-up).
STEP_UP_THRESHOLD = Decimal("10000.00")
# Total money sent to payees per business per day.
DAILY_PAYEE_LIMIT = Decimal("50000.00")


class BankingError(Exception):
    def __init__(self, message: str, status: int = 400):
        super().__init__(message)
        self.message = message
        self.status = status


def q(value) -> Decimal:
    return Decimal(str(value)).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)


def _now() -> datetime:
    return datetime.now(timezone.utc)


def _category(db: Session, name: str) -> Optional[models.Category]:
    cat = db.query(models.Category).filter(models.Category.name == name).first()
    if not cat:
        cat = models.Category(name=name)
        db.add(cat)
        db.flush()
    return cat


def _lock_accounts(db: Session, business_id: int, ids: List[int]) -> Dict[int, models.Account]:
    rows = (
        db.query(models.Account)
        .filter(models.Account.id.in_(sorted(set(ids))), models.Account.business_id == business_id)
        .order_by(models.Account.id)
        .with_for_update()
        .all()
    )
    found = {a.id: a for a in rows}
    for i in ids:
        if i not in found:
            raise BankingError("Account not found.", 404)
    return found


def _post(db: Session, account: models.Account, amount: Decimal, type_: str, merchant: str,
          description: str, category: Optional[models.Category], when: datetime) -> models.Transaction:
    tx = models.Transaction(
        account_id=account.id,
        amount=amount,
        description=description,
        merchant=merchant,
        timestamp=when,
        type=type_,
        category_id=category.id if category else None,
    )
    db.add(tx)
    db.flush()
    delta = amount if type_ == models.TransactionType.CREDIT else -amount
    account.balance = q(Decimal(account.balance or 0) + delta)
    db.add(models.LedgerEntry(transaction_id=tx.id, account_id=account.id, amount=amount,
                              running_balance=account.balance, entry_date=when))
    return tx


def _validate_amount(amount) -> Decimal:
    try:
        value = q(amount)
    except Exception:
        raise BankingError("Enter a valid amount.")
    if value <= 0:
        raise BankingError("The amount must be more than RM 0.00.")
    if value > MAX_SINGLE:
        raise BankingError("The amount is above the RM 1,000,000 single-payment limit.")
    return value


def sent_to_payees_today(db: Session, business_id: int) -> Decimal:
    start = datetime.combine(date.today(), datetime.min.time()).replace(tzinfo=timezone.utc)
    total = (
        db.query(func.coalesce(func.sum(models.Transaction.amount), 0))
        .join(models.Account)
        .filter(
            models.Account.business_id == business_id,
            models.Transaction.type == models.TransactionType.DEBIT,
            models.Transaction.description.like("Payment to %"),
            models.Transaction.timestamp >= start,
        )
        .scalar()
    )
    return q(total or 0)


@dataclass
class TransferResult:
    debit: models.Transaction
    credit: Optional[models.Transaction]
    from_balance: Decimal
    to_balance: Optional[Decimal]


def transfer(db: Session, business_id: int, from_account_id: int, amount, reference: Optional[str] = None,
             to_account_id: Optional[int] = None, payee_id: Optional[int] = None,
             category_id: Optional[int] = None, commit: bool = True) -> TransferResult:
    """Move money between own accounts, or pay a saved payee. Never overdraws."""
    value = _validate_amount(amount)
    if (to_account_id is None) == (payee_id is None):
        raise BankingError("Choose either one of your accounts or a saved payee.")
    reference = (reference or "").strip()[:140] or None
    when = _now()

    if to_account_id is not None:
        if to_account_id == from_account_id:
            raise BankingError("Choose two different accounts.")
        accts = _lock_accounts(db, business_id, [from_account_id, to_account_id])
        src, dst = accts[from_account_id], accts[to_account_id]
        if Decimal(src.balance or 0) < value:
            raise BankingError(f"Not enough money in {src.name}. Available: RM {q(src.balance or 0):,.2f}.", 409)
        cat = _category(db, "Transfer")
        note = f" · {reference}" if reference else ""
        debit = _post(db, src, value, models.TransactionType.DEBIT, "Internal Transfer",
                      f"Transfer to {dst.name}{note}", cat, when)
        credit = _post(db, dst, value, models.TransactionType.CREDIT, "Internal Transfer",
                       f"Transfer from {src.name}{note}", cat, when)
        result = TransferResult(debit, credit, src.balance, dst.balance)
    else:
        payee = db.query(models.Payee).filter(models.Payee.id == payee_id, models.Payee.business_id == business_id).first()
        if not payee:
            raise BankingError("Payee not found.", 404)
        if sent_to_payees_today(db, business_id) + value > DAILY_PAYEE_LIMIT:
            raise BankingError("This payment would go over the RM 50,000 daily limit for payments to payees.", 409)
        accts = _lock_accounts(db, business_id, [from_account_id])
        src = accts[from_account_id]
        if Decimal(src.balance or 0) < value:
            raise BankingError(f"Not enough money in {src.name}. Available: RM {q(src.balance or 0):,.2f}.", 409)
        cat = None
        if category_id is not None:
            cat = db.query(models.Category).filter(models.Category.id == category_id).first()
            if not cat:
                raise BankingError("Category not found.", 404)
        cat = cat or _category(db, "Other")
        note = f" · {reference}" if reference else ""
        debit = _post(db, src, value, models.TransactionType.DEBIT, payee.name,
                      f"Payment to {payee.name}{note}", cat, when)
        result = TransferResult(debit, None, src.balance, None)
        db.add(models.Notification(
            business_id=business_id, title="Payment sent",
            message=f"RM {value:,.2f} was sent to {payee.name} ({payee.bank} ····{payee.account_number[-4:]}) from {src.name}.",
            read=0, severity="info",
        ))
    if commit:
        db.commit()
    return result


# ---------------------------------------------------------------- scheduling

def add_period(d: date, frequency: str) -> Optional[date]:
    if frequency == "weekly":
        return d + timedelta(days=7)
    if frequency == "monthly":
        month = d.month % 12 + 1
        year = d.year + (1 if d.month == 12 else 0)
        return date(year, month, min(d.day, calendar.monthrange(year, month)[1]))
    return None


def run_due(db: Session, business_id: int, today: Optional[date] = None) -> List[dict]:
    """Execute every active scheduled payment that is due. Failures are recorded, never retried silently."""
    today = today or date.today()
    due = (
        db.query(models.ScheduledPayment)
        .filter(models.ScheduledPayment.business_id == business_id,
                models.ScheduledPayment.status == "active",
                models.ScheduledPayment.next_date <= today)
        .order_by(models.ScheduledPayment.next_date, models.ScheduledPayment.id)
        .all()
    )
    results = []
    for sp in due:
        try:
            transfer(db, business_id, sp.from_account_id, sp.amount, sp.reference or "Scheduled payment",
                     to_account_id=sp.to_account_id, payee_id=sp.payee_id, commit=False)
            sp.runs += 1
            sp.last_error = None
            nxt = add_period(sp.next_date, sp.frequency)
            if nxt is None:
                sp.status = "completed"
            else:
                sp.next_date = nxt
            db.commit()
            results.append({"id": sp.id, "ok": True})
        except BankingError as e:
            db.rollback()
            sp = db.get(models.ScheduledPayment, sp.id)
            sp.status = "failed"
            sp.last_error = e.message
            db.add(models.Notification(business_id=business_id, title="Scheduled payment failed",
                                       message=f"RM {q(sp.amount):,.2f} could not be paid: {e.message}",
                                       read=0, severity="warning"))
            db.commit()
            results.append({"id": sp.id, "ok": False, "error": e.message})
    return results


# ----------------------------------------------------------- recurring bills

def detect_recurring(db: Session, business_id: int, days: int = 180) -> List[dict]:
    """Find bills and subscriptions: the same merchant charged regularly with a steady amount."""
    since = _now() - timedelta(days=days)
    rows = (
        db.query(models.Transaction.merchant, models.Transaction.amount, models.Transaction.timestamp,
                 models.Category.name)
        .join(models.Account)
        .outerjoin(models.Category, models.Category.id == models.Transaction.category_id)
        .filter(models.Account.business_id == business_id,
                models.Transaction.type == models.TransactionType.DEBIT,
                models.Transaction.timestamp >= since,
                models.Transaction.merchant.isnot(None))
        .all()
    )
    by_merchant: Dict[str, list] = defaultdict(list)
    for merchant, amount, ts, cat in rows:
        if merchant in ("Internal Transfer",):
            continue
        by_merchant[merchant].append((ts, float(amount), cat))
    out = []
    for merchant, items in by_merchant.items():
        items.sort(key=lambda x: x[0])
        if len(items) < 3:
            continue
        amounts = [a for _, a, _ in items]
        mean = statistics.fmean(amounts)
        if mean <= 0 or statistics.pstdev(amounts) / mean > 0.2:
            continue
        gaps = [(b[0] - a[0]).days for a, b in zip(items, items[1:])]
        gap = statistics.median(gaps)
        if 25 <= gap <= 35:
            cadence = "monthly"
        elif 6 <= gap <= 8:
            cadence = "weekly"
        else:
            continue
        last = items[-1][0]
        monthly = mean * (1 if cadence == "monthly" else 52 / 12)
        out.append({
            "merchant": merchant,
            "category": items[-1][2],
            "cadence": cadence,
            "average_amount": round(mean, 2),
            "monthly_cost": round(monthly, 2),
            "occurrences": len(items),
            "last_date": last.date().isoformat(),
            "next_expected": (last + timedelta(days=round(gap))).date().isoformat(),
        })
    out.sort(key=lambda r: r["monthly_cost"], reverse=True)
    return out


def month_spend_by_category(db: Session, business_id: int, today: Optional[date] = None) -> Dict[int, Decimal]:
    today = today or date.today()
    start = datetime(today.year, today.month, 1, tzinfo=timezone.utc)
    rows = (
        db.query(models.Transaction.category_id, func.sum(models.Transaction.amount))
        .join(models.Account)
        .filter(models.Account.business_id == business_id,
                models.Transaction.type == models.TransactionType.DEBIT,
                models.Transaction.timestamp >= start)
        .group_by(models.Transaction.category_id)
        .all()
    )
    return {cid: q(total or 0) for cid, total in rows if cid is not None}
