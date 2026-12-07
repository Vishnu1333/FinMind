'use client';

import { useEffect, useState } from 'react';
import { ArrowRight, MailCheck } from 'lucide-react';

import { api, ApiError } from '@/lib/api';
import { Button, Input } from '@/components/ui';

/** What the server sends back when it wants the emailed code before signing in. */
export interface CodeChallenge {
  otp_required: true;
  challenge_id: string;
  email_hint: string;
  expires_in: number;
  resend_in: number;
  purpose: 'login' | 'signup';
}

export type SignInReply = { access_token: string; refresh_token: string } | CodeChallenge;

export function needsCode(reply: SignInReply): reply is CodeChallenge {
  return 'otp_required' in reply && reply.otp_required === true;
}

/**
 * Second step of signing in: enter the 6-digit code emailed to the account.
 * Calls onSignedIn with the access token, or onRestart when the code can no
 * longer be used and the user has to start again from the password.
 */
export function CodeStep({
  challenge: initial,
  onSignedIn,
  onRestart,
}: {
  challenge: CodeChallenge;
  onSignedIn: (accessToken: string) => void;
  onRestart: (message?: string) => void;
}) {
  const [challenge, setChallenge] = useState(initial);
  const [code, setCode] = useState('');
  const [wait, setWait] = useState(initial.resend_in);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (wait <= 0) return;
    const t = setTimeout(() => setWait((w) => w - 1), 1000);
    return () => clearTimeout(t);
  }, [wait]);

  const confirm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (code.length !== 6) {
      setError('Enter the 6-digit code from the email.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      const tokens = await api.post<{ access_token: string }>('/auth/otp/verify', {
        challenge_id: challenge.challenge_id,
        code,
      });
      onSignedIn(tokens.access_token);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Something went wrong. Please try again.';
      if (err instanceof ApiError && (err.status === 410 || err.status === 429) && /Sign in again/.test(message)) {
        onRestart(message);
        return;
      }
      setError(message);
      setBusy(false);
    }
  };

  const resend = async () => {
    if (wait > 0) return;
    setError('');
    setNotice('');
    try {
      const next = await api.post<CodeChallenge>('/auth/otp/resend', { challenge_id: challenge.challenge_id });
      setChallenge(next);
      setCode('');
      setWait(next.resend_in);
      setNotice(`A new code is on its way to ${next.email_hint}.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not send a new code.');
    }
  };

  const signup = challenge.purpose === 'signup';

  return (
    <div className="animate-fade-in">
      <span className="w-11 h-11 rounded-2xl bg-primary-50 text-primary-600 flex items-center justify-center">
        <MailCheck className="w-5 h-5" />
      </span>
      <h2 className="mt-5 text-[24px] font-semibold tracking-tight text-ink-950">
        {signup ? 'Confirm your email' : 'Check your email'}
      </h2>
      <p className="text-[14px] text-ink-500 mt-1">
        We sent a 6-digit code to <span className="font-medium text-ink-700">{challenge.email_hint}</span>. It expires in{' '}
        {Math.round(challenge.expires_in / 60)} minutes.
      </p>

      {notice && (
        <div className="mt-6 rounded-xl bg-primary-50 border border-primary-600/15 px-4 py-3 text-[13px] text-primary-700">
          {notice}
        </div>
      )}
      {error && (
        <div className="mt-6 rounded-xl bg-negative-50 border border-negative-600/15 px-4 py-3 text-[13px] text-negative-600 animate-fade-in">
          {error}
        </div>
      )}

      <form onSubmit={confirm} className="mt-8 space-y-4">
        <div>
          <label htmlFor="code" className="block text-[13px] font-medium text-ink-700 mb-1.5">
            Code
          </label>
          <Input
            id="code"
            inputMode="numeric"
            autoComplete="one-time-code"
            pattern="[0-9]*"
            maxLength={6}
            placeholder="123456"
            className="tracking-[0.3em] text-[18px]"
            value={code}
            onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
          />
        </div>
        <Button type="submit" loading={busy} className="w-full mt-2">
          {signup ? 'Confirm and continue' : 'Sign in'}
          {!busy && <ArrowRight className="w-4 h-4" />}
        </Button>
      </form>

      <div className="mt-5 flex items-center justify-between text-[13px]">
        <button
          type="button"
          onClick={resend}
          disabled={wait > 0 || busy}
          className="font-medium text-primary-600 hover:text-primary-700 disabled:text-ink-400 disabled:cursor-default"
        >
          {wait > 0 ? `Send a new code in ${wait}s` : 'Send a new code'}
        </button>
        <button type="button" onClick={() => onRestart()} disabled={busy} className="text-ink-500 hover:text-ink-700">
          Use a different account
        </button>
      </div>
    </div>
  );
}
