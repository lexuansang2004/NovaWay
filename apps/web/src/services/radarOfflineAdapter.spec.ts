import { describe, expect, it, vi } from 'vitest';
import * as validator from './radarDataSource';
import type { RadarSourceBatch, RadarSourceContext, SourceEntity } from './radarDataSource';
import type { RadarEntity, RadarInput } from './forwardRadar';
import type { CollisionInput } from './radarCollisionRisk';
import { adaptOfflineRadarSources, OFFLINE_ADAPTER_LIMITS, type OfflineAdapterResult } from './radarOfflineAdapter';

const measurement = { ms: 100000, clock: { domain: 'SIMULATION' as const, id: 'adapter-unit-run' } };
const receipt = { ms: 900000, clock: { domain: 'UNIX_MS' as const, id: 'adapter-unit-receiver' } };
const caps = ['OBJECT_POSITION', 'OBJECT_VELOCITY', 'OBJECT_GEOMETRY'] as const;
function fixture(): { input: RadarSourceBatch[]; context: RadarSourceContext } {
  return { input: [{ version: validator.RADAR_SOURCE_VERSION,
    source: { id: 'unit', generation: 'generation-1', type: 'SYNTHETIC_QA', scope: 'QA', capabilities: [...caps],
      provenance: { origin: 'SYNTHETIC', provider: 'unit-synthetic-only', reference: 'unit-dataset', version: 'v1' } },
    sourceTime: structuredClone(measurement), sourceTimeKind: 'MEASUREMENT', receivedAt: structuredClone(receipt),
    health: { availability: 'AVAILABLE', connected: true, coverage: 'COVERED', discontinuity: false, surfaceId: 'unit-plane' }, batchKind: 'SNAPSHOT',
    entities: [{ id: 'object', sourceId: 'unit', classification: 'DYNAMIC_OBJECT', observedAt: structuredClone(measurement), coordinateReference: 'WGS84',
      position: { latitude: 0, longitude: 0 }, positionAccuracyM: 1,
      velocity: { eastMps: 0, northMps: 3, frame: 'GROUND_ENU', observedAt: structuredClone(measurement) },
      confidence: { value: 0.8, semantics: 'synthetic-test-score', calibrationRef: 'synthetic-only' }, dimensions: { radiusM: 1, provenance: 'synthetic-circle' } }] }],
    context: { mode: 'OFFLINE', purpose: 'OBJECT_OBSERVATION', measurementNow: structuredClone(measurement), receivedNow: structuredClone(receipt),
      registrations: [{ id: 'unit', type: 'SYNTHETIC_QA', origin: 'SYNTHETIC', provider: 'unit-synthetic-only', reference: 'unit-dataset', version: 'v1', scopes: ['QA'], capabilities: [...caps], entityNamespace: 'unit-namespace' }],
      policy: { use: 'OFFLINE_TEST_ONLY', reference: 'EXPLICIT UNIT POLICY, NOT LIVE LIMITS', maxAgeMs: 1000, maxReceiveAgeMs: 500, maxFutureSkewMs: 0,
        maxSampleSkewMs: 0, maxPositionAccuracyM: 2, maxHeadingAccuracyDeg: 5, maxSpeedMps: 50, minConfidence: 0.5, maxSources: 8, maxEntities: 2048 } } };
}
function change<T>(data: T, field: string, value: unknown): T {
  const copy = structuredClone(data), keys = field.split('.'); let target = copy as Record<string, unknown>;
  for (const key of keys.slice(0, -1)) {
    const child = target[key]; target[key] = Array.isArray(child) ? [...child] : { ...(child as Record<string, unknown>) };
    target = target[key] as Record<string, unknown>;
  }
  target[keys.at(-1)!] = value; return copy;
}
const run = (f = fixture()) => adaptOfflineRadarSources(f.input, validator.validateRadarSources(f.input, f.context), f.context);
const entity = (r: OfflineAdapterResult) => r.sources.flatMap(s => s.records).find(e => e.kind === 'ENTITY')!;
function noRights(r: OfflineAdapterResult) {
  for (const v of [r, ...r.sources, ...r.sources.flatMap(s => s.records)]) {
    expect(v.sourceApproval).toBe('NOT_APPROVED'); expect(v.liveSafetyEligible).toBe(false);
    expect(v.voiceEligible).toBe(false); expect(v.emergencyEligible).toBe(false); expect(v.coreAdmission).toBe('NOT_CONNECTED');
    expect(v).not.toHaveProperty('scope'); expect(v).not.toHaveProperty('alertCandidates'); expect(v).not.toHaveProperty('ttc');
  }
}
const code = (r: OfflineAdapterResult, expected: string) => expect(r.issues.map(i => i.code)).toContain(expected);

