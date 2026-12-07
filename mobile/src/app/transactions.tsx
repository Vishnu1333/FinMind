import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { View } from 'react-native';

import { TransactionRow } from '@/components/transaction-row';
import { Banner, Button, Card, Details, Divider, Empty, Field, Loading, Screen, Segmented, Sheet, T } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import { api, errorText } from '@/lib/api';
import { dateTime, money } from '@/lib/format';
import type { Transaction } from '@/lib/types';
import { useApi } from '@/lib/use-api';

type Kind = 'all' | 'credit' | 'debit';
const PAGE = 30;

export default function Transactions() {
  const [kind, setKind] = useState<Kind>('all');
  const [search, setSearch] = useState('');
  const [more, setMore] = useState<Transaction[]>([]);
  const [hasMore, setHasMore] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [moreError, setMoreError] = useState<string | null>(null);
  const [open, setOpen] = useState<Transaction | null>(null);
  const [removing, setRemoving] = useState(false);
  const [removeError, setRemoveError] = useState<string | null>(null);
  const filter = kind !== 'all' ? `&type=${kind}` : '';
  const list = useApi<Transaction[]>(`/transactions?limit=${PAGE}${filter}`);
  const all = [...(list.data ?? []), ...more];

  const loadMore = async () => {
    setLoadingMore(true);
    setMoreError(null);
    try {
      const next = await api.get<Transaction[]>(`/transactions?limit=${PAGE}&skip=${all.length}${filter}`);
      setMore((m) => [...m, ...next]);
      setHasMore(next.length === PAGE);
    } catch (e) {
      setMoreError(errorText(e));
    } finally {
      setLoadingMore(false);
    }
  };

  const refresh = async () => {
    setMore([]);
    setHasMore(true);
    await list.reload();
  };

  // Pick up entries recorded elsewhere when the user comes back to this list.
  const refreshRef = useRef(refresh);
  useEffect(() => {
    refreshRef.current = refresh;
  });
  const firstFocus = useRef(true);
  useFocusEffect(
    useCallback(() => {
      if (firstFocus.current) {
        firstFocus.current = false;
        return;
      }
      refreshRef.current();
    }, []),
  );

  const remove = async (tx: Transaction) => {
    setRemoving(true);
    setRemoveError(null);
    try {
      await api.del(`/transactions/${tx.id}`);
      setOpen(null);
      await refresh();
    } catch (e) {
      setRemoveError(errorText(e));
    } finally {
      setRemoving(false);
    }
  };

  const q = search.trim().toLowerCase();
  const rows = all.filter(
    (t) => !q || [t.merchant, t.description, t.category_name].some((s) => s?.toLowerCase().includes(q)),
  );

  return (
    <Screen
      edges={[]}
      onRefresh={refresh}>
      <View style={{ height: Spacing.two }} />
      <Field label="Search" value={search} onChangeText={setSearch} placeholder="Merchant, description or category" autoCapitalize="none" />
      <Segmented<Kind>
        value={kind}
        onChange={(k) => {
          setKind(k);
          setMore([]);
          setHasMore(true);
        }}
        options={[
          { value: 'all', label: 'All' },
          { value: 'credit', label: 'Money in' },
          { value: 'debit', label: 'Money out' },
        ]}
      />
      {list.error ? <Banner text={list.error} /> : null}
      <Card padded={false}>
        {list.loading && !list.data ? (
          <Loading />
        ) : rows.length ? (
          rows.map((tx, i) => (
            <View key={tx.id}>
              {i > 0 ? <Divider inset={68} /> : null}
              <TransactionRow
                tx={tx}
                onPress={() => {
                  setRemoveError(null);
                  setOpen(tx);
                }}
              />
            </View>
          ))
        ) : (
          <Empty icon="list" title={q ? 'No matches' : 'No transactions'} text={q ? 'Try another word, or load more history.' : undefined} />
        )}
      </Card>
      {moreError ? <Banner text={moreError} /> : null}
      {list.data && list.data.length >= PAGE && hasMore ? <Button title="Load more" variant="secondary" loading={loadingMore} onPress={loadMore} /> : null}

      <Sheet visible={open !== null} title={open?.merchant || open?.description || 'Transaction'} onClose={() => !removing && setOpen(null)}>
        {open ? (
          <>
            <Details
              rows={[
                ['Amount', `${open.type === 'credit' ? '+' : '−'}${money(Math.abs(Number(open.amount)))}`],
                ['Direction', open.type === 'credit' ? 'Money in' : 'Money out'],
                ['Category', open.category_name ?? 'None'],
                ['Date', dateTime(open.timestamp)],
              ]}
            />
            <T variant="footnote" tone="tertiary">
              Deleting removes it from your balances, charts and budgets.
            </T>
            {removeError ? <Banner text={removeError} /> : null}
            <Button title="Delete transaction" variant="danger" icon="trash" loading={removing} onPress={() => remove(open)} />
            <Button title="Close" variant="plain" onPress={() => setOpen(null)} disabled={removing} />
          </>
        ) : null}
      </Sheet>
    </Screen>
  );
}
