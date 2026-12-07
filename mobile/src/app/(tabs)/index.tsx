import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useRef } from 'react';
import { StyleSheet, View } from 'react-native';

import { BalanceChart, balanceSeries } from '@/components/balance-chart';
import { CashBars, SpendingDonut } from '@/components/charts';
import { Glass } from '@/components/glass';
import { Hero } from '@/components/hero';
import { Icon, type IconName } from '@/components/icon';
import { CountUp, PressScale, Shimmer } from '@/components/motion';
import { TransactionRow } from '@/components/transaction-row';
import { Banner, Button, Card, Divider, Empty, ListRow, Loading, Screen, SectionTitle, T } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useAuth } from '@/lib/auth';
import { greeting, money } from '@/lib/format';
import type { Account, DailyCashFlow, Runway, Summary, Transaction } from '@/lib/types';

import { useApi } from '@/lib/use-api';

interface Spending {
  breakdown: { category_id: number; category_name: string; amount: string }[];
  total: string;
}

/** Start of the 30-day window, fixed for the life of the app session. */
const SPEND_FROM = new Date(Date.now() - 30 * 86400000).toISOString().slice(0, 19);

const ACTIONS: { icon: IconName; label: string; go: () => void }[] = [
  { icon: 'plus', label: 'Record', go: () => router.push('/add') },
  { icon: 'bank', label: 'Account', go: () => router.push('/new-account') },
  { icon: 'budgets', label: 'Budgets', go: () => router.navigate('/budgets') },
  { icon: 'list', label: 'History', go: () => router.push('/transactions') },
];

