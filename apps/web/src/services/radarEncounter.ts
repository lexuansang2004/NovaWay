import { RADAR_POLICY_VERSION } from './forwardRadar';
import type { RadarEntityEvaluation, RadarEntityType, RadarResult } from './forwardRadar';
import { COLLISION_POLICY_VERSION } from './radarCollisionRisk';
import type { CollisionEvaluation, CollisionResult } from './radarCollisionRisk';

export const ENCOUNTER_POLICY_VERSION = 'rdr-03c-simulation-v1';
export type HazardType = Exclude<RadarEntityType, 'TRAFFIC_SIGN'>;
export type HazardLevel = 'SAFE' | 'VISUAL' | 'VOICE';
export type CandidateStatus = 'ELIGIBLE' | 'PENDING' | 'DELIVERED' | 'CANCELLED' | 'EXPIRED';
export interface EncounterPolicy {
  readonly version: typeof ENCOUNTER_POLICY_VERSION;
  readonly exitMarginM: number; readonly levelHoldMs: number; readonly missingGraceMs: number;
  readonly encounterTtlMs: number; readonly closedRetentionMs: number; readonly candidateTtlMs: number;
  readonly emergencyValidityMs: number; readonly admissionAfterMs: number; readonly resolveAfterMs: number;
  readonly passAfterMs: number; readonly reentryAfterMs: number; readonly evidenceGapMs: number;
  readonly confirmationSamples: number; readonly reentryDistanceM: number; readonly minReentryTravelM: number;
  readonly minPassTravelM: number; readonly minApproachDistanceM: number;
  readonly maxEncounters: number; readonly maxEntitiesPerTick: number;
}
export interface EncounterMotionEvidence {
  readonly timestamp: number; readonly quality: 'simulation' | 'unknown';
  readonly movement: 'moving' | 'stopped' | 'unknown'; readonly positionJump: boolean;
  readonly travelledM: number; readonly turnId: string | null;
  readonly pathModel: 'synthetic-straight' | 'unknown';
}
export interface EncounterSourceBatch {
  readonly sourceId: string; readonly scope: 'simulation';
  readonly radar: RadarResult; readonly collision: CollisionResult | null;
  readonly motion: EncounterMotionEvidence;
}
export interface CandidateAcknowledgement {
  readonly eventId: string; readonly disposition: 'accepted' | 'delivered' | 'cancelled';
}
export interface EncounterInput {
  readonly scope: 'simulation'; readonly runId: string; readonly nowMs: number;
  readonly reset?: boolean; readonly sources: readonly EncounterSourceBatch[];
  readonly acknowledgements: readonly CandidateAcknowledgement[];
}
export interface AlertCandidate {
  id: string; encounterId: string; episodeId: string | null; kind: 'HAZARD' | 'EMERGENCY';
  status: CandidateStatus; createdAtMs: number; expiresAtMs: number; updatedAtMs: number;
  reason: string; deliveryEvidence: 'consumer-ack' | null;
}
interface Proof { since: number; at: number; count: number; distanceM: number; travelledM: number }
export interface EmergencyEpisode {
  id: string; phase: 'ACTIVE' | 'RESOLVING' | 'RESOLVED'; startedAtMs: number;
  lastConfirmedAtMs: number; endedAtMs: number | null;
  evidence: 'confirmed' | 'clear' | 'unknown' | 'missing'; reason: string;
  clearProof: Proof | null; candidate: AlertCandidate;
}
export interface HazardEncounter {
  id: string; key: string; sourceId: string; entityId: string; type: HazardType;
  lifecycle: 'NEW' | 'TRACKING' | 'PASSED' | 'EXPIRED'; level: HazardLevel;
  quality: 'CONFIRMED' | 'UNKNOWN'; createdAtMs: number; lastSeenAtMs: number;
  closedAtMs: number | null; lastDistanceM: number; lastTravelledM: number; lastTurnId: string | null;
  passedTravelledM: number | null; passedTurnId: string | null; farArmed: boolean;
  lastVisualAtMs: number | null; lastVoiceAtMs: number | null;
  visualEntryThresholdM: number | null; voiceEntryThresholdM: number | null;
  ttcS: number | null; normalCandidate: AlertCandidate | null; episode: EmergencyEpisode | null;
  admissionProof: Proof | null; passProof: Proof | null; departureProof: Proof | null; returnProof: Proof | null;
}
export interface EncounterState {
  readonly version: typeof ENCOUNTER_POLICY_VERSION; readonly runId: string;
  readonly lastNowMs: number | null; readonly policyKey: string | null;
  readonly encounters: readonly HazardEncounter[];
}
export interface EncounterAlert {
  encounterId: string; sourceId: string; entityId: string; type: HazardType;
  level: 'VISUAL' | 'VOICE' | 'EMERGENCY'; confirmation: 'confirmed' | 'unconfirmed' | 'resolving';
  observedAtMs: number; validUntilMs: number; distanceM: number; ttcS: number | null;
}
export interface EncounterTransition { encounterId: string; atMs: number; kind: string; from: string | null; to: string; reason: string }
export interface EncounterDiagnostic { code: string; sourceId?: string; entityId?: string; eventId?: string }
export interface EncounterResult {
  status: 'AVAILABLE' | 'DEGRADED' | 'REJECTED'; nextState: EncounterState | null;
  activeAlerts: EncounterAlert[]; alertCandidates: AlertCandidate[]; candidateUpdates: AlertCandidate[];
  transitions: EncounterTransition[]; expiredEncounters: string[]; removedEncounters: string[];
  capacitySignals: { sourceId: string; entityId: string; type: HazardType; emergency: boolean }[];
  diagnostics: EncounterDiagnostic[];
}
const finite = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const number = (v: unknown): v is number => finite(v) && v >= 0 && v <= Number.MAX_SAFE_INTEGER;
const positive = (v: unknown): v is number => number(v) && v > 0;
const count = (v: unknown): v is number => positive(v) && Number.isSafeInteger(v);
const record = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
const label = (v: unknown): v is string => typeof v === 'string' && v.trim().length > 0 && v.length <= 200;
const hazard = (v: unknown): v is HazardType => v === 'DYNAMIC_OBJECT' || v === 'STATIC_OBSTACLE' || v === 'ROAD_HAZARD';
const nullableNumber = (v: unknown) => v === null || number(v);
const nullableLabel = (v: unknown) => v === null || label(v);
const identity = (...parts: (string | number)[]) => JSON.stringify(parts);
const compare = (a: string, b: string) => a < b ? -1 : a > b ? 1 : 0;
const terminal = (c: AlertCandidate) => c.status === 'DELIVERED' || c.status === 'CANCELLED' || c.status === 'EXPIRED';
const closed = (e: HazardEncounter) => e.lifecycle === 'PASSED' || e.lifecycle === 'EXPIRED';
const policyFields = ['exitMarginM', 'levelHoldMs', 'missingGraceMs', 'encounterTtlMs', 'closedRetentionMs', 'candidateTtlMs', 'emergencyValidityMs',
  'admissionAfterMs', 'resolveAfterMs', 'passAfterMs', 'reentryAfterMs', 'evidenceGapMs', 'confirmationSamples', 'reentryDistanceM',
  'minReentryTravelM', 'minPassTravelM', 'minApproachDistanceM', 'maxEncounters', 'maxEntitiesPerTick'] as const;
