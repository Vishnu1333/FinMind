/** Types for the everyday-banking API (/banking/*). */

export interface Account {
  id: number;
  name: string;
  balance: number;
}

export interface Payee {
  id: number;
  name: string;
  bank: string;
  account_masked: string;
  default_reference: string | null;
}

export interface Limits {
  single_max: number;
  step_up_from: number;
  daily_payee_limit: number;
  sent_to_payees_today: number;
  remaining_today: number;
}

export interface TransferResult {
  transaction_id: number;
  amount: number;
  from_account_id: number;
  from_balance: number;
  to_account_id: number | null;
  to_balance: number | null;
  payee_id: number | null;
  timestamp: string;
  message: string;
}

export interface Scheduled {
  id: number;
  from_account_id: number;
  to_account_id: number | null;
  payee_id: number | null;
  payee_name: string | null;
  amount: number;
  reference: string | null;
  frequency: 'once' | 'weekly' | 'monthly';
  next_date: string;
  status: 'active' | 'completed' | 'cancelled' | 'failed';
  last_error: string | null;
  runs: number;
}

export interface BudgetRow {
  category_id: number;
  category: string;
  spent: number;
  limit: number | null;
  remaining: number | null;
  projected: number;
  status: 'over' | 'at_risk' | 'on_track' | null;
}

export interface BudgetsResponse {
  month: string;
  day: number;
  days_in_month: number;
  budgets: BudgetRow[];
}

export interface Goal {
  id: number;
  name: string;
  account_id: number;
  account_name: string | null;
  target_amount: number;
  saved_amount: number;
  progress: number;
  target_date: string | null;
  monthly_needed: number | null;
}

export interface RecurringItem {
  merchant: string;
  category: string | null;
  cadence: 'monthly' | 'weekly';
  average_amount: number;
  monthly_cost: number;
  occurrences: number;
  last_date: string;
  next_expected: string;
}

export interface CardControls {
  card_id: number;
  last_four: string;
  status: string;
  frozen: boolean;
  online_payments: boolean;
  contactless: boolean;
  atm_withdrawals: boolean;
  daily_limit: number;
}

/** Local date as YYYY-MM-DD (not UTC), for date inputs. */
export function isoDay(d = new Date()): string {
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${d.getFullYear()}-${m}-${day}`;
}

/** Parse a money input: digits with an optional 2-decimal part; null if invalid. */
export function parseAmount(text: string): number | null {
  const t = text.replace(/[,\s]/g, '');
  if (!/^\d+(\.\d{1,2})?$/.test(t)) return null;
  const n = Number(t);
  return n > 0 ? n : null;
}

/** Local date `days` from today as YYYY-MM-DD. */
export function isoDayFromToday(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return isoDay(d);
}