describe('07D-B2B canonical sort keys', () => {
  it('keeps code-unit ordering and distinct equal records with a repeated reference key', () => {
    const f = fixture(), original = f.input[0].entities[0];
    const observation = (semantics: string): SourceEntity => ({
      ...original,
      confidence: { ...original.confidence!, semantics },
    });
    const input = [{ ...f.input[0], entities: [
      observation('中'), observation('é'), observation('A'),
      observation('A'), observation('😀'),
    ] }];
    const result = run({ ...f, input });
    const records = result.sources[0].records;
    expect(records.map(record => (record.declaration as SourceEntity).confidence?.semantics))
      .toEqual(['A', 'A', 'é', '中', '😀']);
    expect(records[0]).toStrictEqual(records[1]);
    expect(records[0]).not.toBe(records[1]);
    expect(records[0].assessmentRefs).not.toBe(records[1].assessmentRefs);
    expect(records[0].assessmentRefs[0]).not.toBe(records[1].assessmentRefs[0]);
    noRights(result);
  });

  it('keeps missing and null optional metadata distinct across deterministic replays', () => {
    const f = fixture(), original = f.input[0].entities[0];
    const input = [{ ...f.input[0], entities: [
      { ...original, heading: null },
      original,
    ] }];
    const validation = validator.validateRadarSources(input, f.context);
    const result = adaptOfflineRadarSources(input, validation, f.context);
    const replay = adaptOfflineRadarSources(structuredClone(input), structuredClone(validation), f.context);
    expect(replay).toStrictEqual(result);
    const [declaredNull, missing] = result.sources[0].records.map(record => record.declaration);
    expect(missing).not.toHaveProperty('heading');
    expect(declaredNull).toHaveProperty('heading', null);
    noRights(result);
  });
});

