/** Shapes returned by the FinMind backend (same as the website's). */

export interface Me {
  id: number;
  email: string;
  business_id: number;
  business_name: string;
}

export interface Summary {
  currency: string;
  accounts: { account_id: number; name: string; balance: string }[];
  total_balance: string;
  total_income: string;
  total_expenses: string;
  net_cash_flow: string;
  transaction_count?: number;
}

export interface Runway {
  months: string | null;
  insufficient_data: boolean;
  message: string | null;
}

export interface DailyCashFlow {
  days: number;
  series: { date: string; income: string; expenses: string; net: string }[];
}

export interface Transaction {
  id: number;
  account_id?: number;
  amount: number;
  description: string | null;
  merchant: string | null;
  timestamp: string;
  type: string;
  category_id?: number | null;
  category_name: string | null;
}

export interface Category {
  id: number;
  name: string;
}

export interface Card {
  id: number;
  last_four: string;
  status: string;
}

export interface Notification {
  id: number;
  title: string;
  message: string;
  read: boolean;
  severity: string;
}

export interface Citation {
  index: number;
  title: string;
  url: string;
  source?: string | null;
  published_date?: string | null;
}

export interface Provenance {
  type:
    | 'verified_data'
    | 'ai_explanation'
    | 'web_verified'
    | 'unverified_model'
    | 'local_model'
    | 'deterministic_fallback'
    | 'policy'
    | 'unable_to_verify';
  label: string;
  source: string;
  verified: string[];
  citations: Citation[];
  notes: string[];
  checked_at: string;
  region?: string | null;
}

export interface AssistantReply {
  response: string;
  grounded: boolean;
  provider: string;
  refused: boolean;
  route?: string | null;
  route_class?: string | null;
  provenance?: Provenance | null;
}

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