function validPolicy(p: unknown): p is EncounterPolicy {
  if (!record(p) || p.version !== ENCOUNTER_POLICY_VERSION || !policyFields.every(k =>
    k === 'exitMarginM' || k === 'admissionAfterMs' ? number(p[k]) : positive(p[k])) ||
    !count(p.confirmationSamples) || p.confirmationSamples < 2 || !count(p.maxEncounters) || !count(p.maxEntitiesPerTick)) return false;
  // Every policy field was validated above; Array.every does not narrow named properties.
  const validated = p as unknown as EncounterPolicy;
  return validated.candidateTtlMs <= validated.encounterTtlMs && validated.emergencyValidityMs <= validated.encounterTtlMs && validated.resolveAfterMs < validated.emergencyValidityMs;
}
function validProof(v: unknown): v is Proof {
  return v === null || record(v) && number(v.since) && number(v.at) && number(v.distanceM) && number(v.travelledM) && count(v.count) && v.at >= v.since;
}
function validCandidate(v: unknown, encounterId: string): v is AlertCandidate {
  return v === null || record(v) && typeof v.id === 'string' && v.encounterId === encounterId && (v.episodeId === null || typeof v.episodeId === 'string') &&
    ['HAZARD', 'EMERGENCY'].includes(v.kind as string) && ['ELIGIBLE', 'PENDING', 'DELIVERED', 'CANCELLED', 'EXPIRED'].includes(v.status as string) &&
    number(v.createdAtMs) && number(v.expiresAtMs) && number(v.updatedAtMs) && v.expiresAtMs >= v.createdAtMs && typeof v.reason === 'string' &&
    (v.deliveryEvidence === null || v.deliveryEvidence === 'consumer-ack');
}
function validState(s: unknown): s is EncounterState {
  if (!record(s) || s.version !== ENCOUNTER_POLICY_VERSION || !label(s.runId) || !nullableNumber(s.lastNowMs) ||
    !(s.policyKey === null || typeof s.policyKey === 'string') || !Array.isArray(s.encounters)) return false;
  if (s.lastNowMs === null && (s.encounters.length > 0 || s.policyKey !== null)) return false;
  const lastNow = s.lastNowMs as number | null;
  const keys = new Set<string>();
  for (const e of s.encounters) {
    if (!record(e) || !label(e.sourceId) || !label(e.entityId) || !hazard(e.type) || e.key !== identity(e.sourceId, e.entityId) ||
      e.id !== identity(s.runId, e.sourceId, e.entityId, e.createdAtMs as number) || keys.has(e.key as string) ||
      !['NEW', 'TRACKING', 'PASSED', 'EXPIRED'].includes(e.lifecycle as string) || !['SAFE', 'VISUAL', 'VOICE'].includes(e.level as string) ||
      !['CONFIRMED', 'UNKNOWN'].includes(e.quality as string) || ![e.createdAtMs, e.lastSeenAtMs, e.lastDistanceM, e.lastTravelledM].every(number) ||
      ![e.closedAtMs, e.passedTravelledM, e.lastVisualAtMs, e.lastVoiceAtMs, e.visualEntryThresholdM, e.voiceEntryThresholdM, e.ttcS].every(nullableNumber) ||
      !nullableLabel(e.lastTurnId) || !nullableLabel(e.passedTurnId) || typeof e.farArmed !== 'boolean' || !validCandidate(e.normalCandidate, e.id as string) ||
      ![e.admissionProof, e.passProof, e.departureProof, e.returnProof].every(validProof) || (e.lastSeenAtMs as number) > lastNow!) return false;
    if (e.episode !== null) {
      const ep = e.episode;
      if (!record(ep) || typeof ep.id !== 'string' || !['ACTIVE', 'RESOLVING', 'RESOLVED'].includes(ep.phase as string) ||
        !['confirmed', 'clear', 'unknown', 'missing'].includes(ep.evidence as string) || ![ep.startedAtMs, ep.lastConfirmedAtMs].every(number) ||
        !nullableNumber(ep.endedAtMs) || !validProof(ep.clearProof) || !record(ep.candidate) || !validCandidate(ep.candidate, e.id as string)) return false;
      if (ep.id !== identity(e.id as string, 'episode', ep.startedAtMs as number) || ep.candidate.kind !== 'EMERGENCY' ||
        ep.candidate.episodeId !== ep.id || ep.candidate.id !== identity(e.id as string, 'EMERGENCY', ep.id) ||
        (ep.lastConfirmedAtMs as number) > lastNow! || (ep.phase === 'RESOLVED') !== (ep.endedAtMs !== null)) return false;
    }
    if (e.normalCandidate && (e.normalCandidate.kind !== 'HAZARD' || e.normalCandidate.episodeId !== null || e.normalCandidate.id !== identity(e.id as string, 'HAZARD'))) return false;
    if ([e.createdAtMs, e.lastVisualAtMs, e.lastVoiceAtMs, e.closedAtMs].some(t => t !== null && (t as number) > lastNow!)) return false;
    keys.add(e.key as string);
  }
  return true;
}
const copyProof = (p: Proof | null) => p ? { ...p } : null;
function copyEncounter(e: HazardEncounter): HazardEncounter {
  return { ...e, admissionProof: copyProof(e.admissionProof), passProof: copyProof(e.passProof), departureProof: copyProof(e.departureProof), returnProof: copyProof(e.returnProof),
    normalCandidate: e.normalCandidate ? { ...e.normalCandidate } : null, episode: e.episode ? { ...e.episode, clearProof: copyProof(e.episode.clearProof), candidate: { ...e.episode.candidate } } : null };
}
export function createRadarEncounterState(runId: string): EncounterState {
  return { version: ENCOUNTER_POLICY_VERSION, runId, lastNowMs: null, policyKey: null, encounters: [] };
}
interface Observation {
  key: string; sourceId: string; entityId: string; type: HazardType;
  radar: RadarEntityEvaluation; visualThresholdM: number; voiceThresholdM: number;
  motion: EncounterMotionEvidence; trusted: boolean; emergency: boolean | null; ttcS: number | null;
}
function validMotion(m: unknown, now: number): m is EncounterMotionEvidence {
  return record(m) && m.timestamp === now && m.quality === 'simulation' && ['moving', 'stopped'].includes(m.movement as string) &&
    m.positionJump === false && number(m.travelledM) && nullableLabel(m.turnId) && ['synthetic-straight', 'unknown'].includes(m.pathModel as string);
}
function validRadarEntry(e: RadarEntityEvaluation): boolean {
  const usable = e.reason === null || ['OUTSIDE_FOV', 'OUTSIDE_DETECTION_RANGE', 'OUTSIDE_WARNING_THRESHOLD', 'BEARING_UNDEFINED'].includes(e.reason);
  return usable && number(e.geographicDistanceM) && typeof e.visualEligible === 'boolean' && typeof e.voiceEligible === 'boolean' &&
    typeof e.insideDetectionRange === 'boolean' && (e.insideFov === null || typeof e.insideFov === 'boolean') &&
    (e.angularDifferenceDeg === null || number(e.angularDifferenceDeg) && e.angularDifferenceDeg <= 180) &&
    (e.bearingDeg === null || number(e.bearingDeg) && e.bearingDeg < 360) && (e.reason === null) === e.visualEligible &&
    (!e.voiceEligible || e.visualEligible) && ((!e.visualEligible && !e.voiceEligible) || e.insideFov === true && e.insideDetectionRange === true) &&
    e.warning === (e.voiceEligible ? 'VOICE' : e.visualEligible ? 'VISUAL' : 'NONE');
}
function collisionEvidence(c: CollisionEvaluation | undefined, type: HazardType): { known: boolean; emergency: boolean | null; ttcS: number | null } {
  const unknown = { known: false, emergency: null, ttcS: null };
  if (type === 'ROAD_HAZARD') return { known: true, emergency: false, ttcS: null };
  const vector = (v: unknown) => record(v) && finite(v.east) && finite(v.north);
  if (!c || c.type !== type || !record(c.ttc) || !number(c.centerDistanceM) || !number(c.effectiveDistanceM) ||
    !positive(c.combinedRadiusM) || !number(c.projectionLossM) || !vector(c.relativePositionM) || !vector(c.relativeVelocityMps) ||
    typeof c.approaching !== 'boolean' || !Array.isArray(c.eligibilityReasons) ||
    c.eligibilityReasons.some(r => r !== 'EFFECTIVE_DISTANCE_LT_30M' && r !== 'TTC_LT_2_5S')) return unknown;
  if (c.ttc.status === 'NO_PREDICTED_COLLISION' && c.ttc.seconds === null && c.risk === 'NO_PREDICTED_COLLISION' && c.emergencyEligible === false && c.eligibilityReasons.length === 0) return { known: true, emergency: false, ttcS: null };
  if (c.ttc.status !== 'VALID' || !number(c.ttc.seconds) || !number(c.effectiveDistanceM) || !number(c.centerDistanceM)) return unknown;
  if (c.emergencyEligible === true && c.risk === 'EMERGENCY_ELIGIBLE' && c.approaching === true && Array.isArray(c.eligibilityReasons) && c.eligibilityReasons.length > 0) return { known: true, emergency: true, ttcS: c.ttc.seconds };
  if (c.emergencyEligible === false && c.eligibilityReasons.length === 0 && ['PREDICTED_COLLISION', 'CURRENT_CONTACT_NOT_APPROACHING'].includes(c.risk)) return { known: true, emergency: false, ttcS: c.ttc.seconds };
  return unknown;
}
function observations(input: EncounterInput, out: EncounterResult): Map<string, Observation> {
  const result = new Map<string, Observation>(), sourceCounts = new Map<string, number>();
  for (const b of input.sources) if (record(b) && label(b.sourceId)) sourceCounts.set(b.sourceId, (sourceCounts.get(b.sourceId) ?? 0) + 1);
  for (const b of input.sources) {
    if (!record(b) || !label(b.sourceId) || sourceCounts.get(b.sourceId)! > 1) { out.diagnostics.push({ code: 'INVALID_OR_DUPLICATE_SOURCE' }); continue; }
    const r = b.radar, c = b.collision;
    if (b.scope !== 'simulation' || !record(r) || !Array.isArray(r.entities)) { out.diagnostics.push({ code: 'INVALID_RADAR_BATCH', sourceId: b.sourceId }); continue; }
    const counts = new Map<string, number>();
    for (const e of r.entities) if (record(e) && label(e.entityId)) counts.set(e.entityId, (counts.get(e.entityId) ?? 0) + 1);
    const collisions = new Map<string, CollisionEvaluation[]>();
    if (record(c) && Array.isArray(c.tracks)) for (const e of c.tracks) if (record(e) && label(e.entityId)) collisions.set(e.entityId, [...(collisions.get(e.entityId) ?? []), e]);
    const radarGood = r.evaluatedAtMs === input.nowMs && r.policyVersion === RADAR_POLICY_VERSION &&
      (r.status === 'AVAILABLE' && r.quality === 'simulation' || r.status === 'DEGRADED' && r.quality === 'insufficient') &&
      r.inputValidation?.valid === true && Array.isArray(r.inputValidation.issues) && r.inputValidation.issues.length === 0 &&
      positive(r.configuration?.visualThresholdM) && positive(r.configuration?.voiceThresholdM) &&
      r.configuration.voiceThresholdM <= r.configuration.visualThresholdM && number(r.configuration?.effectiveSpeedKmh);
    const collisionGood = c === null || record(c) && c.evaluatedAtMs === input.nowMs && c.policyVersion === COLLISION_POLICY_VERSION &&
      ['AVAILABLE', 'DEGRADED'].includes(c.status) && Array.isArray(c.issues) && c.issues.length === 0;
    const baseGood = radarGood && collisionGood && validMotion(b.motion, input.nowMs);
    if (!baseGood) out.diagnostics.push({ code: 'UNTRUSTED_OR_UNSYNCHRONIZED_BATCH', sourceId: b.sourceId });
    for (const e of r.entities) {
      if (!record(e) || !label(e.entityId) || !hazard(e.type) || counts.get(e.entityId)! > 1) {
        if (e?.type !== 'TRAFFIC_SIGN') out.diagnostics.push({ code: 'INVALID_OR_DUPLICATE_ENTITY', sourceId: b.sourceId });
        continue;
      }
      const items = collisions.get(e.entityId), assessment = collisionEvidence(items?.length === 1 ? items[0] : undefined, e.type);
      const trusted = baseGood && validRadarEntry(e) && assessment.known && !(items && items.length !== 1);
      const value: Observation = { key: identity(b.sourceId, e.entityId), sourceId: b.sourceId, entityId: e.entityId, type: e.type, radar: e,
        visualThresholdM: r.configuration?.visualThresholdM ?? 0, voiceThresholdM: r.configuration?.voiceThresholdM ?? 0,
        motion: b.motion, trusted, emergency: trusted ? assessment.emergency : null, ttcS: trusted ? assessment.ttcS : null };
      result.set(value.key, value);
      if (!trusted) out.diagnostics.push({ code: 'UNKNOWN_ENTITY_EVIDENCE', sourceId: b.sourceId, entityId: e.entityId });
    }
  }
  return result;
}
function advance(proof: Proof | null, now: number, distanceM: number, travelledM: number, p: EncounterPolicy): Proof {
  if (!proof || now - proof.at > p.evidenceGapMs) return { since: now, at: now, count: 1, distanceM, travelledM };
  return now === proof.at ? proof : { ...proof, at: now, count: Math.min(p.confirmationSamples, proof.count + 1) };
}
const ready = (proof: Proof, now: number, delay: number, p: EncounterPolicy) => proof.count >= p.confirmationSamples && now - proof.since >= delay;
function newEncounter(runId: string, o: Observation, now: number): HazardEncounter {
  return { id: identity(runId, o.sourceId, o.entityId, now), key: o.key, sourceId: o.sourceId, entityId: o.entityId, type: o.type,
    lifecycle: 'NEW', level: 'SAFE', quality: 'CONFIRMED', createdAtMs: now, lastSeenAtMs: now, closedAtMs: null,
    lastDistanceM: o.radar.geographicDistanceM!, lastTravelledM: o.motion.travelledM, lastTurnId: o.motion.turnId,
    passedTravelledM: null, passedTurnId: null, farArmed: false, lastVisualAtMs: null, lastVoiceAtMs: null,
    visualEntryThresholdM: null, voiceEntryThresholdM: null, ttcS: null, normalCandidate: null, episode: null,
    admissionProof: null, passProof: null, departureProof: null, returnProof: null };
}
const rank = (type: HazardType, emergency: boolean) => emergency ? 0 : type === 'DYNAMIC_OBJECT' ? 1 : type === 'STATIC_OBSTACLE' ? 2 : 3;
const optionalNumberCompare = (a: number | null, b: number | null) => a === null ? b === null ? 0 : 1 : b === null ? -1 : a - b;
function alertOrder(a: EncounterAlert, b: EncounterAlert) {
  return rank(a.type, a.level === 'EMERGENCY') - rank(b.type, b.level === 'EMERGENCY') ||
    optionalNumberCompare(a.ttcS, b.ttcS) || a.distanceM - b.distanceM || compare(a.encounterId, b.encounterId);
}
function blankResult(): EncounterResult {
  return { status: 'AVAILABLE', nextState: null, activeAlerts: [], alertCandidates: [], candidateUpdates: [], transitions: [],
    expiredEncounters: [], removedEncounters: [], capacitySignals: [], diagnostics: [] };
}

