import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';

import { Badge, Banner, Button, Card, Divider, Empty, Field, ListRow, Loading, Picker, Progress, Screen, Segmented, Sheet, T } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { api, errorText } from '@/lib/api';
import { isValidIsoDay, isoDayFromToday, money, parseAmount, shortDate } from '@/lib/format';
import type { Account, BudgetRow, BudgetsResponse, Goal, RecurringItem } from '@/lib/types';
import { useApi } from '@/lib/use-api';

type Tab = 'budgets' | 'goals' | 'bills';

export default function Budgets() {
  const [tab, setTab] = useState<Tab>('budgets');
  const [version, setVersion] = useState(0);
  const budgets = useApi<BudgetsResponse>(`/banking/budgets?v=${version}`);
  const goals = useApi<Goal[]>(`/banking/goals?v=${version}`);
  const accounts = useApi<Account[]>(`/accounts?v=${version}`);
  const recurring = useApi<{ items: RecurringItem[]; monthly_total: number }>('/banking/recurring');
  const changed = () => setVersion((v) => v + 1);

  return (
    <Screen
      title="Budgets"
      subtitle="Spending limits, savings goals and bills"
      onRefresh={async () => {
        await Promise.all([budgets.reload(), goals.reload(), accounts.reload(), recurring.reload()]);
      }}>
      <Segmented<Tab>
        value={tab}
        onChange={setTab}
        options={[
          { value: 'budgets', label: 'Budgets' },
          { value: 'goals', label: 'Goals' },
          { value: 'bills', label: 'Bills' },
        ]}
      />
      {tab === 'budgets' ? (
        <BudgetList data={budgets.data} error={budgets.error} onChanged={changed} />
      ) : tab === 'goals' ? (
        <Goals goals={goals.data} error={goals.error} accounts={accounts.data ?? []} onChanged={changed} />
      ) : (
        <Bills data={recurring.data} error={recurring.error} />
      )}
    </Screen>
  );
}

// --------------------------------------------------------------- budgets

const STATUS = {
  over: { label: 'Over budget', tone: 'negative' },
  at_risk: { label: 'At risk', tone: 'warning' },
  on_track: { label: 'On track', tone: 'positive' },
} as const;

