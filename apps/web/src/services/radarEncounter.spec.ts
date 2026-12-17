import { describe, expect, it, vi } from 'vitest';
import * as radar from './forwardRadar';
import * as collision from './radarCollisionRisk';
import { createRadarEncounterState, transitionRadarEncounters, ENCOUNTER_POLICY_VERSION,
  type EncounterInput, type EncounterPolicy, type EncounterResult, type EncounterSourceBatch, type EncounterState } from './radarEncounter';

const epoch = 100_000;
const policy: EncounterPolicy = { version: ENCOUNTER_POLICY_VERSION, exitMarginM: 10, levelHoldMs: 1000, missingGraceMs: 500,
  encounterTtlMs: 5000, closedRetentionMs: 2000, candidateTtlMs: 2000, emergencyValidityMs: 1000,
  admissionAfterMs: 100, resolveAfterMs: 300, passAfterMs: 300, reentryAfterMs: 300, evidenceGapMs: 1000,
  confirmationSamples: 2, reentryDistanceM: 500, minReentryTravelM: 20, minPassTravelM: 5,
  minApproachDistanceM: 2, maxEncounters: 2048, maxEntitiesPerTick: 2048 };
interface Item { id: string; distance: number; type?: radar.RadarEntityType; bearing?: number; objectSpeedMps?: number; objectHeadingDeg?: number }
interface Options { sourceId?: string; speedKmh?: number; travelledM?: number; movement?: 'moving' | 'stopped'; turnId?: string | null; jump?: boolean; unknownCollision?: boolean; unavailableRadar?: boolean }
const item = (distance = 49, id = 'A', type: radar.RadarEntityType = 'ROAD_HAZARD', bearing = 90): Item => ({ id, distance, type, bearing });
const geometry = { radiusM: 1, source: 'simulation' as const, quality: 'simulation' as const };
// Independent spherical destination fixture; existing cores compute all actual geometry/eligibility.
function position(distance: number, bearing: number) {
  const angle = distance / 6371000, b = bearing * Math.PI / 180;
  return { latitude: Math.asin(Math.sin(angle) * Math.cos(b)) * 180 / Math.PI,
    longitude: Math.atan2(Math.sin(b) * Math.sin(angle), Math.cos(angle)) * 180 / Math.PI };
}
function batch(offset: number, items: readonly Item[] = [item()], options: Options = {}): EncounterSourceBatch {
  const now = epoch + offset, speed = options.speedKmh ?? 35;
  const heading: radar.RadarHeading = { degrees: 90, timestamp: now, source: 'simulation', quality: 'simulation' };
  const entities: radar.RadarEntity[] = items.map(e => ({ id: e.id, type: e.type ?? 'ROAD_HAZARD', position: position(e.distance, e.bearing ?? 90), observedAt: now, source: 'simulation', quality: 'simulation' }));
  const rr = radar.evaluateForwardRadar({ scope: 'simulation', nowMs: now, entities,
    policy: { version: radar.RADAR_POLICY_VERSION, detectionRangeM: 2000, maxSpeedKmh: 500, maxPositionAccuracyM: 1, maxSampleAgeMs: 1000, maxEntityAgeMs: 1000, maxFutureSkewMs: 0 },
    vehicle: { position: { latitude: 0, longitude: 0 }, timestamp: now, speedKmh: speed, heading, positionQuality: { source: 'simulation', status: 'simulation', accuracyM: 0.1 } } });
  const body = { source: 'simulation' as const, quality: 'simulation' as const, positionAccuracyM: 0.1, geometry,
    surface: 'synthetic-common-surface' as const, surfaceId: 'fixture-road' };
  const cc = collision.evaluateCollisionRisk({ scope: 'simulation', nowMs: now,
    policy: { version: collision.COLLISION_POLICY_VERSION, predictionHorizonS: 10, maxEgoAgeMs: 1000, maxEntityAgeMs: 1000, allowedTimestampSkewMs: 0,
      maxPositionAccuracyM: 1, maxSpeedMps: 150, maxModelRangeM: 1000, maxAbsLatitudeDeg: 80, maxPlanarityErrorM: 1 },
    ego: { ...body, position: { latitude: 0, longitude: 0 }, timestamp: now, motion: { kind: 'velocity', timestamp: now, validity: 'valid', speedMps: speed / 3.6, heading } },
    tracks: entities.map((e, i) => ({ ...body, id: e.id, type: e.type, position: e.position, observedAt: now,
      motion: e.type === 'DYNAMIC_OBJECT' ? { kind: 'velocity', validity: 'valid', timestamp: now, speedMps: items[i].objectSpeedMps ?? 0,
        heading: { ...heading, degrees: items[i].objectHeadingDeg ?? 90 } } : { kind: 'confirmed-static', validity: 'valid', timestamp: now } })) });
  if (options.unavailableRadar) { rr.status = 'UNAVAILABLE'; rr.inputValidation = { valid: false, issues: [{ code: 'STALE_POSITION', severity: 'insufficient' }] }; }
  if (options.unknownCollision) for (const c of cc.tracks) { c.ttc = { status: 'UNKNOWN', seconds: null, reason: 'MISSING_MOTION' }; c.risk = 'UNKNOWN'; c.emergencyEligible = false; }
  return { sourceId: options.sourceId ?? 'fixture-one', scope: 'simulation', radar: rr, collision: cc,
    motion: { timestamp: now, quality: 'simulation', movement: options.movement ?? 'moving', positionJump: options.jump ?? false,
      travelledM: options.travelledM ?? 1000 + offset / 1000 * 10, turnId: options.turnId ?? null, pathModel: 'synthetic-straight' } };
}
function frame(state: EncounterState, offset: number, sources: readonly EncounterSourceBatch[] = [batch(offset)]): EncounterInput {
  return { scope: 'simulation', runId: state.runId, nowMs: epoch + offset, sources, acknowledgements: [] };
}
function step(state: EncounterState, offset: number, items: readonly Item[] = [item()], options: Options = {}, p = policy): EncounterResult {
  return transitionRadarEncounters(state, frame(state, offset, [batch(offset, items, options)]), p);
}
function seed(items: readonly Item[] = [item()], options: Options = {}, p = policy): EncounterResult {
  const first = step(createRadarEncounterState('run-one'), 0, items, options, p);
  return step(first.nextState!, 100, items, options, p);
}
const encounter = (r: EncounterResult, id = 'A') => r.nextState!.encounters.find(e => e.entityId === id)!;
const countStarts = (r: EncounterResult) => r.transitions.filter(t => t.reason === 'NEW_EMERGENCY').length;
function passed(): EncounterResult {
  const initial = seed();
  const behind = step(initial.nextState!, 200, [item(10, 'A', 'ROAD_HAZARD', 270)], { travelledM: 1010 });
  return step(behind.nextState!, 500, [item(20, 'A', 'ROAD_HAZARD', 270)], { travelledM: 1020 });
}

