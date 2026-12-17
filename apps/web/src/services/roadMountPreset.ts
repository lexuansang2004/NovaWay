import type { JourneyVehiclePhoto } from '@novaway/shared-types';
import type { GroundCalibration } from './roadGroundRange';
import { wrapRoadAngle, type RoadOrientation } from './roadHeading';
import type { RoadCapture } from './roadRangeProfile';

const presets = {
  motorbike: { near: 1, far: 20, width: 3, cameraHeight: 1.15, frontOffset: .55, vehicleWidth: .75 },
  car: { near: 2, far: 20, width: 4, cameraHeight: 1.35, frontOffset: 1.6, vehicleWidth: 1.8 },
} as const;

export type RoadMountPreset = { type: keyof typeof presets; near: number; far: number; width: number;
  cameraHeight: number; frontOffset: number; vehicleWidth: number };

export function roadMountPreset(vehicle: JourneyVehiclePhoto | null): RoadMountPreset | null {
  const type = vehicle?.vehicle_type;
  if (type !== 'car' && type !== 'motorbike') return null;
  const widthMm = vehicle?.road_profile?.width_mm;
  const vehicleWidth = widthMm != null && widthMm >= 300 && widthMm <= 3000
    ? widthMm / 1000 : presets[type].vehicleWidth;
  return { type, ...presets[type], vehicleWidth };
}

// Generic wide rear camera assumption. The long edge may differ by device or video crop.
export const PRESET_LONG_EDGE_FOV = 65;

export function presetGround(preset: RoadMountPreset | null, capture: RoadCapture | null,
  orientation: RoadOrientation | null, screenAngle: number, now: number): GroundCalibration | null {
  if (!preset || !capture || !orientation || ![now, orientation.at, orientation.beta, orientation.gamma, screenAngle,
      capture.width, capture.height].every(Number.isFinite) || orientation.at > now || now - orientation.at > 2_000 ||
      capture.width < 160 || capture.height < 160 || (capture.zoom !== null && Math.abs(capture.zoom - 1) > .03)) return null;
  const beta = orientation.beta * Math.PI / 180, gamma = orientation.gamma * Math.PI / 180;
  const angle = wrapRoadAngle(screenAngle);
  if (![0, 90, 180, 270].includes(angle)) return null;
  if (angle % 180 === 0 ? capture.width >= capture.height : capture.width <= capture.height) return null;
  // Upward components in the native device basis, then rotate to the displayed image basis.
  const nativeRight = -Math.cos(beta) * Math.sin(gamma);
  const nativeUp = Math.sin(beta);
  const forwardUp = -Math.cos(beta) * Math.cos(gamma);
  const [rightUp, downUp] = angle === 0 ? [nativeRight, -nativeUp]
    : angle === 90 ? [nativeUp, nativeRight]
      : angle === 180 ? [-nativeRight, nativeUp] : [-nativeUp, -nativeRight];
  if (Math.abs(rightUp) > Math.sin(8 * Math.PI / 180) ||
      downUp > -.85 || forwardUp > .12 || forwardUp < -.5) return null;
  const horizontal = Math.hypot(rightUp, downUp);
  const focal = Math.max(capture.width, capture.height) / (2 * Math.tan(PRESET_LONG_EDGE_FOV * Math.PI / 360));
  const imageX = capture.width / focal, imageY = capture.height / focal;
  // Intersect the image ray with the level ground plane. Express the result
  // in the existing normalized homography format used by surveyed profiles.
  const denominatorX = rightUp * imageX, denominatorY = downUp * imageY;
  const denominator = forwardUp - (denominatorX + denominatorY) / 2;
  if (Math.abs(denominator) < 1e-8) return null;
  const scale = -preset.cameraHeight / denominator;
  const lateralX = -downUp * imageX / horizontal, lateralY = rightUp * imageY / horizontal;
  const alongX = -forwardUp * rightUp * imageX / horizontal, alongY = -forwardUp * downUp * imageY / horizontal;
  const projection = [
    scale * lateralX, scale * lateralY, scale * -(lateralX + lateralY) / 2,
    scale * alongX, scale * alongY, scale * (horizontal - (alongX + alongY) / 2),
    denominatorX / denominator, denominatorY / denominator,
  ];
  return { near: preset.near, far: preset.far, width: preset.width, cameraHeight: preset.cameraHeight,
    frontOffset: preset.frontOffset, projection, estimatedMount: true };
}
