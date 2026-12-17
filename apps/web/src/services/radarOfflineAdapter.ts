import { validateRadarSources } from './radarDataSource';
import type { RadarSourceBatch, RadarSourceValidation, SourceAssessment, SourceEntity, SourceTrustStatus } from './radarDataSource';

export const OFFLINE_ADAPTER_VERSION = 'rdr-07c-offline-in-memory-v1';
export const OFFLINE_ADAPTER_LIMITS = Object.freeze({ depth: 32, values: 2000000, textUnits: 32000000, arrayLength: 200000, sources: 64, entities: 10000 });
type Frozen<T> = T extends object ? { readonly [K in keyof T]: Frozen<T[K]> } : T;
export type OfflineDisposition = 'ACCEPTED_OFFLINE' | 'DEGRADED_OFFLINE' | 'REJECTED_OFFLINE';
interface OfflineRestrictions {
  readonly sourceApproval: 'NOT_APPROVED'; readonly liveSafetyEligible: false;
  readonly voiceEligible: false; readonly emergencyEligible: false; readonly coreAdmission: 'NOT_CONNECTED';
}
export type OfflineAdapterReason = 'ACCESSOR_NOT_SUPPORTED' | 'CYCLE_NOT_SUPPORTED' | 'SPARSE_ARRAY_NOT_SUPPORTED' |
  'NON_PLAIN_DATA' | 'VALUE_NOT_SUPPORTED' | 'DATA_LIMIT_EXCEEDED' | 'VALIDATION_MISMATCH' |
  'VALIDATOR_EXCEPTION' | 'INCOMPLETE_VALIDATION' | 'ASSESSMENT_NOT_FOUND' | 'AMBIGUOUS_ASSESSMENT';
