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
    // A 401 from the sign-in endpoints means a wrong password or code, not an
    // expired session, so it must not sign the user out.
    if (response.status === 401 && !/\/auth\//.test(new URL(response.url).pathname)) {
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
    const isPublicAuth = endpoint.startsWith('/auth/register') || endpoint.startsWith('/auth/login') || endpoint.startsWith('/auth/otp/') || endpoint.startsWith('/auth/password/');
    const response = await fetch(`${BASE_URL}${endpoint}`, {
      method: 'GET',
      headers: api.getHeaders(true, isPublicAuth),
    });
    return handleResponse<T>(response);
  },

  post: async <T>(
    endpoint: string,
    body?: unknown,
    isFormData: boolean = false,
  ): Promise<T> => {
    const isPublicAuth = endpoint.startsWith('/auth/register') || endpoint.startsWith('/auth/login') || endpoint.startsWith('/auth/otp/') || endpoint.startsWith('/auth/password/');
    const response = await fetch(`${BASE_URL}${endpoint}`, {
      method: 'POST',
      headers: api.getHeaders(!isFormData, isPublicAuth),
      body: isFormData ? (body as FormData) : JSON.stringify(body ?? {}),
    });
    return handleResponse<T>(response);
  },

  put: async <T>(endpoint: string, body?: unknown): Promise<T> => {
    const response = await fetch(`${BASE_URL}${endpoint}`, {
      method: 'PUT',
      headers: api.getHeaders(),
      body: JSON.stringify(body ?? {}),
    });
    return handleResponse<T>(response);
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
    const response = await fetch(`${BASE_URL}${endpoint}`, {
      method: 'DELETE',
      headers: api.getHeaders(),
    });
    return handleResponse<T>(response);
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
