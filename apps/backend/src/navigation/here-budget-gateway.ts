import * as fs from 'node:fs';
import { createHash, timingSafeEqual } from 'node:crypto';

interface Ledger { version: number; limit: number; used: number; keyHash: string; createdAt: string; navUsed?: number; mapLimit?: number; navLimit?: number }
interface Result { status: number; type?: string; body?: Buffer; maxAge?: number; budgetExhausted?: true }
interface Target { url: URL; kind: 'tile' | 'copyright' | 'navigation' }
interface Options { key: string; ledgerFile: string; initialize?: boolean; internalToken?: string; trafficSignsEnabled?: boolean; transport?: typeof fetch }
const marker = 'local-budget-proxy';
function readLedger(file: string, keyHash: string): Ledger {
  const x = JSON.parse(fs.readFileSync(file, 'utf8')) as Ledger;
  const legacy = x.version === 1 && x.limit === 500 && x.mapLimit === undefined && x.navLimit === undefined;
  const reserved = x.version === 2 && x.limit === 1000 && x.mapLimit === 950 && x.navLimit === 50 && Number.isInteger(x.navUsed);
  if ((!legacy && !reserved) || x.keyHash !== keyHash || !Number.isInteger(x.used) || x.used < 0 || x.used > x.limit || typeof x.createdAt !== 'string'
    || !Number.isInteger(x.navUsed ?? 0) || (x.navUsed ?? 0) < 0 || (x.navUsed ?? 0) > (reserved ? 50 : 20) || (x.navUsed ?? 0) > x.used
    || (reserved && x.used - x.navUsed! > 950)) throw Error('Invalid local budget');
  return x;
}

/** Explicit one-time operator migration, never triggered by a browser request. */
export function upgradeHereBudget({ key, ledgerFile, expectedUsed, expectedNavUsed }: { key: string; ledgerFile: string; expectedUsed: number; expectedNavUsed: number }) {
  if (typeof key !== 'string' || key.length < 20) throw Error('HERE server key unavailable');
  const lockFile = ledgerFile + '.lock', lock = fs.openSync(lockFile, 'wx'); fs.writeFileSync(lock, String(process.pid));
  try {
    const original = readLedger(ledgerFile, createHash('sha256').update(key).digest('hex'));
    if (original.version !== 1 || original.used !== expectedUsed || (original.navUsed ?? 0) !== expectedNavUsed) throw Error('Budget changed since review');
    fs.writeFileSync(ledgerFile + '.v1-backup', fs.readFileSync(ledgerFile), { flag: 'wx' });
    const upgraded: Ledger = { ...original, version: 2, limit: 1000, mapLimit: 950, navLimit: 50, navUsed: original.navUsed ?? 0 };
    fs.writeFileSync(ledgerFile + '.upgrade-next', JSON.stringify(upgraded, null, 2), { flag: 'wx' });
    fs.renameSync(ledgerFile + '.upgrade-next', ledgerFile);
    return { used: upgraded.used, navUsed: upgraded.navUsed, limit: upgraded.limit, mapLimit: 950, navLimit: 50 };
  } finally { fs.closeSync(lock); fs.unlinkSync(lockFile); }
}
function point(value: string | null): boolean {
  const parts = value?.split(',');
  return !!parts && parts.length === 2 && parts.every(x => x.trim() !== '' && Number.isFinite(Number(x))) && Math.abs(Number(parts[0])) <= 90 && Math.abs(Number(parts[1])) <= 180;
}

