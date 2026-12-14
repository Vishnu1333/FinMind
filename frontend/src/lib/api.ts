const BASE_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000';

export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

/** Session-expiry message rendered by pages when a 401 redirects to login. */
export const SESSION_EXPIRED_MSG =
  'Your session has expired. Please sign in again.';

let onUnauthorized: (() => void) | null = null;
/** Register the global handler invoked on any 401 (used by the auth context). */
export function setUnauthorizedHandler(fn: () => void) {
  onUnauthorized = fn;
}

async function handleResponse<T>(response: Response): Promise<T> {
  const isJson = response.headers.get('content-type')?.includes('application/json');
  // 204 No Content (deletes) has no body even when a JSON content type is sent.
  const raw = response.status === 204 ? '' : await response.text();
  const data = isJson && raw ? JSON.parse(raw) : raw;

  if (!response.ok) {
    // A 401 from a password or code check is a wrong answer, not an expired
    // session, so it must not sign the user out.
    if (response.status === 401 && !isCredentialCheck(new URL(response.url).pathname)) {
      api.clearToken();
      onUnauthorized?.();
    }
    let detail: string;
    if (typeof data === 'object' && data !== null && 'detail' in data) {
      const rawDetail = (data as Record<string, unknown>).detail;
      if (typeof rawDetail === 'string') {
        detail = rawDetail;
      } else if (Array.isArray(rawDetail)) {
        detail = rawDetail
          .map((item: unknown) =>
            typeof item === 'object' && item !== null && 'msg' in item
              ? String((item as { msg: unknown }).msg)
              : String(item),
          )
          .join('; ');
      } else {
        detail = JSON.stringify(rawDetail);
      }
    } else {
      detail = typeof data === 'string' && data ? data : response.statusText || 'Request failed';
    }
    throw new ApiError(response.status, detail);
  }

  return data as T;
}

/**
 * multipart upload with real byte progress (fetch cannot report upload
 * progress). Errors are raised as ApiError with the server's detail message.
 */
export function uploadWithProgress<T>(
  endpoint: string,
  form: FormData,
  onProgress: (fraction: number) => void,
): Promise<T> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', `${BASE_URL}${endpoint}`);
    const token = typeof window !== 'undefined' ? window.localStorage.getItem('finmind_token') : null;
    if (token) xhr.setRequestHeader('Authorization', `Bearer ${token}`);
    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable) onProgress(e.loaded / e.total);
    };
    xhr.upload.onload = () => onProgress(1);
    xhr.onload = () => {
      let data: unknown = xhr.responseText;
      try {
        data = JSON.parse(xhr.responseText);
      } catch {
        /* non-JSON body */
      }
      if (xhr.status >= 200 && xhr.status < 300) {
        resolve(data as T);
        return;
      }
      const detail =
        data && typeof data === 'object' && 'detail' in data
          ? String((data as { detail: unknown }).detail)
          : xhr.statusText || 'Upload failed';
      reject(new ApiError(xhr.status, detail));
    };
    xhr.onerror = () => reject(new ApiError(0, 'Network error during upload'));
    xhr.send(form);
  });
}

const REFRESH_KEY = 'finmind_refresh';

/** Sign-in endpoints never carry a (possibly stale) token. */
function isPublicAuthEndpoint(endpoint: string): boolean {
  return ['/auth/register', '/auth/login', '/auth/otp/', '/auth/password/', '/auth/refresh'].some((p) => endpoint.startsWith(p));
}

/**
 * A 401 from these means "wrong password or code", not an expired sign-in:
 * never renew or sign out on them.
 */
function isCredentialCheck(endpoint: string): boolean {
  return isPublicAuthEndpoint(endpoint) || endpoint.startsWith('/auth/delete-account');
}

/** Keep the refresh token that comes with any sign-in reply. */
function rememberTokens(data: unknown) {
  if (typeof window === 'undefined' || !data || typeof data !== 'object') return;
  const t = data as { access_token?: unknown; refresh_token?: unknown };
  if (typeof t.refresh_token === 'string') window.localStorage.setItem(REFRESH_KEY, t.refresh_token);
}

/**
 * Sign-ins last 15 minutes; the refresh token (7 days) renews them. Several
 * requests that fail together share one renewal. Resolves false when there is
 * nothing to renew with or the server refuses, and the user must sign in again.
 */
