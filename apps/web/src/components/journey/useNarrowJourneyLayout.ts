import { useSyncExternalStore } from 'react';

const query = '(max-width: 639px), (max-width: 950px) and (max-height: 480px)';
const matches = () => window.matchMedia(query).matches;

function subscribe(update: () => void) {
  const media = window.matchMedia(query);
  media.addEventListener('change', update);
  return () => media.removeEventListener('change', update);
}

export function useNarrowJourneyLayout() {
  return useSyncExternalStore(subscribe, matches, () => false);
}
