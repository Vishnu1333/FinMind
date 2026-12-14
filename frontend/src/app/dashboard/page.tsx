'use client';

import Link from 'next/link';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ComposedChart,
  Line,
  Pie,
  PieChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  ArrowLeftRight,
  CalendarClock,
  ChevronRight,
  Send,
  ShieldAlert,
  Sparkles,
  Target,
  TrendingDown,
  TrendingUp,
  Wallet,
} from 'lucide-react';
import { useApi } from '@/hooks/useApi';
import { useAuth } from '@/lib/auth';
import { apiErrorMessage } from '@/lib/api';
import { formatDate, formatMYR, formatSignedMYR } from '@/lib/format';
import { Badge, Button, Card, CardHeader, Skeleton, Stat, cn } from '@/components/ui';
import { AccuracyTag } from '@/components/accuracy';
import { EmptyState, ErrorState, PageHeader } from '@/components/states';
import { CHART_COLORS, ChartTooltip, axisProps, gridProps, useChartMotion } from '@/components/charts';
import { AiOrb, AnimatedNumber, Reveal } from '@/components/glass';
import { Sparkline } from '@/components/graphics';

interface SummaryData {
  currency: string;
  accounts: { account_id: number; name: string; balance: string }[];
  total_balance: string;
  total_income: string;
  total_expenses: string;
  net_cash_flow: string;
  transaction_count?: number;
}

interface RunwayData {
  months: string | null;
  insufficient_data: boolean;
  message: string | null;
}

interface DailyData {
  days: number;
  series: { date: string; income: string; expenses: string; net: string }[];
}

interface SpendingData {
  currency: string;
  breakdown: { category_id: number; category_name: string; amount: string; percentage: string }[];
  total: string;
}

interface ForecastData {
  currency: string;
  forecast: { day: number; date: string; predicted_cashflow: number; cumulative: number }[];
  model: {
    selected: string;
    trained_on_days: number;
    business_context_days?: number;
    holdout_mae_scaled: number;
    candidates: Record<string, { holdout_mae_scaled: number }>;
  };
}

interface Transaction {
  id: number;
  amount: number;
  merchant: string | null;
  description: string | null;
  timestamp: string;
  type: string;
  category_name: string | null;
}

interface AnomalyData {
  available: boolean;
  anomalies: {
    transaction_id: number;
    date: string;
    amount: number;
    merchant: string | null;
    category: string | null;
    reasons: string[];
  }[];
}

const shortDate = (iso: string) => new Date(iso).toLocaleDateString('en-MY', { month: 'short', day: 'numeric' });

function greeting() {
  const h = new Date().getHours();
  return h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening';
}

/**
 * Balance over the last 30 days, rebuilt backwards from today's real balance
 * and the real daily net cash flow (no projected or invented points).
 */
