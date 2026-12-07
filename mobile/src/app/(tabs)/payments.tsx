import { useEffect, useState } from 'react';
import { View } from 'react-native';

import { Icon } from '@/components/icon';
import {
  Badge,
  Banner,
  Button,
  Card,
  Details,
  Divider,
  Empty,
  Field,
  ListRow,
  Loading,
  Picker,
  Progress,
  Screen,
  Segmented,
  Sheet,
  T,
} from '@/components/ui';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { ApiError, api, errorText } from '@/lib/api';
import { isValidIsoDay, isoDayFromToday, money, parseAmount, shortDate } from '@/lib/format';
import type { Account, Category, Limits, Payee, Scheduled, TransferResult } from '@/lib/types';
import { useApi } from '@/lib/use-api';

const BANKS = [
  'Maybank', 'CIMB Bank', 'Public Bank', 'RHB Bank', 'Hong Leong Bank', 'AmBank', 'Bank Islam',
  'Bank Rakyat', 'OCBC Bank', 'UOB Malaysia', 'HSBC Malaysia', 'Standard Chartered', 'Alliance Bank', 'Affin Bank', 'BSN',
];

type Tab = 'send' | 'payees' | 'scheduled';

/** "a12" = own account 12, "p7" = payee 7. */
type Target = string;

function targetOptions(accounts: Account[], payees: Payee[], fromId: number | null) {
  return [
    ...accounts
      .filter((a) => a.id !== fromId)
      .map((a) => ({ value: `a${a.id}`, label: a.name, detail: `${money(a.balance)} available`, group: 'Your accounts' })),
    ...payees.map((p) => ({ value: `p${p.id}`, label: p.name, detail: `${p.bank} ${p.account_masked}`, group: 'Payees' })),
  ];
}

function splitTarget(t: Target | null): { to_account_id: number | null; payee_id: number | null } {
  if (!t) return { to_account_id: null, payee_id: null };
  const id = Number(t.slice(1));
  return t.startsWith('a') ? { to_account_id: id, payee_id: null } : { to_account_id: null, payee_id: id };
}

export default function Payments() {
  const [tab, setTab] = useState<Tab>('send');
  const [version, setVersion] = useState(0);
  const accounts = useApi<Account[]>(`/accounts?v=${version}`);
  const payees = useApi<Payee[]>(`/banking/payees?v=${version}`);
  const limits = useApi<Limits>(`/banking/limits?v=${version}`);
  const [ranNote, setRanNote] = useState<string | null>(null);

  // Run any scheduled payments that are due, then show fresh balances.
  useEffect(() => {
    api
      .post<{ processed: { ok: boolean }[] }>('/banking/scheduled/run-due')
      .then((r) => {
        const n = r.processed?.length ?? 0;
        if (n) {
          const failed = r.processed.filter((p) => !p.ok).length;
          setRanNote(`${n - failed} scheduled payment${n - failed === 1 ? '' : 's'} paid${failed ? `, ${failed} failed (see Scheduled)` : ''}.`);
          setVersion((v) => v + 1);
        }
      })
      .catch(() => {});
  }, []);

  const changed = () => setVersion((v) => v + 1);
  const reload = async () => {
    await Promise.all([accounts.reload(), payees.reload(), limits.reload()]);
  };

  return (
    <Screen title="Payments" subtitle="Record payments, payees and schedules" onRefresh={reload}>
      <Segmented<Tab>
        value={tab}
        onChange={setTab}
        options={[
          { value: 'send', label: 'Send' },
          { value: 'payees', label: 'Payees' },
          { value: 'scheduled', label: 'Scheduled' },
        ]}
      />
      {ranNote ? <Banner text={ranNote} tone="accent" icon="repeat" /> : null}
      {accounts.error ? <Banner text={accounts.error} /> : null}
      {tab === 'send' ? (
        <SendMoney accounts={accounts.data ?? []} payees={payees.data ?? []} limits={limits.data} onSent={changed} />
      ) : tab === 'payees' ? (
        <Payees payees={payees.data} onChanged={changed} />
      ) : (
        <ScheduledList accounts={accounts.data ?? []} payees={payees.data ?? []} limits={limits.data} version={version} onChanged={changed} />
      )}
    </Screen>
  );
}

// ------------------------------------------------------------------ send

