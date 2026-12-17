import { haversineMeters } from './routeGeometry';
import { safetyBearing } from './roadSafety';

export const RADAR_POLICY_VERSION = 'rdr-03a-simulation-v1';
export const RADAR_ANGLE_EPSILON_DEG = 1e-9;
export const RADAR_DISTANCE_EPSILON_M = 1e-6;
export type RadarEntityType = 'TRAFFIC_SIGN' | 'ROAD_HAZARD' | 'STATIC_OBSTACLE' | 'DYNAMIC_OBJECT';
type Quality = 'simulation' | 'unknown' | 'unavailable';
export interface RadarPosition { readonly latitude: number; readonly longitude: number }
// Structurally accepts RDR-02 MotionHeading without a runtime/browser dependency.
export interface RadarHeading {
  readonly degrees: number | null;
  readonly source: 'simulation' | 'geolocation';
  readonly timestamp: number;
  readonly quality: Quality;
  readonly reason?: string;
}
export interface RadarVehicle {
  readonly position: RadarPosition;
  readonly speedKmh: number | null;
  readonly heading: RadarHeading | null;
  readonly timestamp: number;
  readonly positionQuality: {
    readonly source: 'simulation' | 'geolocation' | 'unknown';
    readonly status: Quality;
    readonly accuracyM: number | null;
  };
}
export interface RadarEntity {
  readonly id: string;
  readonly type: RadarEntityType;
  readonly position: RadarPosition;
  readonly source: 'simulation' | 'external' | 'unknown';
  readonly observedAt: number;
  readonly quality: Quality;
}
export interface RadarPolicy {
  readonly version: typeof RADAR_POLICY_VERSION;
  readonly detectionRangeM: number;
  readonly maxSpeedKmh: number;
  readonly maxPositionAccuracyM: number;
  readonly maxSampleAgeMs: number;
  readonly maxEntityAgeMs: number;
  readonly maxFutureSkewMs: number;
}
export interface RadarInput {
  readonly scope: 'simulation';
  readonly nowMs: number;
  readonly policy: RadarPolicy;
  readonly vehicle: RadarVehicle;
  readonly entities: readonly RadarEntity[];
}
export type RadarReason = 'INVALID_INPUT' | 'INVALID_POLICY' | 'INVALID_TIME' | 'UNSUPPORTED_SCOPE' |
  'INVALID_VEHICLE_POSITION' | 'INVALID_VEHICLE_TIMESTAMP' | 'STALE_POSITION' |
  'INVALID_POSITION_QUALITY' | 'POSITION_QUALITY_INSUFFICIENT' | 'INVALID_SPEED' |
  'SPEED_OUT_OF_POLICY_RANGE' | 'HEADING_UNAVAILABLE' | 'INVALID_HEADING' |
  'INVALID_HEADING_METADATA' | 'STALE_HEADING' | 'HEADING_SAMPLE_MISMATCH' |
  'HEADING_QUALITY_INSUFFICIENT' | 'INVALID_ENTITIES' | 'INVALID_ENTITY_POSITION' |
  'INVALID_ENTITY_METADATA' | 'DUPLICATE_ENTITY_ID' | 'STALE_ENTITY' |
  'ENTITY_QUALITY_INSUFFICIENT' | 'GEOMETRY_UNAVAILABLE' | 'BEARING_UNDEFINED' |
  'OUTSIDE_DETECTION_RANGE' | 'OUTSIDE_FOV' | 'OUTSIDE_WARNING_THRESHOLD' | 'TRAFFIC_SIGN_GEOMETRY_ONLY';
