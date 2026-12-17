export interface DeviceFix { latitude: number; longitude: number; accuracy: number; timestamp: number }

export function readDeviceFix(position: GeolocationPosition, now = Date.now()): DeviceFix {
  const { latitude, longitude, accuracy } = position.coords;
  const timestamp = position.timestamp;
  if (![latitude, longitude, accuracy, timestamp].every(Number.isFinite)
    || Math.abs(latitude) > 90 || Math.abs(longitude) > 180 || accuracy < 0
    || timestamp > now + 1000 || now - timestamp > 30_000) throw new Error('Invalid device position');
  return { latitude, longitude, accuracy, timestamp };
}

const INVALID_DEVICE_FIX = 4;

export function locationErrorText(code: number): string {
  if (code === 1) return 'Chưa được cấp quyền vị trí. Hãy cho phép vị trí cho trang này rồi thử lại.';
  if (code === INVALID_DEVICE_FIX) return 'Vị trí nhận được đã cũ hoặc không hợp lệ. Hãy thử lại.';
  if (code === 3) return 'Thiết bị chưa trả vị trí. Hãy bật dịch vụ vị trí hoặc thử trên điện thoại.';
  return 'Thiết bị chưa cung cấp được vị trí. Hãy kiểm tra dịch vụ vị trí rồi thử lại.';
}

export const POSITION_HIGH: PositionOptions = { enableHighAccuracy: true, maximumAge: 0, timeout: 12_000 };
export const POSITION_STANDARD: PositionOptions = { enableHighAccuracy: false, maximumAge: 0, timeout: 18_000 };

export function locateDevice(geo: Pick<Geolocation, 'getCurrentPosition'>, onFix: (fix: DeviceFix) => void, onError: (code: number) => void) {
  let attempt = 0;
  const deadline = setTimeout(() => { if (attempt >= 0) { attempt = -1; onError(3); } }, 32_000);
  const finish = () => { attempt = -1; clearTimeout(deadline); };
  const lookup = (standard: boolean) => {
    const own = ++attempt;
    const failure = (code: number) => {
      if (attempt !== own) return;
      if (!standard && (code === 2 || code === 3 || code === INVALID_DEVICE_FIX)) { lookup(true); return; }
      finish(); onError(code);
    };
    try {
      geo.getCurrentPosition(position => {
        if (attempt !== own) return;
        let fix: DeviceFix;
        try { fix = readDeviceFix(position); } catch { failure(INVALID_DEVICE_FIX); return; }
        finish(); onFix(fix);
      }, error => failure(error.code), standard ? POSITION_STANDARD : POSITION_HIGH);
    } catch { failure(2); }
  };
  lookup(false);
  return finish;
}

export function accuracyArea(fix: DeviceFix) {
  const rad = Math.PI / 180, distance = Math.min(fix.accuracy, 20_000_000) / 6_371_008.8;
  const lat = fix.latitude * rad, lng = fix.longitude * rad;
  const ring: [number, number][] = [];
  for (let i = 0; i <= 64; i++) {
    const bearing = 2 * Math.PI * i / 64;
    const phi = Math.asin(Math.sin(lat) * Math.cos(distance) + Math.cos(lat) * Math.sin(distance) * Math.cos(bearing));
    const lambda = lng + Math.atan2(Math.sin(bearing) * Math.sin(distance) * Math.cos(lat), Math.cos(distance) - Math.sin(lat) * Math.sin(phi));
    ring.push([lambda / rad, phi / rad]);
  }
  ring[64] = ring[0];
  return { type: 'Feature' as const, properties: {}, geometry: { type: 'Polygon' as const, coordinates: [ring] } };
}
