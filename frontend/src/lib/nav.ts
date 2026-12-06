import {
  Send,
  Target,
  LayoutDashboard,
  Wallet,
  ArrowLeftRight,
  CreditCard,
  LineChart,
  PieChart,
  TrendingUp,
  ShieldAlert,
  FileText,
  FileSearch,
  Sparkles,
  Bell,
  LifeBuoy,
  Settings,
  FlaskConical,
} from 'lucide-react';

export interface NavItem {
  name: string;
  href: string;
  icon: React.ComponentType<{ className?: string }>;
  keywords?: string;
}

/** Single source of truth for navigation (sidebar, drawer, command palette). */
export const NAV_SECTIONS: { label: string; items: NavItem[] }[] = [
  {
    label: 'Overview',
    items: [{ name: 'Dashboard', href: '/dashboard', icon: LayoutDashboard, keywords: 'home overview kpi' }],
  },
  {
    label: 'Banking',
    items: [
      { name: 'Accounts', href: '/accounts', icon: Wallet, keywords: 'balance bank' },
      { name: 'Transactions', href: '/transactions', icon: ArrowLeftRight, keywords: 'payments history search' },
      { name: 'Payments', href: '/payments', icon: Send, keywords: 'transfer pay payee send scheduled recurring duitnow' },
      { name: 'Cards', href: '/cards', icon: CreditCard, keywords: 'block freeze debit credit limits controls' },
      { name: 'Budgets & Goals', href: '/budgets', icon: Target, keywords: 'budget savings goal bills subscriptions recurring' },
    ],
  },
  {
    label: 'Financial Intelligence',
    items: [
      { name: 'Cash Flow', href: '/cash-flow', icon: LineChart, keywords: 'runway income expenses' },
      { name: 'Analytics', href: '/analytics', icon: PieChart, keywords: 'spending categories merchants' },
      { name: 'Predictions', href: '/predictions', icon: TrendingUp, keywords: 'forecast gru model' },
      { name: 'Anomalies', href: '/anomalies', icon: ShieldAlert, keywords: 'fraud unusual review' },
    ],
  },
  {
    label: 'Knowledge & AI',
    items: [
      { name: 'Documents', href: '/documents', icon: FileText, keywords: 'upload pdf statements' },
      { name: 'Ask Documents', href: '/knowledge', icon: FileSearch, keywords: 'rag search evidence knowledge' },
      { name: 'FinMind AI', href: '/assistant', icon: Sparkles, keywords: 'assistant chat ask' },
    ],
  },
  {
    label: 'Project',
    items: [
      { name: 'Intelligence Lab', href: '/intelligence-lab', icon: FlaskConical, keywords: 'datasets models training results' },
    ],
  },
  {
    label: 'Support',
    items: [
      { name: 'Notifications', href: '/notifications', icon: Bell, keywords: 'alerts' },
      { name: 'Help Desk', href: '/help-desk', icon: LifeBuoy, keywords: 'support ticket' },
      { name: 'Settings', href: '/settings', icon: Settings, keywords: 'theme appearance profile transparency' },
    ],
  },
];

export const NAV_ITEMS: NavItem[] = NAV_SECTIONS.flatMap((s) => s.items);

export const PAGE_TITLES: Record<string, string> = Object.fromEntries(
  NAV_ITEMS.map((i) => [i.href, i.name]),
);

/** Session hand-off for "Ask FinMind AI" from the command palette. */
export const ASK_HANDOFF_KEY = 'finmind-ask-handoff';
