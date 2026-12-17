import { ApiError, apiClient } from '@/lib/apiClient';
import { getToken } from './authService';
import { driverRequest } from './driverProfile';

export interface LocalStartedTrip { id: string; vehicle_id: string; status: 'active' | 'ended'; started_at: string }
export class UncertainLocalStartError extends Error {
  constructor() { super('Chưa xác nhận được yêu cầu bắt đầu. Hãy kiểm tra lại yêu cầu; không gửi chuyến mới.'); }
}
export class StaleDriverStartError extends Error {}
function readTrip(value: unknown, id: string, vehicle: string): LocalStartedTrip | null {
  if (!value || typeof value !== 'object') return null;
  const v = value as Record<string, unknown>;
  return v.id === id && v.vehicle_id === vehicle && (v.status === 'active' || v.status === 'ended')
    && typeof v.started_at === 'string' && Number.isFinite(Date.parse(v.started_at)) ? v as unknown as LocalStartedTrip : null;
}
export async function reconcileLocalStart(id: string, vehicle: string, signal?: AbortSignal): Promise<LocalStartedTrip> {
  const value = await driverRequest((t, s) => apiClient.get<unknown>(`/trips/${encodeURIComponent(id)}`, t, { signal: s }), signal);
  const trip = readTrip(value, id, vehicle); if (!trip) throw new UncertainLocalStartError(); return trip;
}
export async function startLocalTrip(id: string, vehicle: string, frames: string[], signal?: AbortSignal): Promise<LocalStartedTrip> {
  const token = getToken();
  const current = () => { if (!token || getToken() !== token || signal?.aborted) throw new StaleDriverStartError(); };
  current();
  try {
    const value = await driverRequest((t, s) => apiClient.post<unknown>('/driver-identity/trips/start', {
      request_id: id, vehicle_id: vehicle, frames, consent: true, presentation_consent: true,
    }, t, { signal: s }), signal, 35_000);
    current(); const trip = readTrip(value, id, vehicle);
    if (trip && (value as { presentation_only?: unknown }).presentation_only === true) return trip;
  } catch (error) {
    current();
    // These authenticated application rejections occur before a committed start.
    if (error instanceof ApiError && [400, 401, 403, 409, 429].includes(error.status) && error.errorCode !== 'UNKNOWN_ERROR') throw error;
  }
  current();
  try { const trip = await reconcileLocalStart(id, vehicle, signal); current(); return trip; }
  catch { current(); throw new UncertainLocalStartError(); }
}
