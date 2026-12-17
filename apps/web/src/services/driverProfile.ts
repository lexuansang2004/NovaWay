import { ApiError, apiClient } from '@/lib/apiClient';
import { getToken } from './authService';
import { vehicleAccessEnabled } from './vehicleAccess';

export interface DriverProfileStatus {
  enabled: boolean; enrolled: boolean; expires_at: string | null;
  retention_days: 30; presentation_only: true;
}

export async function driverRequest<T>(
  work: (token: string, signal: AbortSignal) => Promise<T>, signal?: AbortSignal, timeout = 15_000,
): Promise<T> {
  const token = getToken();
  if (!token || signal?.aborted) throw new Error('Phiên hiện tại không còn hiệu lực.');
  const c = new AbortController();
  const abort = () => c.abort();
  signal?.addEventListener('abort', abort, { once: true });
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const result = await Promise.race([
      work(token, c.signal),
      new Promise<never>((_, reject) => {
        const fail = () => reject(new Error('Chưa xác nhận được kết quả. Hãy tải lại trạng thái trước khi thử lại.'));
        c.signal.addEventListener('abort', fail, { once: true });
        timer = setTimeout(() => c.abort(), timeout);
      }),
    ]);
    if (c.signal.aborted || getToken() !== token) throw new Error('Phiên hiện tại không còn hiệu lực.');
    return result;
  } catch (error) {
    if (error instanceof ApiError && error.status === 429) {
      throw new ApiError(429, 'RATE_LIMITED', 'Bạn đã thử đối chiếu nhiều lần liên tiếp. Vui lòng chờ một chút rồi thử lại.', error.retryAfterSeconds ?? 60);
    }
    throw error;
  } finally {
    clearTimeout(timer); signal?.removeEventListener('abort', abort);
  }
}

export const getDriverProfile = (signal?: AbortSignal) => driverRequest(
  (token, s) => apiClient.get<DriverProfileStatus>('/driver-identity/profile', token, { signal: s }), signal,
);
export const getDriverVehicles = (signal?: AbortSignal) => driverRequest(async (token, s) => {
  const response = await apiClient.get<unknown>(vehicleAccessEnabled?'/vehicle-access/available':'/vehicles', token, { signal: s });
  const items = response && typeof response === 'object' && !Array.isArray(response)
    ? (response as { vehicles?: unknown }).vehicles : undefined;
  if (!Array.isArray(items) || !items.every(v => v && typeof v === 'object' && typeof v.id === 'string' && v.id.length > 0)) {
    throw new Error('Chưa đọc được danh sách phương tiện. Hãy thử tải lại.');
  }
  return items as { id: string }[];
}, signal);
export const enrollDriverProfile = (password: string, frames: string[], signal?: AbortSignal) => driverRequest(
  (token, s) => apiClient.post<DriverProfileStatus>('/driver-identity/profile', {
    current_password: password, consent: true, frames,
  }, token, { signal: s }), signal, 35_000,
);
export const deleteDriverProfile = (signal?: AbortSignal) => driverRequest(
  (token, s) => apiClient.delete<void>('/driver-identity/profile', token, { signal: s }), signal, 10_000,
);
