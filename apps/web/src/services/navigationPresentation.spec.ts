import { describe, expect, it } from 'vitest';
import { initialProgress } from './navigationProgress';
import { navigationGuidance, navigationManeuverIcon, navigationSummary } from './navigationPresentation';
import type { NavRoute } from './journeyNavigation';
const route = (): NavRoute => ({ id: 'test-route', distance_m: 333, duration_seconds: 80, polyline: [[10, 106], [10.001, 106], [10.002, 106], [10.003, 106]], steps: [
  { offset: 0, action: 'depart', direction: '', instruction: 'Khởi hành.' }, { offset: 1, action: 'turn', direction: 'right', instruction: 'Rẽ phải vào đường mẫu.' },
  { offset: 2, action: 'turn', direction: 'left', instruction: 'Rẽ trái vào đường kế tiếp.' }, { offset: 3, action: 'arrive', direction: '', instruction: 'Đến điểm đã chọn.' },
] });
const model = () => ({ route: route(), guiding: true, quality: true, progress: initialProgress() });
describe('guidance header presentation', () => {
  it('uses the upcoming route action and along-route distance, retaining the following close maneuver', () => {
    const m = model(); m.progress.meters = 60; const before = JSON.stringify(m), detail = navigationGuidance(m)!;
    expect(detail.state).toBe('ready'); expect(detail.action).toBe('turn'); expect(detail.direction).toBe('right');
    expect(detail.distance).toBeGreaterThan(50); expect(detail.distance).toBeLessThan(52);
    expect(detail.following).toContain('Rẽ trái'); expect(navigationSummary(m)).toContain(detail.instruction); expect(JSON.stringify(m)).toBe(before);
  });
  it('does not advertise an old arrow, distance or second maneuver during poor GPS and off-route states', () => {
    const m = model(); m.quality = false;
    expect(navigationGuidance(m)).toEqual({ state: 'waiting', instruction: 'Chờ GPS chính xác để chỉ dẫn', distance: null, action: '', direction: '', following: null });
    m.quality = true; m.progress.outside = 3; expect(navigationGuidance(m)?.state).toBe('off-route'); expect(navigationGuidance(m)?.distance).toBeNull();
  });
  it('retains the existing preview and arrival semantics without ending a journey', () => {
    const m = model(); m.guiding = false; expect(navigationGuidance(m)).toBeNull(); expect(navigationSummary(m)).toBe('Xem tuyến · 330 m');
    m.guiding = true; m.progress.arrived = true; m.quality = false; expect(navigationGuidance(m)?.state).toBe('arrived'); expect(navigationSummary(m)).toBe('Đã đến gần điểm đến');
    expect(navigationGuidance({ ...m, route: null })).toBeNull(); expect(navigationSummary({ ...m, route: null })).toBe('');
  });
  it('omits a following instruction at the same offset or farther than the presentation horizon', () => {
    const m = model(); m.route.steps[2].offset = 1; expect(navigationGuidance(m)?.following).toBeNull();
    m.route.steps[2].offset = 3; expect(navigationGuidance(m)?.following).toBeNull();
  });
  it('advances the displayed action consistently with route progress', () => {
    const m = model(); m.progress.meters = 130; expect(navigationGuidance(m)?.instruction).toContain('Rẽ trái');
    m.progress.meters = 330; expect(navigationGuidance(m)?.following).toBeNull();
  });
  it.each([['turn','left','left'],['turn','right','right'],['continue','','straight'],['uTurn','left','uturn'],['roundaboutExit','right','roundabout'],['arrive','','arrive'],['future-action','left','unknown'],['turn','unknown','unknown']])('does not infer unsupported maneuver meaning for %s/%s', (action, direction, expected) => {
    expect(navigationManeuverIcon(action, direction)).toBe(expected);
  });
});
