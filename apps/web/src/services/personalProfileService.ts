import { apiClient } from '@/lib/apiClient';

export interface PersonalProfile {
  full_name: string; birth_date: string | null; gender: 'male' | 'female' | 'unspecified';
  nationality: string | null; phone: string | null; residence: string | null;
  identity_number: string | null; identity_issued_on: string | null; identity_expires_on: string | null;
  identity_issued_by: string | null; license_class: string | null; license_number: string | null; license_expires_on: string | null;
}
export interface PersonalProfileSnapshot {
  revision: number; profile: PersonalProfile | null; verification_status: 'not_submitted' | 'self_declared'; updated_at: string | null;
}
export const readPersonalProfile = (token: string, signal: AbortSignal) =>
  apiClient.get<PersonalProfileSnapshot>('/account/profile', token, { signal });
export const savePersonalProfile = (token: string, revision: number, profile: PersonalProfile, signal: AbortSignal) =>
  apiClient.put<PersonalProfileSnapshot>('/account/profile', { expected_revision: revision, consent: true, profile }, token, { signal });
export const removePersonalProfile = (token: string, revision: number, signal: AbortSignal) =>
  apiClient.delete<void>('/account/profile?revision=' + revision, token, { signal });
