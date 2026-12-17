import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  COLLISION_POLICY_VERSION, collisionSpeedMpsFromKmh, evaluateCollisionRisk, solveCollisionContact,
  type CollisionInput, type CollisionVector,
} from './radarCollisionRisk';

interface FixtureCase { id: string; operation: 'evaluate' | 'solve' | 'speed'; args: unknown[]; expected: unknown }

const fixture = JSON.parse(readFileSync(
  new URL('../../../../test-fixtures/radar/radar-collision-risk-v1.json', import.meta.url), 'utf8',
)) as { fixtureVersion: number; policyVersion: string; provenance: string; cases: FixtureCase[] };

function decode(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(decode);
  if (value === null || typeof value !== 'object') return value;
  const entries = Object.entries(value);
  if (entries.length === 1 && entries[0][0] === '$number') {
    switch (entries[0][1]) {
      case 'NaN': return NaN;
      case 'Infinity': return Infinity;
      case '-Infinity': return -Infinity;
      default: throw Error('Unknown nonfinite fixture number');
    }
  }
  return Object.fromEntries(entries.map(([key, child]) => [key, decode(child)]));
}

function evaluate({ operation, args }: FixtureCase): unknown {
  const [a, b, radius, horizon] = args.map(decode);
  switch (operation) {
    case 'evaluate': return evaluateCollisionRisk(a as CollisionInput);
    case 'solve': return solveCollisionContact(a as CollisionVector, b as CollisionVector, radius as number, horizon as number);
    case 'speed': return collisionSpeedMpsFromKmh(a as number);
  }
}

const measuredTolerance: Record<string, number> = {
  centerDistanceM: 2e-8, effectiveDistanceM: 2e-8, closestApproachDistanceM: 2e-8,
  observedGeographicDistanceM: 2e-8, east: 2e-8, north: 2e-8, projectionLossM: 2e-8,
  closestApproachTimeS: 1e-8, seconds: 1e-8,
};

function compare(actual: unknown, expected: unknown, field: string, path: string) {
  if (typeof expected === 'number' && Object.hasOwn(measuredTolerance, field)) {
    expect(typeof actual, path).toBe('number');
    const tolerance = field === 'seconds'
      ? Math.min(measuredTolerance[field], Math.abs(expected) * 5e-8)
      : measuredTolerance[field];
    expect(Math.abs((actual as number) - expected), path).toBeLessThanOrEqual(tolerance);
  } else if (Array.isArray(expected)) {
    expect(Array.isArray(actual), path).toBe(true);
    const values = actual as unknown[];
    expect(values, path).toHaveLength(expected.length);
    expected.forEach((item, i) => compare(values[i], item, '', path + '[' + i + ']'));
  } else if (expected !== null && typeof expected === 'object') {
    const fields = actual as Record<string, unknown>;
    expect(Object.keys(fields).sort(), path).toEqual(Object.keys(expected).sort());
    for (const [key, value] of Object.entries(expected)) compare(fields[key], value, key, path + '.' + key);
  } else {
    expect(actual, path).toEqual(expected);
  }
}

describe('RDR-08C shared synthetic Collision Risk/TTC vectors', () => {
  it('uses the versioned fixture and unique case IDs', () => {
    expect(fixture).toMatchObject({ fixtureVersion: 1, policyVersion: COLLISION_POLICY_VERSION, provenance: 'synthetic-test-fixture' });
    expect(new Set(fixture.cases.map(item => item.id)).size).toBe(fixture.cases.length);
  });
  it.each(fixture.cases)('$id', (item) => compare(evaluate(item), item.expected, '', item.id));
  it('repeats and permutes the mixed duplicate workload without mutation', () => {
    const original = fixture.cases.find(item => item.id === 'mixed-duplicate-order')!;
    const permuted = fixture.cases.find(item => item.id === 'mixed-duplicate-permuted')!;
    const input = decode(original.args[0]) as CollisionInput;
    const before = structuredClone(input);
    const result = evaluateCollisionRisk(input);
    expect(evaluateCollisionRisk(input)).toEqual(result);
    expect(evaluate(permuted)).toEqual(result);
    expect(input).toEqual(before);
  });
});
