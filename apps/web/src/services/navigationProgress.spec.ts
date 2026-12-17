import { describe, expect, it } from 'vitest';
import { advanceNavigation, initialProgress, navigationMeasure } from './navigationProgress';
import { navigationError, preferredNavigationFix, usableOrigin, usableSearchContext, validNavPlan } from './journeyNavigation';
import { ApiError } from '@/lib/apiClient';
import type { DeviceFix } from './deviceLocation';
const path: [number, number][] = [[10, 106], [10.001, 106], [10.002, 106]];
const fix = (latitude: number, timestamp: number, longitude = 106): DeviceFix => ({ latitude, longitude, timestamp, accuracy: 5 });
describe('conservative navigation', () => {
  it('explains unavailable Vietnamese instructions without revealing upstream text or changing other failures', () => {
    expect(navigationError(new ApiError(503, 'NAV_INSTRUCTIONS_UNAVAILABLE', 'private upstream text'))).toBe('Chưa nhận được chỉ dẫn tiếng Việt cho tuyến này. Vui lòng thử lại sau.');
    expect(navigationError(new ApiError(503, 'NAVIGATION_UNAVAILABLE', 'private upstream text'))).toContain('kiểm tra kết nối');
    expect(navigationError(new ApiError(422, 'NAV_ROUTE_NOT_FOUND', 'private upstream text'))).toContain('phù hợp với phương tiện');
  });
  it('permits a coarse recent search bias without relaxing route or guidance freshness', () => {
    const now = Date.now(), context = { ...fix(10, now - 60000), accuracy: 1200 };
    expect(usableSearchContext(context, now)).toBe(true); expect(usableOrigin(context, now)).toBe(false);
    expect(usableSearchContext({ ...context, timestamp: now - 300001 }, now)).toBe(false); expect(usableSearchContext({ ...context, accuracy: 5001 }, now)).toBe(false);
  });
  it('keeps a recent accurate origin when a newer coarse GPS sample arrives', () => {
    const now = Date.now();
    const manual = fix(10, now - 2000);
    const coarse = { ...fix(11, now), accuracy: 800 };
    expect(preferredNavigationFix(coarse, manual, now)).toEqual(manual);
    expect(preferredNavigationFix(coarse, manual, now + 31_000)).toEqual(coarse);
    expect(preferredNavigationFix(fix(11, now), manual, now)?.latitude).toBe(11);
  });
  it('advances monotonically, does not skip ahead on a jump or old timestamp', () => {
    const first = advanceNavigation(path, fix(10, 1000), initialProgress());
    const next = advanceNavigation(path, fix(10.0005, 3000), first);
    expect(next.meters).toBeGreaterThan(50);
    expect(advanceNavigation(path, fix(10, 3000), next)).toBe(next);
    expect(advanceNavigation(path, fix(10, 4000), next).meters).toBe(next.meters);
    expect(advanceNavigation(path, fix(10.002, 4000), first).arrived).toBe(false);
  });
  it('requires multiple off-route samples and two near-end samples before arrival', () => {
    let p = initialProgress();
    for (let i = 1; i <= 3; i++) p = advanceNavigation(path, fix(10, i * 2000, 106.01), p);
    expect(p.outside).toBe(3); expect(p.meters).toBe(0); expect(p.arrived).toBe(false);
    p = advanceNavigation(path, fix(10.001, 10000), p);
    p = advanceNavigation(path, fix(10.002, 14000), p); expect(p.arrived).toBe(false);
    p = advanceNavigation(path, fix(10.002, 16000), p); expect(p.arrived).toBe(true);
    expect(navigationMeasure(path).at(-1)).toBeGreaterThan(200);
  });
  it('rejoins a forward portion of the old route after two consistent fixes, without jumping at a single fix', () => {
    const longer: [number, number][] = [[10,106], [10.002,106], [10.004,106], [10.006,106]];
    let progress = advanceNavigation(longer, fix(10, 1000), initialProgress());
    progress = advanceNavigation(longer, fix(10.0005, 3000), progress);
    for (let i = 0; i < 3; i++) progress = advanceNavigation(longer, fix(10.003, 5000 + i * 2000, 106.002), progress);
    const provisional = advanceNavigation(longer, fix(10.004, 11000), progress);
    expect(provisional.meters).toBe(progress.meters);
    expect(provisional.rejoining).toBeDefined();
    const rejoined = advanceNavigation(longer, fix(10.0041, 13000), provisional);
    expect(rejoined.outside).toBe(0);
    expect(rejoined.meters).toBeGreaterThan(450);
  });
  it('distinguishes approximate preview from guidance and rejects stale/future/invalid fixes', () => {
    const now = 100000, x = { ...fix(10, now), accuracy: 70 };
    expect(usableOrigin(x, now)).toBe(true); expect(usableOrigin(x, now, 50, 15000)).toBe(false);
    expect(usableOrigin({ ...x, timestamp: now - 30001 }, now)).toBe(false);
    expect(usableOrigin({ ...x, timestamp: now + 1001 }, now)).toBe(false);
    expect(usableOrigin({ ...x, latitude: NaN }, now)).toBe(false);
  });
  it('accepts only real HERE shape with valid coordinates and maneuver offsets', () => {
    const p = { provider: 'here', traffic_used: false, transport_mode: 'scooter', routes: [{ id: 'r', polyline: path, distance_m: 223, duration_seconds: 60, steps: [{ offset: 0, action: 'depart', direction: '', instruction: 'Đi tiếp' }] }] };
    expect(validNavPlan(p)).toBe(true); expect(validNavPlan({ ...p, provider: 'mock' })).toBe(false);
    p.routes[0].steps[0].offset = 4; expect(validNavPlan(p)).toBe(false);
  });
});
