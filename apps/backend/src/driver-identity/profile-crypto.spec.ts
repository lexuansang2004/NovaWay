import { randomBytes } from 'node:crypto';
import { decryptDescriptor, encryptDescriptor, PROFILE_TTL_MS } from './profile-crypto';
import { DriverFaceProfile } from './driver-face-profile.entity';

function vector() { const b = Buffer.alloc(512); b.writeFloatLE(1, 0); return b; }
function profile() {
  return Object.assign(new DriverFaceProfile(), { id: 'profile-a', userId: 'a', keyId: 'k1', modelVersion: 'm1',
    createdAt: new Date(1000), consentAt: new Date(1000), expiresAt: new Date(1000 + PROFILE_TTL_MS) });
}
describe('derived reference envelope', () => {
  const key = randomBytes(32);
  it('persists only authenticated ciphertext, decrypts after reconstruction and uses fresh IVs', () => {
    const p = profile(); const v = vector(); encryptDescriptor(p, v, key);
    expect(p.ciphertext.equals(v)).toBe(false); expect(p.ciphertext.length).toBe(512);
    expect(decryptDescriptor(Object.assign(new DriverFaceProfile(), p), key)).toEqual(v);
    const q = profile(); encryptDescriptor(q, v, key);
    expect(q.iv.equals(p.iv)).toBe(false); expect(q.ciphertext.equals(p.ciphertext)).toBe(false);
  });
  it.each(['id', 'userId', 'keyId', 'modelVersion', 'consentAt', 'createdAt', 'expiresAt'] as const)('rejects tampered binding %s', (field) => {
    const p = profile(); encryptDescriptor(p, vector(), key);
    if (p[field] instanceof Date) (p as unknown as Record<string, unknown>)[field] = new Date(2000);
    else (p as unknown as Record<string, unknown>)[field] = 'other';
    expect(() => decryptDescriptor(p, key)).toThrow();
  });
  it('rejects wrong key, ciphertext or tag', () => {
    const p = profile(); encryptDescriptor(p, vector(), key);
    expect(() => decryptDescriptor(p, randomBytes(32))).toThrow();
    p.ciphertext[3] ^= 1; expect(() => decryptDescriptor(p, key)).toThrow();
    p.ciphertext[3] ^= 1; p.tag[0] ^= 1; expect(() => decryptDescriptor(p, key)).toThrow();
  });
  it.each([Buffer.alloc(512), Buffer.alloc(4), (() => { const b = vector(); b.writeFloatLE(NaN); return b; })()])('rejects malformed descriptors before encryption', (bytes) => {
    expect(() => encryptDescriptor(profile(), bytes, key)).toThrow();
  });
});