describe('A: stable source/encounter identity and admission', () => {
  it('NEW requires distinct stable samples, then direct VOICE without a VISUAL prerequisite', () => {
    const a = step(createRadarEncounterState('run-one'), 0); expect(encounter(a).lifecycle).toBe('NEW'); expect(a.alertCandidates).toEqual([]);
    const b = step(a.nextState!, 100); expect(encounter(b)).toMatchObject({ lifecycle: 'TRACKING', level: 'VOICE' });
    expect(encounter(b).id).toBe(encounter(a).id); expect(b.alertCandidates[0].status).toBe('ELIGIBLE');
    expect(b.transitions.some(t => t.kind === 'LEVEL' && t.from === 'SAFE' && t.to === 'VOICE')).toBe(true);
  });
  it('same entity across100 ticks keeps one identity and one new normal candidate', () => {
    let r = seed(), created = r.candidateUpdates.filter(c => c.status === 'ELIGIBLE').length;
    const id = encounter(r).id, event = r.alertCandidates[0].id;
    for (let t = 101; t < 201; t++) { r = step(r.nextState!, t); created += r.candidateUpdates.filter(c => c.status === 'ELIGIBLE').length; expect(encounter(r).id).toBe(id); expect(r.alertCandidates[0].id).toBe(event); }
    expect(created).toBe(1);
  });
  it('two entities and two namespaces with the same ID never share an encounter/job', () => {
    const s = createRadarEncounterState('run-one'), sources = [batch(0, [item(), item(45, 'B')]), batch(0, [item()], { sourceId: 'fixture-two' })];
    const a = transitionRadarEncounters(s, frame(s, 0, sources), policy);
    const b = transitionRadarEncounters(a.nextState!, frame(a.nextState!, 100, [batch(100, [item(), item(45, 'B')]), batch(100, [item()], { sourceId: 'fixture-two' })]), policy);
    expect(b.nextState!.encounters).toHaveLength(3); expect(new Set(b.alertCandidates.map(c => c.id)).size).toBe(3);
  });
  it('JSON tuple identity avoids ambiguous delimiter namespaces', () => {
    const s = createRadarEncounterState('run-one');
    const sources = [batch(0, [item(49, 'b:c')], { sourceId: 'a' }), batch(0, [item(49, 'c')], { sourceId: 'a:b' })];
    expect(new Set(transitionRadarEncounters(s, frame(s, 0, sources), policy).nextState!.encounters.map(e => e.id)).size).toBe(2);
  });
  it.each(['duplicate-entity', 'duplicate-source', 'missing-metadata'] as const)('rejects%s without resetting another good namespace', kind => {
    const s = createRadarEncounterState('run-one'), bad = batch(0);
    if (kind === 'duplicate-entity') bad.radar.entities.push({ ...bad.radar.entities[0] });
    if (kind === 'missing-metadata') bad.radar.entities[0].entityId = '';
    const sources = [bad, ...(kind === 'duplicate-source' ? [bad] : []), batch(0, [item(49, 'good')], { sourceId: 'good-source' })];
    const r = transitionRadarEncounters(s, frame(s, 0, sources), policy);
    expect(r.nextState!.encounters.map(e => e.entityId)).toEqual(['good']); expect(r.status).toBe('DEGRADED');
  });
  it('TRAFFIC_SIGN cannot produce a hazard encounter or candidate', () => {
    const r = seed([item(10, 'sign', 'TRAFFIC_SIGN')]); expect(r.nextState!.encounters).toEqual([]); expect(r.alertCandidates).toEqual([]);
  });
});

describe('B: raw Radar entry and bounded exit hysteresis', () => {
  it('SAFE->VISUAL->VOICE->VISUAL->SAFE retains lifecycle/identity', () => {
    let r = seed([item(200)]); const id = encounter(r).id; expect(encounter(r).level).toBe('SAFE');
    r = step(r.nextState!, 200, [item(100)]); expect(encounter(r).level).toBe('VISUAL');
    r = step(r.nextState!, 300, [item(49)]); expect(encounter(r).level).toBe('VOICE');
    r = step(r.nextState!, 400, [item(61)]); expect(encounter(r).level).toBe('VISUAL'); expect(encounter(r).normalCandidate!.status).toBe('CANCELLED');
    r = step(r.nextState!, 500, [item(111)]); expect(encounter(r)).toMatchObject({ id, lifecycle: 'TRACKING', level: 'SAFE' });
  });
  it('entry50 is unchanged:51 does not enter VOICE,49 does,51 then holds without another event', () => {
    let r = seed([item(51)]); expect(encounter(r).level).toBe('VISUAL'); expect(r.alertCandidates).toEqual([]);
    r = step(r.nextState!, 200, [item(49)]); const event = r.alertCandidates[0].id;
    r = step(r.nextState!, 300, [item(51)]); expect(encounter(r).level).toBe('VOICE'); expect(r.alertCandidates[0].id).toBe(event); expect(r.candidateUpdates).toEqual([]);
  });
  it('hysteresis expires; distance does not hold an alert forever', () => {
    let r = seed(); r = step(r.nextState!, 1101, [item(51)]); expect(encounter(r).level).toBe('VISUAL');
    r = step(r.nextState!, 1200, [item(101)]); expect(encounter(r).level).toBe('VISUAL');
    r = step(r.nextState!, 2202, [item(101)]); expect(encounter(r).level).toBe('SAFE');
  });
  it.each([120, 270])('outside FOV at bearing%s removes forward alerts without single-sample PASSED', bearing => {
    const r = step(seed().nextState!, 200, [item(49, 'A', 'ROAD_HAZARD', bearing)]);
    expect(encounter(r)).toMatchObject({ level: 'SAFE', lifecycle: 'TRACKING' }); expect(r.activeAlerts).toEqual([]);
  });
  it('outside detection range does not retain Voice despite a large exit margin', () => {
    const p = { ...policy, exitMarginM: 3000 };
    const r = step(seed([item()], {}, p).nextState!, 200, [item(2001)], {}, p);
    expect(encounter(r).level).toBe('SAFE'); expect(r.alertCandidates).toEqual([]);
  });
});

