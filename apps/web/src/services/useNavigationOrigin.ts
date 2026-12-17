import { useCallback, useEffect, useRef, useState } from 'react';
import type { DeviceFix } from './deviceLocation';
import { usableOrigin } from './journeyNavigation';

const unavailable = 'Chưa có vị trí đủ chính xác để tính tuyến. Hãy kiểm tra định vị thiết bị và thử tính tuyến lại.';
export class NavigationOriginError extends Error {}
type Pending = { finish: (fix?: DeviceFix, error?: Error) => void; newerThan: number };

function unavailableReason(fix: DeviceFix | null) {
  if (!fix) return unavailable;
  if (fix.accuracy > 150) return 'Định vị gần nhất có sai số ±' + Math.ceil(fix.accuracy) +
    ' m. Cần trong 150 m để tính tuyến. Hãy đứng ở nơi thoáng và thử lại.';
  if (Date.now() - fix.timestamp > 30_000) return 'Vị trí xuất phát đã cũ. Hãy lấy lại vị trí rồi tính tuyến.';
  return unavailable;
}

// Shares the map's bounded lookup and the journey's existing watch; never starts a publisher.
export function useNavigationOrigin(scope: string | undefined, fix: DeviceFix | null, locating: boolean, error: string, locate: () => void) {
  const latest = useRef({ fix, locating, locate }); latest.current = { fix, locating, locate };
  const pending = useRef<Pending | null>(null);
  const [waiting, setWaiting] = useState(false);
  const acquire = useCallback((signal: AbortSignal, newerThan = -Infinity): Promise<DeviceFix> => {
    if (signal.aborted) return Promise.reject(new DOMException('Aborted', 'AbortError'));
    const current = latest.current.fix;
    if (usableOrigin(current, Date.now()) && current.timestamp > newerThan) return Promise.resolve(current);
    return new Promise((resolve, reject) => {
      pending.current?.finish(undefined, new DOMException('Aborted', 'AbortError'));
      const abort = () => own.finish(undefined, new DOMException('Aborted', 'AbortError'));
      const timer = setTimeout(() => own.finish(undefined, new NavigationOriginError(unavailableReason(latest.current.fix))), 33_000);
      const own: Pending = { newerThan, finish: (value, failure) => {
        if (pending.current !== own) return;
        pending.current = null; clearTimeout(timer); signal.removeEventListener('abort', abort); setWaiting(false);
        if (value) resolve(value); else reject(failure ?? new NavigationOriginError(unavailable));
      } };
      pending.current = own; setWaiting(true); signal.addEventListener('abort', abort, { once: true });
      if (!latest.current.locating) latest.current.locate();
    });
  }, []);
  useEffect(() => {
    const own = pending.current; if (!own) return;
    if (usableOrigin(fix, Date.now()) && fix.timestamp > own.newerThan) own.finish(fix);
    else if (error) own.finish(undefined, new NavigationOriginError(error));
  }, [fix, error]);
  useEffect(() => {
    const cancel = () => pending.current?.finish(undefined, new DOMException('Aborted', 'AbortError'));
    const hide = () => { if (document.hidden) cancel(); };
    document.addEventListener('visibilitychange', hide);
    return () => { document.removeEventListener('visibilitychange', hide); cancel(); };
  }, [scope]);
  return { acquire, waiting };
}
