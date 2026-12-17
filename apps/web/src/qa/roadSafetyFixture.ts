import { safetyBearing, safetyMeasure, type RoadSafetySource, type SafetyAnchor, type SafetyCatalog, type SafetyEvent, type SafetyPosition, type SafetyRoute } from '../services/roadSafety';

export function createRoadSafetyFixture() {
  const now = Date.UTC(2026, 10, 17), both = ['car', 'scooter'] as const;
  const route: SafetyRoute = { id: 'synthetic-curved-route-v1', points: [[10, 106], [10.006, 106], [10.006, 106.006], [10.012, 106.006]], edges: [0, 1, 2].map(i => ({ roadLinkId: 'sample-link-' + i, layer: 'surface', vehicles: [...both] })) };
  const measure = safetyMeasure(route), firstMeters = measure[2] + (measure[3] - measure[2]) * .5;
  const anchorAt = (meters: number): SafetyAnchor => {
    let edgeIndex = measure.findIndex((m, i) => i > 0 && m >= meters) - 1; if (edgeIndex < 0) edgeIndex = route.edges.length - 1;
    return { edgeIndex, fraction: Math.max(0, Math.min(1, (meters - measure[edgeIndex]) / (measure[edgeIndex + 1] - measure[edgeIndex]))) };
  };
  function event(id: string, meters: number, label: string, kind: SafetyEvent['kind'] = 'warning', limitKmh?: number, end = measure[3]): SafetyEvent {
    const anchor = anchorAt(meters), edge = route.edges[anchor.edgeIndex];
    return { id, label, kind, anchor, roadLinkId: edge.roadLinkId, layer: edge.layer, appliesHeading: safetyBearing(route.points[anchor.edgeIndex], route.points[anchor.edgeIndex + 1]), vehicles: [...both], validFrom: now - 1000, validUntil: now + 3600000,
      ...(kind === 'speed_limit' ? { limitKmh, effectUntil: anchorAt(end) } : {}) };
  }
  const catalog: SafetyCatalog = { version: 'synthetic-only-v1', source: 'fixture', route: structuredClone(route), validFrom: now - 1000, validUntil: now + 3600000, events: [
    event('current-60', 0, 'Giới hạn 60', 'speed_limit', 60, firstMeters),
    event('ahead-40', firstMeters, 'Giới hạn 40', 'speed_limit', 40, firstMeters + 120),
    event('road-work', firstMeters + 60, 'Công trường phía trước'),
    event('ahead-30', firstMeters + 120, 'Giới hạn 30', 'speed_limit', 30),
    { ...event('car-only', firstMeters + 180, 'Biển mẫu chỉ áp dụng ô tô', 'prohibition'), vehicles: ['car'] },
    { ...event('opposite', firstMeters + 20, 'Biển chiều ngược'), appliesHeading: 180 },
    { ...event('parallel', firstMeters + 30, 'Biển đường bên cạnh'), roadLinkId: 'other-link' },
    { ...event('bridge', firstMeters + 40, 'Biển trên cầu'), layer: 'bridge' },
  ] };
  function position(remainingM: number): SafetyPosition {
    const routeDistanceM = firstMeters - remainingM;
    let i = measure.findIndex((m, i) => i > 0 && m > routeDistanceM) - 1; if (i < 0) i = route.edges.length - 1;
    return { routeDistanceM, timestamp: now, accuracyM: 5, heading: safetyBearing(route.points[i], route.points[i + 1]), roadLinkId: route.edges[i].roadLinkId, layer: route.edges[i].layer, confidence: 1 };
  }
  const source: RoadSafetySource = { load: async (_route, signal) => signal.aborted ? null : structuredClone(catalog) };
  return { now, route, catalog, source, position, firstMeters, anchorAt, event };
}
