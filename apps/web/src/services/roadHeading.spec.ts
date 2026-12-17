import { describe, expect, it } from 'vitest';
import type { MotionSample } from './deviceMotion';
import { readRoadOrientation, roadHeading, roadMountShifted } from './roadHeading';

const time = 100_000;
const reading = (init: Record<string, unknown> = {}, angle = 0) => readRoadOrientation({
  beta: 90, gamma: 0, alpha: 0, absolute: true, ...init,
} as DeviceOrientationEvent, angle, time);
const gps = {
  speedKmh: 8,
  heading: { degrees: 170, timestamp: time, source: 'geolocation', quality: 'unknown' },
} as MotionSample;

describe('road camera heading and mount', () => {
  it('projects the rear optical axis to the ground from absolute orientation', () => {
    expect(reading()?.heading).toEqual({ source: 'absolute', degrees: 0 });
    expect(reading({ alpha: 270 })?.heading?.degrees).toBeCloseTo(90);
    expect(reading({ beta: 0, gamma: 90 })?.heading?.degrees).toBeCloseTo(270);
    expect(reading({ beta: 0, gamma: 0 })?.heading).toBeNull();
    expect(reading({ beta: NaN })).toBeNull();
  });

  it('uses the Safari magnetic reading only when valid and upright, or falls back to fresh movement', () => {
    const webkit = { absolute: false, webkitCompassHeading: 225, webkitCompassAccuracy: 12 };
    expect(reading(webkit)?.heading).toEqual({ source: 'magnetic', degrees: 225 });
    expect(reading(webkit, 90)?.heading).toBeNull();
    expect(reading({ ...webkit, webkitCompassAccuracy: -1 })?.heading).toBeNull();
    expect(roadHeading(reading(), gps, time)?.source).toBe('absolute');
    expect(roadHeading(reading(), { ...gps, heading: { ...gps.heading, timestamp: time + 6000 } }, time + 6000)?.source).toBe('gps');
    expect(roadHeading(null, { ...gps, speedKmh: 0 }, time)).toBeNull();
    expect(roadHeading(reading(), gps, time + 6000)).toBeNull();
  });

  it('detects a tilt change while allowing the vehicle to change compass heading', () => {
    expect(roadMountShifted(reading(), reading({ alpha: 160, beta: 92 }))).toBe(false);
    expect(roadMountShifted(reading(), reading({ beta: 97 }))).toBe(true);
    expect(roadMountShifted(reading({ beta: -179 }), reading({ beta: 179 }))).toBe(false);
  });
});

