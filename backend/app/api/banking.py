"""Everyday banking: move money, payees, scheduled payments, budgets, savings
goals, card controls, statements and recurring-bill detection.

``business_id`` always comes from the authenticated user, never the request.
"""

from __future__ import annotations

import csv
import io
import re
from datetime import date, datetime, time, timezone
from decimal import Decimal
from typing import List, Literal, Optional

from fastapi import APIRouter, Depends, HTTPException, Query, Response
from pydantic import BaseModel, Field, field_validator
from sqlalchemy.orm import Session

from .. import db as database, models
from ..auth_utils import verify_password
from ..dependencies import get_current_user
from ..services import banking_service as bank
from ..services.banking_service import BankingError, q

router = APIRouter(prefix="/banking", tags=["banking"])


def _fail(e: BankingError):
    raise HTTPException(status_code=e.status, detail=e.message)


def _step_up(user: models.User, amount: Decimal, password: Optional[str]):
    if Decimal(str(amount)) >= bank.STEP_UP_THRESHOLD:
        if not password or not verify_password(password, user.hashed_password):
            raise HTTPException(
                status_code=403,
                detail="For payments of RM 10,000 or more, confirm with your account password.",
            )


def _account(db: Session, business_id: int, account_id: int) -> models.Account:
    acct = db.query(models.Account).filter(models.Account.id == account_id, models.Account.business_id == business_id).first()
    if not acct:
        raise HTTPException(status_code=404, detail="Account not found.")
    return acct


# ------------------------------------------------------------------ payees

class PayeeIn(BaseModel):
    name: str = Field(min_length=2, max_length=80)
    bank: str = Field(min_length=2, max_length=60)
    account_number: str = Field(min_length=6, max_length=34)
    default_reference: Optional[str] = Field(default=None, max_length=140)

    @field_validator("name", "bank")
    @classmethod
    def _strip(cls, v: str) -> str:
        v = v.strip()
        if len(v) < 2:
            raise ValueError("Too short.")
        return v

    @field_validator("account_number")
    @classmethod
    def _digits(cls, v: str) -> str:
        v = re.sub(r"[\s-]", "", v)
        if not re.fullmatch(r"[0-9]{6,20}", v):
            raise ValueError("Account numbers are 6 to 20 digits.")
        return v


class PayeeOut(BaseModel):
    id: int
    name: str
    bank: str
    account_masked: str
    default_reference: Optional[str]


def _payee_out(p: models.Payee) -> PayeeOut:
    return PayeeOut(id=p.id, name=p.name, bank=p.bank, account_masked=f"····{p.account_number[-4:]}",
                    default_reference=p.default_reference)


@router.get("/payees", response_model=List[PayeeOut])
def list_payees(user: models.User = Depends(get_current_user), db: Session = Depends(database.get_db)):
    rows = db.query(models.Payee).filter(models.Payee.business_id == user.business_id).order_by(models.Payee.name).all()
    return [_payee_out(p) for p in rows]


@router.post("/payees", response_model=PayeeOut, status_code=201)
def add_payee(body: PayeeIn, user: models.User = Depends(get_current_user), db: Session = Depends(database.get_db)):
    dup = db.query(models.Payee).filter(models.Payee.business_id == user.business_id,
                                        models.Payee.account_number == body.account_number,
                                        models.Payee.bank == body.bank).first()
    if dup:
        raise HTTPException(status_code=409, detail=f"{dup.name} is already saved with this account.")
    p = models.Payee(business_id=user.business_id, **body.model_dump())
    db.add(p)
    db.add(models.Notification(business_id=user.business_id, title="New payee added",
                               message=f"{p.name} ({p.bank} ····{p.account_number[-4:]}) was added to your payees.",
                               read=0, severity="info"))
    db.commit()
    db.refresh(p)
    return _payee_out(p)


