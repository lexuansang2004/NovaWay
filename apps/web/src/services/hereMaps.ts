import type { StyleSpecification } from 'maplibre-gl';

export type HereMapMode = 'street' | 'night' | 'satellite';
export const HERE_STYLES: Record<HereMapMode, string> = {
  street: 'explore.day', night: 'explore.night', satellite: 'explore.satellite.day',
};
export const HERE_NOTICES_URL = 'https://legal.here.com/en-gb/terms/general-content-supplier-terms-and-notices';
const ORIGIN = 'https://maps.hereapi.com';
export interface MapBounds { west: number; south: number; east: number; north: number }
interface Supplier { label: string; minLevel: number; maxLevel: number; boundingBoxes: MapBounds[] }
export interface HereCopyrights {
  copyrights: Record<string, Supplier[]>;
  resources: { base: { styles: Record<string, string[]> } };
}

export function configuredHereKey(value: unknown): string | null {
  return typeof value === 'string' && value.trim() ? value.trim() : null;
}

export function configuredHereOrigin(value: unknown): string {
  if (value === undefined || value === '') return ORIGIN;
  if (value === '/here') return value;
  throw new Error('Unsupported HERE endpoint configuration');
}

export function hereCopyrightUrl(key: string, origin = ORIGIN): string {
  const endpoint = configuredHereOrigin(origin === ORIGIN ? undefined : origin);
  return `${endpoint}/v3/copyright?${new URLSearchParams({ apiKey: endpoint === '/here' ? 'local-budget-proxy' : key })}`;
}

export function hereTileUrl(key: string, mode: HereMapMode, origin = ORIGIN): string {
  const format = mode === 'satellite' ? 'jpeg' : 'png';
  const endpoint = configuredHereOrigin(origin === ORIGIN ? undefined : origin);
  const params = new URLSearchParams({ apiKey: endpoint === '/here' ? 'local-budget-proxy' : key, style: HERE_STYLES[mode], size: '512', ppi: '200', lang: 'vi' });
  return `${endpoint}/v3/base/mc/{z}/{x}/{y}/${format}?${params}`;
}

export function createHereStyle(key: string | null, mode: HereMapMode, ready: boolean, revision = 0, origin = ORIGIN, fallbackRevision?: number, fallbackMode: HereMapMode = mode): StyleSpecification {
  const entries = key && ready ? new Map([
    ...(fallbackRevision === undefined ? [] : [[`here-${fallbackMode}-${fallbackRevision}`, fallbackMode] as const]),
    [`here-${mode}-${revision}`, mode] as const,
  ]) : new Map<string, HereMapMode>();
  const sources: StyleSpecification['sources'] = {};
  for (const [id, sourceMode] of entries) sources[id] = { type: 'raster', tiles: [hereTileUrl(key!, sourceMode, origin)], tileSize: 512, minzoom: 0, maxzoom: 20 };
  return {
    version: 8,
    sources,
    layers: [
      { id: 'map-background', type: 'background', paint: { 'background-color': mode === 'night' ? '#152437' : '#e8eef1' } },
      ...[...entries.keys()].map(id => ({ id, type: 'raster' as const, source: id, paint: { 'raster-fade-duration': 0 } })),
    ],
  };
}

function record(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
function finite(value: unknown): value is number { return typeof value === 'number' && Number.isFinite(value); }
function validBox(value: unknown): value is MapBounds {
  return record(value) && finite(value.west) && finite(value.east) && finite(value.south) && finite(value.north)
    && Math.abs(value.west) <= 180 && Math.abs(value.east) <= 180 && value.south >= -90 && value.north <= 90 && value.south <= value.north;
}

export function parseHereCopyrights(value: unknown): HereCopyrights {
  const invalid = () => new Error('HERE copyright metadata unavailable');
  if (!record(value) || !record(value.copyrights) || !record(value.resources)
    || !record(value.resources.base) || !record(value.resources.base.styles)) throw invalid();
  const styles: Record<string, string[]> = {};
  const copyrights: Record<string, Supplier[]> = Object.create(null) as Record<string, Supplier[]>;
  for (const style of Object.values(HERE_STYLES)) {
    const groups = value.resources.base.styles[style];
    if (!Array.isArray(groups) || !groups.every(g => typeof g === 'string')) throw invalid();
    styles[style] = groups;
    for (const group of groups) {
      const entries = value.copyrights[group];
      if (!Array.isArray(entries)) throw invalid();
      copyrights[group] = entries.map(entry => {
        if (!record(entry) || typeof entry.label !== 'string' || !entry.label.trim()
          || !finite(entry.minLevel) || !finite(entry.maxLevel) || entry.minLevel > entry.maxLevel
          || !Array.isArray(entry.boundingBoxes) || !entry.boundingBoxes.every(validBox)) throw invalid();
        return { label: entry.label, minLevel: entry.minLevel, maxLevel: entry.maxLevel, boundingBoxes: entry.boundingBoxes };
      });
    }
  }
  return { copyrights, resources: { base: { styles } } };
}

function segments(west: number, east: number): [number, number][] {
  if (Math.abs(east - west) >= 360) return [[-180, 180]];
  const wrap = (n: number) => ((n + 180) % 360 + 360) % 360 - 180;
  const w = wrap(west), e = east === 180 ? 180 : wrap(east);
  return w <= e ? [[w, e]] : [[w, 180], [-180, e]];
}
function intersects(a: MapBounds, b: MapBounds): boolean {
  return a.south <= b.north && a.north >= b.south
    && segments(a.west, a.east).some(x => segments(b.west, b.east).some(y => x[0] <= y[1] && x[1] >= y[0]));
}
function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
}

export function hereAttribution(data: HereCopyrights, mode: HereMapMode, bounds: MapBounds, zoom: number, year: number): string {
  const labels = new Set<string>();
  for (const group of data.resources.base.styles[HERE_STYLES[mode]]) {
    for (const supplier of data.copyrights[group]) {
      if (zoom >= supplier.minLevel && zoom <= supplier.maxLevel
        && (!supplier.boundingBoxes.length || supplier.boundingBoxes.some(box => intersects(box, bounds)))) labels.add(supplier.label);
    }
  }
  return `© ${year} HERE${labels.size ? ', ' + [...labels].map(escapeHtml).join(', ') : ''} · <a href="${HERE_NOTICES_URL}" target="_blank" rel="noopener noreferrer">Điều khoản bản đồ</a>`;
}

const cache = new Map<string, { data: HereCopyrights; expires: number }>();
export function hasFreshHereCopyrights(key: string, origin = ORIGIN): boolean {
  return (cache.get(hereCopyrightUrl(key, origin))?.expires ?? 0) > Date.now();
}
export async function loadHereCopyrights(key: string, signal: AbortSignal, origin = ORIGIN): Promise<HereCopyrights> {
  const url = hereCopyrightUrl(key, origin);
  const previous = cache.get(url);
  if (previous && previous.expires > Date.now()) return previous.data;
  const response = await fetch(url, { signal });
  if (!response.ok) throw new Error('HERE copyright metadata unavailable');
  const data = parseHereCopyrights(await response.json());
  cache.set(url, { data, expires: Date.now() + 24 * 60 * 60 * 1000 });
  return data;
}
