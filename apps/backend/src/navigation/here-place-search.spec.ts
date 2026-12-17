import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve, sep } from 'node:path';
import { HereNavigationProvider } from './here-navigation.provider';
import { createGateway } from './here-budget-gateway';
const at = { lat: 10.8, lng: 106.6 }, token = 'c'.repeat(64), key = 'synthetic-search-key'.repeat(2);
describe('HERE contextual destination search', () => {
  it('uses Discover for a context, includes a distinguishing address and prefers a valid entrance', async () => {
    const transport = jest.fn(async () => Response.json({ items: [
      { id: 'school', title: 'Trường mẫu', address: { countryCode: 'VNM', label: '12 Đường mẫu, Hồ Chí Minh' }, position: at, access: [{ lat: 10.801, lng: 106.601 }] },
      { id: 'school-branch', title: 'Trường mẫu', address: { countryCode: 'VNM', label: 'Trường mẫu, 34 Đường khác, Hồ Chí Minh' }, position: at },
      { id: 'foreign', title: 'Wrong country', address: { countryCode: 'DEU' }, position: at },
      { id: 'school', title: 'Duplicate', position: at },
    ] })) as unknown as jest.MockedFunction<typeof fetch>;
    const items = await new HereNavigationProvider(token, transport).destinations('Trường mẫu', at);
    expect(items).toEqual([{ id: 'school', label: 'Trường mẫu · 12 Đường mẫu, Hồ Chí Minh', position: { lat: 10.801, lng: 106.601 } }, { id: 'school-branch', label: 'Trường mẫu, 34 Đường khác, Hồ Chí Minh', position: at }]);
    const url = new URL(String(transport.mock.calls[0][0])); expect(url.pathname).toBe('/here/navigation/discover'); expect(url.searchParams.get('at')).toBe('10.8,106.6'); expect(url.searchParams.get('in')).toBe('countryCode:VNM');
    expect(transport).toHaveBeenCalledTimes(1);
  });
  it('geocodes without a context but drops low-score partial localities; invalid access falls back to position', async () => {
    const transport = jest.fn(async () => Response.json({ items: [
      { id: 'wrong', title: 'Locality matching one word', position: at, scoring: { queryScore: 0.3 } },
      { id: 'invalid-score', title: 'Malformed provider score', position: at, scoring: { queryScore: '0.99' } },
      { id: 'address', title: '12 Đường mẫu', position: at, access: [{ lat: 'invalid', lng: 2 }], scoring: { queryScore: 0.95 } },
    ] })) as unknown as jest.MockedFunction<typeof fetch>;
    expect(await new HereNavigationProvider(token, transport).destinations('12 Đường mẫu')).toEqual([{ id: 'address', label: '12 Đường mẫu', position: at }]);
    const url = new URL(String(transport.mock.calls[0][0])); expect(url.pathname).toBe('/here/navigation/geocode'); expect(url.searchParams.has('at')).toBe(false);
  });
  it('requires the internal credential and strict context/parameters, sharing the same NAV counter', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'novaway-place-search-')), file = join(dir, 'ledger');
    if (!resolve(dir).startsWith(resolve(tmpdir()) + sep) || !dir.includes('novaway-place-search-')) throw Error('Unsafe test cleanup');
    const transport = jest.fn(async () => Response.json({ items: [] })) as unknown as jest.MockedFunction<typeof fetch>;
    const gateway = createGateway({ key, ledgerFile: file, initialize: true, internalToken: token, transport });
    const query = new URLSearchParams({ apiKey: 'local-budget-proxy', q: 'public school', at: '10.8,106.6', in: 'countryCode:VNM', limit: '5', lang: 'vi-VN' });
    const url = '/here/navigation/discover?' + query;
    try {
      expect((await gateway.request(url)).status).toBe(403);
      for (const invalid of [url.replace('10.8%2C106.6', 'bad'), url + '&show=contacts', url.replace('countryCode%3AVNM', 'countryCode%3ADEU')]) expect((await gateway.request(invalid, { internalToken: token })).status).toBe(400);
      expect((await gateway.request(url, { internalToken: token })).status).toBe(200); expect(gateway.status().navigation.used).toBe(1);
      expect(new URL(String(transport.mock.calls[0][0])).origin).toBe('https://discover.search.hereapi.com'); expect(transport).toHaveBeenCalledTimes(1); expect(readFileSync(file, 'utf8')).not.toContain('106.6');
    } finally { gateway.close(); rmSync(dir, { recursive: true }); }
  });
});
