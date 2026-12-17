import { io } from 'socket.io-client';
import type { LocationUpdatePayload } from '@novaway/shared-types';
import { apiClient } from '@/lib/apiClient';
import { REALTIME_URL } from '@/lib/endpoints';
import { getToken } from './authService';
import { watchDeviceMotion, type MotionSample } from './deviceMotion';
import { LOCATION_SETTINGS_HELP, rememberDevicePermission } from './devicePermissions';

export interface GpsTrip { id: string; vehicle_id: string; started_at: string }
export interface GpsSharingState { phase: 'connecting' | 'ready' | 'offline' | 'waiting' | 'sent' | 'stopped'; message: string; attempted: number }
export interface GpsSocket {
  connected: boolean;
  on(event: string, listener: (value?: unknown) => void): unknown;
  volatile: { emit(event: string, value: LocationUpdatePayload): unknown };
  disconnect(): unknown;
}
export function createGpsSocket(token: string): GpsSocket {
  return io(REALTIME_URL, { auth: { token }, transports: ['websocket'] });
}
export async function verifyGpsTrip(trip: GpsTrip, signal: AbortSignal): Promise<void> {
  const token = getToken();
  if (!token) throw new Error('Chưa đăng nhập.');
  const value = await apiClient.get<unknown>(`/trips/${encodeURIComponent(trip.id)}`, token, { signal: AbortSignal.any([signal, AbortSignal.timeout(15000)]) });
  if (signal.aborted || token !== getToken()) throw new Error('Phiên kiểm tra không còn hiệu lực.');
  const v = value as Record<string, unknown> | null;
  if (!v || v.id !== trip.id || v.vehicle_id !== trip.vehicle_id || v.status !== 'active' || typeof v.started_at !== 'string'
    || !Number.isFinite(Date.parse(v.started_at)) || Date.parse(v.started_at) !== Date.parse(trip.started_at)) {
    throw new Error('Chưa xác nhận được chuyến này còn hoạt động. Hãy kiểm tra lại trạng thái chuyến.');
  }
}

