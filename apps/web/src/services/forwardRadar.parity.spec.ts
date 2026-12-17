import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  evaluateForwardRadar, radarAngleDifference, radarBearingDegrees,
  radarDistanceMeters, radarSpeedPolicy, RADAR_POLICY_VERSION,
  type RadarInput, type RadarPosition,
} from './forwardRadar';

type Operation = 'evaluate' | 'distance' | 'bearing' | 'angle' | 'speedPolicy';
interface FixtureCase { id: string; operation: Operation; args: unknown[]; expected: unknown }

const fixture = JSON.parse(readFileSync(
  new URL('../../../../test-fixtures/radar/forward-radar-v1.json', import.meta.url), 'utf8',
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
      default: throw Error('Unknown nonfinite number token');
    }
  }
  return Object.fromEntries(entries.map(([key, child]) => [key, decode(child)]));
}

function run({ operation, args }: FixtureCase): unknown {
  const [a, b] = args.map(decode);
  switch (operation) {
    case 'evaluate': return evaluateForwardRadar(a as RadarInput);
    case 'distance': return radarDistanceMeters(a as RadarPosition, b as RadarPosition);
    case 'bearing': return radarBearingDegrees(a as RadarPosition, b as RadarPosition);
    case 'angle': return radarAngleDifference(a as number, b as number);
    case 'speedPolicy': return radarSpeedPolicy(a as number, b as number);
  }
}

// These compare calculated magnitudes across runtimes. Classification, speed,
// limits, timestamps, reasons, and array order use exact comparisons.
const magnitudeTolerance: Record<string, number> = {
  distance: 1e-7, geographicDistanceM: 1e-7,
  bearing: 1e-10, bearingDeg: 1e-10,
  angle: 1e-10, angularDifferenceDeg: 1e-10,
};
function expectSnapshot(actual: unknown, expected: unknown, key: string, path: string) {
  if (typeof expected === 'number' && magnitudeTolerance[key] !== undefined) {
    expect(typeof actual, path).toBe('number');
    expect(Math.abs((actual as number) - expected), path).toBeLessThanOrEqual(magnitudeTolerance[key]);
  } else if (Array.isArray(expected)) {
    expect(Array.isArray(actual), path).toBe(true);
    const values = actual as unknown[];
    expect(values, path).toHaveLength(expected.length);
    expected.forEach((v, index) => expectSnapshot(values[index], v, '', path + '[' + index + ']'));
  } else if (expected !== null && typeof expected === 'object') {
    const fields = actual as Record<string, unknown>;
    expect(Object.keys(fields).sort(), path).toEqual(Object.keys(expected).sort());
    for (const [name, value] of Object.entries(expected)) {
      expectSnapshot(fields[name], value, name, path + '.' + name);
    }
  } else {
    expect(actual, path).toBe(expected);
  }
}

describe('RDR-08B shared synthetic Forward Radar vectors', () => {
  it('uses the versioned simulation fixture with unique case identifiers', () => {
    expect(fixture).toMatchObject({ fixtureVersion: 1, policyVersion: RADAR_POLICY_VERSION, provenance: 'synthetic-test-fixture' });
    expect(new Set(fixture.cases.map(item => item.id)).size).toBe(fixture.cases.length);
  });
  it.each(fixture.cases)('$id', (item) => {
    expectSnapshot(run(item), item.expected, item.operation, item.id);
  });
  it('repeats and permutes the duplicate workload without changing any field', () => {
    const original = fixture.cases.find(item => item.id === 'duplicate-order-and-mixed-quality')!;
    const permuted = fixture.cases.find(item => item.id === 'duplicate-order-permutation')!;
    expect(run(original)).toEqual(run(original));
    expect(run(original)).toEqual(run(permuted));
  });
});

