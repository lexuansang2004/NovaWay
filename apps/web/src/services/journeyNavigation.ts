import { ApiError, apiClient } from '@/lib/apiClient';
import { getToken } from './authService';
import type { DeviceFix } from './deviceLocation';
import type { LatLng } from '@/components/map/TripMap';
import type { HereRouteSpeed } from '@novaway/shared-types';
export interface NavStep { offset: number; action: string; direction: string; instruction: string }
export interface NavRoute {
  id: string; distance_m: number; duration_seconds: number; polyline: LatLng[]; steps: NavStep[];
  here_speed_limits?: HereRouteSpeed[];
}
export interface NavPlace { id: string; label: string; position: { lat: number; lng: number } }
export interface NavPlan { provider: 'here'; transport_mode: 'car' | 'scooter'; traffic_used: false; routes: NavRoute[] }
export const navigationEnabled = import.meta.env.VITE_LOCAL_NAVIGATION_ENABLED === 'true';
const finite = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
export const navPointValid = (p: unknown): p is { lat: number; lng: number } => !!p && typeof p === 'object' && finite((p as NavPlace['position']).lat) && finite((p as NavPlace['position']).lng) && Math.abs((p as NavPlace['position']).lat) <= 90 && Math.abs((p as NavPlace['position']).lng) <= 180;
export function validNavPlan(v: unknown): v is NavPlan {
  if (!v || typeof v !== 'object') return false;
  const p = v as NavPlan;
  return p.provider === 'here' && p.traffic_used === false && ['car', 'scooter'].includes(p.transport_mode) && Array.isArray(p.routes) && p.routes.length > 0 && p.routes.length <= 3 && p.routes.every(r =>
    typeof r.id === 'string' && r.id.length > 0 && finite(r.distance_m) && r.distance_m >= 0 && r.distance_m <= 1000000 && finite(r.duration_seconds) && r.duration_seconds >= 0 && r.duration_seconds <= 604800 &&
    Array.isArray(r.polyline) && r.polyline.length >= 2 && r.polyline.length <= 20000 && r.polyline.every(c => Array.isArray(c) && c.length === 2 && navPointValid({ lat: c[0], lng: c[1] })) &&
    Array.isArray(r.steps) && r.steps.length > 0 && r.steps.length <= 2000 && r.steps.every((s, i) => Number.isInteger(s.offset) && s.offset >= 0 && s.offset < r.polyline.length && (i === 0 || s.offset >= r.steps[i - 1].offset) && typeof s.action === 'string' && typeof s.direction === 'string' && typeof s.instruction === 'string' && s.instruction.length <= 400));
}
export function usableOrigin(fix: DeviceFix | null, now = Date.now(), accuracy = 150, age = 30000): fix is DeviceFix {
  return !!fix && navPointValid({ lat: fix.latitude, lng: fix.longitude }) && finite(fix.accuracy) && fix.accuracy >= 0 && fix.accuracy <= accuracy && finite(fix.timestamp) && now - fix.timestamp <= age && fix.timestamp <= now + 1000;
}
export function preferredNavigationFix(watch: DeviceFix | null, manual: DeviceFix | null, now: number): DeviceFix | null {
  const watchUsable = usableOrigin(watch, now);
  const manualUsable = usableOrigin(manual, now);
  if (watchUsable !== manualUsable) return watchUsable ? watch : manual;
  return watch && (!manual || watch.timestamp >= manual.timestamp) ? watch : manual;
}

// A search ranking context is separate from route origin and guidance accuracy gates.
export const usableSearchContext = (fix: DeviceFix | null, now = Date.now()) => usableOrigin(fix, now, 5000, 300000);
export const navigationBudgetMessage = 'Bản chạy thử đã chạm trần yêu cầu HERE để tránh phát sinh phí. Chờ không tự khôi phục trần này. Bạn vẫn có thể xem vị trí và thử giọng chỉ đường.';
export const isNavigationBudgetError = (error: unknown) => error instanceof ApiError && error.status === 429 && error.errorCode === 'NAV_BUDGET_EXHAUSTED';
export function navigationError(error: unknown) {
  if (error instanceof ApiError) {
    if (isNavigationBudgetError(error)) return navigationBudgetMessage;
    if (error.status === 503 && error.errorCode === 'NAV_INSTRUCTIONS_UNAVAILABLE') return 'Chưa nhận được chỉ dẫn tiếng Việt cho tuyến này. Vui lòng thử lại sau.';
    if (error.status === 429) return 'Dịch vụ chỉ đường đang giới hạn tần suất yêu cầu. Hãy thử lại sau; ứng dụng không tự gửi lại.';
    if (error.status === 401) return 'Phiên đăng nhập đã hết hạn. Hãy đăng nhập lại.';
    if (error.status === 403 || error.status === 404 || error.status === 409) return 'Chuyến đi hoặc quyền dùng xe đã thay đổi. Hãy kiểm tra lại chuyến hiện tại.';
    if (error.status === 422) return 'Chưa tìm thấy tuyến phù hợp với phương tiện. Hãy chọn điểm đến khác.';
    if (error.errorCode === 'NAV_ORIGIN_STALE') return 'Máy chủ vẫn chưa chấp nhận thời điểm của vị trí xuất phát. Hãy kiểm tra ngày giờ tự động trên iPhone và máy chạy NovaWay rồi thử lại.';
  }
  return 'Chưa kết nối được dịch vụ chỉ đường. Hãy kiểm tra kết nối rồi thử lại.';
}
async function request<T>(path: string, body: unknown, signal: AbortSignal): Promise<T> {
  const token = getToken(); if (!token || signal.aborted) throw Error('Expired session');
  const s = AbortSignal.any([signal, AbortSignal.timeout(20000)]);
  const result = body === undefined ? await apiClient.get<T>(path, token, { signal: s }) : await apiClient.post<T>(path, body, token, { signal: s });
  if (s.aborted || getToken() !== token) throw Error('Expired session'); return result;
}
export const navigationStatus = (signal: AbortSignal) => request<{ enabled: boolean; provider: string | null }>('/navigation/status', undefined, signal);
export async function findDestinations(trip: string, query: string, signal: AbortSignal, fix: DeviceFix | null = null): Promise<NavPlace[]> {
  const result = await request<{ items: NavPlace[] }>('/navigation/destinations', { trip_id: trip, query: query.trim(), ...(usableSearchContext(fix) && fix ? { at: { lat: fix.latitude, lng: fix.longitude } } : {}) }, signal);
  if (!Array.isArray(result.items) || result.items.length > 5 || result.items.some(v => !v || typeof v.id !== 'string' || typeof v.label !== 'string' || v.label.length > 400 || !navPointValid(v.position))) throw Error('Invalid places');
  return result.items;
}
export async function calculateNavigation(trip: string, fix: DeviceFix, destination: NavPlace, signal: AbortSignal): Promise<NavPlan> {
  const result = await request<unknown>('/navigation/routes', { trip_id: trip, origin: { lat: fix.latitude, lng: fix.longitude }, destination: destination.position, origin_accuracy_m: fix.accuracy, origin_timestamp: new Date(fix.timestamp).toISOString() }, signal);
  if (!validNavPlan(result)) throw Error('Invalid route'); return result;
}
