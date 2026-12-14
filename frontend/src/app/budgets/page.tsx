'use client';

import { useMemo, useState } from 'react';
import { CalendarClock, Flag, PiggyBank, Plus, Receipt, Target, Trash2 } from 'lucide-react';
import { useApi } from '@/hooks/useApi';
import { api, apiErrorMessage } from '@/lib/api';
import { formatDate, formatMYR } from '@/lib/format';
import { Badge, Button, Card, CardHeader, Input, Modal, Select, Skeleton, cn } from '@/components/ui';
import { EmptyState, ErrorState, PageHeader } from '@/components/states';
import { isoDayFromToday, parseAmount, type BudgetRow, type BudgetsResponse, type Goal, type RecurringItem } from '@/lib/banking';

interface AccountRow {
  id: number;
  name: string;
  balance: number;
}

function Field({ label, children, hint }: { label: string; children: React.ReactNode; hint?: string }) {
  return (
    <label className="block">
      <span className="block text-[13px] font-medium text-ink-700 mb-1.5">{label}</span>
      {children}
      {hint && <span className="block text-[12px] text-ink-500 mt-1.5">{hint}</span>}
    </label>
  );
}

// ------------------------------------------------------------------ budgets

const BUDGET_TONE = {
  over: { bar: 'bg-negative-500', badge: 'negative', label: 'Over budget' },
  at_risk: { bar: 'bg-caution-500', badge: 'caution', label: 'May go over' },
  on_track: { bar: 'bg-primary-600', badge: 'positive', label: 'On track' },
} as const;

