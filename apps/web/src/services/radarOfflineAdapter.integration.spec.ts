import { readFileSync } from 'node:fs';
import ts from 'typescript';
import { describe, expect, it } from 'vitest';
import { RADAR_SOURCE_VERSION, validateRadarSources, type RadarSourceBatch, type RadarSourceContext, type RadarSourceType, type SourceEntity } from './radarDataSource';
import { adaptOfflineRadarSources, type OfflineAdapterResult } from './radarOfflineAdapter';

/** Independent offline inputs, not shared with or imported from either unit suite. */
function scene(type: RadarSourceType = 'SYNTHETIC_QA') {
  const synthetic = type === 'SYNTHETIC_QA', clock = { domain: synthetic ? 'SIMULATION' as const : 'UNIX_MS' as const, id: 'integration-measurements' };
  const stamp = { ms: 5000, clock }, received = { ms: 800000, clock: { domain: 'UNIX_MS' as const, id: 'integration-receiver' } };
  const origin = synthetic ? 'SYNTHETIC' : type === 'MAP_ATTRIBUTE' ? 'MAP' : type === 'REPORTED_INCIDENT' ? 'REPORTED' : 'MEASURED';
  const capabilities = type === 'EGO_MOTION' ? ['EGO_MOTION'] as const : type === 'MAP_ATTRIBUTE' ? ['MAP_CONTEXT'] as const : type === 'REPORTED_INCIDENT' ? ['INCIDENT_CONTEXT'] as const : ['OBJECT_POSITION', 'OBJECT_VELOCITY', 'OBJECT_GEOMETRY'] as const;
  const body = { observedAt: stamp, coordinateReference: 'WGS84' as const, position: { latitude: -10, longitude: -20 }, positionAccuracyM: 0.5,
    velocity: { eastMps: 0, northMps: 4, frame: 'GROUND_ENU' as const, observedAt: stamp },
    confidence: { value: 0.9, semantics: 'synthetic-integration-score', calibrationRef: 'synthetic-only' }, dimensions: { radiusM: 1.5, provenance: 'synthetic-shape' } };
  const batch: RadarSourceBatch = { version: RADAR_SOURCE_VERSION,
    source: { id: 'source-a', generation: 'first-run', type, scope: synthetic ? 'QA' : 'OFFLINE', capabilities,
      provenance: { origin, provider: 'integration-fixture', reference: 'synthetic-scenario-only', version: 'v1' } },
    sourceTime: stamp, sourceTimeKind: 'MEASUREMENT', receivedAt: received, health: { availability: 'AVAILABLE', connected: true, coverage: 'COVERED', discontinuity: false, surfaceId: 'synthetic-surface' },
    batchKind: 'SNAPSHOT', entities: type === 'EGO_MOTION' ? [] : [{ ...body, id: 'same-local-id', sourceId: 'source-a',
      classification: type === 'MAP_ATTRIBUTE' ? 'TRAFFIC_SIGN' : type === 'REPORTED_INCIDENT' ? 'ROAD_HAZARD' : 'DYNAMIC_OBJECT' }],
    ...(type === 'EGO_MOTION' ? { ego: { ...body, heading: { degrees: 0, quality: 'UNKNOWN' as const, accuracyDeg: null, observedAt: stamp } } } : {}) };
  const context: RadarSourceContext = { mode: 'OFFLINE', purpose: type === 'EGO_MOTION' ? 'EGO_MOTION' : type === 'MAP_ATTRIBUTE' ? 'MAP_CONTEXT' : type === 'REPORTED_INCIDENT' ? 'INCIDENT_CONTEXT' : 'OBJECT_OBSERVATION',
    measurementNow: stamp, receivedNow: received, surfaceId: 'synthetic-surface',
    registrations: [{ id: batch.source.id, type, origin, provider: batch.source.provenance.provider, reference: batch.source.provenance.reference, version: 'v1', scopes: [batch.source.scope], capabilities, entityNamespace: 'declared-integration-namespace' }],
    policy: { use: 'OFFLINE_TEST_ONLY', reference: 'INTEGRATION TEST POLICY, NOT LIVE SAFETY LIMITS', maxAgeMs: 1000, maxReceiveAgeMs: 1000, maxFutureSkewMs: 0,
      maxSampleSkewMs: 0, maxPositionAccuracyM: 2, maxHeadingAccuracyDeg: 5, maxSpeedMps: 50, minConfidence: 0.5, maxSources: 8, maxEntities: 2048 } };
  return { input: [batch], context };
}
function change<T>(data: T, field: string, value: unknown): T {
  const copy = structuredClone(data), keys = field.split('.'); let target = copy as Record<string, unknown>;
  for (const k of keys.slice(0, -1)) {
    const child = target[k]; target[k] = Array.isArray(child) ? [...child] : { ...(child as Record<string, unknown>) };
    target = target[k] as Record<string, unknown>;
  }
  target[keys.at(-1)!] = value; return copy;
}
function run(s = scene()) {
  const validation = validateRadarSources(s.input, s.context), result = adaptOfflineRadarSources(s.input, validation, s.context);
  expect(result.validation).toEqual(validation); expect(result.validationMatch).toBe('MATCHED_CURRENT_REVALIDATION');
  for (const r of [result, ...result.sources, ...result.sources.flatMap(b => b.records)]) {
    expect(r.sourceApproval).toBe('NOT_APPROVED'); expect(r.liveSafetyEligible).toBe(false); expect(r.voiceEligible).toBe(false); expect(r.emergencyEligible).toBe(false); expect(r.coreAdmission).toBe('NOT_CONNECTED');
  }
  return result;
}
const records = (r: OfflineAdapterResult) => r.sources.flatMap(s => s.records);

