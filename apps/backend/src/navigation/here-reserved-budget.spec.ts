import { mkdtempSync, readFileSync, writeFileSync, rmSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve, sep } from 'node:path';
import { createGateway, upgradeHereBudget } from './here-budget-gateway';
import { HereNavigationProvider } from './here-navigation.provider';
const key = 'synthetic-key-for-budget'.repeat(2), token = 'b'.repeat(64);
const copyright = '/here/v3/copyright?apiKey=local-budget-proxy';
const geocode = '/here/navigation/geocode?apiKey=local-budget-proxy&q=public&in=countryCode%3AVNM&limit=5&lang=vi-VN';
describe('reserved local HERE budget', () => {
  let dir: string, ledgerFile: string;
  beforeEach(() => { dir = mkdtempSync(join(tmpdir(), 'novaway-reserved-test-')); ledgerFile = join(dir, 'ledger'); });
  afterEach(() => { if (!resolve(dir).startsWith(resolve(tmpdir()) + sep) || !dir.includes('novaway-reserved-test-')) throw Error('Unsafe test cleanup'); rmSync(dir, { recursive: true }); });
  function seed() { const gateway = createGateway({ key, ledgerFile, initialize: true }); gateway.close(); const x = JSON.parse(readFileSync(ledgerFile, 'utf8')); x.used = 500; x.navUsed = 4; writeFileSync(ledgerFile, JSON.stringify(x)); }
  const upgrade = () => upgradeHereBudget({ key, ledgerFile, expectedUsed: 500, expectedNavUsed: 4 });
  it('preserves reviewed counters, identity and original backup; never upgrades on startup', () => {
    seed(); const before = readFileSync(ledgerFile, 'utf8'); const legacy = createGateway({ key, ledgerFile }); expect(legacy.status()).toMatchObject({ limit: 500, used: 500 });
    expect(upgrade).toThrow(); legacy.close(); expect(upgrade()).toMatchObject({ used: 500, navUsed: 4, limit: 1000 });
    expect(readFileSync(ledgerFile + '.v1-backup', 'utf8')).toBe(before);
    expect(JSON.parse(readFileSync(ledgerFile, 'utf8'))).toMatchObject({ ...JSON.parse(before), version: 2, limit: 1000, mapLimit: 950, navLimit: 50 });
    expect(upgrade).toThrow(); const resumed = createGateway({ key, ledgerFile }); expect(resumed.status()).toMatchObject({ used: 500, remaining: 500, navigation: { remaining: 46 }, map: { remaining: 454 } }); resumed.close();
  });
  it('rejects changed counters, missing/wrong-key or malformed ledgers without resetting anything', () => {
    expect(upgrade).toThrow(); expect(existsSync(ledgerFile)).toBe(false); seed(); const original = readFileSync(ledgerFile, 'utf8');
    expect(() => upgradeHereBudget({ key, ledgerFile, expectedUsed: 499, expectedNavUsed: 4 })).toThrow(); expect(readFileSync(ledgerFile, 'utf8')).toBe(original);
    expect(() => upgradeHereBudget({ key: 'different-synthetic-key', ledgerFile, expectedUsed: 500, expectedNavUsed: 4 })).toThrow(); expect(existsSync(ledgerFile + '.v1-backup')).toBe(false);
    upgrade(); const good = JSON.parse(readFileSync(ledgerFile, 'utf8'));
    for (const bad of [{ limit: 1001 }, { navLimit: 51 }, { mapLimit: 951 }, { navUsed: null }, { used: 999, navUsed: 4 }, { navUsed: 501 }]) {
      writeFileSync(ledgerFile, JSON.stringify({ ...good, ...bad })); expect(() => createGateway({ key, ledgerFile })).toThrow();
    }
  });
  it('map exhaustion preserves all remaining navigation attempts, then total exhaustion stops outbound', async () => {
    seed(); upgrade(); const x = JSON.parse(readFileSync(ledgerFile, 'utf8')); x.used = 954; writeFileSync(ledgerFile, JSON.stringify(x));
    const transport = jest.fn(async () => Response.json({})); const gateway = createGateway({ key, ledgerFile, internalToken: token, transport });
    try {
      expect(await gateway.request(copyright)).toMatchObject({ status: 429, budgetExhausted: true }); expect(transport).not.toHaveBeenCalled();
      for (let i = 0; i < 46; i++) expect((await gateway.request(geocode, { internalToken: token })).status).toBe(200);
      expect(await gateway.request(geocode, { internalToken: token })).toMatchObject({ status: 429, budgetExhausted: true });
      expect(gateway.status()).toMatchObject({ used: 1000, remaining: 0, navigation: { used: 50 }, map: { used: 950 } }); expect(transport).toHaveBeenCalledTimes(46);
    } finally { gateway.close(); }
    const restarted = createGateway({ key, ledgerFile }); expect(restarted.status().used).toBe(1000); restarted.close();
  });
  it('a full navigation allowance leaves map allowance usable and never refunds upstream failures', async () => {
    seed(); upgrade(); const x = JSON.parse(readFileSync(ledgerFile, 'utf8')); x.used = 50; x.navUsed = 50; writeFileSync(ledgerFile, JSON.stringify(x));
    const transport = jest.fn(async () => { throw Error('Synthetic timeout'); }); const gateway = createGateway({ key, ledgerFile, internalToken: token, transport });
    try { expect((await gateway.request(geocode, { internalToken: token })).status).toBe(429); expect((await gateway.request(copyright)).status).toBe(502); expect(gateway.status().used).toBe(51); expect(transport).toHaveBeenCalledTimes(1); } finally { gateway.close(); }
  });
  it.each([true, false])('maps a local budget marker=%s separately from an upstream rate limit', async budget => {
    const transport = jest.fn(async () => new Response('untrusted provider text', { status: 429, headers: budget ? { 'x-novaway-budget-exhausted': '1' } : {} }));
    try { await new HereNavigationProvider(token, transport).destinations('public'); throw Error('Expected refusal'); }
    catch (e) { expect((e as { getResponse(): unknown }).getResponse()).toMatchObject({ error_code: budget ? 'NAV_BUDGET_EXHAUSTED' : 'RATE_LIMITED' }); }
    expect(transport).toHaveBeenCalledTimes(1);
  });
  it('keeps the optional signed-path request internal, bounded and disabled by default', async () => {
    const request = '/here/navigation/traffic-signs?apiKey=local-budget-proxy&transportMode=car&segmentRefs='
      + encodeURIComponent('here:cm:segment:851632317#-0..1');
    const transport = jest.fn(async (url: URL) => {
      expect(url.origin + url.pathname).toBe('https://smap.hereapi.com/v8/maps/attributes/path');
      expect(url.searchParams.get('attributes')).toBe('TRAFFIC_SIGN_FCn(*)');
      expect(url.searchParams.get('apiKey')).toBe(key);
      return new Response(null, { status: 429 });
    });
    const disabled = createGateway({ key, ledgerFile, initialize: true, internalToken: token });
    await expect(disabled.request(request, { internalToken: token })).resolves.toMatchObject({ status: 400 });
    disabled.close();
    const enabled = createGateway({ key, ledgerFile, internalToken: token, trafficSignsEnabled: true, transport: transport as unknown as typeof fetch });
    try {
      await expect(enabled.request(request)).resolves.toMatchObject({ status: 403 });
      await expect(enabled.request(request + '&attributes=other', { internalToken: token })).resolves.toMatchObject({ status: 400 });
      await expect(enabled.request(request, { internalToken: token })).resolves.toMatchObject({ status: 429 });
      expect(enabled.status().navigation.used).toBe(1);
      expect(transport).toHaveBeenCalledTimes(1);
    } finally { enabled.close(); }
  });
});
