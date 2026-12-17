import { radarDistanceMeters } from './forwardRadar';
import type { RadarEntityType, RadarHeading, RadarPosition } from './forwardRadar';

export const COLLISION_POLICY_VERSION = 'rdr-03b-simulation-v1';
export const COLLISION_DISTANCE_CUSHION_M = 1e-6;
export const COLLISION_TIME_CUSHION_S = 1e-6;
export const COLLISION_SPEED_RESOLUTION_MPS = 1e-9;
export const COLLISION_SQUARED_RELATIVE_TOLERANCE = 1e-12;
export interface CollisionVector { readonly east: number; readonly north: number }
type Quality = 'simulation' | 'unknown' | 'unavailable';
export interface CollisionGeometry {
  readonly radiusM: number;
  readonly source: 'simulation' | 'external' | 'unknown';
  readonly quality: Quality;
}
export interface CollisionMotion {
  readonly kind: 'velocity' | 'confirmed-static';
  readonly timestamp: number;
  readonly validity: 'valid' | 'unknown' | 'invalid';
  readonly speedMps?: number | null;
  readonly heading?: RadarHeading | null;
}
interface CollisionBody {
  readonly position: RadarPosition;
  readonly source: 'simulation' | 'geolocation' | 'external' | 'unknown';
  readonly quality: Quality;
  readonly positionAccuracyM: number | null;
  readonly surface: 'synthetic-common-surface';
  readonly surfaceId: string;
  readonly motion: CollisionMotion | null;
  readonly geometry: CollisionGeometry | null;
}
export interface CollisionEgo extends CollisionBody { readonly timestamp: number }
export interface CollisionTrack extends CollisionBody {
  readonly id: string;
  readonly type: RadarEntityType;
  readonly observedAt: number;
}
export interface CollisionPolicy {
  readonly version: typeof COLLISION_POLICY_VERSION;
  readonly predictionHorizonS: number;
  readonly maxEgoAgeMs: number;
  readonly maxEntityAgeMs: number;
  readonly allowedTimestampSkewMs: number;
  readonly maxPositionAccuracyM: number;
  readonly maxSpeedMps: number;
  readonly maxModelRangeM: number;
  readonly maxAbsLatitudeDeg: number;
  readonly maxPlanarityErrorM: number;
}
export interface CollisionInput {
  readonly scope: 'simulation';
  readonly nowMs: number;
  readonly policy: CollisionPolicy;
  readonly ego: CollisionEgo;
  readonly tracks: readonly CollisionTrack[];
}
export type CollisionTtc =
  | { status: 'VALID'; seconds: number; reason: 'FUTURE_CONTACT' | 'CURRENT_CONTACT' }
  | { status: 'NO_PREDICTED_COLLISION' | 'UNKNOWN' | 'INVALID_INPUT'; seconds: null; reason: string };