describe('07D-B1 stale supplied verdicts with the real Validator', () => {
  it.each([
    ['source identity', '0.source.id', 'impostor'],
    ['timestamp', '0.entities.0.observedAt', null],
    ['coordinate', '0.entities.0.position.latitude', 91],
    ['provenance', '0.source.provenance.reference', 'changed-reference'],
    ['entity identity', '0.entities.0.id', 'other-entity'],
    ['confidence', '0.entities.0.confidence.value', 2],
    ['nested clock', '0.entities.0.velocity.observedAt.clock.id', 'different-clock'],
  ])('rejects a previously valid verdict after changing %s', (_label, path, value) => {
    const { input, context } = scene();
    const supplied = validateRadarSources(input, context);
    const modified = change(input, path, value);
    const fresh = validateRadarSources(modified, context);
    expect(supplied.status).toBe('VERIFIED');
    expect(fresh).not.toStrictEqual(supplied);
    const result = adaptOfflineRadarSources(modified, supplied, context);
    expect(result.validationMatch).toBe('MISMATCH');
    expect(result.validation).toStrictEqual(fresh);
    expect(result.sources).toEqual([]);
    expect(result.sourceApproval).toBe('NOT_APPROVED');
    expect(result.liveSafetyEligible || result.voiceEligible || result.emergencyEligible).toBe(false);
  });

  it('rejects a stale verdict when a duplicate is added and preserves the fresh conflict reasons', () => {
    const { input, context } = scene();
    const supplied = validateRadarSources(input, context);
    const original = input[0].entities[0];
    const duplicate = { ...original, position: { latitude: -9, longitude: -20 } };
    const modified = [{ ...input[0], entities: [original, duplicate] }];
    const fresh = validateRadarSources(modified, context);
    const result = adaptOfflineRadarSources(modified, supplied, context);
    expect(result.validationMatch).toBe('MISMATCH');
    expect(result.validation).toStrictEqual(fresh);
    expect(result.validation?.reasons.map(reason => reason.code)).toEqual(expect.arrayContaining([
      'DUPLICATE_ENTITY_ID', 'CONFLICTING_POSITION',
    ]));
    expect(result.sources).toEqual([]);
  });
});

