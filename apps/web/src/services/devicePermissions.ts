export type DevicePermission = 'camera' | 'geolocation';
export type DevicePermissionState = PermissionState | 'unknown';

const key = (name: DevicePermission) => 'novaway.device-permission.v1:' + name;
export const CAMERA_SETTINGS_HELP = 'Camera bị chặn. Trên iPhone, tìm NovaWay trong Cài đặt rồi bật Camera. Nếu dùng trình duyệt, mở quyền của trang NovaWay và cho phép Camera.';
export const LOCATION_SETTINGS_HELP = 'Vị trí bị chặn. Trên iPhone, mở Cài đặt → Quyền riêng tư & Bảo mật → Dịch vụ định vị → NovaWay. Nếu dùng trình duyệt, mở quyền vị trí của trang NovaWay.';

export function rememberDevicePermission(name: DevicePermission, state: PermissionState) {
  try { localStorage.setItem(key(name), state); } catch { /* Browser decides even when storage is unavailable. */ }
}

export function lastDevicePermission(name: DevicePermission): PermissionState | null {
  try {
    const state = localStorage.getItem(key(name));
    return state === 'granted' || state === 'denied' || state === 'prompt' ? state : null;
  } catch { return null; }
}

async function query(name: DevicePermission): Promise<PermissionStatus | null> {
  try { return await navigator.permissions.query({ name: name as PermissionName }); }
  catch { return null; }
}

function record(name: DevicePermission, status: PermissionStatus | null): DevicePermissionState {
  const state = status?.state;
  if (state !== 'granted' && state !== 'denied' && state !== 'prompt') return 'unknown';
  rememberDevicePermission(name, state);
  return state;
}

export async function devicePermission(name: DevicePermission): Promise<DevicePermissionState> {
  return record(name, await query(name));
}

export function observeDevicePermission(name: DevicePermission, onState: (state: DevicePermissionState) => void): () => void {
  let current: PermissionStatus | null = null;
  let revision = 0;
  let active = true;
  const changed = () => onState(record(name, current));
  const refresh = async () => {
    const own = ++revision;
    const next = await query(name);
    if (!active || own !== revision) return;
    current?.removeEventListener?.('change', changed);
    current = next;
    current?.addEventListener?.('change', changed);
    changed();
  };
  const visible = () => { if (!document.hidden) void refresh(); };
  window.addEventListener('focus', visible);
  document.addEventListener('visibilitychange', visible);
  void refresh();
  return () => {
    active = false;
    current?.removeEventListener?.('change', changed);
    window.removeEventListener('focus', visible);
    document.removeEventListener('visibilitychange', visible);
  };
}

export function observeDevicePermissionLoss(name: DevicePermission, onLoss: () => void): () => void {
  let wasGranted = false;
  return observeDevicePermission(name, state => {
    if (state === 'denied' || (state === 'prompt' && wasGranted)) onLoss();
    if (state !== 'unknown') wasGranted = state === 'granted';
  });
}

export class DeviceCameraDenied extends Error {
  constructor() { super(CAMERA_SETTINGS_HELP); }
}

export async function openDeviceCamera(constraints: MediaStreamConstraints, current = () => true): Promise<MediaStream> {
  if (await devicePermission('camera') === 'denied') throw new DeviceCameraDenied();
  if (!current()) throw new DOMException('Camera request cancelled', 'AbortError');
  try {
    const stream = await navigator.mediaDevices.getUserMedia(constraints);
    rememberDevicePermission('camera', 'granted');
    if (current()) return stream;
    stream.getTracks().forEach(track => track.stop());
    throw new DOMException('Camera request cancelled', 'AbortError');
  } catch (error) {
    if (error instanceof DOMException && (error.name === 'NotAllowedError' || error.name === 'SecurityError')) {
      rememberDevicePermission('camera', 'denied');
      throw new DeviceCameraDenied();
    }
    throw error;
  }
}
