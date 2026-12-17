import { describe, expect, it, vi } from 'vitest';
import type { MotionHeading } from './deviceMotion';
import { evaluateForwardRadar, radarAngleDifference, radarBearingDegrees, radarDistanceMeters, radarSpeedPolicy,
  RADAR_ANGLE_EPSILON_DEG, RADAR_DISTANCE_EPSILON_M, RADAR_POLICY_VERSION,
  type RadarEntity, type RadarInput, type RadarPolicy, type RadarPosition, type RadarResult } from './forwardRadar';

const now = 100_000, radius = 6371000;
const policy: RadarPolicy = { version: RADAR_POLICY_VERSION, detectionRangeM: 1000, maxSpeedKmh: 360,
  maxPositionAccuracyM: 50, maxSampleAgeMs: 15000, maxEntityAgeMs: 60000, maxFutureSkewMs: 1000 };
// Independent spherical destination construction, not an inverse-distance implementation.
function destination(distance: number, bearing = 0, origin: RadarPosition = { latitude: 0, longitude: 0 }): RadarPosition {
  const r = Math.PI / 180, lat = origin.latitude * r, lon = origin.longitude * r, a = distance / radius, b = bearing * r;
  const latitude = Math.asin(Math.sin(lat) * Math.cos(a) + Math.cos(lat) * Math.sin(a) * Math.cos(b));
  let longitude = (lon + Math.atan2(Math.sin(b) * Math.sin(a) * Math.cos(lat), Math.cos(a) - Math.sin(lat) * Math.sin(latitude))) / r;
  if (longitude > 180) longitude -= 360; if (longitude < -180) longitude += 360;
  return { latitude: latitude / r, longitude };
}
function entity(distance = 75, bearing = 0, id = 'hazard'): RadarEntity {
  return { id, type: 'STATIC_OBSTACLE', position: destination(distance, bearing), source: 'simulation', quality: 'simulation', observedAt: now };
}
function input(entities: readonly RadarEntity[] = [entity()], speedKmh = 35): RadarInput {
  return { scope: 'simulation', nowMs: now, policy: { ...policy }, entities,
    vehicle: { position: { latitude: 0, longitude: 0 }, timestamp: now, speedKmh,
      heading: { degrees: 0, timestamp: now, source: 'simulation', quality: 'simulation' },
      positionQuality: { source: 'simulation', status: 'simulation', accuracyM: 5 } } };
}
const first = (value: RadarInput) => evaluateForwardRadar(value).entities[0];
const noWarnings = (result: RadarResult) => result.entities.every(e => !e.voiceEligible && !e.visualEligible && e.warning === 'NONE');

