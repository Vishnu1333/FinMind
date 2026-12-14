'use client';

import { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Database,
  Trash2,
  Settings as SettingsIcon,
} from 'lucide-react';
import { useApi } from '@/hooks/useApi';
import { api, ApiError, apiErrorMessage } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { Card, CardHeader, Button, Input, Modal, Select, Toggle, Skeleton } from '@/components/ui';
import { ErrorState, PageHeader } from '@/components/states';
import ThemeToggle from '@/components/ThemeToggle';
import { useTheme } from '@/lib/theme';

interface SettingsData {
  profile_data: Record<string, unknown> | null;
  security_data: Record<string, unknown> | null;
  notifications_data: Record<string, unknown> | null;
}

export default function SettingsPage() {
  const { transparency, setTransparency } = useTheme();
  const { user, logout } = useAuth();
  const settings = useApi<SettingsData>('/settings/');
  const [profile, setProfile] = useState<Record<string, unknown>>({});
  const [security, setSecurity] = useState<Record<string, unknown>>({});
  const [notifications, setNotifications] = useState<Record<string, unknown>>({});
  const [loaded, setLoaded] = useState(false);
  const [saving, setSaving] = useState(false);
  const [success, setSuccess] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (settings.data && !loaded) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- one-time hydration of the form from fetched data
      setProfile((settings.data.profile_data as Record<string, unknown>) ?? {});
      setSecurity((settings.data.security_data as Record<string, unknown>) ?? {});
      setNotifications((settings.data.notifications_data as Record<string, unknown>) ?? {});
      setLoaded(true);
    }
  }, [settings.data, loaded]);

  const save = async () => {
    setSaving(true);
    setSuccess('');
    setError('');
    try {
      await api.put('/settings', {
        profile_data: profile,
        security_data: security,
        notifications_data: notifications,
      });
      setSuccess('Settings saved.');
      setTimeout(() => setSuccess(''), 4000);
    } catch (err) {
      setError(apiErrorMessage(err, 'saving settings'));
    } finally {
      setSaving(false);
    }
  };

  if (settings.loading) {
    return (
      <div className="space-y-6">
        <PageHeader icon={<SettingsIcon className="w-5 h-5" />} eyebrow="Workspace" title="Settings" subtitle="Profile, notifications and security preferences." />
        {[0, 1].map((i) => (
          <Card key={i} className="p-6">
            <Skeleton className="h-40" />
          </Card>
        ))}
      </div>
    );
  }

  if (settings.error) {
    return (
      <ErrorState message={apiErrorMessage(settings.error, 'settings')} onRetry={settings.refetch} />
    );
  }

  return (
    <div className="space-y-6 max-w-3xl">
      <PageHeader icon={<SettingsIcon className="w-5 h-5" />} eyebrow="Workspace"
        title="Settings"
        subtitle="Profile, notifications and security preferences for your workspace."
        actions={
          <Button onClick={save} loading={saving}>
            Save changes
          </Button>
        }
      />

      {success && (
        <div className="rounded-xl bg-positive-50 border border-positive-600/15 px-4 py-3 text-[13px] text-positive-600 flex items-center gap-2 animate-fade-in">
          <CheckCircle2 className="w-4 h-4" /> {success}
        </div>
      )}
      {error && (
        <div className="rounded-xl bg-negative-50 border border-negative-600/15 px-4 py-3 text-[13px] text-negative-600 animate-fade-in">
          {error}
        </div>
      )}

      {/* Account */}
      <Card className="animate-fade-up">
        <CardHeader title="Account" subtitle="Your sign-in identity for this workspace" />
        <div className="px-6 pb-6 space-y-3">
          <div className="flex items-center gap-3.5">
            <span className="w-11 h-11 rounded-full bg-navy-900 text-white flex items-center justify-center text-[13px] font-semibold">
              {(user?.email ?? 'U').slice(0, 2).toUpperCase()}
            </span>
            <div>
              <p className="text-[13.5px] font-semibold text-ink-950">{user?.email}</p>
              <p className="text-[12px] text-ink-500">Business: {user?.business_name}</p>
            </div>
          </div>
        </div>
      </Card>

      {/* Profile */}
      <Card className="animate-fade-up stagger-1">
        <CardHeader title="Profile" subtitle="How FinMind addresses you" />
        <div className="px-6 pb-6 grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-[13px] font-medium text-ink-700 mb-1.5">Display name</label>
            <Input
              placeholder="Your name"
              value={(profile.name as string) ?? ''}
              onChange={(e) => setProfile({ ...profile, name: e.target.value })}
            />
          </div>
          <div>
            <label className="block text-[13px] font-medium text-ink-700 mb-1.5">Language</label>
            <Select
              value={(profile.language as string) ?? 'en'}
              onChange={(e) => setProfile({ ...profile, language: e.target.value })}
            >
              <option value="en">English</option>
              <option value="ms">Bahasa Melayu</option>
              <option value="zh">中文</option>
            </Select>
          </div>
        </div>
      </Card>

      {/* Notifications */}
      <Card className="animate-fade-up stagger-2">
        <CardHeader
          title="Appearance"
          subtitle="Light, dark, or follow your device. Saved in this browser."
          action={<ThemeToggle showLabels />}
        />
        <div className="px-6 pb-6 border-t border-line pt-4">
          <Toggle
            checked={transparency === 'reduced'}
            onChange={(v) => setTransparency(v ? 'reduced' : 'auto')}
            label="Reduce transparency"
            description="Replace glass navigation and menus with solid surfaces. FinMind also follows your device's reduce-transparency and reduce-motion settings."
          />
        </div>
      </Card>

      <Card className="animate-fade-up stagger-2">
        <CardHeader title="Notification preferences" subtitle="Choose what FinMind tells you about" />
        <div className="px-6 pb-6 space-y-4">
          <Toggle
            checked={!!notifications.email}
            onChange={(v) => setNotifications({ ...notifications, email: v })}
            label="Important account alerts"
            description="Security notices and significant account events."
          />
          <Toggle
            checked={!!notifications.push}
            onChange={(v) => setNotifications({ ...notifications, push: v })}
            label="Financial insights"
            description="Anomaly findings and forecast highlights."
          />
        </div>
      </Card>

      {/* Security */}
      <Card className="animate-fade-up stagger-3">
        <CardHeader title="Security preferences" subtitle="Saved to your business security profile" />
        <div className="px-6 pb-6 space-y-4">
          <p className="text-[13.5px] text-ink-700">
            Every sign-in is confirmed with a 6-digit code sent to {user?.email ?? 'your email'}, after your password.
          </p>
          <p className="text-[12px] text-ink-400 leading-relaxed">
            Sessions are protected by short-lived signed tokens and refresh automatically only with
            your stored credentials. Privacy-sensitive AI requests are routed exclusively to local
            models and never to the cloud.
          </p>
        </div>
      </Card>

      <SampleDataCard />

      <DeleteAccountCard businessName={user?.business_name} onDeleted={() => logout()} />
    </div>
  );
}

