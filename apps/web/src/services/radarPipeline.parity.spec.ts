import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { afterAll, describe, expect, it } from 'vitest';
import { evaluateForwardRadar, type RadarEntity, type RadarInput, type RadarPolicy, type RadarVehicle } from './forwardRadar';
import {
  evaluateCollisionRisk, type CollisionEgo, type CollisionInput, type CollisionMotion, type CollisionPolicy, type CollisionTrack,
} from './radarCollisionRisk';
import {
  createRadarEncounterState, transitionRadarEncounters,
  type CandidateAcknowledgement, type EncounterInput, type EncounterMotionEvidence, type EncounterPolicy, type EncounterState,
} from './radarEncounter';

type Ego = RadarVehicle & {
  collision: Omit<CollisionEgo, 'position' | 'timestamp' | 'motion'> & {
    motion: Omit<CollisionMotion, 'speedMps' | 'heading'> | null;
  };
};
type Entity = RadarEntity & {
  collision: Pick<CollisionTrack, 'geometry' | 'motion' | 'positionAccuracyM' | 'surface' | 'surfaceId'>;
};
interface Tick {
  scope: string; runId: string; sourceId: string; nowMs: number;
  ego: Ego; observations: Entity[]; motion: EncounterMotionEvidence;
  acknowledgements: CandidateAcknowledgement[]; reset?: boolean;
}
interface Policies { radar: RadarPolicy; collision: CollisionPolicy; encounter: EncounterPolicy }

// BEGIN pipeline composition
function evaluateTick(previous: EncounterState, tick: Tick, policies: Policies) {
  const { scope, runId, nowMs, sourceId, ego, observations, motion, acknowledgements, reset } = tick;
  const { collision: body, ...vehicle } = ego;
  const sources = observations.map(({ collision: _collision, ...observation }) => observation);
  const radar = evaluateForwardRadar({ scope, nowMs, policy: policies.radar, vehicle, entities: sources } as RadarInput);
  const collision = evaluateCollisionRisk({
    scope, nowMs, policy: policies.collision,
    ego: {
      ...body, position: vehicle.position, timestamp: vehicle.timestamp,
      motion: body.motion === null ? null : {
        ...body.motion,
        speedMps: typeof vehicle.speedKmh === 'number' ? vehicle.speedKmh / 3.6 : vehicle.speedKmh,
        heading: vehicle.heading,
      },
    },
    // Do not filter these tracks using the Forward Radar cone. Collision has
    // its own validation and may produce supported evidence outside that cone.
    tracks: observations.map(({ collision: fields, ...observation }) => ({ ...fields, ...observation })),
  } as CollisionInput);
  const encounter = transitionRadarEncounters(previous, {
    scope, nowMs, runId, ...(reset === undefined ? {} : { reset }),
    sources: [{ scope, sourceId, radar, collision, motion }], acknowledgements,
  } as EncounterInput, policies.encounter);
  return { radar, collision, encounter };
}
// END pipeline composition

type Output = ReturnType<typeof evaluateTick>;
interface Step { id: string; input: Tick; expected: Output; encounterPolicy?: Partial<EncounterPolicy> }
interface Sequence { id: string; title: string; runId: string; encounterPolicy?: Partial<EncounterPolicy>; steps: Step[] }

const fixture = JSON.parse(readFileSync(new URL('../../../../test-fixtures/radar/radar-pipeline-v1.json', import.meta.url), 'utf8')) as {
  version: number; provenance: string; coordinateSystem: string; units: Record<string, string>;
  oracle: { checkpoint: string; sha256: Record<string, string> }; policies: Policies; sequences: Sequence[];
};

function decode(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(decode);
  if (value === null || typeof value !== 'object') return value;
  const parts = Object.entries(value);
  if (parts.length === 1 && parts[0][0] === '$number') {
    switch (parts[0][1]) {
      case 'NaN': return NaN;
      case 'Infinity': return Infinity;
      case '-Infinity': return -Infinity;
      default: throw Error('Unknown nonfinite fixture number');
    }
  }
  return Object.fromEntries(parts.map(([name, entry]) => [name, decode(entry)]));
}

function policiesFor(sequence: Sequence): Policies {
  return { ...fixture.policies, encounter: { ...fixture.policies.encounter, ...decode(sequence.encounterPolicy) as object } };
}

function evaluator(sequence: Sequence) {
  let snapshot = createRadarEncounterState(sequence.runId);
  const basePolicies = policiesFor(sequence);
  return (step: Step, index: number) => {
    const input = decode(step.input) as Tick;
    const policies = { ...basePolicies, encounter: { ...basePolicies.encounter, ...decode(step.encounterPolicy) as object } };
    const before = structuredClone({ input, snapshot, policies });
    const output = evaluateTick(snapshot, input, policies);
    const label = sequence.id + '/' + index + '/' + step.id;
    expect({ input, snapshot, policies }, label + ' input mutation').toEqual(before);
    // JSON represents signed zero as zero. Compare the complete wire snapshot.
    const observed = JSON.parse(JSON.stringify(output)) as Output;
    expect(observed.radar, label + ' Forward Radar').toEqual(step.expected.radar);
    expect(observed.collision, label + ' Collision Risk').toEqual(step.expected.collision);
    expect(observed.encounter, label + ' Encounter').toEqual(step.expected.encounter);
    expect(output.encounter.nextState, label + ' snapshot').not.toBeNull();
    snapshot = output.encounter.nextState!;
    return observed;
  };
}

describe('RDR-08E offline pipeline synthetic replay', () => {
  const results: Record<string, Output[]> = {};
  it('binds fixtures to the accepted TypeScript modules and explicit units', () => {
    expect(fixture).toMatchObject({
      version: 1, provenance: 'synthetic-test-fixture', coordinateSystem: 'WGS84',
      units: { position: 'degrees', heading: 'compass-degrees', speed: 'km/h', velocity: 'm/s', distance: 'm', ttc: 's', clock: 'ms' },
    });
    expect(Object.keys(fixture.oracle.sha256).sort()).toEqual(['forwardRadar.ts','radarCollisionRisk.ts','radarEncounter.ts']);
    for (const [name, sha] of Object.entries(fixture.oracle.sha256)) {
      const source = readFileSync(new URL('./' + name, import.meta.url), 'utf8').replace(/\r\n/gu, '\n');
      expect(createHash('sha256').update(source).digest('hex'), name).toBe(sha);
    }
    expect(fixture.oracle.checkpoint).toMatch(/^[a-f0-9]{40}$/u);
    expect(new Set(fixture.sequences.map(s => s.id)).size).toBe(fixture.sequences.length);
    expect(fixture.sequences).toHaveLength(20);
  });

  it.each(fixture.sequences)('$id — $title', (sequence) => {
    const outputs = sequence.steps.map(evaluator(sequence));
    expect(sequence.steps.map(evaluator(sequence))).toEqual(outputs);
    results[sequence.id] = outputs;
  });

  it('isolates two interleaved sessions while replaying the same observations', () => {
    const initial = fixture.sequences.find(s => s.id === 'P-01')!;
    const isolated = fixture.sequences.find(s => s.id === 'P-20')!;
    const a = evaluator(initial), b = evaluator(isolated);
    for (let index = 0; index < Math.max(initial.steps.length, isolated.steps.length); index++) {
      if (index < initial.steps.length) a(initial.steps[index], index);
      if (index < isolated.steps.length) b(isolated.steps[index], index);
    }
  });

  afterAll(() => {
    const destination = process.env.NOVAWAY_PIPELINE_TS_ACTUAL;
    if (destination) writeFileSync(destination, JSON.stringify(results));
  });
});
