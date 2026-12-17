import { describe, expect, it } from 'vitest';
import { createRoadSafetyFixture } from '../qa/roadSafetyFixture';
import { evaluateRoadSafety, safetyAnchorMeters, safetyMeasure, unavailableRoadSafetySource } from './roadSafety';

const evaluate = (remaining = 800) => { const f = createRoadSafetyFixture(); return { ...f, result: evaluateRoadSafety(f.route, f.catalog, f.position(remaining), 'scooter', f.now, 'fixture') }; };
describe('route safety lookahead with an explicitly synthetic source', () => {
  it.each([1200, 1001, 1000, 800, 450])('starts the warning at the inclusive 1km boundary: %sm', remaining => {
    const { result } = evaluate(remaining); expect(result.status).toBe('ready');
    expect(result.alerts.some(a => a.event.id === 'ahead-40')).toBe(remaining <= 1000);
    if (remaining <= 1000) expect(result.alerts.find(a => a.event.id === 'ahead-40')?.distanceM).toBeCloseTo(remaining, 6);
    if (remaining === 1200) expect(result.prepared).toBe(1);
  });
  it('retains each nearby sign with its own distance on a curved route', () => {
    const { result } = evaluate(780); expect(result.alerts.map(a => a.event.id)).toEqual(['ahead-40', 'road-work', 'ahead-30']);
    result.alerts.forEach((a, i) => expect(a.distanceM).toBeCloseTo(780 + i * 60, 6));
    const f = createRoadSafetyFixture(), chord = safetyMeasure({ ...f.route, points: [f.route.points[0], f.route.points[3]] }).at(-1)!;
    expect(safetyMeasure(f.route).at(-1)!).toBeGreaterThan(chord + 100);
  });
  it('does not warn about opposite, parallel, other-level or wrong-vehicle signs', () => {
    const f = evaluate(780); expect(f.result.alerts.map(a => a.event.id)).not.toContain('car-only');
    const car = evaluateRoadSafety(f.route, f.catalog, f.position(780), 'car', f.now, 'fixture');
    expect(car.alerts.map(a => a.event.id)).toContain('car-only');
    expect(car.alerts.some(a => ['opposite', 'parallel', 'bridge'].includes(a.event.id))).toBe(false);
  });
  it('does not apply an upcoming limit until its effect starts, and does not retain passed signs', () => {
    const f = evaluate(450); expect(f.result.currentLimit).toBe(60); expect(f.result.upcomingLimit?.event.limitKmh).toBe(40);
    const after = evaluateRoadSafety(f.route, f.catalog, f.position(-1), 'scooter', f.now, 'fixture');
    expect(after.currentLimit).toBe(40); expect(after.alerts.some(a => a.event.id === 'ahead-40')).toBe(false); expect(after.upcomingLimit?.event.limitKmh).toBe(30);
    const next = evaluateRoadSafety(f.route, f.catalog, f.position(-121), 'scooter', f.now, 'fixture'); expect(next.currentLimit).toBe(30);
  });
  it('returns unknown after explicit effect range ends or active limits conflict', () => {
    const f = createRoadSafetyFixture(); f.catalog.events = [f.catalog.events[0]];
    expect(evaluateRoadSafety(f.route, f.catalog, f.position(-1), 'scooter', f.now, 'fixture').currentLimit).toBeNull();
    f.catalog.events.push(f.event('conflict', 0, 'Giới hạn mẫu khác', 'speed_limit', 50, f.firstMeters));
    const conflict = evaluateRoadSafety(f.route, f.catalog, f.position(450), 'scooter', f.now, 'fixture'); expect(conflict.conflict).toBe(true); expect(conflict.currentLimit).toBeNull();
  });
  it.each(['old', 'future', 'accuracy', 'confidence', 'heading', 'parallel', 'layer', 'negative', 'nonfinite', 'missing'])('does not publish confident alerts with uncertain position: %s', kind => {
    const f = createRoadSafetyFixture(), p = f.position(450);
    if (kind === 'old') p.timestamp -= 15001; if (kind === 'future') p.timestamp += 1001;
    if (kind === 'accuracy') p.accuracyM = 51; if (kind === 'confidence') p.confidence = .89;
    if (kind === 'heading') p.heading = p.heading! + 180; if (kind === 'parallel') p.roadLinkId = 'other';
    if (kind === 'layer') p.layer = 'bridge'; if (kind === 'negative') p.routeDistanceM = -1; if (kind === 'nonfinite') p.routeDistanceM = NaN;
    const result = evaluateRoadSafety(f.route, f.catalog, kind === 'missing' ? null : p, 'scooter', f.now, 'fixture');
    expect(result.status).toBe('uncertain'); expect(result.alerts).toEqual([]); expect(result.currentLimit).toBeNull();
  });
  it.each(['expired', 'future', 'version', 'route', 'shape', 'edge', 'duplicate', 'invalid-anchor', 'invalid-speed'])('rejects invalid or unrelated catalogs: %s', kind => {
    const f = createRoadSafetyFixture(), c = f.catalog;
    if (kind === 'expired') c.validUntil = f.now; if (kind === 'future') c.validFrom = f.now + 1;
    if (kind === 'version') c.version = ''; if (kind === 'route') c.route.id = 'another'; if (kind === 'shape') c.route.points[1][0] += .01;
    if (kind === 'edge') c.route.edges[0].layer = 'bridge'; if (kind === 'duplicate') c.events.push(structuredClone(c.events[0]));
    if (kind === 'invalid-anchor') c.events[0].anchor.fraction = 2; if (kind === 'invalid-speed') c.events[0].limitKmh = 0;
    expect(evaluateRoadSafety(f.route, c, f.position(450), 'scooter', f.now, 'fixture').status).toBe('unavailable');
  });
  it('filters an expired individual event without discarding other valid signs', () => {
    const f = createRoadSafetyFixture(); f.catalog.events.find(e => e.id === 'road-work')!.validUntil = f.now;
    expect(evaluateRoadSafety(f.route, f.catalog, f.position(450), 'scooter', f.now, 'fixture').alerts.map(a => a.event.id)).toEqual(['ahead-40', 'ahead-30']);
  });
  it('does not confuse future curve direction with the current heading', () => {
    const f = createRoadSafetyFixture(), p = f.position(800); expect(p.heading).toBeGreaterThan(80);
    expect(evaluateRoadSafety(f.route, f.catalog, p, 'scooter', f.now, 'fixture').alerts[0].event.id).toBe('ahead-40');
  });
  it('never enables a fixture in live mode, changes its inputs, or calls a real source', async () => {
    const f = createRoadSafetyFixture(), p = f.position(450), before = JSON.stringify([f.route, f.catalog, p]);
    expect(evaluateRoadSafety(f.route, f.catalog, p, 'scooter', f.now).status).toBe('unavailable');
    expect(await unavailableRoadSafetySource.load(f.route, new AbortController().signal)).toBeNull();
    evaluateRoadSafety(f.route, f.catalog, p, 'scooter', f.now, 'fixture'); expect(JSON.stringify([f.route, f.catalog, p])).toBe(before);
    expect(safetyAnchorMeters(f.catalog.events[1].anchor, safetyMeasure(f.route))).toBeCloseTo(f.firstMeters, 8);
  });
});
