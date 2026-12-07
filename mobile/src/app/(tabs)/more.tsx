import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { Banner, Button, Card, Divider, Field, ListRow, Screen, Sheet, T } from '@/components/ui';
import { useTheme } from '@/hooks/use-theme';
import { API_URL, ApiError, errorText } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import type { Card as BankCard } from '@/lib/types';
import { useApi } from '@/lib/use-api';

export default function More() {
  const c = useTheme();
  const { me, signOut, deleteAccount } = useAuth();
  const cards = useApi<BankCard[]>('/cards');
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [password, setPassword] = useState('');
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);
  const hasCards = (cards.data?.length ?? 0) > 0;

  const closeDelete = () => {
    if (deleteBusy) return;
    setDeleting(false);
    setPassword('');
    setDeleteError(null);
  };

  return (
    <Screen title="More">
      <Card padded={false}>
        <ListRow icon="person" title={me?.business_name ?? 'Your business'} detail={me?.email} />
      </Card>

      <Card padded={false}>
        <ListRow icon="plus" title="Record money" detail="Add money in or out" onPress={() => router.push('/add')} />
        <Divider inset={68} />
        <ListRow icon="bank" title="Add an account" detail="Current account, savings, cash or card" onPress={() => router.push('/new-account')} />
        <Divider inset={68} />
        <ListRow icon="list" title="Transactions" detail="Search, review and delete entries" onPress={() => router.push('/transactions')} />
        <Divider inset={68} />
        <ListRow icon="bell" title="Notifications" detail="Alerts about your money" onPress={() => router.push('/notifications')} />
        {hasCards ? (
          <>
            <Divider inset={68} />
            <ListRow icon="card" title="Cards" detail="Freeze, switches and daily limit" onPress={() => router.push('/cards')} />
          </>
        ) : null}
      </Card>

      <Card padded={false}>
        {__DEV__ ? (
          <>
            <ListRow icon="server" tone="neutral" title="Server" detail={API_URL} />
            <Divider inset={68} />
          </>
        ) : null}
        <ListRow icon="globe" tone="neutral" title="Appearance" detail={`${c.dark ? 'Dark' : 'Light'} · follows your phone’s setting`} />
      </Card>

      <Button title="Sign out" variant="secondary" icon="logout" onPress={() => setConfirming(true)} />
      <Button title="Delete account" variant="danger" icon="trash" onPress={() => setDeleting(true)} />

      <View style={{ alignItems: 'center' }}>
        <T variant="caption" tone="tertiary" style={{ textAlign: 'center' }}>
          FinMind tracks the money you record. It is not a bank and never moves real money.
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

      <Sheet visible={deleting} title="Delete your account?" onClose={closeDelete}>
        <T tone="secondary">
          This permanently deletes {me?.business_name ?? 'your business'}, your accounts, everything you’ve recorded, your budgets, goals and documents. It can’t be undone.
        </T>
        <Field
          label="Enter your password to confirm"
          value={password}
          onChangeText={setPassword}
          secureTextEntry
          autoComplete="password"
          textContentType="password"
          placeholder="Your password"
        />
        {deleteError ? <Banner text={deleteError} /> : null}
        <Button
          title="Delete everything"
          variant="danger"
          loading={deleteBusy}
          disabled={!password}
          onPress={async () => {
            setDeleteBusy(true);
            setDeleteError(null);
            try {
              await deleteAccount(password);
            } catch (e) {
              setDeleteError(e instanceof ApiError && e.status === 401 ? 'That password isn’t right.' : errorText(e));
              setDeleteBusy(false);
            }
          }}
        />
        <Button title="Cancel" variant="plain" onPress={closeDelete} disabled={deleteBusy} />
      </Sheet>
    </Screen>
  );
}