/** Shared fail-closed loopback gateway. No location/query/response persistence. */
export function createGateway({ key, ledgerFile, initialize = false, internalToken, trafficSignsEnabled = false, transport = fetch }: Options) {
  if (typeof key !== 'string' || key.length < 20) throw Error('HERE server key unavailable');
  const keyHash = createHash('sha256').update(key).digest('hex');
  const read = () => readLedger(ledgerFile, keyHash);
  if (initialize) fs.writeFileSync(ledgerFile, JSON.stringify({ version: 1, limit: 500, used: 0, keyHash, createdAt: new Date().toISOString() }), { flag: 'wx' });
  read();
  const lockFile = ledgerFile + '.lock', lock = fs.openSync(lockFile, 'wx'); fs.writeFileSync(lock, String(process.pid));
  let closed = false, metadata: { expires: number; promise: Promise<Result> } | undefined;
  const tiles = new Map<string, { expires: number; promise: Promise<Result> }>();
  const authorized = (token?: string) => !!internalToken && /^[a-f0-9]{64}$/.test(internalToken) && typeof token === 'string'
    && /^[a-f0-9]{64}$/.test(token) && timingSafeEqual(Buffer.from(token), Buffer.from(internalToken));
  function reserve(nav: boolean): boolean {
    const x = read();
    if (x.used >= x.limit || (nav && (x.navUsed ?? 0) >= (x.navLimit ?? 20)) || (!nav && x.version === 2 && x.used - x.navUsed! >= x.mapLimit!)) return false;
    x.used++; if (nav) x.navUsed = (x.navUsed ?? 0) + 1;
    fs.writeFileSync(ledgerFile + '.next', JSON.stringify(x, null, 2)); fs.renameSync(ledgerFile + '.next', ledgerFile); return true;
  }
  function allowed(raw: string): Target | null {
    if (!raw.startsWith('/')) return null;
    const url = new URL(raw, 'http://localhost'), keys = [...url.searchParams.keys()], p = url.searchParams;
    if (p.get('apiKey') !== marker || new Set(keys).size !== keys.length) return null;
    let upstream: URL;
    if (url.pathname === '/here/navigation/geocode' || url.pathname === '/here/navigation/discover') {
      const discover = url.pathname.endsWith('/discover');
      if (!keys.every(k => ['apiKey', 'q', 'in', 'limit', 'lang', ...(discover ? ['at'] : [])].includes(k)) || (p.get('q')?.trim().length ?? 0) < 3 || p.get('q')!.length > 160
        || p.get('in') !== 'countryCode:VNM' || p.get('limit') !== '5' || p.get('lang') !== 'vi-VN') return null;
      if (discover && !point(p.get('at'))) return null;
      upstream = new URL(discover ? 'https://discover.search.hereapi.com/v1/discover' : 'https://geocode.search.hereapi.com/v1/geocode');
    } else if (url.pathname === '/here/navigation/routes') {
      if (!keys.every(k => ['apiKey', 'origin', 'destination', 'transportMode', 'routingMode', 'return', 'spans', 'alternatives', 'lang', 'units', 'departureTime', 'traffic[mode]', 'scooter[allowHighway]', 'avoid[features]'].includes(k))
        || !point(p.get('origin')) || !point(p.get('destination')) || !['car', 'scooter'].includes(p.get('transportMode') ?? '')
        || (p.has('spans') && p.get('spans') !== 'maxSpeed')
        || p.get('routingMode') !== 'fast' || p.get('return') !== 'polyline,summary,actions,instructions' || p.get('alternatives') !== '2'
        || p.get('lang') !== 'vi' || p.get('units') !== 'metric' || p.get('departureTime') !== 'any' || p.get('traffic[mode]') !== 'disabled') return null;
      if (p.get('transportMode') === 'scooter' ? p.get('scooter[allowHighway]') !== 'false' || p.get('avoid[features]') !== 'controlledAccessHighway' : p.has('scooter[allowHighway]') || p.has('avoid[features]')) return null;
      upstream = new URL('https://router.hereapi.com/v8/routes');
    } else if (trafficSignsEnabled && url.pathname === '/here/navigation/traffic-signs') {
      const refs = p.get('segmentRefs');
      // Accept short, explicitly directed topology references on this operator-only path.
      if (keys.length !== 3 || p.get('transportMode') !== 'car' || !refs || refs.length > 4096 ||
          !refs.split(';').every(ref => {
            const match = /^here:cm:segment:[1-9]\d{0,18}#[+-](0(?:\.\d{1,16})?|1)\.\.(0(?:\.\d{1,16})?|1)$/.exec(ref);
            return !!match && Number(match[1]) < Number(match[2]);
          })) return null;
      upstream = new URL('https://smap.hereapi.com/v8/maps/attributes/path');
      p.set('attributes', 'TRAFFIC_SIGN_FCn(*)');
    } else {
      if (url.pathname === '/here/v3/copyright') {
        if (!keys.every(k => k === 'apiKey')) return null;
        upstream = new URL('/v3/copyright', 'https://maps.hereapi.com'); upstream.search = url.search; upstream.searchParams.set('apiKey', key);
        return { url: upstream, kind: 'copyright' };
      }
      const m = url.pathname.match(/^\/here\/v3\/base\/mc\/(\d{1,2})\/(\d{1,7})\/(\d{1,7})\/(png|jpeg)$/);
      if (!m || !keys.every(k => ['apiKey', 'style', 'size', 'ppi', 'lang'].includes(k))) return null;
      const z = Number(m[1]), x = Number(m[2]), y = Number(m[3]), style = p.get('style');
      if (z > 20 || x >= 2 ** z || y >= 2 ** z || !['explore.day', 'explore.night', 'explore.satellite.day'].includes(style ?? '') || p.get('size') !== '512' || p.get('ppi') !== '200' || p.get('lang') !== 'vi' || (style === 'explore.satellite.day' ? m[4] !== 'jpeg' : m[4] !== 'png')) return null;
      upstream = new URL(url.pathname.slice(5), 'https://maps.hereapi.com'); upstream.search = url.search; upstream.searchParams.set('apiKey', key);
      return { url: upstream, kind: 'tile' };
    }
    upstream.search = url.search; upstream.searchParams.set('apiKey', key); return { url: upstream, kind: 'navigation' };
  }
  async function retrieve(target: Target): Promise<Result> {
    if (closed) return { status: 503 };
    try { if (!reserve(target.kind === 'navigation')) return { status: 429, budgetExhausted: true }; } catch { return { status: 503 }; }
    try {
      const response = await transport(target.url, { method: 'GET', redirect: 'error', signal: AbortSignal.timeout(12000) });
      if (!response.ok) return { status: [401, 403, 429].includes(response.status) ? response.status : 502 };
      const type = (response.headers.get('content-type') ?? '').split(';')[0];
      if (!(target.kind === 'tile' ? ['image/png', 'image/jpeg'].includes(type) : type === 'application/json') || !response.body) return { status: 502 };
      const reader = response.body.getReader(), chunks: Buffer[] = []; let size = 0;
      for (;;) { const { done, value } = await reader.read(); if (done) break; size += value.byteLength; if (size > 4 * 1024 * 1024) { await reader.cancel(); return { status: 502 }; } chunks.push(Buffer.from(value)); }
      const cacheControl = response.headers.get('cache-control') ?? '';
      const maxAge = target.kind === 'navigation' || /(?:no-store|no-cache)/i.test(cacheControl) ? 0 : Math.min(86400, Number(cacheControl.match(/(?:^|[,\s])max-age=(\d+)/)?.[1] ?? 0));
      return { status: 200, type, body: Buffer.concat(chunks), maxAge };
    } catch { return { status: 502 }; }
  }
  return {
    async request(raw: string, auth: { internalToken?: string } = {}): Promise<Result> {
      let target: Target | null; try { target = allowed(raw); } catch { return { status: 400 }; }
      if (!target) return { status: 400 };
      if (target.kind === 'navigation') return authorized(auth.internalToken) ? retrieve(target) : { status: 403 };
      if (target.kind === 'tile') {
        const cached = tiles.get(raw); if (cached && cached.expires > Date.now()) return cached.promise;
        const entry = { expires: Infinity, promise: retrieve(target) }; tiles.set(raw, entry);
        const result = await entry.promise; entry.expires = result.status === 200 ? Date.now() + result.maxAge! * 1000 : 0;
        if (entry.expires <= Date.now()) tiles.delete(raw); while (tiles.size > 64) tiles.delete(tiles.keys().next().value!); return result;
      }
      if (metadata && metadata.expires > Date.now()) return metadata.promise;
      const entry = { expires: Date.now() + 86400000, promise: retrieve(target) }; metadata = entry;
      const result = await entry.promise; if (result.status !== 200 && metadata === entry) metadata = undefined; return result;
    },
    status() { const x = read(), navLimit = x.navLimit ?? 20; return { limit: x.limit, used: x.used, remaining: x.limit - x.used, navigation: { limit: navLimit, used: x.navUsed ?? 0, remaining: navLimit - (x.navUsed ?? 0), enabled: !!internalToken }, ...(x.version === 2 ? { map: { limit: x.mapLimit!, used: x.used - x.navUsed!, remaining: x.mapLimit! - (x.used - x.navUsed!) } } : {}) }; },
    close() { if (!closed) { closed = true; fs.closeSync(lock); fs.unlinkSync(lockFile); } },
  };
}
