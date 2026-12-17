import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';
import { DriverFaceProfile } from './driver-face-profile.entity';

export const FACE_MODEL_VERSION = 'opencv-yunet2023mar-sface2021dec-v1';
export const PROFILE_TTL_MS = 30 * 24 * 60 * 60 * 1000;

function aad(p: DriverFaceProfile): Buffer {
  return Buffer.from(JSON.stringify([p.id, p.userId, p.modelVersion, p.keyId,
    p.consentAt.toISOString(), p.createdAt.toISOString(), p.expiresAt.toISOString()]));
}

export function validateDescriptor(bytes: Buffer): void {
  if (bytes.length !== 512) throw new Error('Invalid descriptor');
  let norm = 0;
  for (let i = 0; i < 128; i++) {
    const n = bytes.readFloatLE(i * 4);
    if (!Number.isFinite(n)) throw new Error('Invalid descriptor');
    norm += n * n;
  }
  if (Math.abs(norm - 1) > 0.01) throw new Error('Invalid descriptor');
}

export function encryptDescriptor(p: DriverFaceProfile, bytes: Buffer, key: Buffer): void {
  validateDescriptor(bytes);
  p.iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', key, p.iv);
  cipher.setAAD(aad(p));
  p.ciphertext = Buffer.concat([cipher.update(bytes), cipher.final()]);
  p.tag = cipher.getAuthTag();
}

export function decryptDescriptor(p: DriverFaceProfile, key: Buffer): Buffer {
  const cipher = createDecipheriv('aes-256-gcm', key, p.iv);
  cipher.setAAD(aad(p));
  cipher.setAuthTag(p.tag);
  const bytes = Buffer.concat([cipher.update(p.ciphertext), cipher.final()]);
  try { validateDescriptor(bytes); return bytes; } catch (e) { bytes.fill(0); throw e; }
}
