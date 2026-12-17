import { describe, expect, it } from 'vitest';
import { appendForwardSample, forwardSample, previewForwardContact, stableForwardReading, type ForwardSample } from './roadForwardContact';
import type { GroundCalibration } from './roadGroundRange';
import { vehicleCandidates } from './vehicleCatalog';

const sample = (at: number, gap: number, extra: Partial<ForwardSample> = {}): ForwardSample =>
  ({ at, gap, cameraMeters: gap + .5, lateral: 0, heading: 359, frameWidth: 100, frameHeight: 100,
    object: { kind: 'car', label: 'Ô tô', x: 40, y: 35, width: 20, height: 30 }, ...extra });

describe('calibrated low-speed approach preview', () => {
  const three = [sample(0, 4), sample(500, 3), sample(1000, 2)];
  it('uses measured relative closing speed and front gap', () => {
    expect(previewForwardContact(three)?.seconds).toBeCloseTo(1, 10); expect(previewForwardContact(three)?.meters).toBe(2);
    expect(previewForwardContact(three.slice(1))).toBeNull();
    expect(previewForwardContact([sample(0, 2), sample(500, 3), sample(1000, 4)])).toBeNull();
  });
  it('drops ambiguous associations, turns and gaps without a measurement', () => {
    expect(appendForwardSample(three, sample(1500, 1, { heading: 1 }))).toHaveLength(3);
    expect(appendForwardSample(three, sample(1500, 1, { heading: 18 }))).toHaveLength(1);
    expect(appendForwardSample(three, sample(2500, 1))).toHaveLength(1);
    expect(appendForwardSample(three, sample(1500, 1, { object: { ...three[2].object, y: 75 } }))).toHaveLength(1);
    expect(appendForwardSample(three, sample(1500, 1, { frameWidth: 200 }))).toHaveLength(1);
    expect(appendForwardSample(three, null)).toHaveLength(0);
  });
  it('associates TTC with the latest box and keeps steady proximity distinct from closing', () => {
    expect(stableForwardReading(three, 700)?.object).toBe(three[2].object);
    expect(stableForwardReading(three.slice(1), 700)).toBeNull();
    const steady = [sample(0, 3), sample(500, 3), sample(1000, 3)];
    expect(stableForwardReading(steady, 700)).toMatchObject({ red: true, closingOnPath: false, contact: null });
    const movingAside = [sample(0, 6), sample(500, 5, { lateral: .15 }), sample(1000, 4, { lateral: .30 })];
    expect(stableForwardReading(movingAside, 700)).toMatchObject({ red: true, closingOnPath: false, contact: null });
    const crossingZone = [sample(0, 50.5), sample(500, 49), sample(1000, 47.5)];
    expect(stableForwardReading(crossingZone, 700)).toMatchObject({ red: true, enteringRed: true, closingOnPath: true });
  });
  it('requires confirmed geometry, a measured front offset and a single object in the corridor', () => {
    const ground: GroundCalibration = { near: 2, far: 10, width: 2, cameraHeight: 1,
      frontOffset: 0.4, projection: [2, 0, -1, 0, -5, 7, 0, 0] };
    const object = { kind: 'car', label: 'Car', x: 40, y: 35, width: 20, height: 30 } as const;
    const frame = { width: 100, height: 100, objects: [object] };
    const profile = { width_mm: 700, geometry_confirmed: true };
    expect(forwardSample(frame, ground, profile, 1000, 0)).toMatchObject({ lateral: 0, gap: 3.35, object: { kind: 'car' } });
    expect(forwardSample(frame, ground, { ...profile, geometry_confirmed: false }, 1000, 0)).toBeNull();
    expect(forwardSample(frame, { ...ground, frontOffset: null }, profile, 1000, 0)).toBeNull();
    expect(forwardSample({ ...frame, objects: [object, object] }, ground, profile, 1000, 0)).toBeNull();
    expect(forwardSample({ ...frame, objects: [{ ...object, x: 68 }] }, ground, profile, 1000, 0)).toBeNull();
  });
});

describe('reviewed vehicle catalog', () => {
  it('matches model/year and declines conflicting variants or unsupported makes', () => {
    expect(vehicleCandidates('Yamaha Nouvo FI GP 2015', 'motorbike')[0]?.id).toBe('yamaha-nouvo-gp-2015');
    expect(vehicleCandidates('Yamaha NOUVO RC 2015', 'motorbike')).toEqual([]);
    expect(vehicleCandidates('Yamaha Nouvo 2012', 'motorbike')).toEqual([]);
    expect(vehicleCandidates('Yamaha Janus 125', 'car')).toEqual([]);
  });
});