/** Uses volatile realtime samples, with a separate opt-in offline writer. */
export function startTripGps(options: {
  trip: GpsTrip; geo: Pick<Geolocation, 'watchPosition' | 'clearWatch'>;
  socket: GpsSocket | null; current: () => boolean;
  onMotion: (sample: MotionSample | null) => void; onState: (state: GpsSharingState) => void;
  offline?: { enabled: () => boolean; store: (payload: LocationUpdatePayload) => Promise<boolean> };
  now?: () => number; uuid?: () => string;
}): () => void {
  const { trip, socket } = options;
  const now = options.now ?? Date.now, uuid = options.uuid ?? (() => crypto.randomUUID());
  let active = true, authenticated = false, attempted = 0, lastAttempt = -Infinity;
  let releaseWatch: (() => void) | undefined;
  const eventIds = new Set<string>();
  const owns = () => active && options.current();
  const state = (phase: GpsSharingState['phase'], message: string) => {
    if (owns()) options.onState({ phase, message, attempted });
  };
  const stop = () => {
    if (!active) return;
    active = false; authenticated = false; releaseWatch?.(); socket?.disconnect(); eventIds.clear(); options.onMotion(null);
  };
  const fail = (message: string) => { state('stopped', message); stop(); };
  socket?.on('connect', () => { if (owns()) { authenticated = false; state('connecting', 'Đang xác thực kết nối vị trí…'); } });
  socket?.on('connection:ready', value => {
    if (!owns() || !socket.connected || (value as { authenticated?: unknown } | null)?.authenticated !== true) return;
    authenticated = true; state('ready', 'Kết nối sẵn sàng; đang chờ vị trí mới đủ chất lượng.');
  });
  socket?.on('disconnect', () => { if (owns()) { authenticated = false; state('offline', options.offline?.enabled() ? 'Mất kết nối. Sẽ lưu tạm các điểm GPS đủ chất lượng.' : 'Mất kết nối. Chưa bật lưu GPS ngoại tuyến.'); } });
  socket?.on('connect_error', () => { if (owns()) { authenticated = false; state('offline', options.offline?.enabled() ? 'Chưa kết nối máy chủ. Sẽ lưu tạm các điểm GPS đủ chất lượng.' : 'Chưa kết nối được máy chủ. Vị trí chưa được gửi.'); } });
  socket?.on('connection:rejected', () => { if (owns()) fail('Máy chủ từ chối phiên. Đã dừng chia sẻ; hãy kiểm tra đăng nhập.'); });
  socket?.on('location:rejected', value => {
    if (!owns() || !value || typeof value !== 'object') return;
    const v = value as Record<string, unknown>;
    if (typeof v.client_event_id !== 'string' || !eventIds.has(v.client_event_id)) return;
    fail(v.error_code === 'TRIP_NOT_ACTIVE' ? 'Chuyến đi không còn hoạt động. Đã dừng chia sẻ vị trí.' : 'Máy chủ chưa chấp nhận vị trí. Đã dừng chia sẻ; hãy kiểm tra chuyến trước khi tiếp tục.');
  });
  state('connecting', socket ? 'Đang kết nối và tìm vị trí mới…' : 'Đang tìm vị trí mới trên thiết bị…');
  releaseWatch = watchDeviceMotion(options.geo, sample => {
    if (!owns()) { stop(); return; }
    options.onMotion(sample);
    const f = sample.fix, time = now();
    if (!socket) {
      state('ready', f.accuracy <= 50 && !sample.discontinuity ? 'Đã nhận vị trí trên thiết bị; không gửi GPS lên máy chủ.' : 'Đang chờ GPS chính xác hơn; không gửi GPS lên máy chủ.');
      return;
    }
    if (sample.discontinuity || sample.speedKmh === null || !Number.isFinite(sample.speedKmh) || sample.speedKmh < 0 || sample.speedKmh > 360
      || f.accuracy > 50 || time - f.timestamp > 15000 || f.timestamp < Date.parse(trip.started_at)) {
      state('waiting', 'Chưa đủ vị trí/tốc độ tin cậy để gửi. Không thay tốc độ thiếu bằng 0.'); return;
    }
    const connected = authenticated && socket.connected && globalThis.navigator?.onLine !== false;
    if (!connected && !options.offline?.enabled()) {
      state('offline', 'Chưa có kết nối đã xác thực; vị trí này không được gửi hoặc xếp hàng.'); return;
    }
    if (time - lastAttempt < 2000) return;
    lastAttempt = time;
    const id = uuid(); eventIds.add(id); if (eventIds.size > 32) eventIds.delete(eventIds.values().next().value!);
    const payload: LocationUpdatePayload = { trip_id: trip.id, client_event_id: id, latitude: f.latitude, longitude: f.longitude, speed_kmh: sample.speedKmh, accuracy_m: f.accuracy, timestamp: new Date(f.timestamp).toISOString() };
    if (!connected && options.offline) {
      void options.offline.store(payload).then(saved => {
        if (!authenticated || !socket.connected || globalThis.navigator?.onLine === false) {
          state('offline', saved ? 'Đã lưu tạm GPS trên thiết bị. Sẽ gửi lại khi có kết nối.' : 'Chưa lưu được điểm GPS. Hãy kiểm tra hàng đợi đồng bộ ngoại tuyến.');
        }
      }).catch(() => state('offline', 'Trình duyệt chưa lưu được điểm GPS ngoại tuyến.'));
      return;
    }
    try {
      socket.volatile.emit('location:update', payload); attempted++;
      state('sent', 'Đã phát dữ liệu vị trí; việc phát không tự xác nhận máy chủ đã lưu. Theo dõi phản hồi trên bản đồ.');
    } catch { fail('Chưa phát được vị trí. Đã dừng chia sẻ; bạn có thể kiểm tra và tiếp tục.'); }
  }, code => {
    if (!owns()) return;
    if (code === 1) rememberDevicePermission('geolocation', 'denied');
    fail(code === 1 ? LOCATION_SETTINGS_HELP : 'Thiết bị chưa trả vị trí. Hãy kiểm tra dịch vụ vị trí rồi thử lại.');
  });
  // Synchronous error callbacks can stop before the cleanup handle is assigned.
  if (!active) releaseWatch();
  return stop;
}
