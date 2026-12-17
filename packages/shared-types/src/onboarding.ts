export const NOVAWAY_TERMS_VERSION = '2026-12-06-v1';

export interface AccountOnboarding {
  onboarding_seen_at: string | null;
  terms_version: string | null;
  terms_accepted_at: string | null;
}

export type OnboardingAction = { action: 'dismiss' } | { action: 'accept'; terms_version: string };
