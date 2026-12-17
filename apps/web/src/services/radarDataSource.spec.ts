import { describe, expect, it, vi } from 'vitest';
import { RADAR_SOURCE_VERSION, validateRadarSources, type RadarSourceBatch, type RadarSourceContext,
  type RadarSourceRegistration, type SourceHistory, type SourceObservation, type SourceReasonCode, type SourceTime } from './radarDataSource';
import { createSimulation, simulationAction, simulationInputs } from '../qa/radarSimulator';

const measured = (ms = 100000): SourceTime => ({ ms, clock: { domain: 'SIMULATION', id: 'test-run' } });
const received = (ms = 900000): SourceTime => ({ ms, clock: { domain: 'UNIX_MS', id: 'test-receiver' } });
const caps = ['EGO_MOTION', 'MAP_CONTEXT', 'INCIDENT_CONTEXT', 'OBJECT_POSITION', 'OBJECT_VELOCITY', 'OBJECT_GEOMETRY'] as const;
function observation(): SourceObservation {
  return { observedAt: measured(), coordinateReference: 'WGS84', position: { latitude: 0, longitude: 0 }, positionAccuracyM: 0.5,
    heading: { degrees: 0, quality: 'DECLARED', accuracyDeg: 1, observedAt: measured() },
    velocity: { eastMps: 0, northMps: 10, frame: 'GROUND_ENU', observedAt: measured() },
    dimensions: { radiusM: 1, provenance: 'synthetic-circle-fixture' },
    confidence: { value: 0.8, semantics: 'synthetic-test-score', calibrationRef: 'synthetic-test-only' } };
}
function batch(): RadarSourceBatch {
  return { version: RADAR_SOURCE_VERSION,
    source: { id: 'fixture', generation: 'run-1', type: 'SYNTHETIC_QA', scope: 'QA',
      provenance: { origin: 'SYNTHETIC', provider: 'offline-fixture', reference: 'test-dataset', version: 'v1' }, capabilities: [...caps] },
    sourceTime: measured(), sourceTimeKind: 'MEASUREMENT', receivedAt: received(),
    health: { availability: 'AVAILABLE', connected: true, coverage: 'COVERED', discontinuity: false, surfaceId: 'test-plane' }, batchKind: 'SNAPSHOT',
    ego: observation(), entities: [{ ...observation(), id: 'vehicle', sourceId: 'fixture', classification: 'DYNAMIC_OBJECT' }], removedEntityIds: [] };
}
function registration(b = batch()): RadarSourceRegistration {
  return { id: b.source.id, type: b.source.type, origin: b.source.provenance.origin,
    provider: b.source.provenance.provider, reference: b.source.provenance.reference, version: b.source.provenance.version,
    capabilities: [...b.source.capabilities], scopes: [b.source.scope], entityNamespace: 'fixture-namespace' };
}
function context(): RadarSourceContext {
  return { mode: 'OFFLINE', purpose: 'OBJECT_OBSERVATION', measurementNow: measured(), receivedNow: received(), registrations: [registration()], surfaceId: 'test-plane',
    policy: { use: 'OFFLINE_TEST_ONLY', reference: 'DECLARED TEST POLICY, NOT LIVE SAFETY LIMITS', maxAgeMs: 1000, maxReceiveAgeMs: 500,
      maxFutureSkewMs: 0, maxSampleSkewMs: 0, maxPositionAccuracyM: 2, maxHeadingAccuracyDeg: 5, maxSpeedMps: 50,
      minConfidence: 0.5, maxSources: 8, maxEntities: 2048 } };
}
const missing = Symbol('delete fixture field');
function change<T>(original: T, field: string, value: unknown): T {
  const data = structuredClone(original), parts = field.split('.');
  let owner = data as Record<string, unknown>;
  for (const part of parts.slice(0, -1)) owner = owner[part] as Record<string, unknown>;
  if (value === missing) delete owner[parts.at(-1)!]; else owner[parts.at(-1)!] = value;
  return data;
}
const evaluate = (b: unknown = batch(), c: unknown = context()) => validateRadarSources([b], c);
const has = (result: ReturnType<typeof evaluate>, code: SourceReasonCode) => expect(result.reasons.map(i => i.code)).toContain(code);
function noSafety(result: ReturnType<typeof evaluate>) {
  expect(result.sourceApproval).toBe('NOT_APPROVED'); expect(result.liveSafetyEligible).toBe(false);
  expect(result.voiceEligible).toBe(false); expect(result.emergencyEligible).toBe(false); expect(result.coreAdmission).toBe('NOT_CONNECTED');
}
function history(): SourceHistory {
  return { sourceId: 'fixture', generation: 'run-1', sourceTime: measured(99900),
    entities: [{ id: 'vehicle', observedAt: measured(99900) }], removedEntityIds: [] };
}
function historyContext(h = history()): RadarSourceContext { return { ...context(), history: [h] }; }
function otherSource(namespace: string) {
  const second = change(change(batch(), 'source.id', 'second'), 'entities.0.sourceId', 'second');
  const c = { ...context(), registrations: [registration(), { ...registration(second), entityNamespace: namespace }] };
  return { second, c };
}
function external(kind: 'EGO_MOTION' | 'MAP_ATTRIBUTE' | 'REPORTED_INCIDENT' | 'OBJECT_OBSERVATION') {
  const origin = kind === 'MAP_ATTRIBUTE' ? 'MAP' : kind === 'REPORTED_INCIDENT' ? 'REPORTED' : 'MEASURED';
  const capability = kind === 'MAP_ATTRIBUTE' ? ['MAP_CONTEXT'] : kind === 'REPORTED_INCIDENT' ? ['INCIDENT_CONTEXT'] : kind === 'EGO_MOTION' ? ['EGO_MOTION'] : ['OBJECT_POSITION', 'OBJECT_VELOCITY', 'OBJECT_GEOMETRY'];
  let b = change(batch(), 'source.type', kind);
  b = change(change(change(b, 'source.scope', 'OFFLINE'), 'source.provenance.origin', origin), 'source.capabilities', capability);
  const unixTime = (t: SourceTime) => ({ ...t, clock: { domain: 'UNIX_MS' as const, id: 'offline-measurements' } });
  const body = (o: SourceObservation) => ({ ...o, observedAt: unixTime(measured()),
    heading: o.heading ? { ...o.heading, observedAt: unixTime(measured()) } : null,
    velocity: o.velocity ? { ...o.velocity, observedAt: unixTime(measured()) } : null });
  b = { ...b, sourceTime: unixTime(measured()), ego: body(observation()),
    entities: kind === 'EGO_MOTION' ? [] : [{ ...body(observation()), id: 'vehicle', sourceId: 'fixture',
      classification: kind === 'MAP_ATTRIBUTE' ? 'TRAFFIC_SIGN' : kind === 'REPORTED_INCIDENT' ? 'ROAD_HAZARD' : 'DYNAMIC_OBJECT' }] };
  const c: RadarSourceContext = { ...context(), purpose: kind === 'MAP_ATTRIBUTE' ? 'MAP_CONTEXT' : kind === 'REPORTED_INCIDENT' ? 'INCIDENT_CONTEXT' : kind === 'EGO_MOTION' ? 'EGO_MOTION' : 'OBJECT_OBSERVATION',
    measurementNow: unixTime(measured()), registrations: [registration(b)] };
  return { b, c };
}

