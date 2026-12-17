import { describe, expect, it, vi } from 'vitest';
import type { MotionHeading } from './deviceMotion';
import { COLLISION_POLICY_VERSION, COLLISION_DISTANCE_CUSHION_M, COLLISION_TIME_CUSHION_S,
  collisionSpeedMpsFromKmh, evaluateCollisionRisk, solveCollisionContact,
  type CollisionInput, type CollisionTrack, type CollisionPolicy, type CollisionVector } from './radarCollisionRisk';

const now = 100_000;
type Mutable<T> = T extends readonly (infer E)[] ? Mutable<E>[] : T extends object ? { -readonly [P in keyof T]: Mutable<T[P]> } : T;
const policy: CollisionPolicy = { version: COLLISION_POLICY_VERSION, predictionHorizonS: 10,
  maxEgoAgeMs: 1000, maxEntityAgeMs: 1000, allowedTimestampSkewMs: 100,
  maxPositionAccuracyM: 0.2, maxSpeedMps: 100, maxModelRangeM: 1000, maxAbsLatitudeDeg: 80, maxPlanarityErrorM: 0.2 };
// Equatorial ECEF East displacement is exactly a*sin(longitude); independent fixture construction.
const east = (m: number) => ({ latitude: 0, longitude: Math.asin(m / 6378137) * 180 / Math.PI });
const velocity = (speedMps: number, degrees = 90, timestamp = now) => ({ kind: 'velocity' as const, timestamp, validity: 'valid' as const,
  speedMps, heading: { degrees, source: 'simulation' as const, quality: 'simulation' as const, timestamp } });
const geometry = () => ({ radiusM: 1, source: 'simulation' as const, quality: 'simulation' as const });
const body = () => ({ position: east(0), source: 'simulation' as const, quality: 'simulation' as const, positionAccuracyM: 0.1,
  surface: 'synthetic-common-surface' as const, surfaceId: 'fixture-road-A', geometry: geometry(), motion: velocity(10) });
function track(distance = 50, id = 'obstacle'): CollisionTrack {
  return { ...body(), id, type: 'STATIC_OBSTACLE', position: east(distance), observedAt: now,
    motion: { kind: 'confirmed-static', validity: 'valid', timestamp: now } };
}
function input(tracks: readonly CollisionTrack[] = [track()]): Mutable<CollisionInput> {
  return { scope: 'simulation', nowMs: now, policy: { ...policy }, ego: { ...body(), timestamp: now }, tracks: structuredClone(tracks) } as Mutable<CollisionInput>;
}
const first = (i: CollisionInput) => evaluateCollisionRisk(i).tracks[0];
const v = (east: number, north = 0): CollisionVector => ({ east, north });
const solve = (r: CollisionVector, u: CollisionVector, radius = 2, horizon = 10) => solveCollisionContact(r, u, radius, horizon);
const clone = () => structuredClone(input());
const noEmergency = (i: CollisionInput) => expect(evaluateCollisionRisk(i).tracks.every(t => !t.emergencyEligible)).toBe(true);

