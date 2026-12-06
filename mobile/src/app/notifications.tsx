import { useState } from 'react';
import { View } from 'react-native';

import { Banner, Button, Card, Divider, Empty, ListRow, Loading, Screen } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import { api, errorText } from '@/lib/api';
import type { Notification } from '@/lib/types';
import { useApi } from '@/lib/use-api';

const TONE = { critical: 'negative', warning: 'warning', info: 'accent', success: 'positive' } as const;

export default function Notifications() {
  const list = useApi<Notification[]>('/notifications');
  const [error, setError] = useState<string | null>(null);
  const unread = (list.data ?? []).filter((n) => !n.read).length;

  const act = async (fn: () => Promise<unknown>) => {
    setError(null);
    try {
      await fn();
      await list.reload();
    } catch (e) {
      setError(errorText(e));
    }
  };

  return (
    <Screen edges={[]} onRefresh={list.reload}>
      <View style={{ height: Spacing.two }} />
      {unread ? <Button title={`Mark all ${unread} as read`} variant="secondary" small onPress={() => act(() => api.post('/notifications/mark-all-read'))} /> : null}
      {list.error || error ? <Banner text={(list.error || error)!} /> : null}
      <Card padded={false}>
        {list.loading ? (
          <Loading />
        ) : list.data?.length ? (
          list.data.map((n, i) => (
            <View key={n.id} style={{ opacity: n.read ? 0.6 : 1 }}>
              {i > 0 ? <Divider inset={68} /> : null}
              <ListRow
                icon={n.severity === 'warning' || n.severity === 'critical' ? 'warning' : 'bell'}
                tone={TONE[n.severity as keyof typeof TONE] ?? 'accent'}
                title={n.title}
                detail={n.message}
                right={n.read ? null : <Button small variant="plain" title="Read" onPress={() => act(() => api.post(`/notifications/${n.id}/read`))} />}
              />
            </View>
          ))
        ) : (
          <Empty icon="bell" title="You’re all caught up" />
        )}
      </Card>
    </Screen>
  );
}