export interface OfflineAdapterIssue { readonly code: OfflineAdapterReason; readonly field: string }
export interface OfflineAssessmentReference { readonly source: number; readonly entity: number | 'ego' | null }
export interface OfflineRecord extends OfflineRestrictions {
  readonly use: 'OFFLINE_ANALYSIS_ONLY'; readonly kind: 'EGO' | 'ENTITY' | 'REMOVAL';
  readonly sourceId: string | null; readonly generation: string | null; readonly entityId: string | null;
  readonly status: SourceTrustStatus; readonly measurementQuality: SourceTrustStatus;
  readonly structuralValidity: SourceAssessment['structuralValidity']; readonly disposition: OfflineDisposition;
  readonly assessmentRefs: readonly OfflineAssessmentReference[];
  /** Recognized declarations only. Rejected records may retain nonfinite values; this is not a wire format. */
  readonly declaration: unknown;
}
export interface OfflineSourceRecord extends OfflineRestrictions {
  readonly use: 'OFFLINE_ANALYSIS_ONLY'; readonly sourceId: string | null; readonly generation: string | null;
  readonly status: SourceTrustStatus; readonly disposition: OfflineDisposition;
  readonly assessmentRefs: readonly OfflineAssessmentReference[];
  readonly declaration: unknown; readonly records: readonly OfflineRecord[];
}
export interface OfflineAdapterSummary {
  readonly inputSources: number | null; readonly inputEntities: number | null;
  readonly sources: { readonly total: number; readonly accepted: number; readonly degraded: number; readonly rejected: number };
  readonly records: { readonly total: number; readonly accepted: number; readonly degraded: number; readonly rejected: number;
    readonly ego: number; readonly entities: number; readonly removals: number };
  /** Counts occurrences in the unchanged validator diagnostics, not distinct hazards. */
  readonly reasons: readonly { readonly origin: 'VALIDATOR' | 'ADAPTER'; readonly code: string; readonly count: number }[];
}
export interface OfflineAdapterResult extends OfflineRestrictions {
  readonly version: typeof OFFLINE_ADAPTER_VERSION; readonly use: 'OFFLINE_ANALYSIS_ONLY';
  readonly status: 'ACCEPTED_OFFLINE' | 'PARTIAL_OFFLINE' | 'REJECTED';
  readonly validationMatch: 'MATCHED_CURRENT_REVALIDATION' | 'MISMATCH' | 'NOT_EVALUATED';
  readonly evaluation: unknown;
  readonly validation: Frozen<RadarSourceValidation> | null;
  readonly sources: readonly OfflineSourceRecord[]; readonly issues: readonly OfflineAdapterIssue[];
  readonly summary: OfflineAdapterSummary;
}
type PlainRecord = Record<string, unknown>;
const record = (v: unknown): v is PlainRecord => !!v && typeof v === 'object' && !Array.isArray(v);
const identity = (v: unknown): string | null => typeof v === 'string' && v.trim().length > 0 && v.length <= 200 ? v : null;
const own = (v: object, k: string) => Object.prototype.hasOwnProperty.call(v, k);
const compare = (a: string, b: string) => a < b ? -1 : a > b ? 1 : 0;
const rank: Record<SourceTrustStatus, number> = { VERIFIED: 0, DEGRADED: 1, UNKNOWN: 2, STALE: 3, UNAVAILABLE: 4, INVALID: 5 };
const restrictions = (): OfflineRestrictions => ({ sourceApproval: 'NOT_APPROVED', liveSafetyEligible: false, voiceEligible: false, emergencyEligible: false, coreAdmission: 'NOT_CONNECTED' });
const disposition = (s: SourceTrustStatus): OfflineDisposition => s === 'VERIFIED' ? 'ACCEPTED_OFFLINE' : s === 'DEGRADED' ? 'DEGRADED_OFFLINE' : 'REJECTED_OFFLINE';
class SnapshotError extends Error {
  readonly code: OfflineAdapterReason;
  readonly field: string;
  constructor(code: OfflineAdapterReason, field: string) { super(code); this.code = code; this.field = field; }
}
interface Budget { values: number; text: number }
function snapshot(value: unknown, field: string, budget: Budget, depth = 0, ancestors = new WeakSet<object>()): unknown {
  if (++budget.values > OFFLINE_ADAPTER_LIMITS.values || depth > OFFLINE_ADAPTER_LIMITS.depth) throw new SnapshotError('DATA_LIMIT_EXCEEDED', field);
  if (typeof value === 'string') { budget.text += value.length; if (budget.text > OFFLINE_ADAPTER_LIMITS.textUnits) throw new SnapshotError('DATA_LIMIT_EXCEEDED', field); return value; }
  if (value == null || typeof value === 'boolean' || typeof value === 'number') return value;
  if (typeof value !== 'object') throw new SnapshotError('VALUE_NOT_SUPPORTED', field);
  if (ancestors.has(value)) throw new SnapshotError('CYCLE_NOT_SUPPORTED', field);
  const array = Array.isArray(value), prototype = Object.getPrototypeOf(value);
  if (array ? prototype !== Array.prototype : prototype !== Object.prototype && prototype !== null) throw new SnapshotError('NON_PLAIN_DATA', field);
  if (array && Object.getOwnPropertyDescriptor(value, 'length')!.value > OFFLINE_ADAPTER_LIMITS.arrayLength) throw new SnapshotError('DATA_LIMIT_EXCEEDED', field);
  const entries: [string, unknown][] = [];
  let arrayLength = 0;
  for (const key of Reflect.ownKeys(value)) {
    const descriptor = Object.getOwnPropertyDescriptor(value, key);
    if (!descriptor) continue;
    if (typeof key !== 'string') throw new SnapshotError('VALUE_NOT_SUPPORTED', field);
    if (!('value' in descriptor)) throw new SnapshotError('ACCESSOR_NOT_SUPPORTED', field + '.' + key);
    const isLength = array && key === 'length';
    if (!isLength && !descriptor.enumerable) throw new SnapshotError('NON_PLAIN_DATA', field + '.' + key);
    if (isLength) arrayLength = descriptor.value as number;
    else entries.push([key, descriptor.value]);
    budget.text += key.length;
  }
  if (budget.text > OFFLINE_ADAPTER_LIMITS.textUnits) throw new SnapshotError('DATA_LIMIT_EXCEEDED', field);
  ancestors.add(value);
  try {
    if (array) {
      if (arrayLength > OFFLINE_ADAPTER_LIMITS.arrayLength) throw new SnapshotError('DATA_LIMIT_EXCEEDED', field);
      if (entries.some(([key]) => !/^(0|[1-9]\d*)$/.test(key) || Number(key) >= arrayLength)) {
        throw new SnapshotError('NON_PLAIN_DATA', field);
      }
      if (entries.length !== arrayLength) throw new SnapshotError('SPARSE_ARRAY_NOT_SUPPORTED', field);
      const result = new Array<unknown>(arrayLength);
      for (const [key, item] of entries) result[Number(key)] = item;
      for (let i = 0; i < arrayLength; i++) {
        result[i] = snapshot(result[i], field + '[' + i + ']', budget, depth + 1, ancestors);
      }
      return result;
    }
    entries.sort(([a], [b]) => compare(a, b));
    for (const entry of entries) {
      entry[1] = snapshot(entry[1], field + '.' + entry[0], budget, depth + 1, ancestors);
    }
    return Object.fromEntries(entries);
  } finally { ancestors.delete(value); }
}
/** Exact verdict equality over a checked snapshot and the Validator's dense plain data. */
function diagnosticsMatch(
  supplied: unknown,
  fresh: unknown,
  budget: Budget = { values: 0, text: 0 },
  depth = 0,
): boolean {
  // The supplied snapshot already satisfied stricter shared limits. Visit all
  // fresh nodes even after a mismatch to preserve the comparison limit error.
  if (++budget.values > OFFLINE_ADAPTER_LIMITS.values || depth > OFFLINE_ADAPTER_LIMITS.depth) {
    throw new SnapshotError('DATA_LIMIT_EXCEEDED', 'comparison');
  }
  if (typeof fresh === 'string') {
    budget.text += fresh.length;
    if (budget.text > OFFLINE_ADAPTER_LIMITS.textUnits) throw new SnapshotError('DATA_LIMIT_EXCEEDED', 'comparison');
  }
  if (Array.isArray(fresh)) {
    const suppliedArray = Array.isArray(supplied) ? supplied : undefined;
    let matches = suppliedArray?.length === fresh.length;
    for (let i = 0; i < fresh.length; i++) {
      if (!diagnosticsMatch(suppliedArray?.[i], fresh[i], budget, depth + 1)) matches = false;
    }
    return matches;
  }
  if (record(fresh)) {
    const suppliedRecord = record(supplied) ? supplied : undefined;
    const keys = Object.keys(fresh);
    let matches = !!suppliedRecord && Object.keys(suppliedRecord).length === keys.length;
    for (const key of keys) {
      const present = !!suppliedRecord && own(suppliedRecord, key);
      if (!diagnosticsMatch(present ? suppliedRecord[key] : undefined, fresh[key], budget, depth + 1) || !present) {
        matches = false;
      }
    }
    return matches;
  }
  return Object.is(supplied, fresh);
}