describe('RDR07B contract, source identity and separate safety approval', () => {
  it('CT01 verifies supplied synthetic offline evidence without any safety admission', () => {
    const r = evaluate(); expect(r.status).toBe('VERIFIED'); expect(r.structuralValidity).toBe('VALID'); expect(r.measurementQuality).toBe('VERIFIED'); noSafety(r);
    expect(r.sources[0].entities[0].identityKey).toBe('["fixture","run-1","vehicle"]');
    expect(r.reasons).toEqual([]); expect(r.sources[0].capabilities.recognized).toEqual([...caps].sort());
  });
  it.each([null, undefined, false, 5, 'source', {}])('CT02 rejects malformed root %j', value => {
    const r = validateRadarSources(value, context()); expect(r.status).toBe('INVALID'); has(r, 'INVALID_INPUT'); noSafety(r);
  });
  it.each([null, {}, [], { mode: 'OFFLINE' }])('CT03 rejects malformed context %j', c => {
    const r = evaluate(batch(), c); expect(r.status).toBe('INVALID'); has(r, 'INVALID_CONTEXT'); noSafety(r);
  });
  it.each(['source.id', 'source.generation', 'source.provenance', 'entities.0.id', 'entities.0.classification'])('CT04 reports missing field %s', field => {
    const r = evaluate(change(batch(), field, missing)); expect(r.status).not.toBe('VERIFIED'); expect(r.missingRequiredFields.length).toBeGreaterThan(0); noSafety(r);
  });
  it.each(['version', 'source.type', 'source.scope', 'source.capabilities', 'batchKind', 'entities'])('CT05 rejects wrong field type %s', field => {
    const r = evaluate(change(batch(), field, 123)); expect(r.status).toBe('INVALID'); expect(r.structuralValidity).toBe('INVALID'); noSafety(r);
  });
  it('CT06 unknown source is not made known by a high confidence or approved flag', () => {
    const c = { ...context(), registrations: [] }, b = { ...batch(), approvedLive: true, safetyApproved: true };
    const r = evaluate(b, c); has(r, 'UNKNOWN_SOURCE'); expect(r.status).toBe('UNKNOWN'); noSafety(r);
  });
  it.each(['provider', 'reference', 'version', 'origin'])('CT07 compares provenance %s to caller registry', field => {
    const r = evaluate(change(batch(), 'source.provenance.' + field, field === 'origin' ? 'MEASURED' : 'other'));
    has(r, 'PROVENANCE_MISMATCH'); expect(r.status).toBe('INVALID'); noSafety(r);
  });
  it('CT08 rejects entity/source identity mismatch', () => { const r = evaluate(change(batch(), 'entities.0.sourceId', 'other')); has(r, 'SOURCE_IDENTITY_MISMATCH'); noSafety(r); });
  it('CT09 forbids forged ego-source object capability even if the registry is altered', () => {
    const { b, c } = external('EGO_MOTION');
    const invalidRegistry = change(c, 'registrations.0.capabilities', ['EGO_MOTION', 'OBJECT_POSITION']);
    has(evaluate(b, invalidRegistry), 'INVALID_CONTEXT');
    const r = evaluate(change(b, 'source.capabilities', ['EGO_MOTION', 'OBJECT_POSITION']), c); has(r, 'UNSUPPORTED_CAPABILITY'); noSafety(r);
  });
  it('CT10 missing policy never verifies batch quality or supplies operational defaults', () => {
    const r = evaluate(batch(), { ...context(), policy: null }); expect(r.status).toBe('UNKNOWN'); expect(r.sources[0].status).toBe('UNKNOWN'); has(r, 'MISSING_POLICY'); noSafety(r);
  });
  it.each([['use', 'LIVE_APPROVED'], ['maxAgeMs', -1], ['minConfidence', 1.1], ['maxSpeedMps', Infinity], ['maxEntities', 0], ['maxSources', 65]])('CT11 rejects policy %s=%s', (key, value) => {
    const r = evaluate(batch(), change(context(), 'policy.' + key, value)); expect(r.status).toBe('INVALID'); has(r, 'INVALID_POLICY'); noSafety(r);
  });
  it('CT12 enforces explicit capacity without partial trusted results', () => {
    const r = evaluate(change(batch(), 'entities', Array.from({ length: 3 }, (_, i) => ({ ...batch().entities[0], id: String(i) }))), change(context(), 'policy.maxEntities', 2));
    expect(r.sources).toEqual([]); has(r, 'CAPACITY_EXCEEDED'); noSafety(r);
  });
  it('CT13 nullable data remains unknown rather than schema-invalid or invented', () => {
    const b = change(change(batch(), 'entities.0.positionAccuracyM', null), 'entities.0.velocity', null), r = evaluate(b);
    expect(r.structuralValidity).toBe('VALID'); expect(r.status).toBe('UNKNOWN'); has(r, 'MISSING_ACCURACY'); has(r, 'MISSING_VELOCITY');
    expect(b.entities[0].positionAccuracyM).toBeNull(); expect(b.entities[0].velocity).toBeNull(); noSafety(r);
  });
});

