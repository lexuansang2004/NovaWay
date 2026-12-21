import type { useJourneyNavigation } from './useJourneyNavigation';
import { navigationMeasure } from './navigationProgress';
export const navDistance = (m: number) => m < 1000 ? Math.round(m / 10) * 10 + ' m' : (m / 1000).toFixed(1) + ' km';
export const navDuration = (s: number, unit = 'phút') => Math.max(1, Math.ceil(s / 60)) + ' ' + unit;
type Model = Pick<ReturnType<typeof useJourneyNavigation>, 'route' | 'guiding' | 'progress' | 'quality'> & Partial<Pick<ReturnType<typeof useJourneyNavigation>, 'rerouting' | 'busy'>>;
export interface GuidanceDetail {
  state: 'ready' | 'waiting' | 'off-route' | 'rerouting' | 'arrived';
  remainingSeconds?: number;
  remainingMeters?: number;
  instruction: string; distance: number | null; action: string; direction: string; following: string | null;
}
export function navigationGuidance(nav: Model): GuidanceDetail | null {
  if (!nav.route || !nav.guiding) return null;
  const status = (state: GuidanceDetail['state'], instruction: string): GuidanceDetail => ({ state, instruction, distance: null, action: '', direction: '', following: null });
  if (nav.progress.arrived) return status('arrived', 'Đã đến gần điểm đến');
  if (nav.rerouting || nav.busy) return status('rerouting', 'Đang tính lại tuyến');
  if (nav.progress.recovery) return status('waiting', 'Đang xác nhận lại vị trí GPS');
  if (!nav.quality) return status('waiting', 'Chờ GPS chính xác để chỉ dẫn');
  if (nav.progress.outside >= 3) return status('off-route', 'Bạn có thể đã ra ngoài tuyến');
  const route = nav.route, measure = navigationMeasure(route.polyline);
  const found = route.steps.findIndex(s => measure[s.offset] > nav.progress.meters + 8), index = found < 0 ? route.steps.length - 1 : found;
  const step = route.steps[index], next = route.steps[index + 1];
  const gap = next ? measure[next.offset] - measure[step.offset] : 0;
  const length = measure.at(-1) ?? 0;
  const seconds = length > 0 ? route.duration_seconds * Math.max(0, 1 - nav.progress.meters / length) : route.duration_seconds;
  return { state: 'ready', instruction: step.instruction, distance: Math.max(0, measure[step.offset] - nav.progress.meters), action: step.action, direction: step.direction, remainingSeconds: seconds, remainingMeters: Math.max(0, length - nav.progress.meters),
    following: gap > 0 && gap <= 150 ? `Sau đó ${navDistance(gap)}, ${next.instruction}` : null };
}
export function navigationManeuverIcon(action: string, direction: string): 'left' | 'right' | 'straight' | 'uturn' | 'roundabout' | 'arrive' | 'unknown' {
  const kind = action.toLowerCase();
  if (kind.startsWith('roundabout')) return 'roundabout';
  if (kind === 'uturn') return 'uturn';
  if (kind === 'arrive') return 'arrive';
  if (kind === 'continue') return 'straight';
  if (['turn', 'keep', 'exit', 'ramp'].includes(kind) && ['left', 'right'].includes(direction)) return direction as 'left' | 'right';
  return 'unknown';
}
export function navigationSummary(nav: Model) {
  if (!nav.route) return '';
  const detail = navigationGuidance(nav);
  return detail ? detail.distance === null ? detail.instruction : navDistance(detail.distance) + ' · ' + detail.instruction : 'Xem tuyến · ' + navDistance(nav.route.distance_m);
}
