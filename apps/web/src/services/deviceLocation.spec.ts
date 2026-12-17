import { describe, expect, it } from 'vitest';
import { accuracyArea, locationErrorText, readDeviceFix } from './deviceLocation';

const now = 1_800_000_000_000;
function sample(latitude = 10, longitude = 106, accuracy = 20, timestamp = now) {
  return { coords: { latitude, longitude, accuracy }, timestamp } as GeolocationPosition;
}
describe('explicit device map lookup', () => {
  it('preserves the device measurement and its reported accuracy', () => {
    expect(readDeviceFix(sample(), now)).toEqual({ latitude: 10, longitude: 106, accuracy: 20, timestamp: now });
    expect(readDeviceFix(sample(0, 0, 0, now - 30_000), now).accuracy).toBe(0);
  });
  it.each([sample(NaN), sample(91), sample(10, 181), sample(10, 106, -1), sample(10, 106, Infinity), sample(10, 106, 20, now - 30_001), sample(10, 106, 20, now + 1001)])('rejects invalid or stale measurements', position => {
    expect(() => readDeviceFix(position, now)).toThrow('Invalid device position');
  });
  it('constructs an uncertainty radius around the reported fix', () => {
    const area = accuracyArea(readDeviceFix(sample(0, 0, 100), now));
    expect(area.geometry.coordinates[0]).toHaveLength(65);
    const north = area.geometry.coordinates[0][0];
    expect(north[0]).toBeCloseTo(0, 6);
    expect(north[1] * Math.PI / 180 * 6_371_008.8).toBeCloseTo(100, 4);
  });
  it('distinguishes permission and timeout failures without raw provider messages', () => {
    expect(locationErrorText(1)).toContain('quyền vị trí');
    expect(locationErrorText(3)).toContain('chưa trả vị trí');
    expect(locationErrorText(2)).toContain('chưa cung cấp');
  });
});
