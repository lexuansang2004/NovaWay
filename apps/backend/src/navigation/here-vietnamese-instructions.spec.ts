import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve, sep } from 'node:path';
import { encode } from '@here/flexpolyline';
import { createGateway } from './here-budget-gateway';
import { HereNavigationProvider } from './here-navigation.provider';

const token = 'c'.repeat(64), key = 'synthetic-language-key'.repeat(3);
const origin = { lat: 10.8, lng: 106.6 }, destination = { lat: 10.81, lng: 106.61 };
const section = (language: unknown = 'vi', instruction: unknown = 'Rẽ phải vào Đường mẫu.') => ({
  language, transport: { mode: 'scooter' }, summary: { length: 1200, duration: 180 },
  polyline: encode({ polyline: [[10.8, 106.6], [10.81, 106.61]], precision: 5 }),
  actions: [{ offset: 0, action: 'turn', direction: 'right', instruction }, { offset: 1, action: 'arrive', instruction: 'Bạn đã đến điểm đã chọn.' }],
});
const route = (s = section(), id = 'r1') => ({ id, sections: [s] });

describe('Vietnamese HERE instructions', () => {
  it.each(['car', 'scooter'] as const)('requests the exact supported language before English fallback for %s', async mode => {
    const transport = jest.fn(async (url: string | URL | Request) => {
      const vi = new URL(String(url)).searchParams.get('lang') === 'vi';
      const s = section(vi ? 'vi' : 'en-us', vi ? '<b>Rẽ phải</b> vào Đường mẫu.' : 'Turn right onto Sample Road.');
      s.transport.mode = mode; return Response.json({ routes: [route(s)] });
    }) as unknown as jest.MockedFunction<typeof fetch>;
    const result = await new HereNavigationProvider(token, transport).routes(mode, origin, destination);
    expect(result.routes[0].steps[0]).toEqual({ offset: 0, action: 'turn', direction: 'right', instruction: 'Rẽ phải vào Đường mẫu.' });
    expect(result.routes[0].polyline).toEqual([[10.8, 106.6], [10.81, 106.61]]);
    expect(transport).toHaveBeenCalledTimes(1);
    const params = new URL(String(transport.mock.calls[0][0])).searchParams;
    expect(params.get('lang')).toBe('vi'); expect(params.get('return')).toBe('polyline,summary,actions,instructions');
  });
  it.each(['vi', 'VI', 'vi-VN', 'VI-vn'])('accepts declared Vietnamese %s without rewriting roundabout details', async language => {
    const instruction = 'Tại vòng xuyến, đi theo lối ra thứ 2 vào Đường mẫu.';
    const provider = new HereNavigationProvider(token, (async () => Response.json({ routes: [route(section(language, instruction))] })) as typeof fetch);
    expect((await provider.routes('scooter', origin, destination)).routes[0].steps[0].instruction).toBe(instruction);
  });
  it.each(['en-us', '', 'unknown', 'vi-fake', '<b>vi</b>', 'vi' + ' '.repeat(18) + 'en-us', null, 1])('does not expose or speak undeclared/non-Vietnamese language %s', async language => {
    const transport = jest.fn(async () => Response.json({ routes: [route(section(language, 'Turn right onto Sample Road.'))] })) as unknown as jest.MockedFunction<typeof fetch>;
    await expect(new HereNavigationProvider(token, transport).routes('scooter', origin, destination)).rejects.toMatchObject({ status: 503, response: { error_code: 'NAV_INSTRUCTIONS_UNAVAILABLE' } });
    expect(transport).toHaveBeenCalledTimes(1);
  });
  it('rejects a section with no language field', async () => {
    const s = section(); Reflect.deleteProperty(s, 'language');
    await expect(new HereNavigationProvider(token, (async () => Response.json({ routes: [route(s)] })) as typeof fetch).routes('scooter', origin, destination)).rejects.toMatchObject({ status: 503 });
  });
  it.each(['', '  ', '<b></b>', null])('does not replace a missing turn instruction %s with a straight-ahead instruction', async instruction => {
    await expect(new HereNavigationProvider(token, (async () => Response.json({ routes: [route(section('vi', instruction))] })) as typeof fetch).routes('scooter', origin, destination)).rejects.toMatchObject({ status: 503, response: { error_code: 'NAV_INSTRUCTIONS_UNAVAILABLE' } });
  });
  it('discards the entire mixed-language route but keeps an independently valid alternative', async () => {
    const mixed = route(); mixed.sections.push(section('en-us', 'Turn left.'));
    const provider = new HereNavigationProvider(token, (async () => Response.json({ routes: [mixed, route(section(), 'good')] })) as typeof fetch);
    const plan = await provider.routes('scooter', origin, destination);
    expect(plan.routes.map(r => r.id)).toEqual(['good']); expect(plan.routes[0].steps).toHaveLength(2);
  });
  it('passes exactly vi through the budget gateway and rejects alternate/duplicate language before reserve', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'novaway-language-test-'));
    if (!resolve(dir).startsWith(resolve(tmpdir()) + sep) || !dir.includes('novaway-language-test-')) throw Error('Unsafe test cleanup');
    const upstream = jest.fn(async () => Response.json({ routes: [route()] })) as unknown as jest.MockedFunction<typeof fetch>;
    const gateway = createGateway({ key, ledgerFile: join(dir, 'ledger'), initialize: true, internalToken: token, transport: upstream });
    const adapter = new HereNavigationProvider(token, (async (url, init) => {
      const local = new URL(String(url));
      const result = await gateway.request(local.pathname + local.search, { internalToken: new Headers(init?.headers).get('x-novaway-navigation') ?? undefined });
      return new Response(result.body?.toString('utf8'), { status: result.status, headers: { 'content-type': result.type ?? 'application/json' } });
    }) as typeof fetch);
    try {
      expect((await adapter.routes('scooter', origin, destination)).routes).toHaveLength(1);
      expect(gateway.status().used).toBe(1); expect(gateway.status().navigation.used).toBe(1);
      const url = new URL(String(upstream.mock.calls[0][0])); expect(url.searchParams.get('lang')).toBe('vi');
      url.searchParams.set('apiKey', 'local-budget-proxy'); url.pathname = '/here/navigation/routes';
      for (const language of ['vi-VN,en-US', 'en-us', 'vi-VN', '']) {
        url.searchParams.set('lang', language); expect((await gateway.request(url.pathname + url.search, { internalToken: token })).status).toBe(400);
      }
      url.searchParams.delete('lang'); expect((await gateway.request(url.pathname + url.search, { internalToken: token })).status).toBe(400);
      url.searchParams.append('lang', 'vi'); url.searchParams.append('lang', 'en-us');
      expect((await gateway.request(url.pathname + url.search, { internalToken: token })).status).toBe(400);
      expect(upstream).toHaveBeenCalledTimes(1); expect(gateway.status().used).toBe(1); expect(gateway.status().navigation.used).toBe(1);
    } finally {
      gateway.close(); rmSync(dir, { recursive: true });
    }
  });
});
