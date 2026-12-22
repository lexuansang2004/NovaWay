export type Point = { lat: number; lng: number };
export type Kind = 'stop' | 'light' | 'tjunction';
export type Reading = Point & { kind: Kind };
export type Check = 'hit' | 'miss' | 'unknown';
export type Source = (bbox: string) => Promise<Reading[]>;
function point(lat: number, lng: number, kind: Kind): Reading {
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lng) > 180 || Math.abs(lat) > 90) throw Error();
  return { lat, lng, kind };
}
async function data(url: string, headers: Record<string, string> = {}) {
  const r = await fetch(url, { headers, signal: AbortSignal.timeout(25000), redirect: 'error' });
  if (!r.ok) throw Error();
  return r.json();
}
export function overpass(endpoint: string): Source {
  return async (bbox) => {
    const [w, s, e, n] = bbox.split(',');
    const box = [s, w, n, e].join(',');
    const q =
      '[out:json][timeout:20];(node["highway"~"^(stop|traffic_signals)$"](' +
      box +
      ');node["traffic_sign"](' +
      box +
      '););out body 501;';
    const result = await data(endpoint + '?data=' + encodeURIComponent(q), {
      'User-Agent': 'NovaWay-RoadMemory/1.1 (+https://github.com/lexuansang2004/NovaWay)',
      Accept: 'application/json',
    });
    if (result.remark || !Array.isArray(result.elements) || result.elements.length > 500) throw Error();
    const rows: Reading[] = [];
    for (const item of result.elements) {
      if (item.type !== 'node' || !item.tags) throw Error();
      if (/(^|[;,])(?:VN:)?W\.?205d($|[;,])/i.test(item.tags.traffic_sign ?? ''))
        rows.push(point(item.lat, item.lon, 'tjunction'));
      if (item.tags.highway === 'traffic_signals') rows.push(point(item.lat, item.lon, 'light'));
      if (
        item.tags.highway === 'stop' ||
        /(^|[;,:])(stop|vn:p\\.122|p\\.122|vn:122)($|[;,])/i.test(item.tags.traffic_sign ?? '')
      )
        rows.push(point(item.lat, item.lon, 'stop'));
    }
    return rows;
  };
}
export function mapillary(token?: string): Source {
  return async (bbox) => {
    if (!token) throw Error();
    const result = await data(
      'https://graph.mapillary.com/map_features?' +
        new URLSearchParams({ bbox, fields: 'id,geometry,object_value', limit: '500' }),
      { Authorization: 'OAuth ' + token },
    );
    if (result.error || result.paging?.next || !Array.isArray(result.data) || result.data.length >= 500)
      throw Error();
    const rows: Reading[] = [];
    for (const item of result.data) {
      if (typeof item.object_value !== 'string' || item.geometry?.type !== 'Point') throw Error();
      const [lng, lat] = item.geometry.coordinates;
      if (/^warning--t-(?:intersection|junction|roads?)(?:--|$)/.test(item.object_value)) rows.push(point(lat, lng, 'tjunction'));
      if (/^regulatory--stop(?:--|$)/.test(item.object_value)) rows.push(point(lat, lng, 'stop'));
      if (/(?:^|--)traffic-light(?:--|$)/.test(item.object_value)) rows.push(point(lat, lng, 'light'));
    }
    return rows;
  };
}
function near(a: Point, b: Point) {
  return 111195 * Math.hypot(a.lat - b.lat, (a.lng - b.lng) * Math.cos((a.lat * Math.PI) / 180)) <= 35;
}
export class Catalog {
  private cache = new Map<string, { until: number; read: Promise<Reading[] | null> }>();
  private sources: Source[];
  constructor(osm: Source, map: Source) {
    this.sources = [osm, map];
  }
  async check(p: Reading) {
    const x = Math.round(p.lng * 1000) / 1000,
      y = Math.round(p.lat * 1000) / 1000;
    const bbox = [x - 0.003, y - 0.002, x + 0.003, y + 0.002].map((v) => v.toFixed(3)).join(',');
    const [osm, mapillary] = await Promise.all(
      this.sources.map(async (source, i): Promise<Check> => {
        const key = i + ':' + bbox;
        let entry = this.cache.get(key);
        if (!entry || entry.until < Date.now()) {
          if (this.cache.size >= 128) this.cache.delete(this.cache.keys().next().value!);
          entry = { until: Date.now() + 600000, read: source(bbox).catch(() => null) };
          this.cache.set(key, entry);
        }
        const features = await entry.read;
        if (!features) return 'unknown';
        return features.some((f) => f.kind === p.kind && near(f, p)) ? 'hit' : 'miss';
      }),
    );
    const state =
      osm === 'hit' || mapillary === 'hit' ? 'known' : osm === 'miss' && mapillary === 'miss' ? 'review' : 'pending';
    return { osm, mapillary, state };
  }
}