describe('geographic geometry, independent of a road route', () => {
  it('measures zero and a known quarter of the equatorial circumference', () => {
    expect(radarDistanceMeters({ latitude: 0, longitude: 0 }, { latitude: 0, longitude: 0 })).toBe(0);
    expect(radarDistanceMeters({ latitude: 0, longitude: 0 }, { latitude: 0, longitude: 90 })).toBeCloseTo(Math.PI * radius / 2, 6);
  });
  it('measures near points and the date line across negative coordinates', () => {
    const a = { latitude: 0, longitude: 179.999 }, b = { latitude: 0, longitude: -179.999 };
    expect(radarDistanceMeters(a, b)).toBeCloseTo(222.389853, 5);
    expect(radarBearingDegrees(a, b)).toBe(90); expect(radarBearingDegrees(b, a)).toBe(270);
    const south = { latitude: -10, longitude: -20 }, east = { latitude: -10, longitude: -19.999 };
    expect(radarDistanceMeters(south, east)).toBeCloseTo(109.505626, 5);
    expect(radarDistanceMeters(south, east)).toBe(radarDistanceMeters(east, south));
  });
  it.each([0, 90, 180, 270, 0.01, 359.99])('obtains bearing %s in [0,360)', bearing => {
    const origin = { latitude: 0, longitude: 0 }, point = destination(100, bearing);
    expect(radarDistanceMeters(origin, point)).toBeCloseTo(100, 6);
    expect(radarBearingDegrees(origin, point)).toBeCloseTo(bearing, 7);
  });
  it.each([[359, 1, 2], [1, 359, 2], [0, 359, 1], [90, 270, 180], [0, 0, 0]])('smallest angle %s/%s is %s', (a, b, expected) => {
    expect(radarAngleDifference(a, b)).toBe(expected);
  });
  it.each([null, undefined, { latitude: NaN, longitude: 0 }, { latitude: 91, longitude: 0 },
    { latitude: 0, longitude: -181 }, { latitude: 0, longitude: Infinity }])('rejects invalid coordinates %j', point => {
    expect(radarDistanceMeters(point as RadarPosition, { latitude: 0, longitude: 0 })).toBeNull();
    expect(radarBearingDegrees(point as RadarPosition, { latitude: 0, longitude: 0 })).toBeNull();
  });
  it('does not invent a direction for coincident, antipodal, dateline-equivalent or polar origins', () => {
    for (const [a, b] of [
      [{ latitude: 0, longitude: 0 }, { latitude: 0, longitude: 0 }],
      [{ latitude: 45, longitude: 0 }, { latitude: -45, longitude: 180 }],
      [{ latitude: 0, longitude: -180 }, { latitude: 0, longitude: 180 }],
      [{ latitude: 90, longitude: 20 }, { latitude: 89, longitude: 20 }],
    ]) expect(radarBearingDegrees(a, b)).toBeNull();
    const result = first(input([entity(0)]));
    expect(result).toMatchObject({ geographicDistanceM: 0, bearingDeg: null, insideFov: null, insideDetectionRange: true, warning: 'NONE', reason: 'BEARING_UNDEFINED' });
  });
  it.each([NaN, Infinity, -1, 360])('invalid angular input %s cannot be wrapped into a heading', value => {
    expect(radarAngleDifference(value, 0)).toBeNull(); expect(radarAngleDifference(0, value)).toBeNull();
  });
});

describe('separate FOV and speed threshold policies', () => {
  it.each([
    [0, 30, 100, 50], [35, 30, 100, 50], [39.99, 30, 100, 50], [40, 30, 150, 80],
    [50, 30, 150, 80], [59.99, 30, 150, 80], [60, 30, 250, 120], [60.01, 20, 250, 120],
    [70, 20, 250, 120], [79.99, 20, 250, 120], [80, 20, 250, 120], [80.01, 15, 450, 200],
    [100, 15, 450, 200], [120.01, 15, 450, 200], [360, 15, 450, 200],
  ])('%s km/h -> total FOV %s and thresholds %s/%s', (speed, fov, visual, voice) => {
    expect(radarSpeedPolicy(speed, 360)).toEqual({ effectiveSpeedKmh: speed, totalFovDeg: fov, visualThresholdM: visual, voiceThresholdM: voice });
    expect(evaluateForwardRadar(input([], speed)).configuration).toMatchObject({ halfFovDeg: fov / 2, visualThresholdM: visual, voiceThresholdM: voice });
  });
  it.each([null, undefined, NaN, Infinity, -Infinity, -1, 360.01])('rejects invalid/out-of-policy speed %s, never a missing-speed zero', speed => {
    expect(radarSpeedPolicy(speed, 360)).toBeNull();
    const result = evaluateForwardRadar({ ...input(), vehicle: { ...input().vehicle, speedKmh: speed as number } });
    expect(result.status).toBe('UNAVAILABLE'); expect(result.configuration).toBeNull(); expect(noWarnings(result)).toBe(true);
  });
  it('has no UI slider ceiling and honors an explicit caller policy ceiling', () => {
    expect(radarSpeedPolicy(500, 600)?.totalFovDeg).toBe(15);
    expect(radarSpeedPolicy(500, 120)).toBeNull(); expect(radarSpeedPolicy(100, Infinity)).toBeNull();
  });
});

