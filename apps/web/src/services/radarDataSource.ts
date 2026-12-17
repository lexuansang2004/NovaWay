import type { RadarEntityType, RadarPosition } from './forwardRadar';

/** Offline diagnostics only. Nothing in this contract authorizes a runtime consumer. */
export const RADAR_SOURCE_VERSION = 'rdr-07b-offline-v1';
export type SourceTrustStatus = 'VERIFIED' | 'DEGRADED' | 'UNKNOWN' | 'INVALID' | 'STALE' | 'UNAVAILABLE';
export type RadarSourceType = 'EGO_MOTION' | 'MAP_ATTRIBUTE' | 'REPORTED_INCIDENT' | 'OBJECT_OBSERVATION' | 'SYNTHETIC_QA';
export type RadarSourceOrigin = 'MEASURED' | 'MAP' | 'REPORTED' | 'RECORDED' | 'SYNTHETIC';
export type RadarSourceScope = 'OFFLINE' | 'QA' | 'LIVE';
export type RadarSourceCapability = 'EGO_MOTION' | 'MAP_CONTEXT' | 'INCIDENT_CONTEXT' | 'OBJECT_POSITION' | 'OBJECT_VELOCITY' | 'OBJECT_GEOMETRY';
export type RadarSourcePurpose = 'EGO_MOTION' | 'MAP_CONTEXT' | 'INCIDENT_CONTEXT' | 'OBJECT_OBSERVATION' | 'COLLISION_ANALYSIS';
export interface SourceClock { readonly domain: 'UNIX_MS' | 'SIMULATION' | 'RECORDING'; readonly id: string }
export interface SourceTime { readonly ms: number; readonly clock: SourceClock }
export interface SourceObservation {
  readonly observedAt: SourceTime | null;
  readonly coordinateReference: 'WGS84';
  readonly position: RadarPosition | null;
  readonly positionAccuracyM: number | null;
  readonly heading?: { readonly degrees: number | null; readonly quality: 'DECLARED' | 'UNKNOWN' | 'UNAVAILABLE'; readonly accuracyDeg: number | null; readonly observedAt: SourceTime | null } | null;
  readonly velocity?: { readonly eastMps: number; readonly northMps: number; readonly frame: 'GROUND_ENU'; readonly observedAt: SourceTime | null } | null;
  readonly dimensions?: { readonly radiusM: number; readonly provenance: string } | null;
  readonly confidence?: { readonly value: number; readonly semantics: string; readonly calibrationRef: string | null } | null;
}
export interface SourceEntity extends SourceObservation {
  readonly id: string; readonly sourceId: string; readonly classification: RadarEntityType;
  readonly staticConfirmed?: boolean;
}
export interface RadarSourceBatch {
  readonly version: typeof RADAR_SOURCE_VERSION;
  readonly source: {
    readonly id: string; readonly generation: string; readonly type: RadarSourceType; readonly scope: RadarSourceScope;
    readonly provenance: { readonly origin: RadarSourceOrigin; readonly provider: string; readonly reference: string; readonly version: string };
    readonly capabilities: readonly RadarSourceCapability[];
  };
  readonly sourceTime: SourceTime | null;
  readonly sourceTimeKind: 'MEASUREMENT' | 'PUBLICATION';
  readonly receivedAt: SourceTime | null;
  readonly health: { readonly availability: 'AVAILABLE' | 'UNAVAILABLE'; readonly connected: boolean;
    readonly coverage: 'COVERED' | 'OUTSIDE' | 'UNKNOWN'; readonly discontinuity: boolean; readonly surfaceId: string | null };
  readonly batchKind: 'SNAPSHOT' | 'DELTA';
  readonly ego?: SourceObservation | null;
  readonly entities: readonly SourceEntity[];
  readonly removedEntityIds?: readonly string[];
}
/** Caller registry constrains offline declarations; it is not real-world source approval. */
export interface RadarSourceRegistration {
  readonly id: string; readonly type: RadarSourceType; readonly origin: RadarSourceOrigin;
  readonly provider: string; readonly reference: string; readonly version: string;
  readonly scopes: readonly RadarSourceScope[]; readonly capabilities: readonly RadarSourceCapability[];
  readonly entityNamespace: string;
}
export interface OfflineSourcePolicy {
  readonly use: 'OFFLINE_TEST_ONLY'; readonly reference: string;
  readonly maxAgeMs: number; readonly maxReceiveAgeMs: number; readonly maxFutureSkewMs: number; readonly maxSampleSkewMs: number;
  readonly maxPositionAccuracyM: number; readonly maxHeadingAccuracyDeg: number; readonly maxSpeedMps: number;
  readonly minConfidence: number; readonly maxSources: number; readonly maxEntities: number;
}
export interface SourceHistory {
  readonly sourceId: string; readonly generation: string; readonly sourceTime: SourceTime;
  readonly entities: readonly { readonly id: string; readonly observedAt: SourceTime }[];
  readonly removedEntityIds: readonly string[];
}
export interface RadarSourceContext {
  readonly mode: 'OFFLINE' | 'QA' | 'NORMAL'; readonly purpose: RadarSourcePurpose;
  readonly measurementNow: SourceTime; readonly receivedNow: SourceTime;
  readonly registrations: readonly RadarSourceRegistration[];
  readonly policy: OfflineSourcePolicy | null;
  readonly history?: readonly SourceHistory[];
  readonly previousEvaluation?: SourceTime | null;
  readonly surfaceId?: string | null;
}
export type SourceReasonCode = 'INVALID_INPUT' | 'INVALID_CONTEXT' | 'INVALID_POLICY' | 'MISSING_POLICY' | 'CAPACITY_EXCEEDED' |
  'MISSING_FIELD' | 'INVALID_FIELD' | 'MISSING_TIMESTAMP' | 'INVALID_TIMESTAMP' | 'FUTURE_TIMESTAMP' | 'STALE_MEASUREMENT' |
  'STALE_RECEIPT' | 'CLOCK_MISMATCH' | 'CLOCK_DISCONTINUITY' | 'TIME_REVERSED' | 'OUT_OF_ORDER' | 'SAMPLE_TIME_MISMATCH' |
  'MISSING_SOURCE_IDENTITY' | 'UNKNOWN_SOURCE' | 'SOURCE_IDENTITY_MISMATCH' | 'PROVENANCE_MISMATCH' | 'MISSING_PROVENANCE' |
  'SCOPE_MISMATCH' | 'UNSUPPORTED_CAPABILITY' | 'DUPLICATE_SOURCE' | 'SOURCE_UNAVAILABLE' | 'OUTSIDE_COVERAGE' |
  'COVERAGE_UNKNOWN' | 'SURFACE_UNCONFIRMED' | 'POSITION_DISCONTINUITY' | 'MISSING_POSITION' | 'INVALID_COORDINATE' |
  'UNSUPPORTED_COORDINATE_REFERENCE' | 'MISSING_ACCURACY' | 'INVALID_ACCURACY' | 'ACCURACY_INSUFFICIENT' |
  'HEADING_UNAVAILABLE' | 'INVALID_HEADING' | 'HEADING_QUALITY_UNKNOWN' | 'MISSING_VELOCITY' | 'INVALID_VELOCITY' |
  'UNSUPPORTED_VELOCITY_FRAME' | 'MISSING_DIMENSIONS' | 'INVALID_DIMENSIONS' | 'MISSING_CONFIDENCE' | 'INVALID_CONFIDENCE' |
  'CONFIDENCE_UNCALIBRATED' | 'CONFIDENCE_INSUFFICIENT' | 'MISSING_CLASSIFICATION' | 'UNSUPPORTED_CLASSIFICATION' |
  'STATIC_UNCONFIRMED' | 'CONTRADICTORY_STATIC_MOTION' | 'DUPLICATE_ENTITY_ID' | 'CONFLICTING_POSITION' |
  'CONFLICTING_VELOCITY' | 'CONFLICTING_CLASSIFICATION' | 'ENTITY_MISSING' | 'ENTITY_REAPPEARED' | 'REMOVAL_CONFLICT' |
  'GENERATION_CHANGED' | 'MISSING_OBSERVATIONS' | 'CONTRADICTORY_HEADING_VELOCITY';
