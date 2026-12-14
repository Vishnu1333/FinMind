'use client';

import { useEffect, useMemo, useState } from 'react';
import {
  ArrowDownUp,
  ArrowRight,
  CalendarClock,
  CheckCircle2,
  Landmark,
  Lock,
  Plus,
  Repeat,
  Send,
  ShieldCheck,
  Trash2,
  UserRound,
  XCircle,
} from 'lucide-react';
import { useApi } from '@/hooks/useApi';
import { api, apiErrorMessage } from '@/lib/api';
import { formatDate, formatMYR } from '@/lib/format';
import { Badge, Button, Card, CardHeader, Input, Modal, Select, Skeleton, Tabs, cn } from '@/components/ui';
import { EmptyState, ErrorState, PageHeader } from '@/components/states';
import {
  isoDay,
  parseAmount,
  type Account,
  type Limits,
  type Payee,
  type Scheduled,
  type TransferResult,
} from '@/lib/banking';

const MALAYSIAN_BANKS = [
  'Maybank', 'CIMB Bank', 'Public Bank', 'RHB Bank', 'Hong Leong Bank', 'AmBank', 'Bank Islam',
  'Bank Rakyat', 'OCBC Bank', 'UOB Malaysia', 'HSBC Malaysia', 'Standard Chartered', 'Alliance Bank', 'Affin Bank', 'BSN',
];

interface Category {
  id: number;
  name: string;
}

type Dest = { kind: 'account'; id: number } | { kind: 'payee'; id: number };

function Field({ label, children, hint }: { label: string; children: React.ReactNode; hint?: React.ReactNode }) {
  return (
    <label className="block">
      <span className="block text-[13px] font-medium text-ink-700 mb-1.5">{label}</span>
      {children}
      {hint && <span className="block text-[12px] text-ink-500 mt-1.5">{hint}</span>}
    </label>
  );
}

// ---------------------------------------------------------------- send money