export interface RadarIssue { code: RadarReason; severity: 'invalid' | 'insufficient' }
export interface RadarSpeedPolicy { effectiveSpeedKmh: number; totalFovDeg: number; visualThresholdM: number; voiceThresholdM: number }
export interface RadarConfiguration extends RadarSpeedPolicy {
  halfFovDeg: number; detectionRangeM: number; angleToleranceDeg: number; distanceToleranceM: number;
}
export interface RadarEntityEvaluation {
  entityId: string | null; type: RadarEntityType | null;
  geographicDistanceM: number | null; bearingDeg: number | null; angularDifferenceDeg: number | null;
  insideFov: boolean | null; insideDetectionRange: boolean | null;
  visualEligible: boolean; voiceEligible: boolean; warning: 'NONE' | 'VISUAL' | 'VOICE';
  reason: RadarReason | null;
}
export interface RadarResult {
  status: 'AVAILABLE' | 'DEGRADED' | 'UNAVAILABLE';
  policyVersion: typeof RADAR_POLICY_VERSION | null; evaluatedAtMs: number | null;
  configuration: RadarConfiguration | null;
  inputValidation: { valid: boolean; issues: RadarIssue[] };
  quality: 'simulation' | 'insufficient' | 'invalid';
  entities: RadarEntityEvaluation[];
}

const finite = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const record = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
const text = (v: unknown): v is string => typeof v === 'string' && v.trim().length > 0 && v.length <= 200;
const quality = (v: unknown) => v === 'simulation' || v === 'unknown' || v === 'unavailable';
const heading = (v: unknown): v is number => finite(v) && v >= 0 && v < 360;
const stamp = (v: unknown): v is number => finite(v) && v >= 0;
const entityType = (v: unknown): v is RadarEntityType => v === 'TRAFFIC_SIGN' || v === 'ROAD_HAZARD' || v === 'STATIC_OBSTACLE' || v === 'DYNAMIC_OBJECT';
function validPosition(p: unknown): p is RadarPosition {
  return record(p) && finite(p.latitude) && Math.abs(p.latitude) <= 90 && finite(p.longitude) && Math.abs(p.longitude) <= 180;
}
function validPolicy(p: unknown): p is RadarPolicy {
  return record(p) && p.version === RADAR_POLICY_VERSION && finite(p.maxSpeedKmh) && p.maxSpeedKmh > 0 &&
    [p.detectionRangeM, p.maxPositionAccuracyM, p.maxSampleAgeMs, p.maxEntityAgeMs, p.maxFutureSkewMs].every(v => finite(v) && v >= 0);
}

/** Geographic distance only; validates before calling the existing pure helper. */
export function radarDistanceMeters(a: RadarPosition, b: RadarPosition): number | null {
  if (!validPosition(a) || !validPosition(b)) return null;
  const distance = haversineMeters([a.latitude, a.longitude], [b.latitude, b.longitude]);
  return finite(distance) ? distance : null;
}
function bearingFor(a: RadarPosition, b: RadarPosition, distance: number): number | null {
  if (distance <= RADAR_DISTANCE_EPSILON_M || Math.abs(a.latitude) === 90 ||
    (b.latitude === -a.latitude && Math.abs(a.longitude - b.longitude) % 360 === 180) ||
    Math.abs(distance - Math.PI * 6371000) <= RADAR_DISTANCE_EPSILON_M) return null;
  const bearing = safetyBearing([a.latitude, a.longitude], [b.latitude, b.longitude]);
  return heading(bearing) ? bearing : null;
}
export function radarBearingDegrees(a: RadarPosition, b: RadarPosition): number | null {
  const distance = radarDistanceMeters(a, b);
  return distance === null ? null : bearingFor(a, b, distance);
}
export function radarAngleDifference(a: number, b: number): number | null {
  return heading(a) && heading(b) ? Math.abs(((a - b + 540) % 360) - 180) : null;
}
/** FOV and warning bands deliberately have different boundaries at exactly 60. */
export function radarSpeedPolicy(speedKmh: number | null | undefined, maxSpeedKmh: number): RadarSpeedPolicy | null {
  if (!finite(speedKmh) || speedKmh < 0 || !finite(maxSpeedKmh) || maxSpeedKmh <= 0 || speedKmh > maxSpeedKmh) return null;
  const totalFovDeg = speedKmh <= 60 ? 30 : speedKmh <= 80 ? 20 : 15;
  const [visualThresholdM, voiceThresholdM] = speedKmh < 40 ? [100, 50] : speedKmh < 60 ? [150, 80] : speedKmh <= 80 ? [250, 120] : [450, 200];
  return { effectiveSpeedKmh: speedKmh, totalFovDeg, visualThresholdM, voiceThresholdM };
}
const within = (distance: number, limit: number) => distance <= limit + RADAR_DISTANCE_EPSILON_M;
function unevaluated(entity: unknown, reason: RadarReason): RadarEntityEvaluation {
  return { entityId: record(entity) && text(entity.id) ? entity.id : null, type: record(entity) && entityType(entity.type) ? entity.type : null,
    geographicDistanceM: null, bearingDeg: null, angularDifferenceDeg: null, insideFov: null, insideDetectionRange: null,
    visualEligible: false, voiceEligible: false, warning: 'NONE', reason };
}
function entityIssue(entity: unknown, policy: RadarPolicy, now: number, duplicates: Set<string>): RadarReason | null {
  if (!record(entity) || !text(entity.id) || !entityType(entity.type) ||
    (entity.source !== 'simulation' && entity.source !== 'external' && entity.source !== 'unknown') || !quality(entity.quality) ||
    !stamp(entity.observedAt) || entity.observedAt - now > policy.maxFutureSkewMs) return 'INVALID_ENTITY_METADATA';
  if (!validPosition(entity.position)) return 'INVALID_ENTITY_POSITION';
  if (duplicates.has(entity.id)) return 'DUPLICATE_ENTITY_ID';
  if (now - entity.observedAt > policy.maxEntityAgeMs) return 'STALE_ENTITY';
  if (entity.source !== 'simulation' || entity.quality !== 'simulation') return 'ENTITY_QUALITY_INSUFFICIENT';
  return null;
}
const compare = (a: string, b: string) => a < b ? -1 : a > b ? 1 : 0;

