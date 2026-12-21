import { describe, expect, it, vi } from 'vitest';
import { DeviceMotion, metersBetween, watchDeviceMotion } from './deviceMotion';

const epoch = 1800000000000;
function sample({ lat = 10, lng = 106, accuracy = 5, speed = null as number | null, ms = 0 } = {}) {
  return { timestamp: epoch + ms, coords: { latitude: lat, longitude: lng, accuracy, speed } } as GeolocationPosition;
}
describe('foreground device measurements', () => {
  it('preserves a measured position and converts native speed, including a reported zero', () => {
    const f = new DeviceMotion(); const a = f.read(sample({ speed: 2.5 }), epoch)!;
    expect(a.speedKmh).toBe(9); expect(a.speedSource).toBe('gps'); expect(a.fix.accuracy).toBe(5);
    expect(f.read(sample({ speed: 0, ms: 1000 }), epoch + 1000)?.speedKmh).toBe(0);
  });
  it.each([null, -1, NaN, Infinity, 101])('missing/invalid speed%s never becomes an invented zero', speed => {
    const a = new DeviceMotion().read(sample({ speed }), epoch)!;
    expect(a.speedKmh).toBeNull(); expect(a.speedSource).toBe('unknown');
  });
  it('poor position accuracy does not get a speed/trail even when speed is present', () => {
    const a = new DeviceMotion().read(sample({ accuracy: 65, speed: 10 }), epoch)!;
    expect(a.fix.accuracy).toBe(65); expect(a.speedKmh).toBeNull(); expect(a.trail).toEqual([]);
  });
  it('estimates a meaningful displacement over time and labels the estimate', () => {
    const f = new DeviceMotion(); f.read(sample({ lat: 0, accuracy: 2 }), epoch);
    const a = f.read(sample({ lat: 10 / 111195.08, accuracy: 2, ms: 5000 }), epoch + 5000)!;
    expect(a.speedKmh).toBeCloseTo(7.2, 2); expect(a.speedSource).toBe('estimated');
  });
  it('retains an anchor across small intermediate steps so slow walking can accumulate evidence', () => {
    const f = new DeviceMotion(); f.read(sample({ lat: 0, accuracy: 3 }), epoch);
    for (let i = 1; i < 4; i++) expect(f.read(sample({ lat: i * 2 / 111195.08, accuracy: 3, ms: i * 1000 }), epoch + i * 1000)?.speedKmh).toBeNull();
    expect(f.read(sample({ lat: 8 / 111195.08, accuracy: 3, ms: 4000 }), epoch + 4000)?.speedKmh).toBeCloseTo(7.2, 2);
  });
  it('accuracy-envelope jitter and a too-old anchor cannot create a movement estimate', () => {
    const f = new DeviceMotion(); f.read(sample({ lat: 0 }), epoch);
    expect(f.read(sample({ lat: 4 / 111195.08, ms: 5000 }), epoch + 5000)?.speedKmh).toBeNull();
    expect(f.read(sample({ lat: 30 / 111195.08, ms: 16000 }), epoch + 16000)?.speedKmh).toBeNull();
  });
  it('out-of-order and repeated measurements cannot move the marker or duplicate a trail', () => {
    const f = new DeviceMotion(); f.read(sample({ ms: 2000 }), epoch + 2000);
    expect(f.read(sample({ lat: 11, ms: 1000 }), epoch + 2000)).toBeNull();
    expect(f.read(sample({ lat: 11, ms: 2000 }), epoch + 2000)).toBeNull();
    expect(f.read(sample({ ms: 3000 }), epoch + 3000)?.trail).toHaveLength(2);
  });
  it('freshness equality is accepted, older/future/malformed measurements rejected', () => {
    expect(new DeviceMotion().read(sample(), epoch + 15000)).toBeTruthy();
    expect(() => new DeviceMotion().read(sample(), epoch + 15001)).toThrow();
    expect(() => new DeviceMotion().read(sample({ ms: 1001 }), epoch)).toThrow();
    expect(() => new DeviceMotion().read(sample({ lat: 91 }), epoch)).toThrow();
  });
  it('a jump breaks the segment and discards even a reported speed for that fix', () => {
    const f = new DeviceMotion(); f.read(sample({ speed: 10 }), epoch);
    const jump = f.read(sample({ lat: 11, speed: 10, ms: 1000 }), epoch + 1000)!;
    expect(jump.discontinuity).toBe(true); expect(jump.speedKmh).toBeNull(); expect(jump.trail).toHaveLength(1);
  });
  it('bounds RAM trail and correctly measures across the date line', () => {
    const f = new DeviceMotion(); let length = 0;
    for (let i = 0; i < 505; i++) length = f.read(sample({ lat: 10 + i / 111195, speed: 1, ms: i * 1000 }), epoch + i * 1000)!.trail.length;
    expect(length).toBe(500);
    const a = { latitude: 0, longitude: 179.999, accuracy: 1, timestamp: epoch };
    expect(metersBetween(a, { ...a, longitude: -179.999 })).toBeCloseTo(222.39, 1);
  });
  it('one high-accuracy watch is cleared and late callbacks are inert', () => {
    let success!: PositionCallback; let failure!: PositionErrorCallback;
    const geo = { watchPosition: vi.fn((s: PositionCallback, e: PositionErrorCallback | null, _o?: PositionOptions) => { success = s; failure = e!; return 7; }), clearWatch: vi.fn() };
    const notify = vi.fn(), error = vi.fn(); const stop = watchDeviceMotion(geo, notify, error);
    expect(geo.watchPosition.mock.calls[0][2]).toEqual({ enableHighAccuracy: true, maximumAge: 0, timeout: 12000 });
    success(sample({ ms: Date.now() - epoch })); expect(notify).toHaveBeenCalledTimes(1);
    stop(); expect(geo.clearWatch).toHaveBeenCalledWith(7);
    success(sample({ ms: Date.now() - epoch + 1 })); failure({ code: 1 } as GeolocationPositionError);
    expect(notify).toHaveBeenCalledTimes(1); expect(error).not.toHaveBeenCalled();
  });
  it('recovers from high-accuracy timeout with a coarse fix and ignores the retired watch', () => {
    const watchers: { success: PositionCallback; error: PositionErrorCallback }[] = [];
    const geo = {
      watchPosition: vi.fn((success: PositionCallback, error: PositionErrorCallback | null, _options?: PositionOptions) => watchers.push({ success, error: error! })),
      clearWatch: vi.fn(),
    };
    const notify = vi.fn(), error = vi.fn();
    const stop = watchDeviceMotion(geo, notify, error);
    watchers[0].error({ code: 3 } as GeolocationPositionError);
    expect(geo.clearWatch).toHaveBeenCalledWith(1);
    expect(geo.watchPosition.mock.calls[1][2]?.enableHighAccuracy).toBe(false);
    watchers[0].success(sample({ speed: 10, ms: Date.now() - epoch }));
    watchers[1].success(sample({ accuracy: 69, ms: Date.now() - epoch }));
    expect(notify).toHaveBeenCalledTimes(1);
    expect(notify.mock.calls[0][0]).toMatchObject({ fix: { accuracy: 69 }, speedKmh: null });
    expect(error).not.toHaveBeenCalled();
    stop();
    expect(geo.clearWatch.mock.calls).toEqual([[1], [2]]);
  });
});

