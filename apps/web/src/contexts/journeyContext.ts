import { createContext, useContext } from 'react';
import type { useLiveTrip } from '@/services/useLiveTrip';
export type JourneyLive = ReturnType<typeof useLiveTrip>;
export const JourneyContext = createContext<{ live: JourneyLive; restore: () => void; floating: boolean } | null>(null);
export function useJourney() {
  const value = useContext(JourneyContext);
  if (!value) throw new Error('JourneyWorkspace chưa sẵn sàng.');
  return value;
}