describe('RDR07B time, clock domains and freshness', () => {
  it.each(['sourceTime', 'receivedAt', 'entities.0.observedAt', 'ego.observedAt'])('TM01 does not fabricate missing %s', field => {
    const b = change(batch(), field, null), r = evaluate(b); has(r, 'MISSING_TIMESTAMP'); expect(r.status).toBe('UNKNOWN'); noSafety(r);
  });
  it.each([NaN, Infinity, -1, '100000', Number.MAX_SAFE_INTEGER + 1])('TM02 rejects invalid numeric timestamp %s', ms => {
    const r = evaluate(change(batch(), 'sourceTime.ms', ms)); has(r, 'INVALID_TIMESTAMP'); expect(r.status).toBe('INVALID'); noSafety(r);
  });
  it.each([[1000, 'VERIFIED'], [1000.01, 'STALE']])('TM03 measurement age %s has expected boundary %s', (age, expected) => {
    const r = evaluate(batch(), change(context(), 'measurementNow.ms', 100000 + Number(age))); expect(r.status).toBe(expected); noSafety(r);
  });
  it.each([[500, 'VERIFIED'], [500.01, 'STALE']])('TM04 receipt age %s has expected boundary %s', (age, expected) => {
    const r = evaluate(batch(), change(context(), 'receivedNow.ms', 900000 + Number(age))); expect(r.status).toBe(expected); if (expected === 'STALE') has(r, 'STALE_RECEIPT'); noSafety(r);
  });
  it('TM05 future measurement and fresh receipt do not make old data usable', () => {
    has(evaluate(batch(), change(context(), 'measurementNow.ms', 99999)), 'FUTURE_TIMESTAMP');
    const r = evaluate(batch(), change(context(), 'measurementNow.ms', 101001)); has(r, 'STALE_MEASUREMENT'); expect(r.status).toBe('STALE'); noSafety(r);
  });
  it('TM06 compares future receipt to the receive clock only', () => {
    const r = evaluate(batch(), change(context(), 'receivedNow.ms', 899999)); has(r, 'FUTURE_TIMESTAMP'); expect(r.status).toBe('INVALID'); noSafety(r);
  });
  it.each(['SIMULATION', 'RECORDING'])('TM07 refuses clock-domain substitution %s', domain => {
    const r = evaluate(change(batch(), 'receivedAt.clock.domain', domain)); has(r, 'CLOCK_MISMATCH'); expect(r.status).toBe('UNKNOWN'); noSafety(r);
  });
  it('TM08 never compares equal numeric timestamps across different run IDs', () => {
    const r = evaluate(change(batch(), 'entities.0.observedAt.clock.id', 'old-run')); has(r, 'CLOCK_MISMATCH'); expect(r.status).toBe('UNKNOWN'); noSafety(r);
  });
  it('TM09 reports asynchronous heading/velocity without aligning or modifying observations', () => {
    const r = evaluate(change(batch(), 'entities.0.velocity.observedAt.ms', 99999)); has(r, 'SAMPLE_TIME_MISMATCH'); expect(r.status).toBe('UNKNOWN'); noSafety(r);
  });
  it('TM10 publication freshness cannot substitute for stale object observation', () => {
    const b = change(change(batch(), 'sourceTimeKind', 'PUBLICATION'), 'entities.0.observedAt.ms', 98000);
    const r = evaluate(b); has(r, 'STALE_MEASUREMENT'); expect(r.status).toBe('STALE'); noSafety(r);
  });
  it('TM11 detects source and observation out-of-order against explicit history', () => {
    const r = evaluate(batch(), historyContext({ ...history(), sourceTime: measured(100001), entities: [{ id: 'vehicle', observedAt: measured(100001) }] }));
    expect(r.reasons.filter(i => i.code === 'OUT_OF_ORDER')).toHaveLength(2); expect(r.status).toBe('INVALID'); noSafety(r);
  });
  it('TM12 detects evaluation clock reversal without using wall time', () => {
    const r = evaluate(batch(), { ...context(), previousEvaluation: measured(100001) }); has(r, 'TIME_REVERSED'); expect(r.status).toBe('INVALID'); noSafety(r);
  });
  it('TM13 reports history clock discontinuity rather than comparing epochs', () => {
    const r = evaluate(batch(), historyContext({ ...history(), sourceTime: { ms: 1, clock: { domain: 'RECORDING', id: 'another' } } }));
    has(r, 'CLOCK_DISCONTINUITY'); expect(r.status).toBe('UNKNOWN'); noSafety(r);
  });
  it('TM14 preserves legitimate zero simulation timestamp', () => {
    const b = batch(); const replaceTimes = (o: unknown): unknown => {
      if (Array.isArray(o)) return o.map(replaceTimes);
      if (!o || typeof o !== 'object') return o;
      const d = o as Record<string, unknown>;
      return Object.fromEntries(Object.entries(d).map(([k, v]) => [k, k === 'ms' ? 0 : replaceTimes(v)]));
    };
    const r = evaluate(replaceTimes(b), { ...context(), measurementNow: measured(0), receivedNow: received(0) });
    expect(r.status).toBe('VERIFIED'); expect(r.evaluatedAtMs).toBe(0); noSafety(r);
  });
});