describe('07C consistency with the actual unchanged Validator', () => {
  it('BIND01 revalidates once, preserves the complete diagnostics and creates an offline-only record', () => {
    const f = fixture(), validation = validator.validateRadarSources(f.input, f.context), spy = vi.spyOn(validator, 'validateRadarSources');
    try {
      const r = adaptOfflineRadarSources(f.input, validation, f.context);
      expect(spy).toHaveBeenCalledTimes(1); expect(r.validation).toEqual(validation); expect(r.validation).not.toBe(validation);
      expect(r.validationMatch).toBe('MATCHED_CURRENT_REVALIDATION'); expect(r.status).toBe('ACCEPTED_OFFLINE');
      expect(r.summary.records).toMatchObject({ total: 1, accepted: 1, degraded: 0, rejected: 0, entities: 1 }); noRights(r);
    } finally { spy.mockRestore(); }
  });
  it.each(['sourceApproval', 'liveSafetyEligible', 'voiceEligible', 'emergencyEligible', 'coreAdmission', 'status', 'version'])('BIND02 rejects tampered validation field %s', field => {
    const f = fixture(), validation = validator.validateRadarSources(f.input, f.context);
    const r = adaptOfflineRadarSources(f.input, change(validation, field, field.includes('Eligible') ? true : 'FORGED'), f.context);
    expect(r.status).toBe('REJECTED'); expect(r.validationMatch).toBe('MISMATCH'); expect(r.sources).toEqual([]); code(r, 'VALIDATION_MISMATCH');
    expect(r.validation).toEqual(validation); noRights(r);
  });
  it('BIND03 does not accept a stale verdict when context advances beyond freshness', () => {
    const f = fixture(), v = validator.validateRadarSources(f.input, f.context), later = change(f.context, 'measurementNow.ms', 102000);
    const r = adaptOfflineRadarSources(f.input, v, later); code(r, 'VALIDATION_MISMATCH'); expect(r.validation?.status).toBe('STALE'); expect(r.sources).toEqual([]); noRights(r);
  });
  it('BIND04 mismatching identity is not repaired by replacing IDs in declarations', () => {
    const f = fixture(), v = validator.validateRadarSources(f.input, f.context), input = change(f.input, '0.entities.0.id', 'other');
    const r = adaptOfflineRadarSources(input, v, f.context); code(r, 'VALIDATION_MISMATCH'); expect(r.sources).toEqual([]); noRights(r);
  });
  it('BIND05 canonical object property order may differ without changing diagnostic meaning', () => {
    const f = fixture(), v = validator.validateRadarSources(f.input, f.context), reordered = Object.fromEntries(Object.entries(v).reverse());
    expect(adaptOfflineRadarSources(f.input, reordered, f.context)).toEqual(adaptOfflineRadarSources(f.input, v, f.context));
  });
  it('BIND06 does not equate NaN with null as ordinary JSON serialization would', () => {
    const f = fixture(), v = validator.validateRadarSources(f.input, null);
    const r = adaptOfflineRadarSources(f.input, { ...v, evaluatedAtMs: NaN }, null);
    code(r, 'VALIDATION_MISMATCH'); expect(r.validation?.evaluatedAtMs).toBeNull(); noRights(r);
  });
  it('BIND07 rejects a changed reason list rather than dropping a validation failure', () => {
    const f = fixture(), input = change(f.input, '0.entities.0.confidence', null), v = validator.validateRadarSources(input, f.context);
    const r = adaptOfflineRadarSources(input, { ...v, reasons: [] }, f.context); code(r, 'VALIDATION_MISMATCH');
    expect(r.validation?.reasons.map(x => x.code)).toContain('MISSING_CONFIDENCE'); noRights(r);
  });
  it('BIND08 coincident diagnostic values still cause fresh validation of the current payload, not a byte-origin claim', () => {
    const f = fixture(), old = validator.validateRadarSources(f.input, f.context), input = change(f.input, '0.entities.0.position.latitude', 1);
    const r = adaptOfflineRadarSources(input, old, f.context);
    expect(r.validationMatch).toBe('MATCHED_CURRENT_REVALIDATION'); expect((entity(r).declaration as SourceEntity).position?.latitude).toBe(1); noRights(r);
  });
  it('BIND09 does not normalize sources omitted by invalid context or capacity diagnostics', () => {
    const f = fixture(), bad = change(f.context, 'policy.maxSources', 0), r = adaptOfflineRadarSources(f.input, validator.validateRadarSources(f.input, bad), bad);
    expect(r.sources).toEqual([]); code(r, 'INCOMPLETE_VALIDATION'); expect(r.validation?.reasons.map(i => i.code)).toContain('INVALID_POLICY'); noRights(r);
  });
});