describe('C: at-most-once outbox, acknowledgement and speed-boundary stability', () => {
  it('stopped at49m stays one pending identity, never pretends to have delivered audio', () => {
    const options: Options = { movement: 'stopped', speedKmh: 0, travelledM: 1000 };
    let r = seed([item()], options); const id = r.alertCandidates[0].id;
    for (let t = 200; t <= 1000; t += 100) { r = step(r.nextState!, t, [item()], options); expect(r.alertCandidates[0]).toMatchObject({ id, status: 'ELIGIBLE', deliveryEvidence: null }); expect(r.candidateUpdates).toEqual([]); }
  });
  it('accept/deliver ACK transitions PENDING then DELIVERED and never reissues', () => {
    let r = seed(); const eventId = r.alertCandidates[0].id;
    const ack = (offset: number, disposition: 'accepted' | 'delivered') => transitionRadarEncounters(r.nextState!, { ...frame(r.nextState!, offset, [batch(offset)]), acknowledgements: [{ eventId, disposition }] }, policy);
    r = ack(200, 'accepted'); expect(r.alertCandidates[0].status).toBe('PENDING');
    r = ack(300, 'delivered'); expect(encounter(r).normalCandidate).toMatchObject({ status: 'DELIVERED', deliveryEvidence: 'consumer-ack' }); expect(r.alertCandidates).toEqual([]);
    for (let t = 400; t < 1000; t += 100) { r = step(r.nextState!, t); expect(r.alertCandidates).toEqual([]); expect(r.candidateUpdates).toEqual([]); }
  });
  it.each(['cancelled', 'conflicting', 'foreign', 'expired'] as const)('ACK%s cannot revive or misdeliver an event', kind => {
    let r = seed(); const eventId = r.alertCandidates[0].id, offset = kind === 'expired' ? 2100 : 200;
    const acknowledgements: EncounterInput['acknowledgements'] = kind === 'conflicting' ? [{ eventId, disposition: 'accepted' }, { eventId, disposition: 'delivered' }] :
      [{ eventId: kind === 'foreign' ? 'other-event' : eventId, disposition: kind === 'cancelled' ? 'cancelled' : 'delivered' }];
    r = transitionRadarEncounters(r.nextState!, { ...frame(r.nextState!, offset, [batch(offset)]), acknowledgements }, policy);
    expect(encounter(r).normalCandidate!.status).toBe(kind === 'cancelled' ? 'CANCELLED' : kind === 'expired' ? 'EXPIRED' : 'ELIGIBLE');
    expect(encounter(r).normalCandidate!.deliveryEvidence).toBeNull();
  });
  it('candidate expires exactly at its deadline and is not recreated in the same encounter', () => {
    let r = seed(); r = step(r.nextState!, 2099); expect(r.alertCandidates).toHaveLength(1);
    r = step(r.nextState!, 2100); expect(encounter(r).normalCandidate!.status).toBe('EXPIRED'); expect(r.alertCandidates).toEqual([]);
    r = step(r.nextState!, 3000); expect(r.candidateUpdates).toEqual([]);
  });
  it.each([[39.99, 40], [59.99, 60], [79.99, 80.01]])('speed oscillation%s/%s never resets identity or duplicates a job', (low, high) => {
    let r = seed([item()], { speedKmh: low }); const id = encounter(r).id, event = r.alertCandidates[0].id;
    for (let t = 200; t <= 1000; t += 100) { r = step(r.nextState!, t, [item()], { speedKmh: t % 200 ? high : low }); expect(encounter(r).id).toBe(id); expect(r.alertCandidates[0].id).toBe(event); expect(r.candidateUpdates).toEqual([]); }
  });
  it.each([[39.99, 40, 70], [59.99, 60, 110], [80, 80.01, 170]])('actual Voice eligibility crossing%s/%s at%sm escalates immediately and holds without another job', (low, high, distance) => {
    let r = seed([item(distance)], { speedKmh: low }); expect(encounter(r).level).toBe('VISUAL'); expect(r.alertCandidates).toEqual([]);
    r = step(r.nextState!, 200, [item(distance)], { speedKmh: high }); const id = r.alertCandidates[0].id; expect(encounter(r).level).toBe('VOICE');
    r = step(r.nextState!, 300, [item(distance)], { speedKmh: low }); expect(encounter(r).level).toBe('VOICE'); expect(r.alertCandidates[0].id).toBe(id);
    r = step(r.nextState!, 400, [item(distance)], { speedKmh: high }); expect(r.alertCandidates[0].id).toBe(id); expect(r.candidateUpdates).toEqual([]);
  });
  it('temporary missing/unknown tick suppresses dispatch, then pending job returns unchanged', () => {
    let r = seed(); const id = encounter(r).id, event = r.alertCandidates[0].id;
    r = transitionRadarEncounters(r.nextState!, frame(r.nextState!, 200, []), policy);
    expect(encounter(r)).toMatchObject({ id, quality: 'UNKNOWN' }); expect(r.alertCandidates).toEqual([]); expect(r.activeAlerts[0].confirmation).toBe('unconfirmed');
    r = step(r.nextState!, 300); expect(r.alertCandidates[0].id).toBe(event); expect(r.candidateUpdates).toEqual([]);
  });
});

