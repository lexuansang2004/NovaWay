import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { afterAll, describe, expect, it } from 'vitest';
import {
  createRadarEncounterState, ENCOUNTER_POLICY_VERSION, transitionRadarEncounters,
  type EncounterInput, type EncounterPolicy, type EncounterResult, type EncounterState,
} from './radarEncounter';

interface Step {
  id: string;
  input: unknown;
  previous?: unknown;
  policy?: Record<string, unknown>;
  expected: EncounterResult;
}
interface Sequence { id: string; description: string; runId: string; steps: Step[] }

const fixture = JSON.parse(readFileSync(
  new URL('../../../../test-fixtures/radar/radar-encounter-v1.json', import.meta.url), 'utf8',
)) as {
  fixtureVersion: number;
  provenance: string;
  policyVersion: string;
  oracle: { commit: string; path: string; sha256: string };
  policy: EncounterPolicy;
  sequences: Sequence[];
};

function decode(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(decode);
  if (value === null || typeof value !== 'object') return value;
  const fields = Object.entries(value);
  if (fields.length === 1 && fields[0][0] === '$number') {
    switch (fields[0][1]) {
      case 'NaN': return NaN;
      case 'Infinity': return Infinity;
      case '-Infinity': return -Infinity;
      default: throw Error('Unknown nonfinite fixture number');
    }
  }
  return Object.fromEntries(fields.map(([key, child]) => [key, decode(child)]));
}

function evaluate(sequence: Sequence): EncounterResult[] {
  let state: EncounterState | null = createRadarEncounterState(sequence.runId);
  return sequence.steps.map((step) => {
    const caseId = sequence.id + '/' + step.id;
    const previous = step.previous === undefined ? state : decode(step.previous) as EncounterState;
    const input = decode(step.input) as EncounterInput;
    const policy = { ...fixture.policy, ...decode(step.policy) as object };
    const before = structuredClone({ previous, input, policy });
    const result = transitionRadarEncounters(previous as EncounterState, input, policy);
    expect({ previous, input, policy }, caseId + ' inputs').toEqual(before);
    expect(result, caseId + ' complete output').toEqual(step.expected);
    state = result.nextState;
    return result;
  });
}

describe('RDR-08D synthetic Encounter parity against corrected TypeScript F1', () => {
  const results: Record<string, EncounterResult[]> = {};

  it('uses the exact F1 oracle and distinct sequence and step IDs', () => {
    // Match the committed TypeScript bytes across LF and CRLF checkouts.
    const oracle = readFileSync(new URL('./radarEncounter.ts', import.meta.url), 'utf8').replace(/\r\n/gu, '\n');
    expect(fixture).toMatchObject({
      fixtureVersion: 1, provenance: 'synthetic-test-fixture', policyVersion: ENCOUNTER_POLICY_VERSION,
      oracle: { path: 'apps/web/src/services/radarEncounter.ts', sha256: createHash('sha256').update(oracle).digest('hex') },
    });
    expect(fixture.oracle.commit).toMatch(/^[0-9a-f]{40}$/u);
    expect(new Set(fixture.sequences.map((sequence) => sequence.id)).size).toBe(fixture.sequences.length);
    for (const sequence of fixture.sequences) {
      expect(new Set(sequence.steps.map((step) => step.id)).size).toBe(sequence.steps.length);
    }
  });

  it.each(fixture.sequences)('$id — $description', (sequence) => {
    const first = evaluate(sequence);
    expect(evaluate(sequence)).toEqual(first);
    results[sequence.id] = first;
  });

  afterAll(() => {
    const evidence = process.env.NOVAWAY_ENCOUNTER_TS_ACTUAL;
    if (evidence) writeFileSync(evidence, JSON.stringify(results));
  });
});

