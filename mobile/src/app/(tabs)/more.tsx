import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { Button, Card, Divider, ListRow, Screen, Sheet, T } from '@/components/ui';
import { useTheme } from '@/hooks/use-theme';
import { API_URL } from '@/lib/api';
import { useAuth } from '@/lib/auth';

export default function More() {
  const c = useTheme();
  const { me, signOut } = useAuth();
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);

  return (
    <Screen title="More">
      <Card padded={false}>
        <ListRow icon="person" title={me?.business_name ?? 'Your business'} detail={me?.email} />
      </Card>

      <Card padded={false}>
        <ListRow icon="card" title="Cards" detail="Freeze, switches and daily limit" onPress={() => router.push('/cards')} />
        <Divider inset={68} />
        <ListRow icon="list" title="Transactions" detail="Search your full history" onPress={() => router.push('/transactions')} />
        <Divider inset={68} />
        <ListRow icon="bell" title="Notifications" detail="Payments, alerts and card changes" onPress={() => router.push('/notifications')} />
      </Card>

      <Card padded={false}>
        <ListRow icon="server" tone="neutral" title="Server" detail={API_URL} />
        <Divider inset={68} />
        <ListRow icon="globe" tone="neutral" title="Appearance" detail={`${c.dark ? 'Dark' : 'Light'} · follows your phone’s setting`} />
      </Card>

      <Button title="Sign out" variant="danger" icon="logout" onPress={() => setConfirming(true)} />

      <View style={{ alignItems: 'center' }}>
        <T variant="caption" tone="tertiary">
          FinMind for iPhone and Android · simulated bank accounts
        </T>
      </View>

      <Sheet visible={confirming} title="Sign out?" onClose={() => !busy && setConfirming(false)}>
        <T tone="secondary">You’ll need your email and password to sign in again.</T>
        <Button
          title="Sign out"
          variant="danger"
          loading={busy}
          onPress={async () => {
            setBusy(true);
            setConfirming(false);
            await signOut();
          }}
        />
        <Button title="Cancel" variant="plain" onPress={() => setConfirming(false)} disabled={busy} />
      </Sheet>
    </Screen>
  );
}