/** Type-aware sort keys for deterministic offline record ordering. */
type ReferenceSortKey = { key?: string };
type ReferenceSortKeys = WeakMap<object, ReferenceSortKey>;

function canonical(value: unknown, referenceKeys: ReferenceSortKeys, budget: Budget = { values: 0, text: 0 }, depth = 0): string {
  if (++budget.values > OFFLINE_ADAPTER_LIMITS.values || depth > OFFLINE_ADAPTER_LIMITS.depth) throw new SnapshotError('DATA_LIMIT_EXCEEDED', 'comparison');
  if (value === null) return 'null';
  if (value === undefined) return 'undefined';
  if (typeof value === 'number') return 'number:' + (Object.is(value, -0) ? '-0' : String(value));
  if (typeof value === 'boolean') return 'boolean:' + value;
  if (typeof value === 'string') { budget.text += value.length; if (budget.text > OFFLINE_ADAPTER_LIMITS.textUnits) throw new SnapshotError('DATA_LIMIT_EXCEEDED', 'comparison'); return 'string:' + JSON.stringify(value); }
  if (Array.isArray(value)) {
    const referenceKey = referenceKeys.get(value);
    if (referenceKey?.key !== undefined) {
      // An entity reference has one object node and two numeric leaves.
      // Charge those nodes even when the encoded array can be reused.
      budget.values += value.length * 3;
      if (budget.values > OFFLINE_ADAPTER_LIMITS.values || depth + 2 > OFFLINE_ADAPTER_LIMITS.depth) {
        throw new SnapshotError('DATA_LIMIT_EXCEEDED', 'comparison');
      }
      return referenceKey.key;
    }
    const key = 'array:[' + value.map(v => canonical(v, referenceKeys, budget, depth + 1)).join(',') + ']';
    if (referenceKey) referenceKey.key = key;
    return key;
  }
  return 'object:{' + Object.keys(value as object).sort(compare).map(k => JSON.stringify(k) + ':' + canonical((value as PlainRecord)[k], referenceKeys, budget, depth + 1)).join(',') + '}';
}
function freeze<T>(v: T): Frozen<T> {
  if (v && typeof v === 'object' && !Object.isFrozen(v)) { Object.values(v).forEach(freeze); Object.freeze(v); }
  return v as Frozen<T>;
}
function select(value: unknown, keys: readonly string[]): unknown {
  if (!record(value)) return value;
  return Object.fromEntries(keys.filter(k => own(value, k)).map(k => [k, value[k]]));
}
const timeShape = (v: unknown) => {
  const out = select(v, ['ms', 'clock']);
  if (record(out) && own(out, 'clock')) out.clock = select(out.clock, ['domain', 'id']);
  return out;
};
function sourceDeclaration(batch: unknown): unknown {
  const out = select(batch, ['version', 'source', 'sourceTime', 'sourceTimeKind', 'receivedAt', 'health', 'batchKind'] satisfies readonly (keyof RadarSourceBatch)[]);
  if (!record(out)) return out;
  if (own(out, 'source')) {
    out.source = select(out.source, ['id', 'generation', 'type', 'scope', 'provenance', 'capabilities'] satisfies readonly (keyof RadarSourceBatch['source'])[]);
    if (record(out.source) && own(out.source, 'provenance')) out.source.provenance = select(out.source.provenance, ['origin', 'provider', 'reference', 'version']);
  }
  for (const key of ['sourceTime', 'receivedAt']) if (own(out, key)) out[key] = timeShape(out[key]);
  if (own(out, 'health')) out.health = select(out.health, ['availability', 'connected', 'coverage', 'discontinuity', 'surfaceId']);
  // Preserve an explicitly missing/null/malformed collection without inventing observations.
  if (record(batch)) for (const key of ['ego', 'entities', 'removedEntityIds']) if (own(batch, key) && (batch[key] == null || key !== 'ego' && !Array.isArray(batch[key]))) out[key] = batch[key];
  return out;
}
function observationDeclaration(value: unknown): unknown {
  const out = select(value, ['id', 'sourceId', 'classification', 'staticConfirmed', 'observedAt', 'coordinateReference', 'position', 'positionAccuracyM', 'heading', 'velocity', 'dimensions', 'confidence'] satisfies readonly (keyof SourceEntity)[]);
  if (!record(out)) return out;
  if (own(out, 'observedAt')) out.observedAt = timeShape(out.observedAt);
  if (own(out, 'position')) out.position = select(out.position, ['latitude', 'longitude']);
  if (own(out, 'heading')) {
    out.heading = select(out.heading, ['degrees', 'quality', 'accuracyDeg', 'observedAt']);
    if (record(out.heading) && own(out.heading, 'observedAt')) out.heading.observedAt = timeShape(out.heading.observedAt);
  }
  if (own(out, 'velocity')) {
    out.velocity = select(out.velocity, ['eastMps', 'northMps', 'frame', 'observedAt']);
    if (record(out.velocity) && own(out.velocity, 'observedAt')) out.velocity.observedAt = timeShape(out.velocity.observedAt);
  }
  if (own(out, 'dimensions')) out.dimensions = select(out.dimensions, ['radiusM', 'provenance']);
  if (own(out, 'confidence')) out.confidence = select(out.confidence, ['value', 'semantics', 'calibrationRef']);
  return out;
}
function verdict(assessments: readonly SourceAssessment[], ambiguous: boolean) {
  const worst = (key: 'status' | 'measurementQuality') => assessments.reduce<SourceTrustStatus>((s, a) => rank[a[key]] > rank[s] ? a[key] : s, 'VERIFIED');
  const originalStatus = assessments.length ? worst('status') : 'UNKNOWN';
  const status = ambiguous && originalStatus === 'VERIFIED' ? 'UNKNOWN' : originalStatus;
  return { status, measurementQuality: assessments.length ? worst('measurementQuality') : 'UNKNOWN' as SourceTrustStatus,
    structuralValidity: assessments.length > 0 && assessments.every(a => a.structuralValidity === 'VALID') ? 'VALID' as const : 'INVALID' as const,
    disposition: ambiguous || !assessments.length ? 'REJECTED_OFFLINE' as const : disposition(status) };
}
function sorted<T>(values: readonly T[], referenceKeys: ReferenceSortKeys): T[] {
  return values.map(value => ({ value, key: canonical(value, referenceKeys) })).sort((a, b) => compare(a.key, b.key)).map(v => v.value);
}

