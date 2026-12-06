import { useState } from 'react';
import { View } from 'react-native';

import { TransactionRow } from '@/components/transaction-row';
import { Banner, Button, Card, Divider, Empty, Field, Loading, Screen, Segmented } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import { api, errorText } from '@/lib/api';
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

  const q = search.trim().toLowerCase();
  const rows = all.filter(
    (t) => !q || [t.merchant, t.description, t.category_name].some((s) => s?.toLowerCase().includes(q)),
  );

  return (
    <Screen
      edges={[]}
      onRefresh={async () => {
        setMore([]);
        setHasMore(true);
        await list.reload();
      }}>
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
              <TransactionRow tx={tx} />
            </View>
          ))
        ) : (
          <Empty icon="list" title={q ? 'No matches' : 'No transactions'} text={q ? 'Try another word, or load more history.' : undefined} />
        )}
      </Card>
      {moreError ? <Banner text={moreError} /> : null}
      {list.data && list.data.length >= PAGE && hasMore ? <Button title="Load more" variant="secondary" loading={loadingMore} onPress={loadMore} /> : null}
    </Screen>
  );
}
