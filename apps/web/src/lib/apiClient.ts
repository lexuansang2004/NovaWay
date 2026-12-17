import { API_BASE_URL } from './endpoints';

// Matches docs/API_CONTRACT.md §8 error body shape.
export class ApiError extends Error {
  readonly status: number;
  readonly errorCode: string;
  readonly retryAfterSeconds?: number;

  constructor(status: number, errorCode: string, message: string, retryAfterSeconds?: number) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.errorCode = errorCode;
    this.retryAfterSeconds = retryAfterSeconds;
  }
}

interface ErrorBody {
  error_code?: string;
  message?: string;
}

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const response = await fetch(`${API_BASE_URL}${path}`, {
    ...options,
    headers: { 'Content-Type': 'application/json', ...options.headers },
  });

  if (!response.ok) {
    const body: ErrorBody | null = await response.json().catch(() => null);
    const retryHeader = response.headers.get('Retry-After');
    const retrySeconds = retryHeader && /^\d+$/.test(retryHeader.trim()) ? Number(retryHeader)
      : retryHeader ? Math.ceil((Date.parse(retryHeader) - Date.now()) / 1000) : NaN;
    throw new ApiError(
      response.status,
      body?.error_code ?? 'UNKNOWN_ERROR',
      body?.message ?? 'Đã xảy ra lỗi. Vui lòng thử lại.',
      response.status === 429 ? (Number.isFinite(retrySeconds) && retrySeconds > 0 ? Math.min(3600, retrySeconds) : 60) : undefined,
    );
  }

  if (response.status === 204) {
    return undefined as T;
  }

  return (await response.json()) as T;
}

function authHeader(token?: string): HeadersInit {
  return token ? { Authorization: `Bearer ${token}` } : {};
}

// Only what a caller may legitimately need to control per request. There is
// deliberately no client-wide timeout here: WEB-01 puts a 15s limit on the
// session check alone (docs/web/WEB_ACCOUNT_RWD_SPEC.md WEB-D08), not on every
// business API call.
interface RequestControl {
  signal?: AbortSignal;
}

export const apiClient = {
  put: <T>(path: string, body: unknown, token?: string, control: RequestControl = {}) =>
    request<T>(path, { method: 'PUT', body: JSON.stringify(body), headers: authHeader(token), signal: control.signal }),
  get: <T>(path: string, token?: string, control: RequestControl = {}) =>
    request<T>(path, { method: 'GET', headers: authHeader(token), signal: control.signal }),
  post: <T>(path: string, body?: unknown, token?: string, control: RequestControl = {}) =>
    request<T>(path, {
      method: 'POST',
      body: body !== undefined ? JSON.stringify(body) : undefined,
      headers: authHeader(token),
      signal: control.signal,
    }),
  patch: <T>(path: string, body?: unknown, token?: string) =>
    request<T>(path, {
      method: 'PATCH',
      body: body !== undefined ? JSON.stringify(body) : undefined,
      headers: authHeader(token),
    }),
  delete: <T>(path: string, token?: string, control: RequestControl = {}) =>
    request<T>(path, { method: 'DELETE', headers: authHeader(token), signal: control.signal }),
};
