export interface JourneySetup { share: boolean; match: boolean }

const currentSession = new Map<string, JourneySetup>();
const key = (userId: string) => `novaway.journey-setup.v1:${userId}`;

export function readJourneySetup(userId: string): JourneySetup | null {
  const current = currentSession.get(userId);
  if (current) return current;
  try {
    const value = JSON.parse(localStorage.getItem(key(userId)) ?? 'null');
    return value && typeof value.share === 'boolean' && typeof value.match === 'boolean'
      ? { share: value.share, match: value.match } : null;
  } catch { return null; }
}

export function saveJourneySetup(userId: string, choice: JourneySetup) {
  currentSession.set(userId, choice);
  try { localStorage.setItem(key(userId), JSON.stringify(choice)); } catch { /* This session can still continue. */ }
}

export { devicePermission } from './devicePermissions';

export const LOCATION_SETUP_REQUIRED = 'Cần cấp quyền vị trí trong thiết lập thiết bị.';

export const DRIVER_CAMERA: MediaStreamConstraints = {
  video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } },
  audio: false,
};