export interface CollisionSolution {
  ttc: CollisionTtc;
  centerDistanceM: number | null;
  effectiveDistanceM: number | null;
  approaching: boolean | null;
  closestApproachTimeS: number | null;
  closestApproachDistanceM: number | null;
}
export interface CollisionEvaluation extends CollisionSolution {
  entityId: string | null;
  type: RadarEntityType | null;
  observedGeographicDistanceM: number | null;
  relativePositionM: CollisionVector | null;
  relativeVelocityMps: CollisionVector | null;
  combinedRadiusM: number | null;
  alignmentS: { ego: number; entity: number } | null;
  projectionLossM: number | null;
  emergencyEligible: boolean;
  eligibilityReasons: ('EFFECTIVE_DISTANCE_LT_30M' | 'TTC_LT_2_5S')[];
  risk: 'UNKNOWN' | 'INVALID_INPUT' | 'NOT_APPLICABLE' | 'NO_PREDICTED_COLLISION' |
    'PREDICTED_COLLISION' | 'CURRENT_CONTACT_NOT_APPROACHING' | 'EMERGENCY_ELIGIBLE';
}
export interface CollisionResult {
  status: 'AVAILABLE' | 'DEGRADED' | 'UNAVAILABLE';
  evaluatedAtMs: number | null;
  policyVersion: typeof COLLISION_POLICY_VERSION | null;
  issues: { status: 'UNKNOWN' | 'INVALID_INPUT'; reason: string }[];
  tracks: CollisionEvaluation[];
}
const finite = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const record = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
const nonnegative = (v: unknown): v is number => finite(v) && v >= 0;
const positive = (v: unknown): v is number => finite(v) && v > 0;
const label = (v: unknown): v is string => typeof v === 'string' && v.trim().length > 0 && v.length <= 200;
const quality = (v: unknown) => v === 'simulation' || v === 'unknown' || v === 'unavailable';
const source = (v: unknown) => v === 'simulation' || v === 'geolocation' || v === 'external' || v === 'unknown';
const type = (v: unknown): v is RadarEntityType => ['TRAFFIC_SIGN', 'ROAD_HAZARD', 'STATIC_OBSTACLE', 'DYNAMIC_OBJECT'].includes(v as string);
const vector = (v: unknown): v is CollisionVector => record(v) && finite(v.east) && finite(v.north);
const norm = (v: CollisionVector) => Math.hypot(v.east, v.north);
const dot = (a: CollisionVector, b: CollisionVector) => a.east * b.east + a.north * b.north;
const at = (r: CollisionVector, u: CollisionVector, t: number): CollisionVector => ({ east: r.east + u.east * t, north: r.north + u.north * t });
const sub = (a: CollisionVector, b: CollisionVector): CollisionVector => ({ east: a.east - b.east, north: a.north - b.north });
const issue = (status: 'UNKNOWN' | 'INVALID_INPUT', reason: string) => ({ status, reason });
const ttc = (status: Exclude<CollisionTtc['status'], 'VALID'>, reason: string): CollisionTtc => ({ status, seconds: null, reason });
function emptySolution(value: CollisionTtc): CollisionSolution {
  return { ttc: value, centerDistanceM: null, effectiveDistanceM: null, approaching: null, closestApproachTimeS: null, closestApproachDistanceM: null };
}

/** Exact first circle contact under constant relative velocity; no quality/alert side effects. */
export function solveCollisionContact(r: CollisionVector, u: CollisionVector, combinedRadiusM: number, predictionHorizonS: number): CollisionSolution {
  if (!vector(r) || !vector(u) || !positive(combinedRadiusM) || !positive(predictionHorizonS)) return emptySolution(ttc('INVALID_INPUT', 'INVALID_COLLISION_GEOMETRY'));
  const center = norm(r), speed = norm(u), p = dot(r, u), a = dot(u, u), c = (center - combinedRadiusM) * (center + combinedRadiusM);
  if (![center, speed, p, a, c, combinedRadiusM ** 2].every(finite)) return emptySolution(ttc('INVALID_INPUT', 'NUMERICAL_OVERFLOW'));
  const approachTime = a === 0 ? 0 : Math.max(0, Math.min(predictionHorizonS, -p / a));
  const closestDistance = norm(at(r, u, approachTime));
  if (!finite(closestDistance)) return emptySolution(ttc('INVALID_INPUT', 'NUMERICAL_OVERFLOW'));
  const result: CollisionSolution = { ttc: ttc('NO_PREDICTED_COLLISION', 'NOT_APPROACHING'), centerDistanceM: center,
    effectiveDistanceM: Math.max(0, center - combinedRadiusM), approaching: center > 0 && -p / center > COLLISION_SPEED_RESOLUTION_MPS,
    closestApproachTimeS: approachTime, closestApproachDistanceM: closestDistance };
  // Current contact is geometric, not automatically an impending collision/emergency.
  if (center <= combinedRadiusM) return { ...result, ttc: { status: 'VALID', seconds: 0, reason: 'CURRENT_CONTACT' } };
  if (speed === 0 || p >= 0) return result;
  if (speed < COLLISION_SPEED_RESOLUTION_MPS) return { ...result, ttc: ttc('UNKNOWN', 'RELATIVE_VELOCITY_UNRESOLVED') };
  const cross = r.east * u.north - r.north * u.east;
  const closestLineSquared = cross ** 2 / a, gap = combinedRadiusM ** 2 - closestLineSquared;
  if (![cross, closestLineSquared, gap].every(finite)) return emptySolution(ttc('INVALID_INPUT', 'NUMERICAL_OVERFLOW'));
  const tolerance = COLLISION_SQUARED_RELATIVE_TOLERANCE * Math.max(1, combinedRadiusM ** 2, closestLineSquared);
  if (gap !== 0 && Math.abs(gap) <= tolerance) return { ...result, ttc: ttc('UNKNOWN', 'TANGENCY_UNRESOLVED') };
  if (gap < 0) return { ...result, ttc: ttc('NO_PREDICTED_COLLISION', 'PATHS_DO_NOT_INTERSECT') };
  // Stable quadratic roots for a*t² + 2*p*t + c = 0; avoids subtracting near-equals.
  const q = -p + speed * Math.sqrt(gap);
  if (!positive(q)) return { ...result, ttc: ttc('UNKNOWN', 'CONTACT_TIME_UNRESOLVED') };
  const first = Math.min(q / a, c / q);
  if (!positive(first)) return { ...result, ttc: ttc('UNKNOWN', 'CONTACT_TIME_UNRESOLVED') };
  if (first > predictionHorizonS) return { ...result, ttc: ttc('NO_PREDICTED_COLLISION', 'OUTSIDE_PREDICTION_HORIZON') };
  return { ...result, ttc: { status: 'VALID', seconds: first, reason: 'FUTURE_CONTACT' } };
}