describe('RDR07B coordinates and measurement quality', () => {
  it.each([0, 90, 180, 270, 359])('GEO01 handles valid heading %s without treating north as missing', degrees => {
    const radians = degrees * Math.PI / 180;
    const b = change(change(change(batch(), 'ego.heading.degrees', degrees), 'ego.velocity.eastMps', 10 * Math.sin(radians)), 'ego.velocity.northMps', 10 * Math.cos(radians));
    const r = evaluate(b); expect(r.status).toBe('VERIFIED'); noSafety(r);
  });
  it.each([NaN, Infinity, -0.01, 360, 720, '90'])('GEO02 rejects heading %s without normalization', degrees => {
    const r = evaluate(change(batch(), 'ego.heading.degrees', degrees)); has(r, 'INVALID_HEADING'); expect(r.status).toBe('INVALID'); noSafety(r);
  });
  it.each([[91, 0], [-91, 0], [0, 181], [0, -181], [NaN, 0], [0, Infinity]])('GEO03 rejects coordinate %s/%s', (latitude, longitude) => {
    const r = evaluate(change(batch(), 'entities.0.position', { latitude, longitude })); has(r, 'INVALID_COORDINATE'); noSafety(r);
  });
  it.each([[-90, -180], [90, 180], [0, 0], [-10, -20]])('GEO04 accepts bounded WGS84 coordinate %s/%s only structurally', (latitude, longitude) => {
    const r = evaluate(change(batch(), 'entities.0.position', { latitude, longitude })); expect(r.status).toBe('VERIFIED'); noSafety(r);
  });
  it('GEO05 does not transform unsupported CRS', () => { const r = evaluate(change(batch(), 'entities.0.coordinateReference', 'EPSG:3857')); has(r, 'UNSUPPORTED_COORDINATE_REFERENCE'); noSafety(r); });
  it.each([-1, NaN, Infinity, '1'])('GEO06 rejects accuracy %s', value => { const r = evaluate(change(batch(), 'entities.0.positionAccuracyM', value)); has(r, 'INVALID_ACCURACY'); noSafety(r); });
  it.each([[2, 'VERIFIED'], [2.01, 'DEGRADED']])('GEO07 accuracy %s has offline status %s', (value, expected) => {
    const r = evaluate(change(batch(), 'entities.0.positionAccuracyM', value)); expect(r.status).toBe(expected); noSafety(r);
  });
  it('GEO08 numeric heading with unknown quality remains UNKNOWN', () => { const r = evaluate(change(batch(), 'ego.heading.quality', 'UNKNOWN')); expect(r.status).toBe('UNKNOWN'); has(r, 'HEADING_QUALITY_UNKNOWN'); noSafety(r); });
  it.each([null, undefined])('GEO09 missing confidence %s remains unknown', value => { const r = evaluate(change(batch(), 'entities.0.confidence', value)); has(r, 'MISSING_CONFIDENCE'); expect(r.status).toBe('UNKNOWN'); noSafety(r); });
  it.each([-1, 1.01, NaN, Infinity, '1'])('GEO10 rejects malformed confidence %s', value => { const r = evaluate(change(batch(), 'entities.0.confidence.value', value)); has(r, 'INVALID_CONFIDENCE'); noSafety(r); });
  it('GEO11 uncalibrated score 1 does not establish measurement quality', () => {
    const r = evaluate(change(change(batch(), 'entities.0.confidence.value', 1), 'entities.0.confidence.calibrationRef', null)); has(r, 'CONFIDENCE_UNCALIBRATED'); expect(r.status).toBe('UNKNOWN'); noSafety(r);
  });
  it('GEO12 confidence below policy degrades without becoming safe', () => { const r = evaluate(change(batch(), 'entities.0.confidence.value', 0.49)); has(r, 'CONFIDENCE_INSUFFICIENT'); expect(r.status).toBe('DEGRADED'); noSafety(r); });
  it.each([NaN, Infinity, '5'])('GEO13 invalid velocity component %s is rejected', eastMps => { const r = evaluate(change(batch(), 'entities.0.velocity.eastMps', eastMps)); has(r, 'INVALID_VELOCITY'); noSafety(r); });
  it('GEO14 signed velocity components are valid, over-policy magnitude is not', () => {
    expect(evaluate(change(change(batch(), 'entities.0.velocity.eastMps', -10), 'entities.0.heading.degrees', 315)).status).toBe('VERIFIED');
    has(evaluate(change(batch(), 'entities.0.velocity.eastMps', 51)), 'INVALID_VELOCITY');
  });
  it('GEO15 relative/radial velocity is not silently treated as ground velocity', () => { const r = evaluate(change(batch(), 'entities.0.velocity.frame', 'SENSOR_RELATIVE')); has(r, 'UNSUPPORTED_VELOCITY_FRAME'); noSafety(r); });
  it('GEO16 missing geometry stays unknown during collision analysis', () => { const r = evaluate(change(batch(), 'entities.0.dimensions', null), { ...context(), purpose: 'COLLISION_ANALYSIS' }); has(r, 'MISSING_DIMENSIONS'); expect(r.status).toBe('UNKNOWN'); noSafety(r); });
  it.each([0, -1, NaN, Infinity])('GEO17 rejects radius %s', radiusM => { const r = evaluate(change(batch(), 'entities.0.dimensions.radiusM', radiusM)); has(r, 'INVALID_DIMENSIONS'); noSafety(r); });
  it('GEO18 static classification requires explicit static evidence', () => {
    const b = change(change(batch(), 'entities.0.classification', 'STATIC_OBSTACLE'), 'entities.0.velocity', null);
    const c = { ...context(), purpose: 'COLLISION_ANALYSIS' };
    has(evaluate(b, c), 'STATIC_UNCONFIRMED');
    expect(evaluate(change(b, 'entities.0.staticConfirmed', true), c).status).toBe('VERIFIED');
    const moving = change(change(batch(), 'entities.0.classification', 'STATIC_OBSTACLE'), 'entities.0.staticConfirmed', true);
    has(evaluate(moving, c), 'CONTRADICTORY_STATIC_MOTION');
  });
  it.each(['TRAFFIC_SIGN', 'ROAD_HAZARD'])('GEO19 excludes %s from collision-grade classification', classification => {
    const r = evaluate(change(batch(), 'entities.0.classification', classification), { ...context(), purpose: 'COLLISION_ANALYSIS' }); has(r, 'UNSUPPORTED_CLASSIFICATION'); noSafety(r);
  });
  it('GEO20 contradicting simultaneous travel heading and ground velocity are rejected', () => {
    const r = evaluate(change(batch(), 'ego.heading.degrees', 90)); has(r, 'CONTRADICTORY_HEADING_VELOCITY'); expect(r.status).toBe('INVALID'); noSafety(r);
  });
  it('GEO21 direction consistency uses declared angular uncertainty without treating zero velocity as north', () => {
    expect(evaluate(change(batch(), 'ego.heading.degrees', 1)).status).toBe('VERIFIED');
    has(evaluate(change(batch(), 'ego.heading.degrees', 1.01)), 'CONTRADICTORY_HEADING_VELOCITY');
    const stopped = change(change(change(batch(), 'ego.velocity.eastMps', 0), 'ego.velocity.northMps', 0), 'ego.heading.degrees', 90);
    expect(evaluate(stopped).reasons.some(i => i.code === 'CONTRADICTORY_HEADING_VELOCITY')).toBe(false); noSafety(evaluate(stopped));
  });
  it('GEO22 nullable position remains missing rather than fabricating an object location', () => {
    const b = change(batch(), 'entities.0.position', null), r = evaluate(b);
    expect(r.structuralValidity).toBe('VALID'); expect(r.status).toBe('UNKNOWN'); has(r, 'MISSING_POSITION');
    expect(b.entities[0].position).toBeNull(); noSafety(r);
  });
});

