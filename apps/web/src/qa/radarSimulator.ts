import { evaluateForwardRadar, RADAR_POLICY_VERSION, type RadarInput, type RadarEntityType } from '../services/forwardRadar';
import { evaluateCollisionRisk, COLLISION_POLICY_VERSION, type CollisionInput } from '../services/radarCollisionRisk';
import { createRadarEncounterState, transitionRadarEncounters, ENCOUNTER_POLICY_VERSION,
  type EncounterPolicy, type EncounterResult, type EncounterState, type CandidateAcknowledgement } from '../services/radarEncounter';

export const SIMULATION_LABEL = 'SIMULATION / SYNTHETIC DATA — NOT LIVE SAFETY DETECTION';
export const SIMULATION_EPOCH = 100000;
export const SIMULATION_STEP_MS = 100;
export const SCENARIOS = [
  ['urban', 'A · Urban Driving'], ['highway', 'B · Highway Driving'], ['static', 'C · Static Obstacle'],
  ['dynamic', 'D · Dynamic Object'], ['crossing', 'E · Pedestrian Crossing'], ['noise', 'F · GPS Noise'],
  ['multiple', 'G · Multiple Hazards'], ['escalation', 'H · Emergency Escalation'],
  ['disappearance', 'I · Entity Disappearance'], ['reset', 'J · Simulation Reset'],
] as const;
export type Scenario = typeof SCENARIOS[number][0];
export type Fault = 'good' | 'heading' | 'stale' | 'jitter' | 'jump';
export interface SimBody { x: number; y: number; speedKmh: number | null; headingDeg: number | null }
export interface SimEntity extends SimBody { id: string; type: RadarEntityType; present: boolean; quality: 'simulation' | 'unknown'; radiusM: number | null; missingVelocity: boolean }
export type SimAction = { type: 'start' | 'pause' | 'tick' } | { type: 'step'; ms: number } |
  { type: 'speed'; value: number | null } | { type: 'heading'; value: number | null } | { type: 'fault'; value: Fault } |
  { type: 'entity'; id: string; patch: Partial<Omit<SimEntity, 'id'>> } | { type: 'add'; entityType: RadarEntityType } |
  { type: 'remove'; id: string } | { type: 'load'; count: number } | { type: 'ack'; eventId: string; disposition: CandidateAcknowledgement['disposition'] };
export interface Simulation {
  scenario: Scenario; serial: number; nowMs: number; revision: number; running: boolean;
  ego: SimBody; entities: SimEntity[]; fault: Fault; travelledM: number; turns: number; nextEntity: number;
  radar: ReturnType<typeof evaluateForwardRadar>; collision: ReturnType<typeof evaluateCollisionRisk>;
  encounterState: EncounterState; encounter: EncounterResult;
  events: { tick: number; kind: string; detail: string }[];
  actions: SimAction[]; message: string; resetCancelled: number;
}
// Required, explicit synthetic parameters. These are not live safety defaults.
export const SIM_ENCOUNTER_POLICY: EncounterPolicy = Object.freeze({ version: ENCOUNTER_POLICY_VERSION,
  exitMarginM: 10, levelHoldMs: 1000, missingGraceMs: 500, encounterTtlMs: 5000, closedRetentionMs: 2000,
  candidateTtlMs: 2000, emergencyValidityMs: 1000, admissionAfterMs: 100, resolveAfterMs: 300,
  passAfterMs: 300, reentryAfterMs: 300, evidenceGapMs: 1000, confirmationSamples: 2,
  reentryDistanceM: 500, minReentryTravelM: 20, minPassTravelM: 5, minApproachDistanceM: 2,
  maxEncounters: 2048, maxEntitiesPerTick: 2048 });
const types: RadarEntityType[] = ['TRAFFIC_SIGN', 'ROAD_HAZARD', 'STATIC_OBSTACLE', 'DYNAMIC_OBJECT'];
const finite = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const speed = (v: unknown) => v === null || finite(v) && v >= 0 && v <= 500;
const heading = (v: unknown) => v === null || finite(v) && v >= 0 && v < 360;
const validEntity = (e: SimEntity) => typeof e.id === 'string' && e.id.length > 0 && types.includes(e.type) &&
  finite(e.x) && Math.abs(e.x) <= 4000 && finite(e.y) && Math.abs(e.y) <= 4000 && speed(e.speedKmh) && heading(e.headingDeg) &&
  typeof e.present === 'boolean' && ['simulation', 'unknown'].includes(e.quality) && typeof e.missingVelocity === 'boolean' &&
  (e.radiusM === null || finite(e.radiusM) && e.radiusM > 0 && e.radiusM <= 20);
const entity = (id: string, type: RadarEntityType, x: number, y = 0, speedKmh = 0, headingDeg = 90): SimEntity =>
  ({ id, type, x, y, speedKmh, headingDeg, present: true, quality: 'simulation', radiusM: 1, missingVelocity: false });