export default function Home() {
  const c = useTheme();
  const { me } = useAuth();
  const summary = useApi<Summary>('/analytics/summary?days=30');
  const daily = useApi<DailyCashFlow>('/analytics/cash-flow/daily?days=30');
  const runway = useApi<Runway>('/analytics/runway');
  const accounts = useApi<Account[]>('/accounts');
  const recent = useApi<Transaction[]>('/transactions?limit=6');
  const unread = useApi<{ unread_count: number }>('/notifications/unread-count');
  const spending = useApi<Spending>(`/analytics/spending?start=${SPEND_FROM}`);

  const reload = async () => {
    await Promise.all([summary.reload(), daily.reload(), runway.reload(), accounts.reload(), recent.reload(), unread.reload(), spending.reload()]);
  };
  // Refresh when coming back from recording money or adding an account.
  const reloadRef = useRef(reload);
  useEffect(() => {
    reloadRef.current = reload;
  });
  const firstFocus = useRef(true);
  useFocusEffect(
    useCallback(() => {
      if (firstFocus.current) {
        firstFocus.current = false;
        return;
      }
      reloadRef.current();
    }, []),
  );
  const noAccounts = accounts.data !== null && accounts.data.length === 0;
  const slices = (spending.data?.breakdown ?? []).map((b) => ({ id: b.category_id, name: b.category_name, amount: Number(b.amount) }));
  const lastDays = (daily.data?.series ?? []).slice(-14).map((d) => ({ date: d.date, income: Number(d.income), expenses: Number(d.expenses) }));

  const total = Number(summary.data?.total_balance ?? 0);
  // No chart until something is recorded: a flat line says nothing.
  const points = daily.data?.series.length ? balanceSeries(total, daily.data.series) : [];
  const change = points.length > 1 ? points[points.length - 1].value - points[0].value : 0;
  const changePct = points.length > 1 && points[0].value ? (change / Math.abs(points[0].value)) * 100 : 0;
  const net = Number(summary.data?.net_cash_flow ?? 0);
  const unreadCount = unread.data?.unread_count ?? 0;

  return (
    <Screen
      title={greeting()}
      subtitle={me?.business_name}
      onRefresh={reload}
      right={
        <PressScale
          accessibilityRole="button"
          accessibilityLabel={`Notifications${unreadCount ? `, ${unreadCount} unread` : ''}`}
          onPress={() => router.push('/notifications')}>
          <Glass radius={22} style={styles.bell}>
            <Icon name="bell" size={18} color={c.text} />
          </Glass>
          {unreadCount ? (
            <View style={[styles.dot, { backgroundColor: c.negative }]}>
              <T variant="caption" style={{ color: '#fff', fontSize: 10, lineHeight: 12 }}>
                {unreadCount > 9 ? '9+' : unreadCount}
              </T>
            </View>
          ) : null}
        </PressScale>
      }>
      {summary.error ? <Banner text={summary.error} /> : null}

      {noAccounts ? (
        <Card style={{ gap: Spacing.three }}>
          <T variant="headline">Welcome to FinMind</T>
          <T tone="secondary">
            Start by adding the accounts your business uses, with what each holds today. Then record money in and out, and your charts, budgets and forecasts fill in from it.
          </T>
          <Button title="Add your first account" icon="plus" onPress={() => router.push('/new-account')} />
        </Card>
      ) : null}

      <Hero>
        <View style={{ gap: 4 }}>
          <T variant="footnote" tone="secondary" style={{ fontWeight: '500' }}>
            Total balance
          </T>
          {summary.loading ? (
            <Shimmer height={40} width="70%" radius={10} style={{ marginVertical: 2 }} />
          ) : (
            <CountUp
              value={total}
              format={money}
              style={[styles.figure, { color: c.text, fontSize: figureSize(money(total)), lineHeight: figureSize(money(total)) + 6 }]}
            />
          )}
          {points.length > 1 ? (
            <T variant="footnote" tone={change >= 0 ? 'positive' : 'negative'} style={{ fontWeight: '600' }}>
              {change >= 0 ? '▲' : '▼'} {money(Math.abs(change))} ({Math.abs(changePct).toFixed(1)}%) in 30 days
            </T>
          ) : null}
        </View>
        {points.length > 1 ? <BalanceChart points={points} /> : null}
        <View style={styles.chips}>
          <Chip label="Net, 30 days" value={money(net)} tone={net >= 0 ? 'positive' : 'negative'} />
          <Chip
            label="Runway"
            value={runway.data?.months ? `${Number(runway.data.months).toFixed(1)} months` : runway.data?.insufficient_data ? 'Not enough data' : '—'}
          />
        </View>
      </Hero>

      <View style={styles.actions}>
        {ACTIONS.map((a) => (
          <PressScale key={a.label} accessibilityRole="button" accessibilityLabel={a.label} onPress={a.go} scaleTo={0.9} style={styles.action}>
            <Glass radius={29} tint={c.primary} style={styles.actionIcon}>
              <Icon name={a.icon} size={21} color="#ffffff" />
            </Glass>
            <T variant="footnote" style={{ fontWeight: '500' }}>
              {a.label}
            </T>
          </PressScale>
        ))}
      </View>

      <SectionTitle>Spending by category</SectionTitle>
      <Card>
        {spending.loading ? (
          <Loading rows={2} />
        ) : spending.error ? (
          <Banner text={spending.error} />
        ) : slices.some((s) => s.amount > 0) ? (
          <SpendingDonut slices={slices} />
        ) : (
          <Empty icon="budgets" title="No spending in the last 30 days" />
        )}
      </Card>

      <SectionTitle>Money in and out, 14 days</SectionTitle>
      <Card>{daily.loading ? <Loading rows={2} /> : lastDays.length ? <CashBars days={lastDays} /> : <Empty icon="cash" title="No activity yet" />}</Card>

      <SectionTitle>Accounts</SectionTitle>
      <Card padded={false}>
        {accounts.loading ? (
          <Loading />
        ) : accounts.error ? (
          <View style={{ padding: Spacing.four }}>
            <Banner text={accounts.error} />
          </View>
        ) : noAccounts ? (
          <View style={{ padding: Spacing.four, gap: Spacing.three }}>
            <Empty icon="bank" title="No accounts yet" text="Add your current account, savings or cash." />
            <Button title="Add an account" variant="secondary" icon="plus" onPress={() => router.push('/new-account')} />
          </View>
        ) : (
          accounts.data?.map((a, i) => (
            <View key={a.id}>
              {i > 0 ? <Divider inset={68} /> : null}
              <ListRow
                icon="bank"
                title={a.name}
                right={
                  <T variant="callout" style={{ fontWeight: '600', fontVariant: ['tabular-nums'] }}>
                    {money(a.balance)}
                  </T>
                }
              />
            </View>
          ))
        )}
      </Card>

      <SectionTitle action={<Button small variant="plain" title="See all" onPress={() => router.push('/transactions')} />}>
        Recent activity
      </SectionTitle>
      <Card padded={false}>
        {recent.loading ? (
          <Loading />
        ) : recent.data?.length ? (
          recent.data.map((tx, i) => (
            <View key={tx.id}>
              {i > 0 ? <Divider inset={68} /> : null}
              <TransactionRow tx={tx} />
            </View>
          ))
        ) : (
          <View style={{ padding: Spacing.four, gap: Spacing.three }}>
            <Empty icon="list" title="Nothing recorded yet" text="Record a sale, a bill or any money in or out." />
            {noAccounts ? null : <Button title="Record money" variant="secondary" icon="plus" onPress={() => router.push('/add')} />}
          </View>
        )}
      </Card>
    </Screen>
  );
}

/** Smaller type for longer balances so they stay on one line. */
function figureSize(text: string): number {
  return text.length <= 12 ? 36 : text.length <= 15 ? 30 : 24;
}

function Chip({ label, value, tone = 'primary' }: { label: string; value: string; tone?: 'primary' | 'positive' | 'negative' }) {
  return (
    <Glass radius={16} clear style={styles.chip}>
      <T variant="caption" tone="secondary">
        {label}
      </T>
      <T variant="callout" tone={tone} style={{ fontWeight: '600' }}>
        {value}
      </T>
    </Glass>
  );
}

const styles = StyleSheet.create({
  bell: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  figure: { fontWeight: '700', letterSpacing: -1, fontVariant: ['tabular-nums'] },
  dot: { position: 'absolute', top: -2, right: -2, minWidth: 17, height: 17, borderRadius: 9, paddingHorizontal: 4, alignItems: 'center', justifyContent: 'center' },
  chips: { flexDirection: 'row', gap: Spacing.three },
  chip: { flex: 1, paddingHorizontal: Spacing.four, paddingVertical: Spacing.three, gap: 2 },
  actions: { flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: Spacing.two },
  action: { alignItems: 'center', gap: 6, width: 72 },
  actionIcon: { width: 58, height: 58, alignItems: 'center', justifyContent: 'center' },
});
