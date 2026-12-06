"""Everyday-banking tables: payees, scheduled payments, budgets, savings goals
and card controls.

These are new tables only; no existing table is altered. Every row is scoped
to a business, and every money movement still goes through the existing
transactions + ledger_entries tables so balances, analytics and forecasts
stay authoritative.
"""

from sqlalchemy import Boolean, Column, Date, DateTime, ForeignKey, Integer, Numeric, String, UniqueConstraint
from sqlalchemy.sql import func

from backend.app.db import Base


class Payee(Base):
    __tablename__ = "payees"
    id = Column(Integer, primary_key=True, index=True)
    business_id = Column(Integer, ForeignKey("businesses.id", ondelete="CASCADE"), nullable=False, index=True)
    name = Column(String, nullable=False)
    bank = Column(String, nullable=False)
    account_number = Column(String(34), nullable=False)
    default_reference = Column(String(140), nullable=True)
    created_at = Column(DateTime(timezone=True), server_default=func.now(), nullable=True)


class ScheduledPayment(Base):
    __tablename__ = "scheduled_payments"
    id = Column(Integer, primary_key=True, index=True)
    business_id = Column(Integer, ForeignKey("businesses.id", ondelete="CASCADE"), nullable=False, index=True)
    from_account_id = Column(Integer, ForeignKey("accounts.id", ondelete="CASCADE"), nullable=False)
    to_account_id = Column(Integer, ForeignKey("accounts.id", ondelete="CASCADE"), nullable=True)
    payee_id = Column(Integer, ForeignKey("payees.id", ondelete="CASCADE"), nullable=True)
    amount = Column(Numeric(12, 2), nullable=False)
    reference = Column(String(140), nullable=True)
    frequency = Column(String(10), nullable=False, default="once")  # once | weekly | monthly
    next_date = Column(Date, nullable=False)
    status = Column(String(12), nullable=False, default="active")  # active | completed | cancelled | failed
    last_error = Column(String, nullable=True)
    runs = Column(Integer, nullable=False, default=0)
    created_at = Column(DateTime(timezone=True), server_default=func.now(), nullable=True)


class Budget(Base):
    __tablename__ = "budgets"
    __table_args__ = (UniqueConstraint("business_id", "category_id", name="uq_budget_business_category"),)
    id = Column(Integer, primary_key=True, index=True)
    business_id = Column(Integer, ForeignKey("businesses.id", ondelete="CASCADE"), nullable=False, index=True)
    category_id = Column(Integer, ForeignKey("categories.id", ondelete="CASCADE"), nullable=False)
    monthly_limit = Column(Numeric(12, 2), nullable=False)
    created_at = Column(DateTime(timezone=True), server_default=func.now(), nullable=True)


class SavingsGoal(Base):
    __tablename__ = "savings_goals"
    id = Column(Integer, primary_key=True, index=True)
    business_id = Column(Integer, ForeignKey("businesses.id", ondelete="CASCADE"), nullable=False, index=True)
    account_id = Column(Integer, ForeignKey("accounts.id", ondelete="CASCADE"), nullable=False)
    name = Column(String(80), nullable=False)
    target_amount = Column(Numeric(12, 2), nullable=False)
    saved_amount = Column(Numeric(12, 2), nullable=False, default=0)
    target_date = Column(Date, nullable=True)
    created_at = Column(DateTime(timezone=True), server_default=func.now(), nullable=True)


class CardControl(Base):
    __tablename__ = "card_controls"
    id = Column(Integer, primary_key=True, index=True)
    card_id = Column(Integer, ForeignKey("cards.id", ondelete="CASCADE"), nullable=False, unique=True)
    frozen = Column(Boolean, nullable=False, default=False)
    online_payments = Column(Boolean, nullable=False, default=True)
    contactless = Column(Boolean, nullable=False, default=True)
    atm_withdrawals = Column(Boolean, nullable=False, default=True)
    daily_limit = Column(Numeric(12, 2), nullable=False, default=5000)
    updated_at = Column(DateTime(timezone=True), server_default=func.now(), onupdate=func.now(), nullable=True)
