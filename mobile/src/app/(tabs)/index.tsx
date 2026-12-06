import { router } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';

import { BalanceChart, balanceSeries } from '@/components/balance-chart';
import { Hero } from '@/components/hero';
import { Icon, type IconName } from '@/components/icon';
import { TransactionRow } from '@/components/transaction-row';
import { Banner, Button, Card, Divider, Empty, ListRow, Loading, Screen, SectionTitle, T } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useAuth } from '@/lib/auth';
import { greeting, money } from '@/lib/format';
import type { Account, DailyCashFlow, Runway, Summary, Transaction } from '@/lib/types';
import { useApi } from '@/lib/use-api';

const ACTIONS: { icon: IconName; label: string; go: () => void }[] = [
  { icon: 'send', label: 'Send', go: () => router.navigate('/payments') },
  { icon: 'budgets', label: 'Budgets', go: () => router.navigate('/budgets') },
  { icon: 'card', label: 'Cards', go: () => router.push('/cards') },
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

  const reload = async () => {
    await Promise.all([summary.reload(), daily.reload(), runway.reload(), accounts.reload(), recent.reload(), unread.reload()]);
  };

  const total = Number(summary.data?.total_balance ?? 0);
  const points = daily.data ? balanceSeries(total, daily.data.series) : [];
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
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Notifications${unreadCount ? `, ${unreadCount} unread` : ''}`}
          onPress={() => router.push('/notifications')}
          style={[styles.bell, { backgroundColor: c.surface, borderColor: c.line }]}>
          <Icon name="bell" size={18} color={c.text} />
          {unreadCount ? (
            <View style={[styles.dot, { backgroundColor: c.negative }]}>
              <T variant="caption" style={{ color: '#fff', fontSize: 10, lineHeight: 12 }}>
                {unreadCount > 9 ? '9+' : unreadCount}
              </T>
            </View>
          ) : null}
        </Pressable>
      }>
      {summary.error ? <Banner text={summary.error} /> : null}

      <Hero>
        <View style={{ gap: 4 }}>
          <T variant="footnote" tone="secondary" style={{ fontWeight: '500' }}>
            Total balance
          </T>
          {summary.loading ? <Loading /> : <T variant="figure" numberOfLines={1} adjustsFontSizeToFit style={{ fontSize: figureSize(money(total)), lineHeight: figureSize(money(total)) + 6 }}>
              {money(total)}
            </T>}
          {points.length > 1 ? (
            <T variant="footnote" tone={change >= 0 ? 'positive' : 'negative'} style={{ fontWeight: '600' }}>
              {change >= 0 ? '▲' : '▼'} {money(Math.abs(change))} ({Math.abs(changePct).toFixed(1)}%) in 30 days
            </T>
          ) : null}
        </View>
        <BalanceChart points={points} />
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
          <Pressable key={a.label} accessibilityRole="button" onPress={a.go} style={({ pressed }) => [styles.action, pressed && { opacity: 0.6 }]}>
            <View style={[styles.actionIcon, { backgroundColor: c.primary }]}>
              <Icon name={a.icon} size={20} color={c.onPrimary} />
            </View>
            <T variant="footnote" style={{ fontWeight: '500' }}>
              {a.label}
            </T>
          </Pressable>
        ))}
      </View>

      <SectionTitle>Accounts</SectionTitle>
      <Card padded={false}>
        {accounts.loading ? (
          <Loading />
        ) : accounts.error ? (
          <View style={{ padding: Spacing.four }}>
            <Banner text={accounts.error} />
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
          <Empty icon="list" title="No transactions yet" />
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
  const c = useTheme();
  return (
    <View style={[styles.chip, { backgroundColor: c.dark ? 'rgba(255,255,255,0.06)' : 'rgba(255,255,255,0.75)', borderColor: c.line }]}>
      <T variant="caption" tone="secondary">
        {label}
      </T>
      <T variant="callout" tone={tone} style={{ fontWeight: '600' }}>
        {value}
      </T>
    </View>
  );
}

const styles = StyleSheet.create({
  bell: { width: 40, height: 40, borderRadius: 20, borderWidth: StyleSheet.hairlineWidth, alignItems: 'center', justifyContent: 'center' },
  dot: { position: 'absolute', top: -2, right: -2, minWidth: 17, height: 17, borderRadius: 9, paddingHorizontal: 4, alignItems: 'center', justifyContent: 'center' },
  chips: { flexDirection: 'row', gap: Spacing.three },
  chip: { flex: 1, borderRadius: 14, borderWidth: StyleSheet.hairlineWidth, paddingHorizontal: Spacing.four, paddingVertical: Spacing.three, gap: 2 },
  actions: { flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: Spacing.two },
  action: { alignItems: 'center', gap: 6, width: 72 },
  actionIcon: { width: 52, height: 52, borderRadius: 26, alignItems: 'center', justifyContent: 'center' },
});