describe('07D-B2B duplicate sort-key reference preservation', () => {
  it.each([
    [1000, 1, 1000], [1000, 10, 10000], [1000, 100, 100000], [447, 447, 199809],
  ])('retains every ordered, distinct reference for %i observations with k=%i', (size, groupSize, edgeCount) => {
    const f = scene(), original = f.input[0].entities[0];
    const input = [{ ...f.input[0], entities: Array.from({ length: size }, (_, index) => ({
      ...original, id: 'group-' + String(Math.floor(index / groupSize)).padStart(4, '0'),
    })) }];
    const output = run({ ...f, input });
    const projected = records(output), expectedIndices = new Map<string | null, number[]>();
    output.validation!.sources[0].entities.forEach((assessment, index) => {
      const group = expectedIndices.get(assessment.entityId) ?? [];
      group.push(index);
      expectedIndices.set(assessment.entityId, group);
    });
    const referenceArrays = new Set(projected.map(record => record.assessmentRefs));
    const referenceObjects = new Set(projected.flatMap(record => record.assessmentRefs));
    expect(projected).toHaveLength(size);
    expect(referenceArrays.size).toBe(size);
    expect(referenceObjects.size).toBe(edgeCount);
    for (const record of projected) {
      const expected = expectedIndices.get(record.entityId)!;
      expect(record.assessmentRefs.map(ref => ref.entity)).toEqual(expected);
      expect(record.assessmentRefs.every(ref => ref.source === 0 && Object.isFrozen(ref))).toBe(true);
      expect(Object.isFrozen(record.assessmentRefs)).toBe(true);
    }
    expect(output.validation?.reasons.filter(reason => reason.code === 'DUPLICATE_ENTITY_ID'))
      .toHaveLength(groupSize === 1 ? 0 : size);
  });

  it('keeps the k=448 rejection and the issues accumulated up to the cap', () => {
    const f = scene(), input = [{ ...f.input[0], entities: Array.from({ length: 448 }, () => f.input[0].entities[0]) }];
    const output = run({ ...f, input });
    expect(output.status).toBe('REJECTED');
    expect(output.sources).toEqual([]);
    expect(output.summary.records.total).toBe(0);
    expect(output.issues.filter(issue => issue.code !== 'AMBIGUOUS_ASSESSMENT'))
      .toEqual([{ code: 'DATA_LIMIT_EXCEEDED', field: 'assessmentRefs' }]);
    expect(output.issues.filter(issue => issue.code === 'AMBIGUOUS_ASSESSMENT')).toHaveLength(446);
    expect(output.validation?.reasons.filter(reason => reason.code === 'DUPLICATE_ENTITY_ID')).toHaveLength(448);
  });

  it('uses current source-local reference groups after a matched replay and rejects stale diagnostic changes', () => {
    const f = scene(), original = f.input[0].entities[0];
    const input = [{ ...f.input[0], entities: [original, original] }];
    const supplied = validateRadarSources(input, f.context);
    const before = run({ ...f, input });
    const stale = structuredClone(supplied);
    stale.sources[0].entities[0].reasons = [];
    expect(adaptOfflineRadarSources(input, stale, f.context).validationMatch).toBe('MISMATCH');
    const changed = [{ ...input[0], entities: [original, { ...original, id: 'another-id' }] }];
    expect(adaptOfflineRadarSources(changed, supplied, f.context).sources).toEqual([]);
    const replay = run({ ...f, input: changed });
    expect(records(replay).every(record => record.assessmentRefs.length === 1)).toBe(true);
    const refs = records(before)[0].assessmentRefs;
    expect(refs).toHaveLength(2);
    expect(Reflect.set(refs[0], 'entity', 99)).toBe(false);
    expect(refs[0].entity).toBe(0);
  });
});

