import { describe, it, expect } from 'vitest';
import {
  bearing,
  catalog,
  end,
  inspect,
  prune,
  record,
  route,
  type Ledger,
  type Observation,
} from './signLedger';
import { evaluateRoadSafety } from '@/services/roadSafety';
const now = Date.now(),
  empty: Ledger = { markers: [], images: [] };
const o: Observation = {
  kind: 'stop',
  source: 'test',
  at: 50,
  time: now,
  vehicle: 'car',
  speed: 0,
};
const image = 'data:image/jpeg;base64,YQ==';
describe('SIGN review', () => {
  it('keeps provider points distinct from speed segments', () => {
    const b = inspect({
      elements: [
        {
          type: 'node',
          id: 1,
          lat: 10,
          lon: 106,
          tags: { traffic_sign: 'stop' },
        },
        { type: 'node', id: 2, lat: 11, lon: 106 },
        { type: 'way', id: 3, nodes: [1, 2], tags: { maxspeed: '40' } },
      ],
    });
    expect(b.candidates.map((c) => c.geometry.length)).toEqual([1, 2]);
    expect(
      inspect({
        type: 'FeatureCollection',
        features: [
          {
            type: 'Feature',
            geometry: { type: 'Point', coordinates: [106, 10] },
            id: 4,
            properties: { value: 'stop' },
          },
        ],
      }).candidates[0].sourceId,
    ).toBe('mapillary:4');
  });
  it('rejects partial snapshots and invalid measurements', () => {
    expect(() => inspect({ elements: [], remark: 'timeout' })).toThrow();
    for (const at of [NaN, -1, end + 1])
      expect(() => record(empty, { ...o, at }, now)).toThrow();
    expect(() => record(empty, { ...o, time: now + 1 }, now)).toThrow();
  });
  it('merges photos but keeps vehicle scopes separate', () => {
    const a = record(empty, o, now, image),
      b = record(a, { ...o, at: 52 }, now, image);
    expect(b.markers).toHaveLength(1);
    expect(b.images).toHaveLength(2);
    expect(record(b, { ...o, vehicle: 'scooter' }, now).markers).toHaveLength(
      2,
    );
    expect(prune({ ...b, markers: [] }, now).images).toHaveLength(0);
  });
  it('blocks conflicting speed signs', () => {
    const first = record(empty, { ...o, kind: 'speed', speed: 40 }, now);
    expect(() =>
      record(first, { ...o, kind: 'speed', speed: 50 }, now),
    ).toThrow();
  });
  it.each([
    ['stop', 4320],
    ['pothole', 168],
    ['flood', 2],
  ] as const)('expires %s with photos', (kind, hours) => {
    const d = record(empty, { ...o, kind }, now, image);
    expect(prune(d, now + hours * 3600000 - 1).images).toHaveLength(1);
    expect(prune(d, now + hours * 3600000)).toEqual(empty);
  });
  it('rejects stale, reverse, wrong road, wrong layer, passed and production', () => {
    const c = catalog(record(empty, o, now).markers, now);
    const p = {
      routeDistanceM: 0,
      timestamp: now,
      accuracyM: 5,
      confidence: 1,
      heading: bearing(0),
      roadLinkId: route.edges[0].roadLinkId,
      layer: 'ground',
    };
    const run = (patch: Partial<typeof p>) =>
      evaluateRoadSafety(route, c, { ...p, ...patch }, 'car', now, 'fixture')
        .alerts;
    expect(run({})).toHaveLength(1);
    for (const patch of [
      { timestamp: now - 16000 },
      { heading: p.heading + 180 },
      { roadLinkId: 'other' },
      { layer: 'bridge' },
      { routeDistanceM: 60, heading: bearing(60) },
    ])
      expect(run(patch)).toHaveLength(0);
    expect(evaluateRoadSafety(route, c, p, 'car', now).alerts).toHaveLength(0);
  });
});