describe('07D-B1 diagnostic comparison and snapshot boundaries', () => {
  it('matches an invalid verdict with reordered object keys and preserves all reasons', () => {
    const f = fixture();
    const input = change(f.input, '0.entities.0.position.latitude', 91);
    const current = validator.validateRadarSources(input, f.context);
    const reverseKeys = (value: unknown): unknown => {
      if (Array.isArray(value)) return value.map(reverseKeys);
      if (value !== null && typeof value === 'object') {
        return Object.fromEntries(Object.entries(value).reverse().map(([key, item]) => [key, reverseKeys(item)]));
      }
      return value;
    };
    const result = adaptOfflineRadarSources(input, reverseKeys(current), f.context);
    expect(result.validationMatch).toBe('MATCHED_CURRENT_REVALIDATION');
    expect(result.validation).toStrictEqual(current);
    expect(result.summary.reasons).toContainEqual({ origin: 'VALIDATOR', code: 'INVALID_COORDINATE', count: 1 });
    noRights(result);
  });

  it.each([-0, NaN, Infinity, null, undefined])('does not equate supplied %s with fresh positive zero', evaluatedAtMs => {
    const f = fixture();
    const context = change(f.context, 'measurementNow.ms', 0);
    const current = validator.validateRadarSources(f.input, context);
    expect(current.evaluatedAtMs).toBe(0);
    const result = adaptOfflineRadarSources(f.input, { ...current, evaluatedAtMs }, context);
    expect(result.validationMatch).toBe('MISMATCH');
    expect(result.validation).toStrictEqual(current);
    noRights(result);
  });

  it('rejects reordered reason arrays and an own undefined key on a supplied verdict', () => {
    const f = fixture();
    const input = change(change(f.input, '0.entities.0.position.latitude', 91), '0.entities.0.confidence', null);
    const current = validator.validateRadarSources(input, f.context);
    expect(current.reasons.length).toBeGreaterThan(1);
    const variants = [
      { ...current, reasons: [...current.reasons].reverse() },
      Object.defineProperty({ ...current }, '__proto__', { value: undefined, enumerable: true }),
    ];
    for (const supplied of variants) {
      const result = adaptOfflineRadarSources(input, supplied, f.context);
      expect(result.validationMatch).toBe('MISMATCH');
      expect(result.validation).toStrictEqual(current);
      expect(result.sources).toEqual([]);
      noRights(result);
    }
  });

  it('checks the entire fresh verdict budget after an early mismatch', () => {
    const f = fixture();
    const current = validator.validateRadarSources(f.input, f.context);
    const oversized = 'x'.repeat(OFFLINE_ADAPTER_LIMITS.textUnits + 1);
    const validation = { ...current, reasons: [{
      code: 'INVALID_FIELD' as const, category: 'SCHEMA' as const, status: 'INVALID' as const, field: oversized,
    }] };
    const spy = vi.spyOn(validator, 'validateRadarSources').mockReturnValueOnce(validation);
    try {
      const result = adaptOfflineRadarSources(f.input, null, f.context);
      expect(result.validationMatch).toBe('NOT_EVALUATED');
      expect(result.issues).toEqual([{ code: 'DATA_LIMIT_EXCEEDED', field: 'comparison' }]);
      expect(result.validation).toBe(validation);
      noRights(result);
    } finally { spy.mockRestore(); }
  });

  it('uses the captured verdict and input when the caller mutates them during revalidation', () => {
    const f = fixture();
    const validate = validator.validateRadarSources;
    const supplied = validate(f.input, f.context);
    const before = structuredClone(supplied);
    const spy = vi.spyOn(validator, 'validateRadarSources').mockImplementationOnce((input, context) => {
      supplied.reasons.splice(0, supplied.reasons.length);
      supplied.sources[0].entities[0].entityId = 'changed-during-validation';
      Object.assign(f.input[0].entities[0].position!, { latitude: 91 });
      return validate(input, context);
    });
    try {
      const result = adaptOfflineRadarSources(f.input, supplied, f.context);
      expect(result.validationMatch).toBe('MATCHED_CURRENT_REVALIDATION');
      expect(result.validation).toStrictEqual(before);
      expect((entity(result).declaration as SourceEntity).position?.latitude).toBe(0);
      expect(f.input[0].entities[0].position?.latitude).toBe(91);
      noRights(result);
    } finally { spy.mockRestore(); }
  });
});

