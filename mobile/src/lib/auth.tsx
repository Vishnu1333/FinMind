import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';

import { api, clearSession, loadSession, saveSession, setSignedOutHandler } from './api';
import type { Me } from './types';

/** The server asks for the 6-digit code it emailed before it signs the user in. */
export interface CodeChallenge {
  challenge_id: string;
  email_hint: string;
  expires_in: number;
  resend_in: number;
  purpose: 'login' | 'signup';
}

type Tokens = { access_token: string; refresh_token: string };
type SignInReply = Tokens | (CodeChallenge & { otp_required: true });

interface AuthState {
  ready: boolean;
  signedIn: boolean;
  me: Me | null;
  /** Checks the password. Returns a challenge when an emailed code is needed. */
  signIn: (email: string, password: string) => Promise<CodeChallenge | null>;
  signUp: (email: string, password: string, businessName: string) => Promise<CodeChallenge | null>;
  /** Finishes signing in with the emailed code. */
  verifyCode: (challengeId: string, code: string) => Promise<void>;
  resendCode: (challengeId: string) => Promise<CodeChallenge>;
  signOut: () => Promise<void>;
  /** Permanently deletes the user and their data on the server, then signs out. */
  deleteAccount: (password: string) => Promise<void>;
}

const AuthContext = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false);
  const [signedIn, setSignedIn] = useState(false);
  const [me, setMe] = useState<Me | null>(null);

  useEffect(() => {
    setSignedOutHandler(() => {
      setSignedIn(false);
      setMe(null);
    });
    let alive = true;
    (async () => {
      const has = await loadSession();
      if (has) {
        try {
          const profile = await api.get<Me>('/auth/me');
          if (alive) {
            setMe(profile);
            setSignedIn(true);
          }
        } catch {
          // Expired or unreachable: show sign-in. A wrong session is never kept.
          await clearSession();
        }
      }
      if (alive) setReady(true);
    })();
    return () => {
      alive = false;
    };
  }, []);

  const finish = useCallback(async (t: Tokens) => {
    await saveSession(t.access_token, t.refresh_token);
    const profile = await api.get<Me>('/auth/me');
    setMe(profile);
    setSignedIn(true);
  }, []);

  const handle = useCallback(
    async (reply: SignInReply): Promise<CodeChallenge | null> => {
      if ('otp_required' in reply) return reply;
      await finish(reply);
      return null;
    },
    [finish],
  );

  const signIn = useCallback(
    async (email: string, password: string) => handle(await api.post<SignInReply>('/auth/login', { email, password })),
    [handle],
  );

  const signUp = useCallback(
    async (email: string, password: string, businessName: string) =>
      handle(await api.post<SignInReply>('/auth/register', { email, password, business_name: businessName })),
    [handle],
  );

  const verifyCode = useCallback(
    async (challengeId: string, code: string) => finish(await api.post<Tokens>('/auth/otp/verify', { challenge_id: challengeId, code })),
    [finish],
  );

  const resendCode = useCallback(
    (challengeId: string) => api.post<CodeChallenge>('/auth/otp/resend', { challenge_id: challengeId }),
    [],
  );

  const deleteAccount = useCallback(async (password: string) => {
    await api.post('/auth/delete-account', { password });
    await clearSession();
    setMe(null);
    setSignedIn(false);
  }, []);

  const signOut = useCallback(async () => {
    try {
      await api.post('/auth/logout');
    } catch {
      // Signing out locally still happens if the server can't be reached.
    }
    await clearSession();
    setMe(null);
    setSignedIn(false);
  }, []);

  const value = useMemo(
    () => ({ ready, signedIn, me, signIn, signUp, verifyCode, resendCode, signOut, deleteAccount }),
    [ready, signedIn, me, signIn, signUp, verifyCode, resendCode, signOut, deleteAccount],
  );
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthState {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
