import type { HereRouteSpeed } from '@novaway/shared-types';
import type { MotionSample } from './deviceMotion';
import { usableOrigin, type NavRoute } from './journeyNavigation';
import { navigationMeasure, type ProgressState } from './navigationProgress';
import { safetyBearing } from './roadSafety';
import { haversineMeters } from './routeGeometry';

export interface HereSpeedContext {
  current: number;
  ahead: { kmh: number; distanceM: number } | null;
}

export function measureHereSpeedRoute(route: NavRoute | null) {
  const limits = route?.here_speed_limits;
  if (!route || !Array.isArray(limits) || !limits.length || limits.length >= route.polyline.length) return null;
  const validLimit = (limit: HereRouteSpeed, index: number) => limit && Number.isInteger(limit.kmh) && limit.kmh >= 1 && limit.kmh <= 200
    && Number.isInteger(limit.from_offset) && Number.isInteger(limit.to_offset)
    && limit.from_offset >= 0 && limit.to_offset > limit.from_offset && limit.to_offset < route.polyline.length
    && (index === 0 || limit.from_offset >= limits[index - 1].to_offset);
  return limits.every(validLimit) ? { points: route.polyline, limits, measure: navigationMeasure(route.polyline) } : null;
}

export function hereSpeedAtRoutePosition(
  route: ReturnType<typeof measureHereSpeedRoute>,
  progress: ProgressState,
  sample: MotionSample | null,
  now: number,
): HereSpeedContext | null {
  if (!route || !sample || sample.discontinuity || progress.arrived || progress.outside ||
      !usableOrigin(sample.fix, now, 25, 10000) || progress.timestamp !== sample.fix.timestamp ||
      sample.speedSource !== 'gps' || (sample.speedKmh ?? 0) < 5 ||
      sample.heading.timestamp !== sample.fix.timestamp || sample.heading.degrees === null) return null;
  const { points, limits, measure } = route;
  const index = measure.findIndex(distance => distance > progress.meters) - 1;
  if (index < 0 || !Number.isFinite(progress.meters) || progress.meters < 0) return null;
  const a = points[index], b = points[index + 1];
  const delta = Math.abs(((sample.heading.degrees - safetyBearing(a, b) + 540) % 360) - 180);
  if (!Number.isFinite(delta) || delta > 45) return null;
  const fraction = (progress.meters - measure[index]) / (measure[index + 1] - measure[index]);
  const projected: [number, number] = [a[0] + (b[0] - a[0]) * fraction, a[1] + (b[1] - a[1]) * fraction];
  if (haversineMeters([sample.fix.latitude, sample.fix.longitude], projected) > Math.min(25, Math.max(12, sample.fix.accuracy))) return null;
  const active = limits.findIndex(limit => limit.from_offset <= index && index < limit.to_offset);
  if (active < 0) return null;
  const current = limits[active], next = limits[active + 1];
  const distanceM = measure[current.to_offset] - progress.meters;
  const ahead = next && next.from_offset === current.to_offset && next.kmh !== current.kmh && distanceM <= 1000
    ? { kmh: next.kmh, distanceM } : null;
  return { current: current.kmh, ahead };
}
