import type { MotionSample } from './deviceMotion';

export const ROAD_MARKER = 'NOVAWAY-ROAD-MARKER-V1';
export const ROAD_RANGE_MIN_METERS = 0.5;
export const ROAD_RANGE_MAX_METERS = 5;
export const ROAD_MARKER_MAX_AGE_MS = 800;

type Point = { x: number; y: number };
type Marker = { data: string; location: {
  topLeftCorner: Point; topRightCorner: Point; bottomRightCorner: Point; bottomLeftCorner: Point;
} };
export type MarkerObservation = { side: number; profile: string; at: number };
export type RoadCalibration = { meters: number; side: number; profile: string };

export function roadSpeed(sample: MotionSample | null, now: number) {
  if (!sample || sample.speedKmh == null || !Number.isFinite(sample.speedKmh) || sample.speedKmh < 0
    || !Number.isFinite(sample.fix.timestamp) || sample.fix.timestamp > now + 1000
    || now - sample.fix.timestamp > 15_000 || sample.discontinuity
    || (sample.speedSource !== 'gps' && sample.speedSource !== 'estimated')) return null;
  return { kmh: sample.speedKmh, source: sample.speedSource };
}

export function markerSide(marker: Marker | null, width: number, height: number): number | null {
  if (marker?.data !== ROAD_MARKER || !Number.isFinite(width) || !Number.isFinite(height)
    || width <= 0 || height <= 0) return null;
  const { topLeftCorner, topRightCorner, bottomRightCorner, bottomLeftCorner } = marker.location;
  const corners = [topLeftCorner, topRightCorner, bottomRightCorner, bottomLeftCorner];
  if (corners.some(p => !Number.isFinite(p.x) || !Number.isFinite(p.y)
    || p.x <= 6 || p.y <= 6 || p.x >= width - 6 || p.y >= height - 6)) return null;
  const center = corners.reduce((sum, point) => ({ x: sum.x + point.x / 4, y: sum.y + point.y / 4 }), { x: 0, y: 0 });
  if (Math.abs(center.x / width - 0.5) > 0.2 || Math.abs(center.y / height - 0.5) > 0.2) return null;
  const sides = corners.map((p, i) => Math.hypot(p.x - corners[(i + 1) % 4].x, p.y - corners[(i + 1) % 4].y));
  const min = Math.min(...sides), max = Math.max(...sides);
  if (min < 32 || max / min > 1.18) return null;
  const diagonalA = Math.hypot(topLeftCorner.x - bottomRightCorner.x, topLeftCorner.y - bottomRightCorner.y);
  const diagonalB = Math.hypot(topRightCorner.x - bottomLeftCorner.x, topRightCorner.y - bottomLeftCorner.y);
  if (Math.min(diagonalA, diagonalB) < min || Math.max(diagonalA, diagonalB) / Math.min(diagonalA, diagonalB) > 1.15) return null;
  return sides.reduce((sum, side) => sum + side, 0) / 4;
}

function validRange(meters: number) {
  return Number.isFinite(meters) && meters >= ROAD_RANGE_MIN_METERS && meters <= ROAD_RANGE_MAX_METERS;
}

export function freshMarker(observation: MarkerObservation | null, now: number): observation is MarkerObservation {
  return !!observation && observation.at <= now && now - observation.at <= ROAD_MARKER_MAX_AGE_MS
    && Number.isFinite(observation.side) && observation.side >= 32;
}

export function calibrateRoadMarker(meters: number, observation: MarkerObservation | null, now: number): RoadCalibration | null {
  if (!validRange(meters) || !freshMarker(observation, now)) return null;
  return { meters, side: observation.side, profile: observation.profile };
}

export function roadRange(calibration: RoadCalibration | null, observation: MarkerObservation | null, now: number): number | null {
  if (!calibration || !freshMarker(observation, now) || observation.profile !== calibration.profile) return null;
  const meters = calibration.meters * calibration.side / observation.side;
  return validRange(meters) ? meters : null;
}
