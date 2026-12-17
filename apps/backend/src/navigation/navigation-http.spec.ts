import { ExecutionContext, INestApplication, UnauthorizedException, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { ThrottlerGuard } from '@nestjs/throttler';
import { NavigationController } from './navigation.controller';
import { NavigationService } from './navigation.service';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { navigationInstructionsUnavailable } from './navigation-errors';
describe('navigation HTTP boundary (isolated service)', () => {
  let app: INestApplication, base: string;
  const routes = jest.fn(async (_user: string, dto: { trip_id: string }) => ({ id: dto.trip_id }));
  const destinations = jest.fn(async () => ({ items: [] }));
  beforeAll(async () => {
    const module = await Test.createTestingModule({ controllers: [NavigationController], providers: [{ provide: NavigationService, useValue: { enabled: () => true, routes, destinations } }] })
      .overrideGuard(JwtAuthGuard).useValue({ canActivate: (context: ExecutionContext) => { const req = context.switchToHttp().getRequest(); if (req.headers.authorization !== 'Bearer synthetic') throw new UnauthorizedException(); req.user = { id: 'test-user' }; return true; } })
      .overrideGuard(ThrottlerGuard).useValue({ canActivate: () => true }).compile();
    app = module.createNestApplication(); app.setGlobalPrefix('api'); app.useGlobalPipes(new ValidationPipe({ transform: true, whitelist: true, forbidNonWhitelisted: true }));
    await app.listen(0, '127.0.0.1'); base = await app.getUrl();
  });
  afterAll(async () => { await app?.close(); });
  it('returns an explicit no-store language failure without a false success', async () => {
    routes.mockRejectedValueOnce(navigationInstructionsUnavailable());
    const response = await fetch(base + '/api/navigation/routes', { method: 'POST', headers: { Authorization: 'Bearer synthetic', 'content-type': 'application/json' }, body: JSON.stringify({ trip_id: 'c0b1df11-7454-427f-978d-547df319c289', origin: { lat: 10, lng: 106 }, destination: { lat: 10.1, lng: 106 }, origin_accuracy_m: 30, origin_timestamp: new Date().toISOString() }) });
    expect(response.status).toBe(503); expect(response.headers.get('cache-control')).toBe('no-store');
    expect(await response.json()).toEqual({ error_code: 'NAV_INSTRUCTIONS_UNAVAILABLE', message: 'Chưa nhận được chỉ dẫn tiếng Việt cho tuyến này. Vui lòng thử lại sau.' });
    routes.mockClear();
  });
  it('requires authentication and returns an explicit no-store status', async () => {
    expect((await fetch(base + '/api/navigation/status')).status).toBe(401);
    const response = await fetch(base + '/api/navigation/status', { headers: { Authorization: 'Bearer synthetic' } });
    expect(response.status).toBe(200); expect(response.headers.get('cache-control')).toBe('no-store'); expect(await response.json()).toEqual({ enabled: true, provider: 'here' });
  });
  it('rejects missing/invalid locations and accepts only the documented POST shape', async () => {
    const send = (value: unknown) => fetch(base + '/api/navigation/routes', { method: 'POST', headers: { Authorization: 'Bearer synthetic', 'content-type': 'application/json' }, body: JSON.stringify(value) });
    expect((await send({})).status).toBe(400); expect(routes).not.toHaveBeenCalled();
    const body = { trip_id: 'c0b1df11-7454-427f-978d-547df319c289', origin: { lat: 10, lng: 106 }, destination: { lat: 10.1, lng: 106 }, origin_accuracy_m: 30, origin_timestamp: new Date().toISOString() };
    expect((await send({ ...body, transportMode: 'car' })).status).toBe(400);
    expect((await send({ ...body, origin_accuracy_m: 151 })).status).toBe(400);
    const response = await send(body); expect(response.status).toBe(200); expect(response.headers.get('cache-control')).toBe('no-store'); expect(routes).toHaveBeenCalledTimes(1);
  });
  it('validates an optional search context without treating it as a route origin', async () => {
    const send = (body: unknown) => fetch(base + '/api/navigation/destinations', { method: 'POST', headers: { Authorization: 'Bearer synthetic', 'content-type': 'application/json' }, body: JSON.stringify(body) });
    const body = { trip_id: 'c0b1df11-7454-427f-978d-547df319c289', query: 'public school' };
    for (const at of [null, {}, { lat: 91, lng: 1 }, { lat: '10', lng: 106 }, { lat: 10, lng: 106, ignored: true }]) expect((await send({ ...body, at })).status).toBe(400);
    expect(destinations).not.toHaveBeenCalled(); expect((await send(body)).status).toBe(200);
    expect((await send({ ...body, at: { lat: 10, lng: 106 } })).status).toBe(200);
    expect(destinations).toHaveBeenLastCalledWith('test-user', expect.objectContaining({ at: { lat: 10, lng: 106 } }));
  });
});