export interface SourceValidationIssue {
  code: SourceReasonCode; field: string; status: Exclude<SourceTrustStatus, 'VERIFIED'>;
  category: 'SCHEMA' | 'MEASUREMENT' | 'SOURCE' | 'CAPABILITY' | 'CONFLICT' | 'HISTORY';
}
export interface SourceAssessment {
  status: SourceTrustStatus;
  structuralValidity: 'VALID' | 'INVALID';
  measurementQuality: SourceTrustStatus;
  reasons: SourceValidationIssue[];
  missingRequiredFields: string[]; invalidFields: string[];
}
export interface EntitySourceAssessment extends SourceAssessment { entityId: string | null; identityKey: string | null }
export interface BatchSourceAssessment extends SourceAssessment {
  sourceId: string | null; generation: string | null; sourceType: RadarSourceType | null;
  capabilities: { declared: RadarSourceCapability[]; recognized: RadarSourceCapability[] };
  ego: SourceAssessment | null; entities: EntitySourceAssessment[];
}
export interface RadarSourceValidation extends SourceAssessment {
  version: typeof RADAR_SOURCE_VERSION; evaluatedAtMs: number | null; sources: BatchSourceAssessment[];
  sourceApproval: 'NOT_APPROVED'; liveSafetyEligible: false; voiceEligible: false; emergencyEligible: false;
  coreAdmission: 'NOT_CONNECTED';
  restrictions: readonly ['OFFLINE_DIAGNOSTICS_ONLY', 'NO_LIVE_SOURCE_APPROVAL', 'SIMULATION_CORE_UNCHANGED'];
}
type RecordValue = Record<string, unknown>;
type AddIssue = (code: SourceReasonCode, field: string, status?: Exclude<SourceTrustStatus, 'VERIFIED'>, category?: SourceValidationIssue['category']) => void;
const record = (v: unknown): v is RecordValue => !!v && typeof v === 'object' && !Array.isArray(v);
const finite = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const nonnegative = (v: unknown): v is number => finite(v) && v >= 0 && v <= Number.MAX_SAFE_INTEGER;
const label = (v: unknown): v is string => typeof v === 'string' && v.trim().length > 0 && v.length <= 200;
const sourceTypes: readonly RadarSourceType[] = ['EGO_MOTION', 'MAP_ATTRIBUTE', 'REPORTED_INCIDENT', 'OBJECT_OBSERVATION', 'SYNTHETIC_QA'];
const origins: readonly RadarSourceOrigin[] = ['MEASURED', 'MAP', 'REPORTED', 'RECORDED', 'SYNTHETIC'];
const scopes: readonly RadarSourceScope[] = ['OFFLINE', 'QA', 'LIVE'];
const capabilities: readonly RadarSourceCapability[] = ['EGO_MOTION', 'MAP_CONTEXT', 'INCIDENT_CONTEXT', 'OBJECT_POSITION', 'OBJECT_VELOCITY', 'OBJECT_GEOMETRY'];
const purposes: readonly RadarSourcePurpose[] = ['EGO_MOTION', 'MAP_CONTEXT', 'INCIDENT_CONTEXT', 'OBJECT_OBSERVATION', 'COLLISION_ANALYSIS'];
const member = <T extends string>(v: unknown, options: readonly T[]): v is T => typeof v === 'string' && options.includes(v as T);
const labels = (v: unknown): v is string[] => Array.isArray(v) && v.every(label) && new Set(v).size === v.length;
const clock = (v: unknown): v is SourceClock => record(v) && member(v.domain, ['UNIX_MS', 'SIMULATION', 'RECORDING']) && label(v.id);
const time = (v: unknown): v is SourceTime => record(v) && nonnegative(v.ms) && clock(v.clock);
const sameClock = (a: SourceTime, b: SourceTime) => a.clock.domain === b.clock.domain && a.clock.id === b.clock.id;
const position = (v: unknown): v is RadarPosition => record(v) && finite(v.latitude) && Math.abs(v.latitude) <= 90 && finite(v.longitude) && Math.abs(v.longitude) <= 180;
const compare = (a: string, b: string) => a < b ? -1 : a > b ? 1 : 0;
const allowedCapabilities: Record<RadarSourceType, readonly RadarSourceCapability[]> = {
  EGO_MOTION: ['EGO_MOTION'], MAP_ATTRIBUTE: ['MAP_CONTEXT'], REPORTED_INCIDENT: ['INCIDENT_CONTEXT'],
  OBJECT_OBSERVATION: ['OBJECT_POSITION', 'OBJECT_VELOCITY', 'OBJECT_GEOMETRY'], SYNTHETIC_QA: capabilities,
};
const requiredCapability: Record<RadarSourcePurpose, RadarSourceCapability> = {
  EGO_MOTION: 'EGO_MOTION', MAP_CONTEXT: 'MAP_CONTEXT', INCIDENT_CONTEXT: 'INCIDENT_CONTEXT',
  OBJECT_OBSERVATION: 'OBJECT_POSITION', COLLISION_ANALYSIS: 'OBJECT_POSITION',
};
const rank: Record<SourceTrustStatus, number> = { VERIFIED: 0, DEGRADED: 1, UNKNOWN: 2, STALE: 3, UNAVAILABLE: 4, INVALID: 5 };
function assessment(issues: readonly SourceValidationIssue[]): SourceAssessment {
  const reasons = [...issues].sort((a, b) => compare(a.field, b.field) || compare(a.code, b.code) || compare(a.category, b.category));
  const worst = (values: readonly SourceValidationIssue[]) => values.reduce<SourceTrustStatus>((s, v) => rank[v.status] > rank[s] ? v.status : s, 'VERIFIED');
  return { status: worst(reasons), structuralValidity: reasons.some(i => i.category === 'SCHEMA') ? 'INVALID' : 'VALID',
    measurementQuality: worst(reasons.filter(i => ['SCHEMA', 'MEASUREMENT', 'CONFLICT', 'HISTORY'].includes(i.category))), reasons,
    missingRequiredFields: [...new Set(reasons.filter(i => i.code.startsWith('MISSING_') || i.code === 'HEADING_UNAVAILABLE').map(i => i.field))].sort(compare),
    invalidFields: [...new Set(reasons.filter(i => i.status === 'INVALID').map(i => i.field))].sort(compare) };
}
function policyValid(p: unknown): p is OfflineSourcePolicy {
  return record(p) && p.use === 'OFFLINE_TEST_ONLY' && label(p.reference) &&
    ['maxAgeMs', 'maxReceiveAgeMs', 'maxFutureSkewMs', 'maxSampleSkewMs', 'maxPositionAccuracyM', 'maxHeadingAccuracyDeg', 'maxSpeedMps', 'minConfidence'].every(k => nonnegative(p[k])) &&
    (p.minConfidence as number) <= 1 && (p.maxHeadingAccuracyDeg as number) <= 180 &&
    Number.isSafeInteger(p.maxSources) && (p.maxSources as number) > 0 && (p.maxSources as number) <= 64 &&
    Number.isSafeInteger(p.maxEntities) && (p.maxEntities as number) > 0 && (p.maxEntities as number) <= 10000;
}
function registrationValid(r: unknown): r is RadarSourceRegistration {
  return record(r) && label(r.id) && member(r.type, sourceTypes) && member(r.origin, origins) &&
    [r.provider, r.reference, r.version, r.entityNamespace].every(label) &&
    labels(r.scopes) && r.scopes.every(s => member(s, scopes)) && r.scopes.length > 0 &&
    labels(r.capabilities) && r.capabilities.every(c => member(c, capabilities) && allowedCapabilities[r.type as RadarSourceType].includes(c)) &&
    (r.type === 'SYNTHETIC_QA' ? r.origin === 'SYNTHETIC' : r.origin === 'RECORDED' ||
      r.origin === (r.type === 'MAP_ATTRIBUTE' ? 'MAP' : r.type === 'REPORTED_INCIDENT' ? 'REPORTED' : 'MEASURED'));
}
function historyValid(h: unknown): h is SourceHistory {
  return record(h) && label(h.sourceId) && label(h.generation) && time(h.sourceTime) && labels(h.removedEntityIds) &&
    Array.isArray(h.entities) && h.entities.length <= 10000 && h.entities.every(e => record(e) && label(e.id) && time(e.observedAt)) &&
    new Set(h.entities.map(e => e.id)).size === h.entities.length;
}
function contextValid(c: unknown): c is RadarSourceContext {
  return record(c) && member(c.mode, ['OFFLINE', 'QA', 'NORMAL']) && member(c.purpose, purposes) && time(c.measurementNow) && time(c.receivedNow) &&
    Array.isArray(c.registrations) && c.registrations.length <= 64 && c.registrations.every(registrationValid) &&
    new Set(c.registrations.map(r => r.id)).size === c.registrations.length &&
    (c.previousEvaluation == null || time(c.previousEvaluation)) && (c.surfaceId == null || label(c.surfaceId)) &&
    (c.history === undefined || Array.isArray(c.history) && c.history.length <= 64 && c.history.every(historyValid) && new Set(c.history.map(h => h.sourceId)).size === c.history.length);
}
function checkTime(value: unknown, field: string, now: SourceTime, p: OfflineSourcePolicy | null, add: AddIssue, receipt = false): SourceTime | null {
  if (value == null) { add('MISSING_TIMESTAMP', field, 'UNKNOWN', value === null ? 'MEASUREMENT' : 'SCHEMA'); return null; }
  if (!time(value)) { add('INVALID_TIMESTAMP', field); return null; }
  if (!sameClock(value, now)) add('CLOCK_MISMATCH', field, 'UNKNOWN', 'MEASUREMENT');
  else if (p) {
    if (value.ms - now.ms > p.maxFutureSkewMs) add('FUTURE_TIMESTAMP', field, 'INVALID', 'MEASUREMENT');
    if (now.ms - value.ms > (receipt ? p.maxReceiveAgeMs : p.maxAgeMs)) add(receipt ? 'STALE_RECEIPT' : 'STALE_MEASUREMENT', field, 'STALE', 'MEASUREMENT');
  }
  return value;
}
function checkSampleTime(sample: SourceTime | null, body: SourceTime | null, field: string, p: OfflineSourcePolicy | null, add: AddIssue) {
  if (!sample || !body) return;
  if (!sameClock(sample, body)) add('CLOCK_MISMATCH', field, 'UNKNOWN', 'MEASUREMENT');
  else if (p && Math.abs(sample.ms - body.ms) > p.maxSampleSkewMs) add('SAMPLE_TIME_MISMATCH', field, 'UNKNOWN', 'MEASUREMENT');
}
function checkObservation(v: unknown, field: string, c: RadarSourceContext, p: OfflineSourcePolicy | null, add: AddIssue, ego: boolean, classification: unknown): SourceTime | null {
  if (!record(v)) { add('MISSING_FIELD', field, v == null ? 'UNKNOWN' : 'INVALID'); return null; }
  const stamp = checkTime(v.observedAt, field + '.observedAt', c.measurementNow, p, add);
  if (v.coordinateReference !== 'WGS84') add('UNSUPPORTED_COORDINATE_REFERENCE', field + '.coordinateReference');
  if (v.position == null) add('MISSING_POSITION', field + '.position', 'UNKNOWN', v.position === null ? 'MEASUREMENT' : 'SCHEMA');
  else if (!position(v.position)) add('INVALID_COORDINATE', field + '.position');
  if (v.positionAccuracyM == null) add('MISSING_ACCURACY', field + '.positionAccuracyM', 'UNKNOWN', v.positionAccuracyM === null ? 'MEASUREMENT' : 'SCHEMA');
  else if (!nonnegative(v.positionAccuracyM)) add('INVALID_ACCURACY', field + '.positionAccuracyM');
  else if (p && v.positionAccuracyM > p.maxPositionAccuracyM) add('ACCURACY_INSUFFICIENT', field + '.positionAccuracyM', 'DEGRADED', 'MEASUREMENT');
  const motionRequired = c.purpose === 'EGO_MOTION' || c.purpose === 'COLLISION_ANALYSIS' || !ego && c.purpose === 'OBJECT_OBSERVATION' && classification === 'DYNAMIC_OBJECT';
  const h = v.heading;
  if (h == null) { if (ego && motionRequired) add('HEADING_UNAVAILABLE', field + '.heading', 'UNKNOWN', 'MEASUREMENT'); }
  else if (!record(h)) add('INVALID_HEADING', field + '.heading');
  else {
    if (h.degrees == null) add('HEADING_UNAVAILABLE', field + '.heading.degrees', 'UNKNOWN', 'MEASUREMENT');
    else if (!finite(h.degrees) || h.degrees < 0 || h.degrees >= 360) add('INVALID_HEADING', field + '.heading.degrees');
    if (!member(h.quality, ['DECLARED', 'UNKNOWN', 'UNAVAILABLE'])) add('INVALID_FIELD', field + '.heading.quality');
    else if (h.quality !== 'DECLARED') add('HEADING_QUALITY_UNKNOWN', field + '.heading.quality', 'UNKNOWN', 'MEASUREMENT');
    if (h.accuracyDeg == null) add('HEADING_QUALITY_UNKNOWN', field + '.heading.accuracyDeg', 'UNKNOWN', 'MEASUREMENT');
    else if (!nonnegative(h.accuracyDeg) || h.accuracyDeg > 180) add('INVALID_ACCURACY', field + '.heading.accuracyDeg');
    else if (p && h.accuracyDeg > p.maxHeadingAccuracyDeg) add('HEADING_QUALITY_UNKNOWN', field + '.heading.accuracyDeg', 'DEGRADED', 'MEASUREMENT');
    checkSampleTime(checkTime(h.observedAt, field + '.heading.observedAt', c.measurementNow, p, add), stamp, field + '.heading.observedAt', p, add);
  }
  const vel = v.velocity;
  if (vel == null) { if (motionRequired && (ego || classification === 'DYNAMIC_OBJECT')) add('MISSING_VELOCITY', field + '.velocity', 'UNKNOWN', 'MEASUREMENT'); }
  else if (!record(vel)) add('INVALID_VELOCITY', field + '.velocity');
  else {
    if (!finite(vel.eastMps) || !finite(vel.northMps)) add('INVALID_VELOCITY', field + '.velocity');
    else if (!finite(Math.hypot(vel.eastMps, vel.northMps)) || p && Math.hypot(vel.eastMps, vel.northMps) > p.maxSpeedMps) add('INVALID_VELOCITY', field + '.velocity', 'INVALID', 'MEASUREMENT');
    if (vel.frame !== 'GROUND_ENU') add('UNSUPPORTED_VELOCITY_FRAME', field + '.velocity.frame');
    checkSampleTime(checkTime(vel.observedAt, field + '.velocity.observedAt', c.measurementNow, p, add), stamp, field + '.velocity.observedAt', p, add);
    if (vel.frame === 'GROUND_ENU' && finite(vel.eastMps) && finite(vel.northMps) && Math.hypot(vel.eastMps, vel.northMps) > 0 &&
      record(h) && finite(h.degrees) && h.degrees >= 0 && h.degrees < 360 && nonnegative(h.accuracyDeg) && h.accuracyDeg <= 180 &&
      time(h.observedAt) && time(vel.observedAt) && sameClock(h.observedAt, vel.observedAt) && h.observedAt.ms === vel.observedAt.ms) {
      const direction = (Math.atan2(vel.eastMps, vel.northMps) * 180 / Math.PI + 360) % 360;
      const difference = Math.abs(((h.degrees - direction + 540) % 360) - 180);
      // Numerical angular tolerance only, not a safety or sensor-accuracy allowance.
      if (difference > h.accuracyDeg + 1e-9) add('CONTRADICTORY_HEADING_VELOCITY', field + '.velocity', 'INVALID', 'CONFLICT');
    }
  }
  const geometry = v.dimensions;
  if (geometry == null) { if (c.purpose === 'COLLISION_ANALYSIS') add('MISSING_DIMENSIONS', field + '.dimensions', 'UNKNOWN', 'MEASUREMENT'); }
  else if (!record(geometry) || !finite(geometry.radiusM) || geometry.radiusM <= 0 || !label(geometry.provenance)) add('INVALID_DIMENSIONS', field + '.dimensions');
  const confidence = v.confidence;
  const confidenceRequired = !ego && ['OBJECT_OBSERVATION', 'COLLISION_ANALYSIS'].includes(c.purpose);
  if (confidence == null) { if (confidenceRequired) add('MISSING_CONFIDENCE', field + '.confidence', 'UNKNOWN', 'MEASUREMENT'); }
  else if (!record(confidence) || !finite(confidence.value) || confidence.value < 0 || confidence.value > 1 || !label(confidence.semantics)) add('INVALID_CONFIDENCE', field + '.confidence');
  else if (confidenceRequired) {
    if (!label(confidence.calibrationRef)) add('CONFIDENCE_UNCALIBRATED', field + '.confidence.calibrationRef', 'UNKNOWN', 'MEASUREMENT');
    if (p && confidence.value < p.minConfidence) add('CONFIDENCE_INSUFFICIENT', field + '.confidence.value', 'DEGRADED', 'MEASUREMENT');
  }
  if (!ego && c.purpose === 'COLLISION_ANALYSIS') {
    if (classification === 'STATIC_OBSTACLE') {
      if (v.staticConfirmed !== true) add('STATIC_UNCONFIRMED', field + '.staticConfirmed', 'UNKNOWN', 'MEASUREMENT');
      if (record(vel) && (vel.eastMps !== 0 || vel.northMps !== 0)) add('CONTRADICTORY_STATIC_MOTION', field + '.velocity', 'INVALID', 'CONFLICT');
    } else if (classification !== 'DYNAMIC_OBJECT') add('UNSUPPORTED_CLASSIFICATION', field + '.classification', 'UNKNOWN', 'CAPABILITY');
  }
  return stamp;
}
interface CheckedEntity { raw: RecordValue; stamp: SourceTime | null; issues: SourceValidationIssue[]; output: EntitySourceAssessment; namespace: string | null }
interface CheckedBatch { issues: SourceValidationIssue[]; output: BatchSourceAssessment; entities: CheckedEntity[] }
function checkBatch(v: unknown, index: number, c: RadarSourceContext, p: OfflineSourcePolicy | null, counts: Map<string, number>): CheckedBatch {
  const issues: SourceValidationIssue[] = [];
  const add: AddIssue = (code, field, status = 'INVALID', category = 'SCHEMA') => { issues.push({ code, field, status, category }); };
  const s = record(v) && record(v.source) ? v.source : {};
  const id = label(s.id) ? s.id : null, gen = label(s.generation) ? s.generation : null;
  const base = 'sources.' + (id ?? index);
  const type = member(s.type, sourceTypes) ? s.type : null;
  const declared = Array.isArray(s.capabilities) ? s.capabilities.filter(v => member(v, capabilities)) : [];
  const output: BatchSourceAssessment = { ...assessment([]), sourceId: id, generation: gen, sourceType: type, capabilities: { declared: [...declared].sort(compare), recognized: [] }, ego: null, entities: [] };
  const checked: CheckedBatch = { issues, output, entities: [] };
  if (!record(v)) { add('INVALID_INPUT', base); return checked; }
  if (v.version !== RADAR_SOURCE_VERSION) add('INVALID_FIELD', base + '.version');
  if (!id || !gen) add(s.id == null || s.generation == null ? 'MISSING_SOURCE_IDENTITY' : 'INVALID_FIELD', base + '.source', s.id == null || s.generation == null ? 'UNKNOWN' : 'INVALID');
  if (!type) add('INVALID_FIELD', base + '.source.type');
  if (id && counts.get(id)! > 1) add('DUPLICATE_SOURCE', base + '.source.id', 'INVALID', 'CONFLICT');
  const registration = c.registrations.find(r => r.id === id);
  if (!registration) add('UNKNOWN_SOURCE', base + '.source.id', 'UNKNOWN', 'SOURCE');
  if (registration && type !== registration.type) add('SOURCE_IDENTITY_MISMATCH', base + '.source.type', 'INVALID', 'SOURCE');
  const prov = s.provenance;
  if (prov == null) add('MISSING_PROVENANCE', base + '.source.provenance', 'UNKNOWN');
  else if (!record(prov) || !member(prov.origin, origins) || ![prov.provider, prov.reference, prov.version].every(label)) add('INVALID_FIELD', base + '.source.provenance');
  else if (registration && (prov.origin !== registration.origin || prov.provider !== registration.provider || prov.reference !== registration.reference || prov.version !== registration.version)) add('PROVENANCE_MISMATCH', base + '.source.provenance', 'INVALID', 'SOURCE');
  const origin = record(prov) ? prov.origin : null;
  if (!member(s.scope, scopes)) add('INVALID_FIELD', base + '.source.scope');
  else if (registration && !registration.scopes.includes(s.scope) ||
    origin === 'SYNTHETIC' && (s.scope !== 'QA' || c.mode === 'NORMAL' || type !== 'SYNTHETIC_QA') ||
    type === 'SYNTHETIC_QA' && origin !== 'SYNTHETIC' || origin === 'RECORDED' && s.scope !== 'OFFLINE') add('SCOPE_MISMATCH', base + '.source.scope', 'INVALID', 'SOURCE');
  if (!labels(s.capabilities) || !s.capabilities.every(v => member(v, capabilities))) add('INVALID_FIELD', base + '.source.capabilities');
  if (type && (declared.some(cap => !allowedCapabilities[type].includes(cap)) || registration && declared.some(cap => !registration.capabilities.includes(cap)))) add('UNSUPPORTED_CAPABILITY', base + '.source.capabilities', 'INVALID', 'CAPABILITY');
  if (registration && type === registration.type && !issues.some(i => ['SOURCE', 'CAPABILITY', 'SCHEMA'].includes(i.category))) output.capabilities.recognized = [...declared].sort(compare);
  if (!output.capabilities.recognized.includes(requiredCapability[c.purpose])) add('UNSUPPORTED_CAPABILITY', base + '.source.capabilities', 'UNKNOWN', 'CAPABILITY');
  if (c.purpose === 'COLLISION_ANALYSIS' && !['OBJECT_VELOCITY', 'OBJECT_GEOMETRY'].every(cap => output.capabilities.recognized.includes(cap as RadarSourceCapability))) add('UNSUPPORTED_CAPABILITY', base + '.source.capabilities', 'UNKNOWN', 'CAPABILITY');
  const sourceTime = checkTime(v.sourceTime, base + '.sourceTime', c.measurementNow, p, add);
  const received = checkTime(v.receivedAt, base + '.receivedAt', c.receivedNow, p, add, true);
  if (!member(v.sourceTimeKind, ['MEASUREMENT', 'PUBLICATION'])) add('INVALID_FIELD', base + '.sourceTimeKind');
  if (sourceTime && received && sameClock(sourceTime, received) && p && sourceTime.ms - received.ms > p.maxFutureSkewMs) add('FUTURE_TIMESTAMP', base + '.sourceTime', 'INVALID', 'MEASUREMENT');
  if (sourceTime && origin === 'SYNTHETIC' && sourceTime.clock.domain !== 'SIMULATION' || sourceTime && origin === 'RECORDED' && sourceTime.clock.domain !== 'RECORDING') add('CLOCK_MISMATCH', base + '.sourceTime', 'UNKNOWN', 'SOURCE');
  if (sourceTime && ['MEASURED', 'MAP', 'REPORTED'].includes(origin as string) && sourceTime.clock.domain !== 'UNIX_MS') add('CLOCK_MISMATCH', base + '.sourceTime', 'UNKNOWN', 'SOURCE');
  const health = v.health;
  if (!record(health) || !member(health.availability, ['AVAILABLE', 'UNAVAILABLE']) || typeof health.connected !== 'boolean' || !member(health.coverage, ['COVERED', 'OUTSIDE', 'UNKNOWN']) || typeof health.discontinuity !== 'boolean' || !(health.surfaceId === null || label(health.surfaceId))) add('INVALID_FIELD', base + '.health');
  else {
    if (health.availability === 'UNAVAILABLE' || !health.connected) add('SOURCE_UNAVAILABLE', base + '.health', 'UNAVAILABLE', 'SOURCE');
    if (health.coverage === 'OUTSIDE') add('OUTSIDE_COVERAGE', base + '.health.coverage', 'UNAVAILABLE', 'SOURCE');
    if (health.coverage === 'UNKNOWN') add('COVERAGE_UNKNOWN', base + '.health.coverage', 'DEGRADED', 'SOURCE');
    if (health.discontinuity) add('POSITION_DISCONTINUITY', base + '.health.discontinuity', 'UNKNOWN', 'MEASUREMENT');
    if (c.purpose === 'COLLISION_ANALYSIS' && (!label(c.surfaceId) || health.surfaceId !== c.surfaceId)) add('SURFACE_UNCONFIRMED', base + '.health.surfaceId', 'UNKNOWN', 'MEASUREMENT');
  }
  if (!member(v.batchKind, ['SNAPSHOT', 'DELTA'])) add('INVALID_FIELD', base + '.batchKind');
  if (v.removedEntityIds !== undefined && !labels(v.removedEntityIds)) add('INVALID_FIELD', base + '.removedEntityIds');
  const removed = labels(v.removedEntityIds) ? v.removedEntityIds : [];
  const history = c.history?.find(h => h.sourceId === id);
  if (history) {
    if (history.generation !== gen) add('GENERATION_CHANGED', base + '.source.generation', 'UNKNOWN', 'HISTORY');
    else if (sourceTime && !sameClock(history.sourceTime, sourceTime)) add('CLOCK_DISCONTINUITY', base + '.sourceTime', 'UNKNOWN', 'HISTORY');
    else if (sourceTime && sourceTime.ms < history.sourceTime.ms) add('OUT_OF_ORDER', base + '.sourceTime', 'INVALID', 'HISTORY');
  }
  if (v.ego != null || ['EGO_MOTION', 'COLLISION_ANALYSIS'].includes(c.purpose)) {
    const egoIssues: SourceValidationIssue[] = [];
    const egoAdd: AddIssue = (code, field, status = 'INVALID', category = 'SCHEMA') => { egoIssues.push({ code, field, status, category }); };
    const egoTime = checkObservation(v.ego, base + '.ego', c, p, egoAdd, true, null);
    if (v.sourceTimeKind === 'MEASUREMENT') checkSampleTime(egoTime, sourceTime, base + '.ego.observedAt', p, egoAdd);
    output.ego = assessment(egoIssues); issues.push(...egoIssues);
  }
  if (!Array.isArray(v.entities)) { add('MISSING_FIELD', base + '.entities', v.entities == null ? 'UNKNOWN' : 'INVALID'); return checked; }
  if (v.entities.length > (p?.maxEntities ?? 10000)) { add('CAPACITY_EXCEEDED', base + '.entities'); return checked; }
  if (!v.entities.length && ['OBJECT_OBSERVATION', 'COLLISION_ANALYSIS'].includes(c.purpose)) add('MISSING_OBSERVATIONS', base + '.entities', 'UNKNOWN', 'MEASUREMENT');
  const entityCounts = new Map<string, number>();
  for (const e of v.entities) if (record(e) && label(e.id)) entityCounts.set(e.id, (entityCounts.get(e.id) ?? 0) + 1);
  if (history && history.generation === gen && v.batchKind === 'SNAPSHOT' && history.entities.some(e => !entityCounts.has(e.id))) add('ENTITY_MISSING', base + '.entities', 'UNKNOWN', 'HISTORY');
  for (const e of v.entities) {
    const entityIssues: SourceValidationIssue[] = [];
    const entityAdd: AddIssue = (code, field, status = 'INVALID', category = 'SCHEMA') => { entityIssues.push({ code, field, status, category }); };
    const entityId = record(e) && label(e.id) ? e.id : null, field = base + '.entities.' + (entityId ?? 'unknown');
    const stamp = checkObservation(e, field, c, p, entityAdd, false, record(e) ? e.classification : null);
    if (!entityId) entityAdd(!record(e) || e.id == null ? 'MISSING_SOURCE_IDENTITY' : 'INVALID_FIELD', field + '.id', !record(e) || e.id == null ? 'UNKNOWN' : 'INVALID');
    if (record(e)) {
      if (e.sourceId !== id) entityAdd('SOURCE_IDENTITY_MISMATCH', field + '.sourceId', 'INVALID', 'SOURCE');
      if (e.classification == null) entityAdd('MISSING_CLASSIFICATION', field + '.classification', 'UNKNOWN');
      else if (!member(e.classification, ['TRAFFIC_SIGN', 'ROAD_HAZARD', 'STATIC_OBSTACLE', 'DYNAMIC_OBJECT'])) entityAdd('UNSUPPORTED_CLASSIFICATION', field + '.classification');
      if (type === 'EGO_MOTION' || type === 'MAP_ATTRIBUTE' && e.classification !== 'TRAFFIC_SIGN' || type === 'REPORTED_INCIDENT' && e.classification !== 'ROAD_HAZARD') entityAdd('UNSUPPORTED_CAPABILITY', field, 'INVALID', 'CAPABILITY');
      if (e.staticConfirmed !== undefined && typeof e.staticConfirmed !== 'boolean') entityAdd('INVALID_FIELD', field + '.staticConfirmed');
      if (v.sourceTimeKind === 'MEASUREMENT') checkSampleTime(stamp, sourceTime, field + '.observedAt', p, entityAdd);
      if (entityId && entityCounts.get(entityId)! > 1) entityAdd('DUPLICATE_ENTITY_ID', field + '.id', 'INVALID', 'CONFLICT');
      if (entityId && removed.includes(entityId)) entityAdd('REMOVAL_CONFLICT', field + '.id', 'INVALID', 'CONFLICT');
      if (entityId && history?.generation === gen) {
        if (history.removedEntityIds.includes(entityId)) entityAdd('ENTITY_REAPPEARED', field + '.id', 'UNKNOWN', 'HISTORY');
        const old = history.entities.find(item => item.id === entityId)?.observedAt;
        if (old && stamp && !sameClock(old, stamp)) entityAdd('CLOCK_DISCONTINUITY', field + '.observedAt', 'UNKNOWN', 'HISTORY');
        else if (old && stamp && old.ms > stamp.ms) entityAdd('OUT_OF_ORDER', field + '.observedAt', 'INVALID', 'HISTORY');
      }
    }
    checked.entities.push({ raw: record(e) ? e : {}, stamp, namespace: registration?.entityNamespace ?? null, issues: entityIssues,
      output: { ...assessment(entityIssues), entityId, identityKey: id && gen && entityId ? JSON.stringify([id, gen, entityId]) : null } });
  }
  return checked;
}
function addConflicts(batches: CheckedBatch[]) {
  const groups = new Map<string, CheckedEntity[]>();
  for (const b of batches) for (const e of b.entities) if (e.namespace && e.output.entityId && e.stamp) {
    const key = JSON.stringify([e.namespace, e.output.entityId, e.stamp.clock.domain, e.stamp.clock.id, e.stamp.ms]);
    const group = groups.get(key) ?? []; group.push(e); groups.set(key, group);
  }
  for (const group of groups.values()) if (group.length > 1) {
    const signatures = (e: CheckedEntity) => ({
      CONFLICTING_POSITION: position(e.raw.position) ? JSON.stringify([e.raw.position.latitude, e.raw.position.longitude]) : null,
      CONFLICTING_VELOCITY: record(e.raw.velocity) && e.raw.velocity.frame === 'GROUND_ENU' && finite(e.raw.velocity.eastMps) && finite(e.raw.velocity.northMps) ? JSON.stringify([e.raw.velocity.eastMps, e.raw.velocity.northMps]) : null,
      CONFLICTING_CLASSIFICATION: typeof e.raw.classification === 'string' ? e.raw.classification : null,
    });
    for (const key of ['CONFLICTING_POSITION', 'CONFLICTING_VELOCITY', 'CONFLICTING_CLASSIFICATION'] as const) {
      const values = new Set(group.map(e => signatures(e)[key]).filter(v => v !== null));
      if (values.size > 1) for (const e of group) e.issues.push({ code: key, field: 'entities.' + e.output.identityKey, status: 'INVALID', category: 'CONFLICT' });
    }
  }
}