describe('relative motion and FIRST contact, not closest approach or ego speed', () => {
  it.each([
    ['static obstacle', v(50), v(-10), 4.8],
    ['slower vehicle ahead: closing speed five', v(50), v(-5), 9.6],
    ['opposite direction: closing speed thirty', v(50), v(-30), 1.6],
    ['sudden obstacle', v(12), v(-10), 1],
    ['stationary ego and approaching object', v(12), v(-5), 2],
    ['northward approach', v(0, 52), v(0, -10), 5],
    ['negative position: eastward approach', v(-52), v(10), 5],
  ] as const)('%s', (_name, r, u, seconds) => {
    const result = solve(r, u); expect(result.ttc).toMatchObject({ status: 'VALID', seconds, reason: 'FUTURE_CONTACT' });
    expect(result.approaching).toBe(true);
    expect(result.closestApproachTimeS).toBeGreaterThan(seconds);
  });
  it.each([
    ['same speed same direction', v(15), v(0)], ['moving away', v(15), v(5)],
    ['parallel with lateral separation', v(20, 3), v(-5)],
    ['opposite direction on separated path', v(50, 5), v(-30)],
    ['stationary ego and static object', v(15), v(0)],
    ['crossing before ego arrives', v(20, -10), v(-10, 10)],
    ['crossing after ego passes', v(20, -40), v(-10, 10)],
  ] as const)('%s has no intersection in the horizon', (_name, r, u) => {
    expect(solve(r, u).ttc).toMatchObject({ status: 'NO_PREDICTED_COLLISION', seconds: null });
  });
  it('pedestrian crossing uses BOTH velocity components and contact radius', () => {
    const result = solve(v(20, -20), v(-10, 10));
    expect(result.ttc.status).toBe('VALID'); expect(result.ttc.seconds).toBeCloseTo(2 - 2 / Math.sqrt(200), 12);
    expect(result.closestApproachTimeS).toBe(2); expect(result.closestApproachDistanceM).toBe(0);
  });
  it('true tangent has one contact; near miss is not converted into collision', () => {
    expect(solve(v(10, 2), v(-1)).ttc).toMatchObject({ status: 'VALID', seconds: 10 });
    expect(solve(v(10, 2.001), v(-1)).ttc.status).toBe('NO_PREDICTED_COLLISION');
    expect(solve(v(10, 2 + 1e-13), v(-1)).ttc).toMatchObject({ status: 'UNKNOWN', reason: 'TANGENCY_UNRESOLVED' });
    expect(solve(v(10, 2 - 1e-13), v(-1)).ttc.status).toBe('UNKNOWN');
  });
  it.each([[9.999, 'NO_PREDICTED_COLLISION'], [10, 'VALID'], [10.001, 'VALID']] as const)('horizon%s includes first contact only when inside', (horizon, status) => {
    expect(solve(v(12), v(-1), 2, horizon).ttc.status).toBe(status);
  });
  it.each([v(0), v(1), v(2)])('confirmed current contact%s is TTC0', r => {
    expect(solve(r, v(-1)).ttc).toEqual({ status: 'VALID', seconds: 0, reason: 'CURRENT_CONTACT' });
  });
  it('contact moving away and stationary contact remain distinct from approaching', () => {
    for (const u of [v(1), v(0)]) expect(solve(v(1), u)).toMatchObject({ approaching: false, ttc: { status: 'VALID', seconds: 0 } });
    expect(solve(v(0), v(1)).approaching).toBe(false);
    expect(solve(v(1), v(-1)).approaching).toBe(true);
  });
  it('does not collapse a tiny positive gap into TTC0 or a tiny velocity into zero', () => {
    expect(solve(v(2 + 1e-8), v(-1)).ttc.seconds).toBeGreaterThan(0);
    expect(solve(v(10), v(-1e-10)).ttc).toMatchObject({ status: 'UNKNOWN', seconds: null, reason: 'RELATIVE_VELOCITY_UNRESOLVED' });
  });
  it('stable root avoids cancellation at extreme closing speeds', () => {
    const s = solve(v(1000), v(-1e9)); expect(s.ttc.status).toBe('VALID'); expect(s.ttc.seconds).toBeCloseTo(998 / 1e9, 18);
  });
  it('does not overflow the discriminant product into a fake zero TTC', () => {
    const s = solve(v(10), v(-1e154)); expect(s.ttc.status).toBe('VALID');
    expect(s.ttc.seconds).toBeGreaterThan(0); expect(s.ttc.seconds! / 8e-154).toBeCloseTo(1, 12);
    const unresolved = solve(v(1e-200), v(-1), 1e-201);
    expect(unresolved.ttc).toMatchObject({ status: 'UNKNOWN', seconds: null });
  });
  it.each([null, undefined, v(NaN), v(Infinity), { east: 1 }, v(1e308)])('invalid/nonfinite r%j does not create a value', r => {
    expect(solve(r as CollisionVector, v(-1)).ttc).toMatchObject({ status: 'INVALID_INPUT', seconds: null });
  });
  it.each([null, undefined, v(NaN), v(Infinity), v(1e308)])('invalid/nonfinite u%j', u => {
    expect(solve(v(10), u as CollisionVector).ttc.status).toBe('INVALID_INPUT');
  });
  it.each([null, undefined, 0, -1, NaN, Infinity])('invalid radius%s', radius => {
    expect(solveCollisionContact(v(10), v(-1), radius as number, 10).ttc.status).toBe('INVALID_INPUT');
  });
  it.each([null, undefined, 0, -1, NaN, Infinity])('invalid horizon%s', h => {
    expect(solveCollisionContact(v(10), v(-1), 2, h as number).ttc.status).toBe('INVALID_INPUT');
  });
});

