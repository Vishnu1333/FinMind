import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { Banner, Button, Card, Empty, Field, Loading, Picker, Screen, Segmented, T } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import { api, errorText } from '@/lib/api';
import { money } from '@/lib/format';
import type { Account, Category } from '@/lib/types';
import { useApi } from '@/lib/use-api';

type Kind = 'debit' | 'credit';
type When = 'today' | 'yesterday' | 'earlier';

/** Categories that suit each direction, so the list stays short. */
const IN_FIRST = ['Sales', 'Transfer', 'Other'];

function parseDay(text: string): Date | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text.trim());
  if (!m) return null;
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), 12, 0, 0);
  return d.getMonth() === Number(m[2]) - 1 ? d : null;
}

function isoDay(d: Date): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

/** Record money in or out of one of the user's own accounts. */
export default function AddTransaction() {
  const accounts = useApi<Account[]>('/accounts');
  const categories = useApi<Category[]>('/categories');
  const [kind, setKind] = useState<Kind>('debit');
  const [accountId, setAccountId] = useState<number | null>(null);
  const [amount, setAmount] = useState('');
  const [categoryId, setCategoryId] = useState<number | null>(null);
  const [note, setNote] = useState('');
  const [when, setWhen] = useState<When>('today');
  const [day, setDay] = useState(() => isoDay(new Date(Date.now() - 2 * 86400000)));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const account = accountId ?? accounts.data?.[0]?.id ?? null;
  const cats = [...(categories.data ?? [])].sort((a, b) => {
    const rank = (c: Category) => (kind === 'credit' ? (IN_FIRST.includes(c.name) ? 0 : 1) : c.name === 'Sales' ? 1 : 0);
    return rank(a) - rank(b) || a.name.localeCompare(b.name);
  });

  const save = async () => {
    const value = Number(amount.replace(/,/g, ''));
    if (!account) return setError('Choose an account.');
    if (!Number.isFinite(value) || value <= 0) return setError('Enter an amount above 0.');
    let timestamp: string;
    if (when === 'today') timestamp = new Date().toISOString();
    else if (when === 'yesterday') timestamp = new Date(Date.now() - 86400000).toISOString();
    else {
      const d = parseDay(day);
      if (!d) return setError('Write the date as YYYY-MM-DD, for example 2026-11-30.');
      if (d.getTime() > Date.now()) return setError('The date can’t be in the future.');
      timestamp = d.toISOString();
    }
    setBusy(true);
    setError(null);
    try {
      await api.post('/transactions', {
        account_id: account,
        amount: Math.round(value * 100) / 100,
        type: kind,
        category_id: categoryId,
        description: note.trim() || null,
        timestamp,
      });
      router.back();
    } catch (e) {
      setError(errorText(e));
      setBusy(false);
    }
  };

  if (accounts.loading || categories.loading) {
    return (
      <Screen edges={[]}>
        <Card>
          <Loading />
        </Card>
      </Screen>
    );
  }

  if (!accounts.data?.length) {
    return (
      <Screen edges={[]}>
        <Card style={{ gap: Spacing.four }}>
          <Empty icon="bank" title="Add an account first" text="Money is recorded against one of your accounts, like your current account or cash." />
          <Button title="Add an account" icon="plus" onPress={() => router.replace('/new-account')} />
        </Card>
      </Screen>
    );
  }

  return (
    <Screen edges={[]}>
      <View style={{ height: Spacing.two }} />
      <Segmented<Kind>
        value={kind}
        onChange={setKind}
        options={[
          { value: 'debit', label: 'Money out' },
          { value: 'credit', label: 'Money in' },
        ]}
      />
      <Card style={{ gap: Spacing.four }}>
        <Field
          label="Amount"
          prefix="RM"
          value={amount}
          onChangeText={setAmount}
          keyboardType="decimal-pad"
          placeholder="0.00"
        />
        <Picker<number>
          label="Account"
          value={account}
          onChange={setAccountId}
          options={accounts.data.map((a) => ({ value: a.id, label: a.name, detail: `${money(a.balance)} now` }))}
        />
        <Picker<number>
          label="Category"
          value={categoryId}
          onChange={setCategoryId}
          placeholder="Choose a category (optional)"
          options={cats.map((c) => ({ value: c.id, label: c.name }))}
        />
        <Field
          label={kind === 'credit' ? 'From' : 'To or for'}
          value={note}
          onChangeText={setNote}
          placeholder={kind === 'credit' ? 'e.g. Customer, market sales' : 'e.g. Supplier, shop rent'}
          maxLength={120}
        />
        <View style={{ gap: 6 }}>
          <T variant="footnote" tone="secondary" style={{ fontWeight: '500' }}>
            Date
          </T>
          <Segmented<When>
            value={when}
            onChange={setWhen}
            options={[
              { value: 'today', label: 'Today' },
              { value: 'yesterday', label: 'Yesterday' },
              { value: 'earlier', label: 'Earlier' },
            ]}
          />
        </View>
        {when === 'earlier' ? (
          <Field label="Which day" value={day} onChangeText={setDay} placeholder="YYYY-MM-DD" keyboardType="numbers-and-punctuation" autoCapitalize="none" />
        ) : null}
        {error ? <Banner text={error} /> : null}
        <Button title={kind === 'credit' ? 'Save money in' : 'Save money out'} onPress={save} loading={busy} />
      </Card>
      <T variant="footnote" tone="tertiary" style={{ textAlign: 'center' }}>
        This records the money in FinMind. It doesn’t move money at your bank.
      </T>
    </Screen>
  );
}