/** Pure offline validation. No clock reads, Core calls, output observations, events or live admissions. */
export function validateRadarSources(input: unknown, context: unknown): RadarSourceValidation {
  const global: SourceValidationIssue[] = [];
  const add: AddIssue = (code, field, status = 'INVALID', category = 'SCHEMA') => { global.push({ code, field, status, category }); };
  const result = (sources: BatchSourceAssessment[] = []): RadarSourceValidation => ({ ...assessment([...global, ...sources.flatMap(s => s.reasons)]),
    version: RADAR_SOURCE_VERSION, evaluatedAtMs: contextValid(context) ? context.measurementNow.ms : null, sources,
    sourceApproval: 'NOT_APPROVED', liveSafetyEligible: false, voiceEligible: false, emergencyEligible: false,
    coreAdmission: 'NOT_CONNECTED', restrictions: ['OFFLINE_DIAGNOSTICS_ONLY', 'NO_LIVE_SOURCE_APPROVAL', 'SIMULATION_CORE_UNCHANGED'] });
  if (!contextValid(context)) { add('INVALID_CONTEXT', 'context'); return result(); }
  const c = context;
  const p = policyValid(c.policy) ? c.policy : null;
  if (c.policy == null) add('MISSING_POLICY', 'context.policy', 'UNKNOWN', 'MEASUREMENT');
  else if (!p) { add('INVALID_POLICY', 'context.policy'); return result(); }
  if (c.previousEvaluation) {
    if (!sameClock(c.previousEvaluation, c.measurementNow)) add('CLOCK_DISCONTINUITY', 'context.previousEvaluation', 'UNKNOWN', 'HISTORY');
    else if (c.previousEvaluation.ms > c.measurementNow.ms) add('TIME_REVERSED', 'context.measurementNow', 'INVALID', 'HISTORY');
  }
  if (!Array.isArray(input)) { add('INVALID_INPUT', 'sources'); return result(); }
  if (input.length === 0) { add('SOURCE_UNAVAILABLE', 'sources', 'UNAVAILABLE', 'SOURCE'); return result(); }
  const total = input.reduce((n, b) => n + (record(b) && Array.isArray(b.entities) ? b.entities.length : 0), 0);
  if (input.length > (p?.maxSources ?? 64) || total > (p?.maxEntities ?? 10000)) { add('CAPACITY_EXCEEDED', 'sources'); return result(); }
  const counts = new Map<string, number>();
  for (const b of input) if (record(b) && record(b.source) && label(b.source.id)) counts.set(b.source.id, (counts.get(b.source.id) ?? 0) + 1);
  const checked = input.map((b, i) => checkBatch(b, i, c, p, counts));
  addConflicts(checked);
  for (const b of checked) {
    const parentIssues = [...global, ...b.issues];
    if (b.output.ego) Object.assign(b.output.ego, assessment([...parentIssues, ...b.output.ego.reasons]));
    for (const e of b.entities) { Object.assign(e.output, assessment([...parentIssues, ...e.issues])); b.issues.push(...e.issues); }
    b.output.entities = b.entities.map(e => e.output).sort((a, b) => compare(a.identityKey ?? '', b.identityKey ?? '') || compare(JSON.stringify(a), JSON.stringify(b)));
    b.issues.push(...global);
    Object.assign(b.output, assessment(b.issues));
  }
  return result(checked.map(b => b.output).sort((a, b) => compare(a.sourceId ?? '', b.sourceId ?? '') || compare(a.generation ?? '', b.generation ?? '') || compare(JSON.stringify(a), JSON.stringify(b))));
}