describe('07C provenance, measurement values and explicit clocks', () => {
  it('KEEP01 copies all recognized source/batch/observation fields without renaming scope or type', () => {
    const f = fixture(), r = run(f), declaration = r.sources[0].declaration as RadarSourceBatch;
    expect(declaration.source).toEqual(f.input[0].source); expect(declaration.sourceTime).toEqual(f.input[0].sourceTime);
    expect(declaration.receivedAt).toEqual(f.input[0].receivedAt); expect(declaration.sourceTimeKind).toBe('MEASUREMENT');
    expect(entity(r).declaration).toEqual(f.input[0].entities[0]); expect(entity(r).sourceId).toBe('unit'); expect(entity(r).entityId).toBe('object'); noRights(r);
  });
  it('KEEP02 source, receive and evaluation clocks remain separate values', () => {
    const f = fixture(), r = run(f), d = r.sources[0].declaration as RadarSourceBatch;
    expect(d.sourceTime?.clock.domain).toBe('SIMULATION'); expect(d.sourceTime?.ms).toBe(100000);
    expect(d.receivedAt?.clock.domain).toBe('UNIX_MS'); expect(d.receivedAt?.ms).toBe(900000);
    expect(r.evaluation).toMatchObject({ measurementNow: f.context.measurementNow, receivedNow: f.context.receivedNow }); noRights(r);
  });
  it('KEEP03 zero heading, coordinates, velocity and confidence are never treated as absent', () => {
    const f = fixture(); let input = change(f.input, '0.entities.0.confidence.value', 0);
    input = change(input, '0.entities.0.heading', { degrees: 0, quality: 'DECLARED', accuracyDeg: 1, observedAt: measurement });
    input = change(input, '0.entities.0.velocity.northMps', 0);
    const r = run({ ...f, input }), d = entity(r).declaration as SourceEntity;
    expect(d.heading?.degrees).toBe(0); expect(d.position).toEqual({ latitude: 0, longitude: 0 }); expect(d.velocity?.northMps).toBe(0); expect(d.confidence?.value).toBe(0);
    expect(entity(r).disposition).toBe('DEGRADED_OFFLINE'); noRights(r);
  });
  it.each(['observedAt', 'position', 'positionAccuracyM', 'velocity', 'dimensions', 'confidence'])('KEEP04 explicit null %s is retained without filling measurements', field => {
    const f = fixture(), r = run({ ...f, input: change(f.input, '0.entities.0.' + field, null) });
    expect((entity(r).declaration as unknown as Record<string, unknown>)[field]).toBeNull(); noRights(r);
  });
  it('KEEP05 optional absence differs from an explicitly present undefined property', () => {
    const f = fixture(), absent = run(f), present = run({ ...f, input: change(f.input, '0.entities.0.heading', undefined) });
    expect(Object.hasOwn(entity(absent).declaration as object, 'heading')).toBe(false);
    expect(Object.hasOwn(entity(present).declaration as object, 'heading')).toBe(true);
    expect((entity(present).declaration as SourceEntity).heading).toBeUndefined(); noRights(present);
  });
  it.each([NaN, Infinity, -Infinity, -0])('KEEP06 preserves quarantined numeric value %s without JSON coercion', value => {
    const f = fixture(), r = run({ ...f, input: change(f.input, '0.entities.0.confidence.value', value) });
    expect(Object.is((entity(r).declaration as SourceEntity).confidence?.value, value)).toBe(true);
    expect(entity(r).disposition).not.toBe('ACCEPTED_OFFLINE'); noRights(r);
  });
  it('KEEP07 source and entity IDs are not trimmed or derived from coordinates', () => {
    const f = fixture(); let input = change(change(f.input, '0.source.id', ' source '), '0.entities.0.sourceId', ' source ');
    input = change(input, '0.entities.0.id', ' entity '); const context = change(f.context, 'registrations.0.id', ' source ');
    const r = run({ input, context }); expect(r.sources[0].sourceId).toBe(' source '); expect(entity(r).entityId).toBe(' entity '); expect(r.sources[0]).not.toHaveProperty('recordId'); noRights(r);
  });
  it('KEEP08 unknown authority flags outside the contract are not exported or used', () => {
    const f = fixture(), input = change(change(f.input, '0.source.safetyApproved', true), '0.entities.0.liveSafetyEligible', true), r = run({ ...f, input });
    expect((r.sources[0].declaration as RadarSourceBatch).source).not.toHaveProperty('safetyApproved'); expect(entity(r).declaration).not.toHaveProperty('liveSafetyEligible'); noRights(r);
  });
  it('KEEP09 unknown/stale/invalid/unavailable quality is never promoted by normalization', () => {
    for (const [field, value] of [['0.entities.0.confidence', null], ['0.sourceTime.ms', 98000], ['0.entities.0.position.latitude', 91], ['0.health.availability', 'UNAVAILABLE']] as const) {
      const f = fixture(), input = change(f.input, field, value), v = validator.validateRadarSources(input, f.context), r = adaptOfflineRadarSources(input, v, f.context);
      expect(r.validation).toEqual(v); expect(entity(r).status).toBe(v.sources[0].entities[0].status); expect(entity(r).disposition).toBe('REJECTED_OFFLINE'); noRights(r);
    }
  });
  it('KEEP10 evaluation clock metadata does not export unrecognized authority fields', () => {
    const f = fixture(), context = change(f.context, 'measurementNow.clock.liveApproved', true), r = run({ ...f, context });
    expect(r.evaluation).toMatchObject({ measurementNow: measurement });
    expect((r.evaluation as RadarSourceContext).measurementNow.clock).not.toHaveProperty('liveApproved'); noRights(r);
  });
});

