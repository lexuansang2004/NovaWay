import { ConfigService } from '@nestjs/config';
import { DataSource, EntityManager, Repository } from 'typeorm';
import * as bcrypt from 'bcrypt';
import { DriverProfileService } from './driver-profile.service';
import { DriverFaceProfile } from './driver-face-profile.entity';
import { UsersService } from '../users/users.service';
import { VehiclesService } from '../vehicles/vehicles.service';
import { FaceExtractor } from './local-face-extractor';
import { PROFILE_TTL_MS } from './profile-crypto';
import { envValidationSchema } from '../config/env.validation';

describe('driver profile authorization/lifecycle', () => {
  let service: DriverProfileService;
  const repo = { findOneBy: jest.fn(), find: jest.fn() };
  const manager = { query: jest.fn(), delete: jest.fn(), save: jest.fn() };
  const users = { findById: jest.fn() }; const vehicles = { findAllByUser: jest.fn() };
  const extractor = { extract: jest.fn() };
  let config: Record<string, unknown>;
  beforeEach(async () => {
    jest.clearAllMocks();
    config = { LOCAL_FACE_ENABLED: true, NODE_ENV: 'test', LOCAL_FACE_ENCRYPTION_KEY: 'ab'.repeat(32), LOCAL_FACE_KEY_ID: 'test-v1' };
    repo.findOneBy.mockResolvedValue(null); repo.find.mockResolvedValue([]);
    users.findById.mockResolvedValue({ passwordHash: await bcrypt.hash('correct-private-password', 4) });
    vehicles.findAllByUser.mockResolvedValue([{}]);
    const v = Buffer.alloc(512); v.writeFloatLE(1); extractor.extract.mockResolvedValue(v);
    service = new DriverProfileService(repo as unknown as Repository<DriverFaceProfile>,
      { transaction: (fn: (m: EntityManager) => unknown) => fn(manager as unknown as EntityManager) } as unknown as DataSource,
      { get: (k: string) => config[k], getOrThrow: (k: string) => config[k] } as ConfigService,
      users as unknown as UsersService, vehicles as unknown as VehiclesService, extractor as FaceExtractor);
  });
  afterEach(() => service.onModuleDestroy());
  it('rejects wrong password/consent/no vehicle before extraction or mutation', async () => {
    await expect(service.enroll('a', 'wrong', true, [])).rejects.toThrow();
    await expect(service.enroll('a', 'correct-private-password', false, [])).rejects.toThrow();
    vehicles.findAllByUser.mockResolvedValue([]);
    await expect(service.enroll('a', 'correct-private-password', true, [])).rejects.toThrow();
    expect(extractor.extract).not.toHaveBeenCalled(); expect(manager.delete).not.toHaveBeenCalled();
  });
  it('never deletes the old profile when extraction fails', async () => {
    extractor.extract.mockRejectedValue(new Error('quality'));
    await expect(service.enroll('a', 'correct-private-password', true, [])).rejects.toThrow();
    expect(manager.delete).not.toHaveBeenCalled();
  });
  it('writes one encrypted account-bound30-day reference and clears the descriptor', async () => {
    const v = await extractor.extract(); extractor.extract.mockClear();
    await service.enroll('a', 'correct-private-password', true, ['a', 'b', 'c']);
    const p = manager.save.mock.calls[0][1] as DriverFaceProfile;
    expect(p.userId).toBe('a'); expect(p.expiresAt.getTime() - p.createdAt.getTime()).toBe(30 * 86400000);
    expect(p.ciphertext.length).toBe(512); expect(v.equals(Buffer.alloc(512))).toBe(true);
    const lock = manager.query.mock.calls.find((call) => String(call[0]).includes('pg_advisory_xact_lock'));
    expect(lock?.[1]).toEqual(['a']);
  });
  it('logical expiry is exact at equality and metadata never includes reference material', async () => {
    const now = jest.spyOn(Date, 'now').mockReturnValue(10000);
    try {
      repo.findOneBy.mockResolvedValue({ expiresAt: new Date(10001), ciphertext: Buffer.from('sensitive') });
      expect(await service.status('a')).toEqual({ enabled: true, enrolled: true, expires_at: new Date(10001).toISOString(), retention_days: 30, presentation_only: true });
      repo.findOneBy.mockResolvedValue({ expiresAt: new Date(10000) });
      expect((await service.status('a')).enrolled).toBe(false);
    } finally { now.mockRestore(); }
  });
  it('keeps deletion available with disabled worker and isolates by JWT subject', async () => {
    config.LOCAL_FACE_ENABLED = false;
    await service.remove('b'); await service.remove('b');
    expect(manager.delete.mock.calls).toEqual([[DriverFaceProfile, { userId: 'b' }], [DriverFaceProfile, { userId: 'b' }]]);
    await expect(service.enroll('a', 'correct-private-password', true, [])).rejects.toThrow();
    expect(extractor.extract).not.toHaveBeenCalled();
  });
  it('cleanup uses scanned id plus cutoff so it cannot delete a replacement', async () => {
    repo.find.mockResolvedValue([{ id: 'old', userId: 'a' }]);
    await service.cleanup();
    const criterion = manager.delete.mock.calls[0][1];
    expect(criterion.id).toBe('old'); expect(criterion.expiresAt).toBeDefined();
  });
  it('rejects production enablement and missing/invalid encryption key at startup', () => {
    const base = { NODE_ENV: 'production', DATABASE_URL: 'postgres://user:pass@localhost/db', JWT_SECRET: 'local-test-only-secret', LOCAL_FACE_ENABLED: true };
    expect(envValidationSchema.validate(base).error).toBeDefined();
    expect(envValidationSchema.validate({ ...base, NODE_ENV: 'test' }).error).toBeDefined();
    expect(PROFILE_TTL_MS).toBe(2592000000);
  });
});