describe('quality-gated geographic engine and velocity frame', () => {
  it('static ahead: ECEF/ENU meters, relative vector, circle distance and TTC', () => {
    const result = first(input()); expect(result.relativePositionM!.east).toBeCloseTo(50, 9);
    expect(result.relativePositionM!.north).toBeCloseTo(0, 9);
    expect(result.relativeVelocityMps!.east).toBeCloseTo(-10, 12);
    expect(result.effectiveDistanceM).toBeCloseTo(48, 9);
    expect(result.ttc.seconds).toBeCloseTo(4.8, 9); expect(result.risk).toBe('PREDICTED_COLLISION');
    expect(result.emergencyEligible).toBe(false);
    expect(result.observedGeographicDistanceM).not.toBe(result.centerDistanceM);
  });
  it.each([0, 90, 180, 270])('heading%s maps to East/North with correct sign', degrees => {
    const i = clone(); i.ego.motion = velocity(10, degrees);
    const result = first(i), rad = degrees * Math.PI / 180;
    expect(result.relativeVelocityMps!.east).toBeCloseTo(-10 * Math.sin(rad), 12);
    expect(result.relativeVelocityMps!.north).toBeCloseTo(-10 * Math.cos(rad), 12);
  });
  it('same numerical speed/heading at distinct positions uses distinct local EN bases', () => {
    const i = input([{ ...track(500), type: 'DYNAMIC_OBJECT', motion: velocity(10) }]);
    const result = first(i);
    expect(result.relativeVelocityMps!.east).toBeCloseTo(10 * Math.cos(i.tracks[0].position.longitude * Math.PI / 180) - 10, 12);
    expect(result.ttc.status).toBe('NO_PREDICTED_COLLISION'); expect(result.emergencyEligible).toBe(false);
  });
  it.each([
    ['same speed', 15, 10, 90, false], ['slower car', 22, 5, 90, true],
    ['moving away', 15, 15, 90, false], ['opposite direction', 50, 20, 270, true],
  ] as const)('%s dynamic track', (_name, distance, speed, heading, emergency) => {
    const r = first(input([{ ...track(distance), type: 'DYNAMIC_OBJECT', motion: velocity(speed, heading) }]));
    expect(r.emergencyEligible).toBe(emergency);
  });
  it('stationary ego: static has no TTC, incoming dynamic still has one', () => {
    const i = input([track(12)]); i.ego.motion = velocity(0);
    expect(first(i).ttc.status).toBe('NO_PREDICTED_COLLISION');
    const moving = first({ ...i, tracks: [{ ...track(12), type: 'DYNAMIC_OBJECT', motion: velocity(5, 270) }] });
    expect(moving.ttc.seconds).toBeCloseTo(2, 7); expect(moving.emergencyEligible).toBe(true);
  });
  it.each([[-20, 'VALID'], [-10, 'NO_PREDICTED_COLLISION'], [-40, 'NO_PREDICTED_COLLISION']] as const)('crossing track at north%s: synchronized arrival matters', (north, status) => {
    const position = { latitude: north / 110574.2758, longitude: 20 / 111319.4908 };
    const r = first(input([{ ...track(), position, type: 'DYNAMIC_OBJECT', motion: velocity(10, 0) }]));
    expect(r.ttc.status).toBe(status); expect(r.emergencyEligible).toBe(status === 'VALID');
    if (status === 'VALID') expect(r.ttc.seconds).toBeCloseTo(2 - Math.sqrt(2) / 10, 6);
  });
  it('geographic parallel lanes stay noncolliding even within30m', () => {
    const position = { latitude: 3 / 110574.2758, longitude: 20 / 111319.4908 };
    const r = first(input([{ ...track(), position, type: 'DYNAMIC_OBJECT', motion: velocity(5) }]));
    expect(r.centerDistanceM).toBeLessThan(30); expect(r.ttc.status).toBe('NO_PREDICTED_COLLISION'); expect(r.emergencyEligible).toBe(false);
  });
  it('overlap moving away is current contact but never an upcoming Emergency', () => {
    for (const speed of [10, 15]) {
      const r = first(input([{ ...track(1), type: 'DYNAMIC_OBJECT', motion: velocity(speed) }]));
      expect(r.ttc.seconds).toBe(0); expect(r.emergencyEligible).toBe(false);
      expect(r.risk).toBe('CURRENT_CONTACT_NOT_APPROACHING');
    }
    const i = input([track(0)]); expect(first(i).emergencyEligible).toBe(false);
    expect(first(input([track(1)])).emergencyEligible).toBe(true);
  });
  it.each(['TRAFFIC_SIGN', 'ROAD_HAZARD'] as const)('%s is excluded regardless of proximity', type => {
    expect(first(input([{ ...track(1), type, motion: null, geometry: null }]))).toMatchObject({ risk: 'NOT_APPLICABLE', emergencyEligible: false, ttc: { status: 'UNKNOWN', reason: 'ENTITY_TYPE_EXCLUDED' } });
  });
  it('aligns unequal sample epochs with supplied velocities without overwriting observed positions', () => {
    const i = clone(); i.ego.timestamp = now - 100; i.ego.motion = velocity(10, 90, now - 100);
    const r = first(i); expect(r.alignmentS).toEqual({ ego: 0.1, entity: 0 });
    expect(r.relativePositionM!.east).toBeCloseTo(49, 9); expect(r.ttc.seconds).toBeCloseTo(4.7, 9);
    expect(i.ego.position).toEqual(east(0));
  });
  it('aligns a dynamic object as well as ego to the evaluation time', () => {
    const i = input([{ ...track(50), type: 'DYNAMIC_OBJECT', observedAt: now - 100, motion: velocity(5, 270, now - 100) }]);
    const r = first(i); expect(r.alignmentS).toEqual({ ego: 0, entity: 0.1 });
    expect(r.relativePositionM!.east).toBeCloseTo(49.5, 7);
    expect(r.ttc.seconds).toBeCloseTo(47.5 / 15, 7);
  });
  it('accepts negative coordinates and the short dateline crossing', () => {
    const i = input([track(25)]); i.ego.position = { latitude: -10, longitude: -20 };
    i.tracks[0].position = { latitude: -10, longitude: -19.9998 };
    expect(first(i).ttc.status).toBe('VALID');
    i.ego.position = { latitude: 0, longitude: 179.9999 };
    i.tracks[0].position = { latitude: 0, longitude: -179.9999 };
    expect(first(i).centerDistanceM).toBeCloseTo(22.263898, 5); expect(first(i).emergencyEligible).toBe(true);
  });
  it('rejects polar, far-away, excessive Up loss and horizon escape from local model', () => {
    const polar = clone(); polar.ego.position = { latitude: 89, longitude: 0 }; polar.tracks[0].position = { latitude: 89, longitude: 0.001 };
    const far = input([track(1001)]);
    const up = input([track(500)]); up.policy.maxPlanarityErrorM = 0.001;
    const escape = clone(); escape.ego.motion = velocity(100); escape.policy.predictionHorizonS = 11;
    for (const i of [polar, far, up, escape]) expect(first(i)).toMatchObject({ emergencyEligible: false, ttc: { status: 'UNKNOWN', reason: 'OUTSIDE_LOCAL_MODEL' } });
  });
});

