import type { PersonalProfile } from '@/services/personalProfileService';

export type ProfileDraft = { [K in keyof PersonalProfile]: string };
export type ProfileField = keyof PersonalProfile;
export const fieldLabels: Record<ProfileField, string> = {
  full_name: 'Họ và tên', birth_date: 'Ngày sinh', gender: 'Giới tính', nationality: 'Quốc tịch',
  phone: 'Số điện thoại', residence: 'Nơi cư trú', identity_number: 'Số căn cước (12 chữ số)',
  identity_issued_on: 'Ngày cấp căn cước', identity_expires_on: 'Ngày hết hạn căn cước (nếu có)',
  identity_issued_by: 'Cơ quan cấp', license_class: 'Hạng giấy phép lái xe',
  license_number: 'Số giấy phép lái xe', license_expires_on: 'Ngày hết hạn bằng lái (nếu có)',
};
export const personalFields: ProfileField[] = ['full_name', 'birth_date', 'gender', 'nationality', 'phone', 'residence'];
export const documentFields: ProfileField[] = ['identity_number', 'identity_issued_on', 'identity_expires_on', 'identity_issued_by', 'license_class', 'license_number', 'license_expires_on'];
export const fieldLimits: Partial<Record<ProfileField, number>> = { full_name: 120, nationality: 80, phone: 25, residence: 300, identity_number: 12, identity_issued_by: 120, license_class: 20, license_number: 30 };
export function draftFromProfile(p: PersonalProfile | null): ProfileDraft {
  const result = {} as ProfileDraft;
  for (const key of [...personalFields, ...documentFields]) result[key] = p?.[key] ?? (key === 'gender' ? 'unspecified' : '');
  return result;
}
export function profileFromDraft(draft: ProfileDraft): PersonalProfile {
  const result: Record<string, string | null> = {};
  for (const key of [...personalFields, ...documentFields]) result[key] = draft[key].normalize('NFC').trim() || null;
  return result as unknown as PersonalProfile;
}
export function validateProfileDraft(draft: ProfileDraft): Partial<Record<ProfileField, string>> {
  const errors: Partial<Record<ProfileField, string>> = {};
  const now = new Date().toISOString().slice(0, 10);
  for (const key of [...personalFields, ...documentFields]) {
    const v = draft[key].trim(), max = fieldLimits[key];
    if (max && v.length > max) errors[key] = 'Thông tin quá dài.';
    if ([...v].some(c => c.charCodeAt(0) < 32 || c.charCodeAt(0) === 127)) errors[key] = 'Không dùng ký tự điều khiển.';
    if (key.endsWith('_on') || key === 'birth_date') {
      if (v) {
        const date = new Date(v + 'T00:00:00Z');
        if (!/^\d{4}-\d{2}-\d{2}$/.test(v) || !Number.isFinite(date.getTime()) || date.toISOString().slice(0, 10) !== v || v < '1900-01-01') errors[key] = 'Ngày chưa hợp lệ.';
        else if (['birth_date', 'identity_issued_on'].includes(key) && v > now) errors[key] = 'Ngày này không được ở tương lai.';
      }
    }
  }
  if (draft.full_name.trim().length < 2) errors.full_name = 'Nhập họ và tên, ít nhất 2 ký tự.';
  if (draft.identity_number && !/^\d{12}$/.test(draft.identity_number.trim())) errors.identity_number = 'Nhập đủ 12 chữ số hoặc để trống.';
  if (draft.phone && (!/^[+\d ()-]+$/.test(draft.phone.trim()) || draft.phone.replace(/\D/g, '').length < 6)) errors.phone = 'Số điện thoại chưa hợp lệ.';
  if (draft.license_class && !/^[A-Za-z0-9 -]+$/.test(draft.license_class.trim())) errors.license_class = 'Nhập hạng ghi trên giấy phép.';
  if (draft.license_number && !/^[A-Za-z0-9-]+$/.test(draft.license_number.trim())) errors.license_number = 'Số giấy phép chưa hợp lệ.';
  if (draft.identity_issued_on && draft.identity_expires_on && draft.identity_expires_on < draft.identity_issued_on) errors.identity_expires_on = 'Ngày hết hạn không được trước ngày cấp.';
  return errors;
}
export function sameProfile(a: PersonalProfile | null, b: PersonalProfile | null): boolean {
  return a === null || b === null ? a === b : [...personalFields, ...documentFields].every(key => a[key] === b[key]);
}