describe('D: immediate Emergency, episodes and honest uncertainty', () => {
  const obstacle = (distance = 12) => item(distance, 'A', 'STATIC_OBSTACLE');
  it('Emergency bypasses normal admission immediately and reuses one episode across ticks', () => {
    let r = step(createRadarEncounterState('run-one'), 0, [obstacle()]);
    const id = encounter(r).episode!.id, candidate = r.alertCandidates[0].id;
    expect(countStarts(r)).toBe(1); expect(encounter(r).lifecycle).toBe('TRACKING'); expect(r.activeAlerts[0].level).toBe('EMERGENCY');
    expect(encounter(r).normalCandidate).toBeNull();
    for (let t = 100; t <= 900; t += 100) { r = step(r.nextState!, t, [obstacle()]); expect(encounter(r).episode!.id).toBe(id); expect(r.alertCandidates[0].id).toBe(candidate); expect(countStarts(r)).toBe(0); }
  });
  it('known clear needs sustained proof; after resolution new emergency is never blocked by normal dedup', () => {
    let r = step(createRadarEncounterState('run-one'), 0, [obstacle()]); const firstEpisode = encounter(r).episode!.id;
    r = step(r.nextState!, 100, [obstacle(80)]); expect(encounter(r).episode).toMatchObject({ phase: 'RESOLVING', evidence: 'clear' });
    expect(r.activeAlerts[0].confirmation).toBe('resolving'); expect(r.alertCandidates).toEqual([]);
    r = step(r.nextState!, 400, [obstacle(80)]); expect(encounter(r).episode).toMatchObject({ phase: 'RESOLVED', reason: 'CONFIRMED_CLEAR' });
    r = step(r.nextState!, 500, [obstacle()]); expect(encounter(r).episode!.id).not.toBe(firstEpisode); expect(countStarts(r)).toBe(1);
  });
  it('temporary unknown is not SAFE; reconfirmation resumes the same episode/job', () => {
    let r = step(createRadarEncounterState('run-one'), 0, [obstacle()]); const ep = encounter(r).episode!.id, id = r.alertCandidates[0].id;
    r = step(r.nextState!, 100, [obstacle()], { unknownCollision: true });
    expect(encounter(r).episode).toMatchObject({ id: ep, phase: 'RESOLVING', evidence: 'unknown', clearProof: null });
    expect(r.activeAlerts[0].confirmation).toBe('unconfirmed'); expect(r.alertCandidates).toEqual([]);
    r = step(r.nextState!, 200, [obstacle()]); expect(encounter(r).episode!.id).toBe(ep); expect(r.alertCandidates[0].id).toBe(id); expect(countStarts(r)).toBe(0);
  });
  it('UNKNOWN interrupts clear proof and expires without claiming confirmed safety', () => {
    let r = step(createRadarEncounterState('run-one'), 0, [obstacle()]);
    r = step(r.nextState!, 100, [obstacle(80)]);
    r = step(r.nextState!, 200, [obstacle()], { unknownCollision: true });
    r = step(r.nextState!, 400, [obstacle(80)]); expect(encounter(r).episode!.phase).toBe('RESOLVING');
    r = step(r.nextState!, 500, [obstacle()], { unknownCollision: true });
    r = step(r.nextState!, 1000, [obstacle()], { unknownCollision: true });
    expect(encounter(r).episode).toMatchObject({ phase: 'RESOLVED', reason: 'EXPIRED_UNCONFIRMED' }); expect(r.activeAlerts).toEqual([]);
  });
  it('missing source has a distinct reason and finite expiry', () => {
    let r = step(createRadarEncounterState('run-one'), 0, [obstacle()]);
    r = transitionRadarEncounters(r.nextState!, frame(r.nextState!, 100, []), policy);
    expect(encounter(r).episode!.evidence).toBe('missing');
    r = transitionRadarEncounters(r.nextState!, frame(r.nextState!, 1000, []), policy);
    expect(encounter(r).episode!.reason).toBe('EXPIRED_UNCONFIRMED'); expect(r.alertCandidates).toEqual([]);
  });
  it('a long evaluation gap closes an expired episode before a fresh eligible one', () => {
    const a = step(createRadarEncounterState('run-one'), 0, [obstacle()]);
    const b = step(a.nextState!, 1000, [obstacle()]);
    expect(encounter(b).episode!.id).not.toBe(encounter(a).episode!.id); expect(countStarts(b)).toBe(1);
    expect(b.transitions.some(t => t.reason === 'EXPIRED_UNCONFIRMED')).toBe(true);
  });
  it('two independent emergencies coexist; tie ordering uses actual TTC then distance', () => {
    const r = step(createRadarEncounterState('run-one'), 0, [obstacle(), item(8, 'B', 'DYNAMIC_OBJECT')]);
    expect(r.nextState!.encounters).toHaveLength(2); expect(r.activeAlerts.map(a => a.entityId)).toEqual(['B', 'A']);
    expect(r.alertCandidates.every(c => c.kind === 'EMERGENCY')).toBe(true);
  });
  it('ordinary job is preserved while emergency suppresses it, then resumes unchanged', () => {
    let r = seed([obstacle(49)]); const normal = r.alertCandidates[0].id;
    r = step(r.nextState!, 200, [obstacle()]); expect(r.alertCandidates.map(c => c.kind)).toEqual(['EMERGENCY']);
    expect(encounter(r).normalCandidate!.id).toBe(normal); expect(encounter(r).normalCandidate!.status).toBe('ELIGIBLE');
    r = step(r.nextState!, 300, [obstacle(49)]); r = step(r.nextState!, 600, [obstacle(49)]);
    expect(r.alertCandidates.map(c => c.id)).toEqual([normal]);
  });
  it('valid Collision Emergency is not vetoed by recomputing the Radar cone', () => {
    const behind = { ...item(12, 'A', 'DYNAMIC_OBJECT', 270), objectSpeedMps: 20, objectHeadingDeg: 90 };
    const b = batch(0, [behind]); expect(b.radar.entities[0].insideFov).toBe(false); expect(b.collision!.tracks[0].emergencyEligible).toBe(true);
    const s = createRadarEncounterState('run-one'), r = transitionRadarEncounters(s, frame(s, 0, [b]), policy);
    expect(r.activeAlerts[0].level).toBe('EMERGENCY');
  });
  it.each(['unknown', 'invalid', 'unavailable', 'stale', 'mismatched-type'] as const)('Collision%s never creates an Emergency', kind => {
    const b = batch(0, [obstacle()]);
    if (kind === 'unknown') { b.collision!.tracks[0].ttc = { status: 'UNKNOWN', seconds: null, reason: 'missing' }; }
    if (kind === 'invalid') b.collision!.tracks[0].risk = 'INVALID_INPUT';
    if (kind === 'unavailable') b.collision!.status = 'UNAVAILABLE';
    if (kind === 'stale') b.collision!.evaluatedAtMs = epoch - 1;
    if (kind === 'mismatched-type') b.collision!.tracks[0].type = 'ROAD_HAZARD';
    const s = createRadarEncounterState('run-one'), r = transitionRadarEncounters(s, frame(s, 0, [b]), policy);
    expect(r.nextState!.encounters).toEqual([]); expect(r.alertCandidates).toEqual([]);
  });
});