describe('RDR07C A-L real Validator integration', () => {
  it('A valid synthetic source creates only an offline record with original provenance', () => {
    const s = scene(), r = run(s); expect(r.status).toBe('ACCEPTED_OFFLINE'); expect(records(r)).toHaveLength(1);
    expect((r.sources[0].declaration as RadarSourceBatch).source).toEqual(s.input[0].source);
    expect(records(r)[0].declaration).toEqual(s.input[0].entities[0]); expect(r).not.toHaveProperty('scope');
  });
  it('B GPS-only source retains ego position/motion without producing an obstacle', () => {
    const s = scene('EGO_MOTION'), r = run(s); expect(records(r)).toHaveLength(1); expect(records(r)[0].kind).toBe('EGO');
    expect(records(r)[0].status).toBe('UNKNOWN'); expect(records(r)[0].declaration).toEqual(s.input[0].ego);
    expect(r.summary.records.entities).toBe(0); expect(r.validation?.sources[0].capabilities.recognized).toEqual(['EGO_MOTION']);
  });
  it('C reported HERE/map-incident-shaped metadata is not changed to a collision-grade observation', () => {
    const s = scene('REPORTED_INCIDENT'); let input = change(s.input, '0.sourceTimeKind', 'PUBLICATION');
    input = change(change(change(change(input, '0.entities.0.velocity', null), '0.entities.0.dimensions', null), '0.entities.0.confidence', null), '0.entities.0.positionAccuracyM', 100);
    const r = run({ ...s, input }), d = records(r)[0].declaration as SourceEntity;
    expect(d.classification).toBe('ROAD_HAZARD'); expect(d.velocity).toBeNull(); expect(d.dimensions).toBeNull(); expect(d.confidence).toBeNull();
    expect(records(r)[0].disposition).toBe('DEGRADED_OFFLINE'); expect(r.validation?.sources[0].capabilities.recognized).toEqual(['INCIDENT_CONTEXT']);
    expect((r.sources[0].declaration as RadarSourceBatch).source.provenance.origin).toBe('REPORTED');
  });
  it('D missing timestamp is retained and rejected without substituting receipt/evaluation time', () => {
    const s = scene(), r = run({ ...s, input: change(s.input, '0.entities.0.observedAt', null) });
    expect((records(r)[0].declaration as SourceEntity).observedAt).toBeNull(); expect(records(r)[0].status).toBe('UNKNOWN');
    expect(r.validation?.reasons.map(i => i.code)).toContain('MISSING_TIMESTAMP'); expect(records(r)[0].disposition).toBe('REJECTED_OFFLINE');
  });
  it('E stale measurements never become current because the adapter runs again', () => {
    const s = scene(), context = change(s.context, 'measurementNow.ms', 7000), r = run({ ...s, context });
    expect(records(r)[0].status).toBe('STALE'); expect(records(r)[0].disposition).toBe('REJECTED_OFFLINE'); expect((records(r)[0].declaration as SourceEntity).observedAt?.ms).toBe(5000);
  });
  it('F conflicting measurements retain both declarations and every related validation reference', () => {
    const s = scene(), e = s.input[0].entities[0], input = [{ ...s.input[0], entities: [e, { ...e, position: { latitude: -9, longitude: -20 } }] }], r = run({ ...s, input });
    expect(records(r)).toHaveLength(2); expect(records(r).every(e => e.disposition === 'REJECTED_OFFLINE' && e.assessmentRefs.length === 2)).toBe(true);
    expect(r.validation?.reasons.map(i => i.code)).toContain('CONFLICTING_POSITION'); expect(r.issues.map(i => i.code)).toContain('AMBIGUOUS_ASSESSMENT');
    expect(new Set(records(r).map(e => (e.declaration as SourceEntity).position?.latitude))).toEqual(new Set([-10, -9]));
  });
  it('G synthetic source claiming LIVE is quarantined with its original scope, not relabeled simulation', () => {
    const s = scene(), input = change(s.input, '0.source.scope', 'LIVE'), context = change(s.context, 'registrations.0.scopes', ['LIVE']);
    const r = run({ input, context }); expect(r.status).toBe('REJECTED'); expect((r.sources[0].declaration as RadarSourceBatch).source.scope).toBe('LIVE');
    expect(r.validation?.reasons.map(i => i.code)).toContain('SCOPE_MISMATCH'); expect(records(r)[0]).not.toHaveProperty('scope');
  });
  it('H independent replay gives identical full records, references, reasons and rejection summaries', () => {
    const s = scene(), sequence = [s, { ...s, input: change(s.input, '0.entities.0.confidence', null) }, { ...s, input: change(s.input, '0.health.availability', 'UNAVAILABLE') }];
    const replay = () => sequence.map(step => run(structuredClone(step)));
    expect(replay()).toEqual(replay());
  });
  it('I mixed valid/invalid/degraded observations retain separate dispositions and all reasons', () => {
    const s = scene(), e = s.input[0].entities[0], input = [{ ...s.input[0], entities: [
      { ...e, id: 'good' }, { ...e, id: 'bad', position: { latitude: 91, longitude: 0 } }, { ...e, id: 'weak', positionAccuracyM: 10 },
    ] }], r = run({ ...s, input });
    expect(r.status).toBe('PARTIAL_OFFLINE'); expect(r.sources[0].status).toBe('INVALID');
    expect(r.summary.records).toMatchObject({ total: 3, accepted: 1, degraded: 1, rejected: 1 });
    expect(Object.fromEntries(records(r).map(e => [e.entityId, e.disposition]))).toEqual({ good: 'ACCEPTED_OFFLINE', weak: 'DEGRADED_OFFLINE', bad: 'REJECTED_OFFLINE' });
    expect(r.validation?.reasons.map(i => i.code)).toEqual(expect.arrayContaining(['INVALID_COORDINATE', 'ACCURACY_INSUFFICIENT']));
    for (const item of r.summary.reasons.filter(i => i.origin === 'VALIDATOR')) expect(item.count).toBe(r.validation!.reasons.filter(i => i.code === item.code).length);
  });
  it.each([false, true])('J cross-source local ID collision stays separate; declared shared namespace=%s', shared => {
    const s = scene(), a = s.input[0], b: RadarSourceBatch = { ...a, source: { ...a.source, id: 'source-b' }, entities: [{ ...a.entities[0], sourceId: 'source-b', position: { latitude: -9, longitude: -20 } }] };
    const context = { ...s.context, registrations: [...s.context.registrations, { ...s.context.registrations[0], id: 'source-b', entityNamespace: shared ? s.context.registrations[0].entityNamespace : 'independent-namespace' }] };
    const r = run({ input: [a, b], context }); expect(r.sources).toHaveLength(2); expect(records(r)).toHaveLength(2);
    expect(records(r).map(e => e.sourceId).sort()).toEqual(['source-a', 'source-b']); expect(records(r).every(e => e.entityId === 'same-local-id')).toBe(true);
    expect(records(r).every(e => e.disposition === (shared ? 'REJECTED_OFFLINE' : 'ACCEPTED_OFFLINE'))).toBe(true);
    if (shared) expect(r.validation?.reasons.map(i => i.code)).toContain('CONFLICTING_POSITION');
  });
  it('K unavailable empty source creates no fabricated ego/entity/removal observations', () => {
    const s = scene(), input = [{ ...s.input[0], health: { ...s.input[0].health, availability: 'UNAVAILABLE' as const }, entities: [] }], r = run({ ...s, input });
    expect(r.summary.records.total).toBe(0); expect(records(r)).toEqual([]); expect(r.status).toBe('REJECTED'); expect(r.validation?.reasons.map(i => i.code)).toContain('SOURCE_UNAVAILABLE');
  });
  it('L actual adapter/Validator runtime dependency graph reaches no Core, Journey, HUD, Voice or browser engine', () => {
    const imports = (filename: string) => {
      const text = readFileSync(new URL(filename, import.meta.url), 'utf8'), ast = ts.createSourceFile(filename, text, ts.ScriptTarget.Latest, true), targets: string[] = [], dynamic: string[] = [], forbidden: string[] = [];
      const visit = (n: ts.Node) => {
        if (ts.isImportDeclaration(n) && !n.importClause?.isTypeOnly) targets.push((n.moduleSpecifier as ts.StringLiteral).text);
        if (ts.isCallExpression(n) && n.expression.kind === ts.SyntaxKind.ImportKeyword) dynamic.push(n.getText(ast));
        if (ts.isIdentifier(n) && ['window', 'document', 'navigator', 'fetch', 'WebSocket', 'Audio', 'SpeechSynthesisUtterance', 'setTimeout', 'setInterval', 'Worker'].includes(n.text)) forbidden.push(n.text);
        ts.forEachChild(n, visit);
      }; visit(ast); return { targets, dynamic, forbidden };
    };
    expect(imports('./radarOfflineAdapter.ts')).toEqual({ targets: ['./radarDataSource'], dynamic: [], forbidden: [] });
    expect(imports('./radarDataSource.ts')).toEqual({ targets: [], dynamic: [], forbidden: [] });
    expect(run().status).toBe('ACCEPTED_OFFLINE');
  });
});

