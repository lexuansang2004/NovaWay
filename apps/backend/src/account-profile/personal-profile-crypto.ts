import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';
import { AccountProfile } from './account-profile.entity';
import { normalizePersonalProfile, PersonalProfile } from './personal-profile';

function aad(p: AccountProfile): Buffer {
  return Buffer.from(JSON.stringify(['novaway-account-profile-v1', p.userId, p.revision, p.keyId,
    p.consentAt!.toISOString(), p.updatedAt.toISOString()]));
}
export function encryptPersonalProfile(p: AccountProfile, data: PersonalProfile, key: Buffer): void {
  p.iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', key, p.iv);
  cipher.setAAD(aad(p));
  const bytes = Buffer.from(JSON.stringify(data));
  try { p.ciphertext = Buffer.concat([cipher.update(bytes), cipher.final()]); p.tag = cipher.getAuthTag(); }
  finally { bytes.fill(0); }
}
export function decryptPersonalProfile(p: AccountProfile, key: Buffer): PersonalProfile {
  const cipher = createDecipheriv('aes-256-gcm', key, p.iv!);
  cipher.setAAD(aad(p)); cipher.setAuthTag(p.tag!);
  const bytes = Buffer.concat([cipher.update(p.ciphertext!), cipher.final()]);
  try { return normalizePersonalProfile(JSON.parse(bytes.toString('utf8'))); }
  finally { bytes.fill(0); }
}