/** Explicit adapter boundary; does not change any existing motion units. */
export function collisionSpeedMpsFromKmh(speedKmh: number): number | null {
  return nonnegative(speedKmh) ? speedKmh / 3.6 : null;
}
function validPosition(v: unknown): v is RadarPosition {
  return record(v) && finite(v.latitude) && Math.abs(v.latitude) <= 90 && finite(v.longitude) && Math.abs(v.longitude) <= 180;
}
function validPolicy(p: unknown): p is CollisionPolicy {
  return record(p) && p.version === COLLISION_POLICY_VERSION && positive(p.predictionHorizonS) &&
    positive(p.maxSpeedMps) && positive(p.maxModelRangeM) && p.maxModelRangeM <= 1000 &&
    positive(p.maxAbsLatitudeDeg) && p.maxAbsLatitudeDeg <= 80 &&
    [p.maxEgoAgeMs, p.maxEntityAgeMs, p.allowedTimestampSkewMs, p.maxPositionAccuracyM, p.maxPlanarityErrorM].every(nonnegative);
}
type Vec3 = readonly [number, number, number];
const dot3 = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
function frame(p: RadarPosition) {
  const lat = p.latitude * Math.PI / 180, lon = p.longitude * Math.PI / 180;
  const s = Math.sin(lat), c = Math.cos(lat), sl = Math.sin(lon), cl = Math.cos(lon);
  const east: Vec3 = [-sl, cl, 0], north: Vec3 = [-s * cl, -s * sl, c], up: Vec3 = [c * cl, c * sl, s];
  const eccentricitySquared = (1 / 298.257223563) * (2 - 1 / 298.257223563);
  const n = 6378137 / Math.sqrt(1 - eccentricitySquared * s * s);
  const ecef: Vec3 = [n * c * cl, n * c * sl, n * (1 - eccentricitySquared) * s];
  return { east, north, up, ecef };
}
function localVelocity(body: CollisionBody, basis: ReturnType<typeof frame>, origin: ReturnType<typeof frame>): Vec3 {
  if (body.motion!.kind === 'confirmed-static') return [0, 0, 0];
  const angle = body.motion!.heading!.degrees! * Math.PI / 180, speed = body.motion!.speedMps!;
  const v: Vec3 = [0, 1, 2].map(i => speed * (Math.sin(angle) * basis.east[i] + Math.cos(angle) * basis.north[i])) as unknown as Vec3;
  return [dot3(v, origin.east), dot3(v, origin.north), dot3(v, origin.up)];
}
function validateBody(body: CollisionBody | undefined, timestamp: number | undefined, now: number, p: CollisionPolicy, isStatic: boolean, maxAge: number) {
  if (!record(body)) return issue('UNKNOWN', 'MISSING_BODY');
  if (!validPosition(body.position)) return issue('INVALID_INPUT', 'INVALID_POSITION');
  if (timestamp == null) return issue('UNKNOWN', 'MISSING_TIMESTAMP');
  if (!nonnegative(timestamp) || timestamp > now) return issue('INVALID_INPUT', 'INVALID_OR_FUTURE_TIMESTAMP');
  if (now - timestamp > maxAge) return issue('UNKNOWN', 'STALE_SAMPLE');
  if (body.source == null || body.quality == null) return issue('UNKNOWN', 'MISSING_QUALITY');
  if (!source(body.source) || !quality(body.quality)) return issue('INVALID_INPUT', 'INVALID_QUALITY');
  if (body.source !== 'simulation' || body.quality !== 'simulation') return issue('UNKNOWN', 'SYNTHETIC_QUALITY_REQUIRED');
  if (body.positionAccuracyM == null) return issue('UNKNOWN', 'MISSING_ACCURACY');
  if (!nonnegative(body.positionAccuracyM)) return issue('INVALID_INPUT', 'INVALID_ACCURACY');
  if (body.positionAccuracyM > p.maxPositionAccuracyM) return issue('UNKNOWN', 'POSITION_ACCURACY_INSUFFICIENT');
  if (body.surface !== 'synthetic-common-surface' || !label(body.surfaceId)) return issue('UNKNOWN', 'COMMON_SURFACE_UNCONFIRMED');
  const g = body.geometry;
  if (!record(g)) return issue('UNKNOWN', 'MISSING_COLLISION_GEOMETRY');
  if (!nonnegative(g.radiusM) || !source(g.source) || !quality(g.quality)) return issue('INVALID_INPUT', 'INVALID_COLLISION_GEOMETRY');
  if (g.source !== 'simulation' || g.quality !== 'simulation') return issue('UNKNOWN', 'GEOMETRY_QUALITY_INSUFFICIENT');
  const m = body.motion;
  if (!record(m)) return issue('UNKNOWN', 'MISSING_MOTION');
  if (!['velocity', 'confirmed-static'].includes(m.kind) || !['valid', 'unknown', 'invalid'].includes(m.validity)) return issue('INVALID_INPUT', 'INVALID_MOTION');
  if (m.validity === 'invalid') return issue('INVALID_INPUT', 'INVALID_MOTION');
  if (m.validity !== 'valid') return issue('UNKNOWN', 'MOTION_QUALITY_INSUFFICIENT');
  if (m.timestamp == null) return issue('UNKNOWN', 'MISSING_MOTION_TIMESTAMP');
  if (!nonnegative(m.timestamp) || m.timestamp > now) return issue('INVALID_INPUT', 'INVALID_MOTION_TIMESTAMP');
  if (m.timestamp !== timestamp) return issue('UNKNOWN', 'MOTION_SAMPLE_MISMATCH');
  if (m.kind === 'confirmed-static') {
    if (!isStatic || (m.speedMps != null && m.speedMps !== 0)) return issue('INVALID_INPUT', 'STATIC_MOTION_CONTRADICTION');
    return null;
  }
  if (m.speedMps == null) return issue('UNKNOWN', 'MISSING_VELOCITY');
  if (!nonnegative(m.speedMps) || m.speedMps > p.maxSpeedMps) return issue('INVALID_INPUT', 'INVALID_SPEED');
  const h = m.heading;
  if (!record(h) || h.degrees == null) return issue('UNKNOWN', 'HEADING_UNAVAILABLE');
  if (!finite(h.degrees) || h.degrees < 0 || h.degrees >= 360) return issue('INVALID_INPUT', 'INVALID_HEADING');
  if (!['simulation', 'geolocation'].includes(h.source) || !quality(h.quality) || !nonnegative(h.timestamp) || h.timestamp > now) return issue('INVALID_INPUT', 'INVALID_HEADING_METADATA');
  if (h.timestamp !== timestamp) return issue('UNKNOWN', 'HEADING_SAMPLE_MISMATCH');
  if (h.source !== 'simulation' || h.quality !== 'simulation') return issue('UNKNOWN', 'HEADING_QUALITY_INSUFFICIENT');
  return null;
}
function unevaluated(e: unknown, value: CollisionTtc): CollisionEvaluation {
  return { ...emptySolution(value), entityId: record(e) && label(e.id) ? e.id : null, type: record(e) && type(e.type) ? e.type : null,
    observedGeographicDistanceM: null, relativePositionM: null, relativeVelocityMps: null, combinedRadiusM: null,
    alignmentS: null, projectionLossM: null, emergencyEligible: false, eligibilityReasons: [],
    risk: value.status === 'INVALID_INPUT' ? 'INVALID_INPUT' : 'UNKNOWN' };
}
function evaluateTrack(e: CollisionTrack, ego: CollisionEgo, now: number, p: CollisionPolicy): CollisionEvaluation {
  const base = unevaluated(e, ttc('UNKNOWN', 'UNEVALUATED'));
  if (e.type === 'TRAFFIC_SIGN' || e.type === 'ROAD_HAZARD') return { ...base, risk: 'NOT_APPLICABLE', ttc: ttc('UNKNOWN', 'ENTITY_TYPE_EXCLUDED') };
  const problem = validateBody(e, e.observedAt, now, p, e.type === 'STATIC_OBSTACLE', p.maxEntityAgeMs);
  if (problem) return unevaluated(e, ttc(problem.status, problem.reason));
  if (e.type === 'STATIC_OBSTACLE' && e.motion!.kind !== 'confirmed-static') return unevaluated(e, ttc('UNKNOWN', 'STATIC_STATE_UNCONFIRMED'));
  if (e.surfaceId !== ego.surfaceId) return unevaluated(e, ttc('UNKNOWN', 'SURFACE_MISMATCH'));
  if (Math.abs(ego.timestamp - e.observedAt) > p.allowedTimestampSkewMs) return unevaluated(e, ttc('UNKNOWN', 'TRACK_TIMESTAMP_SKEW'));
  if (Math.abs(ego.position.latitude) > p.maxAbsLatitudeDeg || Math.abs(e.position.latitude) > p.maxAbsLatitudeDeg) return unevaluated(e, ttc('UNKNOWN', 'OUTSIDE_LOCAL_MODEL'));
  const observed = radarDistanceMeters(ego.position, e.position);
  if (observed === null || observed > p.maxModelRangeM) return unevaluated(e, ttc('UNKNOWN', 'OUTSIDE_LOCAL_MODEL'));
  const origin = frame(ego.position), target = frame(e.position);
  const delta: Vec3 = [target.ecef[0] - origin.ecef[0], target.ecef[1] - origin.ecef[1], target.ecef[2] - origin.ecef[2]];
  const objectPosition: Vec3 = [dot3(delta, origin.east), dot3(delta, origin.north), dot3(delta, origin.up)];
  const ev = localVelocity(ego, origin, origin), ov = localVelocity(e, target, origin);
  const alignment = { ego: (now - ego.timestamp) / 1000, entity: (now - e.observedAt) / 1000 };
  const aligned = (start: Vec3, v: Vec3, age: number): Vec3 => [start[0] + v[0] * age, start[1] + v[1] * age, start[2] + v[2] * age];
  const ep = aligned([0, 0, 0], ev, alignment.ego), op = aligned(objectPosition, ov, alignment.entity);
  const endpoints = [ep, op, aligned(ep, ev, p.predictionHorizonS), aligned(op, ov, p.predictionHorizonS)];
  const projectionLoss = Math.max(...endpoints.map(v => Math.abs(v[2])));
  if (endpoints.some(v => !v.every(finite) || Math.hypot(v[0], v[1]) > p.maxModelRangeM) || !finite(projectionLoss) || projectionLoss > p.maxPlanarityErrorM) return unevaluated(e, ttc('UNKNOWN', 'OUTSIDE_LOCAL_MODEL'));
  const r = sub({ east: op[0], north: op[1] }, { east: ep[0], north: ep[1] });
  const u = sub({ east: ov[0], north: ov[1] }, { east: ev[0], north: ev[1] });
  const combined = ego.geometry!.radiusM + e.geometry!.radiusM;
  if (!positive(combined) || combined > p.maxModelRangeM) return unevaluated(e, ttc('INVALID_INPUT', 'INVALID_COMBINED_RADIUS'));
  const solution = solveCollisionContact(r, u, combined, p.predictionHorizonS);
  const result: CollisionEvaluation = { ...base, ...solution, observedGeographicDistanceM: observed, relativePositionM: r,
    relativeVelocityMps: u, combinedRadiusM: combined, alignmentS: alignment, projectionLossM: projectionLoss };
  if (solution.ttc.status !== 'VALID') return { ...result, risk: solution.ttc.status };
  if (!solution.approaching) return { ...result, risk: solution.ttc.reason === 'CURRENT_CONTACT' ? 'CURRENT_CONTACT_NOT_APPROACHING' : 'PREDICTED_COLLISION' };
  // Conservative strict comparisons: never expand thresholds to absorb roundoff.
  if (solution.effectiveDistanceM! < 30 - COLLISION_DISTANCE_CUSHION_M) result.eligibilityReasons.push('EFFECTIVE_DISTANCE_LT_30M');
  if (solution.ttc.seconds < 2.5 - COLLISION_TIME_CUSHION_S) result.eligibilityReasons.push('TTC_LT_2_5S');
  result.emergencyEligible = result.eligibilityReasons.length > 0;
  result.risk = result.emergencyEligible ? 'EMERGENCY_ELIGIBLE' : 'PREDICTED_COLLISION';
  return result;
}
const compare = (a: string, b: string) => a < b ? -1 : a > b ? 1 : 0;

