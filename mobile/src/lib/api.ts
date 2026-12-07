/**
 * Client for the FinMind backend. The app only ever holds the user's own
 * sign-in tokens; no API keys live in the app.
 */
import Constants from 'expo-constants';
import { Platform } from 'react-native';

import { getItem, removeItem, setItem } from './storage';

const ACCESS = 'finmind_access';
const REFRESH = 'finmind_refresh';

/**
 * Where the backend is. EXPO_PUBLIC_API_URL wins; otherwise, during development
 * the backend is assumed to run on port 8000 of the computer serving the app,
 * so a phone on the same Wi-Fi reaches it through that computer's address.
 */
function resolveBaseUrl(): string {
  const fromEnv = process.env.EXPO_PUBLIC_API_URL;
  if (fromEnv) return fromEnv.replace(/\/$/, '');
  if (Platform.OS === 'web' && typeof window !== 'undefined') return `http://${window.location.hostname}:8000`;
  const host = Constants.expoConfig?.hostUri?.split(':')[0];
  if (host) return `http://${host}:8000`;
  return Platform.OS === 'android' ? 'http://10.0.2.2:8000' : 'http://localhost:8000';
}

export const API_URL = resolveBaseUrl();

export class ApiError extends Error {
  constructor(public status: number, message: string) {
    super(message);
    this.name = 'ApiError';
  }
}

let accessToken: string | null = null;
let onSignedOut: (() => void) | null = null;
let refreshing: Promise<boolean> | null = null;

export function setSignedOutHandler(fn: () => void) {
  onSignedOut = fn;
}

export async function loadSession(): Promise<boolean> {
  accessToken = await getItem(ACCESS);
  return !!accessToken;
}

export async function saveSession(access: string, refresh: string) {
  accessToken = access;
  await setItem(ACCESS, access);
  await setItem(REFRESH, refresh);
}

export async function clearSession() {
  accessToken = null;
  await removeItem(ACCESS);
  await removeItem(REFRESH);
}

function detailOf(data: unknown, fallback: string): string {
  if (data && typeof data === 'object' && 'detail' in data) {
    const d = (data as { detail: unknown }).detail;
    if (typeof d === 'string') return d;
    if (Array.isArray(d)) {
      return d
        .map((x) => (x && typeof x === 'object' && 'msg' in x ? String((x as { msg: unknown }).msg) : String(x)))
        .join('; ')
        .replace(/^Value error, /, '');
    }
  }
  return typeof data === 'string' && data ? data : fallback;
}

async function tryRefresh(): Promise<boolean> {
  const refresh = await getItem(REFRESH);
  if (!refresh) return false;
  try {
    const res = await fetch(`${API_URL}/auth/refresh`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ refresh_token: refresh }),
    });
    if (!res.ok) return false;
    const t = (await res.json()) as { access_token: string; refresh_token: string };
    await saveSession(t.access_token, t.refresh_token);
    return true;
  } catch {
    return false;
  }
}

async function request<T>(method: string, path: string, body?: unknown, retried = false): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${API_URL}${path}`, {
      method,
      headers: {
        ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
        ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
      },
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new ApiError(
      0,
      __DEV__
        ? `Can't reach FinMind at ${API_URL}. Check that the server is running and your phone is on the same Wi-Fi.`
        : "Can't reach FinMind. Check your internet connection and try again.",
    );
  }

  if (res.status === 401 && accessToken && !retried && !path.startsWith('/auth/')) {
    refreshing ??= tryRefresh().finally(() => {
      refreshing = null;
    });
    if (await refreshing) return request<T>(method, path, body, true);
    await clearSession();
    onSignedOut?.();
    throw new ApiError(401, 'Your session has ended. Please sign in again.');
  }

  const isJson = res.headers.get('content-type')?.includes('application/json');
  const data: unknown = res.status === 204 ? null : isJson ? await res.json() : await res.text();
  if (!res.ok) throw new ApiError(res.status, detailOf(data, `Request failed (${res.status}).`));
  return data as T;
}

export const api = {
  get: <T>(path: string) => request<T>('GET', path),
  post: <T>(path: string, body: unknown = {}) => request<T>('POST', path, body),
  put: <T>(path: string, body: unknown) => request<T>('PUT', path, body),
  del: <T>(path: string) => request<T>('DELETE', path),
};

export function errorText(err: unknown): string {
  return err instanceof Error ? err.message : 'Something went wrong. Please try again.';
}
