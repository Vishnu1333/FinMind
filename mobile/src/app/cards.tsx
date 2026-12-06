import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { GradientFill } from '@/components/gradient-fill';
import { Icon } from '@/components/icon';
import { Badge, Banner, Button, Card, Divider, Empty, Field, Loading, Screen, T, ToggleRow } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import { api, errorText } from '@/lib/api';
import { money, parseAmount } from '@/lib/format';
import type { CardControls } from '@/lib/types';
import { useApi } from '@/lib/use-api';

export default function Cards() {
  const controls = useApi<CardControls[]>('/banking/cards/controls');
  return (
    <Screen edges={[]} onRefresh={controls.reload}>
      <View style={{ height: Spacing.two }} />
      {controls.error ? <Banner text={controls.error} /> : null}
      {controls.loading ? (
        <Loading />
      ) : controls.data?.length ? (
        controls.data.map((cc) => <CardBlock key={cc.card_id} initial={cc} />)
      ) : (
        <Card>
          <Empty icon="card" title="No cards" text="Cards issued to your business appear here." />
        </Card>
      )}
      <T variant="footnote" tone="tertiary">
        These settings are saved to your account. FinMind uses simulated accounts, so no real card network applies them.
      </T>
    </Screen>
  );
}

function CardFace({ cc }: { cc: CardControls }) {
  return (
    <View style={[styles.face, cc.frozen && { opacity: 0.55 }]} accessibilityLabel={`Card ending ${cc.last_four}${cc.frozen ? ', frozen' : ''}`}>
      <GradientFill
        id={`card${cc.card_id}`}
        stops={cc.frozen ? [[0, '#8e8e93'], [0.55, '#636366'], [1, '#48484a']] : [[0, '#2a9bff'], [0.55, '#0071e3'], [1, '#003e9e']]}
      />
      <View style={styles.faceTop}>
        <T variant="headline" style={{ color: '#fff' }}>
          FinMind Business
        </T>
        {cc.frozen ? <Icon name="snow" size={22} color="#fff" /> : <Icon name="wave" size={22} color="#fff" />}
      </View>
      <View>
        <T variant="title" style={{ color: '#fff', letterSpacing: 2, fontVariant: ['tabular-nums'] }}>
          •••• •••• •••• {cc.last_four}
        </T>
        <T variant="footnote" style={{ color: 'rgba(255,255,255,0.8)' }}>
          {cc.frozen ? 'Frozen' : cc.status === 'active' ? 'Debit · Active' : cc.status}
        </T>
      </View>
    </View>
  );
}

function CardBlock({ initial }: { initial: CardControls }) {
  const [cc, setCc] = useState(initial);
  const [limitText, setLimitText] = useState(String(initial.daily_limit));
  const [saving, setSaving] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState<string | null>(null);
  const blocked = cc.status !== 'active';

  const update = async (patch: Partial<CardControls>, label: string) => {
    const before = cc;
    setCc({ ...cc, ...patch });
    setSaving(label);
    setError(null);
    setSaved(null);
    try {
      const next = await api.put<CardControls>(`/banking/cards/${cc.card_id}/controls`, patch);
      setCc(next);
      setLimitText(String(next.daily_limit));
      setSaved(label);
    } catch (e) {
      setCc(before);
      setError(errorText(e));
    } finally {
      setSaving(null);
    }
  };

  const limit = parseAmount(limitText);
  const limitError = limitText && (limit === null || limit > 50000) ? 'Enter a limit from RM 1 to RM 50,000.' : null;

  return (
    <View style={{ gap: Spacing.four }}>
      <CardFace cc={cc} />
      {blocked ? <Banner text="This card is blocked. Contact support to replace it." tone="warning" /> : null}
      <Card padded={false}>
        <ToggleRow icon="snow" label="Freeze card" detail="Stops all new payments until you unfreeze it" value={cc.frozen} disabled={blocked || !!saving} onChange={(v) => update({ frozen: v }, v ? 'Card frozen' : 'Card unfrozen')} />
        <Divider inset={68} />
        <ToggleRow icon="globe" label="Online payments" value={cc.online_payments} disabled={blocked || cc.frozen || !!saving} onChange={(v) => update({ online_payments: v }, 'Online payments updated')} />
        <Divider inset={68} />
        <ToggleRow icon="wave" label="Contactless" value={cc.contactless} disabled={blocked || cc.frozen || !!saving} onChange={(v) => update({ contactless: v }, 'Contactless updated')} />
        <Divider inset={68} />
        <ToggleRow icon="cash" label="ATM withdrawals" value={cc.atm_withdrawals} disabled={blocked || cc.frozen || !!saving} onChange={(v) => update({ atm_withdrawals: v }, 'ATM withdrawals updated')} />
      </Card>
      <Card style={{ gap: Spacing.three }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
          <T variant="headline">Daily spending limit</T>
          <Badge label={money(cc.daily_limit)} tone="accent" />
        </View>
        <Field label="New limit" prefix="RM" value={limitText} onChangeText={setLimitText} keyboardType="decimal-pad" inputMode="decimal" error={limitError} hint="Up to RM 50,000 a day." />
        <Button
          title="Save limit"
          variant="secondary"
          disabled={blocked || !limit || !!limitError || limit === cc.daily_limit}
          loading={saving === 'Daily limit saved'}
          onPress={() => limit && update({ daily_limit: limit }, 'Daily limit saved')}
        />
      </Card>
      {error ? <Banner text={error} /> : null}
      {saved ? <Banner text={saved} tone="positive" icon="check" /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  face: { aspectRatio: 1.586, borderRadius: 18, overflow: 'hidden', padding: Spacing.five, justifyContent: 'space-between' },
  faceTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
});