describe('07C malformed data and bounded batch handling', () => {
  it.each([null, false, 42, 'input', {}])('BAD01 classifies malformed root %j with actual Validator reasons', input => {
    const c = fixture().context, r = adaptOfflineRadarSources(input, validator.validateRadarSources(input, c), c);
    expect(r.status).toBe('REJECTED'); expect(r.validation?.reasons.map(i => i.code)).toContain('INVALID_INPUT'); expect(r.sources).toEqual([]); noRights(r);
  });
  it.each([() => {}, Symbol('value'), 1n, new Date(0), new Map()])('BAD02 rejects unrepresentable plain-data value without inventing a record', value => {
    const f = fixture(), supplied = validator.validateRadarSources(f.input, f.context);
    const r = adaptOfflineRadarSources([{ unexpected: value }], supplied, f.context);
    expect(r.status).toBe('REJECTED'); expect(r.validationMatch).toBe('NOT_EVALUATED'); expect(r.issues.length).toBeGreaterThan(0); noRights(r);
  });
  it('BAD03 rejects getters without executing them, including on supplied verdicts', () => {
    const f = fixture(), v = validator.validateRadarSources(f.input, f.context), getter = vi.fn(() => true);
    const input = structuredClone(f.input); Object.defineProperty(input[0].source, 'approved', { enumerable: true, get: getter });
    const r = adaptOfflineRadarSources(input, v, f.context); code(r, 'ACCESSOR_NOT_SUPPORTED'); expect(getter).not.toHaveBeenCalled(); noRights(r);
    const supplied = { ...v }; Object.defineProperty(supplied, 'liveSafetyEligible', { enumerable: true, get: getter });
    code(adaptOfflineRadarSources(f.input, supplied, f.context), 'ACCESSOR_NOT_SUPPORTED'); expect(getter).not.toHaveBeenCalled();
  });
  it('BAD04 rejects sparse arrays and cycles before the Validator can consume them', () => {
    const f = fixture(), v = validator.validateRadarSources(f.input, f.context);
    code(adaptOfflineRadarSources(new Array(1), v, f.context), 'SPARSE_ARRAY_NOT_SUPPORTED');
    const cyclic: Record<string, unknown> = {}; cyclic.self = cyclic;
    code(adaptOfflineRadarSources([cyclic], v, f.context), 'CYCLE_NOT_SUPPORTED');
  });
  it('BAD05 rejects custom array properties and hidden non-JSON declarations', () => {
    const f = fixture(), v = validator.validateRadarSources(f.input, f.context), arr = Object.assign([...f.input], { unknown: true });
    code(adaptOfflineRadarSources(arr, v, f.context), 'NON_PLAIN_DATA');
    const b = structuredClone(f.input); Object.defineProperty(b[0], 'secretApproval', { value: true, enumerable: false });
    code(adaptOfflineRadarSources(b, v, f.context), 'NON_PLAIN_DATA');
  });
  it('BAD06 depth and array bounds reject the batch without partial accepted output', () => {
    const f = fixture(), v = validator.validateRadarSources(f.input, f.context); let nested: unknown = null;
    for (let i = 0; i < OFFLINE_ADAPTER_LIMITS.depth + 1; i++) nested = { child: nested };
    const r = adaptOfflineRadarSources([{ nested }], v, f.context); code(r, 'DATA_LIMIT_EXCEEDED'); expect(r.sources).toEqual([]); noRights(r);
    code(adaptOfflineRadarSources(Array(OFFLINE_ADAPTER_LIMITS.arrayLength + 1).fill(null), v, f.context), 'DATA_LIMIT_EXCEEDED');
  });
  it('BAD07 policy capacity rejection remains visible, not a silently shortened batch', () => {
    const f = fixture(), input = Array.from({ length: 9 }, () => f.input[0]), v = validator.validateRadarSources(input, f.context), r = adaptOfflineRadarSources(input, v, f.context);
    expect(r.summary.inputSources).toBe(9); expect(r.sources).toEqual([]); expect(r.validation?.reasons.map(i => i.code)).toContain('CAPACITY_EXCEEDED'); noRights(r);
  });
  it('BAD08 an empty/unavailable source does not manufacture an observation', () => {
    const f = fixture(), r = adaptOfflineRadarSources([], validator.validateRadarSources([], f.context), f.context);
    expect(r.sources).toEqual([]); expect(r.summary.records.total).toBe(0); expect(r.validation?.reasons.map(i => i.code)).toContain('SOURCE_UNAVAILABLE'); noRights(r);
  });
  it('BAD09 duplicate-group reference growth is bounded and rejects without partial accepted records', () => {
    const f = fixture(), input = [{ ...f.input[0], entities: Array(450).fill(f.input[0].entities[0]) }];
    const r = adaptOfflineRadarSources(input, validator.validateRadarSources(input, f.context), f.context);
    code(r, 'DATA_LIMIT_EXCEEDED'); expect(r.status).toBe('REJECTED'); expect(r.sources).toEqual([]);
    expect(r.validation?.reasons.map(i => i.code)).toContain('DUPLICATE_ENTITY_ID'); noRights(r);
  });
  it('BAD10 text budget rejects an oversized declaration without truncating it into valid metadata', () => {
    const f = fixture(), v = validator.validateRadarSources(f.input, f.context);
    const input = change(f.input, '0.source.provenance.reference', 'x'.repeat(OFFLINE_ADAPTER_LIMITS.textUnits + 1));
    const r = adaptOfflineRadarSources(input, v, f.context); code(r, 'DATA_LIMIT_EXCEEDED'); expect(r.sources).toEqual([]); noRights(r);
  });
});

