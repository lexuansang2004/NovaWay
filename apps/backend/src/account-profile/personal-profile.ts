import { BadRequestException } from '@nestjs/common';

export interface PersonalProfile {
  full_name: string;
  birth_date: string | null;
  gender: 'male' | 'female' | 'unspecified';
  nationality: string | null;
  phone: string | null;
  residence: string | null;
  identity_number: string | null;
  identity_issued_on: string | null;
  identity_expires_on: string | null;
  identity_issued_by: string | null;
  license_class: string | null;
  license_number: string | null;
  license_expires_on: string | null;
}

const keys = ['full_name', 'birth_date', 'gender', 'nationality', 'phone', 'residence',
  'identity_number', 'identity_issued_on', 'identity_expires_on', 'identity_issued_by',
  'license_class', 'license_number', 'license_expires_on'];
const invalid = () => new BadRequestException({ error_code: 'VALIDATION_ERROR', message: 'Thông tin hồ sơ chưa hợp lệ. Hãy kiểm tra định dạng và ngày trên giấy tờ.' });

export function normalizePersonalProfile(value: unknown, now = new Date()): PersonalProfile {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw invalid();
  const data = value as Record<string, unknown>;
  if (Object.keys(data).some(key => !keys.includes(key))) throw invalid();
  function text(key: string, max: number, min = 1): string | null {
    const v = data[key];
    if (v === null || v === undefined || v === '') return null;
    if (typeof v !== 'string') throw invalid();
    const normalized = v.normalize('NFC').trim();
    if (!normalized) return null;
    if (normalized.length < min || normalized.length > max || [...normalized].some(c => c.charCodeAt(0) < 32 || c.charCodeAt(0) === 127)) throw invalid();
    return normalized;
  }
  function date(key: string, pastOnly = false): string | null {
    const v = text(key, 10);
    if (v === null) return null;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(v)) throw invalid();
    const parsed = new Date(v + 'T00:00:00.000Z');
    if (!Number.isFinite(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== v || v < '1900-01-01') throw invalid();
    if (pastOnly && v > now.toISOString().slice(0, 10)) throw invalid();
    return v;
  }
  const name = text('full_name', 120, 2);
  if (!name) throw invalid();
  const gender = data.gender ?? 'unspecified';
  if (typeof gender !== 'string' || !['male', 'female', 'unspecified'].includes(gender)) throw invalid();
  const phone = text('phone', 25, 6);
  if (phone && (!/^[+\d ()-]+$/.test(phone) || phone.replace(/\D/g, '').length < 6)) throw invalid();
  const number = text('identity_number', 12);
  if (number && !/^\d{12}$/.test(number)) throw invalid();
  const licenseClass = text('license_class', 20);
  const licenseNumber = text('license_number', 30);
  if (licenseClass && !/^[A-Za-z0-9 -]+$/.test(licenseClass)) throw invalid();
  if (licenseNumber && !/^[A-Za-z0-9-]+$/.test(licenseNumber)) throw invalid();
  const issued = date('identity_issued_on', true), expires = date('identity_expires_on');
  if (issued && expires && expires < issued) throw invalid();
  return { full_name: name, birth_date: date('birth_date', true), gender: gender as PersonalProfile['gender'],
    nationality: text('nationality', 80), phone, residence: text('residence', 300), identity_number: number,
    identity_issued_on: issued, identity_expires_on: expires, identity_issued_by: text('identity_issued_by', 120),
    license_class: licenseClass, license_number: licenseNumber, license_expires_on: date('license_expires_on') };
}