function SendMoney({ accounts, payees, limits, onSent }: { accounts: Account[]; payees: Payee[]; limits: Limits | null; onSent: () => void }) {
  const c = useTheme();
  const categories = useApi<Category[]>('/categories');
  const [fromId, setFromId] = useState<number | null>(null);
  const [target, setTarget] = useState<Target | null>(null);
  const [amountText, setAmountText] = useState('');
  const [reference, setReference] = useState('');
  const [categoryId, setCategoryId] = useState<number | null>(null);
  const [touched, setTouched] = useState(false);
  const [reviewing, setReviewing] = useState(false);
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<TransferResult | null>(null);

  const from = accounts.find((a) => a.id === (fromId ?? accounts[0]?.id)) ?? null;
  const { to_account_id, payee_id } = splitTarget(target);
  const toAccount = accounts.find((a) => a.id === to_account_id) ?? null;
  const payee = payees.find((p) => p.id === payee_id) ?? null;
  const amount = parseAmount(amountText);
  const stepUp = !!payee && amount !== null && limits !== null && amount >= limits.step_up_from;

  const problems = {
    target: !target ? 'Choose who to pay.' : null,
    amount: !amountText
      ? 'Enter an amount.'
      : amount === null
        ? 'Enter an amount like 250 or 250.50.'
        : from && amount > from.balance
          ? `That’s more than the ${money(from.balance)} in ${from.name}.`
          : payee && limits && amount > limits.remaining_today
            ? `You can send ${money(limits.remaining_today)} more to payees today.`
            : null,
  };
  const valid = !!from && !problems.target && !problems.amount;

  const reset = () => {
    setTarget(null);
    setAmountText('');
    setReference('');
    setCategoryId(null);
    setTouched(false);
    setPassword('');
    setDone(null);
  };

  const send = async () => {
    if (!from || amount === null) return;
    setBusy(true);
    setError(null);
    try {
      const r = await api.post<TransferResult>('/banking/transfers', {
        from_account_id: from.id,
        to_account_id,
        payee_id,
        amount: amount.toFixed(2),
        reference: reference.trim() || null,
        category_id: payee ? categoryId : null,
        password: stepUp ? password : null,
      });
      setReviewing(false);
      setPassword('');
      setDone(r);
      onSent();
    } catch (e) {
      setError(e instanceof ApiError && e.status === 403 && stepUp ? 'That password isn’t right. Try again.' : errorText(e));
    } finally {
      setBusy(false);
    }
  };

  if (done) {
    return (
      <Card>
        <View role="status" style={{ alignItems: 'center', gap: Spacing.three, paddingVertical: Spacing.four }}>
          <Icon name="check" size={52} color={c.positive} />
          <T variant="title">{money(done.amount)} sent</T>
          <T tone="secondary" style={{ textAlign: 'center' }}>
            {done.message}
          </T>
        </View>
        <Details
          rows={[
            [`New balance · ${from?.name ?? 'From'}`, money(done.from_balance)],
            ...(done.to_balance !== null ? ([[`New balance · ${toAccount?.name ?? 'To'}`, money(done.to_balance)]] as [string, string][]) : []),
            ['Reference no.', `FM-${String(done.transaction_id).padStart(8, '0')}`],
          ]}
        />
        <Button title="Make another payment" variant="secondary" onPress={reset} style={{ marginTop: Spacing.five }} />
      </Card>
    );
  }

  const spentShare = limits ? limits.sent_to_payees_today / limits.daily_payee_limit : 0;

  return (
    <>
      <Card style={{ gap: Spacing.four }}>
        <Picker<number>
          label="From"
          value={from?.id ?? null}
          onChange={(id) => {
            setFromId(id);
            if (target === `a${id}`) setTarget(null);
          }}
          options={accounts.map((a) => ({ value: a.id, label: a.name, detail: `${money(a.balance)} available` }))}
        />
        <View>
          <Picker<string>
            label="To"
            value={target}
            onChange={(t) => {
              setTarget(t);
              const p = payees.find((x) => `p${x.id}` === t);
              if (p?.default_reference && !reference) setReference(p.default_reference);
            }}
            placeholder={payees.length ? 'Choose an account or payee' : 'Choose an account'}
            options={targetOptions(accounts, payees, from?.id ?? null)}
          />
          {touched && problems.target ? (
            <T variant="footnote" tone="negative" style={{ marginTop: 6 }}>
              {problems.target}
            </T>
          ) : null}
        </View>
        <Field
          label="Amount"
          prefix="RM"
          value={amountText}
          onChangeText={setAmountText}
          keyboardType="decimal-pad"
          inputMode="decimal"
          placeholder="0.00"
          error={touched ? problems.amount : null}
        />
        <Field label="Reference (optional)" value={reference} onChangeText={setReference} maxLength={140} placeholder="e.g. INV-1042" />
        {payee ? (
          <Picker<number>
            label="Category"
            value={categoryId}
            onChange={setCategoryId}
            placeholder="Other"
            options={(categories.data ?? [])
              .filter((x) => x.name !== 'Sales' && x.name !== 'Transfer')
              .map((x) => ({ value: x.id, label: x.name }))}
          />
        ) : null}
        <Button
          title="Review payment"
          onPress={() => {
            setTouched(true);
            setError(null);
            if (valid) setReviewing(true);
          }}
        />
      </Card>

      <Card style={{ gap: Spacing.three }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: Spacing.two }}>
          <Icon name="shield" size={18} color={c.primary} />
          <T variant="headline">Payment safety</T>
        </View>
        <T variant="footnote" tone="secondary">
          Payments here are recorded in FinMind to keep your books and balances right. They don’t move money at your bank; pay there as usual.
        </T>
        {limits ? (
          <>
            <T variant="footnote" tone="secondary">
              Payments to payees of {money(limits.step_up_from)} or more ask for your password again. Your accounts never go below zero.
            </T>
            <Progress value={spentShare} tone={spentShare > 0.85 ? 'warning' : 'accent'} />
            <T variant="footnote" tone="secondary">
              {money(limits.sent_to_payees_today)} of {money(limits.daily_payee_limit)} daily payee limit used · {money(limits.remaining_today)} left
            </T>
          </>
        ) : (
          <Loading />
        )}
      </Card>

      <Sheet visible={reviewing} title="Record this payment?" onClose={() => !busy && setReviewing(false)}>
        <Details
          rows={[
            ['Amount', money(amount ?? 0)],
            ['From', from ? `${from.name}` : ''],
            ['To', payee ? `${payee.name} · ${payee.bank} ${payee.account_masked}` : toAccount?.name ?? ''],
            ['Reference', reference.trim() || '—'],
            ['When', 'Now'],
          ]}
        />
        {stepUp ? (
          <Field
            label="Account password"
            hint={`Needed for payments of ${money(limits?.step_up_from ?? 10000)} or more.`}
            value={password}
            onChangeText={setPassword}
            secureTextEntry
            autoComplete="password"
            textContentType="password"
          />
        ) : null}
        {error ? <Banner text={error} /> : null}
        <Button title={`Record ${money(amount ?? 0)}`} icon="send" onPress={send} loading={busy} disabled={stepUp && !password} />
        <Button title="Edit" variant="plain" onPress={() => setReviewing(false)} disabled={busy} />
      </Sheet>
    </>
  );
}