function SendMoney({
  accounts,
  payees,
  limits,
  categories,
  onDone,
}: {
  accounts: Account[];
  payees: Payee[];
  limits: Limits | null;
  categories: Category[];
  onDone: () => void;
}) {
  const [fromId, setFromId] = useState<number>(accounts[0]?.id ?? 0);
  const [dest, setDest] = useState<string>(() => {
    const other = accounts.find((a) => a.id !== accounts[0]?.id);
    return other ? `account:${other.id}` : payees[0] ? `payee:${payees[0].id}` : '';
  });
  const [amountText, setAmountText] = useState('');
  const [reference, setReference] = useState('');
  const [categoryId, setCategoryId] = useState<string>('');
  const [review, setReview] = useState(false);
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState<TransferResult | null>(null);

  const from = accounts.find((a) => a.id === fromId);
  const target: Dest | null = dest
    ? { kind: dest.startsWith('payee') ? 'payee' : 'account', id: Number(dest.split(':')[1]) }
    : null;
  const toAccount = target?.kind === 'account' ? accounts.find((a) => a.id === target.id) : undefined;
  const payee = target?.kind === 'payee' ? payees.find((p) => p.id === target.id) : undefined;
  const amount = parseAmount(amountText);
  const needsPassword = !!payee && !!amount && !!limits && amount >= limits.step_up_from;

  const problem = !from
    ? 'Choose an account to pay from.'
    : !target
      ? 'Choose who to pay.'
      : toAccount && toAccount.id === from.id
        ? 'Choose two different accounts.'
        : amountText && !amount
          ? 'Enter an amount like 1250 or 1250.50.'
          : amount && amount > from.balance
            ? `That is more than the ${formatMYR(from.balance)} available.`
            : amount && payee && limits && amount > limits.remaining_today
              ? `You can send ${formatMYR(limits.remaining_today)} more to payees today.`
              : '';

  const submit = async () => {
    if (!from || !target || !amount) return;
    setBusy(true);
    setError('');
    try {
      const r = await api.post<TransferResult>('/banking/transfers', {
        from_account_id: from.id,
        to_account_id: target.kind === 'account' ? target.id : null,
        payee_id: target.kind === 'payee' ? target.id : null,
        amount: amount.toFixed(2),
        reference: reference || null,
        category_id: payee && categoryId ? Number(categoryId) : null,
        password: needsPassword ? password : null,
      });
      setResult(r);
      setReview(false);
      setPassword('');
      setAmountText('');
      setReference('');
      onDone();
    } catch (e) {
      setError(apiErrorMessage(e, 'the payment'));
    } finally {
      setBusy(false);
    }
  };

  if (accounts.length === 0) {
    return <EmptyState icon={<Landmark className="w-6 h-6" />} title="No accounts" description="There is no account to pay from." />;
  }

  return (
    <div className="grid lg:grid-cols-[minmax(0,1fr)_320px] gap-6">
      <Card className="p-6 sm:p-7">
        {result ? (
          <div className="text-center py-6 animate-fade-up" role="status">
            <span className="mx-auto w-14 h-14 rounded-full bg-positive-50 text-positive-600 flex items-center justify-center">
              <CheckCircle2 className="w-7 h-7" />
            </span>
            <p className="mt-4 text-[22px] font-semibold text-ink-950 tabular">{formatMYR(result.amount)} sent</p>
            <p className="mt-1 text-[14px] text-ink-500">{result.message}</p>
            <p className="mt-3 text-[13px] text-ink-600 tabular">
              New balance in {accounts.find((a) => a.id === result.from_account_id)?.name}: {formatMYR(result.from_balance)}
              {result.to_balance !== null && <> · other account: {formatMYR(result.to_balance)}</>}
            </p>
            <p className="mt-1 text-[12px] text-ink-400">Reference no. FM-{String(result.transaction_id).padStart(8, '0')}</p>
            <Button className="mt-6" variant="secondary" onClick={() => setResult(null)}>
              Make another payment
            </Button>
          </div>
        ) : (
          <form
            className="space-y-5"
            onSubmit={(e) => {
              e.preventDefault();
              if (!problem && amount) {
                setError('');
                setReview(true);
              }
            }}
          >
            <Field label="From">
              <Select value={fromId} onChange={(e) => setFromId(Number(e.target.value))}>
                {accounts.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name} — {formatMYR(a.balance)}
                  </option>
                ))}
              </Select>
            </Field>
            <div className="flex justify-center -my-1" aria-hidden>
              <span className="w-8 h-8 rounded-full bg-surface-soft text-primary-600 flex items-center justify-center">
                <ArrowDownUp className="w-4 h-4" />
              </span>
            </div>
            <Field
              label="To"
              hint={payees.length === 0 ? 'Add a payee in the Payees tab to pay someone outside your business.' : undefined}
            >
              <Select value={dest} onChange={(e) => setDest(e.target.value)}>
                <optgroup label="Your accounts">
                  {accounts.map((a) => (
                    <option key={a.id} value={`account:${a.id}`} disabled={a.id === fromId}>
                      {a.name}
                    </option>
                  ))}
                </optgroup>
                {payees.length > 0 && (
                  <optgroup label="Payees">
                    {payees.map((p) => (
                      <option key={p.id} value={`payee:${p.id}`}>
                        {p.name} · {p.bank} {p.account_masked}
                      </option>
                    ))}
                  </optgroup>
                )}
              </Select>
            </Field>
            <div className="grid sm:grid-cols-2 gap-4">
              <Field label="Amount (RM)">
                <Input
                  inputMode="decimal"
                  placeholder="0.00"
                  value={amountText}
                  onChange={(e) => setAmountText(e.target.value)}
                  className="tabular text-[16px]"
                  aria-invalid={!!problem && !!amountText}
                />
              </Field>
              <Field label="Reference (optional)">
                <Input
                  maxLength={140}
                  placeholder={payee?.default_reference || 'e.g. INV-2026-0412'}
                  value={reference}
                  onChange={(e) => setReference(e.target.value)}
                />
              </Field>
            </div>
            {payee && (
              <Field label="Category" hint="Used in your spending analytics and budgets.">
                <Select value={categoryId} onChange={(e) => setCategoryId(e.target.value)}>
                  <option value="">Other</option>
                  {categories
                    .filter((c) => c.name !== 'Sales' && c.name !== 'Transfer')
                    .map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                </Select>
              </Field>
            )}
            {problem && (amountText || !target) && <p className="text-[13px] text-negative-600" role="alert">{problem}</p>}
            <Button type="submit" className="w-full h-11 rounded-full text-[15px]" disabled={!!problem || !amount}>
              Review payment <ArrowRight className="w-4 h-4" />
            </Button>
          </form>
        )}
      </Card>

      <div className="space-y-4">
        <Card className="p-5">
          <p className="text-[13px] font-semibold text-ink-900 flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-positive-600" /> Payment safety
          </p>
          <ul className="mt-3 space-y-2.5 text-[12.5px] text-ink-600">
            <li>Payments never overdraw an account.</li>
            <li>
              Payments to payees of {formatMYR(limits?.step_up_from ?? 10000)} or more ask for your password again.
            </li>
            <li>
              Daily limit for payees: {formatMYR(limits?.daily_payee_limit ?? 50000)}
              {limits && <> · {formatMYR(limits.remaining_today)} left today</>}
            </li>
            <li>The AI assistant can never send money.</li>
          </ul>
          {limits && (
            <div className="mt-4 h-1.5 rounded-full bg-ink-100 overflow-hidden" aria-hidden>
              <div
                className="h-full rounded-full bg-primary-600 transition-[width] duration-700"
                style={{ width: `${Math.min(100, (limits.sent_to_payees_today / limits.daily_payee_limit) * 100)}%` }}
              />
            </div>
          )}
        </Card>
        <Card className="p-5">
          <p className="text-[13px] font-semibold text-ink-900">Balances</p>
          <div className="mt-3 space-y-2.5">
            {accounts.map((a) => (
              <div key={a.id} className="flex items-center justify-between text-[13px]">
                <span className="text-ink-600">{a.name}</span>
                <span className="font-semibold text-ink-950 tabular">{formatMYR(a.balance)}</span>
              </div>
            ))}
          </div>
        </Card>
      </div>

      <Modal
        open={review}
        onClose={() => !busy && setReview(false)}
        title="Confirm payment"
        footer={
          <>
            <Button variant="secondary" onClick={() => setReview(false)} disabled={busy}>
              Edit
            </Button>
            <Button onClick={submit} loading={busy} disabled={needsPassword && !password}>
              <Send className="w-4 h-4" /> Send {amount ? formatMYR(amount) : ''}
            </Button>
          </>
        }
      >
        <dl className="divide-y divide-line text-[13.5px]">
          {[
            ['Amount', amount ? formatMYR(amount) : ''],
            ['From', from ? `${from.name} (${formatMYR(from.balance)} available)` : ''],
            ['To', toAccount ? toAccount.name : payee ? `${payee.name} · ${payee.bank} ${payee.account_masked}` : ''],
            ['Reference', reference || payee?.default_reference || '—'],
            ['When', 'Now'],
          ].map(([k, v]) => (
            <div key={k} className="flex justify-between gap-4 py-2.5">
              <dt className="text-ink-500">{k}</dt>
              <dd className="font-medium text-ink-950 text-right tabular">{v}</dd>
            </div>
          ))}
        </dl>
        {needsPassword && (
          <div className="mt-4">
            <Field label="Confirm with your password" hint={<span className="flex items-center gap-1"><Lock className="w-3 h-3" /> Required for payments of {formatMYR(limits?.step_up_from ?? 10000)} or more.</span>}>
              <Input type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} />
            </Field>
          </div>
        )}
        {error && <p className="mt-3 text-[13px] text-negative-600" role="alert">{error}</p>}
      </Modal>
    </div>
  );
}