@router.delete("/payees/{payee_id}")
def delete_payee(payee_id: int, user: models.User = Depends(get_current_user), db: Session = Depends(database.get_db)):
    p = db.query(models.Payee).filter(models.Payee.id == payee_id, models.Payee.business_id == user.business_id).first()
    if not p:
        raise HTTPException(status_code=404, detail="Payee not found.")
    active = db.query(models.ScheduledPayment).filter(models.ScheduledPayment.payee_id == p.id,
                                                      models.ScheduledPayment.status == "active").count()
    if active:
        raise HTTPException(status_code=409, detail="Cancel this payee's scheduled payments first.")
    db.delete(p)
    db.commit()
    return {"deleted": payee_id}


# --------------------------------------------------------------- transfers

class TransferIn(BaseModel):
    from_account_id: int
    to_account_id: Optional[int] = None
    payee_id: Optional[int] = None
    amount: Decimal = Field(gt=0)
    reference: Optional[str] = Field(default=None, max_length=140)
    category_id: Optional[int] = None
    password: Optional[str] = None


class TransferOut(BaseModel):
    transaction_id: int
    amount: float
    from_account_id: int
    from_balance: float
    to_account_id: Optional[int]
    to_balance: Optional[float]
    payee_id: Optional[int]
    timestamp: datetime
    message: str


@router.get("/limits")
def limits(user: models.User = Depends(get_current_user), db: Session = Depends(database.get_db)):
    sent = bank.sent_to_payees_today(db, user.business_id)
    return {
        "single_max": float(bank.MAX_SINGLE),
        "step_up_from": float(bank.STEP_UP_THRESHOLD),
        "daily_payee_limit": float(bank.DAILY_PAYEE_LIMIT),
        "sent_to_payees_today": float(sent),
        "remaining_today": float(max(Decimal(0), bank.DAILY_PAYEE_LIMIT - sent)),
    }


@router.post("/transfers", response_model=TransferOut, status_code=201)
def make_transfer(body: TransferIn, user: models.User = Depends(get_current_user), db: Session = Depends(database.get_db)):
    if body.payee_id is not None:
        _step_up(user, body.amount, body.password)
    try:
        r = bank.transfer(db, user.business_id, body.from_account_id, body.amount, body.reference,
                          to_account_id=body.to_account_id, payee_id=body.payee_id, category_id=body.category_id)
    except BankingError as e:
        db.rollback()
        _fail(e)
    target = "your other account" if body.to_account_id else "the payee"
    return TransferOut(
        transaction_id=r.debit.id, amount=float(r.debit.amount), from_account_id=body.from_account_id,
        from_balance=float(r.from_balance), to_account_id=body.to_account_id,
        to_balance=float(r.to_balance) if r.to_balance is not None else None, payee_id=body.payee_id,
        timestamp=r.debit.timestamp, message=f"RM {q(body.amount):,.2f} sent to {target}.",
    )


# -------------------------------------------------------- scheduled payments

class ScheduleIn(BaseModel):
    from_account_id: int
    to_account_id: Optional[int] = None
    payee_id: Optional[int] = None
    amount: Decimal = Field(gt=0, le=Decimal("1000000"))
    reference: Optional[str] = Field(default=None, max_length=140)
    frequency: Literal["once", "weekly", "monthly"] = "once"
    start_date: date
    password: Optional[str] = None


class ScheduleOut(BaseModel):
    id: int
    from_account_id: int
    to_account_id: Optional[int]
    payee_id: Optional[int]
    payee_name: Optional[str]
    amount: float
    reference: Optional[str]
    frequency: str
    next_date: date
    status: str
    last_error: Optional[str]
    runs: int


def _schedule_out(db: Session, s: models.ScheduledPayment) -> ScheduleOut:
    payee = db.get(models.Payee, s.payee_id) if s.payee_id else None
    return ScheduleOut(id=s.id, from_account_id=s.from_account_id, to_account_id=s.to_account_id, payee_id=s.payee_id,
                       payee_name=payee.name if payee else None, amount=float(s.amount), reference=s.reference,
                       frequency=s.frequency, next_date=s.next_date, status=s.status, last_error=s.last_error, runs=s.runs)