describe('07C lifecycle evidence and safety rejection matrix', () => {
  it('ID01 repeated identical observations are retained twice and rejected, not silently deduplicated', () => {
    const s = scene(), e = s.input[0].entities[0], r = run({ ...s, input: [{ ...s.input[0], entities: [e, e] }] });
    expect(records(r)).toHaveLength(2); expect(r.summary.records.rejected).toBe(2); expect(r.validation?.reasons.map(i => i.code)).toContain('DUPLICATE_ENTITY_ID');
  });
  it('ID02 full-snapshot disappearance/reappearance/out-of-order retain Validator history diagnostics without tracking', () => {
    const s = scene(), old = s.input[0], history = { sourceId: old.source.id, generation: old.source.generation, sourceTime: { ...old.sourceTime!, ms: 4900 }, entities: [{ id: old.entities[0].id, observedAt: { ...old.entities[0].observedAt!, ms: 4900 } }], removedEntityIds: [] as string[] };
    const missing = run({ input: [{ ...old, entities: [] }], context: { ...s.context, history: [history] } });
    expect(records(missing)).toEqual([]); expect(missing.validation?.reasons.map(i => i.code)).toContain('ENTITY_MISSING');
    const returned = run({ ...s, context: { ...s.context, history: [{ ...history, entities: [], removedEntityIds: [old.entities[0].id] }] } });
    expect(returned.validation?.reasons.map(i => i.code)).toContain('ENTITY_REAPPEARED'); expect(records(returned)[0].disposition).toBe('REJECTED_OFFLINE');
    const late = run({ ...s, context: { ...s.context, history: [{ ...history, sourceTime: { ...history.sourceTime, ms: 5100 } }] } });
    expect(late.validation?.reasons.map(i => i.code)).toContain('OUT_OF_ORDER'); expect((records(late)[0].declaration as SourceEntity).observedAt?.ms).toBe(5000);
  });
  it('ID03 explicit removals remain removal records, never point observations', () => {
    const s = scene(), r = run({ ...s, input: [{ ...s.input[0], batchKind: 'DELTA', removedEntityIds: ['removed-id'] }] });
    const removal = records(r).find(e => e.kind === 'REMOVAL')!; expect(removal.entityId).toBe('removed-id'); expect(removal.declaration).toEqual({ removedEntityId: 'removed-id' }); expect(removal).not.toHaveProperty('position');
  });
  it.each([
    ['unknown source', 'context.registrations', [], 'UNKNOWN_SOURCE'], ['missing provenance', 'input.0.source.provenance', null, 'MISSING_PROVENANCE'],
    ['unsupported capability', 'input.0.source.capabilities', ['EGO_MOTION'], 'UNSUPPORTED_CAPABILITY'],
    ['clock mismatch', 'input.0.sourceTime.clock.id', 'other-clock', 'CLOCK_MISMATCH'],
    ['invalid velocity', 'input.0.entities.0.velocity.eastMps', Infinity, 'INVALID_VELOCITY'],
    ['missing accuracy', 'input.0.entities.0.positionAccuracyM', null, 'MISSING_ACCURACY'],
    ['invalid confidence', 'input.0.entities.0.confidence.value', 2, 'INVALID_CONFIDENCE'],
    ['source mismatch', 'input.0.entities.0.sourceId', 'impostor', 'SOURCE_IDENTITY_MISMATCH'],
    ['missing ID', 'input.0.entities.0.id', null, 'MISSING_SOURCE_IDENTITY'],
  ])('NEG %s never gains approved/live/Voice/Emergency rights', (_title, field, value, reason) => {
    const r = run(change(scene(), field as string, value)); expect(r.validation?.reasons.map(i => i.code)).toContain(reason); expect(r.summary.records.accepted).toBe(0);
  });
  it('ORDER01 reversing well-identified input entities preserves normalized ordering and summaries', () => {
    const s = scene(), e = s.input[0].entities[0], entities = [{ ...e, id: 'z' }, { ...e, id: 'a' }];
    expect(run({ ...s, input: [{ ...s.input[0], entities }] })).toEqual(run({ ...s, input: [{ ...s.input[0], entities: [...entities].reverse() }] }));
  });
});
