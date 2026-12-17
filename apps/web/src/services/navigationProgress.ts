import { buildSegmentLengths, haversineMeters } from './routeGeometry';
import type { LatLng } from '@/components/map/TripMap';
import type { DeviceFix } from './deviceLocation';
export interface ProgressState {
  meters: number; timestamp: number; outside: number; nearEnd: number; arrived: boolean;
  rejoining?: { meters: number; timestamp: number };
}
export const initialProgress = (): ProgressState => ({ meters: 0, timestamp: 0, outside: 0, nearEnd: 0, arrived: false });
export function navigationMeasure(route: LatLng[]) { const lengths = buildSegmentLengths(route), cumulative = [0]; for (const n of lengths) cumulative.push(cumulative.at(-1)! + n); return cumulative; }
/** Conservative local projection; does not alter measured coordinates or infer lanes. */
export function advanceNavigation(route: LatLng[], fix: DeviceFix, previous: ProgressState): ProgressState {
  if (fix.timestamp <= previous.timestamp || previous.arrived) return previous;
  const point: LatLng = [fix.latitude, fix.longitude], cumulative = navigationMeasure(route), total = cumulative.at(-1)!;
  const maxAdvance = previous.timestamp ? Math.min(1500, Math.max(100, (fix.timestamp - previous.timestamp) / 1000 * 55 + fix.accuracy)) : 150;
  let best = Infinity, at = previous.meters, closest = Infinity, closestAt = previous.meters;
  const latitudeScale = Math.cos(fix.latitude * Math.PI / 180), metersPerDegree = Math.PI * 6_371_008.8 / 180;
  const limit = Math.max(35, fix.accuracy * 2);
  for (let i = 0; i < route.length - 1; i++) {
    const a = route[i], b = route[i + 1];
    const dx = (b[1] - a[1]) * latitudeScale, dy = b[0] - a[0], denom = dx * dx + dy * dy;
    const x = (point[1] - a[1]) * latitudeScale, y = point[0] - a[0];
    const t = denom ? Math.max(0, Math.min(1, (x * dx + y * dy) / denom)) : 0;
    const meters = cumulative[i] + (cumulative[i + 1] - cumulative[i]) * t;
    const d = ((x - dx * t) ** 2 + (y - dy * t) ** 2) * metersPerDegree ** 2;
    if (d < closest) { closest = d; closestAt = meters; }
    if (meters < previous.meters - 30 || meters > previous.meters + maxAdvance) continue;
    if (d < best) { best = d; at = meters; }
  }
  let rejoining: ProgressState['rejoining'];
  if (best > limit ** 2 && previous.outside >= 2 && closestAt > previous.meters &&
    closest <= Math.max(18, fix.accuracy * 1.25) ** 2) {
    const earlier = previous.rejoining;
    const elapsed = earlier ? (fix.timestamp - earlier.timestamp) / 1000 : 0;
    const jump = earlier ? closestAt - earlier.meters : 0;
    if (elapsed >= 0.65 && elapsed <= 8 && jump >= -12 && jump <= Math.max(35, elapsed * 35 + fix.accuracy)) {
      best = closest; at = closestAt;
    } else {
      rejoining = { meters: closestAt, timestamp: fix.timestamp };
    }
  }
  const outside = best > limit ** 2 ? previous.outside + 1 : 0;
  const meters = outside ? previous.meters : Math.max(previous.meters, at);
  const nearEnd = !outside && total - meters <= 50 && haversineMeters(point, route.at(-1)!) <= 25 ? previous.nearEnd + 1 : 0;
  return { meters, timestamp: fix.timestamp, outside, nearEnd, arrived: nearEnd >= 2, ...(rejoining ? { rejoining } : {}) };
}