@router.get("/scheduled", response_model=List[ScheduleOut])
def list_scheduled(user: models.User = Depends(get_current_user), db: Session = Depends(database.get_db)):
    rows = (db.query(models.ScheduledPayment).filter(models.ScheduledPayment.business_id == user.business_id)
            .order_by(models.ScheduledPayment.status, models.ScheduledPayment.next_date).all())
    return [_schedule_out(db, s) for s in rows]


@router.post("/scheduled", response_model=ScheduleOut, status_code=201)
def create_scheduled(body: ScheduleIn, user: models.User = Depends(get_current_user), db: Session = Depends(database.get_db)):
    if (body.to_account_id is None) == (body.payee_id is None):
        raise HTTPException(status_code=400, detail="Choose either one of your accounts or a saved payee.")
    if body.start_date < date.today():
        raise HTTPException(status_code=400, detail="The first payment date can't be in the past.")
    if body.to_account_id == body.from_account_id:
        raise HTTPException(status_code=400, detail="Choose two different accounts.")
    _account(db, user.business_id, body.from_account_id)
    if body.to_account_id:
        _account(db, user.business_id, body.to_account_id)
    if body.payee_id:
        if not db.query(models.Payee).filter(models.Payee.id == body.payee_id, models.Payee.business_id == user.business_id).first():
            raise HTTPException(status_code=404, detail="Payee not found.")
        _step_up(user, body.amount, body.password)
    s = models.ScheduledPayment(business_id=user.business_id, from_account_id=body.from_account_id,
                                to_account_id=body.to_account_id, payee_id=body.payee_id, amount=q(body.amount),
                                reference=(body.reference or "").strip() or None, frequency=body.frequency,
                                next_date=body.start_date, status="active", runs=0)
    db.add(s)
    db.commit()
    db.refresh(s)
    return _schedule_out(db, s)


@router.post("/scheduled/{schedule_id}/cancel", response_model=ScheduleOut)
def cancel_scheduled(schedule_id: int, user: models.User = Depends(get_current_user), db: Session = Depends(database.get_db)):
    s = db.query(models.ScheduledPayment).filter(models.ScheduledPayment.id == schedule_id,
                                                 models.ScheduledPayment.business_id == user.business_id).first()
    if not s:
        raise HTTPException(status_code=404, detail="Scheduled payment not found.")
    if s.status in ("active", "failed"):
        s.status = "cancelled"
        db.commit()
    return _schedule_out(db, s)


@router.post("/scheduled/run-due")
def run_due(user: models.User = Depends(get_current_user), db: Session = Depends(database.get_db)):
    """Process this business's payments that are due today or earlier (the simulated bank's daily run)."""
    return {"processed": bank.run_due(db, user.business_id)}


# ------------------------------------------------------------------ budgets

class BudgetIn(BaseModel):
    monthly_limit: Decimal = Field(gt=0, le=Decimal("10000000"))


@router.get("/budgets")
def list_budgets(user: models.User = Depends(get_current_user), db: Session = Depends(database.get_db)):
    spent = bank.month_spend_by_category(db, user.business_id)
    budgets = {b.category_id: b for b in db.query(models.Budget).filter(models.Budget.business_id == user.business_id).all()}
    today = date.today()
    import calendar as _cal
    days_in_month = _cal.monthrange(today.year, today.month)[1]
    out = []
    for cat in db.query(models.Category).order_by(models.Category.name).all():
        if cat.name in ("Sales", "Transfer"):
            continue  # income and internal moves are not spending
        b = budgets.get(cat.id)
        s = spent.get(cat.id, Decimal(0))
        limit = q(b.monthly_limit) if b else None
        projected = q(s / today.day * days_in_month) if today.day else s
        out.append({
            "category_id": cat.id,
            "category": cat.name,
            "spent": float(s),
            "limit": float(limit) if limit is not None else None,
            "remaining": float(limit - s) if limit is not None else None,
            "projected": float(projected),
            "status": None if limit is None else ("over" if s > limit else "at_risk" if projected > limit else "on_track"),
        })
    return {"month": today.strftime("%B %Y"), "day": today.day, "days_in_month": days_in_month, "budgets": out}


