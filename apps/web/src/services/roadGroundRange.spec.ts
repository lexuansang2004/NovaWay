import { describe, expect, it } from 'vitest';
import { calibrateGround, formatBoxRange, rangeFromBox, roadObjectRange, validateGroundSetup } from './roadGroundRange';

const setup = { near: 2, far: 10, width: 4, cameraHeight: 1.2, frontOffset: 0.5 };
const samples = [{ x: .2, y: .9 }, { x: .8, y: .9 }, { x: .6, y: .4 }, { x: .4, y: .4 }];

describe('road object range using surveyed ground calibration', () => {
  it('returns separate metric distances from each reference origin on a slanted image plane', () => {
    const ground = calibrateGround(samples, setup)!;
    const near = roadObjectRange(ground, samples[0])!;
    expect(near.cameraMeters).toBeCloseTo(Math.hypot(2, 2, 1.2));
    expect(near.frontMeters).toBeCloseTo(Math.hypot(2, 1.5));
    const far = roadObjectRange(ground, samples[2])!;
    expect(far.cameraMeters).toBeCloseTo(Math.hypot(2, 10, 1.2));
    expect(far.frontMeters).toBeCloseTo(Math.hypot(2, 9.5));
  });

  it('uses the bottom center of an object, omits a missing offset and rejects points outside the survey', () => {
    const ground = calibrateGround(samples, { ...setup, frontOffset: null })!;
    const frame = { width: 800, height: 600 };
    const object = { x: 380, y: 280, width: 40, height: 90 };
    const range = rangeFromBox(ground, object, frame)!;
    expect(range.cameraMeters).toBeGreaterThan(setup.near);
    expect(range.frontMeters).toBeNull();
    expect(formatBoxRange(range)).not.toContain('Đầu xe');
    expect(rangeFromBox(ground, { ...object, x: 0 }, frame)).toBeNull();
    expect(rangeFromBox(ground, { ...object, y: 40 }, frame)).toBeNull();
    expect(rangeFromBox(ground, { ...object, x: 730 }, frame)).toBeNull();
    expect(rangeFromBox(null, object, frame)).toBeNull();
  });

  it('rejects collapsed, crossed, misordered or out-of-frame calibration points and invalid survey dimensions', () => {
    expect(calibrateGround([samples[0], samples[2], samples[1], samples[3]], setup)).toBeNull();
    expect(calibrateGround(samples.map(() => samples[0]), setup)).toBeNull();
    expect(calibrateGround([{ x: -1, y: 1 }, ...samples.slice(1)], setup)).toBeNull();
    expect(validateGroundSetup({ ...setup, frontOffset: setup.near })).toBe(false);
    expect(validateGroundSetup({ ...setup, cameraHeight: NaN })).toBe(false);
  });

  it('only reports long estimates within the measured polygon and with enough image resolution', () => {
    const corners = [{ x: .15, y: .9 }, { x: .85, y: .9 }, { x: .85, y: .3 }, { x: .15, y: .3 }];
    const ground = calibrateGround(corners, { ...setup, far: 120 })!;
    const frame = { width: 1000, height: 1000 };
    const object = { x: 475, y: 405, width: 50, height: 100 };
    expect(rangeFromBox(ground, object, frame)?.cameraMeters).toBeGreaterThan(50);
    expect(rangeFromBox({ ...ground, maxReliableForward: 30 }, object, frame)).toBeNull();
    expect(rangeFromBox(ground, { ...object, height: 8, y: 497 }, frame)).toBeNull();
    expect(rangeFromBox(ground, { ...object, y: 100 }, frame)).toBeNull();
  });
});

