import { ConfigService } from '@nestjs/config';
import { DataSource, EntityManager } from 'typeorm';
import { validate } from 'class-validator';
import { AccountProfileService } from './account-profile.service';
import { AccountProfile } from './account-profile.entity';
import { normalizePersonalProfile } from './personal-profile';
import { decryptPersonalProfile, encryptPersonalProfile } from './personal-profile-crypto';
import { SaveAccountProfileDto } from './account-profile.dto';
import { envValidationSchema } from '../config/env.validation';

const input = () => ({ full_name: 'Người dùng minh họa', birth_date: '2000-02-29', identity_number: '000000000123' });
const key = Buffer.alloc(32, 71);
function record(): AccountProfile {
  return Object.assign(new AccountProfile(), { userId: 'user-a', revision: 1, keyId: 'test-key',
    consentAt: new Date('2026-11-12T00:00:00Z'), updatedAt: new Date('2026-11-12T00:00:00Z') });
}
describe('personal profile data and authenticated encryption', () => {
  it('keeps leading zeros, normalizes whitespace and NFC, and fills null fields', () => {
    expect(normalizePersonalProfile({ ...input(), full_name: '  Người dùng minh họa  ' })).toMatchObject({
      full_name: 'Người dùng minh họa', identity_number: '000000000123', phone: null, gender: 'unspecified',
    });
  });
  it.each([
    { birth_date: '2025-02-29' }, { birth_date: '2999-01-01' }, { birth_date: '1899-12-31' },
    { identity_number: 123456789012 }, { identity_number: '123' }, { full_name: 'A' },
    { full_name: 'A\u0000B' }, { phone: '<script>' }, { gender: {} }, { gender: ['male'] }, { verified: true },
    { identity_issued_on: '2026-11-01', identity_expires_on: '2026-10-31' },
  ])('rejects malformed data without echoing its values: %j', data => {
    expect(() => normalizePersonalProfile({ ...input(), ...data })).toThrow('Thông tin hồ sơ chưa hợp lệ');
  });
  it('accepts expired declarations without changing their verification status', () => {
    expect(normalizePersonalProfile({ ...input(), license_expires_on: '2020-01-01' }).license_expires_on).toBe('2020-01-01');
  });
  it('encrypts without plaintext, produces fresh IVs and round-trips', () => {
    const a = record(), b = record(), data = normalizePersonalProfile(input());
    encryptPersonalProfile(a, data, key); encryptPersonalProfile(b, data, key);
    expect(decryptPersonalProfile(a, key)).toEqual(data);
    expect(a.ciphertext!.includes(Buffer.from(data.full_name))).toBe(false);
    expect(a.ciphertext!.equals(b.ciphertext!)).toBe(false);
    expect(a.iv!.equals(b.iv!)).toBe(false);
  });
  it.each(['userId', 'revision', 'keyId', 'consentAt', 'updatedAt', 'tag', 'ciphertext'])('authenticates %s', field => {
    const p = record(); encryptPersonalProfile(p, normalizePersonalProfile(input()), key);
    if (field === 'userId') p.userId = 'user-b';
    if (field === 'revision') p.revision++;
    if (field === 'keyId') p.keyId = 'different';
    if (field === 'consentAt') p.consentAt = new Date();
    if (field === 'updatedAt') p.updatedAt = new Date();
    if (field === 'tag') p.tag![0] ^= 1;
    if (field === 'ciphertext') p.ciphertext![0] ^= 1;
    expect(() => decryptPersonalProfile(p, key)).toThrow();
  });
  it('rejects a wrong key', () => {
    const p = record(); encryptPersonalProfile(p, normalizePersonalProfile(input()), key);
    expect(() => decryptPersonalProfile(p, Buffer.alloc(32, 72))).toThrow();
  });
  it('validates request envelopes and forbids client identity claims', async () => {
    const errors = await validate(Object.assign(new SaveAccountProfileDto(), { expected_revision: -1, consent: true, profile: input(), verified: true }),
      { whitelist: true, forbidNonWhitelisted: true });
    expect(errors.map(e => e.property).sort()).toEqual(['expected_revision', 'verified']);
  });
});

