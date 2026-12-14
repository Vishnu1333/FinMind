'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { ArrowRight, KeyRound, Sparkles } from 'lucide-react';

import { AmbientBackdrop } from '@/components/graphics';
import { api, ApiError } from '@/lib/api';
import { Button, Input } from '@/components/ui';
import type { CodeChallenge } from '@/components/code-step';

const label = 'block text-[13px] font-medium text-ink-700 mb-1.5';

function messageOf(err: unknown, fallback: string): string {
  if (err instanceof ApiError) {
    if (err.status === 422) return 'Please check what you entered.';
    if (err.status >= 500) return 'FinMind server error. Please try again later.';
    return err.message || fallback;
  }
  return 'FinMind service is unavailable. Please try again in a minute.';
}

/** Choose a new password with a 6-digit code sent to the account's email. */
export default function ForgotPasswordPage() {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [challenge, setChallenge] = useState<CodeChallenge | null>(null);
  const [code, setCode] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [wait, setWait] = useState(0);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (wait <= 0) return;
    const t = setTimeout(() => setWait((w) => w - 1), 1000);
    return () => clearTimeout(t);
  }, [wait]);

  const askForCode = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      api.clearToken();
      const reply = await api.post<CodeChallenge>('/auth/password/forgot', { email: email.trim().toLowerCase() });
      setChallenge(reply);
      setWait(reply.resend_in);
      setCode('');
    } catch (err) {
      setError(messageOf(err, 'Could not send a code. Please try again.'));
    } finally {
      setBusy(false);
    }
  };

  const resend = async () => {
    if (!challenge || wait > 0) return;
    setError('');
    setNotice('');
    try {
      const next = await api.post<CodeChallenge>('/auth/otp/resend', { challenge_id: challenge.challenge_id });
      setChallenge(next);
      setWait(next.resend_in);
      setCode('');
      setNotice(`A new code is on its way to ${next.email_hint}.`);
    } catch (err) {
      setError(messageOf(err, 'Could not send a new code.'));
    }
  };

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!challenge) return;
    if (code.length !== 6) return setError('Enter the 6-digit code from the email.');
    if (password.length < 8) return setError('Use at least 8 characters for the new password.');
    if (password !== confirm) return setError('The two passwords don’t match.');
    setError('');
    setBusy(true);
    try {
      const tokens = await api.post<{ access_token: string }>('/auth/password/reset', {
        challenge_id: challenge.challenge_id,
        code,
        new_password: password,
      });
      api.setToken(tokens.access_token);
      router.replace('/dashboard');
    } catch (err) {
      if (err instanceof ApiError && (err.status === 410 || err.status === 429) && /again/.test(err.message)) {
        setChallenge(null);
        setError('That code can’t be used any more. Ask for a new one.');
      } else {
        setError(messageOf(err, 'Could not set the new password.'));
      }
      setBusy(false);
    }
  };

  return (
    <div className="relative min-h-screen flex items-center justify-center px-6 py-16 bg-canvas">
      <AmbientBackdrop />
      <div className="relative glass glass-strong glass-specular w-full max-w-[440px] rounded-[26px] p-8 sm:p-10 animate-dialog">
        <div className="flex items-center gap-2.5 mb-10">
          <span className="w-9 h-9 rounded-xl brand-gradient flex items-center justify-center">
            <Sparkles className="w-4.5 h-4.5 text-white" />
          </span>
          <span className="text-lg font-semibold tracking-tight text-ink-950">
            Fin<span className="text-primary-600">Mind</span>
          </span>
        </div>

        <span className="w-11 h-11 rounded-2xl bg-primary-50 text-primary-600 flex items-center justify-center">
          <KeyRound className="w-5 h-5" />
        </span>
        <h2 className="mt-5 text-[24px] font-semibold tracking-tight text-ink-950">
          {challenge ? 'Choose a new password' : 'Forgot your password?'}
        </h2>
        <p className="text-[14px] text-ink-500 mt-1">
          {challenge ? (
            <>
              If <span className="font-medium text-ink-700">{challenge.email_hint}</span> has a FinMind account, we sent it a
              6-digit code. It expires in {Math.round(challenge.expires_in / 60)} minutes.
            </>
          ) : (
            'Enter your account’s email and we’ll send you a code to set a new password.'
          )}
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

        {!challenge ? (
          <form onSubmit={askForCode} className="mt-8 space-y-4">
            <div>
              <label htmlFor="email" className={label}>Email address</label>
              <Input
                id="email"
                type="email"
                required
                autoComplete="email"
                placeholder="you@business.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </div>
            <Button type="submit" loading={busy} className="w-full mt-2">
              Send code
              {!busy && <ArrowRight className="w-4 h-4" />}
            </Button>
          </form>
        ) : (
          <>
            <form onSubmit={save} className="mt-8 space-y-4">
              <div>
                <label htmlFor="code" className={label}>Code</label>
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
              <div>
                <label htmlFor="new-password" className={label}>New password</label>
                <Input
                  id="new-password"
                  type="password"
                  autoComplete="new-password"
                  placeholder="At least 8 characters"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                />
              </div>
              <div>
                <label htmlFor="confirm-password" className={label}>Type it again</label>
                <Input
                  id="confirm-password"
                  type="password"
                  autoComplete="new-password"
                  value={confirm}
                  onChange={(e) => setConfirm(e.target.value)}
                />
              </div>
              <Button type="submit" loading={busy} className="w-full mt-2">
                Save and sign in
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
              <button
                type="button"
                onClick={() => {
                  setChallenge(null);
                  setError('');
                  setNotice('');
                }}
                disabled={busy}
                className="text-ink-500 hover:text-ink-700"
              >
                Use a different email
              </button>
            </div>
          </>
        )}

        <p className="mt-6 text-center text-[13px] text-ink-500">
          Remembered it?{' '}
          <Link href="/login" className="font-medium text-primary-600 hover:text-primary-700">
            Back to sign in
          </Link>
        </p>
      </div>
    </div>
  );
}
