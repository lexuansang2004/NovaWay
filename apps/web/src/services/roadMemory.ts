import type { MotionSample } from './deviceMotion';
import type { RoadObject } from './roadObjectDetector';
export const labels = { tjunction: 'Biển giao chữ T', stop: 'Biển STOP', light: 'Đèn giao thông', pothole: 'Ổ gà', flood: 'Ngập nước' };
export type Kind = keyof typeof labels;
type Point = { lat: number; lng: number };
export type Spot = Point & { heading: number | null; at: number; accuracy: number };
export type Source = 'osm' | 'mapillary';
type ExtractData = { bbox: number[]; date: number; points: (Point & { kind: Kind })[] };
export type Contribution = Spot & {
  checked?: number;
  votes?: number | null;
  required?: number | null;
  trust?: number;
  id: string;
  kind: 'stop' | 'light' | 'tjunction';
  mask?: string;
  state: 'waiting' | 'pending' | 'approved' | 'known' | 'rejected' | 'review' | 'expired';
  osm?: string;
  mapillary?: string;
};
export type Mark = Spot & {
  id: string;
  kind: Kind;
  expires: number;
  verified: boolean;
  last: number;
  shared?: Contribution[];
  photos: { at: number; image: string }[];
};
export type Book = { marks: Mark[]; sources: Partial<Record<Source, ExtractData>> };
const hour = 3600000;
const ttl = { tjunction: 4320, stop: 4320, light: 4320, pothole: 168, flood: 2 };
export function locate(m: MotionSample | null, now: number, manual = false): Spot | null {
  if (!m || m.discontinuity) return null;
  const { latitude: lat, longitude: lng, accuracy, timestamp: at } = m.fix,
    heading = m.heading.degrees;
  if (
    ![lat, lng, accuracy, at, now].every(Number.isFinite) ||
    Math.abs(lat) > 90 ||
    Math.abs(lng) > 180 ||
    accuracy < 0 ||
    accuracy > 15 ||
    now - at > 3000 ||
    now < at
  )
    return null;
  if (heading === null ? !manual : !Number.isFinite(heading) || heading < 0 || heading >= 360) return null;
  return { lat, lng, accuracy, at, heading };
}
export function meters(a: Point, b: Point) {
  return 111195 * Math.hypot(a.lat - b.lat, (a.lng - b.lng) * Math.cos((a.lat * Math.PI) / 180));
}
function aligned(a: Spot, b: Spot) {
  return a.heading === null || b.heading === null
    ? a.heading === b.heading
    : Math.cos(((a.heading - b.heading) * Math.PI) / 180) > 0.866;
}
export function parseExtract(text: string, source: Source, now: number): ExtractData {
  const { bbox, features, asOf, type, provider } = JSON.parse(text);
  const date = Date.parse(asOf);
  if (
    provider !== source ||
    type !== 'FeatureCollection' ||
    !Array.isArray(bbox) ||
    bbox.length !== 4 ||
    !bbox.every(Number.isFinite) ||
    bbox[0] >= bbox[2] ||
    bbox[1] >= bbox[3] ||
    bbox[0] < -180 ||
    bbox[2] > 180 ||
    bbox[1] < -90 ||
    bbox[3] > 90 ||
    !Number.isFinite(date) ||
    date > now ||
    now - date > 720 * hour ||
    !Array.isArray(features) ||
    features.length > 10000
  )
    throw Error('extract');
  const points = features.map((f) => {
    const [lng, lat] = f.geometry.coordinates,
      p = f.properties;
    const kind =
      p.kind ??
      (/^(?:VN:)?W\.?205d$/i.test(p.traffic_sign) || /^warning--t-(?:intersection|junction|roads?)(?:--|$)/.test(p.value)
        ? 'tjunction' : p.highway === 'stop' || p.traffic_sign === 'stop' || p.value === 'regulatory--stop--g1'
        ? 'stop'
        : p.highway === 'traffic_signals' || p.value === 'object--traffic-light'
          ? 'light'
          : null);
    if (
      f.geometry.type !== 'Point' ||
      typeof kind !== 'string' ||
      !Object.hasOwn(labels, kind) ||
      ![lat, lng].every(Number.isFinite) ||
      lng < bbox[0] ||
      lng > bbox[2] ||
      lat < bbox[1] ||
      lat > bbox[3]
    )
      throw Error('point');
    return { lat, lng, kind: kind as Kind };
  });
  return { points, date, bbox };
}
export function compare(book: Book, spot: Point, kind: Kind, now: number) {
  let complete = true;
  for (const key of ['osm', 'mapillary'] as const) {
    const s = book.sources[key];
    if (!s || now < s.date || now - s.date > 720 * hour) {
      complete = false;
      continue;
    }
    if (s.points.some((p) => p.kind === kind && meters(p, spot) <= 35)) return 'known';
    const [w, south, e, n] = s.bbox;
    if (
      Math.min(
        spot.lat - south,
        n - spot.lat,
        Math.cos((spot.lat * Math.PI) / 180) * Math.min(spot.lng - w, e - spot.lng),
      ) *
        111195 <
      35
    )
      complete = false;
  }
  return complete ? 'missing' : 'pending';
}
export function record(book: Book, p: Spot, kind: Kind, image?: string, share?: Contribution) {
  if (!share && compare(book, p, kind, p.at) === 'known') return 'known';
  let m = book.marks.find((a) => a.kind === kind && a.expires > p.at && aligned(a, p) && meters(a, p) <= 25);
  if (m && p.at - m.last < 60000) return 'duplicate';
  if (!m) {
    if (book.marks.length >= 500) return 'full';
    m = {
      ...p,
      kind,
      id: crypto.randomUUID(),
      expires: p.at + ttl[kind] * hour,
      last: p.at,
      verified: false,
      photos: [],
    };
    book.marks.unshift(m);
  }
  m.last = p.at;
  if (share) (m.shared ??= []).push(share);
  if (image) m.photos = [{ at: p.at, image }, ...m.photos].slice(0, 5);
  return 'saved';
}
export function transact(uid: string, edit?: (book: Book) => void): Promise<Book> {
  return new Promise((resolve, reject) => {
    if (!uid) return reject(Error('user'));
    const req = indexedDB.open('novaway-road-memory', 1);
    req.onupgradeneeded = () => req.result.createObjectStore('accounts');
    req.onerror = () => reject(req.error);
    req.onblocked = () => reject(Error('blocked'));
    req.onsuccess = () => {
      const db = req.result,
        tx = db.transaction('accounts', 'readwrite'),
        store = tx.objectStore('accounts'),
        r = store.get(uid);
      let book: Book;
      tx.onabort = () => {
        db.close();
        reject(tx.error);
      };
      tx.oncomplete = () => {
        db.close();
        resolve(book);
      };
      r.onsuccess = () => {
        book = r.result ?? { marks: [], sources: {} };
        const old = book.marks.length;
        book.marks = book.marks.filter((m) => m.expires > Date.now());
        try {
          edit?.(book);
          if (edit || old !== book.marks.length) store.put(book, uid);
        } catch {
          tx.abort();
        }
      };
    };
  });
}
export function detector() {
  let prev: RoadObject | undefined,
    count = 0,
    last = -Infinity;
  return (objects: RoadObject[], at: number) => {
    const box = objects
      .filter((b) => (b.kind === 'stop sign' || b.kind === 'traffic light') && Math.min(b.width, b.height) >= 32)
      .sort((a, b) => b.width - a.width)[0];
    count =
      box &&
      prev &&
      at > last &&
      at - last < 850 &&
      prev.kind === box.kind &&
      Math.abs(prev.width - box.width) < box.width * 0.35 &&
      Math.hypot(prev.x - box.x, prev.y - box.y) < box.width * 0.5
        ? count + 1
        : 1;
    prev = box;
    last = at;
    return count >= 3 ? box : undefined;
  };
}
// Only render the illuminated/red pattern. No camera frame, metadata or original crop in storage.
export function proof(v: HTMLVideoElement, b: RoadObject | (Pick<RoadObject, 'x'|'y'|'width'|'height'> & {kind: 'tjunction'}), objects: RoadObject[]) {
  if (
    objects.some(
      (o) => o !== b && o.x < b.x + b.width && b.x < o.x + o.width && o.y < b.y + b.height && b.y < o.y + o.height,
    )
  )
    return;
  try {
    const c = document.createElement('canvas');
    c.width = c.height = 48;
    const g = c.getContext('2d')!;
    g.drawImage(v, b.x, b.y, b.width, b.height, 0, 0, 48, 48);
    const data = g.getImageData(0, 0, 48, 48);
    let colored = 0;
    for (let i = 0; i < data.data.length; i += 4) {
      const [r, green, blue] = data.data.subarray(i, i + 3);
      const red = r > 95 && r > green * 1.45 && r > blue * 1.35;
      const amber = b.kind === 'tjunction' && r > 85 && green > 57 && r > blue * 1.35 && green > blue * 1.19 && r > green;
      const signal =
        b.kind === 'traffic light' &&
        ((green > 140 && green > r * 1.4 && green > blue * 1.25) || (r > 160 && green > 115 && blue < 70));
      if (red || amber || signal) colored++;
      data.data.set(red || amber || signal ? [255, 255, 255, 255] : [10, 26, 44, 255], i);
    }
    g.putImageData(data, 0, 0);
    if (colored >= 24 && colored < 2200) return c.toDataURL('image/png');
  } catch {
    return;
  }
}