describe('strict Emergency boundaries with independent branches', () => {
  it.each([[29.99, true], [30, false], [30.01, false]] as const)('effective distance%s (TTC safely above2.5s)', (distance, eligible) => {
    const i = input([track(distance + 2)]); i.ego.motion = velocity(1); i.policy.predictionHorizonS = 40;
    const r = first(i); expect(r.effectiveDistanceM).toBeCloseTo(distance, 9); expect(r.ttc.seconds).toBeGreaterThan(2.5);
    expect(r.emergencyEligible).toBe(eligible); expect(r.eligibilityReasons).toEqual(eligible ? ['EFFECTIVE_DISTANCE_LT_30M'] : []);
  });
  it.each([[2.49, true], [2.5, false], [2.51, false]] as const)('TTC%s (distance safely above30m)', (seconds, eligible) => {
    const i = input([track(seconds * 20 + 2)]); i.ego.motion = velocity(20);
    const r = first(i); expect(r.ttc.seconds).toBeCloseTo(seconds, 10); expect(r.effectiveDistanceM).toBeGreaterThan(30);
    expect(r.emergencyEligible).toBe(eligible); expect(r.eligibilityReasons).toEqual(eligible ? ['TTC_LT_2_5S'] : []);
  });
  it('conservative cushions cannot expand the region or hide values beyond resolution', () => {
    for (const [delta, eligible] of [[-0.25, false], [-4, true], [4, false]] as const) {
      const distance = 30 + delta * COLLISION_DISTANCE_CUSHION_M;
      const i = input([track(distance + 2)]); i.ego.motion = velocity(1); i.policy.predictionHorizonS = 40;
      expect(first(i).emergencyEligible).toBe(eligible);
      const seconds = 2.5 + delta * COLLISION_TIME_CUSHION_S;
      const j = input([track(seconds * 20 + 2)]); j.ego.motion = velocity(20);
      expect(first(j).emergencyEligible).toBe(eligible);
    }
  });
  it('near-but-nonintersecting and beyond-horizon proximity do not qualify', () => {
    const i = input([track(25)]); i.ego.motion = velocity(10, 0); noEmergency(i);
    i.ego.motion = velocity(1, 90); noEmergency(i); expect(first(i).ttc.reason).toBe('OUTSIDE_PREDICTION_HORIZON');
  });
});

