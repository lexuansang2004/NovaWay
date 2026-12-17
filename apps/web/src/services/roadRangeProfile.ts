import type { JourneyRangeProfile } from '@novaway/shared-types';
import { calibrateGround, type GroundPoint } from './roadGroundRange';
import { roadMountShifted, wrapRoadAngle, type RoadOrientation } from './roadHeading';

export interface RoadCapture {
  hash: string;
  width: number;
  height: number;
  zoom: number | null;
}

export type LocalRoadRangeProfile = JourneyRangeProfile & { vehicleWidth: number };

function isValidLocalRange(profile: LocalRoadRangeProfile) {
  return Number.isFinite(profile.vehicleWidth) && profile.vehicleWidth >= .3 && profile.vehicleWidth <= 3 &&
    !!calibrateGround(profile.corners, profile.ground);
}

export function localRoadRangeKey(user: string, vehicle: string, capture: RoadCapture) {
  return ['novaway.road-range.v1', user, vehicle, capture.hash].join(':');
}

export function readLocalRoadRange(key: string): LocalRoadRangeProfile | null {
  try {
    const profile = JSON.parse(localStorage.getItem(key) ?? 'null') as LocalRoadRangeProfile | null;
    return profile && isValidLocalRange(profile) ? profile : null;
  } catch { return null; }
}

export function saveLocalRoadRange(key: string, profile: LocalRoadRangeProfile) {
  try {
    localStorage.setItem(key, JSON.stringify(profile));
    return true;
  } catch { return false; }
}

export function makeLocalRoadRange(capture: RoadCapture, orientation: RoadOrientation, angle: number,
  corners: GroundPoint[], ground: JourneyRangeProfile['ground'], vehicleWidth: number): LocalRoadRangeProfile | null {
  const screenAngle = wrapRoadAngle(angle);
  if (!([0, 90, 180, 270] as const).includes(screenAngle as JourneyRangeProfile['screen_angle'])) return null;
  const profile: LocalRoadRangeProfile = {
    camera_hash: capture.hash, frame_width: capture.width, frame_height: capture.height, zoom: capture.zoom,
    screen_angle: screenAngle as JourneyRangeProfile['screen_angle'], beta: orientation.beta, gamma: orientation.gamma,
    corners, ground, vehicleWidth,
  };
  return isValidLocalRange(profile) ? profile : null;
}

export async function roadCameraHash(deviceId: string) {
  const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode('novaway:mount:v1:' + deviceId));
  return Array.from(new Uint8Array(bytes), byte => byte.toString(16).padStart(2, '0')).join('');
}

export function profileCalibration(profile: JourneyRangeProfile | undefined,
  capture: RoadCapture | null, orientation: RoadOrientation | null, screenAngle: number, now: number) {
  if (!profile || !capture || !orientation || !Number.isFinite(now) || now < orientation.at || now - orientation.at > 5_000 ||
      capture.hash !== profile.camera_hash || capture.width !== profile.frame_width ||
      capture.height !== profile.frame_height || wrapRoadAngle(screenAngle) !== profile.screen_angle ||
      capture.zoom !== profile.zoom || roadMountShifted({
        beta: profile.beta, gamma: profile.gamma, heading: null, at: orientation.at,
      }, orientation)) return null;
  const calibration = calibrateGround(profile.corners, profile.ground);
  const pitchDifference = Math.abs(wrapRoadAngle(orientation.beta - profile.beta + 180) - 180);
  const rollDifference = Math.abs(orientation.gamma - profile.gamma);
  return calibration && (pitchDifference > .25 || rollDifference > .25)
    ? { ...calibration, maxReliableForward: 30 } : calibration;
}