describe('RDR07B entity identity, conflicts and declared history', () => {
  it('ID01 rejects every duplicate and reports contradictory positions', () => {
    const b = batch(), r = evaluate({ ...b, entities: [b.entities[0], { ...b.entities[0], position: { latitude: 1, longitude: 0 } }] });
    expect(r.sources[0].entities.every(e => e.reasons.some(i => i.code === 'DUPLICATE_ENTITY_ID'))).toBe(true);
    expect(r.sources[0].entities.every(e => e.reasons.some(i => i.code === 'CONFLICTING_POSITION'))).toBe(true); noSafety(r);
  });
  it.each([['position.latitude', 1, 'CONFLICTING_POSITION'], ['velocity.eastMps', 2, 'CONFLICTING_VELOCITY'], ['classification', 'STATIC_OBSTACLE', 'CONFLICTING_CLASSIFICATION']])('ID02 detects shared-namespace conflict %s', (field, value, code) => {
    const { second, c } = otherSource('fixture-namespace');
    const r = validateRadarSources([batch(), change(second, 'entities.0.' + field, value)], c);
    expect(r.sources.every(s => s.entities[0].reasons.some(i => i.code === code))).toBe(true); expect(r.status).toBe('INVALID'); noSafety(r);
  });
  it('ID03 same raw ID in independent source namespaces is not silently fused', () => {
    const { second, c } = otherSource('independent-namespace'), r = validateRadarSources([batch(), change(second, 'entities.0.position.latitude', 1)], c);
    expect(r.status).toBe('VERIFIED'); expect(r.sources).toHaveLength(2);
    expect(new Set(r.sources.map(s => s.entities[0].identityKey)).size).toBe(2); noSafety(r);
  });
  it('ID04 does not compare changing positions at different observation times as simultaneous conflicts', () => {
    const { second, c } = otherSource('fixture-namespace');
    const older = change(change(change(second, 'entities.0.position.latitude', 1), 'entities.0.observedAt.ms', 99999), 'sourceTimeKind', 'PUBLICATION');
    const r = validateRadarSources([batch(), older], c); expect(r.reasons.some(i => i.code === 'CONFLICTING_POSITION')).toBe(false); noSafety(r);
  });
  it('ID05 duplicate source batches cannot produce a first-wins result', () => { const r = validateRadarSources([batch(), batch()], context()); expect(r.sources.every(s => s.status === 'INVALID')).toBe(true); has(r, 'DUPLICATE_SOURCE'); noSafety(r); });
  it('ID06 snapshot disappearance is unknown, not scene clear', () => {
    const r = evaluate(change(batch(), 'entities', []), historyContext()); has(r, 'ENTITY_MISSING'); expect(r.status).toBe('UNKNOWN'); noSafety(r);
    expect(evaluate(change(batch(), 'entities', [])).status).toBe('UNKNOWN');
  });
  it('ID07 delta absence alone is not an explicit removal', () => {
    const { b, c } = external('EGO_MOTION');
    const r = evaluate({ ...b, batchKind: 'DELTA' }, { ...c, history: [{ ...history(), sourceTime: b.sourceTime! }] });
    expect(r.reasons.some(i => i.code === 'ENTITY_MISSING')).toBe(false); noSafety(r);
  });
  it('ID08 reappearance is diagnosed only against supplied removal history', () => {
    const r = evaluate(batch(), historyContext({ ...history(), entities: [], removedEntityIds: ['vehicle'] })); has(r, 'ENTITY_REAPPEARED'); expect(r.status).toBe('UNKNOWN'); noSafety(r);
  });
  it('ID09 conflicting present/remove claims are invalid', () => { const r = evaluate({ ...batch(), removedEntityIds: ['vehicle'] }); has(r, 'REMOVAL_CONFLICT'); expect(r.status).toBe('INVALID'); noSafety(r); });
  it('ID10 generation changes do not inherit old temporal continuity', () => {
    const r = evaluate(change(batch(), 'source.generation', 'run-2'), historyContext({ ...history(), sourceTime: measured(200000) }));
    has(r, 'GENERATION_CHANGED'); expect(r.reasons.some(i => i.code === 'OUT_OF_ORDER')).toBe(false); expect(r.status).toBe('UNKNOWN'); noSafety(r);
  });
});