@router.put("/budgets/{category_id}")
def set_budget(category_id: int, body: BudgetIn, user: models.User = Depends(get_current_user), db: Session = Depends(database.get_db)):
    if not db.get(models.Category, category_id):
        raise HTTPException(status_code=404, detail="Category not found.")
    b = db.query(models.Budget).filter(models.Budget.business_id == user.business_id, models.Budget.category_id == category_id).first()
    if b:
        b.monthly_limit = q(body.monthly_limit)
    else:
        db.add(models.Budget(business_id=user.business_id, category_id=category_id, monthly_limit=q(body.monthly_limit)))
    db.commit()
    return {"category_id": category_id, "monthly_limit": float(q(body.monthly_limit))}


@router.delete("/budgets/{category_id}")
def delete_budget(category_id: int, user: models.User = Depends(get_current_user), db: Session = Depends(database.get_db)):
    n = db.query(models.Budget).filter(models.Budget.business_id == user.business_id, models.Budget.category_id == category_id).delete()
    db.commit()
    return {"deleted": n}


# ------------------------------------------------------------ savings goals

class GoalIn(BaseModel):
    name: str = Field(min_length=2, max_length=80)
    target_amount: Decimal = Field(gt=0, le=Decimal("100000000"))
    account_id: int
    target_date: Optional[date] = None


class GoalMove(BaseModel):
    amount: Decimal = Field(gt=0)
    from_account_id: Optional[int] = None


def _goal_out(g: models.SavingsGoal, acct: Optional[models.Account]) -> dict:
    saved, target = Decimal(g.saved_amount or 0), Decimal(g.target_amount)
    monthly_needed = None
    if g.target_date and saved < target:
        months = max(1, (g.target_date.year - date.today().year) * 12 + g.target_date.month - date.today().month)
        monthly_needed = float(q((target - saved) / months))
    return {"id": g.id, "name": g.name, "account_id": g.account_id, "account_name": acct.name if acct else None,
            "target_amount": float(target), "saved_amount": float(saved),
            "progress": float(min(Decimal(1), saved / target)) if target else 0.0,
            "target_date": g.target_date.isoformat() if g.target_date else None, "monthly_needed": monthly_needed}


def _goal(db: Session, business_id: int, goal_id: int) -> models.SavingsGoal:
    g = db.query(models.SavingsGoal).filter(models.SavingsGoal.id == goal_id, models.SavingsGoal.business_id == business_id).first()
    if not g:
        raise HTTPException(status_code=404, detail="Goal not found.")
    return g


def _earmarked(db: Session, account_id: int, exclude: Optional[int] = None) -> Decimal:
    rows = db.query(models.SavingsGoal).filter(models.SavingsGoal.account_id == account_id).all()
    return sum((Decimal(r.saved_amount or 0) for r in rows if r.id != exclude), Decimal(0))


@router.get("/goals")
def list_goals(user: models.User = Depends(get_current_user), db: Session = Depends(database.get_db)):
    rows = db.query(models.SavingsGoal).filter(models.SavingsGoal.business_id == user.business_id).order_by(models.SavingsGoal.id).all()
    return [_goal_out(g, db.get(models.Account, g.account_id)) for g in rows]


@router.post("/goals", status_code=201)
def create_goal(body: GoalIn, user: models.User = Depends(get_current_user), db: Session = Depends(database.get_db)):
    acct = _account(db, user.business_id, body.account_id)
    if body.target_date and body.target_date <= date.today():
        raise HTTPException(status_code=400, detail="The target date must be in the future.")
    g = models.SavingsGoal(business_id=user.business_id, account_id=acct.id, name=body.name.strip(),
                           target_amount=q(body.target_amount), saved_amount=Decimal(0), target_date=body.target_date)
    db.add(g)
    db.commit()
    db.refresh(g)
    return _goal_out(g, acct)