function BudgetList({ data, error, onChanged }: { data: BudgetsResponse | null; error: string | null; onChanged: () => void }) {
  const [editing, setEditing] = useState<BudgetRow | null>(null);
  const [limitText, setLimitText] = useState('');
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  if (error) return <Banner text={error} />;
  if (!data) return <Loading />;

  const set = data.budgets.filter((b) => b.limit !== null);
  const unset = data.budgets.filter((b) => b.limit === null);
  const totalLimit = set.reduce((s, b) => s + (b.limit ?? 0), 0);
  const totalSpent = set.reduce((s, b) => s + b.spent, 0);
  const monthShare = data.day / data.days_in_month;

  const open = (b: BudgetRow) => {
    setEditing(b);
    setLimitText(b.limit ? String(b.limit) : '');
    setFormError(null);
  };

  const save = async () => {
    const v = parseAmount(limitText);
    if (!editing) return;
    if (v === null) {
      setFormError('Enter a monthly limit like 500 or 500.50.');
      return;
    }
    setBusy(true);
    try {
      await api.put(`/banking/budgets/${editing.category_id}`, { monthly_limit: v.toFixed(2) });
      setEditing(null);
      onChanged();
    } catch (e) {
      setFormError(errorText(e));
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    if (!editing) return;
    setBusy(true);
    try {
      await api.del(`/banking/budgets/${editing.category_id}`);
      setEditing(null);
      onChanged();
    } catch (e) {
      setFormError(errorText(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      {set.length ? (
        <Card style={{ gap: Spacing.three }}>
          <T variant="footnote" tone="secondary" style={{ fontWeight: '500' }}>
            {data.month} · day {data.day} of {data.days_in_month}
          </T>
          <T variant="title">
            {money(totalSpent)} <T variant="callout" tone="secondary">of {money(totalLimit)}</T>
          </T>
          <Progress value={totalLimit ? totalSpent / totalLimit : 0} tone={totalSpent > totalLimit ? 'negative' : 'accent'} marker={monthShare} />
          <T variant="footnote" tone="tertiary">
            The line shows how far through the month you are.
          </T>
        </Card>
      ) : null}

      <Card padded={false}>
        {set.length ? (
          set.map((b, i) => {
            const s = b.status ? STATUS[b.status] : null;
            return (
              <View key={b.category_id}>
                {i > 0 ? <Divider /> : null}
                <View style={styles.budgetRow}>
                  <View style={styles.between}>
                    <T variant="headline">{b.category}</T>
                    {s ? <Badge label={s.label} tone={s.tone} /> : null}
                  </View>
                  <Progress value={b.limit ? b.spent / b.limit : 0} tone={s?.tone === 'positive' ? 'accent' : s?.tone ?? 'accent'} marker={monthShare} />
                  <View style={styles.between}>
                    <T variant="footnote" tone="secondary">
                      {money(b.spent)} of {money(b.limit)}
                    </T>
                    <Button small variant="plain" title="Edit" onPress={() => open(b)} />
                  </View>
                  <T variant="footnote" tone="tertiary">
                    {(b.remaining ?? 0) >= 0 ? `${money(b.remaining)} left` : `${money(Math.abs(b.remaining ?? 0))} over`} · on pace for {money(b.projected)}
                  </T>
                </View>
              </View>
            );
          })
        ) : (
          <Empty icon="budgets" title="No budgets yet" text="Pick a category below to set a monthly limit. FinMind warns you before you go over." />
        )}
      </Card>

      {unset.length ? (
        <>
          <T variant="footnote" tone="secondary" style={{ fontWeight: '500' }}>
            ADD A BUDGET
          </T>
          <View style={styles.chips}>
            {unset.map((b) => (
              <Button key={b.category_id} small variant="secondary" icon="plus" title={`${b.category}${b.spent ? ` · ${money(b.spent)}` : ''}`} onPress={() => open(b)} />
            ))}
          </View>
        </>
      ) : null}

      <Sheet visible={!!editing} title={editing ? `${editing.category} budget` : 'Budget'} onClose={() => !busy && setEditing(null)}>
        <T tone="secondary">Spent this month: {money(editing?.spent ?? 0)}</T>
        <Field label="Monthly limit" prefix="RM" value={limitText} onChangeText={setLimitText} keyboardType="decimal-pad" inputMode="decimal" placeholder="0.00" error={formError} />
        <Button title="Save" onPress={save} loading={busy} />
        {editing?.limit !== null ? <Button title="Remove budget" variant="danger" onPress={remove} disabled={busy} /> : null}
      </Sheet>
    </>
  );
}

// ----------------------------------------------------------------- goals

function Ring({ value, size = 56 }: { value: number; size?: number }) {
  const c = useTheme();
  const r = (size - 6) / 2;
  const len = 2 * Math.PI * r;
  const v = Math.max(0, Math.min(1, value));
  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <Svg width={size} height={size} style={StyleSheet.absoluteFill}>
        <Circle cx={size / 2} cy={size / 2} r={r} stroke={c.dark ? '#1c1c1e' : '#ececf0'} strokeWidth={6} fill="none" />
        <Circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          stroke={v >= 1 ? c.positive : c.primary}
          strokeWidth={6}
          fill="none"
          strokeLinecap="round"
          strokeDasharray={`${len * v} ${len}`}
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
        />
      </Svg>
      <T variant="caption" style={{ fontWeight: '700' }}>
        {Math.round(v * 100)}%
      </T>
    </View>
  );
}

function Goals({ goals, error, accounts, onChanged }: { goals: Goal[] | null; error: string | null; accounts: Account[]; onChanged: () => void }) {
  const savings = accounts.find((a) => /saving/i.test(a.name)) ?? accounts[0];
  const [creating, setCreating] = useState(false);
  const [form, setForm] = useState<{ name: string; target: string; account: number | null; date: string }>({ name: '', target: '', account: null, date: '' });
  const [moving, setMoving] = useState<{ goal: Goal; mode: 'add' | 'release' } | null>(null);
  const [moveText, setMoveText] = useState('');
  const [moveFrom, setMoveFrom] = useState<number | null>(null);
  const [deleting, setDeleting] = useState<Goal | null>(null);
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const run = async (fn: () => Promise<unknown>, after: () => void) => {
    setBusy(true);
    setFormError(null);
    try {
      await fn();
      after();
      onChanged();
    } catch (e) {
      setFormError(errorText(e));
    } finally {
      setBusy(false);
    }
  };

  const create = () => {
    const t = parseAmount(form.target);
    if (form.name.trim().length < 2) return setFormError('Give the goal a name.');
    if (t === null) return setFormError('Enter a target like 5000.');
    if (form.date && (!isValidIsoDay(form.date) || form.date <= isoDayFromToday(0))) return setFormError('The target date must be a future date (YYYY-MM-DD).');
    run(
      () => api.post('/banking/goals', { name: form.name.trim(), target_amount: t.toFixed(2), account_id: form.account ?? savings?.id, target_date: form.date || null }),
      () => {
        setCreating(false);
        setForm({ name: '', target: '', account: null, date: '' });
      },
    );
  };

  const move = () => {
    const v = parseAmount(moveText);
    if (!moving) return;
    if (v === null) return setFormError('Enter an amount like 100 or 100.50.');
    run(
      () =>
        api.post(`/banking/goals/${moving.goal.id}/${moving.mode === 'add' ? 'contribute' : 'release'}`, {
          amount: v.toFixed(2),
          from_account_id: moving.mode === 'add' ? moveFrom ?? moving.goal.account_id : null,
        }),
      () => setMoving(null),
    );
  };

  if (error) return <Banner text={error} />;
  if (!goals) return <Loading />;

  return (
    <>
      <Button title="New goal" icon="plus" variant="secondary" onPress={() => { setFormError(null); setCreating(true); }} />
      {goals.length ? (
        goals.map((g) => (
          <Card key={g.id} style={{ gap: Spacing.four }}>
            <View style={{ flexDirection: 'row', gap: Spacing.four, alignItems: 'center' }}>
              <Ring value={g.progress} />
              <View style={{ flex: 1 }}>
                <T variant="headline">{g.name}</T>
                <T variant="footnote" tone="secondary">
                  {money(g.saved_amount)} of {money(g.target_amount)} · in {g.account_name ?? 'account'}
                </T>
                {g.target_date ? (
                  <T variant="footnote" tone="tertiary">
                    By {shortDate(g.target_date)}
                    {g.monthly_needed ? ` · ${money(g.monthly_needed)} a month to get there` : ''}
                  </T>
                ) : null}
              </View>
            </View>
            <View style={{ flexDirection: 'row', gap: Spacing.two }}>
              <Button small title="Add money" onPress={() => { setFormError(null); setMoveText(''); setMoveFrom(g.account_id); setMoving({ goal: g, mode: 'add' }); }} />
              <Button small variant="secondary" title="Release" disabled={!g.saved_amount} onPress={() => { setFormError(null); setMoveText(''); setMoving({ goal: g, mode: 'release' }); }} />
              <Button small variant="plain" title="Delete" onPress={() => { setFormError(null); setDeleting(g); }} />
            </View>
          </Card>
        ))
      ) : (
        <Card>
          <Empty icon="flag" title="No savings goals yet" text="Set aside money for tax, equipment or a cash buffer. The money stays in your account, earmarked for the goal." />
        </Card>
      )}

      <Sheet visible={creating} title="New savings goal" onClose={() => !busy && setCreating(false)}>
        <Field label="Name" value={form.name} onChangeText={(name) => setForm({ ...form, name })} placeholder="e.g. Tax reserve" maxLength={80} />
        <Field label="Target" prefix="RM" value={form.target} onChangeText={(target) => setForm({ ...form, target })} keyboardType="decimal-pad" inputMode="decimal" placeholder="0.00" />
        <Picker<number>
          label="Keep the money in"
          value={form.account ?? savings?.id ?? null}
          onChange={(account) => setForm({ ...form, account })}
          options={accounts.map((a) => ({ value: a.id, label: a.name, detail: money(a.balance) }))}
        />
        <Field label="Target date (optional)" value={form.date} onChangeText={(date) => setForm({ ...form, date })} placeholder="YYYY-MM-DD" maxLength={10} />
        {formError ? <Banner text={formError} /> : null}
        <Button title="Create goal" onPress={create} loading={busy} />
      </Sheet>

      <Sheet visible={!!moving} title={moving?.mode === 'add' ? `Add to ${moving.goal.name}` : `Release from ${moving?.goal.name ?? ''}`} onClose={() => !busy && setMoving(null)}>
        {moving?.mode === 'add' ? (
          <>
            <Picker<number>
              label="From"
              value={moveFrom}
              onChange={setMoveFrom}
              options={accounts.map((a) => ({
                value: a.id,
                label: a.name,
                detail: a.id === moving.goal.account_id ? `${money(a.balance)} · earmark money already here` : `${money(a.balance)} · moves to ${moving.goal.account_name ?? 'the goal account'}`,
              }))}
            />
          </>
        ) : (
          <T tone="secondary">Released money stays in {moving?.goal.account_name}, free to spend. Saved: {money(moving?.goal.saved_amount ?? 0)}.</T>
        )}
        <Field label="Amount" prefix="RM" value={moveText} onChangeText={setMoveText} keyboardType="decimal-pad" inputMode="decimal" placeholder="0.00" />
        {formError ? <Banner text={formError} /> : null}
        <Button title={moving?.mode === 'add' ? 'Add money' : 'Release money'} onPress={move} loading={busy} />
      </Sheet>

      <Sheet visible={!!deleting} title="Delete goal?" onClose={() => !busy && setDeleting(null)}>
        <T tone="secondary">“{deleting?.name}” will be deleted. Its {money(deleting?.saved_amount ?? 0)} stays in {deleting?.account_name}, free to spend.</T>
        {formError ? <Banner text={formError} /> : null}
        <Button title="Delete goal" variant="danger" loading={busy} onPress={() => deleting && run(() => api.del(`/banking/goals/${deleting.id}`), () => setDeleting(null))} />
        <Button title="Keep it" variant="plain" onPress={() => setDeleting(null)} disabled={busy} />
      </Sheet>
    </>
  );
}

// ----------------------------------------------------------------- bills

function Bills({ data, error }: { data: { items: RecurringItem[]; monthly_total: number } | null; error: string | null }) {
  if (error) return <Banner text={error} />;
  if (!data) return <Loading />;
  return (
    <>
      <Card style={{ gap: 4 }}>
        <T variant="footnote" tone="secondary" style={{ fontWeight: '500' }}>
          Regular bills and subscriptions
        </T>
        <T variant="title">{money(data.monthly_total)} a month</T>
        <T variant="footnote" tone="tertiary">
          Found from charges that repeat every week or month for about the same amount over the last 6 months.
        </T>
      </Card>
      <Card padded={false}>
        {data.items.length ? (
          data.items.map((r, i) => (
            <View key={r.merchant}>
              {i > 0 ? <Divider inset={68} /> : null}
              <ListRow
                icon="repeat"
                title={r.merchant}
                detail={`${r.cadence === 'monthly' ? 'Monthly' : 'Weekly'} · ${r.category ?? 'Uncategorised'} · next around ${shortDate(r.next_expected)}`}
                right={
                  <T variant="callout" style={{ fontWeight: '600' }}>
                    {money(r.average_amount)}
                  </T>
                }
              />
            </View>
          ))
        ) : (
          <Empty icon="repeat" title="No regular bills found" text="Bills show here once the same charge has repeated at least 3 times." />
        )}
      </Card>
    </>
  );
}

const styles = StyleSheet.create({
  budgetRow: { padding: Spacing.five, gap: Spacing.two },
  between: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: Spacing.two },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two },
});