describe('forward cone with inclusive numerical boundaries', () => {
  for (const [speed, half] of [[35, 15], [70, 10], [100, 7.5]]) {
    it.each([-1, 1])(`includes both edges at${speed}km/h: side%s`, side => {
      for (const delta of [-0.01, 0, RADAR_ANGLE_EPSILON_DEG / 4]) {
        const result = first(input([entity(25, (side * (half + delta) + 360) % 360)], speed));
        expect(result.insideFov).toBe(true); expect(result.voiceEligible).toBe(true);
      }
      for (const delta of [0.01, RADAR_ANGLE_EPSILON_DEG * 10]) {
        const result = first(input([entity(25, (side * (half + delta) + 360) % 360)], speed));
        expect(result.insideFov).toBe(false); expect(result.reason).toBe('OUTSIDE_FOV'); expect(result.voiceEligible).toBe(false);
      }
    });
  }
  it('uses359/1 wraparound and rejects the rear half-plane', () => {
    const start = input([entity(25, 1), entity(25, 180, 'rear')]);
    const result = evaluateForwardRadar({ ...start, vehicle: { ...start.vehicle, heading: { ...start.vehicle.heading!, degrees: 359 } } });
    expect(result.entities.find(e => e.entityId === 'hazard')).toMatchObject({ angularDifferenceDeg: 2, insideFov: true, voiceEligible: true });
    expect(result.entities.find(e => e.entityId === 'rear')).toMatchObject({ insideFov: false, warning: 'NONE' });
  });
  it('exposes total versus half FOV and declared tolerances', () => {
    expect(evaluateForwardRadar(input()).configuration).toMatchObject({ totalFovDeg: 30, halfFovDeg: 15, angleToleranceDeg: 1e-9, distanceToleranceM: 1e-6 });
  });
});

describe('hazard distance thresholds and independent range', () => {
  for (const [speed, visual, voice] of [[35, 100, 50], [40, 150, 80], [60, 250, 120], [100, 450, 200]]) {
    it.each([
      [visual + 0.01, 'NONE'], [visual, 'VISUAL'], [visual - 0.01, 'VISUAL'],
      [voice + 0.01, 'VISUAL'], [voice, 'VOICE'], [voice - 0.01, 'VOICE'],
    ])(`speed${speed}, distance%s produces%s`, (distance, warning) => {
      const result = first(input([entity(Number(distance))], speed));
      expect(result.geographicDistanceM).toBeCloseTo(Number(distance), 6);
      expect(result.warning).toBe(warning); expect(result.visualEligible).toBe(warning !== 'NONE'); expect(result.voiceEligible).toBe(warning === 'VOICE');
    });
  }
  it.each([[35, 101, 'NONE'], [35, 100, 'VISUAL'], [35, 51, 'VISUAL'], [35, 50, 'VOICE'],
    [100, 451, 'NONE'], [100, 450, 'VISUAL'], [100, 201, 'VISUAL'], [100, 200, 'VOICE']])('specified example %s km/h at%s m ->%s', (speed, distance, warning) => {
    expect(first(input([entity(Number(distance))], Number(speed))).warning).toBe(warning);
  });
  it('does not widen detection range to fit a voice or visual threshold', () => {
    const start = input([entity(25), entity(25.01, 0, 'outside')], 100);
    const result = evaluateForwardRadar({ ...start, policy: { ...policy, detectionRangeM: 25 } });
    expect(result.configuration).toMatchObject({ detectionRangeM: 25, visualThresholdM: 450, voiceThresholdM: 200 });
    expect(result.entities.find(e => e.entityId === 'hazard')?.warning).toBe('VOICE');
    expect(result.entities.find(e => e.entityId === 'outside')).toMatchObject({ insideDetectionRange: false, insideFov: true, warning: 'NONE', reason: 'OUTSIDE_DETECTION_RANGE' });
    expect(first({ ...input([entity(0.01)]), policy: { ...policy, detectionRangeM: 0 } }).insideDetectionRange).toBe(false);
  });
  it('limits the numerical cushion to the documented micron tolerance', () => {
    expect(first(input([entity(100 + RADAR_DISTANCE_EPSILON_M / 4)])).visualEligible).toBe(true);
    expect(first(input([entity(100 + RADAR_DISTANCE_EPSILON_M * 10)])).visualEligible).toBe(false);
  });
  it.each(['ROAD_HAZARD', 'STATIC_OBSTACLE', 'DYNAMIC_OBJECT'] as const)('allows only simulated hazard eligibility for%s', type => {
    expect(first(input([{ ...entity(25), type }])).warning).toBe('VOICE');
  });
  it('traffic signs receive geometry, never a second hazard alert', () => {
    const result = first(input([{ ...entity(25), type: 'TRAFFIC_SIGN' }], 100));
    expect(result).toMatchObject({ insideFov: true, insideDetectionRange: true, geographicDistanceM: 25, visualEligible: false, voiceEligible: false, warning: 'NONE', reason: 'TRAFFIC_SIGN_GEOMETRY_ONLY' });
  });
});

