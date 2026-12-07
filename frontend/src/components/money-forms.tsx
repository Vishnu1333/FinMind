'use client';

import { useState } from 'react';

import { api } from '@/lib/api';
import { isoDay } from '@/lib/banking';
import { formatMYR } from '@/lib/format';
import { Button, Input, Modal, Select, Tabs } from '@/components/ui';

interface AccountOption {
  id: number;
  name: string;
  balance: number | string;
}

interface CategoryOption {
  id: number;
  name: string;
}

const label = 'block text-[13px] font-medium text-ink-700 mb-1.5';

function errorOf(e: unknown): string {
  return e instanceof Error ? e.message : 'Something went wrong. Please try again.';
}

/** Add one of the user's own accounts with what it holds today. */
export function AddAccountDialog({ open, onClose, onSaved }: { open: boolean; onClose: () => void; onSaved: () => void }) {
  const [name, setName] = useState('');
  const [balance, setBalance] = useState('');
  const [owe, setOwe] = useState('have');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const reset = () => {
    setName('');
    setBalance('');
    setOwe('have');
    setError('');
  };

  const save = async () => {
    const value = balance.trim() ? Number(balance.replace(/,/g, '')) : 0;
    if (!name.trim()) return setError('Give the account a name.');
    if (!Number.isFinite(value) || value < 0) return setError('Enter the balance as a number, for example 1250.00.');
    setBusy(true);
    setError('');
    try {
      await api.post('/accounts', { name: name.trim(), opening_balance: ((owe === 'owe' ? -1 : 1) * Math.round(value * 100)) / 100 });
      reset();
      onSaved();
      onClose();
    } catch (e) {
      setError(errorOf(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={() => !busy && onClose()}
      title="Add an account"
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={busy}>
            Cancel
          </Button>
          <Button onClick={save} loading={busy}>
            Add account
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <div>
          <label htmlFor="acct-name" className={label}>Name</label>
          <Input id="acct-name" value={name} maxLength={60} placeholder="e.g. Maybank current account" onChange={(e) => setName(e.target.value)} />
          <div className="mt-2 flex flex-wrap gap-1.5">
            {['Current account', 'Savings', 'Cash', 'Credit card'].map((s) => (
              <Button key={s} size="sm" variant="secondary" type="button" onClick={() => setName(s)}>
                {s}
              </Button>
            ))}
          </div>
        </div>
        <Tabs
          tabs={[
            { id: 'have', label: 'Money I have' },
            { id: 'owe', label: 'Money I owe' },
          ]}
          active={owe}
          onChange={setOwe}
        />
        <div>
          <label htmlFor="acct-balance" className={label}>{owe === 'owe' ? 'Amount owed today (RM)' : 'Balance today (RM)'}</label>
          <Input id="acct-balance" inputMode="decimal" value={balance} placeholder="0.00" onChange={(e) => setBalance(e.target.value)} />
          <p className="text-[12px] text-ink-500 mt-1.5">FinMind doesn&apos;t connect to your bank. You record what happens and it keeps the totals.</p>
        </div>
        {error && <p className="text-[13px] text-negative-600" role="alert">{error}</p>}
      </div>
    </Modal>
  );
}

/** Record money in or out of one of the user's accounts. */
export function RecordMoneyDialog({
  open,
  onClose,
  onSaved,
  accounts,
  categories,
}: {
  open: boolean;
  onClose: () => void;
  onSaved: () => void;
  accounts: AccountOption[];
  categories: CategoryOption[];
}) {
  const [kind, setKind] = useState('debit');
  const [accountId, setAccountId] = useState('');
  const [amount, setAmount] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [note, setNote] = useState('');
  const [day, setDay] = useState(() => isoDay(new Date()));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const account = accountId || (accounts[0] ? String(accounts[0].id) : '');

  const save = async () => {
    const value = Number(amount.replace(/,/g, ''));
    if (!account) return setError('Add an account first.');
    if (!Number.isFinite(value) || value <= 0) return setError('Enter an amount above 0.');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return setError('Choose the date.');
    const today = isoDay(new Date());
    if (day > today) return setError('The date can’t be in the future.');
    // Today keeps the current time; earlier days are recorded at midday.
    const [y, m, d] = day.split('-').map(Number);
    const timestamp = day === today ? new Date().toISOString() : new Date(y, m - 1, d, 12).toISOString();
    setBusy(true);
    setError('');
    try {
      await api.post('/transactions', {
        account_id: Number(account),
        amount: Math.round(value * 100) / 100,
        type: kind,
        category_id: categoryId ? Number(categoryId) : null,
        description: note.trim() || null,
        timestamp,
      });
      setAmount('');
      setNote('');
      setCategoryId('');
      onSaved();
      onClose();
    } catch (e) {
      setError(errorOf(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={() => !busy && onClose()}
      title="Record money"
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={busy}>
            Cancel
          </Button>
          <Button onClick={save} loading={busy} disabled={!accounts.length}>
            {kind === 'credit' ? 'Save money in' : 'Save money out'}
          </Button>
        </>
      }
    >
      {!accounts.length ? (
        <p className="text-[13.5px] text-ink-600">Add an account first. Money is recorded against one of your accounts, like your current account or cash.</p>
      ) : (
        <div className="space-y-4">
          <Tabs
            tabs={[
              { id: 'debit', label: 'Money out' },
              { id: 'credit', label: 'Money in' },
            ]}
            active={kind}
            onChange={setKind}
          />
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label htmlFor="rec-amount" className={label}>Amount (RM)</label>
              <Input id="rec-amount" inputMode="decimal" value={amount} placeholder="0.00" onChange={(e) => setAmount(e.target.value)} />
            </div>
            <div>
              <label htmlFor="rec-date" className={label}>Date</label>
              <Input id="rec-date" type="date" value={day} max={isoDay(new Date())} onChange={(e) => setDay(e.target.value)} />
            </div>
          </div>
          <div>
            <label htmlFor="rec-account" className={label}>Account</label>
            <Select id="rec-account" value={account} onChange={(e) => setAccountId(e.target.value)}>
              {accounts.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name} · {formatMYR(Number(a.balance))} now
                </option>
              ))}
            </Select>
          </div>
          <div>
            <label htmlFor="rec-category" className={label}>Category (optional)</label>
            <Select id="rec-category" value={categoryId} onChange={(e) => setCategoryId(e.target.value)}>
              <option value="">Other</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </Select>
          </div>
          <div>
            <label htmlFor="rec-note" className={label}>{kind === 'credit' ? 'From' : 'To or for'}</label>
            <Input
              id="rec-note"
              value={note}
              maxLength={120}
              placeholder={kind === 'credit' ? 'e.g. Customer, market sales' : 'e.g. Supplier, shop rent'}
              onChange={(e) => setNote(e.target.value)}
            />
          </div>
          <p className="text-[12px] text-ink-500">This records the money in FinMind. It doesn&apos;t move money at your bank.</p>
          {error && <p className="text-[13px] text-negative-600" role="alert">{error}</p>}
        </div>
      )}
    </Modal>
  );
}
