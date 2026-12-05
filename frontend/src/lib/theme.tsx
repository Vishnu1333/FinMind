'use client';

import { createContext, useCallback, useContext, useEffect, useState } from 'react';

export type ThemePreference = 'light' | 'dark' | 'system';
export type ResolvedTheme = 'light' | 'dark';

export type TransparencyPreference = 'auto' | 'reduced';

export const THEME_STORAGE_KEY = 'finmind-theme';
export const TRANSPARENCY_STORAGE_KEY = 'finmind-transparency';

/**
 * Runs in <head> before first paint so a dark-mode user never sees a white
 * flash. Kept tiny and dependency-free; mirrors resolve() below.
 */
export const THEME_INIT_SCRIPT = `(function(){try{var p=localStorage.getItem('${THEME_STORAGE_KEY}');if(p!=='light'&&p!=='dark'&&p!=='system')p='system';var d=p==='dark'||(p==='system'&&window.matchMedia('(prefers-color-scheme: dark)').matches);document.documentElement.setAttribute('data-theme',d?'dark':'light');if(localStorage.getItem('${TRANSPARENCY_STORAGE_KEY}')==='reduced')document.documentElement.setAttribute('data-transparency','reduced');}catch(e){document.documentElement.setAttribute('data-theme','light');}})();`;

function systemTheme(): ResolvedTheme {
  if (typeof window === 'undefined') return 'light';
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

function readPreference(): ThemePreference {
  if (typeof window === 'undefined') return 'system';
  try {
    const p = window.localStorage.getItem(THEME_STORAGE_KEY);
    return p === 'light' || p === 'dark' || p === 'system' ? p : 'system';
  } catch {
    return 'system';
  }
}

function apply(resolved: ResolvedTheme, animate: boolean) {
  const root = document.documentElement;
  if (animate) {
    root.classList.add('theme-transition');
    window.setTimeout(() => root.classList.remove('theme-transition'), 260);
  }
  root.setAttribute('data-theme', resolved);
}

interface ThemeContextValue {
  preference: ThemePreference;
  resolved: ResolvedTheme;
  setPreference: (p: ThemePreference) => void;
  transparency: TransparencyPreference;
  setTransparency: (t: TransparencyPreference) => void;
}

const ThemeContext = createContext<ThemeContextValue>({
  preference: 'system',
  resolved: 'light',
  setPreference: () => {},
  transparency: 'auto',
  setTransparency: () => {},
});

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [preference, setPref] = useState<ThemePreference>('system');
  const [resolved, setResolved] = useState<ResolvedTheme>('light');
  const [transparency, setTransparencyState] = useState<TransparencyPreference>('auto');

  // Sync React state with what the head script already applied.
  useEffect(() => {
    const p = readPreference();
    const r = p === 'system' ? systemTheme() : p;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- one-time sync from localStorage after hydration
    setPref(p);
    setResolved(r);
    try {
      setTransparencyState(window.localStorage.getItem(TRANSPARENCY_STORAGE_KEY) === 'reduced' ? 'reduced' : 'auto');
    } catch {
      /* storage unavailable */
    }
  }, []);

  // Follow the OS setting while the preference is "system".
  useEffect(() => {
    if (preference !== 'system') return;
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const onChange = () => {
      const r = mq.matches ? 'dark' : 'light';
      setResolved(r);
      apply(r, true);
    };
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, [preference]);

  const setPreference = useCallback((p: ThemePreference) => {
    const r = p === 'system' ? systemTheme() : p;
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, p);
    } catch {
      /* storage unavailable: theme still applies for this visit */
    }
    setPref(p);
    setResolved(r);
    apply(r, true);
  }, []);

  const setTransparency = useCallback((t: TransparencyPreference) => {
    try {
      window.localStorage.setItem(TRANSPARENCY_STORAGE_KEY, t);
    } catch {
      /* storage unavailable */
    }
    const root = document.documentElement;
    if (t === 'reduced') root.setAttribute('data-transparency', 'reduced');
    else root.removeAttribute('data-transparency');
    setTransparencyState(t);
  }, []);

  return (
    <ThemeContext.Provider value={{ preference, resolved, setPreference, transparency, setTransparency }}>
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  return useContext(ThemeContext);
}