describe('E: pass/reentry, jump/noise, pause/resume/reset and clocks', () => {
  it('pass needs multiple behind samples, growing distance and movement', () => {
    const r = passed(); expect(encounter(r)).toMatchObject({ lifecycle: 'PASSED', level: 'SAFE' }); expect(r.activeAlerts).toEqual([]);
    expect(encounter(r).normalCandidate!.status).toBe('CANCELLED');
  });
  it('stationary heading changes and one outlier cannot mark PASSED or rearm', () => {
    let r = seed([item()], { movement: 'stopped', travelledM: 1000 });
    for (let t = 200; t < 1000; t += 100) r = step(r.nextState!, t, [item(10 + t, 'A', 'ROAD_HAZARD', 270)], { movement: 'stopped', travelledM: 1000 });
    expect(encounter(r).lifecycle).toBe('TRACKING'); expect(r.alertCandidates).toEqual([]);
  });
  it('confirmed U-turn and stable return create a new encounter/candidate', () => {
    let r = passed(); const previousId = encounter(r).id;
    r = step(r.nextState!, 600, [item(20)], { travelledM: 1040, turnId: 'turn-one' }); expect(encounter(r).id).toBe(previousId);
    r = step(r.nextState!, 900, [item(10)], { travelledM: 1045, turnId: 'turn-one' });
    expect(encounter(r).id).not.toBe(previousId); expect(encounter(r).level).toBe('VOICE'); expect(r.alertCandidates).toHaveLength(1);
  });
  it('reentry retains the CURRENT upstream TTC for priority without recalculating it', () => {
    let r = seed([item(49, 'A', 'STATIC_OBSTACLE')]);
    r = step(r.nextState!, 200, [item(10, 'A', 'STATIC_OBSTACLE', 270)], { travelledM: 1010 });
    r = step(r.nextState!, 500, [item(20, 'A', 'STATIC_OBSTACLE', 270)], { travelledM: 1020 });
    r = step(r.nextState!, 600, [item(80, 'A', 'STATIC_OBSTACLE')], { travelledM: 1040, turnId: 'turn-one' });
    const b = batch(900, [item(49, 'A', 'STATIC_OBSTACLE')], { travelledM: 1045, turnId: 'turn-one' });
    r = transitionRadarEncounters(r.nextState!, frame(r.nextState!, 900, [b]), policy);
    expect(r.activeAlerts[0].ttcS).toBe(b.collision!.tracks[0].ttc.seconds); expect(r.activeAlerts[0].ttcS).not.toBeNull();
  });
  it('far departure beyond500m plus stable approach rearms, a single distance does not', () => {
    let r = passed(); const old = encounter(r).id;
    r = step(r.nextState!, 600, [item(600, 'A', 'ROAD_HAZARD', 270)], { travelledM: 1600 }); expect(encounter(r).farArmed).toBe(false);
    r = step(r.nextState!, 900, [item(650, 'A', 'ROAD_HAZARD', 270)], { travelledM: 1610 }); expect(encounter(r).farArmed).toBe(true);
    r = step(r.nextState!, 1000, [item(80)], { travelledM: 2000 }); expect(encounter(r).id).toBe(old);
    r = step(r.nextState!, 1300, [item(49)], { travelledM: 2010 }); expect(encounter(r).id).not.toBe(old); expect(r.alertCandidates).toHaveLength(1);
  });
  it.each(['jump', 'stopped', 'no-travel', 'no-turn', 'unknown-path'] as const)('reentry evidence%s is insufficient', kind => {
    let r = passed(); const old = encounter(r).id;
    for (const t of [600, 900]) {
      const b = batch(t, [item(t === 600 ? 20 : 10)], { travelledM: kind === 'no-travel' ? 1020 : 1040 + t / 100,
        turnId: kind === 'no-turn' ? null : 'turn-one', jump: kind === 'jump', movement: kind === 'stopped' ? 'stopped' : 'moving' });
      if (kind === 'unknown-path') (b.motion as { pathModel: string }).pathModel = 'unknown';
      r = transitionRadarEncounters(r.nextState!, frame(r.nextState!, t, [b]), policy);
    }
    expect(encounter(r).id).toBe(old); expect(r.alertCandidates).toEqual([]);
  });
  it('Emergency reactivation bypasses terminal encounter cooldown immediately', () => {
    let r = seed([item(49, 'A', 'STATIC_OBSTACLE')]);
    r = step(r.nextState!, 200, [item(10, 'A', 'STATIC_OBSTACLE', 270)], { travelledM: 1010 });
    r = step(r.nextState!, 500, [item(20, 'A', 'STATIC_OBSTACLE', 270)], { travelledM: 1020 });
    const old = encounter(r).id; expect(encounter(r).lifecycle).toBe('PASSED');
    r = step(r.nextState!, 600, [item(12, 'A', 'STATIC_OBSTACLE')], { travelledM: 1030 });
    expect(encounter(r)).toMatchObject({ id: old, lifecycle: 'TRACKING' }); expect(r.activeAlerts[0].level).toBe('EMERGENCY');
  });
  it('same clock pauses expiry and ignores duplicate sensor ticks but still accepts ACK', () => {
    const a = seed(), state = a.nextState!, id = a.alertCandidates[0].id;
    const b = transitionRadarEncounters(state, frame(state, 100, [batch(100)]), policy);
    expect(b.nextState).toEqual(state); expect(b.transitions).toEqual([]); expect(b.alertCandidates[0].id).toBe(id);
    const c = transitionRadarEncounters(b.nextState!, { ...frame(state, 100), acknowledgements: [{ eventId: id, disposition: 'accepted' }] }, policy);
    expect(encounter(c).normalCandidate!.status).toBe('PENDING');
    expect(step(c.nextState!, 200).nextState!.lastNowMs).toBe(epoch + 200);
  });
  it('backward clock rejects rather than resetting deduplication', () => {
    const a = seed(), b = step(a.nextState!, 99);
    expect(b.status).toBe('REJECTED'); expect(b.nextState).toEqual(a.nextState); expect(b.activeAlerts).toEqual([]);
  });
  it('explicit reset requires a new run and cancels old outbox without time reversal inside those jobs', () => {
    const a = seed(), old = a.nextState!;
    const b = transitionRadarEncounters(old, { ...frame(old, -epoch, []), runId: 'run-two', reset: true }, policy);
    expect(b.nextState).toEqual(createRadarEncounterState('run-two'));
    expect(b.candidateUpdates[0].status).toBe('CANCELLED'); expect(b.candidateUpdates[0].updatedAtMs).toBeGreaterThanOrEqual(b.candidateUpdates[0].createdAtMs);
    expect(transitionRadarEncounters(old, { ...frame(old, 200), reset: true }, policy).status).toBe('REJECTED');
  });
});

describe('F: bounded retention, capacity and finite cleanup', () => {
  it('expiry and cleanup use simulation time; unexpired pending job is retained', () => {
    let r = seed(); r = transitionRadarEncounters(r.nextState!, frame(r.nextState!, 2000, []), policy);
    expect(encounter(r).normalCandidate!.status).toBe('ELIGIBLE'); expect(r.removedEncounters).toEqual([]);
    r = transitionRadarEncounters(r.nextState!, frame(r.nextState!, 5100, []), policy);
    expect(encounter(r).lifecycle).toBe('EXPIRED'); expect(encounter(r).normalCandidate!.status).toBe('EXPIRED'); expect(r.expiredEncounters).toHaveLength(1);
    r = transitionRadarEncounters(r.nextState!, frame(r.nextState!, 7100, []), policy);
    expect(r.nextState!.encounters).toEqual([]); expect(r.removedEncounters).toHaveLength(1);
  });
  it('capacity never evicts an active emergency; independent overflow is explicit', () => {
    const p = { ...policy, maxEncounters: 1 };
    const a = step(createRadarEncounterState('run-one'), 0, [item(12, 'A', 'STATIC_OBSTACLE')], {}, p);
    const b = step(a.nextState!, 100, [item(12, 'A', 'STATIC_OBSTACLE'), item(10, 'B', 'DYNAMIC_OBJECT')], {}, p);
    expect(b.nextState!.encounters.map(e => e.entityId)).toEqual(['A']); expect(b.activeAlerts[0].level).toBe('EMERGENCY');
    expect(b.capacitySignals).toEqual([{ sourceId: 'fixture-one', entityId: 'B', type: 'DYNAMIC_OBJECT', emergency: true }]); expect(b.status).toBe('DEGRADED');
  });
  it('1000 independent objects and simultaneous expiries stay consistent', () => {
    let r = seed(Array.from({ length: 1000 }, (_, i) => item(49, 'entity-' + i)));
    expect(r.nextState!.encounters).toHaveLength(1000); expect(new Set(r.alertCandidates.map(c => c.id)).size).toBe(1000);
    r = transitionRadarEncounters(r.nextState!, frame(r.nextState!, 5100, []), policy); expect(r.expiredEncounters).toHaveLength(1000);
    r = transitionRadarEncounters(r.nextState!, frame(r.nextState!, 7100, []), policy); expect(r.removedEncounters).toHaveLength(1000); expect(r.nextState!.encounters).toEqual([]);
  });
  it('many sequential cycles reach bounded retained state rather than an ever-growing history', () => {
    let state = createRadarEncounterState('run-one'), maximum = 0;
    const p = { ...policy, maxEncounters: 16 };
    for (let cycle = 0; cycle < 200; cycle++) {
      const t = cycle * 1000, objects = [item(49, 'cycle-' + cycle)];
      state = step(state, t, objects, {}, p).nextState!; state = step(state, t + 100, objects, {}, p).nextState!;
      maximum = Math.max(maximum, state.encounters.length);
      expect(state.encounters.length).toBeLessThanOrEqual(16);
    }
    expect(maximum).toBeLessThan(12); expect(state.encounters.every(e => !Array.isArray(e.episode))).toBe(true);
    expect(JSON.stringify(state).length).toBeLessThan(30_000);
  });
});

