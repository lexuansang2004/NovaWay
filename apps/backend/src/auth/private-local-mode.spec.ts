import { ConfigService } from '@nestjs/config';
import { BiometricService } from '../biometric/biometric.service';
import { TripsService } from '../trips/trips.service';
import { envValidationSchema } from '../config/env.validation';

describe('private owner environment gates', () => {
  const config = { get: (key: string) => key === 'REQUIRE_LOCAL_DRIVER_MATCH' } as unknown as ConfigService;
  it('disables legacy biometric session/verify before any provider call', async () => {
    const provider = { createSession: jest.fn(), verify: jest.fn() };
    const service = new BiometricService({} as never, {} as never, {} as never, provider as never, config);
    await expect(service.createSession('v', 'u')).rejects.toMatchObject({ response: { error_code: 'DRIVER_MATCH_REQUIRED' } });
    await expect(service.verify('v', 'u', { session_id: 'arbitrary' })).rejects.toMatchObject({ response: { error_code: 'DRIVER_MATCH_REQUIRED' } });
    expect(provider.createSession).not.toHaveBeenCalled(); expect(provider.verify).not.toHaveBeenCalled();
  });
  it('disables legacy trip-start before any lookup or write', async () => {
    const repo = { save: jest.fn() };
    const service = new TripsService(repo as never, {} as never, {} as never, {} as never, {} as never, {} as never, {} as never, config);
    await expect(service.start('u', { vehicle_id: 'v', consent: true, verification_id: 'arbitrary' })).rejects.toMatchObject({ response: { error_code: 'DRIVER_MATCH_REQUIRED' } }); expect(repo.save).not.toHaveBeenCalled();
  });
  it('validates a loopback bind and refuses invalid hosts or a production private-mode flag', () => {
    const base = { NODE_ENV: 'test', DATABASE_URL: 'postgres://synthetic:synthetic@localhost/qa', JWT_SECRET: 'synthetic-test-secret', LOCAL_FACE_ENABLED: false };
    expect(envValidationSchema.validate({ ...base, BIND_HOST: '127.0.0.1' }).error).toBeUndefined();
    expect(envValidationSchema.validate({ ...base, BIND_HOST: 'not-an-ip' }).error).toBeDefined();
    expect(envValidationSchema.validate({ ...base, REQUIRE_LOCAL_DRIVER_MATCH: true }).error).toBeDefined();
    expect(envValidationSchema.validate({ ...base, NODE_ENV: 'production', REQUIRE_LOCAL_DRIVER_MATCH: true }).error).toBeDefined();
  });
});
