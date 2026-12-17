import { describe, expect, it } from 'vitest';
import type { MotionSample } from './deviceMotion';
import { calibrateRoadMarker, markerSide, roadRange, roadSpeed, ROAD_MARKER } from './roadCamera';

const observation = { side: 120, profile: '640:480:default', at: 1000 };
const marker = { data: ROAD_MARKER, location: {
  topLeftCorner: { x: 260, y: 180 }, topRightCorner: { x: 380, y: 180 },
  bottomRightCorner: { x: 380, y: 300 }, bottomLeftCorner: { x: 260, y: 300 },
} };
const motion: MotionSample = {
  fix: { latitude: 10, longitude: 106, accuracy: 5, timestamp: 1000 },
  speedKmh: 0, speedSource: 'gps', trail: [], discontinuity: false,
  heading: { degrees: null, source: 'geolocation', timestamp: 1000, quality: 'unavailable', reason: 'stationary' },
};

describe('road camera measurements', () => {
  it('accepts only centered and nearly square NovaWay markers', () => {
    expect(markerSide(marker, 640, 480)).toBe(120);
    expect(markerSide({ ...marker, data: 'NOVAWAY-OTHER-V1' }, 640, 480)).toBeNull();
    expect(markerSide(marker, 1100, 480)).toBeNull();
    expect(markerSide({ ...marker, location: { ...marker.location, topLeftCorner: { x: 290, y: 170 } } }, 640, 480)).toBeNull();
    expect(markerSide({ ...marker, location: { ...marker.location, bottomRightCorner: { x: NaN, y: 300 } } }, 640, 480)).toBeNull();
  });

  it('estimates in range only with a fresh marker on the calibrated profile', () => {
    const calibrated = calibrateRoadMarker(1, observation, 1100);
    expect(roadRange(calibrated, { ...observation, side: 60 }, 1200)).toBe(2);
    expect(roadRange(calibrated, { ...observation, side: 300 }, 1200)).toBeNull();
    expect(roadRange(calibrated, { ...observation, side: 60, profile: '640:360:default' }, 1200)).toBeNull();
    expect(roadRange(calibrated, observation, 1801)).toBeNull();
    expect(roadRange(calibrated, null, 1200)).toBeNull();
    expect(calibrateRoadMarker(0, observation, 1000)).toBeNull();
    expect(calibrateRoadMarker(6, observation, 1000)).toBeNull();
    expect(calibrateRoadMarker(1, observation, 900)).toBeNull();
    expect(calibrateRoadMarker(1, { ...observation, side: 20 }, 1100)).toBeNull();
  });

  it('preserves true zero and the source, and hides stale or untrusted speed', () => {
    expect(roadSpeed(motion, 1000)).toEqual({ kmh: 0, source: 'gps' });
    expect(roadSpeed({ ...motion, speedKmh: 15, speedSource: 'estimated' }, 1000)).toEqual({ kmh: 15, source: 'estimated' });
    expect(roadSpeed(motion, 16001)).toBeNull();
    expect(roadSpeed(motion, -1000)).toBeNull();
    expect(roadSpeed({ ...motion, discontinuity: true }, 1000)).toBeNull();
    expect(roadSpeed({ ...motion, speedKmh: NaN }, 1000)).toBeNull();
    expect(roadSpeed({ ...motion, speedKmh: null, speedSource: 'unknown' }, 1000)).toBeNull();
  });
});