function sortedRecords(records: readonly OfflineRecord[], referenceKeys: ReferenceSortKeys): OfflineRecord[] {
  // Entity records with the same ID in this source projection use the same
  // ordered Validator indices. Their public arrays and objects stay distinct.
  const groups = new Map<string | null, ReferenceSortKey>();
  for (const record of records) {
    if (record.kind !== 'ENTITY' || record.assessmentRefs.length < 2) continue;
    let group = groups.get(record.entityId);
    if (!group) {
      group = {};
      groups.set(record.entityId, group);
    }
    referenceKeys.set(record.assessmentRefs, group);
  }
  return sorted(records, referenceKeys);
}

/** Offline in-memory records, never a live entity adapter, alert emitter or serializer. */
export function adaptOfflineRadarSources(input: unknown, suppliedValidation: unknown, context: unknown): OfflineAdapterResult {
  const issues: OfflineAdapterIssue[] = [];
  let data: unknown, ctx: unknown, validation: RadarSourceValidation | null = null;
  let match: OfflineAdapterResult['validationMatch'] = 'NOT_EVALUATED';
  const sources: OfflineSourceRecord[] = [];
  const referenceKeys: ReferenceSortKeys = new WeakMap();
  const finish = (): OfflineAdapterResult => {
    const records = sources.flatMap(s => s.records);
    const count = (values: readonly { disposition: OfflineDisposition }[]) => ({ total: values.length,
      accepted: values.filter(r => r.disposition === 'ACCEPTED_OFFLINE').length,
      degraded: values.filter(r => r.disposition === 'DEGRADED_OFFLINE').length,
      rejected: values.filter(r => r.disposition === 'REJECTED_OFFLINE').length });
    const reasonCounts = new Map<string, { origin: 'VALIDATOR' | 'ADAPTER'; code: string; count: number }>();
    for (const [origin, codes] of [['VALIDATOR', validation?.reasons.map(i => i.code) ?? []], ['ADAPTER', issues.map(i => i.code)]] as const) for (const code of codes) {
      const key = origin + ':' + code, entry = reasonCounts.get(key) ?? { origin, code, count: 0 }; entry.count++; reasonCounts.set(key, entry);
    }
    const sourceCounts = count(sources), recordCounts = count(records);
    const usable = sourceCounts.accepted + sourceCounts.degraded + recordCounts.accepted + recordCounts.degraded;
    const partial = sourceCounts.rejected + sourceCounts.degraded + recordCounts.rejected + recordCounts.degraded > 0 || issues.length > 0;
    const evaluation = select(ctx, ['mode', 'purpose', 'measurementNow', 'receivedNow']);
    if (record(evaluation)) for (const key of ['measurementNow', 'receivedNow']) if (own(evaluation, key)) evaluation[key] = timeShape(evaluation[key]);
    const output: OfflineAdapterResult = { ...restrictions(), version: OFFLINE_ADAPTER_VERSION, use: 'OFFLINE_ANALYSIS_ONLY',
      status: !usable ? 'REJECTED' : partial ? 'PARTIAL_OFFLINE' : 'ACCEPTED_OFFLINE', validationMatch: match,
      evaluation, validation,
      sources: sorted(sources, referenceKeys), issues: [...issues].sort((a, b) => compare(a.field, b.field) || compare(a.code, b.code)),
      summary: { inputSources: Array.isArray(data) ? data.length : null,
        inputEntities: Array.isArray(data) && data.every(b => record(b) && Array.isArray(b.entities)) ? data.reduce((n, b) => n + b.entities.length, 0) : null,
        sources: sourceCounts, records: { ...recordCounts, ego: records.filter(r => r.kind === 'EGO').length, entities: records.filter(r => r.kind === 'ENTITY').length, removals: records.filter(r => r.kind === 'REMOVAL').length },
        reasons: [...reasonCounts.values()].sort((a, b) => compare(a.origin, b.origin) || compare(a.code, b.code)) } };
    return freeze(output);
  };
  try {
    const budget: Budget = { values: 0, text: 0 };
    data = snapshot(input, 'input', budget); ctx = snapshot(context, 'context', budget);
    const supplied = snapshot(suppliedValidation, 'validation', budget);
    try { validation = validateRadarSources(data, ctx); }
    catch { issues.push({ code: 'VALIDATOR_EXCEPTION', field: 'validation' }); return finish(); }
    if (!diagnosticsMatch(supplied, validation)) {
      match = 'MISMATCH'; issues.push({ code: 'VALIDATION_MISMATCH', field: 'validation' }); return finish();
    }
    match = 'MATCHED_CURRENT_REVALIDATION';
    if (!Array.isArray(data) || data.length > OFFLINE_ADAPTER_LIMITS.sources || validation.sources.length !== data.length) {
      issues.push({ code: 'INCOMPLETE_VALIDATION', field: 'input' }); return finish();
    }
    const totalEntities = data.reduce((n, b) => n + (record(b) && Array.isArray(b.entities) ? b.entities.length : 0), 0);
    if (totalEntities > OFFLINE_ADAPTER_LIMITS.entities) { issues.push({ code: 'DATA_LIMIT_EXCEEDED', field: 'input.entities' }); return finish(); }
    const result = validation;
    const entityIndexes = result.sources.map(source => {
      const groups = new Map<string | null, { assessment: SourceAssessment; entity: number }[]>();
      source.entities.forEach((assessment, entity) => { const group = groups.get(assessment.entityId) ?? []; group.push({ assessment, entity }); groups.set(assessment.entityId, group); });
      return groups;
    });
    let referenceCount = 0;
    for (const raw of data) {
      const s = record(raw) && record(raw.source) ? raw.source : {};
      const sourceId = identity(s.id), generation = identity(s.generation);
      const sourceRefs = result.sources.flatMap((a, source) => a.sourceId === sourceId && a.generation === generation ? [{ source, entity: null }] : []) as OfflineAssessmentReference[];
      const assessments = sourceRefs.map(ref => result.sources[ref.source]);
      const sourceVerdict = verdict(assessments, sourceRefs.length !== 1);
      if (sourceRefs.length !== 1) issues.push({ code: sourceRefs.length ? 'AMBIGUOUS_ASSESSMENT' : 'ASSESSMENT_NOT_FOUND', field: 'sources.' + (sourceId ?? 'unknown') });
      const records: OfflineRecord[] = [];
      const addRecord = (kind: OfflineRecord['kind'], value: unknown, entityId: string | null) => {
        const refs: OfflineAssessmentReference[] = [];
        const selected: SourceAssessment[] = [];
        for (const ref of sourceRefs) {
          const a = result.sources[ref.source];
          if (kind === 'ENTITY') for (const item of entityIndexes[ref.source].get(entityId) ?? []) { refs.push({ source: ref.source, entity: item.entity }); selected.push(item.assessment); }
          else if (kind === 'EGO' && a.ego) { refs.push({ source: ref.source, entity: 'ego' }); selected.push(a.ego); }
          else if (kind === 'REMOVAL') { refs.push(ref); selected.push(a); }
        }
        referenceCount += refs.length;
        if (referenceCount > OFFLINE_ADAPTER_LIMITS.arrayLength) throw new SnapshotError('DATA_LIMIT_EXCEEDED', 'assessmentRefs');
        const ambiguous = refs.length !== 1;
        if (ambiguous) issues.push({ code: refs.length ? 'AMBIGUOUS_ASSESSMENT' : 'ASSESSMENT_NOT_FOUND', field: 'records.' + kind + '.' + (entityId ?? 'unknown') });
        records.push({ ...restrictions(), use: 'OFFLINE_ANALYSIS_ONLY', kind, sourceId, generation, entityId,
          ...verdict(selected, ambiguous), assessmentRefs: refs,
          declaration: kind === 'REMOVAL' ? { removedEntityId: value } : observationDeclaration(value) });
      };
      if (record(raw)) {
        if (raw.ego != null) addRecord('EGO', raw.ego, null);
        if (Array.isArray(raw.entities)) for (const e of raw.entities) addRecord('ENTITY', e, identity(record(e) ? e.id : null));
        if (Array.isArray(raw.removedEntityIds)) for (const id of raw.removedEntityIds) addRecord('REMOVAL', id, identity(id));
      }
      sources.push({ ...restrictions(), use: 'OFFLINE_ANALYSIS_ONLY', sourceId, generation, status: sourceVerdict.status,
        disposition: sourceVerdict.disposition, assessmentRefs: sourceRefs, declaration: sourceDeclaration(raw), records: sortedRecords(records, referenceKeys) });
    }
    return finish();
  } catch (error) {
    sources.length = 0;
    issues.push(error instanceof SnapshotError ? { code: error.code, field: error.field.slice(0, 512) } : { code: 'NON_PLAIN_DATA', field: 'input' });
    return finish();
  }
}