/** Simulation-only stateless evaluation. No alert/UI/voice emission or live consumer. */
export function evaluateCollisionRisk(input: CollisionInput | null | undefined): CollisionResult {
  const issues: CollisionResult['issues'] = [];
  const now = input?.nowMs, p = input?.policy, ego = input?.ego;
  const tracks: readonly unknown[] = Array.isArray(input?.tracks) ? input.tracks : [];
  if (!record(input) || input.scope !== 'simulation') issues.push(issue('INVALID_INPUT', 'SIMULATION_SCOPE_REQUIRED'));
  if (!nonnegative(now)) issues.push(issue('INVALID_INPUT', 'INVALID_EVALUATION_TIME'));
  if (!validPolicy(p)) issues.push(issue('INVALID_INPUT', 'INVALID_POLICY'));
  if (!Array.isArray(input?.tracks)) issues.push(issue('INVALID_INPUT', 'INVALID_TRACKS'));
  if (validPolicy(p) && nonnegative(now)) {
    const problem = validateBody(ego, ego?.timestamp, now, p, false, p.maxEgoAgeMs);
    if (problem) issues.push(problem);
  }
  const counts = new Map<string, number>();
  for (const e of tracks) if (record(e) && label(e.id)) counts.set(e.id, (counts.get(e.id) ?? 0) + 1);
  const evaluated = tracks.map(e => {
    if (issues.length) return unevaluated(e, ttc(issues[0].status, issues[0].reason));
    if (!record(e) || !label(e.id) || !type(e.type)) return unevaluated(e, ttc('INVALID_INPUT', 'INVALID_ENTITY_METADATA'));
    if (counts.get(e.id)! > 1) return unevaluated(e, ttc('INVALID_INPUT', 'DUPLICATE_ENTITY_ID'));
    return evaluateTrack(e as unknown as CollisionTrack, ego!, now!, p!);
  }).sort((a, b) => compare(a.entityId ?? '', b.entityId ?? '') || compare(JSON.stringify(a), JSON.stringify(b)));
  const degraded = evaluated.some(e => e.risk === 'UNKNOWN' || e.risk === 'INVALID_INPUT');
  return { status: issues.some(e => e.status === 'INVALID_INPUT') ? 'UNAVAILABLE' : issues.length || degraded ? 'DEGRADED' : 'AVAILABLE',
    evaluatedAtMs: nonnegative(now) ? now : null, policyVersion: validPolicy(p) ? p.version : null, issues, tracks: evaluated };
}