function headingSample(heading: unknown, options: Parameters<typeof sample>[0] = { speed: 10 }) {
  const position = sample(options);
  return { ...position, coords: { ...position.coords, heading } } as GeolocationPosition;
}

describe('heading from the accepted geolocation sample', () => {
  it.each([0, 90, 180, 270, 359])('retains %s degrees without claiming angular accuracy', degrees => {
    const result = new DeviceMotion().read(headingSample(degrees), epoch)!;
    expect(result.heading).toEqual({ degrees, source: 'geolocation', timestamp: epoch, quality: 'unknown', reason: 'angular_accuracy_unknown' });
  });
  it.each([null, undefined])('represents missing heading %s without inventing north', heading => {
    expect(new DeviceMotion().read(headingSample(heading), epoch)?.heading).toMatchObject({ degrees: null, quality: 'unavailable', reason: 'missing' });
  });
  it.each([NaN, Infinity, -Infinity, -1, 360, 720, -360, '90'])('rejects malformed/out-of-range heading %s instead of wrapping it', heading => {
    expect(new DeviceMotion().read(headingSample(heading), epoch)?.heading).toMatchObject({ degrees: null, quality: 'unavailable', reason: 'invalid' });
  });
  it.each([0, null])('does not use heading %s for a stationary device', heading => {
    const result = new DeviceMotion().read(headingSample(heading, { speed: 0 }), epoch)!;
    expect(result.speedKmh).toBe(0);
    expect(result.heading).toMatchObject({ degrees: null, quality: 'unavailable', reason: 'stationary' });
  });
  it.each([0.01, 0.5, 1])('very low speed %s does not turn numeric heading into trusted movement', speed => {
    const result = new DeviceMotion().read(headingSample(90, { speed }), epoch)!;
    expect(result.speedKmh).toBe(speed * 3.6);
    expect(result.heading).toMatchObject({ degrees: 90, quality: 'unknown', reason: 'angular_accuracy_unknown' });
  });
  it.each([null, undefined, -1, NaN, Infinity, 101])('does not establish heading from missing/invalid native speed %s', speed => {
    const position = headingSample(90);
    Object.assign(position.coords, { speed });
    const result = new DeviceMotion().read(position, epoch)!;
    expect(result.speedKmh).toBeNull();
    expect(result.heading).toMatchObject({ degrees: null, quality: 'unavailable', reason: 'motion_unavailable' });
  });
  it('does not derive heading from estimated speed or displacement', () => {
    const motion = new DeviceMotion();
    motion.read(headingSample(90, { lat: 0, accuracy: 2 }), epoch);
    const result = motion.read(headingSample(90, { lat: 10 / 111195.08, accuracy: 2, ms: 5000 }), epoch + 5000)!;
    expect(result.speedSource).toBe('estimated'); expect(result.speedKmh).toBeCloseTo(7.2, 2);
    expect(result.heading).toMatchObject({ degrees: null, quality: 'unavailable', reason: 'motion_unavailable' });
  });
  it('uses the existing position quality boundary without changing it', () => {
    const atBoundary = new DeviceMotion().read(headingSample(90, { speed: 10, accuracy: 50 }), epoch)!;
    expect(atBoundary.heading.degrees).toBe(90); expect(atBoundary.heading.quality).toBe('unknown');
    const poor = new DeviceMotion().read(headingSample(90, { speed: 10, accuracy: 50.01 }), epoch)!;
    expect(poor.heading).toMatchObject({ degrees: null, quality: 'unavailable', reason: 'position_uncertain' });
    expect(poor.fix.accuracy).toBe(50.01); expect(poor.speedKmh).toBeNull(); expect(poor.trail).toEqual([]);
  });
  it('suppresses a jump sample and resumes only from a new accepted sample', () => {
    const motion = new DeviceMotion(); motion.read(headingSample(90), epoch);
    const jump = motion.read(headingSample(180, { lat: 11, speed: 10, ms: 1000 }), epoch + 1000)!;
    expect(jump.discontinuity).toBe(true); expect(jump.speedKmh).toBeNull();
    expect(jump.heading).toMatchObject({ degrees: null, quality: 'unavailable', reason: 'discontinuity' });
    expect(motion.read(headingSample(270, { lat: 11, speed: 10, ms: 2000 }), epoch + 2000)?.heading).toMatchObject({ degrees: 270, timestamp: epoch + 2000, quality: 'unknown' });
  });
  it.each([15001, -1001])('does not produce heading from rejected sample age %s', age => {
    expect(() => new DeviceMotion().read(headingSample(90), epoch + age)).toThrow();
  });
  it.each([15000, -1000])('retains the original accepted timestamp at freshness boundary %s', age => {
    const result = new DeviceMotion().read(headingSample(90), epoch + age)!;
    expect(result.fix.timestamp).toBe(epoch); expect(result.heading.timestamp).toBe(epoch);
    expect(result.heading.quality).toBe('unknown');
  });
  it.each([{ lat: NaN }, { lat: 91 }, { lng: 181 }, { accuracy: -1 }])('does not produce heading from invalid position %j', options => {
    expect(() => new DeviceMotion().read(headingSample(90, { ...options, speed: 10 }), epoch)).toThrow();
  });
  it.each([NaN, Infinity, undefined])('preserves rejection of invalid sample timestamp %s', timestamp => {
    const position = { ...headingSample(90), timestamp } as GeolocationPosition;
    expect(() => new DeviceMotion().read(position, epoch)).toThrow();
  });
  it.each([1000, 2000])('ignores old/repeated timestamp %s without retaining its heading', ms => {
    const motion = new DeviceMotion(); motion.read(headingSample(90, { speed: 10, ms: 2000 }), epoch + 2000);
    expect(motion.read(headingSample(180, { speed: 10, ms }), epoch + 2000)).toBeNull();
    const next = motion.read(headingSample(undefined, { speed: 10, ms: 3000 }), epoch + 3000)!;
    expect(next.trail).toHaveLength(2); expect(next.heading).toMatchObject({ degrees: null, timestamp: epoch + 3000, reason: 'missing' });
  });
  it('binds heading to the same fix and ignores unrelated compass/quality extensions', () => {
    const position = headingSample(270, { speed: 10, ms: 1234 });
    Object.assign(position.coords, { headingAccuracy: 1, headingTimestamp: epoch - 5000, webkitCompassHeading: 0 });
    const result = new DeviceMotion().read(position, epoch + 1300)!;
    expect(result.heading).toEqual({ degrees: 270, source: 'geolocation', timestamp: result.fix.timestamp, quality: 'unknown', reason: 'angular_accuracy_unknown' });
    expect(result.fix.timestamp).toBe(epoch + 1234);
  });
  it('does not certify heading when an injected clock is invalid or change legacy fields', () => {
    const result = new DeviceMotion().read(headingSample(90), NaN)!;
    expect(result.heading).toMatchObject({ degrees: null, quality: 'unavailable', reason: 'invalid_time' });
    expect(result.speedKmh).toBe(36); expect(result.fix.timestamp).toBe(epoch);
  });
  it('preserves the complete legacy output projection as heading changes', () => {
    const motion = new DeviceMotion();
    const first = motion.read(headingSample(0, { speed: 2.5 }), epoch)!;
    const { heading: firstHeading, ...legacyFirst } = first;
    expect(firstHeading.degrees).toBe(0);
    expect(legacyFirst).toEqual({ fix: { latitude: 10, longitude: 106, accuracy: 5, timestamp: epoch }, speedKmh: 9, speedSource: 'gps', trail: [[10, 106]], discontinuity: false });
    const { heading: stoppedHeading, ...legacyStopped } = motion.read(headingSample(90, { speed: 0, ms: 1000 }), epoch + 1000)!;
    expect(stoppedHeading.degrees).toBeNull();
    expect(legacyStopped).toEqual({ fix: { latitude: 10, longitude: 106, accuracy: 5, timestamp: epoch + 1000 }, speedKmh: 0, speedSource: 'gps', trail: [[10, 106], [10, 106]], discontinuity: false });
  });
  it('passes metadata through the same single watch and leaves late callbacks inert', () => {
    vi.useFakeTimers(); vi.setSystemTime(epoch);
    try {
      let success!: PositionCallback;
      const geo = { watchPosition: vi.fn((callback: PositionCallback) => { success = callback; return 7; }), clearWatch: vi.fn() };
      const notify = vi.fn(), error = vi.fn(), stop = watchDeviceMotion(geo, notify, error);
      success(headingSample(0));
      expect(geo.watchPosition).toHaveBeenCalledTimes(1);
      expect(notify.mock.calls[0][0].heading).toMatchObject({ degrees: 0, timestamp: epoch, quality: 'unknown' });
      stop(); success(headingSample(90, { speed: 10, ms: 1 }));
      expect(geo.clearWatch).toHaveBeenCalledExactlyOnceWith(7);
      expect(notify).toHaveBeenCalledTimes(1); expect(error).not.toHaveBeenCalled();
    } finally { vi.useRealTimers(); }
  });
});

describe('GPS gap boundaries', () => {
  it.each([8001, 12000, 60000])('starts a new trail after %i ms without inferring speed', ms => {
    const f = new DeviceMotion();
    f.read(sample(), epoch);
    const next = f.read(sample({ lat: 10.0004, ms }), epoch + ms)!;
    expect(next.trail).toEqual([[10.0004, 106]]);
    expect(next.speedKmh).toBeNull();
    expect(f.read(sample({ ms: ms + 1000, speed: 4 }), epoch + ms + 1000)?.speedKmh).toBe(14.4);
  });
  it('retains the boundary sample but cannot bridge an inaccurate fix', () => {
    const f = new DeviceMotion();
    f.read(sample(), epoch);
    expect(f.read(sample({ ms: 8000 }), epoch + 8000)?.trail).toHaveLength(2);
    expect(f.read(sample({ ms: 9000, accuracy: 51 }), epoch + 9000)?.trail).toEqual([]);
    expect(f.read(sample({ ms: 10000 }), epoch + 10000)?.trail).toHaveLength(1);
  });
});
