import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve, sep } from 'node:path';
import { encode } from '@here/flexpolyline';
import { ConfigService } from '@nestjs/config';
import { validate } from 'class-validator';
import { plainToInstance } from 'class-transformer';
import { createGateway } from './here-budget-gateway';
import { HereNavigationProvider } from './here-navigation.provider';
import { NavigationService } from './navigation.service';
import { NavigationRouteDto } from './navigation.dto';
import { envValidationSchema } from '../config/env.validation';

const token = 'a'.repeat(64), key = 'test-server-key-'.repeat(3);
const params = () => new URLSearchParams({ apiKey: 'local-budget-proxy', origin: '10.8,106.6', destination: '10.81,106.61', transportMode: 'scooter', routingMode: 'fast', return: 'polyline,summary,actions,instructions', alternatives: '2', lang: 'vi', units: 'metric', departureTime: 'any', 'traffic[mode]': 'disabled', 'scooter[allowHighway]': 'false', 'avoid[features]': 'controlledAccessHighway' });
const routeBody = () => ({ routes: [{ id: 'r1', sections: [{ language: 'vi', transport: { mode: 'scooter' }, summary: { length: 1200, duration: 180 }, polyline: encode({ polyline: [[10.8, 106.6], [10.81, 106.61]], precision: 5 }), actions: [{ offset: 0, action: 'depart', instruction: '<b>Đi thẳng</b>' }, { offset: 1, action: 'arrive', instruction: 'Đến nơi' }] }] }] });
describe('navigation gateway', () => {
  let dir: string;
  beforeEach(() => { dir = mkdtempSync(join(tmpdir(), 'novaway-nav-test-')); });
  afterEach(() => { if (!resolve(dir).startsWith(resolve(tmpdir()) + sep) || !dir.includes('novaway-nav-test-')) throw Error('Unsafe test cleanup'); rmSync(dir, { recursive: true }); });
  it('requires internal auth, strict parameters, reserves before outbound and caps NAV at 20', async () => {
    const transport = jest.fn(async () => new Response('{}', { headers: { 'content-type': 'application/json' } })) as unknown as jest.MockedFunction<typeof fetch>;
    const gateway = createGateway({ key, ledgerFile: join(dir, 'ledger'), initialize: true, internalToken: token, transport });
    try {
      const url = '/here/navigation/routes?' + params();
      expect((await gateway.request(url)).status).toBe(403);
      expect((await gateway.request(url, { internalToken: 'é'.repeat(64) })).status).toBe(403);
      expect((await gateway.request(url + '&departureTime=now', { internalToken: token })).status).toBe(400);
      const traffic = params(); traffic.set('traffic[mode]', 'default');
      expect((await gateway.request('/here/navigation/routes?' + traffic, { internalToken: token })).status).toBe(400);
      for (let i = 0; i < 20; i++) expect((await gateway.request(url, { internalToken: token })).status).toBe(200);
      expect((await gateway.request(url, { internalToken: token })).status).toBe(429);
      expect(transport).toHaveBeenCalledTimes(20); expect(gateway.status().used).toBe(20);
      const outbound = new URL(String(transport.mock.calls[0][0]));
      expect(outbound.origin).toBe('https://router.hereapi.com'); expect(outbound.searchParams.get('apiKey')).toBe(key);
      expect(readFileSync(join(dir, 'ledger'), 'utf8')).not.toContain('106.6');
    } finally { gateway.close(); }
  });
  it('does not refund failures, preserves counters across restarts and prevents a second writer', async () => {
    const file = join(dir, 'ledger'), transport = jest.fn(async () => { throw Error('timeout'); }) as unknown as jest.MockedFunction<typeof fetch>;
    const gateway = createGateway({ key, ledgerFile: file, initialize: true, internalToken: token, transport });
    expect(() => createGateway({ key, ledgerFile: file })).toThrow();
    expect((await gateway.request('/here/navigation/routes?' + params(), { internalToken: token })).status).toBe(502);
    gateway.close(); const resumed = createGateway({ key, ledgerFile: file });
    try { expect(resumed.status().used).toBe(1); expect(resumed.status().navigation.used).toBe(1); } finally { resumed.close(); }
  });
  it('caps all traffic at the unchanged 500 total', async () => {
    const transport = jest.fn(async () => new Response('{}', { headers: { 'content-type': 'application/json' } })) as unknown as jest.MockedFunction<typeof fetch>;
    const gateway = createGateway({ key, ledgerFile: join(dir, 'ledger'), initialize: true, internalToken: token, transport });
    try {
      for (let i = 0; i < 500; i++) await gateway.request('/here/v3/copyright?apiKey=local-budget-proxy&bad=' + i);
      expect(gateway.status().used).toBe(0);
      // Directly seed the isolated test ledger at the boundary; never an owner ledger.
      const fs = await import('node:fs'), x = JSON.parse(readFileSync(join(dir, 'ledger'), 'utf8'));
      x.used = 500; fs.writeFileSync(join(dir, 'ledger'), JSON.stringify(x));
      expect((await gateway.request('/here/navigation/routes?' + params(), { internalToken: token })).status).toBe(429);
      expect(transport).not.toHaveBeenCalled();
    } finally { gateway.close(); }
  });
});
describe('HERE navigation adapter', () => {
  it.each(['car', 'scooter'] as const)('rejects missing modes and informational vehicle/access violations for %s', async mode => {
    for (const defect of ['missingMode', 'vehicleRestriction', 'highway', 'access']) {
      const body = routeBody(), section = body.routes[0].sections[0]; section.transport.mode = mode;
      if (defect === 'missingMode') Object.assign(section, { transport: {} });
      else Object.assign(section, { notices: [{ severity: defect === 'highway' && mode === 'car' ? 'critical' : 'info', code: defect === 'highway' ? 'violatedAvoidControlledAccessHighway' : defect === 'access' ? 'violatedAccessRestriction' : 'violatedVehicleRestriction' }] });
      const provider = new HereNavigationProvider(token, (async () => Response.json(body)) as typeof fetch);
      await expect(provider.routes(mode, { lat: 10.8, lng: 106.6 }, { lat: 10.81, lng: 106.61 })).rejects.toMatchObject({ status: 422 });
    }
  });
  it('keeps car requests separate from scooter and uses car geometry', async () => {
    const body = routeBody(); body.routes[0].sections[0].transport.mode = 'car';
    const transport = jest.fn(async () => Response.json(body)) as unknown as jest.MockedFunction<typeof fetch>;
    const result = await new HereNavigationProvider(token, transport).routes('car', { lat: 10.8, lng: 106.6 }, { lat: 10.81, lng: 106.61 });
    expect(result.transport_mode).toBe('car'); const url = new URL(String(transport.mock.calls[0][0]));
    expect(url.searchParams.get('transportMode')).toBe('car'); expect(url.searchParams.has('scooter[allowHighway]')).toBe(false);
    expect(url.searchParams.get('departureTime')).toBe('any');
  });
  it('decodes official geometry, strips HTML and forces scooter/no-traffic parameters', async () => {
    const transport = jest.fn(async () => Response.json(routeBody())) as unknown as jest.MockedFunction<typeof fetch>;
    const provider = new HereNavigationProvider(token, transport);
    const result = await provider.routes('scooter', { lat: 10.8, lng: 106.6 }, { lat: 10.81, lng: 106.61 });
    expect(result.routes[0].polyline).toEqual([[10.8, 106.6], [10.81, 106.61]]);
    expect(result.routes[0].steps[0].instruction).toBe('Đi thẳng');
    const url = new URL(String(transport.mock.calls[0][0]));
    expect(url.searchParams.get('traffic[mode]')).toBe('disabled'); expect(url.searchParams.get('departureTime')).toBe('any');
    expect(url.searchParams.get('scooter[allowHighway]')).toBe('false'); expect(transport).toHaveBeenCalledTimes(1);
  });
  it.each(['critical', 'badOffset', 'wrongMode', 'brokenGeometry'])('rejects unsafe or invalid routes: %s', async kind => {
    const body = routeBody(), section = body.routes[0].sections[0];
    if (kind === 'critical') Object.assign(section, { notices: [{ severity: 'critical' }] });
    if (kind === 'badOffset') section.actions[0].offset = 200;
    if (kind === 'wrongMode') section.transport.mode = 'car';
    if (kind === 'brokenGeometry') section.polyline = '!';
    const provider = new HereNavigationProvider(token, (async () => Response.json(body)) as typeof fetch);
    await expect(provider.routes('scooter', { lat: 10.8, lng: 106.6 }, { lat: 10.81, lng: 106.61 })).rejects.toMatchObject({ status: 422 });
  });
  it('reports exhausted budget without retrying or exposing upstream errors', async () => {
    const transport = jest.fn(async () => new Response('secret upstream text', { status: 429 })) as unknown as jest.MockedFunction<typeof fetch>;
    await expect(new HereNavigationProvider(token, transport).destinations('public place')).rejects.toMatchObject({ status: 429 });
    expect(transport).toHaveBeenCalledTimes(1);
  });
});
describe('navigation authorization and validation', () => {
  it('defaults off and refuses enabled production or an absent internal credential', () => {
    const env = { DATABASE_URL: 'postgres://test:test@localhost/test', JWT_SECRET: 'this-is-a-test-secret-32-characters' };
    expect(envValidationSchema.validate(env).value.LOCAL_NAVIGATION_ENABLED).toBe(false);
    expect(envValidationSchema.validate({ ...env, LOCAL_NAVIGATION_ENABLED: true }).error).toBeDefined();
    expect(envValidationSchema.validate({ ...env, NODE_ENV: 'production', LOCAL_NAVIGATION_ENABLED: true, LOCAL_NAVIGATION_GATEWAY_TOKEN: token }).error).toBeDefined();
  });
  function setup(type: 'car' | 'motorbike' = 'motorbike') {
    const trip = { id: 'trip', userId: 'owner', vehicleId: 'vehicle', status: 'active' };
    const source = { getRepository: () => ({ findOne: jest.fn(async ({ where }) => where.userId === trip.userId ? trip : null) }) };
    const provider = { destinations: jest.fn(async () => []), routes: jest.fn(async (mode: string) => ({ provider: 'here', transport_mode: mode, routes: [] })) };
    const service = new NavigationService(new ConfigService({ LOCAL_NAVIGATION_ENABLED: true, NODE_ENV: 'test' }), source as never,
      { findById: async () => ({ id: 'vehicle', userId: 'owner', type }) } as never, { findActiveForBorrower: async () => null } as never, { enabled: () => false } as never, provider as never);
    return { service, provider, trip };
  }
  it('authorizes before HERE, rejects ended/foreign trips and rechecks after HERE', async () => {
    const { service, provider, trip } = setup();
    await expect(service.destinations('other', { trip_id: 'trip', query: 'abc' })).rejects.toMatchObject({ status: 404 });
    expect(provider.destinations).not.toHaveBeenCalled();
    provider.destinations.mockImplementationOnce(async () => { trip.status = 'ended'; return []; });
    await expect(service.destinations('owner', { trip_id: 'trip', query: 'abc' })).rejects.toMatchObject({ status: 409 });
  });
  it.each(['car', 'motorbike'] as const)('takes mode from the registered %s and rejects stale origins before HERE', async type => {
    const { service, provider } = setup(type);
    const dto = { trip_id: 'trip', origin: { lat: 10.8, lng: 106.6 }, destination: { lat: 10.81, lng: 106.61 }, origin_accuracy_m: 40, origin_timestamp: new Date().toISOString() };
    await service.routes('owner', dto); expect(provider.routes.mock.calls[0][0]).toBe(type === 'motorbike' ? 'scooter' : 'car');
    provider.routes.mockClear(); dto.origin_timestamp = new Date(Date.now() - 31000).toISOString();
    await expect(service.routes('owner', dto)).rejects.toMatchObject({ status: 400 }); expect(provider.routes).not.toHaveBeenCalled();
  });
  it('rejects missing points and client-selected modes at the DTO boundary', async () => {
    const dto = plainToInstance(NavigationRouteDto, { trip_id: 'c0b1df11-7454-427f-978d-547df319c289', origin_accuracy_m: 30, origin_timestamp: new Date().toISOString(), transportMode: 'car' });
    const errors = await validate(dto, { whitelist: true, forbidNonWhitelisted: true });
    expect(errors.map(x => x.property)).toEqual(expect.arrayContaining(['origin', 'destination', 'transportMode']));
  });
});