describe('vehicle quality and malformed input gates', () => {
  it.each([null, undefined, {}])('handles missing vehicle/input%s without crashing', value => {
    expect(noWarnings(evaluateForwardRadar(value as RadarInput))).toBe(true);
    expect(evaluateForwardRadar(value as RadarInput).status).toBe('UNAVAILABLE');
  });
  it.each([null, undefined, NaN, Infinity, -1, 360])('heading%s never becomes north', degrees => {
    const base = input(), result = evaluateForwardRadar({ ...base, vehicle: { ...base.vehicle, heading: { ...base.vehicle.heading!, degrees: degrees as number } } });
    expect(result.status).not.toBe('AVAILABLE'); expect(noWarnings(result)).toBe(true); expect(result.entities[0].bearingDeg).toBeNull();
  });
  it('accepts RDR-02 metadata structurally but never promotes unknown quality', () => {
    const measured: MotionHeading = { degrees: 0, source: 'geolocation', timestamp: now, quality: 'unknown', reason: 'angular_accuracy_unknown' };
    const result = evaluateForwardRadar({ ...input(), vehicle: { ...input().vehicle, heading: measured } });
    expect(result.status).toBe('DEGRADED'); expect(result.inputValidation.issues).toContainEqual({ code: 'HEADING_QUALITY_INSUFFICIENT', severity: 'insufficient' }); expect(noWarnings(result)).toBe(true);
  });
  it.each([null, { degrees: 0, timestamp: now, source: 'simulation', quality: 'unavailable' }])('unavailable heading%j blocks eligibility', heading => {
    const result = evaluateForwardRadar({ ...input(), vehicle: { ...input().vehicle, heading: heading as RadarInput['vehicle']['heading'] } });
    expect(result.entities[0].reason).toBe('HEADING_UNAVAILABLE'); expect(noWarnings(result)).toBe(true);
  });
  it.each([now - 15001, now + 1])('old or unsynchronized heading timestamp%s is not used', timestamp => {
    const result = evaluateForwardRadar({ ...input(), vehicle: { ...input().vehicle, heading: { ...input().vehicle.heading!, timestamp } } });
    expect(result.status).toBe('DEGRADED'); expect(noWarnings(result)).toBe(true);
    expect(result.inputValidation.issues.some(i => i.code === 'HEADING_SAMPLE_MISMATCH')).toBe(true);
  });
  it.each([NaN, Infinity, -1, now + 1001])('invalid/future heading timestamp%s is unavailable', timestamp => {
    const base = input();
    const result = evaluateForwardRadar({ ...base, vehicle: { ...base.vehicle, heading: { ...base.vehicle.heading!, timestamp } } });
    expect(result.status).toBe('UNAVAILABLE'); expect(noWarnings(result)).toBe(true);
    expect(result.inputValidation.issues.some(i => i.code === 'INVALID_HEADING_METADATA')).toBe(true);
  });
  it.each([null, undefined, NaN, Infinity, -1])('invalid vehicle timestamp%s cannot produce a warning', timestamp => {
    const result = evaluateForwardRadar({ ...input(), vehicle: { ...input().vehicle, timestamp: timestamp as number } });
    expect(result.status).toBe('UNAVAILABLE'); expect(noWarnings(result)).toBe(true);
    expect(result.inputValidation.issues.some(i => i.code === 'INVALID_VEHICLE_TIMESTAMP')).toBe(true);
  });
  it.each([
    { source: 'simulation', quality: 'unknown' }, { source: 'geolocation', quality: 'simulation' },
  ] as const)('a heading provenance/quality mix%j is never promoted', changed => {
    const base = input(), result = evaluateForwardRadar({ ...base, vehicle: { ...base.vehicle, heading: { ...base.vehicle.heading!, ...changed } } });
    expect(result.status).toBe('DEGRADED'); expect(noWarnings(result)).toBe(true);
  });
  it('applies declared position freshness and future tolerance at exact boundaries', () => {
    for (const [age, allowed] of [[15000, true], [15000.01, false], [-1000, true], [-1000.01, false]] as const) {
      const base = input(), timestamp = now - age;
      const result = evaluateForwardRadar({ ...base, vehicle: { ...base.vehicle, timestamp, heading: { ...base.vehicle.heading!, timestamp } } });
      expect(result.status === 'AVAILABLE').toBe(allowed); expect(noWarnings(result)).toBe(!allowed);
    }
  });
  it.each([null, undefined, { latitude: NaN, longitude: 0 }, { latitude: 91, longitude: 0 }, { latitude: 0, longitude: 181 }])('invalid/missing vehicle position%j is unavailable', position => {
    const result = evaluateForwardRadar({ ...input(), vehicle: { ...input().vehicle, position: position as RadarPosition } });
    expect(result.status).toBe('UNAVAILABLE'); expect(result.entities[0].reason).toBe('INVALID_VEHICLE_POSITION'); expect(noWarnings(result)).toBe(true);
  });
  it.each([null, NaN, -1, 50.01])('invalid/poor accuracy%s does not qualify', accuracyM => {
    const result = evaluateForwardRadar({ ...input(), vehicle: { ...input().vehicle, positionQuality: { ...input().vehicle.positionQuality, accuracyM } } });
    expect(result.status).not.toBe('AVAILABLE'); expect(noWarnings(result)).toBe(true);
  });
  it('unknown position provenance cannot be promoted by valid numeric coordinates', () => {
    const result = evaluateForwardRadar({ ...input(), vehicle: { ...input().vehicle, positionQuality: { source: 'geolocation', status: 'unknown', accuracyM: 5 } } });
    expect(result.status).toBe('DEGRADED'); expect(noWarnings(result)).toBe(true);
  });
  it('position quality cannot relabel geolocation provenance as simulation', () => {
    const base = input();
    const result = evaluateForwardRadar({ ...base, vehicle: { ...base.vehicle, positionQuality: { ...base.vehicle.positionQuality, source: 'geolocation' } } });
    expect(result.status).toBe('DEGRADED'); expect(noWarnings(result)).toBe(true);
  });
  it.each([NaN, Infinity, -1])('rejects invalid evaluation clock%s', nowMs => {
    const result = evaluateForwardRadar({ ...input(), nowMs }); expect(result.status).toBe('UNAVAILABLE'); expect(result.evaluatedAtMs).toBeNull(); expect(noWarnings(result)).toBe(true);
  });
  it.each([
    { detectionRangeM: -1 }, { detectionRangeM: NaN }, { detectionRangeM: Infinity }, { maxSpeedKmh: 0 },
    { maxSampleAgeMs: -1 }, { maxEntityAgeMs: NaN }, { maxFutureSkewMs: -1 }, { maxPositionAccuracyM: -1 }, { version: 'live' },
  ])('rejects invalid policy%j', changed => {
    const result = evaluateForwardRadar({ ...input(), policy: { ...policy, ...changed } as RadarPolicy });
    expect(result.status).toBe('UNAVAILABLE'); expect(noWarnings(result)).toBe(true);
  });
  it('cannot enable live evaluation through an unrecognized scope', () => {
    const result = evaluateForwardRadar({ ...input(), scope: 'live' } as unknown as RadarInput);
    expect(result.status).toBe('UNAVAILABLE'); expect(result.entities[0].reason).toBe('UNSUPPORTED_SCOPE');
  });
});

