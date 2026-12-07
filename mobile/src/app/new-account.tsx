import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { Banner, Button, Card, Field, Screen, Segmented, T } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import { api, errorText } from '@/lib/api';

type Sign = 'have' | 'owe';

const SUGGESTIONS = ['Current account', 'Savings', 'Cash', 'Credit card'];

/** Add one of the user's own accounts with what it holds today. */
export default function NewAccount() {
  const [name, setName] = useState('');
  const [balance, setBalance] = useState('');
  const [sign, setSign] = useState<Sign>('have');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const save = async () => {
    const value = balance.trim() ? Number(balance.replace(/,/g, '')) : 0;
    if (!name.trim()) return setError('Give the account a name.');
    if (!Number.isFinite(value) || value < 0) return setError('Enter the balance as a number, for example 1250.00.');
    setBusy(true);
    setError(null);
    try {
      await api.post('/accounts', {
        name: name.trim(),
        opening_balance: (sign === 'owe' ? -1 : 1) * Math.round(value * 100) / 100,
      });
      router.back();
    } catch (e) {
      setError(errorText(e));
      setBusy(false);
    }
  };

  return (
    <Screen edges={[]}>
      <View style={{ height: Spacing.two }} />
      <Card style={{ gap: Spacing.four }}>
        <Field label="Name" value={name} onChangeText={setName} placeholder="e.g. Maybank current account" maxLength={60} />
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two }}>
          {SUGGESTIONS.map((s) => (
            <Button key={s} small variant="secondary" title={s} onPress={() => setName(s)} />
          ))}
        </View>
        <Segmented<Sign>
          value={sign}
          onChange={setSign}
          options={[
            { value: 'have', label: 'Money I have' },
            { value: 'owe', label: 'Money I owe' },
          ]}
        />
        <Field
          label={sign === 'owe' ? 'Amount owed today' : 'Balance today'}
          prefix="RM"
          value={balance}
          onChangeText={setBalance}
          keyboardType="decimal-pad"
          placeholder="0.00"
          hint={sign === 'owe' ? 'For a credit card or loan, enter what you owe now.' : 'Check your banking app or count your cash.'}
        />
        {error ? <Banner text={error} /> : null}
        <Button title="Add account" onPress={save} loading={busy} />
      </Card>
      <T variant="footnote" tone="tertiary" style={{ textAlign: 'center' }}>
        FinMind doesn’t connect to your bank. You record what happens and it keeps the totals.
      </T>
    </Screen>
  );
}
