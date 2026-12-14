'use client';

import { useState } from 'react';
import { Banknote, CreditCard, Globe, ShieldBan, ShieldCheck, Snowflake, Sparkles, Wifi } from 'lucide-react';
import { useApi } from '@/hooks/useApi';
import { api, apiErrorMessage } from '@/lib/api';
import { Card, Button, Input, Modal, Skeleton, cn } from '@/components/ui';
import { EmptyState, ErrorState, PageHeader } from '@/components/states';
import type { CardControls } from '@/lib/banking';

interface CardItem {
  id: number;
  last_four: string;
  status: string;
}

function Controls({ card, controls, onSaved }: { card: CardItem; controls: CardControls; onSaved: () => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [limitText, setLimitText] = useState(String(controls.daily_limit));

  const save = async (patch: Partial<CardControls>) => {
    setBusy(true);
    setError('');
    try {
      await api.put(`/banking/cards/${card.id}/controls`, patch);
      onSaved();
    } catch (e) {
      setError(apiErrorMessage(e, 'card settings'));
    } finally {
      setBusy(false);
    }
  };
  const limit = Number(limitText);
  const limitValid = Number.isFinite(limit) && limit >= 0 && limit <= 50000;

  return (
    <div className="bg-surface border-x border-line px-5 py-4 space-y-3.5">
      <div className="flex items-center justify-between gap-3">
        <div>
          <p className="text-[14px] font-medium text-ink-950">Freeze card</p>
          <p className="text-[12px] text-ink-500">Pause all payments. Unfreeze any time.</p>
        </div>
        <Switch checked={controls.frozen} disabled={busy} onChange={(v) => save({ frozen: v })} label={`Freeze card ${card.last_four}`} />
      </div>
      <div className="grid grid-cols-3 gap-2">
        {(
          [
            ['online_payments', 'Online', Globe],
            ['contactless', 'Contactless', Wifi],
            ['atm_withdrawals', 'ATM', Banknote],
          ] as const
        ).map(([key, label, Icon]) => {
          const on = controls[key];
          return (
            <button
              key={key}
              type="button"
              disabled={busy || controls.frozen}
              aria-pressed={on}
              onClick={() => save({ [key]: !on })}
              className={cn(
                'press focus-ring rounded-xl border px-2 py-2.5 text-[12px] font-medium flex flex-col items-center gap-1 transition-colors disabled:opacity-50',
                on ? 'border-primary-500/40 bg-primary-50 text-primary-700' : 'border-line text-ink-500',
              )}
            >
              <Icon className="w-4 h-4" />
              {label} {on ? 'on' : 'off'}
            </button>
          );
        })}
      </div>
      <div className="flex items-end gap-2">
        <label className="flex-1">
          <span className="block text-[12px] font-medium text-ink-600 mb-1">Daily spending limit (RM)</span>
          <Input inputMode="decimal" value={limitText} onChange={(e) => setLimitText(e.target.value)} className="tabular h-9" />
        </label>
        <Button
          size="sm"
          variant="secondary"
          className="h-9"
          disabled={busy || !limitValid || limit === controls.daily_limit}
          onClick={() => save({ daily_limit: limit })}
        >
          Save
        </Button>
      </div>
      {!limitValid && <p className="text-[12px] text-negative-600">Enter 0 to 50,000.</p>}
      {error && <p className="text-[12px] text-negative-600" role="alert">{error}</p>}
    </div>
  );
}

function Switch({ checked, onChange, label, disabled }: { checked: boolean; onChange: (v: boolean) => void; label: string; disabled?: boolean }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={cn(
        'relative w-[51px] h-[31px] rounded-full transition-colors duration-200 shrink-0 focus-ring disabled:opacity-60',
        checked ? 'bg-primary-600' : 'bg-ink-200',
      )}
    >
      <span
        className="absolute top-[2px] left-[2px] w-[27px] h-[27px] rounded-full bg-white shadow-[0_2px_6px_rgba(0,0,0,0.2)] transition-transform duration-300 ease-[var(--ease-spring)]"
        style={{ transform: checked ? 'translateX(20px)' : 'none' }}
      />
    </button>
  );
}