describe('G: contract validation, integration, determinism and isolation', () => {
  it('time overflow guard never adds meters or entity counts to a timestamp', () => {
    const p = { ...policy, exitMarginM: Number.MAX_SAFE_INTEGER };
    expect(seed([item()], {}, p).status).toBe('AVAILABLE');
  });
  it('time arithmetic outside the representable deadline domain is rejected', () => {
    const s = createRadarEncounterState('run-one'), i = { ...frame(s, 0), nowMs: Number.MAX_SAFE_INTEGER - 4999 };
    expect(transitionRadarEncounters(s, i, policy).diagnostics).toContainEqual({ code: 'TIME_RANGE_EXCEEDED' });
  });
  it.each([
    { exitMarginM: -1 }, { confirmationSamples: 1 }, { confirmationSamples: 2.5 }, { maxEncounters: 0 },
    { maxEntitiesPerTick: 0 }, { evidenceGapMs: NaN }, { levelHoldMs: Infinity }, { candidateTtlMs: 5001 },
    { emergencyValidityMs: 5001 }, { resolveAfterMs: 1000 }, { version: 'live' },
  ])('invalid policy%j is rejected without changing retained state', changes => {
    const s = seed().nextState!, r = step(s, 200, [item()], {}, { ...policy, ...changes } as EncounterPolicy);
    expect(r.status).toBe('REJECTED'); expect(r.nextState).toEqual(s);
  });
  it.each(Object.keys(policy))('missing policy%s cannot silently use a default', key => {
    const p = { ...policy }; delete (p as unknown as Record<string, unknown>)[key];
    expect(step(createRadarEncounterState('run-one'), 0, [item()], {}, p).status).toBe('REJECTED');
  });
  it.each([null, undefined, NaN, Infinity, -1])('invalid evaluation time%s', nowMs => {
    const s = createRadarEncounterState('run-one'), i = { ...frame(s, 0), nowMs: nowMs as number };
    const r = transitionRadarEncounters(s, i, policy); expect(r.status).toBe('REJECTED'); expect(r.nextState).toEqual(s);
  });
  it.each(['radar-time', 'collision-time', 'radar-version', 'collision-version', 'motion-time', 'motion-quality', 'heading-unknown'] as const)('does not join inconsistent%s', kind => {
    const b = batch(0, [item(12, 'A', 'STATIC_OBSTACLE')]);
    if (kind === 'radar-time') b.radar.evaluatedAtMs = epoch - 1;
    if (kind === 'collision-time') b.collision!.evaluatedAtMs = epoch - 1;
    if (kind === 'radar-version') b.radar.policyVersion = 'other' as never;
    if (kind === 'collision-version') b.collision!.policyVersion = 'other' as never;
    if (kind === 'motion-time') (b.motion as { timestamp: number }).timestamp = epoch - 1;
    if (kind === 'motion-quality') (b.motion as { quality: string }).quality = 'unknown';
    if (kind === 'heading-unknown') { b.radar.status = 'DEGRADED'; b.radar.inputValidation.valid = false; }
    const s = createRadarEncounterState('run-one'), r = transitionRadarEncounters(s, frame(s, 0, [b]), policy);
    expect(r.nextState!.encounters).toEqual([]); expect(r.activeAlerts).toEqual([]);
  });
  it('policy changes need reset and malformed previous snapshots do not crash', () => {
    const a = seed(), changed = step(a.nextState!, 200, [item()], {}, { ...policy, exitMarginM: 11 }); expect(changed.status).toBe('REJECTED');
    for (const state of [null, {}, { ...a.nextState!, encounters: [null] }]) expect(transitionRadarEncounters(state as EncounterState, frame(a.nextState!, 200), policy).status).toBe('REJECTED');
  });
  it.each(['unknown-scope', 'wrong-run', 'invalid-sources', 'invalid-acks', 'too-many-entities'] as const)('invalid envelope%s is explicit', kind => {
    const s = createRadarEncounterState('run-one'), i = frame(s, 0);
    if (kind === 'unknown-scope') (i as { scope: string }).scope = 'live';
    if (kind === 'wrong-run') (i as { runId: string }).runId = 'different-run';
    if (kind === 'invalid-sources') (i as { sources: unknown }).sources = null;
    if (kind === 'invalid-acks') (i as { acknowledgements: unknown }).acknowledgements = null;
    const p = kind === 'too-many-entities' ? { ...policy, maxEntitiesPerTick: 1 } : policy;
    if (kind === 'too-many-entities') (i as { sources: unknown }).sources = [batch(0, [item(), item(49, 'B')])];
    expect(transitionRadarEncounters(s, i, p).status).toBe('REJECTED');
  });
  it.each(['radar-status', 'radar-quality', 'radar-geometry', 'collision-status', 'collision-geometry', 'collision-reason', 'collision-duplicate'] as const)('contradictory metadata%s cannot qualify an Emergency', kind => {
    const b = batch(0, [item(12, 'A', 'STATIC_OBSTACLE')]);
    if (kind === 'radar-status') b.radar.status = 'ALIEN' as never;
    if (kind === 'radar-quality') b.radar.quality = 'invalid';
    if (kind === 'radar-geometry') b.radar.entities[0].insideDetectionRange = false;
    if (kind === 'collision-status') b.collision!.status = 'ALIEN' as never;
    if (kind === 'collision-geometry') b.collision!.tracks[0].combinedRadiusM = null;
    if (kind === 'collision-reason') b.collision!.tracks[0].eligibilityReasons = ['ALIEN' as never];
    if (kind === 'collision-duplicate') b.collision!.tracks.push({ ...b.collision!.tracks[0] });
    const s = createRadarEncounterState('run-one'), r = transitionRadarEncounters(s, frame(s, 0, [b]), policy);
    expect(r.nextState!.encounters).toEqual([]); expect(r.activeAlerts).toEqual([]);
  });
  it('a degraded unrelated entity does not invalidate good per-entity evidence', () => {
    const b = batch(0, [item(12, 'A', 'STATIC_OBSTACLE'), item(49, 'bad', 'DYNAMIC_OBJECT')]);
    b.radar.status = 'DEGRADED'; b.radar.quality = 'insufficient'; b.radar.entities[1].reason = 'INVALID_ENTITY_METADATA'; b.radar.entities[1].geographicDistanceM = null;
    b.collision!.status = 'DEGRADED'; b.collision!.tracks[1].ttc = { status: 'UNKNOWN', seconds: null, reason: 'missing' }; b.collision!.tracks[1].risk = 'UNKNOWN';
    const s = createRadarEncounterState('run-one'), r = transitionRadarEncounters(s, frame(s, 0, [b]), policy);
    expect(r.nextState!.encounters.map(e => e.entityId)).toEqual(['A']); expect(r.activeAlerts[0].level).toBe('EMERGENCY');
  });
  it('type/odometer changes cannot reset identity or create another event', () => {
    const a = seed(), id = encounter(a).id;
    const b = step(a.nextState!, 200, [item(12, 'A', 'STATIC_OBSTACLE')]);
    expect(encounter(b).id).toBe(id); expect(encounter(b).quality).toBe('UNKNOWN'); expect(b.alertCandidates).toEqual([]);
    const c = step(a.nextState!, 200, [item()], { travelledM: 1 });
    expect(encounter(c).quality).toBe('UNKNOWN'); expect(c.alertCandidates).toEqual([]);
  });
  it('actual03A/03B flags are used, no geometry/TTC/threshold function is called by the state layer', () => {
    const s = createRadarEncounterState('run-one'), i = frame(s, 0, [batch(0, [item(12, 'A', 'STATIC_OBSTACLE')])]);
    const fail = () => { throw Error('State layer recalculated a Core'); };
    const spies = [vi.spyOn(radar, 'evaluateForwardRadar').mockImplementation(fail), vi.spyOn(radar, 'radarDistanceMeters').mockImplementation(fail),
      vi.spyOn(radar, 'radarSpeedPolicy').mockImplementation(fail), vi.spyOn(collision, 'evaluateCollisionRisk').mockImplementation(fail), vi.spyOn(collision, 'solveCollisionContact').mockImplementation(fail)];
    try { expect(transitionRadarEncounters(s, i, policy).activeAlerts[0].level).toBe('EMERGENCY'); expect(spies.every(s => s.mock.calls.length === 0)).toBe(true); } finally { vi.restoreAllMocks(); }
  });
  it('ordinary priority is dynamic/static/road, with no global hasWarned flag', () => {
    const r = seed([item(49, 'road'), item(49, 'static', 'STATIC_OBSTACLE'), item(49, 'dynamic', 'DYNAMIC_OBJECT')]);
    expect(r.activeAlerts.map(a => a.entityId)).toEqual(['dynamic', 'static', 'road']); expect(r.alertCandidates).toHaveLength(3);
  });
  it('permutations/repeats and deep-frozen inputs yield identical results without mutation', () => {
    const s = createRadarEncounterState('run-one'), sources = [batch(0, [item(49, 'z'), item(80, 'a')]), batch(0, [item(12, 'E', 'STATIC_OBSTACLE')], { sourceId: 'other' })];
    const i = frame(s, 0, sources), before = JSON.stringify([s, i, policy]);
    const freeze = (v: object) => { Object.freeze(v); for (const c of Object.values(v)) if (c && typeof c === 'object') freeze(c); }; freeze(s); freeze(i); freeze(policy);
    const a = transitionRadarEncounters(s, i, policy); expect(transitionRadarEncounters(s, i, policy)).toEqual(a);
    const reversed = sources.map(b => ({ ...b, radar: { ...b.radar, entities: [...b.radar.entities].reverse() }, collision: b.collision ? { ...b.collision, tracks: [...b.collision.tracks].reverse() } : null })).reverse();
    expect(transitionRadarEncounters(s, { ...i, sources: reversed }, policy)).toEqual(a); expect(JSON.stringify([s, i, policy])).toBe(before);
  });
  it('nonempty previous state and both upstream results remain deeply unchanged through ACK/Emergency updates', () => {
    const a = seed([item(49, 'A', 'STATIC_OBSTACLE')]), b = step(a.nextState!, 200, [item(12, 'A', 'STATIC_OBSTACLE')]);
    const s = b.nextState!, i = { ...frame(s, 300, [batch(300, [item(12, 'A', 'STATIC_OBSTACLE')])]), acknowledgements: [{ eventId: encounter(b).normalCandidate!.id, disposition: 'accepted' as const }] };
    const before = JSON.stringify([s, i]);
    const freeze = (v: object) => { Object.freeze(v); for (const c of Object.values(v)) if (c && typeof c === 'object') freeze(c); }; freeze(s); freeze(i);
    const r = transitionRadarEncounters(s, i, policy); expect(encounter(r).normalCandidate!.status).toBe('PENDING'); expect(JSON.stringify([s, i])).toBe(before);
  });
  it('does not invoke wall clock/random/network/timers/TTS', () => {
    const s = seed().nextState!, i = frame(s, 200), fail = vi.fn(() => { throw Error('Side effect'); });
    vi.spyOn(Date, 'now').mockImplementation(fail); vi.spyOn(Math, 'random').mockImplementation(fail);
    for (const key of ['fetch', 'setTimeout', 'setInterval', 'WebSocket', 'speechSynthesis']) vi.stubGlobal(key, fail);
    let r: EncounterResult; try { r = transitionRadarEncounters(s, i, policy); } finally { vi.restoreAllMocks(); vi.unstubAllGlobals(); }
    expect(r!.status).toBe('AVAILABLE'); expect(fail).not.toHaveBeenCalled();
  });
});

