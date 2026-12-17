import type { MotionSample } from './deviceMotion';

export interface RoadHeading {
  degrees: number;
  source: 'absolute' | 'magnetic' | 'gps';
}

export type RoadOrientation = { beta: number; gamma: number; heading: RoadHeading | null; at: number };

type CompassEvent = DeviceOrientationEvent & { webkitCompassHeading?: number; webkitCompassAccuracy?: number };
const radians = Math.PI / 180;

export function wrapRoadAngle(value: number) {
  return ((value % 360) + 360) % 360;
}

export function readRoadOrientation(event: CompassEvent, screenAngle: number, at: number): RoadOrientation | null {
  const { alpha, beta, gamma, webkitCompassHeading, webkitCompassAccuracy } = event;
  if (beta === null || gamma === null || !Number.isFinite(beta) || !Number.isFinite(gamma)) return null;
  let heading: RoadHeading | null = null;
  if (event.absolute && alpha !== null && Number.isFinite(alpha)) {
    const a = alpha * radians, b = beta * radians, g = gamma * radians;
    // Rear optical axis (-z) in earth coordinates using the W3C Z-X'-Y' rotation.
    const east = -Math.cos(a) * Math.sin(g) - Math.sin(a) * Math.sin(b) * Math.cos(g);
    const north = -Math.sin(a) * Math.sin(g) + Math.cos(a) * Math.sin(b) * Math.cos(g);
    if (Math.hypot(east, north) >= 0.6) {
      heading = { source: 'absolute', degrees: wrapRoadAngle(Math.atan2(east, north) / radians) };
    }
  } else if (typeof webkitCompassHeading === 'number' && webkitCompassHeading >= 0 && webkitCompassHeading < 360 &&
      typeof webkitCompassAccuracy === 'number' && webkitCompassAccuracy > 0 && webkitCompassAccuracy <= 25 &&
      screenAngle === 0 && beta >= 50 && beta <= 130 && Math.abs(gamma) < 20) {
    heading = { source: 'magnetic', degrees: webkitCompassHeading };
  }
  return { beta, gamma, heading, at };
}

export function roadHeading(orientation: RoadOrientation | null, gps: MotionSample | null, now: number): RoadHeading | null {
  if (orientation?.heading && now >= orientation.at && now - orientation.at <= 5000) return orientation.heading;
  if (gps?.heading.degrees == null || gps.speedKmh == null || gps.speedKmh < 5 ||
      now - gps.heading.timestamp < 0 || now - gps.heading.timestamp > 5000) return null;
  return { degrees: gps.heading.degrees, source: 'gps' };
}

export function roadMountShifted(reference: RoadOrientation | null, current: RoadOrientation | null): boolean {
  return !!reference && !!current &&
    (Math.abs(wrapRoadAngle(current.beta - reference.beta + 180) - 180) > 4 ||
     Math.abs(current.gamma - reference.gamma) > 4);
}

