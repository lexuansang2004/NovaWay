import { describe, it, expect } from 'vitest';
import type { JourneyRangeProfile } from '@novaway/shared-types';
import { profileCalibration } from './roadRangeProfile';

const hash = 'a'.repeat(64);
const profile: JourneyRangeProfile = {
  camera_hash: hash, frame_width: 720, frame_height: 1280, zoom: null, screen_angle: 0, beta: 80, gamma: 0,
  ground: { near: 2, far: 10, width: 4, cameraHeight: 1.1, frontOffset: .6 },
  corners: [{ x: .2, y: .9 }, { x: .8, y: .9 }, { x: .64, y: .4 }, { x: .36, y: .4 }],
};
const capture = { hash, width: 720, height: 1280, zoom: null };
const orientation = { beta: 82, gamma: 0, heading: null, at: 1_000 };

describe('vehicle road camera profile', () => {
  it('computes calibration with the measured geometry for the matching capture', () => {
    expect(profileCalibration(profile, capture, orientation, 0, 1_500)).toMatchObject(profile.ground);
  });

  it('withholds metric data if the profile, camera, zoom, orientation or pose cannot be matched', () => {
    expect(profileCalibration(undefined, capture, orientation, 0, 1_500)).toBeNull();
    expect(profileCalibration(profile, { ...capture, hash: 'b'.repeat(64) }, orientation, 0, 1_500)).toBeNull();
    expect(profileCalibration(profile, { ...capture, width: 640 }, orientation, 0, 1_500)).toBeNull();
    expect(profileCalibration(profile, { ...capture, zoom: 2 }, orientation, 0, 1_500)).toBeNull();
    expect(profileCalibration(profile, capture, orientation, 90, 1_500)).toBeNull();
    expect(profileCalibration(profile, capture, null, 0, 1_500)).toBeNull();
    expect(profileCalibration(profile, capture, { ...orientation, beta: 99 }, 0, 1_500)).toBeNull();
    expect(profileCalibration(profile, capture, orientation, 0, 6_001)).toBeNull();
  });
});