/** Permanently delete the user's business and everything recorded in it. */
interface SampleStatus {
  loaded: boolean;
  accounts: number;
  transactions: number;
  cards: number;
}

/** Add or remove example accounts and six months of transactions, for a demo or review. */
function SampleDataCard() {
  const [status, setStatus] = useState<SampleStatus | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  useEffect(() => {
    api
      .get<SampleStatus>('/business/sample-data')
      .then(setStatus)
      .catch(() => setStatus(null));
  }, []);

  const run = async (add: boolean) => {
    setBusy(true);
    setError('');
    setNotice('');
    try {
      if (add) {
        const next = await api.post<SampleStatus>('/business/sample-data');
        setStatus(next);
        setNotice(`Sample data ready: ${next.accounts} accounts, ${next.transactions} transactions and ${next.cards} virtual cards. Open the Dashboard to see them.`);
      } else {
        const next = await api.delete<SampleStatus & { removed: { accounts: number; transactions: number; cards: number } }>('/business/sample-data');
        setStatus(next);
        setNotice(`Removed ${next.removed.accounts} sample accounts, ${next.removed.transactions} transactions and ${next.removed.cards} sample cards. Your own records are unchanged.`);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Something went wrong. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card className="animate-fade-up stagger-4">
      <CardHeader title="Sample data" subtitle="Example records for a demo or a project review" />
      <div className="px-6 pb-6 space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <p className="text-[13px] text-ink-500 max-w-md">
            {status?.loaded
              ? `Loaded: ${status.accounts} accounts named "Sample · …" with ${status.transactions} transactions, and ${status.cards} virtual sample cards. Removing them leaves everything you recorded yourself.`
              : status && status.accounts > 0
                ? 'Your sample accounts are loaded, but the sample cards were added later. Load again to add the two virtual cards.'
                : 'Adds two accounts named "Sample · …" with six months of example sales, bills, payroll and a few unusual payments, plus two virtual cards, so the charts, forecasts, anomaly checks and Cards page have something to show. You can remove them any time.'}
          </p>
          {status?.loaded ? (
            <Button variant="secondary" onClick={() => run(false)} loading={busy}>
              <Trash2 className="w-4 h-4" /> Remove sample data
            </Button>
          ) : (
            <Button onClick={() => run(true)} loading={busy} disabled={status === null}>
              <Database className="w-4 h-4" /> Load sample data
            </Button>
          )}
        </div>
        {notice && <p className="text-[13px] text-primary-700" role="status">{notice}</p>}
        {error && <p className="text-[13px] text-negative-600" role="alert">{error}</p>}
      </div>
    </Card>
  );
}

function DeleteAccountCard({ businessName, onDeleted }: { businessName?: string; onDeleted: () => void }) {
  const [open, setOpen] = useState(false);
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const close = () => {
    if (busy) return;
    setOpen(false);
    setPassword('');
    setError('');
  };

  const confirm = async () => {
    setBusy(true);
    setError('');
    try {
      await api.post('/auth/delete-account', { password });
      api.clearToken();
      onDeleted();
    } catch (e) {
      setError(e instanceof ApiError && e.status === 401 ? 'That password isn’t right.' : e instanceof Error ? e.message : 'Could not delete the account.');
      setBusy(false);
    }
  };

  return (
    <Card className="animate-fade-up stagger-4">
      <CardHeader title="Delete account" subtitle="Remove your business and everything in it" />
      <div className="px-6 pb-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <p className="text-[13px] text-ink-500 max-w-md">
          This permanently deletes your accounts, everything you&apos;ve recorded, budgets, goals, documents and assistant
          history. It can&apos;t be undone.
        </p>
        <Button variant="danger" onClick={() => setOpen(true)}>
          <Trash2 className="w-4 h-4" /> Delete account
        </Button>
      </div>
      <Modal
        open={open}
        onClose={close}
        title="Delete your account?"
        footer={
          <>
            <Button variant="secondary" onClick={close} disabled={busy}>
              Cancel
            </Button>
            <Button variant="danger" onClick={confirm} loading={busy} disabled={!password}>
              Delete everything
            </Button>
          </>
        }
      >
        <p className="text-[13.5px] text-ink-600">
          This permanently deletes {businessName ?? 'your business'} and all of its data. Enter your password to confirm.
        </p>
        <Input
          className="mt-4"
          type="password"
          autoComplete="current-password"
          placeholder="Your password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && password) confirm();
          }}
        />
        {error && <p className="mt-3 text-[13px] text-negative-600" role="alert">{error}</p>}
      </Modal>
    </Card>
  );
}