describe('RDR07B RDR07A failure-mode signal coverage (not physical detection)', () => {
  const cases: [string, string, unknown, SourceReasonCode, string][] = [
    ['FM01 GPS/source loss', 'health.availability', 'UNAVAILABLE', 'SOURCE_UNAVAILABLE', 'UNAVAILABLE'],
    ['FM02 heading uncertain', 'ego.heading.quality', 'UNKNOWN', 'HEADING_QUALITY_UNKNOWN', 'UNKNOWN'],
    ['FM03 stale source', 'sourceTime.ms', 98000, 'STALE_MEASUREMENT', 'STALE'],
    ['FM07 bad classification', 'entities.0.classification', 'unrecognized', 'UNSUPPORTED_CLASSIFICATION', 'INVALID'],
    ['FM08 low position quality', 'entities.0.positionAccuracyM', 50, 'ACCURACY_INSUFFICIENT', 'DEGRADED'],
    ['FM09 missing velocity', 'entities.0.velocity', null, 'MISSING_VELOCITY', 'UNKNOWN'],
    ['FM10 missing confidence', 'entities.0.confidence', null, 'MISSING_CONFIDENCE', 'UNKNOWN'],
    ['FM11 slow receipt', 'receivedAt.ms', 899000, 'STALE_RECEIPT', 'STALE'],
    ['FM12 no coverage', 'health.coverage', 'OUTSIDE', 'OUTSIDE_COVERAGE', 'UNAVAILABLE'],
    ['FM13 disconnected', 'health.connected', false, 'SOURCE_UNAVAILABLE', 'UNAVAILABLE'],
    ['FM16 tunnel/discontinuity signal', 'health.discontinuity', true, 'POSITION_DISCONTINUITY', 'UNKNOWN'],
    ['FM17 synthetic claiming live', 'source.scope', 'LIVE', 'SCOPE_MISMATCH', 'INVALID'],
    ['FM18 unlicensed/unregistered provenance', 'source.provenance.reference', 'unapproved-data', 'PROVENANCE_MISMATCH', 'INVALID'],
  ];
  it.each(cases)('%s', (_name, field, value, code, expected) => {
    const r = evaluate(change(batch(), field, value)); has(r, code); expect(r.status).toBe(expected); noSafety(r);
  });
  it('FM04 disappearing entity uses snapshot/history, not a guessed clear', () => { const r = evaluate(change(batch(), 'entities', []), historyContext()); has(r, 'ENTITY_MISSING'); noSafety(r); });
  it('FM05 changed identity has no invented physical association', () => {
    const r = evaluate(change(batch(), 'entities.0.id', 'replacement-id'), historyContext()); has(r, 'ENTITY_MISSING'); expect(r.sources[0].entities[0].identityKey).toContain('replacement-id'); noSafety(r);
  });
  it('FM06 repeated observation is rejected rather than doubled', () => { const b = batch(), r = evaluate({ ...b, entities: [b.entities[0], b.entities[0]] }); has(r, 'DUPLICATE_ENTITY_ID'); noSafety(r); });
  it('FM14 contradictory registered sources are not resolved by higher confidence', () => {
    const { second, c } = otherSource('fixture-namespace'); const r = validateRadarSources([batch(), change(change(second, 'entities.0.position.latitude', 1), 'entities.0.confidence.value', 1)], c);
    has(r, 'CONFLICTING_POSITION'); expect(r.sources.every(s => s.status === 'INVALID')).toBe(true); noSafety(r);
  });
  it('FM15 surface mismatch prevents collision-analysis verification', () => { const r = evaluate(change(batch(), 'health.surfaceId', 'different-level'), { ...context(), purpose: 'COLLISION_ANALYSIS' }); has(r, 'SURFACE_UNCONFIRMED'); expect(r.status).toBe('UNKNOWN'); noSafety(r); });
});