describe('account profile transactions and lifecycle', () => {
  let service: AccountProfileService;
  let rows: Map<string, AccountProfile>;
  let config: Record<string, unknown>;
  let manager: { query: jest.Mock; findOneBy: jest.Mock; save: jest.Mock };
  beforeEach(() => {
    rows = new Map();
    config = { ACCOUNT_PROFILE_ENABLED: true, NODE_ENV: 'test', ACCOUNT_PROFILE_ENCRYPTION_KEY: key.toString('hex'), ACCOUNT_PROFILE_KEY_ID: 'test-key' };
    manager = { query: jest.fn().mockResolvedValue([]), findOneBy: jest.fn((_entity, where) => Promise.resolve(rows.get(where.userId) ?? null)),
      save: jest.fn((_entity, row: AccountProfile) => { rows.set(row.userId, row); return Promise.resolve(row); }) };
    service = new AccountProfileService({ transaction: (fn: (m: EntityManager) => unknown) => fn(manager as unknown as EntityManager) } as unknown as DataSource,
      { get: (name: string) => config[name] } as ConfigService);
  });
  afterEach(() => service.onModuleDestroy());
  const command = (revision = 0) => ({ expected_revision: revision, consent: true, profile: input() });
  it('returns missing and self-declared snapshots, isolated by authenticated subject', async () => {
    expect(await service.get('a')).toEqual({ revision: 0, profile: null, verification_status: 'not_submitted', updated_at: null });
    expect((await service.save('a', command())).verification_status).toBe('self_declared');
    expect((await service.get('b')).profile).toBeNull();
    expect(manager.query.mock.calls.some(c => String(c[0]).includes('pg_advisory_xact_lock') && c[1][0] === 'a')).toBe(true);
  });
  it('consent is separate and required before any write', async () => {
    await expect(service.save('a', { ...command(), consent: false })).rejects.toMatchObject({ status: 400 });
    expect(manager.save).not.toHaveBeenCalled();
  });
  it('rejects stale save and delete, preserving the current ciphertext', async () => {
    await service.save('a', command()); const original = rows.get('a')!.ciphertext;
    await expect(service.save('a', command())).rejects.toMatchObject({ status: 409 });
    await expect(service.remove('a', 0)).rejects.toMatchObject({ status: 409 });
    expect(rows.get('a')!.ciphertext).toEqual(original);
  });
  it('uses a tombstone across delete/recreate to reject ABA stale writes', async () => {
    await service.save('a', command()); await service.remove('a', 1);
    expect(rows.get('a')).toMatchObject({ revision: 2, ciphertext: null, keyId: null, iv: null, tag: null, consentAt: null });
    await service.save('a', command(2));
    await expect(service.save('a', command(1))).rejects.toMatchObject({ status: 409 });
    expect((await service.get('a')).revision).toBe(3);
  });
  it('delete of missing data invalidates a previously loaded empty revision', async () => {
    await service.remove('a', 0);
    await expect(service.save('a', command())).rejects.toMatchObject({ status: 409 });
  });
  it('does not overwrite unreadable data after a key ID change', async () => {
    await service.save('a', command()); rows.get('a')!.keyId = 'previous-key';
    await expect(service.get('a')).rejects.toMatchObject({ status: 503 });
    await expect(service.save('a', command(1))).rejects.toMatchObject({ status: 503 });
    expect(rows.get('a')!.revision).toBe(1);
  });
  it('does not turn DB or corrupted-record failures into an empty profile', async () => {
    await service.save('a', command()); rows.get('a')!.tag![0] ^= 1;
    await expect(service.get('a')).rejects.toMatchObject({ status: 503 });
    manager.findOneBy.mockRejectedValueOnce(new Error('private-database-detail'));
    await expect(service.get('a')).rejects.toThrow('Hồ sơ chưa sẵn sàng');
  });
  it.each([{ ACCOUNT_PROFILE_ENABLED: false }, { NODE_ENV: 'production' }])('fails closed with %j', async change => {
    Object.assign(config, change); await expect(service.get('a')).rejects.toMatchObject({ status: 503 });
    expect(manager.save).not.toHaveBeenCalled();
  });
  it('rejects invalid delete revisions', async () => {
    await expect(service.remove('a', -1)).rejects.toMatchObject({ status: 400 });
  });
  it('rejects startup with enabled profiles but absent keys or production enablement', () => {
    const minimal = { DATABASE_URL: 'postgres://user:pass@localhost/test', JWT_SECRET: 'synthetic-test-only-secret', ACCOUNT_PROFILE_ENABLED: true };
    expect(envValidationSchema.validate(minimal).error).toBeDefined();
    expect(envValidationSchema.validate({ ...minimal, NODE_ENV: 'production', ACCOUNT_PROFILE_ENCRYPTION_KEY: key.toString('hex') }).error).toBeDefined();
  });
});
