import { readFileSync } from 'node:fs';

import type { JourneyRangeProfile } from '@novaway/shared-types';
import { readJourneyRangeProfile } from './local-journey-range';

interface LocalPhoto {
  ownerId: string;
  vehicleId: string;
  photo: string;
  overheadPhoto?: string;
  rangeProfile?: JourneyRangeProfile;
}

const UUID = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const MAX_PHOTO_BYTES = 260_000;

export function loadLocalJourneyPhoto(file: string | undefined): LocalPhoto | null {
  if (!file) return null;
  const descriptor = readFileSync(file, 'utf8');
  if (descriptor.length > MAX_PHOTO_BYTES) throw new Error('Invalid local journey photo configuration.');
  const { ownerId, vehicleId, photo, overheadPhoto, rangeProfile } = JSON.parse(descriptor) as LocalPhoto;
  if (typeof ownerId !== 'string' || !UUID.test(ownerId) ||
      typeof vehicleId !== 'string' || !UUID.test(vehicleId) ||
      typeof photo !== 'string' || !/^data:image\/jpeg;base64,\/9j\/[A-Za-z0-9+/]+=*$/.test(photo)) {
    throw new Error('Invalid local journey photo configuration.');
  }
  if (overheadPhoto !== undefined &&
      (typeof overheadPhoto !== 'string' || !/^data:image\/webp;base64,UklGR[A-Za-z0-9+/]+=*$/.test(overheadPhoto))) {
    throw new Error('Invalid overhead image configuration.');
  }
  return { ownerId, vehicleId, photo, overheadPhoto, rangeProfile: readJourneyRangeProfile(rangeProfile) };
}