describe('RDR07B independent offline integration A-H and runtime isolation', () => {
  it('A synthetic snapshot meets explicit offline policy; no live path', () => { const r = evaluate(); expect(r.status).toBe('VERIFIED'); noSafety(r); });
  it('B missing timestamp remains missing and blocks verification', () => { const b = change(batch(), 'entities.0.observedAt', null), r = evaluate(b); has(r, 'MISSING_TIMESTAMP'); expect(b.entities[0].observedAt).toBeNull(); noSafety(r); });
  it('C stale observation is ineligible even with a current source publication', () => { const b = change(change(batch(), 'sourceTimeKind', 'PUBLICATION'), 'entities.0.observedAt.ms', 97000), r = evaluate(b); expect(r.status).toBe('STALE'); noSafety(r); });
  it('D GPS-only can describe ego motion, never object observations', () => {
    const { b, c } = external('EGO_MOTION'); const r = evaluate(b, c); expect(r.status).toBe('VERIFIED'); expect(r.sources[0].capabilities.recognized).toEqual(['EGO_MOTION']);
    const objectRequest = evaluate(b, { ...c, purpose: 'OBJECT_OBSERVATION' }); has(objectRequest, 'UNSUPPORTED_CAPABILITY'); noSafety(r); noSafety(objectRequest);
  });
  it('E reported incidents remain advisory metadata rather than collision tracks', () => {
    const { b, c } = external('REPORTED_INCIDENT');
    const incident = change(change(change(b, 'entities.0.velocity', null), 'entities.0.dimensions', null), 'entities.0.confidence', null);
    const r = evaluate(incident, c); expect(r.status).toBe('VERIFIED'); noSafety(r);
    const collision = evaluate(incident, { ...c, purpose: 'COLLISION_ANALYSIS' }); has(collision, 'UNSUPPORTED_CAPABILITY'); has(collision, 'MISSING_DIMENSIONS'); has(collision, 'UNSUPPORTED_CLASSIFICATION'); noSafety(collision);
  });
  it('F conflicting source observations stay separate and invalid', () => {
    const { second, c } = otherSource('fixture-namespace'), r = validateRadarSources([batch(), change(second, 'entities.0.velocity.northMps', -10)], c);
    expect(r.sources).toHaveLength(2); expect(r.status).toBe('INVALID'); has(r, 'CONFLICTING_VELOCITY'); noSafety(r);
  });
  it('G synthetic origin cannot claim live scope, even with a permissive offline registry', () => {
    const b = change(batch(), 'source.scope', 'LIVE'), c = change(context(), 'registrations.0.scopes', ['LIVE']);
    const r = evaluate(b, c); expect(r.status).toBe('INVALID'); has(r, 'SCOPE_MISMATCH'); noSafety(r);
  });
  it('H two independent explicit histories replay to identical diagnostics', () => {
    const inputs = [batch(), change(batch(), 'entities.0.velocity', null), change(batch(), 'health.availability', 'UNAVAILABLE')];
    const replay = () => inputs.map(b => evaluate(structuredClone(b), structuredClone(historyContext())));
    expect(replay()).toEqual(replay()); replay().forEach(noSafety);
  });
  it.each(['OFFLINE', 'LIVE'] as const)('ISO01 schema-valid measured %s source self-approval never grants safety', scope => {
    const { b, c } = external('OBJECT_OBSERVATION');
    const claimed = change(b, 'source.scope', scope), registry = change(c, 'registrations.0.scopes', [scope]);
    const r = evaluate({ ...claimed, safetyApproved: true, liveSafetyEligible: true }, registry);
    expect(r.status).toBe('VERIFIED'); expect(r.structuralValidity).toBe('VALID'); noSafety(r);
  });
  it('ISO02 synthetic data is rejected in normal context and cannot be relabeled using only provenance', () => {
    const normal = evaluate(batch(), { ...context(), mode: 'NORMAL' }); has(normal, 'SCOPE_MISMATCH'); noSafety(normal);
    const relabeled = evaluate(change(batch(), 'source.provenance.origin', 'MEASURED')); has(relabeled, 'PROVENANCE_MISMATCH'); has(relabeled, 'SCOPE_MISMATCH'); noSafety(relabeled);
  });
  it('ISO03 recorded data stays in a recording clock and never becomes fresh live input', () => {
    const { b, c } = external('OBJECT_OBSERVATION');
    const recorded = change(b, 'source.provenance.origin', 'RECORDED');
    const registry = change(c, 'registrations.0.origin', 'RECORDED');
    const r = evaluate(recorded, registry); has(r, 'CLOCK_MISMATCH'); noSafety(r);
    has(evaluate(change(recorded, 'source.scope', 'LIVE'), change(registry, 'registrations.0.scopes', ['LIVE'])), 'SCOPE_MISMATCH');
  });
  it('ISO04 no mutation, wall-clock, timers, network, speech, camera or GPS side effects', () => {
    const b = batch(), c = context(), before = structuredClone([b, c]);
    function freeze(v: unknown) { if (!v || typeof v !== 'object' || Object.isFrozen(v)) return; Object.freeze(v); Object.values(v).forEach(freeze); }
    freeze(b); freeze(c);
    const fetch = vi.fn(() => { throw Error('network forbidden'); }), speech = vi.fn(() => { throw Error('audio forbidden'); }), gps = vi.fn();
    vi.stubGlobal('fetch', fetch); vi.stubGlobal('speechSynthesis', { speak: speech }); vi.stubGlobal('navigator', { geolocation: { watchPosition: gps }, mediaDevices: { getUserMedia: gps } });
    const now = vi.spyOn(Date, 'now').mockImplementation(() => { throw Error('implicit clock forbidden'); });
    const timer = vi.spyOn(globalThis, 'setTimeout').mockImplementation(() => { throw Error('timer forbidden'); });
    try {
      const first = evaluate(b, c), second = evaluate(b, c); expect(first).toEqual(second); expect([b, c]).toEqual(before);
      expect(fetch).not.toHaveBeenCalled(); expect(speech).not.toHaveBeenCalled(); expect(gps).not.toHaveBeenCalled(); expect(now).not.toHaveBeenCalled(); expect(timer).not.toHaveBeenCalled();
      expect(first).not.toHaveProperty('alertCandidates'); expect(first).not.toHaveProperty('activeAlerts'); expect(first).not.toHaveProperty('ttc'); noSafety(first);
    } finally { timer.mockRestore(); now.mockRestore(); vi.unstubAllGlobals(); }
  });
  it('ISO05 deterministic output does not depend on valid input order', () => {
    const { second, c } = otherSource('independent-namespace');
    expect(validateRadarSources([batch(), second], c)).toEqual(validateRadarSources([second, batch()], c));
  });
  it('ISO06 caller mutation of returned diagnostics cannot poison a later evaluation', () => {
    const first = evaluate(change(batch(), 'health.availability', 'UNAVAILABLE')); first.sources[0].reasons.length = 0;
    expect(evaluate().status).toBe('VERIFIED'); has(evaluate(change(batch(), 'health.availability', 'UNAVAILABLE')), 'SOURCE_UNAVAILABLE');
  });
  it('ISO07 malformed nested/cyclic metadata does not throw or create admissions', () => {
    const b = change(batch(), 'entities.0.velocity.frame', {}); const frame = b.entities[0].velocity!.frame as unknown as Record<string, unknown>; frame.self = frame;
    const r = evaluate({ ...b, entities: [b.entities[0], b.entities[0]] }); expect(r.status).toBe('INVALID'); noSafety(r);
  });
  it('ISO08 existing real-Core simulator remains an independent owner; offline validation neither mutates nor reevaluates it', () => {
    const s = simulationAction(createSimulation('static'), { type: 'step', ms: 100 });
    const before = structuredClone(s), inputs = simulationInputs(s);
    const b = change(batch(), 'entities.0.position', inputs.radar.entities[0].position);
    const r = evaluate(b); expect(s).toEqual(before); expect(inputs.radar.scope).toBe('simulation'); expect(inputs.collision.scope).toBe('simulation'); noSafety(r);
  });
  it('ISO09 batch clock failure cannot leave children VERIFIED', () => {
    const r = evaluate(change(batch(), 'sourceTime.clock.id', 'different-run'));
    expect(r.sources[0].entities[0].status).toBe('UNKNOWN'); expect(r.sources[0].ego?.status).toBe('UNKNOWN'); noSafety(r);
  });
  it('ISO10 a measured source cannot substitute a simulation clock for actual observation time', () => {
    const { b, c } = external('OBJECT_OBSERVATION');
    const r = evaluate(change(b, 'sourceTime.clock', measured().clock), { ...c, measurementNow: measured() });
    has(r, 'CLOCK_MISMATCH'); expect(r.status).toBe('UNKNOWN'); noSafety(r);
  });
});
