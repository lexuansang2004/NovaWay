import type { RoadVehicleProfile } from '@novaway/shared-types';
import type { RoadObject } from './roadObjectDetector';
import { isRoadVehicle, roadBoxOverlap, ROAD_RED_METERS, type RoadImage } from './roadObjectPresentation';
import { groundPositionFromBox, type GroundCalibration } from './roadGroundRange';

export interface ForwardSample {
  at: number;
  gap: number;
  cameraMeters: number;
  lateral: number;
  heading: number;
  object: RoadObject;
  frameWidth: number;
  frameHeight: number;
  stopped?: boolean;
  tilt?: { beta: number; gamma: number };
  estimatedMount?: boolean;
}
export interface ForwardCue { seconds: number; meters: number }

export function forwardSample(frame: RoadImage, ground: GroundCalibration, profile: RoadVehicleProfile,
  at: number, heading: number, vehiclesOnly = false): ForwardSample | null {
  const width = profile.width_mm;
  if (!profile.geometry_confirmed || !width || !Number.isFinite(at) || !Number.isFinite(heading)) return null;
  const candidates = frame.objects.flatMap(object => {
    if (object.kind === 'traffic light' || object.kind === 'stop sign') return [];
    if (vehiclesOnly && !isRoadVehicle(object)) return [];
    const point = groundPositionFromBox(ground, object, frame);
    if (!point || ground.frontOffset === null || Math.abs(point.lateral) > width / 2000) return [];
    const gap = point.forward - ground.frontOffset;
    if (gap <= 0) return [];
    return [{ at, gap, cameraMeters: Math.hypot(point.lateral, point.forward, ground.cameraHeight),
      lateral: point.lateral, object, heading, frameWidth: frame.width, frameHeight: frame.height,
      stopped: vehiclesOnly, estimatedMount: ground.estimatedMount }];
  }).sort((a, b) => a.gap - b.gap);
  const [nearest, second] = candidates;
  return nearest && (!second || second.gap - nearest.gap > Math.max(1, nearest.gap * .10)) ? nearest : null;
}

export function appendForwardSample(history: ForwardSample[], next: ForwardSample | null): ForwardSample[] {
  if (!next) return [];
  const last = history.at(-1);
  if (!last) return [next];
  const elapsed = next.at - last.at;
  const turn = Math.abs(((next.heading - last.heading + 540) % 360) - 180);
  const tilted = !!(next.tilt && last.tilt && (
    Math.abs(((next.tilt.beta - last.tilt.beta + 540) % 360) - 180) > .5 ||
    Math.abs(next.tilt.gamma - last.tilt.gamma) > .5));
  if (elapsed < 250 || elapsed > 900 || turn > 5 || last.stopped !== next.stopped ||
      last.estimatedMount !== next.estimatedMount || last.object.kind !== next.object.kind ||
      tilted || last.frameWidth !== next.frameWidth || last.frameHeight !== next.frameHeight ||
      roadBoxOverlap(last.object, next.object) < 0.3 ||
      Math.abs(last.lateral - next.lateral) > 0.25 || Math.abs(last.gap - next.gap) > Math.max(6, elapsed * .055)) return [next];
  return [...history.slice(-2), next];
}

export function stableForwardReading(samples: ForwardSample[], vehicleWidthMm: number) {
  const last = samples.at(-1);
  if (!last || samples.length !== 3) return null;
  const first = samples[0];
  const contact = previewForwardContact(samples);
  const lateralSpeed = (last.lateral - first.lateral) / ((last.at - first.at) / 1000);
  const staysInPath = contact && Math.abs(last.lateral + lateralSpeed * contact.seconds) <= vehicleWidthMm / 2000;
  return {
    object: last.object,
    red: !last.estimatedMount && isRoadVehicle(last.object) && last.cameraMeters <= ROAD_RED_METERS,
    enteringRed: !last.estimatedMount && isRoadVehicle(last.object) && samples.slice(1).every(sample => sample.cameraMeters <= ROAD_RED_METERS),
    closingOnPath: closingRate(samples) !== null && Math.abs(last.lateral + lateralSpeed * 3) <= vehicleWidthMm / 2000,
    contact: staysInPath ? contact : null,
  };
}

function closingRate(samples: ForwardSample[]): number | null {
  if (samples.length !== 3) return null;
  const [first, second, last] = samples;
  const firstRate = (first.gap - second.gap) / ((second.at - first.at) / 1000);
  const lastRate = (second.gap - last.gap) / ((last.at - second.at) / 1000);
  if (firstRate < 0.65 || lastRate < 0.65 || Math.abs(firstRate - lastRate) > Math.max(0.8, lastRate * 0.35)) return null;
  return (firstRate + lastRate) / 2;
}

export function previewForwardContact(samples: ForwardSample[]): ForwardCue | null {
  const closing = closingRate(samples);
  if (closing === null) return null;
  const last = samples[2];
  const seconds = last.gap / closing;
  return seconds > 0 && seconds <= 30 ? { seconds, meters: last.gap } : null;
}

