import { ConfigService } from '@nestjs/config';
import { DataSource, EntityManager, Repository } from 'typeorm';
import { DriverProfileService } from './driver-profile.service';
import { DriverFaceProfile } from './driver-face-profile.entity';
import { UsersService } from '../users/users.service';
import { VehiclesService } from '../vehicles/vehicles.service';
import { FaceExtractor } from './local-face-extractor';
import { encryptDescriptor, FACE_MODEL_VERSION } from './profile-crypto';

const vector = (at = 0) => { const b = Buffer.alloc(512); b.writeFloatLE(1, at * 4); return b; };
describe('local presentation match against exact encrypted reference', () => {
  const key = Buffer.from('ac'.repeat(32), 'hex');
  let service: DriverProfileService, p: DriverFaceProfile;
  const m = { findOne: jest.fn() }, extractor = { extract: jest.fn() };
  const config: Record<string, unknown> = {};
  beforeEach(() => {
    jest.clearAllMocks();
    Object.assign(config, { LOCAL_FACE_ENABLED: true, NODE_ENV: 'test', LOCAL_FACE_ENCRYPTION_KEY: key.toString('hex'), LOCAL_FACE_KEY_ID: 'test-v1' });
    p = Object.assign(new DriverFaceProfile(), { id: 'profile-a', userId: 'a', modelVersion: FACE_MODEL_VERSION, keyId: 'test-v1', createdAt: new Date(), consentAt: new Date(), expiresAt: new Date(Date.now() + 60000) });
    encryptDescriptor(p, vector(), key); m.findOne.mockResolvedValue(p); extractor.extract.mockImplementation(async () => vector());
    service = new DriverProfileService({} as Repository<DriverFaceProfile>, {} as DataSource,
      { get: (k: string) => config[k] } as ConfigService, {} as UsersService, {} as VehiclesService, extractor as FaceExtractor);
  });
  afterEach(() => { service.onModuleDestroy(); jest.restoreAllMocks(); });
  const match = () => service.assertMatch(m as unknown as EntityManager, 'a', ['synthetic', 'synthetic', 'synthetic']);
  it('accepts a matching normalized descriptor and releases probe bytes', async () => {
    const b = vector(); extractor.extract.mockResolvedValue(b); await expect(match()).resolves.toBeUndefined();
    expect(b.equals(Buffer.alloc(512))).toBe(true); expect(m.findOne.mock.calls[0][1].where).toEqual({ userId: 'a' });
  });
  it('rejects another descriptor and releases it', async () => {
    const b = vector(1); extractor.extract.mockResolvedValue(b); await expect(match()).rejects.toMatchObject({ response: { error_code: 'DRIVER_NOT_MATCHED' } });
    expect(b.equals(Buffer.alloc(512))).toBe(true);
  });
  it.each([null, 'expired'] as const)('missing/expired reference rejects before extraction: %s', async mode => {
    if (mode === null) m.findOne.mockResolvedValue(null); else { p.expiresAt = new Date(Date.now()); }
    await expect(match()).rejects.toThrow(); expect(extractor.extract).not.toHaveBeenCalled();
  });
  it('expiry while inference runs rejects the result', async () => {
    const time = Date.now(); const clock = jest.spyOn(Date, 'now').mockReturnValue(time);
    extractor.extract.mockImplementation(async () => { clock.mockReturnValue(time + 60001); return vector(); });
    await expect(match()).rejects.toMatchObject({ response: { error_code: 'DRIVER_PROFILE_REQUIRED' } });
  });
  it.each(['owner', 'cipher', 'key', 'model'])('tampered or incompatible %s fails closed', async field => {
    if (field === 'owner') p.userId = 'b'; if (field === 'cipher') p.ciphertext[3] ^= 1;
    if (field === 'key') p.keyId = 'other'; if (field === 'model') p.modelVersion = 'other';
    await expect(match()).rejects.toThrow(); expect(extractor.extract).not.toHaveBeenCalled();
  });
  it('invalid extractor output cannot mint a match', async () => {
    extractor.extract.mockResolvedValue(Buffer.alloc(512)); await expect(match()).rejects.toThrow();
  });
  it('production cannot enable matching even when a key is present', async () => {
    config.NODE_ENV = 'production'; await expect(match()).rejects.toThrow(); expect(m.findOne).not.toHaveBeenCalled();
  });
});