describe('07C immutable deterministic output and actual dependency isolation', () => {
  it('ISO01 retains no caller-owned references and freezes output without freezing input', () => {
    const f = fixture(), v = validator.validateRadarSources(f.input, f.context), before = structuredClone([f, v]), r = adaptOfflineRadarSources(f.input, v, f.context);
    expect([f, v]).toEqual(before); expect(Object.isFrozen(f.input)).toBe(false); expect(Object.isFrozen(v)).toBe(false);
    expect(Object.isFrozen(r)).toBe(true); expect(Object.isFrozen(r.validation?.sources)).toBe(true); expect(Object.isFrozen(entity(r).declaration)).toBe(true);
    const changed = change(f.input, '0.entities.0.position.latitude', 10); expect((entity(r).declaration as SourceEntity).position?.latitude).toBe(0);
    expect(run({ ...f, input: changed })).not.toEqual(r); noRights(r);
  });
  it('ISO02 frozen input/verdict/context and repeated calls produce identical full output, reasons and summaries', () => {
    const f = fixture(), v = validator.validateRadarSources(f.input, f.context);
    function frozen(x: unknown) { if (x && typeof x === 'object' && !Object.isFrozen(x)) { Object.values(x).forEach(frozen); Object.freeze(x); } }
    frozen(f); frozen(v);
    const a = adaptOfflineRadarSources(f.input, v, f.context), b = adaptOfflineRadarSources(f.input, v, f.context); expect(a).toEqual(b); noRights(a); noRights(b);
  });
  it('ISO03 does not read a wall clock/random/browser/network/GPS/audio or schedule work', () => {
    const f = fixture(), v = validator.validateRadarSources(f.input, f.context), forbidden = vi.fn(() => { throw Error('side effect forbidden'); });
    vi.stubGlobal('fetch', forbidden); vi.stubGlobal('WebSocket', forbidden); vi.stubGlobal('Audio', forbidden);
    vi.stubGlobal('navigator', { geolocation: { watchPosition: forbidden, getCurrentPosition: forbidden }, mediaDevices: { getUserMedia: forbidden } }); vi.stubGlobal('speechSynthesis', { speak: forbidden });
    const now = vi.spyOn(Date, 'now').mockImplementation(forbidden), random = vi.spyOn(Math, 'random').mockImplementation(forbidden);
    const timeout = vi.spyOn(globalThis, 'setTimeout').mockImplementation(forbidden), interval = vi.spyOn(globalThis, 'setInterval').mockImplementation(forbidden);
    try { const r = adaptOfflineRadarSources(f.input, v, f.context); expect(r.status).toBe('ACCEPTED_OFFLINE'); expect(forbidden).not.toHaveBeenCalled(); noRights(r); }
    finally { now.mockRestore(); random.mockRestore(); timeout.mockRestore(); interval.mockRestore(); vi.unstubAllGlobals(); }
  });
  it('ISO04 offline wrappers cannot be assigned to Core contracts; no raw Core-shaped entity is returned', () => {
    const r = run();
    // @ts-expect-error Offline diagnostics have no simulation scope, vehicle or Core entities.
    const radar: RadarInput = r;
    // @ts-expect-error Offline records wrap declarations rather than supplying a Core entity.
    const rawEntity: RadarEntity = entity(r);
    // @ts-expect-error Offline result has no collision ego/policy/tracks.
    const collision: CollisionInput = r;
    expect(radar).toBe(r); expect(rawEntity).toBe(entity(r)); expect(collision).toBe(r);
    expect(entity(r)).not.toHaveProperty('position'); expect(entity(r)).not.toHaveProperty('type'); expect(r).not.toHaveProperty('vehicle'); noRights(r);
  });
});