// Test setup mutations are intentional; public input contracts remain readonly.
const mutate = (fn: (i: Mutable<CollisionInput>) => void) => { const i = clone() as Mutable<CollisionInput>; fn(i); return i as CollisionInput; };

describe('missing, invalid, untrusted and asynchronous input', () => {
  it.each([null, undefined, {}])('handles malformed input%j', i => {
    expect(evaluateCollisionRisk(i as CollisionInput).status).toBe('UNAVAILABLE');
  });
  it.each([null, undefined, NaN, Infinity, -1])('invalid evaluation timestamp%s', nowMs => {
    const i = { ...input(), nowMs: nowMs as number }; expect(evaluateCollisionRisk(i).status).toBe('UNAVAILABLE'); noEmergency(i);
  });
  it.each([
    ['missing ego motion', (i: Mutable<CollisionInput>) => { i.ego.motion = null; }, 'UNKNOWN'],
    ['missing dynamic velocity', (i: Mutable<CollisionInput>) => { i.tracks[0].type = 'DYNAMIC_OBJECT'; i.tracks[0].motion = { ...velocity(5), speedMps: null }; }, 'UNKNOWN'],
    ['missing radius', (i: Mutable<CollisionInput>) => { i.tracks[0].geometry = null; }, 'UNKNOWN'],
    ['bad radius', (i: Mutable<CollisionInput>) => { i.tracks[0].geometry!.radiusM = -1; }, 'INVALID_INPUT'],
    ['zero combined radius', (i: Mutable<CollisionInput>) => { i.ego.geometry!.radiusM = 0; i.tracks[0].geometry!.radiusM = 0; }, 'INVALID_INPUT'],
    ['missing heading', (i: Mutable<CollisionInput>) => { i.ego.motion!.heading = null; }, 'UNKNOWN'],
    ['unknown heading', (i: Mutable<CollisionInput>) => { i.ego.motion!.heading = { ...velocity(5).heading, quality: 'unknown' }; }, 'UNKNOWN'],
    ['missing quality', (i: Mutable<CollisionInput>) => { i.ego.quality = undefined as never; }, 'UNKNOWN'],
    ['poor accuracy50m', (i: Mutable<CollisionInput>) => { i.ego.positionAccuracyM = 50; }, 'UNKNOWN'],
    ['source live', (i: Mutable<CollisionInput>) => { i.ego.source = 'geolocation'; }, 'UNKNOWN'],
    ['external geometry', (i: Mutable<CollisionInput>) => { i.ego.geometry!.source = 'external'; }, 'UNKNOWN'],
    ['different road layer', (i: Mutable<CollisionInput>) => { i.tracks[0].surfaceId = 'other-surface'; }, 'UNKNOWN'],
    ['unconfirmed surface', (i: Mutable<CollisionInput>) => { i.tracks[0].surface = undefined as never; }, 'UNKNOWN'],
    ['future motion', (i: Mutable<CollisionInput>) => { i.ego.motion!.timestamp = now + 1; }, 'INVALID_INPUT'],
    ['future heading', (i: Mutable<CollisionInput>) => { i.ego.motion!.heading = { ...velocity(10).heading, timestamp: now + 1 }; }, 'INVALID_INPUT'],
    ['unavailable heading', (i: Mutable<CollisionInput>) => { i.ego.motion!.heading = { ...velocity(10).heading, quality: 'unavailable' }; }, 'UNKNOWN'],
    ['unknown motion', (i: Mutable<CollisionInput>) => { i.ego.motion!.validity = 'unknown'; }, 'UNKNOWN'],
    ['invalid entity source', (i: Mutable<CollisionInput>) => { i.tracks[0].source = 'alien' as never; }, 'INVALID_INPUT'],
    ['external entity', (i: Mutable<CollisionInput>) => { i.tracks[0].source = 'external'; }, 'UNKNOWN'],
    ['unknown entity quality', (i: Mutable<CollisionInput>) => { i.tracks[0].quality = 'unknown'; }, 'UNKNOWN'],
    ['unknown radius quality', (i: Mutable<CollisionInput>) => { i.tracks[0].geometry!.quality = 'unknown'; }, 'UNKNOWN'],
    ['missing motion timestamp', (i: Mutable<CollisionInput>) => { i.ego.motion!.timestamp = undefined as never; }, 'UNKNOWN'],
    ['stale ego', (i: Mutable<CollisionInput>) => { i.ego.timestamp = now - 1001; }, 'UNKNOWN'],
    ['stale object', (i: Mutable<CollisionInput>) => { i.tracks[0].observedAt = now - 1001; }, 'UNKNOWN'],
    ['future ego', (i: Mutable<CollisionInput>) => { i.ego.timestamp = now + 1; }, 'INVALID_INPUT'],
    ['future object', (i: Mutable<CollisionInput>) => { i.tracks[0].observedAt = now + 1; }, 'INVALID_INPUT'],
    ['skew', (i: Mutable<CollisionInput>) => { i.ego.timestamp = now - 101; i.ego.motion = velocity(10, 90, now - 101); }, 'UNKNOWN'],
    ['motion mismatch', (i: Mutable<CollisionInput>) => { i.ego.motion!.timestamp = now - 1; }, 'UNKNOWN'],
    ['heading mismatch', (i: Mutable<CollisionInput>) => { i.ego.motion!.heading = { ...velocity(5).heading, timestamp: now - 1 }; }, 'UNKNOWN'],
    ['dynamic cannot be static', (i: Mutable<CollisionInput>) => { i.tracks[0].type = 'DYNAMIC_OBJECT'; }, 'INVALID_INPUT'],
    ['contradictory static velocity', (i: Mutable<CollisionInput>) => { i.tracks[0].motion = { kind: 'confirmed-static', validity: 'valid', timestamp: now, speedMps: 5 }; }, 'INVALID_INPUT'],
    ['unconfirmed static', (i: Mutable<CollisionInput>) => { i.tracks[0].motion = velocity(0); }, 'UNKNOWN'],
    ['invalid motion quality', (i: Mutable<CollisionInput>) => { i.ego.motion!.validity = 'invalid'; }, 'INVALID_INPUT'],
    ['missing position', (i: Mutable<CollisionInput>) => { i.ego.position = undefined as never; }, 'INVALID_INPUT'],
  ] as const)('%s ->%s, never Emergency', (_name, fn, status) => {
    const i = mutate(fn); expect(first(i).ttc.status).toBe(status); noEmergency(i);
  });
  it.each([0, 90, 180, 270, 359])('valid heading%s including north zero', degrees => {
    const i = mutate(i => { i.ego.motion = velocity(10, degrees); }); expect(first(i).ttc.status).not.toBe('UNKNOWN');
  });
  it.each([null, undefined, NaN, Infinity, -1, 360])('invalid/missing heading%s never becomes north', degrees => {
    const i = mutate(i => { i.ego.motion!.heading = { ...velocity(5).heading, degrees: degrees as number }; });
    expect(first(i).ttc.status).not.toBe('VALID'); noEmergency(i);
  });
  it.each([null, undefined, NaN, Infinity, -1, 100.01])('invalid/missing speed%s', speedMps => {
    const i = mutate(i => { i.ego.motion!.speedMps = speedMps; }); expect(first(i).ttc.status).not.toBe('VALID'); noEmergency(i);
  });
  it.each([NaN, Infinity, -1, null, undefined])('invalid/missing timestamp%s', timestamp => {
    const i = mutate(i => { i.tracks[0].observedAt = timestamp as number; }); expect(first(i).ttc.status).not.toBe('VALID'); noEmergency(i);
  });
  it.each([{ latitude: 91, longitude: 0 }, { latitude: -91, longitude: 0 }, { latitude: 0, longitude: 181 },
    { latitude: NaN, longitude: 0 }, { latitude: 0, longitude: Infinity }])('bad coordinates%j', position => {
    const i = mutate(i => { i.tracks[0].position = position; }); expect(first(i).ttc.status).toBe('INVALID_INPUT'); noEmergency(i);
  });
  it.each([
    { predictionHorizonS: 0 }, { predictionHorizonS: Infinity }, { maxEgoAgeMs: -1 }, { maxEntityAgeMs: NaN },
    { allowedTimestampSkewMs: -1 }, { maxPositionAccuracyM: -1 }, { maxSpeedMps: 0 }, { maxModelRangeM: 1001 },
    { maxAbsLatitudeDeg: 81 }, { maxPlanarityErrorM: -1 }, { version: 'live' },
  ])('invalid policy%j', changes => {
    const i = { ...input(), policy: { ...policy, ...changes } as CollisionPolicy }; expect(evaluateCollisionRisk(i).status).toBe('UNAVAILABLE'); noEmergency(i);
  });
  it.each(Object.keys(policy))('missing required policy field%s never takes a default', key => {
    const i = clone(); delete (i.policy as unknown as Record<string, unknown>)[key];
    expect(evaluateCollisionRisk(i).issues).toContainEqual({ status: 'INVALID_INPUT', reason: 'INVALID_POLICY' }); noEmergency(i);
  });
  it('exact freshness and skew limits are accepted, out-of-order motion is withheld', () => {
    const i = mutate(i => { i.ego.timestamp = now - 1000; i.ego.motion = velocity(10, 90, now - 1000);
      i.tracks[0].observedAt = now - 900; i.tracks[0].motion!.timestamp = now - 900; });
    expect(first(i).ttc.status).toBe('VALID');
    const old = mutate(i => { i.ego.motion!.heading = { ...velocity(10).heading, timestamp: now - 2000 }; });
    expect(first(old).ttc.reason).toBe('HEADING_SAMPLE_MISMATCH');
  });
  it('accepts RDR-02 heading shape without treating unknown as trusted', () => {
    const measured: MotionHeading = { degrees: 0, source: 'geolocation', timestamp: now, quality: 'unknown', reason: 'angular_accuracy_unknown' };
    const i = mutate(i => { i.ego.motion!.heading = measured; }); expect(first(i).ttc.reason).toBe('HEADING_QUALITY_INSUFFICIENT');
  });
  it('empty input entities is valid; malformed entities and duplicate IDs isolated', () => {
    expect(evaluateCollisionRisk(input([]))).toMatchObject({ status: 'AVAILABLE', tracks: [], issues: [] });
    const i = input([track(10, 'good'), track(5, 'dup'), track(20, 'dup'), {} as CollisionTrack]);
    const r = evaluateCollisionRisk(i); expect(r.tracks.find(t => t.entityId === 'good')!.emergencyEligible).toBe(true);
    expect(r.tracks.filter(t => t.entityId === 'dup').every(t => t.ttc.reason === 'DUPLICATE_ENTITY_ID' && !t.emergencyEligible)).toBe(true);
    expect(r.status).toBe('DEGRADED');
    expect(evaluateCollisionRisk({ ...input(), scope: 'live' } as unknown as CollisionInput).status).toBe('UNAVAILABLE');
    expect(evaluateCollisionRisk({ ...input(), tracks: null } as unknown as CollisionInput).status).toBe('UNAVAILABLE');
  });
});

