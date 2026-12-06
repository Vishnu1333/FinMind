import { T, ListRow } from '@/components/ui';
import { dateTime, money } from '@/lib/format';
import type { Transaction } from '@/lib/types';

export function TransactionRow({ tx }: { tx: Transaction }) {
  const credit = tx.type?.toLowerCase() === 'credit';
  const title = tx.merchant || tx.description || 'Transaction';
  const detail = [tx.category_name, dateTime(tx.timestamp)].filter(Boolean).join(' · ');
  return (
    <ListRow
      icon={credit ? 'arrowDown' : 'arrowUp'}
      tone={credit ? 'positive' : 'neutral'}
      title={title}
      detail={detail}
      right={
        <T variant="callout" tone={credit ? 'positive' : 'primary'} style={{ fontWeight: '600', fontVariant: ['tabular-nums'] }}>
          {credit ? '+' : '−'}
          {money(Math.abs(Number(tx.amount))).replace('−', '')}
        </T>
      }
    />
  );
}
