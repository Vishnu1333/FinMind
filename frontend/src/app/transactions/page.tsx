'use client';

import { useMemo, useState } from 'react';
import {
  ArrowLeftRight,
  Search,
  ChevronLeft,
  ChevronRight,
  Plus,
  Trash2,
} from 'lucide-react';
import { useApi } from '@/hooks/useApi';
import { api, apiErrorMessage } from '@/lib/api';
import { formatMYR, formatDate } from '@/lib/format';
import { Card, Badge, Button, Input, Modal, Select, Skeleton, cn } from '@/components/ui';
import { RecordMoneyDialog } from '@/components/money-forms';
import { EmptyState, ErrorState, PageHeader } from '@/components/states';

interface Transaction {
  id: number;
  account_id: number;
  amount: number;
  description: string | null;
  merchant: string | null;
  timestamp: string;
  type: string;
  category_id: number | null;
  category_name: string | null;
}

interface Category {
  id: number;
  name: string;
}

const PAGE_SIZE = 25;

export default function TransactionsPage() {
  const [search, setSearch] = useState('');
  const [type, setType] = useState('');
  const [category, setCategory] = useState('');
  const [page, setPage] = useState(0);
  const [tick, setTick] = useState(0);
  const [recording, setRecording] = useState(false);
  const [removing, setRemoving] = useState<Transaction | null>(null);
  const [removeBusy, setRemoveBusy] = useState(false);
  const [removeError, setRemoveError] = useState('');
  const accounts = useApi<{ id: number; name: string; balance: number }[]>('/accounts', [tick]);
  const refresh = () => setTick((t) => t + 1);

  const remove = async () => {
    if (!removing) return;
    setRemoveBusy(true);
    setRemoveError('');
    try {
      await api.delete(`/transactions/${removing.id}`);
      setRemoving(null);
      refresh();
    } catch (e) {
      setRemoveError(e instanceof Error ? e.message : 'Could not delete it.');
    } finally {
      setRemoveBusy(false);
    }
  };

  const categories = useApi<Category[]>('/categories');

  const query = useMemo(() => {
    const params = new URLSearchParams();
    params.set('limit', String(PAGE_SIZE));
    params.set('skip', String(page * PAGE_SIZE));
    if (search.trim()) params.set('search', search.trim());
    if (type) params.set('type', type);
    if (category) params.set('category_id', category);
    return `/transactions?${params.toString()}`;
  }, [search, type, category, page]);

  const transactions = useApi<Transaction[]>(query, [query, tick]);

  const filtersActive = !!search.trim() || !!type || !!category;
  const rows = transactions.data ?? [];
  const hasPrev = page > 0;
  const hasNext = rows.length === PAGE_SIZE;

  const resetFilters = () => {
    setSearch('');
    setType('');
    setCategory('');
    setPage(0);
  };

  return (
    <div className="space-y-6">
      <PageHeader accuracy="records" icon={<ArrowLeftRight className="w-5 h-5" />} eyebrow="Money"
        title="Transactions"
        subtitle="Search, review and correct everything you've recorded."
        actions={
          <Button onClick={() => setRecording(true)}>
            <Plus className="w-4 h-4" /> Record money
          </Button>
        }
      />
      <RecordMoneyDialog
        open={recording}
        onClose={() => setRecording(false)}
        onSaved={refresh}
        accounts={accounts.data ?? []}
        categories={categories.data ?? []}
      />
      <Modal
        open={!!removing}
        onClose={() => !removeBusy && setRemoving(null)}
        title="Delete this entry?"
        footer={
          <>
            <Button variant="secondary" onClick={() => setRemoving(null)} disabled={removeBusy}>
              Cancel
            </Button>
            <Button variant="danger" onClick={remove} loading={removeBusy}>
              Delete
            </Button>
          </>
        }
      >
        {removing && (
          <p className="text-[13.5px] text-ink-600">
            {removing.merchant || removing.description || 'This entry'}, {removing.type === 'credit' ? '+' : '−'}
            {formatMYR(removing.amount)} on {formatDate(removing.timestamp)}. Deleting it removes it from your balances,
            charts and budgets.
          </p>
        )}
        {removeError && <p className="mt-3 text-[13px] text-negative-600" role="alert">{removeError}</p>}
      </Modal>

      {/* Filters */}
      <div className="glass glass-specular rounded-[18px] p-4 animate-fade-up relative z-10">
        <div className="flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-ink-400" />
            <Input
              placeholder="Search merchant or description…"
              className="pl-10"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(0);
              }}
            />
          </div>
          <Select
            value={type}
            onChange={(e) => {
              setType(e.target.value);
              setPage(0);
            }}
            className="sm:w-40"
          >
            <option value="">All types</option>
            <option value="credit">Money in</option>
            <option value="debit">Money out</option>
          </Select>
          <Select
            value={category}
            onChange={(e) => {
              setCategory(e.target.value);
              setPage(0);
            }}
            className="sm:w-44"
          >
            <option value="">All categories</option>
            {(categories.data ?? []).map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </Select>
          {filtersActive && (
            <Button variant="ghost" size="sm" onClick={resetFilters} className="shrink-0 self-center">
              Clear
            </Button>
          )}
        </div>
      </div>

      {/* Table */}
      <Card className="overflow-hidden animate-fade-up stagger-1">
        {transactions.loading ? (
          <div className="p-5 space-y-3">
            {[0, 1, 2, 3, 4].map((i) => (
              <Skeleton key={i} className="h-12" />
            ))}
          </div>
        ) : transactions.error ? (
          <ErrorState
            message={apiErrorMessage(transactions.error, 'transactions')}
            onRetry={transactions.refetch}
          />
        ) : rows.length === 0 ? (
          <EmptyState
            icon={<ArrowLeftRight className="w-6 h-6" />}
            title={filtersActive ? 'No matching transactions' : 'No transactions yet'}
            description={
              filtersActive
                ? 'Nothing matches the current filters. Try widening your search.'
                : 'Your account activity will appear here.'
            }
            action={
              filtersActive ? (
                <Button variant="secondary" size="sm" onClick={resetFilters}>
                  Clear filters
                </Button>
              ) : undefined
            }
          />
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full text-left min-w-[640px]">
                <thead>
                  <tr className="border-b border-ink-950/[0.07] bg-ink-50/50">
                    <th className="px-6 py-3 text-[11px] font-semibold uppercase tracking-wide text-ink-500">
                      Date
                    </th>
                    <th className="px-6 py-3 text-[11px] font-semibold uppercase tracking-wide text-ink-500">
                      Merchant
                    </th>
                    <th className="px-6 py-3 text-[11px] font-semibold uppercase tracking-wide text-ink-500">
                      Category
                    </th>
                    <th className="px-6 py-3 text-[11px] font-semibold uppercase tracking-wide text-ink-500">
                      Type
                    </th>
                    <th className="px-6 py-3 text-[11px] font-semibold uppercase tracking-wide text-ink-500 text-right">
                      Amount
                    </th>
                    <th className="w-12 px-3 py-3">
                      <span className="sr-only">Delete</span>
                    </th>
                  </tr>
                </thead>
                <tbody className="list-stagger divide-y divide-ink-950/[0.05]">
                  {rows.map((t) => (
                    <tr key={t.id} className="hover:bg-ink-50/40 transition-colors">
                      <td className="px-6 py-3.5 text-[13px] text-ink-500 whitespace-nowrap">
                        {formatDate(t.timestamp)}
                      </td>
                      <td className="px-6 py-3.5">
                        <span className="text-[13.5px] font-medium text-ink-950">
                          {t.merchant || t.description || 'Transaction'}
                        </span>
                      </td>
                      <td className="px-6 py-3.5">
                        {t.category_name ? (
                          <Badge tone="neutral">{t.category_name}</Badge>
                        ) : (
                          <span className="text-[12.5px] text-ink-300">—</span>
                        )}
                      </td>
                      <td className="px-6 py-3.5">
                        <Badge tone={t.type === 'credit' ? 'positive' : 'negative'}>
                          {t.type === 'credit' ? 'Money in' : 'Money out'}
                        </Badge>
                      </td>
                      <td
                        className={cn(
                          'px-6 py-3.5 text-right tabular text-[13.5px] font-semibold whitespace-nowrap',
                          t.type === 'credit' ? 'text-positive-600' : 'text-ink-950',
                        )}
                      >
                        {t.type === 'credit' ? '+' : '−'}
                        {formatMYR(t.amount)}
                      </td>
                      <td className="px-3 py-3.5 text-right">
                        <button
                          type="button"
                          onClick={() => {
                            setRemoveError('');
                            setRemoving(t);
                          }}
                          aria-label={`Delete ${t.merchant || t.description || 'entry'}`}
                          className="focus-ring p-1.5 rounded-lg text-ink-400 hover:text-negative-600 hover:bg-negative-50"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {(hasPrev || hasNext) && (
              <div className="flex items-center justify-between px-6 py-3.5 border-t border-ink-950/[0.06]">
                <span className="text-[12.5px] text-ink-500">
                  Page {page + 1} · showing up to {PAGE_SIZE} per page
                </span>
                <div className="flex gap-2">
                  <Button
                    variant="secondary"
                    size="sm"
                    disabled={!hasPrev}
                    onClick={() => setPage((p) => Math.max(0, p - 1))}
                  >
                    <ChevronLeft className="w-3.5 h-3.5" /> Previous
                  </Button>
                  <Button
                    variant="secondary"
                    size="sm"
                    disabled={!hasNext}
                    onClick={() => setPage((p) => p + 1)}
                  >
                    Next <ChevronRight className="w-3.5 h-3.5" />
                  </Button>
                </div>
              </div>
            )}
          </>
        )}
      </Card>
    </div>
  );
}