function Budgets({ data, onChange }: { data: BudgetsResponse; onChange: () => void }) {
  const [editing, setEditing] = useState<BudgetRow | null>(null);
  const [limitText, setLimitText] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const withLimit = data.budgets.filter((b) => b.limit !== null);
  const without = data.budgets.filter((b) => b.limit === null);
  const totalLimit = withLimit.reduce((s, b) => s + (b.limit ?? 0), 0);
  const totalSpent = withLimit.reduce((s, b) => s + b.spent, 0);
  const monthPct = (data.day / data.days_in_month) * 100;

  const open = (b: BudgetRow) => {
    setEditing(b);
    setLimitText(b.limit ? String(b.limit) : String(Math.max(100, Math.ceil(b.projected / 100) * 100)));
    setError('');
  };
  const save = async () => {
    const v = parseAmount(limitText);
    if (!editing || !v) return;
    setBusy(true);
    try {
      await api.put(`/banking/budgets/${editing.category_id}`, { monthly_limit: v.toFixed(2) });
      setEditing(null);
      onChange();
    } catch (e) {
      setError(apiErrorMessage(e, 'the budget'));
    } finally {
      setBusy(false);
    }
  };
  const remove = async () => {
    if (!editing) return;
    setBusy(true);
    try {
      await api.delete(`/banking/budgets/${editing.category_id}`);
      setEditing(null);
      onChange();
    } catch (e) {
      setError(apiErrorMessage(e, 'the budget'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card>
      <CardHeader
        accuracy="records"
        title={`Budgets · ${data.month}`}
        subtitle={
          withLimit.length
            ? `${formatMYR(totalSpent)} of ${formatMYR(totalLimit)} spent · day ${data.day} of ${data.days_in_month}`
            : 'Set a monthly limit for any spending category.'
        }
      />
      <div className="px-6 pb-2">
        {withLimit.length > 0 && (
          <div className="relative h-2 rounded-full bg-ink-100 overflow-hidden mb-5" aria-hidden>
            <div
              className={cn('h-full rounded-full grow-x', totalSpent > totalLimit ? 'bg-negative-500' : 'bg-primary-600')}
              style={{ width: `${Math.min(100, (totalSpent / totalLimit) * 100)}%` }}
            />
            <span className="absolute top-0 bottom-0 w-px bg-ink-500" style={{ left: `${monthPct}%` }} title="Today" />
          </div>
        )}
      </div>
      <ul className="divide-y divide-line list-stagger">
        {withLimit.map((b) => {
          const tone = BUDGET_TONE[b.status ?? 'on_track'];
          const pct = Math.min(100, (b.spent / (b.limit || 1)) * 100);
          return (
            <li key={b.category_id}>
              <button type="button" onClick={() => open(b)} className="w-full text-left px-6 py-4 hover:bg-surface-soft/60 transition-colors focus-ring">
                <div className="flex items-center justify-between gap-3">
                  <p className="text-[14px] font-medium text-ink-950">{b.category}</p>
                  <Badge tone={tone.badge}>{tone.label}</Badge>
                </div>
                <div className="mt-2.5 h-1.5 rounded-full bg-ink-100 overflow-hidden">
                  <div className={cn('h-full rounded-full grow-x', tone.bar)} style={{ width: `${pct}%` }} />
                </div>
                <div className="mt-2 flex justify-between text-[12.5px] text-ink-500 tabular">
                  <span>
                    {formatMYR(b.spent)} of {formatMYR(b.limit)}
                  </span>
                  <span>
                    {b.remaining !== null && b.remaining >= 0 ? `${formatMYR(b.remaining)} left` : `${formatMYR(-(b.remaining ?? 0))} over`} · projected{' '}
                    {formatMYR(b.projected)}
                  </span>
                </div>
              </button>
            </li>
          );
        })}
      </ul>
      {without.length > 0 && (
        <div className="px-6 py-4 border-t border-line">
          <p className="text-[12px] font-medium text-ink-500 mb-2.5">No budget yet</p>
          <div className="flex flex-wrap gap-2">
            {without.map((b) => (
              <button
                key={b.category_id}
                type="button"
                onClick={() => open(b)}
                className="press focus-ring inline-flex items-center gap-1.5 h-8 px-3 rounded-full border border-line text-[12.5px] text-ink-700 hover:bg-surface-soft"
              >
                <Plus className="w-3.5 h-3.5" /> {b.category}
                {b.spent > 0 && <span className="text-ink-400 tabular">· {formatMYR(b.spent, true)}</span>}
              </button>
            ))}
          </div>
        </div>
      )}

      <Modal
        open={!!editing}
        onClose={() => !busy && setEditing(null)}
        title={editing?.limit ? `${editing.category} budget` : `Set a ${editing?.category ?? ''} budget`}
        footer={
          <>
            {editing?.limit ? (
              <Button variant="ghost" onClick={remove} disabled={busy} className="mr-auto">
                <Trash2 className="w-4 h-4" /> Remove
              </Button>
            ) : null}
            <Button variant="secondary" onClick={() => setEditing(null)} disabled={busy}>
              Cancel
            </Button>
            <Button onClick={save} loading={busy} disabled={!parseAmount(limitText)}>
              Save
            </Button>
          </>
        }
      >
        {editing && (
          <div className="space-y-4">
            <Field
              label="Monthly limit (RM)"
              hint={`Spent this month: ${formatMYR(editing.spent)} · at this pace: ${formatMYR(editing.projected)}`}
            >
              <Input inputMode="decimal" value={limitText} onChange={(e) => setLimitText(e.target.value)} className="tabular text-[16px]" />
            </Field>
            {error && <p className="text-[13px] text-negative-600" role="alert">{error}</p>}
          </div>
        )}
      </Modal>
    </Card>
  );
}

// -------------------------------------------------------------------- goals

function Ring({ value }: { value: number }) {
  const r = 26;
  const c = 2 * Math.PI * r;
  return (
    <svg viewBox="0 0 64 64" className="w-16 h-16 -rotate-90" aria-hidden>
      <circle cx="32" cy="32" r={r} fill="none" stroke="var(--ink-100)" strokeWidth="6" />
      <circle
        cx="32"
        cy="32"
        r={r}
        fill="none"
        stroke="var(--primary-600)"
        strokeWidth="6"
        strokeLinecap="round"
        strokeDasharray={c}
        strokeDashoffset={c * (1 - value)}
        style={{ transition: 'stroke-dashoffset 900ms var(--ease-out)' }}
      />
    </svg>
  );
}

function Goals({ goals, accounts, onChange }: { goals: Goal[]; accounts: AccountRow[]; onChange: () => void }) {
  const [creating, setCreating] = useState(false);
  const [form, setForm] = useState({ name: '', target: '', account: 0, date: '' });
  const [moving, setMoving] = useState<{ goal: Goal; mode: 'add' | 'release' } | null>(null);
  const [moveText, setMoveText] = useState('');
  const [moveFrom, setMoveFrom] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const savingsId = accounts.find((a) => /saving/i.test(a.name))?.id ?? accounts[0]?.id ?? 0;

  const create = async () => {
    const t = parseAmount(form.target);
    if (!t || form.name.trim().length < 2) return;
    setBusy(true);
    setError('');
    try {
      await api.post('/banking/goals', {
        name: form.name.trim(),
        target_amount: t.toFixed(2),
        account_id: form.account || savingsId,
        target_date: form.date || null,
      });
      setCreating(false);
      setForm({ name: '', target: '', account: 0, date: '' });
      onChange();
    } catch (e) {
      setError(apiErrorMessage(e, 'the goal'));
    } finally {
      setBusy(false);
    }
  };

  const move = async () => {
    const v = parseAmount(moveText);
    if (!moving || !v) return;
    setBusy(true);
    setError('');
    try {
      await api.post(`/banking/goals/${moving.goal.id}/${moving.mode === 'add' ? 'contribute' : 'release'}`, {
        amount: v.toFixed(2),
        from_account_id: moving.mode === 'add' ? moveFrom || moving.goal.account_id : null,
      });
      setMoving(null);
      onChange();
    } catch (e) {
      setError(apiErrorMessage(e, 'the goal'));
    } finally {
      setBusy(false);
    }
  };

  const removeGoal = async (g: Goal) => {
    try {
      await api.delete(`/banking/goals/${g.id}`);
      onChange();
    } catch (e) {
      setError(apiErrorMessage(e, 'the goal'));
    }
  };

  return (
    <Card>
      <CardHeader
        accuracy="records"
        title="Savings goals"
        subtitle="Set money aside for tax, equipment or a rainy day."
        action={
          <Button size="sm" onClick={() => { setCreating(true); setError(''); }} disabled={accounts.length === 0}>
            <Plus className="w-3.5 h-3.5" /> New goal
          </Button>
        }
      />
      {goals.length === 0 ? (
        <EmptyState icon={<PiggyBank className="w-6 h-6" />} title="No goals yet" description="Create a goal and watch it fill up." />
      ) : (
        <div className="grid sm:grid-cols-2 gap-4 px-6 pb-6 list-stagger">
          {goals.map((g) => (
            <div key={g.id} className="rounded-2xl border border-line p-4 bg-surface-elevated">
              <div className="flex items-center gap-4">
                <div className="relative shrink-0">
                  <Ring value={g.progress} />
                  <span className="absolute inset-0 flex items-center justify-center text-[12.5px] font-semibold text-ink-950 tabular">
                    {Math.round(g.progress * 100)}%
                  </span>
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-[14.5px] font-semibold text-ink-950 truncate">{g.name}</p>
                  <p className="text-[12.5px] text-ink-500 tabular">
                    {formatMYR(g.saved_amount)} of {formatMYR(g.target_amount)}
                  </p>
                  <p className="text-[12px] text-ink-400 mt-0.5 flex items-center gap-1">
                    {g.target_date ? (
                      <>
                        <Flag className="w-3 h-3" /> by {formatDate(g.target_date)}
                        {g.monthly_needed ? ` · ${formatMYR(g.monthly_needed)}/month` : ''}
                      </>
                    ) : (
                      <>In {g.account_name}</>
                    )}
                  </p>
                </div>
              </div>
              <div className="mt-4 flex gap-2">
                <Button size="sm" className="flex-1" onClick={() => { setMoving({ goal: g, mode: 'add' }); setMoveText(''); setMoveFrom(g.account_id); setError(''); }}>
                  Add money
                </Button>
                <Button size="sm" variant="secondary" className="flex-1" disabled={g.saved_amount <= 0} onClick={() => { setMoving({ goal: g, mode: 'release' }); setMoveText(''); setError(''); }}>
                  Release
                </Button>
                <Button size="sm" variant="ghost" aria-label={`Delete ${g.name}`} onClick={() => removeGoal(g)}>
                  <Trash2 className="w-4 h-4" />
                </Button>
              </div>
            </div>
          ))}
        </div>
      )}
      {error && !creating && !moving && <p className="px-6 pb-4 text-[13px] text-negative-600" role="alert">{error}</p>}

      <Modal
        open={creating}
        onClose={() => !busy && setCreating(false)}
        title="New savings goal"
        footer={
          <>
            <Button variant="secondary" onClick={() => setCreating(false)} disabled={busy}>
              Cancel
            </Button>
            <Button onClick={create} loading={busy} disabled={!parseAmount(form.target) || form.name.trim().length < 2}>
              Create goal
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <Field label="Name">
            <Input value={form.name} maxLength={80} placeholder="e.g. SST reserve" onChange={(e) => setForm({ ...form, name: e.target.value })} />
          </Field>
          <div className="grid sm:grid-cols-2 gap-4">
            <Field label="Target (RM)">
              <Input inputMode="decimal" value={form.target} onChange={(e) => setForm({ ...form, target: e.target.value })} className="tabular" />
            </Field>
            <Field label="Target date (optional)">
              <Input type="date" min={isoDayFromToday(1)} value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} />
            </Field>
          </div>
          <Field label="Keep the money in" hint="The goal sets money aside inside this account.">
            <Select value={form.account || savingsId} onChange={(e) => setForm({ ...form, account: Number(e.target.value) })}>
              {accounts.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}
                </option>
              ))}
            </Select>
          </Field>
          {error && <p className="text-[13px] text-negative-600" role="alert">{error}</p>}
        </div>
      </Modal>

      <Modal
        open={!!moving}
        onClose={() => !busy && setMoving(null)}
        title={moving?.mode === 'add' ? `Add to ${moving.goal.name}` : `Release from ${moving?.goal.name ?? ''}`}
        footer={
          <>
            <Button variant="secondary" onClick={() => setMoving(null)} disabled={busy}>
              Cancel
            </Button>
            <Button onClick={move} loading={busy} disabled={!parseAmount(moveText)}>
              {moving?.mode === 'add' ? 'Add money' : 'Release'}
            </Button>
          </>
        }
      >
        {moving && (
          <div className="space-y-4">
            <Field label="Amount (RM)">
              <Input inputMode="decimal" value={moveText} onChange={(e) => setMoveText(e.target.value)} className="tabular text-[16px]" />
            </Field>
            {moving.mode === 'add' ? (
              <Field
                label="From"
                hint={moveFrom !== moving.goal.account_id ? `The money moves into ${moving.goal.account_name}.` : 'Sets aside money already in this account.'}
              >
                <Select value={moveFrom} onChange={(e) => setMoveFrom(Number(e.target.value))}>
                  {accounts.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name} — {formatMYR(a.balance)}
                    </option>
                  ))}
                </Select>
              </Field>
            ) : (
              <p className="text-[12.5px] text-ink-500">The money stays in {moving.goal.account_name}; it is just no longer set aside.</p>
            )}
            {error && <p className="text-[13px] text-negative-600" role="alert">{error}</p>}
          </div>
        )}
      </Modal>
    </Card>
  );
}

