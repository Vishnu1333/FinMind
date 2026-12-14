'use client';

import { useState } from 'react';
import { ChevronDown, Download, Landmark, Plus, Wallet } from 'lucide-react';
import { useApi } from '@/hooks/useApi';
import { AnimatedNumber } from '@/components/glass';
import { api, apiErrorMessage } from '@/lib/api';
import { isoDay } from '@/lib/banking';
import { formatMYR, formatDate } from '@/lib/format';
import { Badge, Button, Card, Input, Modal, Skeleton, cn } from '@/components/ui';
import { EmptyState, ErrorState, PageHeader } from '@/components/states';
import { AddAccountDialog, RecordMoneyDialog } from '@/components/money-forms';

interface Account {
  id: number;
  name: string;
  balance: number;
  created_at: string;
  business_id: number;
}

interface Transaction {
  id: number;
  amount: number;
  merchant: string | null;
  timestamp: string;
  type: string;
  category_name: string | null;
}

function StatementDialog({ account, open, onClose }: { account: Account; open: boolean; onClose: () => void }) {
  const today = new Date();
  const [start, setStart] = useState(isoDay(new Date(today.getFullYear(), today.getMonth(), 1)));
  const [end, setEnd] = useState(isoDay(today));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const download = async () => {
    setBusy(true);
    setError('');
    try {
      await api.download(`/banking/statements/${account.id}.csv?start=${start}&end=${end}`, `finmind-statement-${start}-${end}.csv`);
      onClose();
    } catch (e) {
      setError(apiErrorMessage(e, 'the statement'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={() => !busy && onClose()}
      title={`${account.name} statement`}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={busy}>
            Cancel
          </Button>
          <Button onClick={download} loading={busy} disabled={!start || !end || start > end}>
            <Download className="w-4 h-4" /> Download CSV
          </Button>
        </>
      }
    >
      <div className="grid grid-cols-2 gap-4">
        <label>
          <span className="block text-[13px] font-medium text-ink-700 mb-1.5">From</span>
          <Input type="date" value={start} max={end} onChange={(e) => setStart(e.target.value)} />
        </label>
        <label>
          <span className="block text-[13px] font-medium text-ink-700 mb-1.5">To</span>
          <Input type="date" value={end} min={start} max={isoDay(today)} onChange={(e) => setEnd(e.target.value)} />
        </label>
      </div>
      <p className="mt-3 text-[12.5px] text-ink-500">
        Every transaction with money in, money out and the running balance. Opens in Excel, Numbers or Google Sheets.
      </p>
      {error && <p className="mt-3 text-[13px] text-negative-600" role="alert">{error}</p>}
    </Modal>
  );
}

function AccountCard({ account }: { account: Account }) {
  const [open, setOpen] = useState(false);
  const [statementOpen, setStatementOpen] = useState(false);
  const recent = useApi<Transaction[]>(open ? `/transactions?account_id=${account.id}&limit=5` : null);

  return (
    <Card hover className="overflow-hidden">
      <button
        onClick={() => setOpen((v) => !v)}
        className="focus-ring w-full text-left p-6"
        aria-expanded={open}
      >
        <div className="flex items-start justify-between gap-3">
          <span className="w-11 h-11 rounded-[14px] brand-gradient text-white flex items-center justify-center shadow-[0_6px_16px_-6px_rgba(0,113,227,0.55)]">
            {account.name.toLowerCase().includes('saving') ? (
              <Landmark className="w-5 h-5" />
            ) : (
              <Wallet className="w-5 h-5" />
            )}
          </span>
          <Badge tone="neutral">Account #{account.id}</Badge>
        </div>
        <p className="mt-5 text-[15px] font-semibold text-ink-950">{account.name}</p>
        <p className="text-[28px] font-semibold tracking-tight text-ink-950 mt-1.5">
          <AnimatedNumber value={parseFloat(String(account.balance))} format={(n) => formatMYR(n)} />
        </p>
        <p className="text-[12px] text-ink-500 mt-1">Open since {formatDate(account.created_at)}</p>
        <span className="mt-4 inline-flex items-center gap-1 text-[12.5px] font-medium text-primary-600">
          {open ? 'Hide recent activity' : 'View recent activity'}
          <ChevronDown className={cn('w-3.5 h-3.5 transition-transform', open && 'rotate-180')} />
        </span>
      </button>
      <div className="px-6 pb-5 -mt-1 flex flex-wrap gap-2">
        <Button size="sm" variant="secondary" onClick={() => setStatementOpen(true)}>
          <Download className="w-3.5 h-3.5" /> Statement
        </Button>
      </div>
      <StatementDialog account={account} open={statementOpen} onClose={() => setStatementOpen(false)} />
      {open && (
        <div className="border-t border-line bg-ink-50/40 animate-fade-in">
          {recent.loading ? (
            <div className="p-5 space-y-2">
              {[0, 1, 2].map((i) => (
                <Skeleton key={i} className="h-10" />
              ))}
            </div>
          ) : recent.error ? (
            <ErrorState message={apiErrorMessage(recent.error, 'account activity')} onRetry={recent.refetch} />
          ) : (recent.data ?? []).length === 0 ? (
            <p className="p-5 text-[13px] text-ink-500 text-center">No activity recorded yet.</p>
          ) : (
            <div className="list-stagger divide-y divide-ink-950/[0.05]">
              {(recent.data ?? []).map((t) => (
                <div key={t.id} className="flex items-center justify-between gap-3 px-5 py-3">
                  <div className="min-w-0">
                    <p className="text-[13px] font-medium text-ink-900 truncate">
                      {t.merchant || 'Transaction'}
                    </p>
                    <p className="text-[11.5px] text-ink-500">{formatDate(t.timestamp)}</p>
                  </div>
                  <span
                    className={`tabular text-[13px] font-semibold ${
                      t.type === 'credit' ? 'text-positive-600' : 'text-ink-950'
                    }`}
                  >
                    {t.type === 'credit' ? '+' : '−'}
                    {formatMYR(t.amount)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </Card>
  );
}

export default function AccountsPage() {
  const [tick, setTick] = useState(0);
  const accounts = useApi<Account[]>('/accounts', [tick]);
  const categories = useApi<{ id: number; name: string }[]>('/categories');
  const [adding, setAdding] = useState(false);
  const [recording, setRecording] = useState(false);
  const refresh = () => setTick((t) => t + 1);

  return (
    <div className="space-y-6">
      <PageHeader accuracy="records" icon={<Wallet className="w-5 h-5" />} eyebrow="Money"
        title="Accounts"
        subtitle="The accounts you track, with what each holds now."
        actions={
          <div className="flex gap-2">
            <Button variant="secondary" onClick={() => setAdding(true)}>
              <Plus className="w-4 h-4" /> Add account
            </Button>
            <Button onClick={() => setRecording(true)} disabled={!(accounts.data ?? []).length}>
              Record money
            </Button>
          </div>
        }
      />
      <AddAccountDialog open={adding} onClose={() => setAdding(false)} onSaved={refresh} />
      <RecordMoneyDialog
        open={recording}
        onClose={() => setRecording(false)}
        onSaved={refresh}
        accounts={accounts.data ?? []}
        categories={categories.data ?? []}
      />
      {accounts.loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {[0, 1].map((i) => (
            <Skeleton key={i} className="h-56" />
          ))}
        </div>
      ) : accounts.error ? (
        <ErrorState
          message={apiErrorMessage(accounts.error, 'accounts')}
          onRetry={accounts.refetch}
        />
      ) : (accounts.data ?? []).length === 0 ? (
        <Card>
          <EmptyState
            icon={<Wallet className="w-6 h-6" />}
            title="No accounts yet"
            description="Add the accounts your business uses, like your current account or cash, with what each holds today."
            action={
              <Button onClick={() => setAdding(true)}>
                <Plus className="w-4 h-4" /> Add your first account
              </Button>
            }
          />
        </Card>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {(accounts.data ?? []).map((account, i) => (
            <div key={`${account.id}-${tick}`} className={`animate-fade-up stagger-${Math.min(i + 1, 6)}`}>
              <AccountCard account={account} />
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
