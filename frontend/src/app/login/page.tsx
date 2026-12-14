'use client';

import { AmbientBackdrop } from '@/components/graphics';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { ArrowRight, LineChart, ShieldCheck, Sparkles, Target, Wallet } from 'lucide-react';
import { api, ApiError } from '@/lib/api';
import { Button, Input } from '@/components/ui';
import { CodeStep, needsCode, type CodeChallenge, type SignInReply } from '@/components/code-step';

const BRAND_FEATURES = [
  { icon: Wallet, title: 'Record money', text: 'Money in and out, in seconds.' },
  { icon: Target, title: 'Budgets & goals', text: 'Monthly limits and savings targets.' },
  { icon: LineChart, title: 'Cash-flow forecasts', text: 'See runway and what is coming.' },
  { icon: Sparkles, title: 'AI assistant', text: 'Ask by text, voice or photo.' },
];

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [challenge, setChallenge] = useState<CodeChallenge | null>(null);

  useEffect(() => {
    if (api.getToken()) {
      router.replace('/dashboard');
      return;
    }
    const reason = new URLSearchParams(window.location.search).get('reason');
    if (reason === 'expired') {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- one-time hydration of an external-system value (URL param)
      setNotice('Your session has expired. Please sign in again.');
    }
  }, [router]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setIsLoading(true);
    try {
      api.clearToken();
      const response = await api.post<SignInReply>('/auth/login', {
        email: email.trim().toLowerCase(),
        password,
      });
      if (needsCode(response)) {
        setChallenge(response);
        return;
      }
      api.setToken(response.access_token);
      router.replace('/dashboard');
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.status === 401) {
          setError('Incorrect email or password. Try again, or use "Forgot password?" to set a new one.');
        } else if (err.status === 422) {
          setError('Please enter a valid email address and password.');
        } else if (err.status === 503 || err.status === 429) {
          setError(err.message || 'FinMind server error. Please try again later.');
        } else if (err.status >= 500) {
          setError('FinMind server error. Please try again later.');
        } else {
          setError(err.message || 'Unable to sign in. Please try again.');
        }
      } else {
        setError(
          'FinMind service is unavailable. Please make sure the backend is running.',
        );
      }
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="relative min-h-screen flex flex-col lg:flex-row bg-canvas">
      <AmbientBackdrop />
      {/* Brand panel */}
      <div className="hidden lg:flex w-[46%] brand-panel relative overflow-hidden flex-col justify-between p-12 m-3 rounded-[28px]">
        <div className="flex items-center gap-2.5 relative">
          <span className="w-9 h-9 rounded-xl brand-gradient flex items-center justify-center">
            <Sparkles className="w-4.5 h-4.5 text-white" />
          </span>
          <span className="text-lg font-semibold tracking-tight text-ink-950">
            Fin<span className="text-primary-600">Mind</span>
          </span>
        </div>
        <div className="relative animate-fade-up">
          <h1 className="text-[44px] leading-[1.06] font-semibold tracking-[-0.03em] text-ink-950 max-w-lg text-balance">
            Your business money.
            <br />
            <span className="text-primary-600">Tracked and explained.</span>
          </h1>
          <p className="mt-5 text-[17px] text-ink-600 max-w-md leading-relaxed">
            Record money in and out, plan budgets and goals, and understand your cash flow — with an AI assistant that
            answers from what you recorded.
          </p>
          <div className="mt-10 grid grid-cols-2 gap-3 max-w-lg list-stagger">
            {BRAND_FEATURES.map(({ icon: Icon, title, text }) => (
              <div key={title} className="rounded-2xl bg-surface/70 border border-line p-4">
                <span className="w-9 h-9 rounded-xl bg-primary-50 text-primary-600 flex items-center justify-center">
                  <Icon className="w-[18px] h-[18px]" />
                </span>
                <p className="mt-3 text-[14px] font-semibold text-ink-950">{title}</p>
                <p className="mt-0.5 text-[12.5px] text-ink-500 leading-snug">{text}</p>
              </div>
            ))}
          </div>
        </div>
        <p className="relative text-[12px] text-ink-500 flex items-center gap-1.5">
          <ShieldCheck className="w-3.5 h-3.5" /> FinMind is not a bank and never moves real money. Sign-in is confirmed with a code sent to your email.
        </p>
      </div>

      {/* Form panel */}
      <div className="relative flex-1 flex items-center justify-center px-6 py-16">
        <div className="glass glass-strong glass-specular w-full max-w-[440px] rounded-[26px] p-8 sm:p-10 animate-dialog">
          <div className="lg:hidden flex items-center gap-2.5 mb-10">
            <span className="w-9 h-9 rounded-xl brand-gradient flex items-center justify-center">
              <Sparkles className="w-4.5 h-4.5 text-white" />
            </span>
            <span className="text-lg font-semibold tracking-tight text-ink-950">
              Fin<span className="text-primary-600">Mind</span>
            </span>
          </div>

          {challenge ? (
            <CodeStep
              challenge={challenge}
              onSignedIn={(token) => {
                api.setToken(token);
                router.replace('/dashboard');
              }}
              onRestart={(message) => {
                setChallenge(null);
                setPassword('');
                setError(message ?? '');
              }}
            />
          ) : (
          <>
          <h2 className="text-[24px] font-semibold tracking-tight text-ink-950">Welcome back</h2>
          <p className="text-[14px] text-ink-500 mt-1">Sign in to your FinMind workspace.</p>

          {notice && (
            <div className="mt-6 rounded-xl bg-caution-50 border border-caution-600/15 px-4 py-3 text-[13px] text-caution-600">
              {notice}
            </div>
          )}
          {error && (
            <div className="mt-6 rounded-xl bg-negative-50 border border-negative-600/15 px-4 py-3 text-[13px] text-negative-600 animate-fade-in">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="mt-8 space-y-4">
            <div>
              <label htmlFor="email" className="block text-[13px] font-medium text-ink-700 mb-1.5">
                Email address
              </label>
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
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label htmlFor="password" className="block text-[13px] font-medium text-ink-700">
                  Password
                </label>
                <Link href="/forgot-password" className="text-[12.5px] font-medium text-primary-600 hover:text-primary-700">
                  Forgot password?
                </Link>
              </div>
              <Input
                id="password"
                type="password"
                required
                autoComplete="current-password"
                placeholder="Your password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
            </div>
            <Button type="submit" loading={isLoading} className="w-full mt-2">
              Continue
              {!isLoading && <ArrowRight className="w-4 h-4" />}
            </Button>
          </form>

          <p className="mt-6 text-center text-[13px] text-ink-500">
            New to FinMind?{' '}
            <Link href="/register" className="font-medium text-primary-600 hover:text-primary-700">
              Create a business account
            </Link>
          </p>
          </>
          )}
        </div>
      </div>
    </div>
  );
}