// -------------------------------------------------------------------- payees

function Payees({ payees, loading, onChange }: { payees: Payee[]; loading: boolean; onChange: () => void }) {
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ name: '', bank: MALAYSIAN_BANKS[0], account_number: '', default_reference: '' });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [removing, setRemoving] = useState<Payee | null>(null);

  const digits = form.account_number.replace(/[\s-]/g, '');
  const valid = form.name.trim().length >= 2 && /^\d{6,20}$/.test(digits);

  const add = async () => {
    setBusy(true);
    setError('');
    try {
      await api.post('/banking/payees', { ...form, default_reference: form.default_reference || null });
      setOpen(false);
      setForm({ name: '', bank: MALAYSIAN_BANKS[0], account_number: '', default_reference: '' });
      onChange();
    } catch (e) {
      setError(apiErrorMessage(e, 'the payee'));
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    if (!removing) return;
    setBusy(true);
    setError('');
    try {
      await api.delete(`/banking/payees/${removing.id}`);
      setRemoving(null);
      onChange();
    } catch (e) {
      setError(apiErrorMessage(e, 'the payee'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card>
      <CardHeader
        accuracy="records"
        title="Payees"
        subtitle="Suppliers and people you pay. Account numbers are shown masked."
        action={
          <Button size="sm" onClick={() => setOpen(true)}>
            <Plus className="w-3.5 h-3.5" /> Add payee
          </Button>
        }
      />
      {loading ? (
        <div className="p-5 space-y-3">
          <Skeleton className="h-12" />
          <Skeleton className="h-12" />
        </div>
      ) : payees.length === 0 ? (
        <EmptyState icon={<UserRound className="w-6 h-6" />} title="No payees yet" description="Add a supplier or person to pay them in a few taps." />
      ) : (
        <ul className="divide-y divide-line list-stagger">
          {payees.map((p) => (
            <li key={p.id} className="flex items-center gap-3 px-5 py-3.5">
              <span className="w-10 h-10 rounded-full bg-primary-50 text-primary-600 flex items-center justify-center text-[14px] font-semibold">
                {p.name.slice(0, 1).toUpperCase()}
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-[14px] font-medium text-ink-950 truncate">{p.name}</p>
                <p className="text-[12.5px] text-ink-500 tabular">
                  {p.bank} {p.account_masked}
                  {p.default_reference ? ` · ${p.default_reference}` : ''}
                </p>
              </div>
              <Button size="sm" variant="ghost" aria-label={`Remove ${p.name}`} onClick={() => setRemoving(p)}>
                <Trash2 className="w-4 h-4" />
              </Button>
            </li>
          ))}
        </ul>
      )}

      <Modal
        open={open}
        onClose={() => !busy && setOpen(false)}
        title="Add a payee"
        footer={
          <>
            <Button variant="secondary" onClick={() => setOpen(false)} disabled={busy}>
              Cancel
            </Button>
            <Button onClick={add} loading={busy} disabled={!valid}>
              Save payee
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <Field label="Name">
            <Input value={form.name} maxLength={80} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="e.g. Metro Wholesale Sdn Bhd" />
          </Field>
          <Field label="Bank">
            <Select value={form.bank} onChange={(e) => setForm({ ...form, bank: e.target.value })}>
              {MALAYSIAN_BANKS.map((b) => (
                <option key={b}>{b}</option>
              ))}
            </Select>
          </Field>
          <Field label="Account number" hint="6 to 20 digits. FinMind only records payments; no money leaves your bank.">
            <Input inputMode="numeric" value={form.account_number} onChange={(e) => setForm({ ...form, account_number: e.target.value })} className="tabular" />
          </Field>
          <Field label="Default reference (optional)">
            <Input value={form.default_reference} maxLength={140} onChange={(e) => setForm({ ...form, default_reference: e.target.value })} />
          </Field>
          {error && <p className="text-[13px] text-negative-600" role="alert">{error}</p>}
        </div>
      </Modal>

      <Modal
        open={!!removing}
        onClose={() => !busy && setRemoving(null)}
        title="Remove payee?"
        footer={
          <>
            <Button variant="secondary" onClick={() => setRemoving(null)} disabled={busy}>
              Keep
            </Button>
            <Button variant="danger" onClick={remove} loading={busy}>
              Remove
            </Button>
          </>
        }
      >
        <p>
          {removing?.name} will be removed from your payees. Past payments stay in your transactions.
        </p>
        {error && <p className="mt-3 text-[13px] text-negative-600" role="alert">{error}</p>}
      </Modal>
    </Card>
  );
}

// ---------------------------------------------------------- scheduled payments

const FREQ_LABEL = { once: 'Once', weekly: 'Every week', monthly: 'Every month' } as const;
const STATUS_TONE = { active: 'primary', completed: 'positive', cancelled: 'neutral', failed: 'negative' } as const;

function ScheduledPayments({
  accounts,
  payees,
  limits,
  onChange,
  refreshKey,
}: {
  accounts: Account[];
  payees: Payee[];
  limits: Limits | null;
  onChange: () => void;
  refreshKey: number;
}) {
  const list = useApi<Scheduled[]>('/banking/scheduled', [refreshKey]);
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({
    from: accounts[0]?.id ?? 0,
    dest: accounts[1] ? `account:${accounts[1].id}` : payees[0] ? `payee:${payees[0].id}` : '',
    amount: '',
    reference: '',
    frequency: 'monthly' as Scheduled['frequency'],
    start: isoDay(),
    password: '',
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const amount = parseAmount(form.amount);
  const toPayee = form.dest.startsWith('payee');
  const needsPassword = toPayee && !!amount && !!limits && amount >= limits.step_up_from;
  const name = (s: Scheduled) =>
    s.payee_name ?? accounts.find((a) => a.id === s.to_account_id)?.name ?? 'Account';

  const create = async () => {
    if (!amount) return;
    setBusy(true);
    setError('');
    try {
      const id = Number(form.dest.split(':')[1]);
      await api.post('/banking/scheduled', {
        from_account_id: form.from,
        to_account_id: toPayee ? null : id,
        payee_id: toPayee ? id : null,
        amount: amount.toFixed(2),
        reference: form.reference || null,
        frequency: form.frequency,
        start_date: form.start,
        password: needsPassword ? form.password : null,
      });
      setOpen(false);
      setForm({ ...form, amount: '', reference: '', password: '' });
      // A payment starting today runs straight away.
      await api.post('/banking/scheduled/run-due', {});
      list.refetch();
      onChange();
    } catch (e) {
      setError(apiErrorMessage(e, 'the scheduled payment'));
    } finally {
      setBusy(false);
    }
  };

  const cancel = async (s: Scheduled) => {
    try {
      await api.post(`/banking/scheduled/${s.id}/cancel`, {});
      list.refetch();
    } catch (e) {
      setError(apiErrorMessage(e, 'the scheduled payment'));
    }
  };

  const rows = list.data ?? [];
  const upcoming = rows.filter((r) => r.status === 'active');
  const monthly = upcoming.reduce((s, r) => s + (r.frequency === 'monthly' ? r.amount : r.frequency === 'weekly' ? (r.amount * 52) / 12 : 0), 0);

  return (
    <Card>
      <CardHeader
        accuracy="records"
        title="Scheduled & recurring"
        subtitle={upcoming.length ? `${upcoming.length} active · about ${formatMYR(monthly)} a month in repeating payments` : 'Pay rent, suppliers or savings automatically.'}
        action={
          <Button size="sm" onClick={() => setOpen(true)} disabled={accounts.length === 0}>
            <Plus className="w-3.5 h-3.5" /> Schedule
          </Button>
        }
      />
      {list.loading ? (
        <div className="p-5 space-y-3">
          <Skeleton className="h-12" />
          <Skeleton className="h-12" />
        </div>
      ) : list.error ? (
        <div className="p-5">
          <ErrorState message={apiErrorMessage(list.error, 'scheduled payments')} onRetry={list.refetch} />
        </div>
      ) : rows.length === 0 ? (
        <EmptyState icon={<CalendarClock className="w-6 h-6" />} title="Nothing scheduled" description="Set up a one-off or repeating payment." />
      ) : (
        <ul className="divide-y divide-line list-stagger">
          {rows.map((s) => (
            <li key={s.id} className={cn('flex items-center gap-3 px-5 py-3.5', s.status === 'cancelled' && 'opacity-60')}>
              <span className="w-10 h-10 rounded-full bg-surface-soft text-primary-600 flex items-center justify-center">
                {s.frequency === 'once' ? <CalendarClock className="w-4.5 h-4.5" /> : <Repeat className="w-4.5 h-4.5" />}
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-[14px] font-medium text-ink-950 truncate">
                  {name(s)} <span className="text-ink-500 font-normal">· {FREQ_LABEL[s.frequency]}</span>
                </p>
                <p className="text-[12.5px] text-ink-500">
                  {s.status === 'active' ? `Next ${formatDate(s.next_date)}` : s.status === 'failed' ? s.last_error : `${s.runs} payment${s.runs === 1 ? '' : 's'} made`}
                  {s.reference ? ` · ${s.reference}` : ''}
                </p>
              </div>
              <div className="text-right">
                <p className="text-[14px] font-semibold text-ink-950 tabular">{formatMYR(s.amount)}</p>
                <Badge tone={STATUS_TONE[s.status]}>{s.status}</Badge>
              </div>
              {(s.status === 'active' || s.status === 'failed') && (
                <Button size="sm" variant="ghost" aria-label="Cancel scheduled payment" onClick={() => cancel(s)}>
                  <XCircle className="w-4 h-4" />
                </Button>
              )}
            </li>
          ))}
        </ul>
      )}

      <Modal
        open={open}
        onClose={() => !busy && setOpen(false)}
        title="Schedule a payment"
        footer={
          <>
            <Button variant="secondary" onClick={() => setOpen(false)} disabled={busy}>
              Cancel
            </Button>
            <Button onClick={create} loading={busy} disabled={!amount || !form.dest || (needsPassword && !form.password)}>
              Schedule
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <div className="grid sm:grid-cols-2 gap-4">
            <Field label="From">
              <Select value={form.from} onChange={(e) => setForm({ ...form, from: Number(e.target.value) })}>
                {accounts.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="To">
              <Select value={form.dest} onChange={(e) => setForm({ ...form, dest: e.target.value })}>
                <optgroup label="Your accounts">
                  {accounts.map((a) => (
                    <option key={a.id} value={`account:${a.id}`} disabled={a.id === form.from}>
                      {a.name}
                    </option>
                  ))}
                </optgroup>
                {payees.length > 0 && (
                  <optgroup label="Payees">
                    {payees.map((p) => (
                      <option key={p.id} value={`payee:${p.id}`}>
                        {p.name}
                      </option>
                    ))}
                  </optgroup>
                )}
              </Select>
            </Field>
            <Field label="Amount (RM)">
              <Input inputMode="decimal" placeholder="0.00" value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} className="tabular" />
            </Field>
            <Field label="Repeat">
              <Select value={form.frequency} onChange={(e) => setForm({ ...form, frequency: e.target.value as Scheduled['frequency'] })}>
                <option value="once">Once</option>
                <option value="weekly">Every week</option>
                <option value="monthly">Every month</option>
              </Select>
            </Field>
            <Field label={form.frequency === 'once' ? 'Date' : 'First payment'}>
              <Input type="date" min={isoDay()} value={form.start} onChange={(e) => setForm({ ...form, start: e.target.value })} />
            </Field>
            <Field label="Reference (optional)">
              <Input maxLength={140} value={form.reference} onChange={(e) => setForm({ ...form, reference: e.target.value })} />
            </Field>
          </div>
          {needsPassword && (
            <Field label="Confirm with your password">
              <Input type="password" autoComplete="current-password" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} />
            </Field>
          )}
          <p className="text-[12px] text-ink-500">
            Payments run on their date. If there is not enough money, the payment is marked failed and you get a notification — it is never retried silently.
          </p>
          {error && <p className="text-[13px] text-negative-600" role="alert">{error}</p>}
        </div>
      </Modal>
    </Card>
  );
}

// ---------------------------------------------------------------------- page

export default function PaymentsPage() {
  const [tab, setTab] = useState('send');
  const [refresh, setRefresh] = useState(0);
  const accounts = useApi<Account[]>('/accounts', [refresh]);
  const payees = useApi<Payee[]>('/banking/payees', [refresh]);
  const limits = useApi<Limits>('/banking/limits', [refresh]);
  const categories = useApi<Category[]>('/categories');
  const bump = () => setRefresh((n) => n + 1);

  // The simulated bank's daily run: pay anything scheduled for today or earlier.
  useEffect(() => {
    let alive = true;
    api
      .post<{ processed: { ok: boolean }[] }>('/banking/scheduled/run-due', {})
      .then((r) => {
        if (alive && r.processed.length) setRefresh((n) => n + 1);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, []);

  const accts = useMemo(
    () => (accounts.data ?? []).map((a) => ({ id: a.id, name: a.name, balance: Number(a.balance) })),
    [accounts.data],
  );

  return (
    <div className="space-y-6">
      <PageHeader accuracy="records"
        icon={<Send className="w-5 h-5" />}
        eyebrow="Banking"
        title="Payments"
        subtitle="Move money between your accounts, pay suppliers and schedule repeating payments."
      />
      <Tabs
        tabs={[
          { id: 'send', label: 'Send money' },
          { id: 'payees', label: 'Payees' },
          { id: 'scheduled', label: 'Scheduled' },
        ]}
        active={tab}
        onChange={setTab}
      />
      {accounts.loading && !accounts.data ? (
        <Skeleton className="h-80 rounded-2xl" />
      ) : accounts.error ? (
        <ErrorState message={apiErrorMessage(accounts.error, 'accounts')} onRetry={accounts.refetch} />
      ) : tab === 'send' ? (
        <SendMoney
          key={`${accts.length}-${(payees.data ?? []).length}`}
          accounts={accts}
          payees={payees.data ?? []}
          limits={limits.data}
          categories={categories.data ?? []}
          onDone={bump}
        />
      ) : tab === 'payees' ? (
        <Payees payees={payees.data ?? []} loading={payees.loading && !payees.data} onChange={bump} />
      ) : (
        <ScheduledPayments accounts={accts} payees={payees.data ?? []} limits={limits.data} onChange={bump} refreshKey={refresh} />
      )}
    </div>
  );
}