/** Explicit clock + immutable snapshot -> bounded next snapshot/outbox; no dispatch or audio. */
export function transitionRadarEncounters(previous: EncounterState, input: EncounterInput, policy: EncounterPolicy): EncounterResult {
  const out = blankResult();
  const reject = (code: string): EncounterResult => {
    const rejected = blankResult();
    rejected.status = 'REJECTED';
    rejected.diagnostics.push({ code });
    rejected.nextState = validState(previous) ? { ...previous, encounters: previous.encounters.map(copyEncounter) } : null;
    return rejected;
  };
  if (!validState(previous)) return reject('INVALID_PREVIOUS_STATE');
  if (!validPolicy(policy)) return reject('INVALID_POLICY');
  if (!record(input) || input.scope !== 'simulation' || !label(input.runId) || !number(input.nowMs) ||
    !Array.isArray(input.sources) || !Array.isArray(input.acknowledgements) ||
    (input.reset !== undefined && typeof input.reset !== 'boolean')) return reject('INVALID_INPUT');
  const now = input.nowMs, p = policy;
  const longestDuration = Math.max(p.levelHoldMs, p.missingGraceMs, p.encounterTtlMs, p.closedRetentionMs, p.candidateTtlMs,
    p.emergencyValidityMs, p.admissionAfterMs, p.resolveAfterMs, p.passAfterMs, p.reentryAfterMs, p.evidenceGapMs);
  if (now + longestDuration > Number.MAX_SAFE_INTEGER) return reject('TIME_RANGE_EXCEEDED');
  const policyKey = identity(p.version, ...policyFields.map(k => p[k]));
  if (input.reset) {
    if (input.runId === previous.runId) return reject('RESET_REQUIRES_NEW_RUN');
    const cancelAt = Math.max(now, previous.lastNowMs ?? now);
    for (const e of [...previous.encounters].sort((a, b) => compare(a.key, b.key))) for (const c of [e.normalCandidate, e.episode?.candidate]) if (c && !terminal(c)) {
      const value: AlertCandidate = { ...c, status: 'CANCELLED', updatedAtMs: cancelAt, reason: 'SIMULATION_RESET' };
      out.candidateUpdates.push(value); out.transitions.push({ encounterId: e.id, atMs: cancelAt, kind: 'CANDIDATE', from: c.status, to: 'CANCELLED', reason: 'SIMULATION_RESET' });
    }
    out.nextState = createRadarEncounterState(input.runId); return out;
  }
  if (input.runId !== previous.runId) return reject('RUN_MISMATCH');
  if (previous.policyKey !== null && previous.policyKey !== policyKey) return reject('POLICY_CHANGED_RESET_REQUIRED');
  if (previous.lastNowMs !== null && now < previous.lastNowMs) return reject('TIME_REVERSED');
  const total = input.sources.reduce((n, b) => n + Math.max(Array.isArray(b?.radar?.entities) ? b.radar.entities.length : 0,
    Array.isArray(b?.collision?.tracks) ? b.collision.tracks.length : 0), 0);
  if (input.sources.length > p.maxEntitiesPerTick || total > p.maxEntitiesPerTick || input.acknowledgements.length > p.maxEncounters * 2 || previous.encounters.length > p.maxEncounters) return reject('CAPACITY_INPUT_LIMIT');
  const entries = previous.encounters.map(copyEncounter).sort((a, b) => compare(a.key, b.key));
  const transition = (e: HazardEncounter, kind: string, from: string | null, to: string, reason: string) => out.transitions.push({ encounterId: e.id, atMs: now, kind, from, to, reason });
  const setLevel = (e: HazardEncounter, level: HazardLevel, reason: string) => { if (e.level !== level) { transition(e, 'LEVEL', e.level, level, reason); e.level = level; } };
  const setLife = (e: HazardEncounter, life: HazardEncounter['lifecycle'], reason: string) => { if (e.lifecycle !== life) { transition(e, 'LIFECYCLE', e.lifecycle, life, reason); e.lifecycle = life; } };
  const changeCandidate = (e: HazardEncounter, c: AlertCandidate, status: CandidateStatus, reason: string) => {
    if (terminal(c) || c.status === status) return;
    const old = c.status; c.status = status; c.updatedAtMs = now; c.reason = reason;
    if (status === 'DELIVERED') c.deliveryEvidence = 'consumer-ack';
    out.candidateUpdates.push({ ...c }); transition(e, 'CANDIDATE', old, status, reason);
  };
  const candidateExpiresAtMs = now + p.candidateTtlMs;
  let unrepresentableCandidateDeadline = false;
  const candidate = (e: HazardEncounter, kind: AlertCandidate['kind'], episodeId: string | null): AlertCandidate | null => {
    if (candidateExpiresAtMs <= now) {
      // Even with a positive TTL, this clock may have no representable later deadline at that increment.
      unrepresentableCandidateDeadline = true;
      return null;
    }
    const value: AlertCandidate = { id: identity(e.id, kind, ...(episodeId ? [episodeId] : [])), encounterId: e.id, episodeId, kind,
      status: 'ELIGIBLE', createdAtMs: now, expiresAtMs: candidateExpiresAtMs, updatedAtMs: now, reason: 'NEW_ELIGIBILITY', deliveryEvidence: null };
    out.candidateUpdates.push({ ...value }); transition(e, 'CANDIDATE', null, 'ELIGIBLE', 'NEW_ELIGIBILITY'); return value;
  };
  const repeated = previous.lastNowMs === now;
  if (!repeated) {
    for (const e of entries) for (const c of [e.normalCandidate, e.episode?.candidate]) {
      if (c && now >= c.expiresAtMs) changeCandidate(e, c, 'EXPIRED', 'CANDIDATE_TIMEOUT');
    }
  }
  const acknowledgements = new Map<string, Set<string>>();
  for (const ack of input.acknowledgements) {
    if (!record(ack) || typeof ack.eventId !== 'string' || typeof ack.disposition !== 'string' || !['accepted', 'delivered', 'cancelled'].includes(ack.disposition)) { out.diagnostics.push({ code: 'INVALID_ACK' }); continue; }
    const values = acknowledgements.get(ack.eventId) ?? new Set<string>(); values.add(ack.disposition); acknowledgements.set(ack.eventId, values);
  }
  for (const [id, dispositions] of [...acknowledgements].sort(([a], [b]) => compare(a, b))) {
    if (dispositions.size !== 1) { out.diagnostics.push({ code: 'ACK_CONFLICT', eventId: id }); continue; }
    let found = false;
    for (const e of entries) for (const c of [e.normalCandidate, e.episode?.candidate]) if (c?.id === id) {
      found = true;
      if (terminal(c)) { out.diagnostics.push({ code: 'ACK_TERMINAL', eventId: id }); continue; }
      const disposition = [...dispositions][0]; changeCandidate(e, c, disposition === 'accepted' ? 'PENDING' : disposition === 'delivered' ? 'DELIVERED' : 'CANCELLED', 'CONSUMER_ACK');
    }
    if (!found) out.diagnostics.push({ code: 'ACK_UNKNOWN', eventId: id });
  }
  const observed = repeated ? new Map<string, Observation>() : observations(input, out);
  const resolveEpisode = (e: HazardEncounter, reason: string) => {
    const ep = e.episode!; if (ep.phase === 'RESOLVED') return;
    transition(e, 'EPISODE', ep.phase, 'RESOLVED', reason); ep.phase = 'RESOLVED'; ep.reason = reason; ep.endedAtMs = now; ep.clearProof = null;
    changeCandidate(e, ep.candidate, 'CANCELLED', 'EPISODE_ENDED');
  };
  const updateEpisode = (e: HazardEncounter, o: Observation | undefined, trusted: boolean) => {
    if (e.episode && e.episode.phase !== 'RESOLVED' && now - e.episode.lastConfirmedAtMs >= p.emergencyValidityMs) resolveEpisode(e, 'EXPIRED_UNCONFIRMED');
    const eligible = trusted ? o!.emergency : null;
    if (eligible === true) {
      if (!e.episode || e.episode.phase === 'RESOLVED') {
        const id = identity(e.id, 'episode', now);
        const job = candidate(e, 'EMERGENCY', id);
        if (!job) return;
        e.episode = { id, phase: 'ACTIVE', startedAtMs: now, lastConfirmedAtMs: now, endedAtMs: null, evidence: 'confirmed', reason: 'COLLISION_ELIGIBLE', clearProof: null,
          candidate: job };
        transition(e, 'EPISODE', null, 'ACTIVE', 'NEW_EMERGENCY');
      } else {
        const ep = e.episode;
        if (ep.phase !== 'ACTIVE') transition(e, 'EPISODE', ep.phase, 'ACTIVE', 'COLLISION_RECONFIRMED');
        ep.phase = 'ACTIVE'; ep.lastConfirmedAtMs = now; ep.evidence = 'confirmed'; ep.reason = 'COLLISION_ELIGIBLE'; ep.clearProof = null;
      }
      if (e.lifecycle !== 'TRACKING') {
        setLife(e, 'TRACKING', 'EMERGENCY_REACTIVATION'); e.closedAtMs = null; e.farArmed = false;
        e.passedTravelledM = null; e.passedTurnId = null; e.passProof = null; e.returnProof = null; e.departureProof = null; e.admissionProof = null;
      }
    } else if (e.episode && e.episode.phase !== 'RESOLVED') {
      const ep = e.episode;
      if (ep.phase !== 'RESOLVING') transition(e, 'EPISODE', ep.phase, 'RESOLVING', eligible === false ? 'CLEAR_CONFIRMATION_PENDING' : 'EVIDENCE_UNAVAILABLE');
      ep.phase = 'RESOLVING'; ep.evidence = eligible === false ? 'clear' : o ? 'unknown' : 'missing'; ep.reason = eligible === false ? 'CLEAR_CONFIRMATION_PENDING' : 'EVIDENCE_UNAVAILABLE';
      if (eligible === false) {
        ep.clearProof = advance(ep.clearProof, now, e.lastDistanceM, e.lastTravelledM, p);
        if (ready(ep.clearProof, now, p.resolveAfterMs, p)) resolveEpisode(e, 'CONFIRMED_CLEAR');
      } else ep.clearProof = null;
    }
  };
  const process = (original: HazardEncounter, o: Observation | undefined): HazardEncounter => {
    let e = original;
    const trusted = !!o?.trusted && o.type === e.type && o.motion.travelledM >= e.lastTravelledM;
    if (o?.trusted && !trusted) out.diagnostics.push({ code: 'TYPE_OR_ODOMETER_MISMATCH', sourceId: e.sourceId, entityId: e.entityId });
    updateEpisode(e, o, trusted);
    if (trusted) {
      const r = o!.radar, m = o!.motion, distance = r.geographicDistanceM!;
      const progressing = m.movement === 'moving' && m.pathModel === 'synthetic-straight';
      e.quality = 'CONFIRMED'; e.ttcS = o!.ttcS;
      if (closed(e) && o!.emergency !== true) {
        if (progressing && distance >= p.reentryDistanceM) {
          e.departureProof = advance(e.departureProof, now, distance, m.travelledM, p);
          if (ready(e.departureProof, now, p.reentryAfterMs, p) && m.travelledM - e.departureProof.travelledM >= p.minPassTravelM) e.farArmed = true;
        } else e.departureProof = null;
        const travelled = m.travelledM - (e.passedTravelledM ?? e.lastTravelledM);
        const turned = m.turnId !== null && m.turnId !== e.passedTurnId;
        if (progressing && r.insideFov === true && r.insideDetectionRange === true && (e.farArmed || turned) && travelled >= p.minReentryTravelM) {
          e.returnProof = advance(e.returnProof, now, distance, m.travelledM, p);
          if (ready(e.returnProof, now, p.reentryAfterMs, p) && e.returnProof.distanceM - distance >= p.minApproachDistanceM) {
            transition(e, 'LIFECYCLE', e.lifecycle, 'CLOSED', 'CONFIRMED_REENTRY');
            e = newEncounter(input.runId, o!, now); e.lifecycle = 'TRACKING'; transition(e, 'LIFECYCLE', null, 'TRACKING', 'CONFIRMED_REENTRY');
          }
        } else e.returnProof = null;
      }
      if (e.lifecycle === 'NEW') {
        e.admissionProof = advance(e.admissionProof, now, distance, m.travelledM, p);
        if (ready(e.admissionProof, now, p.admissionAfterMs, p)) { setLife(e, 'TRACKING', 'STABLE_ADMISSION'); e.admissionProof = null; }
      }
      if (e.lifecycle === 'TRACKING') {
        const behind = r.insideFov === false && number(r.angularDifferenceDeg) && r.angularDifferenceDeg > 90;
        if (progressing && behind && o!.emergency !== true && (!e.episode || e.episode.phase === 'RESOLVED')) {
          e.passProof = advance(e.passProof, now, distance, m.travelledM, p);
          if (ready(e.passProof, now, p.passAfterMs, p) && distance - e.passProof.distanceM >= p.minApproachDistanceM && m.travelledM - e.passProof.travelledM >= p.minPassTravelM) {
            setLife(e, 'PASSED', 'STABLE_PASSAGE'); e.closedAtMs = now; e.passedTravelledM = m.travelledM; e.passedTurnId = m.turnId; e.passProof = null;
          }
        } else e.passProof = null;
        if (!closed(e)) {
          if (r.visualEligible) { e.lastVisualAtMs = now; e.visualEntryThresholdM = o!.visualThresholdM; }
          if (r.voiceEligible) { e.lastVoiceAtMs = now; e.voiceEntryThresholdM = o!.voiceThresholdM; }
          const inCone = r.insideFov === true && r.insideDetectionRange === true;
          const heldVoice = e.level === 'VOICE' && inCone && e.lastVoiceAtMs !== null && now - e.lastVoiceAtMs <= p.levelHoldMs && distance <= e.voiceEntryThresholdM! + p.exitMarginM;
          const heldVisual = e.level !== 'SAFE' && inCone && e.lastVisualAtMs !== null && now - e.lastVisualAtMs <= p.levelHoldMs && distance <= e.visualEntryThresholdM! + p.exitMarginM;
          setLevel(e, r.voiceEligible || heldVoice ? 'VOICE' : r.visualEligible || heldVisual ? 'VISUAL' : 'SAFE', 'RADAR_ELIGIBILITY_OR_BOUNDED_HOLD');
        }
      }
      e.lastSeenAtMs = now; e.lastDistanceM = distance; e.lastTravelledM = m.travelledM; e.lastTurnId = m.turnId; e.ttcS = o!.ttcS;
      if (closed(e)) setLevel(e, 'SAFE', 'ENCOUNTER_TERMINAL');
      if (e.level !== 'VOICE' && e.normalCandidate) changeCandidate(e, e.normalCandidate, 'CANCELLED', closed(e) ? 'ENCOUNTER_TERMINAL' : 'LEFT_VOICE_REGION');
      if (e.lifecycle === 'TRACKING' && e.level === 'VOICE' && !e.normalCandidate && (!e.episode || e.episode.phase === 'RESOLVED')) e.normalCandidate = candidate(e, 'HAZARD', null);
    } else {
      if (!o) out.diagnostics.push({ code: 'MISSING_ENTITY_EVIDENCE', sourceId: e.sourceId, entityId: e.entityId });
      e.quality = 'UNKNOWN'; e.ttcS = null; e.admissionProof = null; e.passProof = null; e.departureProof = null; e.returnProof = null;
      if (now - e.lastSeenAtMs >= p.missingGraceMs) setLevel(e, 'SAFE', 'UNCONFIRMED_HOLD_EXPIRED');
      if (!closed(e) && now - e.lastSeenAtMs >= p.encounterTtlMs) {
        setLife(e, 'EXPIRED', 'ENCOUNTER_TIMEOUT'); e.closedAtMs = now; e.passedTravelledM = e.lastTravelledM; e.passedTurnId = e.lastTurnId;
        setLevel(e, 'SAFE', 'ENCOUNTER_TIMEOUT'); out.expiredEncounters.push(e.id);
      }
    }
    return e;
  };
  if (!repeated) {
    for (let i = 0; i < entries.length; i++) entries[i] = process(entries[i], observed.get(entries[i].key));
    for (let i = entries.length - 1; i >= 0; i--) {
      const e = entries[i], pending = [e.normalCandidate, e.episode?.candidate].some(c => c && !terminal(c));
      if (closed(e) && e.closedAtMs !== null && now - Math.max(e.closedAtMs, e.lastSeenAtMs) >= p.closedRetentionMs && !pending && (!e.episode || e.episode.phase === 'RESOLVED')) {
        entries.splice(i, 1); out.removedEncounters.push(e.id); transition(e, 'CLEANUP', e.lifecycle, 'REMOVED', 'RETENTION_ENDED');
      }
    }
    const keys = new Set(entries.map(e => e.key));
    const fresh = [...observed.values()].filter(o => o.trusted && !keys.has(o.key) &&
      (o.emergency === true || o.radar.insideFov === true && o.radar.insideDetectionRange === true)).sort((a, b) =>
      rank(a.type, a.emergency === true) - rank(b.type, b.emergency === true) || optionalNumberCompare(a.ttcS, b.ttcS) ||
      a.radar.geographicDistanceM! - b.radar.geographicDistanceM! || compare(a.key, b.key));
    for (const o of fresh) {
      if (entries.length >= p.maxEncounters) {
        out.diagnostics.push({ code: 'CAPACITY_BLOCKED', sourceId: o.sourceId, entityId: o.entityId });
        out.capacitySignals.push({ sourceId: o.sourceId, entityId: o.entityId, type: o.type, emergency: o.emergency === true }); continue;
      }
      const e = newEncounter(input.runId, o, now); transition(e, 'LIFECYCLE', null, 'NEW', 'ENTITY_ADMITTED'); entries.push(process(e, o));
    }
  } else out.diagnostics.push({ code: 'CLOCK_REPEATED_ACK_ONLY' });
  if (unrepresentableCandidateDeadline) return reject('TIME_RANGE_EXCEEDED');
  for (const e of entries) {
    const ep = e.episode, unresolved = ep && ep.phase !== 'RESOLVED';
    const common = { encounterId: e.id, sourceId: e.sourceId, entityId: e.entityId, type: e.type, distanceM: e.lastDistanceM, ttcS: e.ttcS };
    if (unresolved && now < ep.lastConfirmedAtMs + p.emergencyValidityMs) {
      out.activeAlerts.push({ ...common, level: 'EMERGENCY', confirmation: ep.phase === 'ACTIVE' ? 'confirmed' : ep.evidence === 'clear' ? 'resolving' : 'unconfirmed', observedAtMs: ep.lastConfirmedAtMs, validUntilMs: ep.lastConfirmedAtMs + p.emergencyValidityMs });
      if (ep.phase === 'ACTIVE' && !terminal(ep.candidate)) out.alertCandidates.push({ ...ep.candidate });
    } else if (!closed(e) && e.level !== 'SAFE' && (e.quality === 'CONFIRMED' || now - e.lastSeenAtMs < p.missingGraceMs)) {
      out.activeAlerts.push({ ...common, level: e.level, confirmation: e.quality === 'CONFIRMED' ? 'confirmed' : 'unconfirmed', observedAtMs: e.lastSeenAtMs, validUntilMs: e.lastSeenAtMs + p.missingGraceMs });
      if (e.quality === 'CONFIRMED' && e.level === 'VOICE' && e.normalCandidate && !terminal(e.normalCandidate)) out.alertCandidates.push({ ...e.normalCandidate });
    }
  }
  out.activeAlerts.sort(alertOrder);
  const order = new Map(out.activeAlerts.map((a, i) => [a.encounterId, i]));
  out.alertCandidates.sort((a, b) => (order.get(a.encounterId) ?? 0) - (order.get(b.encounterId) ?? 0) || compare(a.id, b.id));
  out.candidateUpdates.sort((a, b) => compare(a.id, b.id)); out.transitions.sort((a, b) => compare(a.encounterId, b.encounterId));
  out.expiredEncounters.sort(compare); out.removedEncounters.sort(compare); out.diagnostics.sort((a, b) => compare(JSON.stringify(a), JSON.stringify(b)));
  out.status = out.diagnostics.some(d => d.code !== 'CLOCK_REPEATED_ACK_ONLY' && d.code !== 'ACK_TERMINAL') ? 'DEGRADED' : 'AVAILABLE';
  out.nextState = { version: ENCOUNTER_POLICY_VERSION, runId: input.runId, policyKey, lastNowMs: now, encounters: entries.sort((a, b) => compare(a.key, b.key)) };
  return out;
}