// ---------------------------------------------------------------- payees

function Payees({ payees, onChanged }: { payees: Payee[] | null; onChanged: () => void }) {
  const [adding, setAdding] = useState(false);
  const [removing, setRemoving] = useState<Payee | null>(null);
  const [form, setForm] = useState({ name: '', bank: BANKS[0], account_number: '', default_reference: '' });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const digits = form.account_number.replace(/[\s-]/g, '');
  const formProblem =
    form.name.trim().length < 2
      ? 'Enter the payee’s name.'
      : !/^\d{6,20}$/.test(digits)
        ? 'Account numbers have 6 to 20 digits.'
        : null;

  const save = async () => {
    if (formProblem) {
      setError(formProblem);
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await api.post('/banking/payees', { ...form, name: form.name.trim(), default_reference: form.default_reference.trim() || null });
      setAdding(false);
      setForm({ name: '', bank: BANKS[0], account_number: '', default_reference: '' });
      onChanged();
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    if (!removing) return;
    setBusy(true);
    setError(null);
    try {
      await api.del(`/banking/payees/${removing.id}`);
      setRemoving(null);
      onChanged();
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <Button title="Add payee" icon="plus" variant="secondary" onPress={() => { setError(null); setAdding(true); }} />
      <Card padded={false}>
        {!payees ? (
          <Loading />
        ) : payees.length ? (
          payees.map((p, i) => (
            <View key={p.id}>
              {i > 0 ? <Divider inset={68} /> : null}
              <ListRow
                icon="person"
                title={p.name}
                detail={`${p.bank} ${p.account_masked}${p.default_reference ? ` · ${p.default_reference}` : ''}`}
                right={<Button small variant="plain" title="Remove" onPress={() => { setError(null); setRemoving(p); }} />}
              />
            </View>
          ))
        ) : (
          <Empty icon="person" title="No payees yet" text="Save suppliers and people you pay often, then pay them in a few taps." />
        )}
      </Card>

      <Sheet visible={adding} title="New payee" onClose={() => !busy && setAdding(false)}>
        <Field label="Name" value={form.name} onChangeText={(name) => setForm({ ...form, name })} placeholder="e.g. Acme Supplies Sdn Bhd" maxLength={80} />
        <Picker<string> label="Bank" value={form.bank} onChange={(bank) => setForm({ ...form, bank })} options={BANKS.map((b) => ({ value: b, label: b }))} />
        <Field
          label="Account number"
          value={form.account_number}
          onChangeText={(account_number) => setForm({ ...form, account_number })}
          keyboardType="number-pad"
          inputMode="numeric"
          placeholder="6 to 20 digits"
          maxLength={34}
        />
        <Field
          label="Default reference (optional)"
          value={form.default_reference}
          onChangeText={(default_reference) => setForm({ ...form, default_reference })}
          maxLength={140}
        />
        {error ? <Banner text={error} /> : null}
        <Button title="Save payee" onPress={save} loading={busy} />
      </Sheet>

      <Sheet visible={!!removing} title="Remove payee?" onClose={() => !busy && setRemoving(null)}>
        <T tone="secondary">
          {removing?.name} will be removed from your payees. Past payments stay in your history.
        </T>
        {error ? <Banner text={error} /> : null}
        <Button title="Remove payee" variant="danger" onPress={remove} loading={busy} />
        <Button title="Keep" variant="plain" onPress={() => setRemoving(null)} disabled={busy} />
      </Sheet>
    </>
  );
}

// ------------------------------------------------------------- scheduled

const FREQ_LABEL = { once: 'Once', weekly: 'Every week', monthly: 'Every month' } as const;
const STATUS_TONE = { active: 'accent', completed: 'positive', cancelled: 'neutral', failed: 'negative' } as const;

function ScheduledList({
  accounts,
  payees,
  limits,
  version,
  onChanged,
}: {
  accounts: Account[];
  payees: Payee[];
  limits: Limits | null;
  version: number;
  onChanged: () => void;
}) {
  const list = useApi<Scheduled[]>(`/banking/scheduled?v=${version}`);
  const [creating, setCreating] = useState(false);
  const [cancelling, setCancelling] = useState<Scheduled | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [form, setForm] = useState<{ from: number | null; target: Target | null; amount: string; reference: string; frequency: 'once' | 'weekly' | 'monthly'; start: string; password: string }>({
    from: null,
    target: null,
    amount: '',
    reference: '',
    frequency: 'monthly',
    start: isoDayFromToday(1),
    password: '',
  });

  const name = (s: Scheduled) => s.payee_name ?? accounts.find((a) => a.id === s.to_account_id)?.name ?? 'Account';
  const fromId = form.from ?? accounts[0]?.id ?? null;
  const amount = parseAmount(form.amount);
  const { to_account_id, payee_id } = splitTarget(form.target);
  const stepUp = payee_id !== null && amount !== null && limits !== null && amount >= limits.step_up_from;

  const create = async () => {
    const problem = !form.target
      ? 'Choose who to pay.'
      : amount === null
        ? 'Enter an amount like 250 or 250.50.'
        : !isValidIsoDay(form.start)
          ? 'Enter the first date as YYYY-MM-DD.'
          : form.start < isoDayFromToday(0)
            ? 'The first payment can’t be in the past.'
            : stepUp && !form.password
              ? 'Enter your password to confirm.'
              : null;
    if (problem) {
      setError(problem);
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await api.post('/banking/scheduled', {
        from_account_id: fromId,
        to_account_id,
        payee_id,
        amount: amount!.toFixed(2),
        reference: form.reference.trim() || null,
        frequency: form.frequency,
        start_date: form.start,
        password: stepUp ? form.password : null,
      });
      await api.post('/banking/scheduled/run-due');
      setCreating(false);
      setForm({ ...form, target: null, amount: '', reference: '', password: '' });
      onChanged();
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  };

  const cancel = async () => {
    if (!cancelling) return;
    setBusy(true);
    try {
      await api.post(`/banking/scheduled/${cancelling.id}/cancel`);
      setCancelling(null);
      onChanged();
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <Button title="Schedule a payment" icon="calendar" variant="secondary" onPress={() => { setError(null); setCreating(true); }} />
      {list.error ? <Banner text={list.error} /> : null}
      <Card padded={false}>
        {list.loading ? (
          <Loading />
        ) : list.data?.length ? (
          list.data.map((s, i) => (
            <View key={s.id}>
              {i > 0 ? <Divider inset={68} /> : null}
              <ListRow
                icon={s.frequency === 'once' ? 'calendar' : 'repeat'}
                tone={s.status === 'failed' ? 'negative' : 'accent'}
                title={`${money(s.amount)} to ${name(s)}`}
                detail={
                  s.status === 'failed'
                    ? s.last_error ?? 'Failed'
                    : s.status === 'active'
                      ? `${FREQ_LABEL[s.frequency]} · next ${shortDate(s.next_date)}${s.reference ? ` · ${s.reference}` : ''}`
                      : `${FREQ_LABEL[s.frequency]} · paid ${s.runs} time${s.runs === 1 ? '' : 's'}`
                }
                right={
                  s.status === 'active' ? (
                    <Button small variant="plain" title="Cancel" onPress={() => setCancelling(s)} />
                  ) : (
                    <Badge label={s.status[0].toUpperCase() + s.status.slice(1)} tone={STATUS_TONE[s.status]} />
                  )
                }
              />
            </View>
          ))
        ) : (
          <Empty icon="calendar" title="Nothing scheduled" text="Set up rent, salaries or supplier payments to be recorded on their due date." />
        )}
      </Card>

      <Sheet visible={creating} title="Schedule a payment" onClose={() => !busy && setCreating(false)}>
        <Picker<number>
          label="From"
          value={fromId}
          onChange={(from) => setForm({ ...form, from, target: form.target === `a${from}` ? null : form.target })}
          options={accounts.map((a) => ({ value: a.id, label: a.name, detail: `${money(a.balance)} available` }))}
        />
        <Picker<string>
          label="To"
          value={form.target}
          onChange={(target) => setForm({ ...form, target })}
          placeholder="Choose an account or payee"
          options={targetOptions(accounts, payees, fromId)}
        />
        <Field label="Amount" prefix="RM" value={form.amount} onChangeText={(a) => setForm({ ...form, amount: a })} keyboardType="decimal-pad" inputMode="decimal" placeholder="0.00" />
        <View style={{ gap: 6 }}>
          <T variant="footnote" tone="secondary" style={{ fontWeight: '500' }}>
            How often
          </T>
          <Segmented<'once' | 'weekly' | 'monthly'>
            value={form.frequency}
            onChange={(frequency) => setForm({ ...form, frequency })}
            options={[
              { value: 'once', label: 'Once' },
              { value: 'weekly', label: 'Weekly' },
              { value: 'monthly', label: 'Monthly' },
            ]}
          />
        </View>
        <Field label="First payment date" hint="YYYY-MM-DD. Due payments go out when you open Payments." value={form.start} onChangeText={(start) => setForm({ ...form, start })} placeholder="YYYY-MM-DD" maxLength={10} />
        <View style={{ flexDirection: 'row', gap: Spacing.two, flexWrap: 'wrap', marginTop: -Spacing.two }}>
          {[
            ['Today', 0],
            ['Tomorrow', 1],
            ['In a week', 7],
          ].map(([label, d]) => (
            <Button key={label} small variant="secondary" title={String(label)} onPress={() => setForm({ ...form, start: isoDayFromToday(Number(d)) })} />
          ))}
        </View>
        <Field label="Reference (optional)" value={form.reference} onChangeText={(reference) => setForm({ ...form, reference })} maxLength={140} placeholder="e.g. Office rent" />
        {stepUp ? (
          <Field
            label="Account password"
            hint={`Needed for payee payments of ${money(limits?.step_up_from ?? 10000)} or more.`}
            value={form.password}
            onChangeText={(password) => setForm({ ...form, password })}
            secureTextEntry
            autoComplete="password"
          />
        ) : null}
        {error ? <Banner text={error} /> : null}
        <Button title="Schedule payment" onPress={create} loading={busy} />
      </Sheet>

      <Sheet visible={!!cancelling} title="Cancel this payment?" onClose={() => !busy && setCancelling(null)}>
        <T tone="secondary">
          {cancelling ? `${money(cancelling.amount)} to ${name(cancelling)} will no longer be paid. Payments already made are not affected.` : ''}
        </T>
        {error ? <Banner text={error} /> : null}
        <Button title="Cancel payment" variant="danger" onPress={cancel} loading={busy} />
        <Button title="Keep it" variant="plain" onPress={() => setCancelling(null)} disabled={busy} />
      </Sheet>
    </>
  );
}