// ---------------------------------------------------------- recurring bills

function Recurring({ items, total }: { items: RecurringItem[]; total: number }) {
  return (
    <Card>
      <CardHeader
        accuracy="records"
        title="Bills & subscriptions"
        subtitle={items.length ? `Found in your last 6 months · about ${formatMYR(total)} a month` : 'Regular payments found in your history appear here.'}
      />
      {items.length === 0 ? (
        <EmptyState icon={<Receipt className="w-6 h-6" />} title="No regular bills found" description="FinMind looks for the same merchant charged regularly with a steady amount." />
      ) : (
        <ul className="divide-y divide-line list-stagger">
          {items.map((r) => (
            <li key={r.merchant} className="flex items-center gap-3 px-6 py-3.5">
              <span className="w-10 h-10 rounded-full bg-surface-soft text-primary-600 flex items-center justify-center">
                <CalendarClock className="w-4.5 h-4.5" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-[14px] font-medium text-ink-950 truncate">{r.merchant}</p>
                <p className="text-[12.5px] text-ink-500">
                  {r.cadence === 'monthly' ? 'Monthly' : 'Weekly'}
                  {r.category ? ` · ${r.category}` : ''} · next around {formatDate(r.next_expected)}
                </p>
              </div>
              <div className="text-right">
                <p className="text-[14px] font-semibold text-ink-950 tabular">{formatMYR(r.average_amount)}</p>
                <p className="text-[11.5px] text-ink-400">{r.occurrences} payments</p>
              </div>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

// ---------------------------------------------------------------------- page

export default function BudgetsPage() {
  const [refresh, setRefresh] = useState(0);
  const budgets = useApi<BudgetsResponse>('/banking/budgets', [refresh]);
  const goals = useApi<Goal[]>('/banking/goals', [refresh]);
  const accounts = useApi<AccountRow[]>('/accounts', [refresh]);
  const recurring = useApi<{ items: RecurringItem[]; monthly_total: number }>('/banking/recurring');
  const bump = () => setRefresh((n) => n + 1);
  const accts = useMemo(() => (accounts.data ?? []).map((a) => ({ ...a, balance: Number(a.balance) })), [accounts.data]);

  return (
    <div className="space-y-6">
      <PageHeader accuracy="records"
        icon={<Target className="w-5 h-5" />}
        eyebrow="Banking"
        title="Budgets & Goals"
        subtitle="Monthly spending limits, savings goals and the bills you pay regularly."
      />
      <div className="grid xl:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)] gap-6 items-start">
        <div className="space-y-6 min-w-0">
          {budgets.loading && !budgets.data ? (
            <Skeleton className="h-96 rounded-2xl" />
          ) : budgets.error ? (
            <ErrorState message={apiErrorMessage(budgets.error, 'budgets')} onRetry={budgets.refetch} />
          ) : budgets.data ? (
            <Budgets data={budgets.data} onChange={bump} />
          ) : null}
        </div>
        <div className="space-y-6 min-w-0">
          {goals.loading && !goals.data ? (
            <Skeleton className="h-64 rounded-2xl" />
          ) : goals.error ? (
            <ErrorState message={apiErrorMessage(goals.error, 'goals')} onRetry={goals.refetch} />
          ) : (
            <Goals goals={goals.data ?? []} accounts={accts} onChange={bump} />
          )}
          {recurring.loading && !recurring.data ? (
            <Skeleton className="h-64 rounded-2xl" />
          ) : recurring.error ? (
            <ErrorState message={apiErrorMessage(recurring.error, 'bills')} onRetry={recurring.refetch} />
          ) : (
            <Recurring items={recurring.data?.items ?? []} total={recurring.data?.monthly_total ?? 0} />
          )}
        </div>
      </div>
    </div>
  );
}
