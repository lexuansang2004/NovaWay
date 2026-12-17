import { apiClient } from '@/lib/apiClient';
import { getToken } from '@/services/authService';

export type TripStatus = 'active' | 'ended';

export interface Trip {
  id: string;
  vehicle_id: string;
  status: TripStatus;
  started_at: string;
  ended_at: string | null;
  distance_km: number;
  duration_minutes: number;
  mismatch_warning_count: number;
}

function requireToken(): string {
  const token = getToken();
  if (!token) {
    throw new Error('Chưa đăng nhập.');
  }
  return token;
}

// docs/API_CONTRACT.md §5 GET /trips — no vehicleId fetches every trip of
// the current user, matching AnalyticsPage's client-side type filter
// (vehicle type isn't queryable server-side; only a specific vehicle_id is).
export async function listTrips(vehicleId?: string, control: { signal?: AbortSignal } = {}): Promise<Trip[]> {
  const query = vehicleId ? `?vehicle_id=${encodeURIComponent(vehicleId)}` : '';
  const { trips } = await apiClient.get<{ trips: Trip[] }>(`/trips${query}`, requireToken(), control);
  return trips;
}

export class StaleTripEndError extends Error {
  constructor() { super('Trip action no longer belongs to the current session.'); }
}
export interface EndedTrip { id: string; status: 'ended'; ended_at: string; reconciled: boolean }
export const TRIP_END_TIMEOUT_MS = 15000;
function ended(value: unknown, id: string): value is EndedTrip {
  if (!value || typeof value !== 'object') return false;
  const v = value as Record<string, unknown>;
  return v.id === id && v.status === 'ended' && typeof v.ended_at === 'string' && Number.isFinite(Date.parse(v.ended_at));
}

/** An interrupted POST may already have committed. Reconcile that exact trip. */
export async function endExistingTrip(id: string, signal?: AbortSignal): Promise<EndedTrip> {
  const token = requireToken();
  const checkCurrent = () => { if (getToken() !== token || signal?.aborted) throw new StaleTripEndError(); };
  const bounded = () => AbortSignal.any([AbortSignal.timeout(TRIP_END_TIMEOUT_MS), ...(signal ? [signal] : [])]);
  checkCurrent();
  try {
    const result = await apiClient.post<unknown>(`/trips/${encodeURIComponent(id)}/end`, undefined, token, { signal: bounded() });
    checkCurrent();
    if (ended(result, id)) return { id, status: 'ended', ended_at: result.ended_at, reconciled: false };
  } catch (error) {
    checkCurrent();
    if (error instanceof StaleTripEndError) throw error;
  }
  checkCurrent();
  let detail: unknown;
  try { detail = await apiClient.get<unknown>(`/trips/${encodeURIComponent(id)}`, token, { signal: bounded() }); }
  catch { checkCurrent(); throw new Error('Chưa xác nhận được chuyến đi đã kết thúc. Hãy kiểm tra lại trạng thái trước khi thử lại.'); }
  checkCurrent();
  if (ended(detail, id)) return { id, status: 'ended', ended_at: detail.ended_at, reconciled: true };
  if (detail && typeof detail === 'object' && (detail as Record<string, unknown>).id === id && (detail as Record<string, unknown>).status === 'active') {
    throw new Error('Chuyến đi vẫn đang hoạt động. Bạn có thể xác nhận kết thúc để thử lại.');
  }
  throw new Error('Chưa xác nhận được chuyến đi đã kết thúc. Hãy kiểm tra lại trạng thái trước khi thử lại.');
}