function scene(scenario: Scenario) {
  const ego: SimBody = { x: 0, y: 0, speedKmh: scenario === 'highway' ? 100 : scenario === 'crossing' ? 36 : 35, headingDeg: 90 };
  let entities: SimEntity[];
  switch (scenario) {
    case 'urban': entities = [entity('hazard', 'ROAD_HAZARD', 75), entity('outside', 'ROAD_HAZARD', 70, 35), entity('sign', 'TRAFFIC_SIGN', 60)]; break;
    case 'highway': entities = [entity('hazard', 'ROAD_HAZARD', 400), entity('outside', 'ROAD_HAZARD', 400, 80)]; break;
    case 'dynamic': entities = [entity('dynamic', 'DYNAMIC_OBJECT', 25, 0, 35)]; break;
    case 'crossing': entities = [entity('crossing', 'DYNAMIC_OBJECT', 20, -10, 18, 0)]; break;
    case 'multiple': entities = [entity('road', 'ROAD_HAZARD', 45), entity('static', 'STATIC_OBSTACLE', 20), entity('dynamic', 'DYNAMIC_OBJECT', 60, 0, 50)]; break;
    case 'escalation': entities = [entity('static', 'STATIC_OBSTACLE', 90)]; break;
    case 'disappearance': entities = [entity('hazard', 'ROAD_HAZARD', 45)]; break;
    case 'reset': entities = [entity('static', 'STATIC_OBSTACLE', 20), entity('road', 'ROAD_HAZARD', 45)]; break;
    default: entities = [entity('static', 'STATIC_OBSTACLE', 60)];
  }
  return { ego, entities };
}
/** Independent synthetic fixture projection; actual geographic/risk calculations remain in the cores. */
export function simulationPosition(x: number, y: number) {
  const d = Math.hypot(x, y) / 6371000, b = Math.atan2(x, y);
  return { latitude: Math.asin(Math.sin(d) * Math.cos(b)) * 180 / Math.PI,
    longitude: Math.atan2(Math.sin(b) * Math.sin(d), Math.cos(d)) * 180 / Math.PI };
}
export function simulationInputs(s: Pick<Simulation, 'nowMs' | 'revision' | 'ego' | 'entities' | 'fault'>): { radar: RadarInput; collision: CollisionInput } {
  const stamp = s.nowMs - (s.fault === 'stale' ? 1500 : 0), accuracy = s.fault === 'jitter' ? 8 : 0.1;
  const offset = s.fault === 'jump' ? 300 : s.fault === 'jitter' ? (s.revision % 2 ? 2 : -2) : 0;
  const degrees = s.fault === 'heading' ? null : s.ego.headingDeg;
  const h = { degrees, source: 'simulation' as const, quality: degrees === null ? 'unavailable' as const : 'simulation' as const, timestamp: stamp };
  const position = simulationPosition(s.ego.x + offset, s.ego.y);
  const body = { source: 'simulation' as const, quality: 'simulation' as const, positionAccuracyM: accuracy,
    surface: 'synthetic-common-surface' as const, surfaceId: 'rdr04-synthetic-plane', geometry: { radiusM: 1, source: 'simulation' as const, quality: 'simulation' as const } };
  const visible = s.entities.filter(e => e.present);
  const radar: RadarInput = { scope: 'simulation', nowMs: s.nowMs,
    policy: { version: RADAR_POLICY_VERSION, detectionRangeM: 1000, maxSpeedKmh: 500, maxPositionAccuracyM: 1, maxSampleAgeMs: 1000, maxEntityAgeMs: 1000, maxFutureSkewMs: 0 },
    vehicle: { position, timestamp: stamp, speedKmh: s.ego.speedKmh, heading: h, positionQuality: { source: 'simulation', status: 'simulation', accuracyM: accuracy } },
    entities: visible.map(e => ({ id: e.id, type: e.type, position: simulationPosition(e.x, e.y), source: 'simulation', observedAt: s.nowMs, quality: e.quality })) };
  const collision: CollisionInput = { scope: 'simulation', nowMs: s.nowMs,
    policy: { version: COLLISION_POLICY_VERSION, predictionHorizonS: 10, maxEgoAgeMs: 1000, maxEntityAgeMs: 1000, allowedTimestampSkewMs: 0,
      maxPositionAccuracyM: 1, maxSpeedMps: 150, maxModelRangeM: 1000, maxAbsLatitudeDeg: 80, maxPlanarityErrorM: 5 },
    ego: { ...body, position, timestamp: stamp, motion: { kind: 'velocity', validity: 'valid', timestamp: stamp, speedMps: s.ego.speedKmh === null ? null : s.ego.speedKmh / 3.6, heading: h } },
    tracks: visible.map(e => ({ ...body, id: e.id, type: e.type, position: simulationPosition(e.x, e.y), observedAt: s.nowMs, quality: e.quality,
      geometry: e.radiusM === null ? null : { radiusM: e.radiusM, source: 'simulation', quality: 'simulation' },
      motion: e.type === 'STATIC_OBSTACLE' ? { kind: 'confirmed-static', timestamp: s.nowMs, validity: 'valid' } : e.type !== 'DYNAMIC_OBJECT' || e.missingVelocity ? null :
        { kind: 'velocity', timestamp: s.nowMs, validity: 'valid', speedMps: e.speedKmh === null ? null : e.speedKmh / 3.6,
          heading: { degrees: e.headingDeg, timestamp: s.nowMs, source: 'simulation', quality: e.headingDeg === null ? 'unavailable' : 'simulation' } } })) };
  return { radar, collision };
}
export function evaluateSimulation(s: Simulation, acknowledgements: readonly CandidateAcknowledgement[] = []): Simulation {
  const inputs = simulationInputs(s), radar = evaluateForwardRadar(inputs.radar), collision = evaluateCollisionRisk(inputs.collision);
  const encounter = transitionRadarEncounters(s.encounterState, { scope: 'simulation', runId: s.encounterState.runId, nowMs: s.nowMs,
    sources: [{ scope: 'simulation', sourceId: 'rdr04-fixture', radar, collision,
      motion: { timestamp: s.nowMs, quality: s.fault === 'good' ? 'simulation' : 'unknown', movement: s.ego.speedKmh === null ? 'unknown' : s.ego.speedKmh === 0 ? 'stopped' : 'moving',
        positionJump: s.fault === 'jump', travelledM: s.travelledM, turnId: s.turns ? 'synthetic-turn-' + s.turns : null, pathModel: s.turns ? 'unknown' : 'synthetic-straight' } }],
    acknowledgements }, SIM_ENCOUNTER_POLICY);
  const events = [...s.events, ...encounter.transitions.map(t => ({ tick: s.nowMs, kind: t.kind, detail: `${t.encounterId} ${t.from ?? '∅'} → ${t.to} · ${t.reason}` })),
    ...encounter.diagnostics.map(d => ({ tick: s.nowMs, kind: 'DIAGNOSTIC', detail: JSON.stringify(d) })),
    ...encounter.capacitySignals.map(c => ({ tick: s.nowMs, kind: 'CAPACITY', detail: JSON.stringify(c) }))].slice(-200);
  return { ...s, radar, collision, encounter, encounterState: encounter.nextState ?? s.encounterState, events };
}
export function createSimulation(scenario: Scenario = 'urban', serial = 0): Simulation {
  if (!SCENARIOS.some(([id]) => id === scenario) || !Number.isSafeInteger(serial) || serial < 0) throw Error('Invalid simulation seed');
  const seed = scene(scenario), encounterState = createRadarEncounterState('rdr04-run-' + serial);
  const empty = { ...seed, scenario, serial, nowMs: SIMULATION_EPOCH, revision: 0, running: false, fault: 'good' as const,
    travelledM: 0, turns: 0, nextEntity: 1, events: [], actions: [], message: '', resetCancelled: 0, encounterState };
  // Initial inputs are evaluated synchronously; no empty or mixed-version result is exposed.
  const inputs = simulationInputs(empty);
  const radar = evaluateForwardRadar(inputs.radar), collision = evaluateCollisionRisk(inputs.collision);
  const encounter = transitionRadarEncounters(encounterState, { scope: 'simulation', runId: encounterState.runId, nowMs: empty.nowMs, sources: [], acknowledgements: [] }, SIM_ENCOUNTER_POLICY);
  return evaluateSimulation({ ...empty, radar, collision, encounter });
}
function moved(b: SimBody, ms: number): SimBody {
  if (b.speedKmh === null || b.headingDeg === null) return { ...b };
  const d = b.speedKmh / 3.6 * ms / 1000, r = b.headingDeg * Math.PI / 180;
  return { ...b, x: b.x + Math.sin(r) * d, y: b.y + Math.cos(r) * d };
}
/** UI timer only requests fixed tick actions. All logical time and motion are explicit. */
export function simulationAction(previous: Simulation, action: SimAction, record = true): Simulation {
  if (!action || typeof action !== 'object') return { ...previous, message: 'INVALID_ACTION' };
  if (record && previous.actions.length >= 2000) return { ...previous, running: false, message: 'RECORDING_CAPACITY — reset before continuing; replay record is complete up to this limit.' };
  if (action.type === 'tick' && !previous.running) return previous;
  let s = { ...previous, ego: { ...previous.ego }, entities: previous.entities.map(e => ({ ...e })), message: '' };
  const reject = () => ({ ...previous, running: false, message: 'INVALID_ACTION — input unchanged' });
  let ms = 0, acknowledgements: CandidateAcknowledgement[] = [];
  switch (action.type) {
    case 'start': s.running = true; break;
    case 'pause': s.running = false; break;
    case 'tick': ms = SIMULATION_STEP_MS; break;
    case 'step': if (!finite(action.ms) || action.ms < 1 || action.ms > 1000) return reject(); ms = action.ms; break;
    case 'speed': if (!speed(action.value)) return reject(); s.ego.speedKmh = action.value; break;
    case 'heading': if (!heading(action.value)) return reject(); if (s.ego.headingDeg !== action.value) s.turns++; s.ego.headingDeg = action.value; break;
    case 'fault': if (!['good', 'heading', 'stale', 'jitter', 'jump'].includes(action.value)) return reject(); s.fault = action.value; break;
    case 'entity': { const i = s.entities.findIndex(e => e.id === action.id); if (i < 0) return reject();
      const keys = ['type', 'x', 'y', 'speedKmh', 'headingDeg', 'present', 'quality', 'radiusM', 'missingVelocity'];
      if (!action.patch || Object.keys(action.patch).some(k => !keys.includes(k))) return reject();
      const e = { ...s.entities[i], ...action.patch }; if (!validEntity(e)) return reject(); s.entities[i] = e; break; }
    case 'add': if (!types.includes(action.entityType) || s.entities.length >= 1000) return reject();
      s.entities.push(entity('added-' + s.nextEntity++, action.entityType, s.ego.x + 75, s.ego.y)); break;
    case 'remove': if (!s.entities.some(e => e.id === action.id)) return reject(); s.entities = s.entities.filter(e => e.id !== action.id); break;
    case 'load': if (![10, 100, 500, 1000].includes(action.count)) return reject();
      s.entities = Array.from({ length: action.count }, (_, i) => entity('load-' + String(i).padStart(4, '0'),
        i % 4 === 0 ? 'DYNAMIC_OBJECT' : 'ROAD_HAZARD', s.ego.x + 45 + i % 500, s.ego.y + (i % 9 - 4) * 3, i % 4 === 0 ? 50 : 0)); break;
    case 'ack': if (typeof action.eventId !== 'string' || !['accepted', 'delivered', 'cancelled'].includes(action.disposition)) return reject();
      acknowledgements = [{ eventId: action.eventId, disposition: action.disposition }]; break;
    default: return reject();
  }
  if (ms > 0) {
    s.ego = moved(s.ego, ms); if (s.ego.headingDeg !== null && s.ego.speedKmh !== null) s.travelledM += s.ego.speedKmh / 3.6 * ms / 1000;
    s.entities = s.entities.map(e => e.present && e.type === 'DYNAMIC_OBJECT' && !e.missingVelocity ? { ...e, ...moved(e, ms) } : e);
    s.nowMs += ms; s.revision++; s = evaluateSimulation(s);
  } else if (!['start', 'pause'].includes(action.type)) {
    // Explicit manual edit evaluates a new sample without claiming travelled distance.
    s.running = false; s.nowMs += acknowledgements.length ? 0 : SIMULATION_STEP_MS; s.revision++;
    s = evaluateSimulation(s, acknowledgements);
  }
  if (record) s.actions = [...previous.actions, structuredClone(action)];
  return s;
}
export function resetSimulation(s: Simulation, scenario: Scenario = s.scenario): Simulation {
  const serial = s.serial + 1;
  const reset = transitionRadarEncounters(s.encounterState, { scope: 'simulation', runId: 'rdr04-run-' + serial, nowMs: SIMULATION_EPOCH,
    reset: true, sources: [], acknowledgements: [] }, SIM_ENCOUNTER_POLICY);
  return { ...createSimulation(scenario, serial), resetCancelled: reset.candidateUpdates.length };
}
export function replaySimulation(s: Simulation): Simulation {
  let replay = createSimulation(s.scenario, s.serial);
  for (const action of s.actions) replay = simulationAction(replay, action, false);
  return { ...replay, actions: structuredClone(s.actions), running: false, message: 'REPLAY_COMPLETE — same seed and recorded actions; no audio dispatch.' };
}
/** Logical view deliberately excludes UI messages/record buffer, not any Core output or event. */
export function simulationLogical(s: Simulation) {
  return { nowMs: s.nowMs, revision: s.revision, ego: s.ego, entities: s.entities, travelledM: s.travelledM,
    radar: s.radar, collision: s.collision, encounter: s.encounter, encounterState: s.encounterState, events: s.events };
}
export function simulationScale(s: Simulation, count: number): Simulation {
  if (![10, 100, 500, 1000].includes(count)) throw Error('Unsupported synthetic load');
  return simulationAction(s, { type: 'load', count });
}
