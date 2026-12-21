import { POSITION_HIGH, POSITION_STANDARD, readDeviceFix, type DeviceFix } from './deviceLocation';

/** Browser travel direction only; no angular accuracy or sensor identity is supplied. */
export interface MotionHeading {
  degrees: number | null;
  source: 'geolocation';
  timestamp: number;
  quality: 'unknown' | 'unavailable';
  reason: 'angular_accuracy_unknown' | 'missing' | 'invalid' | 'stationary' |
    'motion_unavailable' | 'position_uncertain' | 'discontinuity' | 'invalid_time';
}
export interface MotionSample {
  fix: DeviceFix;
  speedKmh: number | null;
  speedSource: 'gps' | 'estimated' | 'unknown';
  trail: [number, number][];
  discontinuity: boolean;
  heading: MotionHeading;
}

function readHeading(position: GeolocationPosition, fix: DeviceFix, speedSource: MotionSample['speedSource'], discontinuity: boolean, now: number): MotionHeading {
  const unavailable = (reason: MotionHeading['reason']): MotionHeading => ({
    degrees: null, source: 'geolocation', timestamp: fix.timestamp, quality: 'unavailable', reason,
  });
  if (!Number.isFinite(now)) return unavailable('invalid_time');
  if (discontinuity) return unavailable('discontinuity');
  if (fix.accuracy > 50) return unavailable('position_uncertain');
  if (position.coords.speed === 0) return unavailable('stationary');
  if (speedSource !== 'gps') return unavailable('motion_unavailable');
  const degrees = position.coords.heading;
  if (degrees == null) return unavailable('missing');
  if (typeof degrees !== 'number' || !Number.isFinite(degrees) || degrees < 0 || degrees >= 360) return unavailable('invalid');
  // A numeric heading (even at very low speed) does not establish its reliability.
  return { degrees, source: 'geolocation', timestamp: fix.timestamp, quality: 'unknown', reason: 'angular_accuracy_unknown' };
}
export function metersBetween(a: DeviceFix, b: DeviceFix): number {
  const r = Math.PI / 180;
  const x = Math.sin((b.latitude - a.latitude) * r / 2) ** 2 +
    Math.cos(a.latitude * r) * Math.cos(b.latitude * r) * Math.sin((b.longitude - a.longitude) * r / 2) ** 2;
  return 6371008.8 * 2 * Math.atan2(Math.sqrt(x), Math.sqrt(Math.max(0, 1 - x)));
}

/** Real browser measurements only; conservative noise handling, not engine/identity evidence. */
export class DeviceMotion {
  private previous: DeviceFix | null = null;
  private anchor: DeviceFix | null = null;
  private trail: [number, number][] = [];
  read(position: GeolocationPosition, now = Date.now()): MotionSample | null {
    const fix = readDeviceFix(position, now);
    if (now - fix.timestamp > 15000) throw new Error('Stale location');
    if (this.previous && fix.timestamp <= this.previous.timestamp) return null;
    const dt = this.previous ? (fix.timestamp - this.previous.timestamp) / 1000 : 0;
    const distance = this.previous ? metersBetween(this.previous, fix) : 0;
    const discontinuity = !!this.previous && dt > 0 && distance > Math.max(100 * dt, this.previous.accuracy + fix.accuracy);
    if (discontinuity || dt > 8 || fix.accuracy > 50) { this.trail = []; this.anchor = null; }
    let speedKmh: number | null = null;
    let speedSource: MotionSample['speedSource'] = 'unknown';
    const native = position.coords.speed;
    if (!discontinuity && fix.accuracy <= 50 && typeof native === 'number' && Number.isFinite(native) && native >= 0 && native <= 100) {
      speedKmh = native * 3.6; speedSource = 'gps'; this.anchor = fix.accuracy <= 25 ? fix : null;
    } else if (!discontinuity && fix.accuracy <= 25 && this.anchor) {
      const seconds = (fix.timestamp - this.anchor.timestamp) / 1000;
      const displacement = metersBetween(this.anchor, fix);
      if (seconds >= 2 && seconds <= 15 && displacement - Math.max(3, this.anchor.accuracy + fix.accuracy) > 0.001 && displacement / seconds <= 100) {
        speedKmh = displacement / seconds * 3.6; speedSource = 'estimated'; this.anchor = fix;
      } else if (seconds > 15) this.anchor = fix;
    }
    if (fix.accuracy > 25) this.anchor = null;
    else if (!this.anchor) this.anchor = fix;
    if (fix.accuracy <= 50) {
      this.trail.push([fix.latitude, fix.longitude]);
      if (this.trail.length > 500) this.trail.shift();
    }
    this.previous = fix;
    return { fix, speedKmh, speedSource, trail: [...this.trail], discontinuity, heading: readHeading(position, fix, speedSource, discontinuity, now) };
  }
}

export function watchDeviceMotion(
  geo: Pick<Geolocation, 'watchPosition' | 'clearWatch'>,
  onSample: (sample: MotionSample) => void,
  onError: (code: number) => void,
): () => void {
  const filter = new DeviceMotion();
  let active = true;
  let watch: number | undefined, generation = 0;
  let deadline: ReturnType<typeof setTimeout> | undefined;
  function stopWatch() {
    clearTimeout(deadline);
    if (watch !== undefined) { geo.clearWatch(watch); watch = undefined; }
  }
  function start(standard: boolean) {
    const own = ++generation;
    const settings = standard ? POSITION_STANDARD : POSITION_HIGH;
    const failure = (code: number) => {
      if (!active || generation !== own) return;
      if (!standard && (code === 2 || code === 3)) {
        stopWatch(); start(true);
      } else {
        generation++;
        stopWatch();
        onError(code);
      }
    };
    deadline = setTimeout(() => failure(3), settings.timeout! + 1000);
    try {
      const id = geo.watchPosition(position => {
        if (!active || generation !== own) return;
        try {
          const sample = filter.read(position);
          if (sample) { clearTimeout(deadline); onSample(sample); }
        }
        catch { /* Stale UI will disclose missing usable measurements. */ }
      }, error => failure(error.code), settings);
      if (active && generation === own) watch = id;
      else geo.clearWatch(id);
    } catch { failure(2); }
  }
  start(false);
  return () => { active = false; stopWatch(); };
}