describe('entity validity and deterministic behavior', () => {
  it.each([null, {}, { ...entity(), id: '' }, { ...entity(), type: 'ALIEN' }, { ...entity(), observedAt: NaN },
    { ...entity(), observedAt: now + 1001 }, { ...entity(), source: null }, { ...entity(), quality: undefined }])('rejects malformed entity%j', value => {
    const result = first(input([value as RadarEntity])); expect(result.reason).toBe('INVALID_ENTITY_METADATA'); expect(result.warning).toBe('NONE');
  });
  it('isolates bad coordinates, stale/unknown sources and duplicate IDs without suppressing a good hazard', () => {
    const items = [entity(25, 0, 'good'), { ...entity(25, 0, 'position'), position: { latitude: 0, longitude: NaN } },
      { ...entity(25, 0, 'stale'), observedAt: now - 60001 }, { ...entity(25, 0, 'unknown'), quality: 'unknown' as const },
      { ...entity(25, 0, 'external'), source: 'external' as const }, entity(25, 0, 'duplicate'), entity(40, 0, 'duplicate')];
    const result = evaluateForwardRadar(input(items)); expect(result.status).toBe('DEGRADED');
    expect(result.entities.find(e => e.entityId === 'good')?.warning).toBe('VOICE');
    for (const [id, reason] of [['position', 'INVALID_ENTITY_POSITION'], ['stale', 'STALE_ENTITY'], ['unknown', 'ENTITY_QUALITY_INSUFFICIENT'], ['external', 'ENTITY_QUALITY_INSUFFICIENT'], ['duplicate', 'DUPLICATE_ENTITY_ID']]) {
      for (const e of result.entities.filter(e => e.entityId === id)) { expect(e.reason).toBe(reason); expect(e.warning).toBe('NONE'); }
    }
  });
  it('uses exact entity freshness/future boundaries and permits empty valid entities', () => {
    for (const age of [60000, -1000]) expect(first(input([{ ...entity(25), observedAt: now - age }])).warning).toBe('VOICE');
    expect(evaluateForwardRadar(input([]))).toMatchObject({ status: 'AVAILABLE', entities: [], inputValidation: { valid: true } });
    expect(evaluateForwardRadar({ ...input(), entities: null } as unknown as RadarInput).status).toBe('UNAVAILABLE');
  });
  it('does not mutate deeply frozen input and returns identical sorted results for permutations/repeats', () => {
    const base = input([entity(25, 0, 'z'), entity(200, 0, 'a'), entity(25, 180, 'rear')]);
    const freeze = (v: object) => { Object.freeze(v); for (const child of Object.values(v)) if (child && typeof child === 'object') freeze(child); };
    freeze(base); const before = JSON.stringify(base), result = evaluateForwardRadar(base);
    expect(evaluateForwardRadar(base)).toEqual(result);
    expect(evaluateForwardRadar({ ...base, entities: [...base.entities].reverse() })).toEqual(result);
    expect(JSON.stringify(base)).toBe(before); expect(result.entities.map(e => e.entityId)).toEqual(['a', 'rear', 'z']);
  });
  it('does not read the system clock, call network, or create timers', () => {
    const forbidden = vi.fn(() => { throw Error('Side effect in pure Core'); }); let result: RadarResult;
    vi.spyOn(Date, 'now').mockImplementation(forbidden); vi.stubGlobal('fetch', forbidden); vi.stubGlobal('setTimeout', forbidden); vi.stubGlobal('setInterval', forbidden);
    try { result = evaluateForwardRadar(input()); } finally { vi.restoreAllMocks(); vi.unstubAllGlobals(); }
    expect(result!.status).toBe('AVAILABLE'); expect(forbidden).not.toHaveBeenCalled();
  });
  it('returns no nonfinite numeric output for malformed values', () => {
    const result = evaluateForwardRadar({ ...input(), nowMs: NaN, vehicle: { ...input().vehicle, speedKmh: Infinity }, entities: [{ ...entity(), position: { latitude: NaN, longitude: 0 } }] });
    const inspect = (v: unknown) => { if (typeof v === 'number') expect(Number.isFinite(v)).toBe(true); else if (v && typeof v === 'object') for (const child of Object.values(v)) inspect(child); };
    inspect(result); expect(noWarnings(result)).toBe(true);
  });
});