describe('determinism, units and no side effects', () => {
  it.each([[0, 0], [36, 10], [72, 20], [360, 100]])('explicit%s km/h conversion%s m/s', (kmh, mps) => expect(collisionSpeedMpsFromKmh(kmh)).toBe(mps));
  it.each([null, undefined, NaN, Infinity, -1])('invalid conversion%s', value => expect(collisionSpeedMpsFromKmh(value as number)).toBeNull());
  it('frozen input, permutation and repeated evaluation produce the same sorted result', () => {
    const i = input([track(10, 'z'), track(50, 'a'), track(-10, 'rear')]);
    const freeze = (v: object) => { Object.freeze(v); for (const child of Object.values(v)) if (child && typeof child === 'object') freeze(child); };
    freeze(i); const before = JSON.stringify(i), result = evaluateCollisionRisk(i);
    expect(evaluateCollisionRisk(i)).toEqual(result); expect(evaluateCollisionRisk({ ...i, tracks: [...i.tracks].reverse() })).toEqual(result);
    expect(JSON.stringify(i)).toBe(before); expect(result.tracks.map(t => t.entityId)).toEqual(['a', 'rear', 'z']);
  });
  it('does not read wall clock/random or invoke browser, network or timers', () => {
    const bad = vi.fn(() => { throw Error('Side effect'); });
    vi.spyOn(Date, 'now').mockImplementation(bad); vi.spyOn(Math, 'random').mockImplementation(bad);
    for (const key of ['fetch', 'setTimeout', 'setInterval', 'WebSocket', 'speechSynthesis']) vi.stubGlobal(key, bad);
    try { expect(evaluateCollisionRisk(input()).status).toBe('AVAILABLE'); } finally { vi.restoreAllMocks(); vi.unstubAllGlobals(); }
    expect(bad).not.toHaveBeenCalled();
  });
  it('never emits NaN/Infinity for invalid or extreme input', () => {
    const check = (v: unknown) => { if (typeof v === 'number') expect(Number.isFinite(v)).toBe(true); else if (v && typeof v === 'object') Object.values(v).forEach(check); };
    check(solve(v(1e308), v(1e308))); check(evaluateCollisionRisk({ ...input(), nowMs: NaN }));
    check(first(mutate(i => { i.policy.predictionHorizonS = 1e308; i.tracks[0].geometry!.radiusM = 1e308; })));
  });
});
