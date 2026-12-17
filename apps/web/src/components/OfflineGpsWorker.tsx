import { useEffect } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { flushOfflineGps } from '@/services/offlineTripSync';
import { getSessionSnapshot } from '@/services/authSession';

export function OfflineGpsWorker() {
  const { user } = useAuth();
  const owner = user?.id;
  useEffect(() => {
    if (!owner) return;
    const controller = new AbortController();
    const flush = () => {
      if (document.visibilityState !== 'visible') return;
      void flushOfflineGps(owner, () => getSessionSnapshot().user?.id === owner, controller.signal).catch(() => {});
    };
    flush();
    const timer = window.setInterval(flush, 30_000);
    window.addEventListener('online', flush);
    document.addEventListener('visibilitychange', flush);
    return () => {
      controller.abort();
      window.clearInterval(timer);
      window.removeEventListener('online', flush);
      document.removeEventListener('visibilitychange', flush);
    };
  }, [owner]);
  return null;
}