@router.post("/goals/{goal_id}/contribute")
def contribute(goal_id: int, body: GoalMove, user: models.User = Depends(get_current_user), db: Session = Depends(database.get_db)):
    """Set money aside for a goal. From another account it is moved into the goal's account first."""
    g = _goal(db, user.business_id, goal_id)
    amount = q(body.amount)
    try:
        if body.from_account_id and body.from_account_id != g.account_id:
            bank.transfer(db, user.business_id, body.from_account_id, amount, f"Savings goal: {g.name}",
                          to_account_id=g.account_id, commit=False)
        acct = _account(db, user.business_id, g.account_id)
        free = Decimal(acct.balance or 0) - _earmarked(db, acct.id, exclude=g.id) - Decimal(g.saved_amount or 0)
        if amount > free:
            raise BankingError(f"Only RM {max(Decimal(0), q(free)):,.2f} in {acct.name} is not already set aside.", 409)
        g.saved_amount = q(Decimal(g.saved_amount or 0) + amount)
        db.commit()
    except BankingError as e:
        db.rollback()
        _fail(e)
    db.refresh(g)
    return _goal_out(g, db.get(models.Account, g.account_id))


@router.post("/goals/{goal_id}/release")
def release(goal_id: int, body: GoalMove, user: models.User = Depends(get_current_user), db: Session = Depends(database.get_db)):
    """Release money from a goal back to everyday use (it stays in the same account)."""
    g = _goal(db, user.business_id, goal_id)
    amount = q(body.amount)
    if amount > Decimal(g.saved_amount or 0):
        raise HTTPException(status_code=409, detail="That is more than this goal holds.")
    g.saved_amount = q(Decimal(g.saved_amount) - amount)
    db.commit()
    return _goal_out(g, db.get(models.Account, g.account_id))


@router.delete("/goals/{goal_id}")
def delete_goal(goal_id: int, user: models.User = Depends(get_current_user), db: Session = Depends(database.get_db)):
    g = _goal(db, user.business_id, goal_id)
    db.delete(g)
    db.commit()
    return {"deleted": goal_id}


# ------------------------------------------------------------ card controls

class ControlsIn(BaseModel):
    frozen: Optional[bool] = None
    online_payments: Optional[bool] = None
    contactless: Optional[bool] = None
    atm_withdrawals: Optional[bool] = None
    daily_limit: Optional[Decimal] = Field(default=None, ge=0, le=Decimal("50000"))


def _controls_out(card: models.Card, c: Optional[models.CardControl]) -> dict:
    return {"card_id": card.id, "last_four": card.last_four, "status": card.status,
            "frozen": bool(c.frozen) if c else False,
            "online_payments": bool(c.online_payments) if c else True,
            "contactless": bool(c.contactless) if c else True,
            "atm_withdrawals": bool(c.atm_withdrawals) if c else True,
            "daily_limit": float(c.daily_limit) if c else 5000.0}


@router.get("/cards/controls")
def list_controls(user: models.User = Depends(get_current_user), db: Session = Depends(database.get_db)):
    cards = db.query(models.Card).filter(models.Card.business_id == user.business_id).order_by(models.Card.id).all()
    ctl = {c.card_id: c for c in db.query(models.CardControl).filter(models.CardControl.card_id.in_([c.id for c in cards] or [0])).all()}
    return [_controls_out(card, ctl.get(card.id)) for card in cards]