describe('RDR-03C-F1: repeated ticks and representable candidate deadlines', () => {
  const boundary = 2 ** 51;

  it.each(['HAZARD', 'EMERGENCY'] as const)('rejects a collapsed %s deadline without publishing any changes', kind => {
    const offset = boundary - epoch;
    const p = { ...policy, candidateTtlMs: 0.1 };
    expect(boundary + p.candidateTtlMs).toBe(boundary);
    const initial = createRadarEncounterState('run-one');
    const previous = kind === 'HAZARD' ? step(initial, offset - 100, [item()], {}, p).nextState! : initial;
    const items = kind === 'HAZARD' ? [item()] : [item(15, 'A', 'DYNAMIC_OBJECT')];
    const source = batch(offset, items);
    expect(source.radar.entities[0].voiceEligible).toBe(true);
    if (kind === 'EMERGENCY') expect(source.collision!.tracks[0].emergencyEligible).toBe(true);

    const result = transitionRadarEncounters(previous, frame(previous, offset, [source]), p);
    expect(result).toEqual({
      status: 'REJECTED', nextState: previous,
      diagnostics: [{ code: 'TIME_RANGE_EXCEEDED' }],
      activeAlerts: [], alertCandidates: [], candidateUpdates: [], transitions: [],
      expiredEncounters: [], removedEncounters: [], capacitySignals: [],
    });
  });

  it.each([[100100, 0.1], [boundary, 0.5]])('keeps representable fractional TTL at evaluation time %s', (now, ttl) => {
    const offset = now - epoch;
    const p = { ...policy, candidateTtlMs: ttl };
    const initial = createRadarEncounterState('run-one');
    const first = step(initial, offset - 100, [item()], {}, p);
    const created = step(first.nextState!, offset, [item()], {}, p);
    expect(created.alertCandidates).toEqual([expect.objectContaining({
      kind: 'HAZARD', status: 'ELIGIBLE', createdAtMs: now, expiresAtMs: now + ttl,
      reason: 'NEW_ELIGIBILITY',
    })]);
    const repeated = transitionRadarEncounters(created.nextState!, frame(created.nextState!, offset, []), p);
    expect(repeated.nextState).toEqual(created.nextState);
    expect(repeated.alertCandidates).toEqual(created.alertCandidates);
    expect(repeated.candidateUpdates).toEqual([]);
    expect(repeated.transitions).toEqual([]);
  });

  it('processes only ACKs for multiple retained candidates on repeated ticks', () => {
    const created = seed([item(49, 'A'), item(45, 'B')]);
    const prior = structuredClone(created.nextState!);
    const [a, b] = prior.encounters.map(e => e.normalCandidate!);
    // Snapshots saved before the fix can contain a candidate already due on the same tick.
    a.expiresAtMs = prior.lastNowMs!;
    const input = frame(prior, 100, [batch(100, [item(15, 'C', 'DYNAMIC_OBJECT')])]);
    const unchanged = transitionRadarEncounters(prior, input, policy);
    expect(unchanged.nextState).toEqual(prior);
    expect(unchanged.transitions).toEqual([]);
    expect(unchanged.diagnostics).toEqual([{ code: 'CLOCK_REPEATED_ACK_ONLY' }]);

    const accepted = { eventId: b.id, disposition: 'accepted' as const };
    const withAck = { ...input, acknowledgements: [accepted, accepted, { ...accepted, eventId: 'other-event' }] };
    const acked = transitionRadarEncounters(prior, withAck, policy);
    expect(transitionRadarEncounters(prior, withAck, policy)).toEqual(acked);
    expect(acked.nextState?.encounters.map(e => e.normalCandidate)).toEqual([
      a, { ...b, status: 'PENDING', reason: 'CONSUMER_ACK' },
    ]);
    expect(acked.transitions).toEqual([{
      encounterId: b.encounterId, atMs: prior.lastNowMs, kind: 'CANDIDATE',
      from: 'ELIGIBLE', to: 'PENDING', reason: 'CONSUMER_ACK',
    }]);
    expect(acked.diagnostics).toEqual([
      { code: 'ACK_UNKNOWN', eventId: 'other-event' }, { code: 'CLOCK_REPEATED_ACK_ONLY' },
    ]);
    expect(b.status).toBe('ELIGIBLE');
    expect(acked.expiredEncounters).toEqual([]);
    expect(acked.removedEncounters).toEqual([]);

    const advanced = transitionRadarEncounters(acked.nextState!, frame(prior, 101, []), policy);
    expect(advanced.candidateUpdates).toEqual([expect.objectContaining({
      id: a.id, status: 'EXPIRED', reason: 'CANDIDATE_TIMEOUT',
    })]);
    const late = transitionRadarEncounters(advanced.nextState!, {
      ...frame(prior, 101, []), acknowledgements: [{ eventId: a.id, disposition: 'delivered' }],
    }, policy);
    expect(late.nextState).toEqual(advanced.nextState);
    expect(late.candidateUpdates).toEqual([]);
    expect(late.diagnostics).toEqual([
      { code: 'ACK_TERMINAL', eventId: a.id }, { code: 'CLOCK_REPEATED_ACK_ONLY' },
    ]);
  });

  it('expires a valid candidate as the clock enters a range with collapsed new deadlines', () => {
    const offset = boundary - epoch;
    const creation = offset - 0.25;
    const p = { ...policy, candidateTtlMs: 0.2 };
    expect(boundary - 0.25 + p.candidateTtlMs).toBe(boundary);
    expect(boundary + p.candidateTtlMs).toBe(boundary);

    const initial = createRadarEncounterState('run-one');
    const first = step(initial, creation - 100, [item()], {}, p);
    const current = step(first.nextState!, creation, [item()], {}, p);
    const previous = current.nextState!;
    const eventId = current.alertCandidates[0].id;
    expect(current.alertCandidates[0].expiresAtMs).toBe(boundary);
    const ack = { eventId, disposition: 'delivered' as const };
    const regression = transitionRadarEncounters(previous, frame(previous, creation - 1, []), p);
    expect(regression).toMatchObject({ status: 'REJECTED', nextState: previous, diagnostics: [{ code: 'TIME_REVERSED' }] });

    const attemptedEmergency = transitionRadarEncounters(previous, {
      ...frame(previous, offset, [batch(offset, [item(15, 'B', 'DYNAMIC_OBJECT')])]), acknowledgements: [ack],
    }, p);
    expect(attemptedEmergency).toMatchObject({
      status: 'REJECTED', nextState: previous, diagnostics: [{ code: 'TIME_RANGE_EXCEEDED' }],
      activeAlerts: [], alertCandidates: [], candidateUpdates: [], transitions: [],
    });
    const expired = transitionRadarEncounters(previous, { ...frame(previous, offset), acknowledgements: [ack] }, p);
    expect(expired.alertCandidates).toEqual([]);
    expect(expired.candidateUpdates).toEqual([expect.objectContaining({
      id: eventId, status: 'EXPIRED', deliveryEvidence: null, reason: 'CANDIDATE_TIMEOUT',
    })]);
    expect(expired.diagnostics).toEqual([{ code: 'ACK_TERMINAL', eventId }]);
    expect(previous.encounters[0].normalCandidate?.status).toBe('ELIGIBLE');
  });

  it.each([0, -0.1, NaN, Infinity])('keeps the invalid policy classification for candidate TTL %s', ttl => {
    const previous = seed().nextState!;
    const result = step(previous, 200, [item()], {}, { ...policy, candidateTtlMs: ttl });
    expect(result).toMatchObject({
      status: 'REJECTED', nextState: previous, diagnostics: [{ code: 'INVALID_POLICY' }],
      alertCandidates: [], candidateUpdates: [],
    });
  });

  it('preserves duration overflow rejection and reset/replay', () => {
    const previous = seed().nextState!;
    const overflow = transitionRadarEncounters(previous, {
      ...frame(previous, 200, []), nowMs: Number.MAX_SAFE_INTEGER - policy.encounterTtlMs + 1,
    }, policy);
    expect(overflow).toMatchObject({
      status: 'REJECTED', nextState: previous, diagnostics: [{ code: 'TIME_RANGE_EXCEEDED' }],
    });
    const reset = () => transitionRadarEncounters(previous, {
      ...frame(previous, -epoch, []), reset: true, runId: 'run-reset',
    }, policy);
    const replay = () => step(step(reset().nextState!, 0).nextState!, 100);
    expect(reset().nextState).toEqual(createRadarEncounterState('run-reset'));
    expect(reset().candidateUpdates).toEqual([expect.objectContaining({ status: 'CANCELLED', reason: 'SIMULATION_RESET' })]);
    expect(replay().alertCandidates).toHaveLength(1);
    expect(replay()).toEqual(replay());
  });
});
