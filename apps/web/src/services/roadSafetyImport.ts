import type { LatLng } from '@/components/map/TripMap';
import { safetyBearing } from './roadSafety';

export interface SafetyCandidate {
  sourceId: string; sourceUrl: string; geometry: LatLng[]; description: string;
  limitKmh: number | null; travelHeading: number | null; observedAt: number | null; issues: string[];
}
export interface SafetyCandidateBatch {
  source: 'osm' | 'mapillary'; fetchedAt: number; attribution: string;
  candidates: SafetyCandidate[]; rejected: number; truncated: boolean;
}
type RecordValue = Record<string, unknown>;
const record = (v: unknown): v is RecordValue => !!v && typeof v === 'object' && !Array.isArray(v);
const finite = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const label = (v: unknown) => typeof v === 'string' ? v.trim().slice(0, 160) : '';
const id = (v: unknown) => (typeof v === 'string' || (finite(v) && Number.isSafeInteger(v) && v > 0)) && /^[\w:-]{1,100}$/.test(String(v)) ? String(v) : null;
const coordinate = (lat: unknown, lng: unknown): LatLng | null => finite(lat) && finite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180 ? [lat, lng] : null;
const observed = (value: unknown, fetched: number) => {
  const n = finite(value) ? value : typeof value === 'string' && /^\d{4}-\d{2}-\d{2}T/.test(value) ? Date.parse(value) : NaN;
  return Number.isFinite(n) && n > 0 && n <= fetched + 1000 ? n : null;
};
export function observedSpeedLimit(value: unknown): number | null {
  if (typeof value !== 'string' || value.length > 40) return null;
  const m = value.trim().match(/^(\d+(?:\.\d+)?)\s*(km\/h|kph|mph)?$/i);
  if (!m) return null;
  const speed = Number(m[1]) * (m[2]?.toLowerCase() === 'mph' ? 1.609344 : 1);
  return speed > 0 && speed <= 200 ? speed : null;
}
function facing(value: unknown): number | null {
  const cardinals: Record<string, number> = { N: 0, NE: 45, E: 90, SE: 135, S: 180, SW: 225, W: 270, NW: 315 };
  const s = label(value).toUpperCase();
  if (Object.hasOwn(cardinals, s)) return cardinals[s];
  return /^(\d+(?:\.\d+)?)$/.test(s) && Number(s) < 360 ? Number(s) : null;
}
function osmCandidate(v: unknown): SafetyCandidate | null | false {
  if (!record(v) || !record(v.tags)) return false;
  const tags = v.tags, keys = Object.keys(tags);
  if (!keys.some(k => /^(traffic_sign|maxspeed)(:|$)/.test(k))) return false;
  const sourceId = id(v.id);
  if (!sourceId || !/^[1-9]\d*$/.test(sourceId) || !Number.isSafeInteger(Number(sourceId)) || !['node', 'way', 'relation'].includes(String(v.type))) return null;
  let geometry: LatLng[] = [];
  if (v.type === 'node') { const p = coordinate(v.lat, v.lon); if (p) geometry = [p]; }
  if (v.type === 'way' && Array.isArray(v.geometry) && v.geometry.length >= 2 && v.geometry.length <= 2000) {
    const points = v.geometry.map(p => record(p) ? coordinate(p.lat, p.lon) : null);
    if (points.every(p => p !== null)) geometry = points as LatLng[];
  }
  if (!geometry.length) return null;
  const issues = ['Chưa đối chứng thực địa', 'Chưa gắn chắc đoạn đường/loại xe/tầng/phạm vi hiệu lực'];
  const hasConditions = keys.some(k => /^maxspeed:/.test(k) || /^traffic_sign:.*(conditional|lanes|vehicle)/.test(k));
  if (hasConditions) issues.push('Có biến thể theo chiều/xe/làn/điều kiện; chưa được giải nghĩa');
  const limitKmh = hasConditions ? null : observedSpeedLimit(tags.maxspeed);
  if (keys.some(k => /^maxspeed(:|$)/.test(k)) && limitKmh === null) issues.push('Chưa có giới hạn số áp dụng chung');
  let travelHeading: number | null = null;
  if (v.type === 'node' && keys.some(k => /^traffic_sign(:|$)/.test(k))) {
    const direction = facing(tags.direction);
    if (direction !== null) travelHeading = (direction + 180) % 360;
  } else if (geometry.length === 2 && (geometry[0][0] !== geometry[1][0] || geometry[0][1] !== geometry[1][1])) {
    const forward = Object.hasOwn(tags, 'traffic_sign:forward'), backward = Object.hasOwn(tags, 'traffic_sign:backward');
    if (forward !== backward) travelHeading = (safetyBearing(geometry[0], geometry[1]) + (backward ? 180 : 0)) % 360;
  }
  if (travelHeading === null) issues.push('Chưa rõ chiều lưu thông chịu tác dụng');
  // OSM edit timestamps do not establish when a sign was observed on the road.
  const observedAt = null;
  if (observedAt === null) issues.push('Chưa có ngày quan sát được xác nhận');
  return { sourceId: `osm:${v.type}:${sourceId}`, sourceUrl: `https://www.openstreetmap.org/${v.type}/${sourceId}`, geometry,
    description: label(tags.traffic_sign) || label(tags['traffic_sign:forward']) || label(tags['traffic_sign:backward']) || 'Giới hạn tốc độ được gắn trên đường', limitKmh, travelHeading, observedAt, issues };
}
function mapillaryCandidate(v: unknown, fetchedAt: number): SafetyCandidate | null {
  if (!record(v) || v.type !== 'Feature' || !record(v.geometry) || v.geometry.type !== 'Point' || !Array.isArray(v.geometry.coordinates) || v.geometry.coordinates.length !== 2 || !record(v.properties)) return null;
  const p = coordinate(v.geometry.coordinates[1], v.geometry.coordinates[0]), sourceId = id(v.id ?? v.properties.id);
  if (!p || !sourceId) return null;
  const observedAt = observed(v.properties.last_seen_at, fetchedAt);
  return { sourceId: 'mapillary:' + sourceId, sourceUrl: 'https://www.mapillary.com/app/', geometry: [p],
    description: label(v.properties.object_value ?? v.properties.value) || 'Quan sát feature chưa phân loại', limitKmh: null, travelHeading: null, observedAt,
    issues: ['Chưa xác nhận quyền phát hành catalog', 'Chưa đối chứng thực địa', 'Chưa gắn đoạn đường/chiều/xe/tầng/hiệu lực', ...(observedAt === null ? ['Chưa có ngày quan sát được xác nhận'] : [])] };
}
/** Observations are deliberately not SafetyCatalogs and cannot enter the live alert engine. */
export function importSafetyCandidates(source: SafetyCandidateBatch['source'], raw: unknown, fetchedAt: number): SafetyCandidateBatch {
  if (!record(raw) || !finite(fetchedAt) || fetchedAt <= 0 || fetchedAt > 253402300799999 || !['osm', 'mapillary'].includes(source)) throw new Error('Snapshot không hợp lệ.');
  const items = source === 'osm' ? raw.elements : raw.type === 'FeatureCollection' ? raw.features : null;
  if (!Array.isArray(items) || (source === 'osm' && raw.remark)) throw new Error('Snapshot thiếu hoặc không hoàn chỉnh.');
  const candidates: SafetyCandidate[] = [], ids = new Set<string>(); let rejected = 0, truncated = items.length > 5000;
  for (const value of items.slice(0, 5000)) {
    if (candidates.length >= 2000) { truncated = true; break; }
    const candidate = source === 'osm' ? osmCandidate(value) : mapillaryCandidate(value, fetchedAt);
    if (candidate === false) continue;
    if (!candidate || ids.has(candidate.sourceId)) { rejected++; continue; }
    ids.add(candidate.sourceId); candidates.push(candidate);
  }
  return { source, fetchedAt, attribution: source === 'osm' ? '© OpenStreetMap contributors · ODbL' : 'Mapillary · nguồn quan sát, quyền phát hành chưa xác nhận', candidates, rejected, truncated };
}