function CardVisual({
  card,
  controls,
  onBlock,
  onSaved,
}: {
  card: CardItem;
  controls?: CardControls;
  onBlock: (card: CardItem) => void;
  onSaved: () => void;
}) {
  const blocked = card.status === 'blocked';
  const frozen = !!controls?.frozen;

  return (
    <div className="animate-fade-up">
    <div className="relative rounded-[22px] overflow-hidden lift shadow-[var(--shadow-card)]">
      {/* Card face */}
      <div
        className={cn(
          'relative h-52 p-6 flex flex-col justify-between transition-[filter,opacity] duration-500',
          blocked ? 'bg-navy-700 grayscale-[0.4] text-white' : 'card-face',
          frozen && !blocked && 'grayscale-[0.65] opacity-80',
        )}
      >
        {frozen && !blocked && (
          <span className="absolute inset-0 flex items-center justify-center pointer-events-none" aria-hidden>
            <Snowflake className="w-16 h-16 text-white/50" />
          </span>
        )}
        <div className="relative flex items-start justify-between">
          <span className="flex items-center gap-2 text-white/90">
            <Sparkles className="w-4 h-4" />
            <span className="text-[12px] font-semibold tracking-widest uppercase">FinMind</span>
          </span>
          <span
            className={`px-2.5 py-0.5 rounded-full text-[10.5px] font-bold uppercase tracking-wide ${
              blocked ? 'bg-black/30 text-white' : frozen ? 'bg-white/25 text-white' : 'bg-white/20 text-white'
            }`}
          >
            {blocked ? 'Blocked' : frozen ? 'Frozen' : 'Active'}
          </span>
        </div>
        <div className="relative">
          <p className="tabular whitespace-nowrap text-white text-[19px] font-medium tracking-[0.22em]">
            •••• •••• •••• {card.last_four}
          </p>
          <div className="flex items-end justify-between mt-3">
            <div>
              <p className="text-[9.5px] text-white/60 uppercase tracking-wider">Business card</p>
              <p className="text-[12px] text-white/85 mt-0.5">Virtual card · for tracking only</p>
            </div>
            <span className="w-9 h-7 rounded-md bg-gradient-to-br from-amber-200 to-amber-400" />
          </div>
        </div>
      </div>

      {!blocked && controls && <Controls card={card} controls={controls} onSaved={onSaved} />}

      {/* Action bar */}
      <div className="bg-surface border border-t-0 border-line rounded-b-[22px] px-5 py-4 flex items-center justify-between">
        {blocked ? (
          <p className="text-[12.5px] text-ink-500 flex items-center gap-1.5">
            <ShieldBan className="w-4 h-4 text-negative-500" />
            Blocked — contact the help desk to request a replacement.
          </p>
        ) : frozen ? (
          <p className="text-[12.5px] text-ink-500 flex items-center gap-1.5">
            <Snowflake className="w-4 h-4 text-primary-600" />
            Frozen — unfreeze any time.
          </p>
        ) : (
          <p className="text-[12.5px] text-ink-500 flex items-center gap-1.5">
            <ShieldCheck className="w-4 h-4 text-positive-600" />
            Ready for new transactions.
          </p>
        )}
        {!blocked && (
          <Button variant="danger" size="sm" className="shrink-0 whitespace-nowrap" onClick={() => onBlock(card)}>
            <ShieldBan className="w-3.5 h-3.5" />
            Block card
          </Button>
        )}
      </div>
    </div>
    </div>
  );
}

export default function CardsPage() {
  const cards = useApi<CardItem[]>('/cards/');
  const controls = useApi<CardControls[]>('/banking/cards/controls', [cards.data]);
  const [confirmCard, setConfirmCard] = useState<CardItem | null>(null);
  const [blocking, setBlocking] = useState(false);
  const [blockError, setBlockError] = useState('');
  const [blockSuccess, setBlockSuccess] = useState('');

  const executeBlock = async () => {
    if (!confirmCard) return;
    setBlocking(true);
    setBlockError('');
    try {
      await api.post(`/cards/${confirmCard.id}/block`, {});
      setBlockSuccess(`Card •••• ${confirmCard.last_four} has been blocked.`);
      setConfirmCard(null);
      cards.refetch();
      setTimeout(() => setBlockSuccess(''), 6000);
    } catch (err) {
      setBlockError(apiErrorMessage(err, 'the card block'));
    } finally {
      setBlocking(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader accuracy="records" icon={<CreditCard className="w-5 h-5" />} eyebrow="Banking"
        title="Cards"
        subtitle="Freeze cards, switch payment types on or off and set daily limits. Blocking is permanent."
      />

      {blockSuccess && (
        <div className="rounded-xl bg-positive-50 border border-positive-600/15 px-4 py-3 text-[13px] text-positive-600 animate-fade-in">
          {blockSuccess}
        </div>
      )}

      {cards.loading ? (
        <div className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,340px),1fr))] gap-6 max-w-5xl">
          {[0, 1].map((i) => (
            <Skeleton key={i} className="h-72 rounded-2xl" />
          ))}
        </div>
      ) : cards.error ? (
        <ErrorState message={apiErrorMessage(cards.error, 'cards')} onRetry={cards.refetch} />
      ) : (cards.data ?? []).length === 0 ? (
        <Card>
          <EmptyState
            icon={<CreditCard className="w-6 h-6" />}
            title="No cards issued"
            description="FinMind doesn’t issue cards. To try the card controls, load sample data in Settings → Sample data."
          />
        </Card>
      ) : (
        <div className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,340px),1fr))] gap-6 max-w-5xl">
          {(cards.data ?? []).map((card) => (
            <CardVisual
              key={card.id}
              card={card}
              controls={controls.data?.find((c) => c.card_id === card.id)}
              onBlock={setConfirmCard}
              onSaved={controls.refetch}
            />
          ))}
        </div>
      )}

      <Modal
        open={!!confirmCard}
        onClose={() => setConfirmCard(null)}
        title="Block this card?"
        footer={
          <>
            <Button variant="secondary" onClick={() => setConfirmCard(null)} disabled={blocking}>
              Cancel
            </Button>
            <Button variant="danger" onClick={executeBlock} loading={blocking}>
              <ShieldBan className="w-4 h-4" />
              Block permanently
            </Button>
          </>
        }
      >
        {confirmCard && (
          <>
            <p>
              Card <span className="font-semibold text-ink-900">•••• {confirmCard.last_four}</span>{' '}
              will be blocked immediately. It will stop working for all new transactions.
            </p>
            <p className="mt-3 text-[12.5px] text-ink-500">
              Blocking is permanent: cards cannot be unblocked through FinMind or the AI
              assistant. If you need a replacement, raise a help desk ticket after blocking.
            </p>
            {blockError && (
              <p className="mt-3 text-[12.5px] text-negative-600">{blockError}</p>
            )}
          </>
        )}
      </Modal>
    </div>
  );
}
