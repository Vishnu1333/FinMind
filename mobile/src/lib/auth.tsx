import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';

import { api, clearSession, loadSession, saveSession, setSignedOutHandler } from './api';
import type { Me } from './types';

interface AuthState {
  ready: boolean;
  signedIn: boolean;
  me: Me | null;
  signIn: (email: string, password: string) => Promise<void>;
  signUp: (email: string, password: string, businessName: string) => Promise<void>;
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

  const signIn = useCallback(async (email: string, password: string) => {
    const t = await api.post<{ access_token: string; refresh_token: string }>('/auth/login', { email, password });
    await saveSession(t.access_token, t.refresh_token);
    const profile = await api.get<Me>('/auth/me');
    setMe(profile);
    setSignedIn(true);
  }, []);

  const signUp = useCallback(async (email: string, password: string, businessName: string) => {
    const t = await api.post<{ access_token: string; refresh_token: string }>('/auth/register', {
      email,
      password,
      business_name: businessName,
    });
    await saveSession(t.access_token, t.refresh_token);
    const profile = await api.get<Me>('/auth/me');
    setMe(profile);
    setSignedIn(true);
  }, []);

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
    () => ({ ready, signedIn, me, signIn, signUp, signOut, deleteAccount }),
    [ready, signedIn, me, signIn, signUp, signOut, deleteAccount],
  );
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthState {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
