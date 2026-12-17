import { useEffect } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { getToken } from '@/services/authService';
import { API_BASE_URL } from '@/lib/endpoints';
import { vehicleAccessEnabled } from '@/services/vehicleAccess';

export function AccountPresenceWorker() {
  const owner = useAuth().user?.id;
  useEffect(() => {
    const token = getToken();
    if (!owner || !token || !vehicleAccessEnabled || typeof crypto.randomUUID !== 'function') return;
    const controller = new AbortController();
    const url = API_BASE_URL + '/connections/presence/' + crypto.randomUUID();
    const headers = { Authorization: 'Bearer ' + token };
    let sending: Promise<Response> | undefined;
    let sent = false;
    let lastAttempt = 0;
    const beat = () => {
      if (sending || getToken() !== token || document.visibilityState !== 'visible' ||
          !navigator.onLine || Date.now() - lastAttempt < 10_000) return;
      lastAttempt = Date.now();
      sent = true;
      sending = fetch(url, { method: 'POST', headers,
        signal: AbortSignal.any([controller.signal, AbortSignal.timeout(8500)]) });
      void sending.catch(() => {}).finally(() => { sending = undefined; });
    };
    const removeLease = () => fetch(url, { method: 'DELETE', headers, keepalive: true }).catch(() => {});
    const leavePage = () => {
      if (!sent) return;
      sent = false;
      lastAttempt = 0;
      void removeLease();
    };
    beat();
    const timer = window.setInterval(beat, 30_000);
    window.addEventListener('online', beat);
    window.addEventListener('pagehide', leavePage);
    window.addEventListener('pageshow', beat);
    document.addEventListener('visibilitychange', beat);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('online', beat);
      window.removeEventListener('pagehide', leavePage);
      window.removeEventListener('pageshow', beat);
      document.removeEventListener('visibilitychange', beat);
      if (sent) {
        // A sign-out can overlap a heartbeat. Let it settle before deleting its lease.
        if (sending) void sending.catch(() => {}).then(removeLease);
        else void removeLease();
      } else {
        controller.abort();
      }
    };
  }, [owner]);
  return null;
}

