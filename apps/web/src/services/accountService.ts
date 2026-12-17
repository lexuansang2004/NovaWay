import { ApiError, apiClient } from '@/lib/apiClient';
import { driverRequest as authenticatedRequest } from './driverProfile';

let passwordChangedNotice = false;
export const markPasswordChanged = () => { passwordChangedNotice = true; };
export const hasPasswordChangedNotice = () => passwordChangedNotice;
export const clearPasswordChangedNotice = () => { passwordChangedNotice = false; };

export class UncertainAccountChangeError extends Error {
  constructor() { super('Chưa xác nhận được kết quả. Hãy về đăng nhập để kiểm tra; không gửi lại yêu cầu tự động.'); }
}
export function validNewPassword(value: string): boolean {
  return [...value].length >= 8 && new TextEncoder().encode(value).length <= 72;
}
export async function registerAccount(email: string, password: string, signal?: AbortSignal): Promise<void> {
  if (!validNewPassword(password) || signal?.aborted) throw new Error('Mật khẩu chưa hợp lệ hoặc thao tác đã dừng.');
  const c = new AbortController(); let timer: ReturnType<typeof setTimeout> | undefined;
  let abort: (() => void) | undefined;
  try {
    const result = await Promise.race([
      apiClient.post<unknown>('/auth/register', { email, password }, undefined, { signal: c.signal }),
      new Promise<never>((_, reject) => {
        abort = () => { c.abort(); reject(new UncertainAccountChangeError()); };
        signal?.addEventListener('abort', abort, { once: true }); timer = setTimeout(abort, 15000);
      }),
    ]);
    if (signal?.aborted || !result || typeof result !== 'object') throw new UncertainAccountChangeError();
    const v = result as Record<string, unknown>;
    if (typeof v.id !== 'string' || v.email !== email || typeof v.created_at !== 'string' || !Number.isFinite(Date.parse(v.created_at))) throw new UncertainAccountChangeError();
  } catch (e) {
    if (e instanceof ApiError && [400, 409, 429].includes(e.status)) throw e;
    throw new UncertainAccountChangeError();
  } finally { clearTimeout(timer); if (abort) signal?.removeEventListener('abort', abort); }
}
export async function changeAccountPassword(current: string, next: string, signal?: AbortSignal): Promise<void> {
  if (!validNewPassword(next)) throw new Error('Mật khẩu mới chưa hợp lệ.');
  try {
    const result = await authenticatedRequest((token, s) => apiClient.post<unknown>('/auth/password', { current_password: current, new_password: next }, token, { signal: s }), signal);
    if (result !== undefined) throw new UncertainAccountChangeError();
  } catch (e) {
    if (e instanceof ApiError && [400, 401, 403, 409, 429].includes(e.status)) throw e;
    throw new UncertainAccountChangeError();
  }
}