let renewing: Promise<boolean> | null = null;
function renewSignIn(): Promise<boolean> {
  if (renewing) return renewing;
  renewing = (async () => {
    const refresh = typeof window !== 'undefined' ? window.localStorage.getItem(REFRESH_KEY) : null;
    if (!refresh) return false;
    try {
      const r = await fetch(`${BASE_URL}/auth/refresh`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ refresh_token: refresh }),
      });
      if (!r.ok) return false;
      const data = (await r.json()) as { access_token?: string; refresh_token?: string };
      if (!data.access_token) return false;
      api.setToken(data.access_token);
      rememberTokens(data);
      return true;
    } catch {
      return false;
    }
  })().finally(() => {
    // let the next expiry renew again
    setTimeout(() => {
      renewing = null;
    }, 0);
  });
  return renewing;
}

/** fetch with the current sign-in; on 401, renew once and retry. */
async function send<T>(endpoint: string, init: RequestInit, isPublicAuth: boolean, json = true): Promise<T> {
  const go = () =>
    fetch(`${BASE_URL}${endpoint}`, { ...init, headers: api.getHeaders(json, isPublicAuth) });
  let response = await go();
  if (response.status === 401 && !isCredentialCheck(endpoint) && (await renewSignIn())) {
    response = await go();
  }
  const data = await handleResponse<T>(response);
  if (isPublicAuthEndpoint(endpoint)) rememberTokens(data);
  return data;
}

export const api = {
  getToken: () => {
    if (typeof window !== 'undefined') {
      return window.localStorage.getItem('finmind_token');
    }
    return null;
  },

  setToken: (token: string) => {
    if (typeof window !== 'undefined') {
      window.localStorage.setItem('finmind_token', token);
    }
  },

  clearToken: () => {
    if (typeof window !== 'undefined') {
      window.localStorage.removeItem('finmind_token');
      window.localStorage.removeItem(REFRESH_KEY);
    }
  },

  getHeaders: (json = true, isPublicAuth = false): Record<string, string> => {
    const headers: Record<string, string> = {};
    if (json) headers['Content-Type'] = 'application/json';
    if (!isPublicAuth) {
      const token = api.getToken();
      if (token) headers['Authorization'] = `Bearer ${token}`;
    }
    return headers;
  },

  get: async <T>(endpoint: string): Promise<T> => {
    return send<T>(endpoint, { method: 'GET' }, isPublicAuthEndpoint(endpoint));
  },

  post: async <T>(
    endpoint: string,
    body?: unknown,
    isFormData: boolean = false,
  ): Promise<T> => {
    return send<T>(
      endpoint,
      { method: 'POST', body: isFormData ? (body as FormData) : JSON.stringify(body ?? {}) },
      isPublicAuthEndpoint(endpoint),
      !isFormData,
    );
  },

  put: async <T>(endpoint: string, body?: unknown): Promise<T> => {
    return send<T>(endpoint, { method: 'PUT', body: JSON.stringify(body ?? {}) }, false);
  },

  /** Download an authenticated file (e.g. a CSV statement) and save it in the browser. */
  download: async (endpoint: string, fallbackName: string): Promise<void> => {
    const response = await fetch(`${BASE_URL}${endpoint}`, { headers: api.getHeaders(false) });
    if (!response.ok) await handleResponse(response);
    const blob = await response.blob();
    const match = /filename="([^"]+)"/.exec(response.headers.get('content-disposition') || '');
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = match?.[1] || fallbackName;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  },

  delete: async <T>(endpoint: string): Promise<T> => {
    return send<T>(endpoint, { method: 'DELETE' }, false);
  },
};

/** Human-friendly message for API errors shown in the UI. */
export function apiErrorMessage(err: unknown, context: string): string {
  if (typeof err === 'string') {
    const lower = err.toLowerCase();
    if (
      err === SESSION_EXPIRED_MSG ||
      lower.includes('credential') ||
      lower.includes('unauthorized') ||
      lower.includes('expired') ||
      lower.includes('token')
    ) {
      return SESSION_EXPIRED_MSG;
    }
    if (
      lower.includes('unreachable') ||
      lower.includes('failed to fetch') ||
      lower.includes('networkerror') ||
      lower.includes('connection')
    ) {
      return `Unable to load ${context}. The service is unreachable — check that the FinMind API is running, then try again.`;
    }
    return err || `Unable to load ${context}.`;
  }
  if (err instanceof ApiError) {
    if (err.status === 0 || err.status >= 500) {
      return `Unable to load ${context}. The service is unreachable — check that the FinMind API is running, then try again.`;
    }
    if (err.status === 401) return SESSION_EXPIRED_MSG;
    return err.message || `Unable to load ${context}.`;
  }
  return `Unable to load ${context}. Check your connection and try again.`;
}