/** Stateless simulation calculation, never a sensor, route matcher or alert emitter. */
export function evaluateForwardRadar(input: RadarInput | null | undefined): RadarResult {
  const issues: RadarIssue[] = [];
  const add = (code: RadarReason, severity: RadarIssue['severity'] = 'invalid') => issues.push({ code, severity });
  const policy = input?.policy, vehicle = input?.vehicle, now = input?.nowMs;
  const entities: readonly unknown[] = Array.isArray(input?.entities) ? input.entities : [];
  if (!record(input)) add('INVALID_INPUT');
  if (input?.scope !== 'simulation') add('UNSUPPORTED_SCOPE');
  if (!validPolicy(policy)) add('INVALID_POLICY');
  if (!stamp(now)) add('INVALID_TIME');
  if (!Array.isArray(input?.entities)) add('INVALID_ENTITIES');
  if (!validPosition(vehicle?.position)) add('INVALID_VEHICLE_POSITION');
  let configuration: RadarConfiguration | null = null;
  if (validPolicy(policy) && stamp(now)) {
    if (!stamp(vehicle?.timestamp) || vehicle.timestamp - now > policy.maxFutureSkewMs) add('INVALID_VEHICLE_TIMESTAMP');
    else if (now - vehicle.timestamp > policy.maxSampleAgeMs) add('STALE_POSITION', 'insufficient');
    const q = vehicle?.positionQuality;
    if (!record(q) || (q.source !== 'simulation' && q.source !== 'geolocation' && q.source !== 'unknown') || !quality(q.status) || !finite(q.accuracyM) || q.accuracyM < 0) add('INVALID_POSITION_QUALITY');
    else if (q.source !== 'simulation' || q.status !== 'simulation' || q.accuracyM > policy.maxPositionAccuracyM) add('POSITION_QUALITY_INSUFFICIENT', 'insufficient');
    const h = vehicle?.heading;
    if (!record(h) || h.degrees == null || h.quality === 'unavailable') add('HEADING_UNAVAILABLE', 'insufficient');
    else {
      if (!heading(h.degrees)) add('INVALID_HEADING');
      if ((h.source !== 'simulation' && h.source !== 'geolocation') || !quality(h.quality) || !stamp(h.timestamp) || h.timestamp - now > policy.maxFutureSkewMs) add('INVALID_HEADING_METADATA');
      else {
        if (now - h.timestamp > policy.maxSampleAgeMs) add('STALE_HEADING', 'insufficient');
        if (h.timestamp !== vehicle?.timestamp) add('HEADING_SAMPLE_MISMATCH', 'insufficient');
        if (h.source !== 'simulation' || h.quality !== 'simulation') add('HEADING_QUALITY_INSUFFICIENT', 'insufficient');
      }
    }
    const speed = vehicle?.speedKmh;
    if (!finite(speed) || speed < 0) add('INVALID_SPEED');
    else if (speed > policy.maxSpeedKmh) add('SPEED_OUT_OF_POLICY_RANGE');
    else {
      const band = radarSpeedPolicy(speed, policy.maxSpeedKmh)!;
      configuration = { ...band, halfFovDeg: band.totalFovDeg / 2, detectionRangeM: policy.detectionRangeM,
        angleToleranceDeg: RADAR_ANGLE_EPSILON_DEG, distanceToleranceM: RADAR_DISTANCE_EPSILON_M };
    }
  }
  const counts = new Map<string, number>();
  for (const e of entities) if (record(e) && text(e.id)) counts.set(e.id, (counts.get(e.id) ?? 0) + 1);
  const duplicates = new Set([...counts].filter(([, count]) => count > 1).map(([id]) => id));
  let rejected = false;
  const evaluated = entities.map(entity => {
    if (issues.length) return unevaluated(entity, issues[0].code);
    const problem = entityIssue(entity, policy!, now!, duplicates);
    if (problem) { rejected = true; return unevaluated(entity, problem); }
    const e = entity as RadarEntity, c = configuration!;
    const distance = radarDistanceMeters(vehicle!.position, e.position);
    if (distance === null) { rejected = true; return unevaluated(e, 'GEOMETRY_UNAVAILABLE'); }
    const bearing = bearingFor(vehicle!.position, e.position, distance);
    const difference = bearing === null ? null : radarAngleDifference(vehicle!.heading!.degrees!, bearing);
    const insideRange = within(distance, c.detectionRangeM);
    const insideFov = difference === null ? null : difference <= c.halfFovDeg + RADAR_ANGLE_EPSILON_DEG;
    const result: RadarEntityEvaluation = { ...unevaluated(e, 'OUTSIDE_WARNING_THRESHOLD'), geographicDistanceM: distance,
      bearingDeg: bearing, angularDifferenceDeg: difference, insideFov, insideDetectionRange: insideRange };
    if (bearing === null) { rejected = true; result.reason = 'BEARING_UNDEFINED'; }
    else if (!insideRange) result.reason = 'OUTSIDE_DETECTION_RANGE';
    else if (!insideFov) result.reason = 'OUTSIDE_FOV';
    else if (e.type === 'TRAFFIC_SIGN') result.reason = 'TRAFFIC_SIGN_GEOMETRY_ONLY';
    else {
      result.visualEligible = within(distance, c.visualThresholdM);
      result.voiceEligible = within(distance, c.voiceThresholdM);
      result.warning = result.voiceEligible ? 'VOICE' : result.visualEligible ? 'VISUAL' : 'NONE';
      if (result.visualEligible) result.reason = null;
    }
    return result;
  }).sort((a, b) => compare(a.entityId ?? '', b.entityId ?? '') || compare(JSON.stringify(a), JSON.stringify(b)));
  const invalid = issues.some(issue => issue.severity === 'invalid');
  return { status: invalid ? 'UNAVAILABLE' : issues.length || rejected ? 'DEGRADED' : 'AVAILABLE',
    policyVersion: validPolicy(policy) ? policy.version : null, evaluatedAtMs: stamp(now) ? now : null, configuration,
    inputValidation: { valid: issues.length === 0, issues }, quality: invalid ? 'invalid' : issues.length || rejected ? 'insufficient' : 'simulation', entities: evaluated };
}