@router.put("/cards/{card_id}/controls")
def update_controls(card_id: int, body: ControlsIn, user: models.User = Depends(get_current_user), db: Session = Depends(database.get_db)):
    card = db.query(models.Card).filter(models.Card.id == card_id, models.Card.business_id == user.business_id).first()
    if not card:
        raise HTTPException(status_code=404, detail="Card not found.")
    if card.status == "blocked":
        raise HTTPException(status_code=409, detail="This card is permanently blocked; its settings can't change.")
    c = db.query(models.CardControl).filter(models.CardControl.card_id == card.id).first()
    if not c:
        c = models.CardControl(card_id=card.id, frozen=False, online_payments=True, contactless=True,
                               atm_withdrawals=True, daily_limit=Decimal("5000"))
        db.add(c)
    changes = body.model_dump(exclude_none=True)
    if "frozen" in changes and changes["frozen"] != bool(c.frozen):
        db.add(models.Notification(business_id=user.business_id,
                                   title="Card frozen" if changes["frozen"] else "Card unfrozen",
                                   message=f"Card ····{card.last_four} was {'frozen' if changes['frozen'] else 'unfrozen'}.",
                                   read=0, severity="warning" if changes["frozen"] else "info"))
    for k, v in changes.items():
        setattr(c, k, q(v) if k == "daily_limit" else v)
    db.commit()
    db.refresh(c)
    return _controls_out(card, c)


# --------------------------------------------------------------- statements

_FORMULA = re.compile(r"^[=+\-@\t\r]")


def _cell(v: Optional[str]) -> str:
    v = v or ""
    return "'" + v if _FORMULA.match(v) else v  # stop spreadsheet formula injection


@router.get("/statements/{account_id}.csv")
def statement_csv(account_id: int, start: Optional[date] = Query(None), end: Optional[date] = Query(None),
                  user: models.User = Depends(get_current_user), db: Session = Depends(database.get_db)):
    acct = _account(db, user.business_id, account_id)
    end = end or date.today()
    start = start or date(end.year, end.month, 1)
    if start > end:
        raise HTTPException(status_code=400, detail="The start date must be before the end date.")
    s_dt = datetime.combine(start, time.min).replace(tzinfo=timezone.utc)
    e_dt = datetime.combine(end, time.max).replace(tzinfo=timezone.utc)
    rows = (
        db.query(models.LedgerEntry, models.Transaction, models.Category)
        .join(models.Transaction, models.Transaction.id == models.LedgerEntry.transaction_id)
        .outerjoin(models.Category, models.Category.id == models.Transaction.category_id)
        .filter(models.LedgerEntry.account_id == acct.id, models.LedgerEntry.entry_date >= s_dt, models.LedgerEntry.entry_date <= e_dt)
        .order_by(models.LedgerEntry.entry_date, models.LedgerEntry.id)
        .all()
    )
    buf = io.StringIO()
    w = csv.writer(buf)
    w.writerow(["FinMind statement", _cell(acct.name), f"{start.isoformat()} to {end.isoformat()}"])
    w.writerow([])
    w.writerow(["Date", "Description", "Merchant", "Category", "Money in (RM)", "Money out (RM)", "Balance (RM)"])
    money_in = money_out = Decimal(0)
    for le, tx, cat in rows:
        amt = Decimal(tx.amount)
        credit = tx.type == models.TransactionType.CREDIT
        money_in += amt if credit else 0
        money_out += 0 if credit else amt
        w.writerow([le.entry_date.date().isoformat() if le.entry_date else "", _cell(tx.description), _cell(tx.merchant),
                    _cell(cat.name if cat else ""), f"{amt:.2f}" if credit else "", "" if credit else f"{amt:.2f}",
                    f"{Decimal(le.running_balance):.2f}"])
    w.writerow([])
    w.writerow(["Total money in", "", "", "", f"{money_in:.2f}", "", ""])
    w.writerow(["Total money out", "", "", "", "", f"{money_out:.2f}", ""])
    safe = re.sub(r"[^A-Za-z0-9]+", "-", acct.name).strip("-").lower() or "account"
    return Response(content=buf.getvalue(), media_type="text/csv",
                    headers={"Content-Disposition": f'attachment; filename="finmind-{safe}-{start}-{end}.csv"'})


# ----------------------------------------------------------- recurring bills

@router.get("/recurring")
def recurring(user: models.User = Depends(get_current_user), db: Session = Depends(database.get_db)):
    items = bank.detect_recurring(db, user.business_id)
    return {"items": items, "monthly_total": round(sum(i["monthly_cost"] for i in items), 2)}