function BalanceTrend({ series, endBalance }: { series: { label: string; net: number }[]; endBalance: number }) {
  const motion = useChartMotion(1100);
  if (series.length < 2 || !Number.isFinite(endBalance)) return <div className="hidden lg:block" />;
  const points: { label: string; balance: number }[] = new Array(series.length);
  let bal = endBalance;
  for (let i = series.length - 1; i >= 0; i--) {
    points[i] = { label: series[i].label, balance: Math.round(bal * 100) / 100 };
    bal -= series[i].net;
  }
  const first = points[0].balance;
  const change = endBalance - first;
  const pct = first ? (change / Math.abs(first)) * 100 : 0;
  return (
    <div className="min-w-0 flex flex-col">
      <div className="flex items-baseline justify-between gap-3">
        <p className="text-[13px] font-medium text-ink-600">Balance · last 30 days</p>
        <p className={cn('text-[13px] font-semibold tabular', change >= 0 ? 'text-positive-600' : 'text-negative-600')}>
          {formatSignedMYR(change)} ({pct >= 0 ? '+' : ''}
          {pct.toFixed(1)}%)
        </p>
      </div>
      <div className="h-[170px] sm:h-[190px] mt-2 -mx-2">
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={points} margin={{ top: 8, right: 8, left: 8, bottom: 0 }}>
            <defs>
              <linearGradient id="bal-fill" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="var(--chart-net)" stopOpacity={0.28} />
                <stop offset="100%" stopColor="var(--chart-net)" stopOpacity={0} />
              </linearGradient>
            </defs>
            <XAxis dataKey="label" {...axisProps} interval="preserveStartEnd" minTickGap={40} />
            <YAxis hide domain={['dataMin - 1000', 'dataMax + 1000']} />
            <Tooltip content={<ChartTooltip formatter={(v) => formatMYR(v)} />} cursor={{ stroke: 'var(--chart-ref)' }} />
            <Area type="monotone" dataKey="balance" name="Balance" stroke="var(--chart-net)" strokeWidth={2.4} fill="url(#bal-fill)" activeDot={{ r: 4.5, strokeWidth: 2, stroke: 'var(--surface)' }} {...motion} />
          </AreaChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}

export default function DashboardPage() {
  const { user } = useAuth();
  const motion = useChartMotion();
  const summary = useApi<SummaryData>('/analytics/summary?days=30');
  const runway = useApi<RunwayData>('/analytics/runway');
  const daily = useApi<DailyData>('/analytics/cash-flow/daily?days=30');
  const spending = useApi<SpendingData>('/analytics/spending');
  const forecast = useApi<ForecastData>('/predictions/forecast?days=30');
  const transactions = useApi<Transaction[]>('/transactions?limit=5');
  const anomalies = useApi<AnomalyData>('/predictions/anomalies?top_n=3');

  const refetchAll = () => {
    summary.refetch();
    runway.refetch();
    daily.refetch();
    spending.refetch();
    forecast.refetch();
    transactions.refetch();
    anomalies.refetch();
  };

  if (summary.loading && !summary.data) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-[220px] rounded-[26px]" />
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {[0, 1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-28 rounded-[18px]" />
          ))}
        </div>
        <Skeleton className="h-80 rounded-[18px]" />
      </div>
    );
  }

  if (summary.error || !summary.data) {
    return (
      <div className="space-y-6">
        <PageHeader accuracy="records" title="Dashboard" subtitle="Financial overview" />
        <ErrorState message={apiErrorMessage(summary.error, 'your financial overview')} onRetry={refetchAll} />
      </div>
    );
  }

  const s = summary.data;
  const hasAccounts = s.accounts && s.accounts.length > 0;
  const hasTransactions =
    (transactions.data && transactions.data.length > 0) || (s.transaction_count !== undefined && s.transaction_count > 0);
  const hasActivity =
    parseFloat(s.total_balance) !== 0 || parseFloat(s.total_income) !== 0 || parseFloat(s.total_expenses) !== 0;

  if (!hasAccounts && !hasTransactions && !hasActivity) {
    return (
      <div className="space-y-6">
        <PageHeader accuracy="records" title="Financial overview" subtitle="Your financial workspace is ready." />
        <Card className="p-12 text-center">
          <div className="max-w-md mx-auto space-y-4">
            <AiOrb size={48} className="mx-auto" />
            <h3 className="text-[18px] font-semibold text-ink-950">Your financial workspace is ready.</h3>
            <p className="text-[13.5px] text-ink-500 leading-relaxed">
              Connect an account or add transactions to see your financial overview.
            </p>
            <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
              <Link href="/accounts">
                <Button size="sm">
                  <Wallet className="w-4 h-4" /> View Accounts
                </Button>
              </Link>
              <Link href="/transactions">
                <Button variant="secondary" size="sm">
                  <ArrowLeftRight className="w-4 h-4" /> View Transactions
                </Button>
              </Link>
              <Link href="/assistant">
                <Button variant="secondary" size="sm">
                  <Sparkles className="w-4 h-4" /> Ask FinMind AI
                </Button>
              </Link>
            </div>
          </div>
        </Card>
      </div>
    );
  }

  const totalBalance = parseFloat(s.total_balance);
  const totalIncome = parseFloat(s.total_income);
  const totalExpenses = parseFloat(s.total_expenses);
  const netFlow = parseFloat(s.net_cash_flow);
  const runwayMonths =
    runway.data && !runway.data.insufficient_data && runway.data.months ? parseFloat(runway.data.months) : null;
  const runwayTone =
    runwayMonths === null ? 'neutral' : runwayMonths < 3 ? 'negative' : runwayMonths < 6 ? 'caution' : 'positive';

  const dailySeries = (daily.data?.series ?? []).map((p) => ({
    date: p.date,
    net: parseFloat(p.net),
    income: parseFloat(p.income),
    expenses: parseFloat(p.expenses),
    label: shortDate(p.date),
  }));

  // Weekly income vs expenses, built from the same daily series.
  const weekly: { label: string; income: number; expenses: number }[] = [];
  dailySeries.forEach((d, i) => {
    const w = Math.floor(i / 7);
    if (!weekly[w]) weekly[w] = { label: `Wk of ${d.label}`, income: 0, expenses: 0 };
    weekly[w].income += d.income;
    weekly[w].expenses += d.expenses;
  });

  const spendingData = (spending.data?.breakdown ?? []).slice(0, 6).map((b) => ({
    name: b.category_name,
    value: parseFloat(b.amount),
    pct: parseFloat(b.percentage),
  }));
  const spendingTotal = spending.data ? parseFloat(spending.data.total) : 0;

  const fc = forecast.data;
  const forecastProjected = fc ? fc.forecast.reduce((sum, p) => sum + p.predicted_cashflow, 0) : null;
  // Actual (last 30 days) then the model's forecast, joined at today.
  const forecastSeries = fc
    ? [
        ...dailySeries.map((d, i) => ({
          label: d.label,
          actual: d.net,
          forecast: i === dailySeries.length - 1 ? d.net : null,
        })),
        ...fc.forecast.map((p) => ({ label: shortDate(p.date), actual: null, forecast: p.predicted_cashflow })),
      ]
    : [];
  const todayLabel = dailySeries.length ? dailySeries[dailySeries.length - 1].label : undefined;

  const topAnomalies = anomalies.data?.available ? (anomalies.data.anomalies ?? []).slice(0, 2) : [];
  // Only greet by name when the email starts with a real-looking first name.
  const emailName = user?.email ? user.email.split('@')[0].split(/[._-]/)[0] : '';
  const firstName = /^[a-z]{2,14}$/i.test(emailName) ? emailName[0].toUpperCase() + emailName.slice(1).toLowerCase() : '';

  return (
    <div className="space-y-6">
      {/* Hero: total balance and its real 30-day trend */}
      <section className="hero-panel relative overflow-hidden rounded-[28px] animate-fade-up">
        <div className="relative grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)] gap-6 px-6 sm:px-9 pt-8 pb-6 sm:pb-7">
          <div className="min-w-0">
            <p className="text-[13px] font-medium text-ink-500">
              {greeting()}
              {firstName ? `, ${firstName}` : ''}
            </p>
            <h1 className="mt-1 text-[15px] text-ink-600">{user?.business_name ?? 'Your business'} · total balance</h1>
            <AccuracyTag kind="records" className="mt-1.5" />
            <p className="mt-3 text-[44px] sm:text-[56px] leading-none font-semibold tracking-[-0.03em] text-ink-950">
              <AnimatedNumber value={totalBalance} format={(n) => formatMYR(n)} duration={1000} />
            </p>
            <div className="mt-6 flex flex-wrap gap-2">
              <span className="hero-chip">
                <Wallet className="w-3.5 h-3.5 text-primary-600" />
                {s.accounts.length} account{s.accounts.length === 1 ? '' : 's'}
              </span>
              <span className="hero-chip tabular">
                {netFlow >= 0 ? <TrendingUp className="w-3.5 h-3.5 text-positive-600" /> : <TrendingDown className="w-3.5 h-3.5 text-negative-600" />}
                Net {formatSignedMYR(netFlow)} · 30 days
              </span>
              <span className="hero-chip">
                <CalendarClock className="w-3.5 h-3.5 text-primary-600" />
                {runwayMonths !== null ? `Runway ${runwayMonths.toFixed(1)} months` : 'Runway needs more history'}
              </span>
            </div>
            <div className="mt-6 flex flex-wrap gap-2">
              <Link href="/payments" className="press focus-ring inline-flex items-center gap-1.5 h-10 px-5 rounded-full bg-primary-600 text-on-primary text-[14px] font-medium hover:bg-primary-700">
                <Send className="w-4 h-4" /> Move money
              </Link>
              <Link href="/budgets" className="press focus-ring inline-flex items-center gap-1.5 h-10 px-5 rounded-full border border-line-strong text-ink-900 text-[14px] font-medium hover:bg-surface-hover">
                <Target className="w-4 h-4" /> Budgets &amp; goals
              </Link>
            </div>
          </div>
          <BalanceTrend series={dailySeries} endBalance={totalBalance} />
        </div>
      </section>

      {/* KPI row — solid, readable surfaces */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {[
          {
            label: 'Income · 30 days',
            value: <AnimatedNumber value={totalIncome} format={(n) => formatMYR(n)} />,
            tone: 'positive' as const,
            icon: <TrendingUp className="w-4 h-4" />,
            sub: 'Money in across all accounts',
            spark: <Sparkline values={dailySeries.map((d) => d.income)} tone="positive" className="w-full h-full" label="Daily income, last 30 days" />,
          },
          {
            label: 'Expenses · 30 days',
            value: <AnimatedNumber value={totalExpenses} format={(n) => formatMYR(n)} />,
            tone: 'negative' as const,
            icon: <TrendingDown className="w-4 h-4" />,
            sub: 'Money out across all accounts',
            spark: <Sparkline values={dailySeries.map((d) => d.expenses)} tone="negative" className="w-full h-full" label="Daily expenses, last 30 days" />,
          },
          {
            label: 'Net cash flow · 30 days',
            value: <AnimatedNumber value={netFlow} format={(n) => formatSignedMYR(n)} />,
            tone: netFlow >= 0 ? ('positive' as const) : ('negative' as const),
            icon: <ArrowLeftRight className="w-4 h-4" />,
            sub: netFlow >= 0 ? 'Inflow exceeded outflow' : 'Outflow exceeded inflow',
            spark: (
              <Sparkline
                values={dailySeries.reduce<number[]>((acc, d) => [...acc, (acc.at(-1) ?? 0) + d.net], [])}
                tone={netFlow >= 0 ? 'positive' : 'negative'}
                className="w-full h-full"
                label="Cumulative net cash flow, last 30 days"
              />
            ),
          },
          {
            label: 'Cash runway',
            value:
              runwayMonths !== null ? (
                <AnimatedNumber value={runwayMonths} format={(n) => `${n.toFixed(1)} mo`} />
              ) : (
                '—'
              ),
            tone: runwayTone === 'negative' ? ('negative' as const) : ('neutral' as const),
            icon: <CalendarClock className="w-4 h-4" />,
            sub: runwayMonths !== null ? 'At the current burn rate' : 'Needs more expense history',
            spark: null as React.ReactNode,
          },
        ].map((k, i) => (
          <div key={k.label} className={`animate-fade-up stagger-${i + 1} h-full`}>
            <Stat label={k.label} value={k.value} tone={k.tone} icon={k.icon} sub={k.sub} spark={k.spark} accuracy="records" className="h-full" />
          </div>
        ))}
      </div>

      {runwayMonths !== null && runwayMonths < 6 && (
        <Card className="p-4 flex items-start gap-3 border-caution-600/20 bg-caution-50/60 animate-fade-up">
          <CalendarClock className="w-5 h-5 text-caution-600 mt-0.5 shrink-0" />
          <div className="text-[13px] text-ink-700">
            <span className="font-semibold text-caution-600">Cash runway attention:</span> at the current burn rate your
            balance covers about {runwayMonths.toFixed(1)} months
            {runwayMonths < 3 ? ' — consider reviewing recurring expenses soon.' : '.'}{' '}
            <Link href="/cash-flow" className="font-medium text-primary-600 hover:text-primary-700">
              Review cash flow
            </Link>
          </div>
        </Card>
      )}

      {/* Cash flow + spending donut */}
      <div className="grid grid-cols-1 xl:grid-cols-5 gap-6">
        <Reveal className="xl:col-span-3">
          <Card className="h-full">
            <CardHeader
              accuracy="records"
              title="Cash flow — last 30 days"
              subtitle="Daily net movement of money across your accounts"
              action={
                <Link href="/cash-flow">
                  <Button variant="ghost" size="sm">
                    Details <ChevronRight className="w-3.5 h-3.5" />
                  </Button>
                </Link>
              }
            />
            <div className="px-3 pb-4">
              {daily.loading ? (
                <Skeleton className="h-[260px] mx-3" />
              ) : daily.error ? (
                <ErrorState message={apiErrorMessage(daily.error, 'cash flow')} onRetry={daily.refetch} />
              ) : dailySeries.length === 0 ? (
                <EmptyState
                  icon={<TrendingUp className="w-6 h-6" />}
                  title="No cash-flow history yet."
                  description="Transactions will appear here as soon as your accounts have activity."
                />
              ) : (
                <div className="h-[260px]">
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={dailySeries} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
                      <defs>
                        <linearGradient id="netFill" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="0%" stopColor={CHART_COLORS.net} stopOpacity={0.26} />
                          <stop offset="100%" stopColor={CHART_COLORS.net} stopOpacity={0.01} />
                        </linearGradient>
                      </defs>
                      <CartesianGrid {...gridProps} />
                      <XAxis dataKey="label" {...axisProps} interval="preserveStartEnd" minTickGap={32} />
                      <YAxis {...axisProps} tickFormatter={(v) => formatMYR(v, true)} width={72} />
                      <ReferenceLine y={0} stroke={CHART_COLORS.reference} />
                      <Tooltip content={<ChartTooltip formatter={(v) => formatMYR(v)} />} cursor={{ stroke: 'var(--chart-ref)' }} />
                      <Area
                        type="monotone"
                        dataKey="net"
                        name="Net"
                        stroke={CHART_COLORS.net}
                        strokeWidth={2.2}
                        fill="url(#netFill)"
                        activeDot={{ r: 4.5, strokeWidth: 2, stroke: 'var(--surface)' }}
                        {...motion}
                        animationDuration={1100}
                      />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
              )}
            </div>
          </Card>
        </Reveal>

        <Reveal className="xl:col-span-2" delay={80}>
          <Card className="h-full">
            <CardHeader
              accuracy="records"
              title="Spending by category"
              subtitle="Where your money went"
              action={
                <Link href="/analytics">
                  <Button variant="ghost" size="sm">
                    Details <ChevronRight className="w-3.5 h-3.5" />
                  </Button>
                </Link>
              }
            />
            {spending.loading ? (
              <div className="p-6">
                <Skeleton className="h-[200px]" />
              </div>
            ) : spending.error ? (
              <ErrorState message={apiErrorMessage(spending.error, 'spending')} onRetry={spending.refetch} />
            ) : spendingData.length === 0 ? (
              <EmptyState
                icon={<TrendingDown className="w-6 h-6" />}
                title="No spending recorded"
                description="Category insights appear once you have expense transactions."
              />
            ) : (
              <div className="px-6 pb-6 flex flex-col sm:flex-row items-center gap-6">
                <div className="relative h-[190px] w-[190px] shrink-0">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={spendingData}
                        cx="50%"
                        cy="50%"
                        innerRadius={64}
                        outerRadius={90}
                        paddingAngle={2.5}
                        cornerRadius={6}
                        dataKey="value"
                        stroke="none"
                        startAngle={90}
                        endAngle={-270}
                        {...motion}
                        animationDuration={1000}
                      >
                        {spendingData.map((_, i) => (
                          <Cell key={i} fill={CHART_COLORS.palette[i % CHART_COLORS.palette.length]} />
                        ))}
                      </Pie>
                      <Tooltip content={<ChartTooltip formatter={(v) => formatMYR(v)} />} />
                    </PieChart>
                  </ResponsiveContainer>
                  <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
                    <span className="text-[11px] font-medium uppercase tracking-wide text-ink-500">Total</span>
                    <span className="text-[17px] font-semibold text-ink-950">
                      <AnimatedNumber value={spendingTotal} format={(n) => formatMYR(n, true)} />
                    </span>
                  </div>
                </div>
                <ul className="min-w-0 flex-1 w-full space-y-2.5">
                  {spendingData.slice(0, 5).map((item, i) => (
                    <li key={item.name} className="text-[13px]">
                      <div className="flex items-center justify-between gap-2">
                        <span className="flex items-center gap-2 text-ink-700 min-w-0">
                          <span
                            className="w-2.5 h-2.5 rounded-[4px] shrink-0"
                            style={{ background: CHART_COLORS.palette[i % CHART_COLORS.palette.length] }}
                          />
                          <span className="truncate">{item.name}</span>
                        </span>
                        <span className="tabular font-semibold text-ink-950 shrink-0">{formatMYR(item.value, true)}</span>
                      </div>
                      <div className="mt-1 h-1 rounded-full bg-ink-100 overflow-hidden">
                        <div
                          className="h-full rounded-full grow-x"
                          style={{
                            width: `${Math.min(100, item.pct)}%`,
                            background: CHART_COLORS.palette[i % CHART_COLORS.palette.length],
                            animationDelay: `${200 + i * 80}ms`,
                          }}
                        />
                      </div>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </Card>
        </Reveal>
      </div>

      {/* Income vs expenses bars + forecast preview */}
      <div className="grid grid-cols-1 xl:grid-cols-5 gap-6">
        <Reveal className="xl:col-span-2">
          <Card className="h-full">
            <CardHeader accuracy="records" title="Income vs expenses" subtitle="Weekly totals, last 30 days" />
            <div className="px-3 pb-4 h-[250px]">
              {weekly.length === 0 ? (
                <p className="px-3 text-[13px] text-ink-500">No activity in this period.</p>
              ) : (
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={weekly} margin={{ top: 8, right: 12, left: 0, bottom: 0 }} barGap={4}>
                    <CartesianGrid {...gridProps} />
                    <XAxis dataKey="label" {...axisProps} tickFormatter={(v: string) => v.replace('Wk of ', '')} />
                    <YAxis {...axisProps} tickFormatter={(v) => formatMYR(v, true)} width={64} />
                    <Tooltip content={<ChartTooltip formatter={(v) => formatMYR(v)} />} cursor={{ fill: 'var(--surface-soft)' }} />
                    <Bar dataKey="income" name="Income" fill={CHART_COLORS.income} radius={[6, 6, 2, 2]} maxBarSize={26} {...motion} />
                    <Bar dataKey="expenses" name="Expenses" fill={CHART_COLORS.expenses} radius={[6, 6, 2, 2]} maxBarSize={26} {...motion} animationBegin={150} />
                  </BarChart>
                </ResponsiveContainer>
              )}
            </div>
          </Card>
        </Reveal>

        <Reveal className="xl:col-span-3" delay={80}>
          <Card className="h-full">
            <CardHeader
              accuracy="forecast"
              title="Predictive intelligence"
              subtitle="Actual net cash flow, then the served model's 30-day forecast"
              action={
                <Link href="/predictions">
                  <Button variant="ghost" size="sm">
                    Details <ChevronRight className="w-3.5 h-3.5" />
                  </Button>
                </Link>
              }
            />
            <div className="px-6 pb-6">
              {forecast.loading ? (
                <Skeleton className="h-[200px]" />
              ) : forecast.error || !fc || (fc.forecast ?? []).length === 0 ? (
                <p className="text-[13px] text-ink-500 py-6">
                  Forecasting needs a little more transaction history. Check back once your account has about two months
                  of activity.
                </p>
              ) : (
                <div className="space-y-3">
                  <div className="flex flex-wrap items-end justify-between gap-3">
                    <div>
                      <p className="text-[12px] font-medium text-ink-500 uppercase tracking-wide">Projected net · next 30 days</p>
                      <p
                        className={`text-[26px] font-semibold mt-0.5 ${
                          (forecastProjected ?? 0) >= 0 ? 'text-positive-600' : 'text-negative-600'
                        }`}
                      >
                        <AnimatedNumber value={forecastProjected ?? 0} format={(n) => formatSignedMYR(n)} />
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      <Badge tone="primary">{fc.model.selected.toUpperCase()} · served model</Badge>
                      <Badge tone="neutral">
                        holdout MAE {fc.model.holdout_mae_scaled.toFixed(3)} (scaled, not RM)
                      </Badge>
                    </div>
                  </div>
                  <div className="h-[170px] -mx-3">
                    <ResponsiveContainer width="100%" height="100%">
                      <ComposedChart data={forecastSeries} margin={{ top: 6, right: 12, left: 0, bottom: 0 }}>
                        <CartesianGrid {...gridProps} />
                        <XAxis dataKey="label" {...axisProps} interval="preserveStartEnd" minTickGap={40} />
                        <YAxis {...axisProps} tickFormatter={(v) => formatMYR(v, true)} width={64} />
                        {todayLabel && (
                          <ReferenceLine
                            x={todayLabel}
                            stroke={CHART_COLORS.reference}
                            strokeDasharray="3 3"
                            label={{ value: 'Today', fill: 'var(--chart-axis)', fontSize: 10, position: 'insideTopRight' }}
                          />
                        )}
                        <Tooltip content={<ChartTooltip formatter={(v) => formatMYR(v)} />} />
                        <Line type="monotone" dataKey="actual" name="Actual" stroke={CHART_COLORS.net} strokeWidth={2} dot={false} connectNulls={false} {...motion} />
                        <Line
                          type="monotone"
                          dataKey="forecast"
                          name="Forecast"
                          stroke={CHART_COLORS.forecast}
                          strokeWidth={2}
                          strokeDasharray="5 4"
                          dot={false}
                          connectNulls={false}
                          {...motion}
                          animationBegin={700}
                        />
                      </ComposedChart>
                    </ResponsiveContainer>
                  </div>
                  <p className="text-[12px] text-ink-500 leading-relaxed">
                    Trained offline on {fc.model.trained_on_days} days of public daily series and applied to{' '}
                    {fc.model.business_context_days ?? 'the available'} days of this business&rsquo;s history; selected
                    among {Object.keys(fc.model.candidates ?? {}).length} candidate models by the lowest holdout error. No
                    confidence band is shown because the API does not provide one.
                  </p>
                </div>
              )}
            </div>
          </Card>
        </Reveal>
      </div>

      {/* AI insights + recent transactions */}
      <div className="grid grid-cols-1 xl:grid-cols-5 gap-6">
        <Reveal className="xl:col-span-2">
          <Card className="h-full">
            <CardHeader
              accuracy="records"
              title="AI insights"
              subtitle="Computed from your real financial data"
              action={
                <Link href="/anomalies">
                  <Button variant="ghost" size="sm">
                    All <ChevronRight className="w-3.5 h-3.5" />
                  </Button>
                </Link>
              }
            />
            <div className="px-6 pb-6 space-y-3">
              {anomalies.loading ? (
                <Skeleton className="h-20" />
              ) : topAnomalies.length > 0 ? (
                topAnomalies.map((a) => (
                  <div
                    key={a.transaction_id}
                    className="animate-ring-once flex items-start gap-3 rounded-xl bg-caution-50/70 border border-caution-600/15 p-3"
                  >
                    <ShieldAlert className="w-4 h-4 text-caution-600 mt-0.5 shrink-0" />
                    <div className="text-[12.5px] text-ink-700 min-w-0">
                      <span className="font-semibold">
                        {formatMYR(a.amount)} to {a.merchant || 'an unknown merchant'}
                      </span>{' '}
                      — {a.reasons[0] ?? 'flagged as unusual'}. <span className="text-ink-500">Worth a review; not proof of fraud.</span>
                    </div>
                  </div>
                ))
              ) : (
                <div className="flex items-start gap-3 rounded-xl bg-positive-50/70 border border-positive-600/15 p-3">
                  <Sparkles className="w-4 h-4 text-positive-600 mt-0.5 shrink-0" />
                  <p className="text-[12.5px] text-ink-700">No unusual transactions detected in your recent activity.</p>
                </div>
              )}
              <Link
                href="/assistant"
                className="press flex items-center justify-between gap-3 rounded-xl glass-tinted glass-specular p-3"
              >
                <span className="flex items-center gap-2.5 text-[12.5px] font-medium text-ink-800">
                  <AiOrb size={22} />
                  Ask FinMind AI about these numbers
                </span>
                <ChevronRight className="w-4 h-4 text-primary-600" />
              </Link>
            </div>
          </Card>
        </Reveal>

        <Reveal className="xl:col-span-3" delay={80}>
          <Card className="h-full">
            <CardHeader
              accuracy="records"
              title="Recent transactions"
              subtitle="Latest activity across your accounts"
              action={
                <Link href="/transactions">
                  <Button variant="ghost" size="sm">
                    View all <ChevronRight className="w-3.5 h-3.5" />
                  </Button>
                </Link>
              }
            />
            {transactions.loading ? (
              <div className="p-6 space-y-3">
                {[0, 1, 2].map((i) => (
                  <Skeleton key={i} className="h-10" />
                ))}
              </div>
            ) : transactions.error ? (
              <ErrorState message={apiErrorMessage(transactions.error, 'transactions')} onRetry={transactions.refetch} />
            ) : (transactions.data ?? []).length === 0 ? (
              <EmptyState
                icon={<ArrowLeftRight className="w-6 h-6" />}
                title="No transactions yet"
                description="Your account activity will appear here."
              />
            ) : (
              <ul className="divide-y divide-line/70">
                {(transactions.data ?? []).map((t, i) => (
                  <li
                    key={t.id}
                    className={`animate-fade-up stagger-${Math.min(i + 1, 6)} flex items-center justify-between gap-4 px-6 py-3.5 hover:bg-surface-soft/60 transition-colors`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span
                        className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                          t.type === 'credit' ? 'bg-positive-50 text-positive-600' : 'bg-surface-soft text-primary-600'
                        }`}
                      >
                        {t.type === 'credit' ? <TrendingUp className="w-4 h-4" /> : <TrendingDown className="w-4 h-4" />}
                      </span>
                      <div className="min-w-0">
                        <p className="text-[13.5px] font-medium text-ink-950 truncate">
                          {t.merchant || t.description || 'Transaction'}
                        </p>
                        <p className="text-[12px] text-ink-500">
                          {formatDate(t.timestamp)}
                          {t.category_name ? ` · ${t.category_name}` : ''}
                        </p>
                      </div>
                    </div>
                    <span
                      className={`tabular text-[14px] font-semibold shrink-0 ${
                        t.type === 'credit' ? 'text-positive-600' : 'text-ink-950'
                      }`}
                    >
                      {t.type === 'credit' ? '+' : '−'}
                      {formatMYR(t.amount)}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </Reveal>
      </div>
    </div>
  );
}
