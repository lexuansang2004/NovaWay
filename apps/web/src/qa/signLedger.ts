import {
  safetyBearing,
  safetyMeasure,
  type RoadSafetySource,
  type SafetyRoute,
  type SafetyVehicle,
  type SafetyEvent,
} from '@/services/roadSafety';
import { importSafetyCandidates } from '@/services/roadSafetyImport';

// © OpenStreetMap contributors, ODbL, way 126327308. Direction and layer for replay only.
export const route: SafetyRoute = {
  id: 'pilot-le-loi',
  points: [
    [10.8190534, 106.6854315],
    [10.8191005, 106.6854701],
    [10.8192998, 106.6856334],
    [10.8193972, 106.6857699],
    [10.8196413, 106.6859391],
  ],
  edges: Array.from({ length: 4 }, () => ({
    roadLinkId: 'osm:way:126327308',
    layer: 'ground',
    vehicles: ['car', 'scooter'],
  })),
};
export const meters = safetyMeasure(route);
export const end = meters[meters.length - 1];
export function anchor(at: number) {
  if (!Number.isFinite(at) || at < 0 || at > end)
    throw Error('Ngoài đoạn khảo sát');
  const i = meters.findIndex((v, j) => j > 0 && v >= at) - 1;
  return {
    edgeIndex: i,
    fraction: (at - meters[i]) / (meters[i + 1] - meters[i]),
  };
}
export function bearing(at: number) {
  const i = anchor(at).edgeIndex;
  return safetyBearing(route.points[i], route.points[i + 1]);
}
export const labels = {
  stop: 'Biển STOP',
  speed: 'Biển tốc độ',
  pothole: 'Ổ gà',
  flood: 'Ngập nước',
};
type Kind = keyof typeof labels;
const hour = 3600000;
const ttl = { stop: 4320, speed: 4320, pothole: 168, flood: 2 };
export type Observation = {
  kind: Kind;
  at: number;
  vehicle: SafetyVehicle;
  speed: number;
  time: number;
  source: string;
};
export type Marker = Observation & {
  id: string;
  until: number;
  sources: string[];
  road: string;
  layer: string;
  heading: number;
};
type Proof = {
  id: string;
  markerId: string;
  time: number;
  until: number;
  jpeg: string;
};
export type Ledger = { markers: Marker[]; images: Proof[] };
export function prune(data: Ledger, now: number): Ledger {
  const markers = data.markers.filter((m) => m.until > now && m.time <= now);
  return {
    markers,
    images: data.images.filter(
      (p) =>
        p.until > now &&
        p.time <= now &&
        markers.some((m) => m.id === p.markerId),
    ),
  };
}
export function record(
  data: Ledger,
  o: Observation,
  now: number,
  jpeg?: string,
): Ledger {
  const heading = bearing(o.at),
    edge = route.edges[anchor(o.at).edgeIndex];
  const until = o.time + ttl[o.kind] * hour;
  if (
    !Object.hasOwn(labels, o.kind) ||
    !Number.isFinite(o.time) ||
    o.time > now ||
    !(until > now) ||
    !edge.vehicles.includes(o.vehicle) ||
    !o.source.trim()
  )
    throw Error('Kiểm tra nguồn, xe và ngày quan sát');
  if (
    o.kind === 'speed' &&
    (!Number.isInteger(o.speed) || o.speed < 1 || o.speed > 200)
  )
    throw Error('Kiểm tra tốc độ');
  const { markers, images } = prune(data, now);
  const near = markers.filter(
    (m) =>
      m.kind === o.kind &&
      m.vehicle === o.vehicle &&
      m.road === edge.roadLinkId &&
      m.layer === edge.layer &&
      Math.abs(m.at - o.at) <= 8 &&
      Math.cos(((m.heading - heading) * Math.PI) / 180) > 0.866,
  );
  if (
    near.length > 1 ||
    near.some((m) => o.kind === 'speed' && m.speed !== o.speed)
  )
    throw Error('Mốc xung đột, cần đối chiếu lại');
  const old = near[0],
    id = old?.id ?? crypto.randomUUID();
  const marker: Marker = {
    ...o,
    id,
    until,
    heading,
    road: edge.roadLinkId,
    layer: edge.layer,
    sources: [...new Set([...(old?.sources ?? []), o.source])],
  };
  if (old && old.time > o.time) throw Error('Đã có quan sát mới hơn');
  if (jpeg) {
    if (
      !/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(jpeg) ||
      jpeg.length > 200000
    )
      throw Error('Ảnh không hợp lệ');
    images.unshift({
      markerId: id,
      id: crypto.randomUUID(),
      time: o.time,
      until,
      jpeg,
    });
  }
  return { markers: [...markers.filter((m) => m.id !== id), marker], images };
}
export function catalog(markers: Marker[], now: number) {
  const events: SafetyEvent[] = markers
    .filter((m) => m.until > now && m.time <= now)
    .map((m) => ({
      id: m.id,
      kind: 'warning',
      label:
        labels[m.kind] + (m.kind === 'speed' ? ' ' + m.speed + ' km/h' : ''),
      anchor: anchor(m.at),
      roadLinkId: m.road,
      layer: m.layer,
      vehicles: [m.vehicle],
      appliesHeading: m.heading,
      validFrom: m.time,
      validUntil: m.until,
    }));
  return {
    version: 'pilot',
    source: 'fixture' as const,
    route,
    validFrom: now,
    validUntil: now + 60000,
    events,
  };
}
export function pilotSource(data: Ledger): RoadSafetySource {
  return {
    load: async (r, signal) =>
      signal.aborted || r !== route ? null : catalog(data.markers, Date.now()),
  };
}
export function inspect(raw: unknown) {
  const source =
    raw && typeof raw === 'object' && 'elements' in raw ? 'osm' : 'mapillary';
  if (
    source === 'osm' &&
    raw &&
    typeof raw === 'object' &&
    'elements' in raw &&
    Array.isArray(raw.elements)
  ) {
    const nodes = new Map(
      raw.elements.filter((e) => e?.type === 'node').map((e) => [e.id, e]),
    );
    raw = {
      ...raw,
      elements: raw.elements.map((e) =>
        e?.type === 'way' && !e.geometry && Array.isArray(e.nodes)
          ? { ...e, geometry: e.nodes.map((id: number) => nodes.get(id)) }
          : e,
      ),
    };
  }
  return importSafetyCandidates(source, raw, Date.now());
}
export async function transact(
  change: (data: Ledger) => Ledger,
): Promise<Ledger> {
  return new Promise((resolve, reject) => {
    const open = indexedDB.open('novaway-sign-pilot', 1);
    open.onupgradeneeded = () => open.result.createObjectStore('review');
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const db = open.result,
        tx = db.transaction('review', 'readwrite'),
        store = tx.objectStore('review');
      const read = store.get('pilot');
      let result: Ledger;
      tx.onabort = () => {
        db.close();
        reject(tx.error ?? Error('Không lưu được'));
      };
      tx.oncomplete = () => {
        db.close();
        resolve(result);
      };
      read.onsuccess = () => {
        try {
          result = change(read.result ?? { markers: [], images: [] });
          store.put(result, 'pilot');
        } catch (e) {
          reject(e);
          tx.abort();
        }
      };
    };
  });
}
