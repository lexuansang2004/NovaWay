import { useCallback, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore, type RefObject } from 'react';
import { getToken } from '@/services/authService';
import { createGpsSocket, startTripGps, verifyGpsTrip, type GpsSharingState, type GpsTrip } from '@/services/tripGps';
import type { MotionSample } from '@/services/deviceMotion';
import type { MotionView } from './DeviceMotionPanel';
import { devicePermission, LOCATION_SETTINGS_HELP, observeDevicePermissionLoss, rememberDevicePermission } from '@/services/devicePermissions';
import { journeyIsVisible, observeJourneyVisibility, observeJourneyClock } from '@/services/journeyVisibility';
import { journeyPrimary } from '@/components/JourneyCard';
import { Link } from 'react-router-dom';
import { useAuth } from '@/contexts/AuthContext';
import { enqueueOfflineGps, flushOfflineGps, observeOfflineGps, offlineGpsEnabled } from '@/services/offlineTripSync';
import { acceptedCurrentTerms, getSessionSnapshot } from '@/services/authSession';
import { TermsLink } from '@/components/TermsLink';
import { useLocale } from '@/contexts/locale';

type GpsMode = 'publish' | 'guidance' | 'device';
const locationHelp = 'Nếu trình duyệt hỏi quyền vị trí, hãy chọn Cho phép. Nếu đã chặn, bật quyền vị trí chính xác cho trình duyệt hoặc cho trang NovaWay rồi thử lại.';

export function TripGpsPanel({ trip, autoStart, allowSharing, pauseVersion, stopControl, onChange, follow, trackForNavigation = false, navigationResumeVersion = 0 }: {
  trip: GpsTrip; autoStart: boolean; allowSharing: boolean; pauseVersion: number; onChange: (view: MotionView) => void;
  trackForNavigation?: boolean; navigationResumeVersion?: number;
  stopControl: RefObject<(() => void) | null>;
  follow: boolean;
}) {
  const { user } = useAuth();
  const { t } = useLocale();
  const owner = user?.id;
  const acceptedTerms = acceptedCurrentTerms(user);
  const offlineEnabled = useSyncExternalStore(observeOfflineGps, () => !!owner && offlineGpsEnabled(owner));
  const [mode, setMode] = useState<GpsMode | null>(null);
  const [status, setStatus] = useState<GpsSharingState>({ phase: 'stopped', message: 'Chưa bật đo tốc độ hoặc chia sẻ GPS trên thiết bị này.', attempted: 0 });
  const [sample, setSample] = useState<MotionSample | null>(null), [now, setNow] = useState(Date.now());
  const binding = useMemo(() => ({ id: trip.id, vehicle_id: trip.vehicle_id, started_at: trip.started_at }), [trip.id, trip.vehicle_id, trip.started_at]);
  const control = useRef<{ cancel: AbortController; release?: () => void; mode: GpsMode } | null>(null);
  const notify = useRef(onChange); notify.current = onChange;
  const stopping = useCallback((message?: string) => {
    const previous = control.current; control.current = null; previous?.cancel.abort(); previous?.release?.();
    setMode(null); setSample(null); notify.current({ sample: null, follow: false });
    if (message) setStatus(s => ({ ...s, phase: 'stopped', message }));
  }, []);
  useLayoutEffect(() => {
    const stop = () => stopping('Đã tạm dừng gửi để xử lý kết thúc chuyến. Nếu chuyến vẫn hoạt động, hãy chủ động tiếp tục.');
    stopControl.current = stop;
    return () => { if (stopControl.current === stop) stopControl.current = null; };
  }, [stopControl, stopping]);
  const begin = useCallback(async (nextMode: GpsMode, manual = false) => {
    const publish = nextMode === 'publish';
    if (!acceptedTerms) return;
    if ((publish && !allowSharing) || !journeyIsVisible()) return;
    if (control.current) { if (!publish || control.current.mode === 'publish') return; stopping(); }
    if (!window.isSecureContext || !navigator.geolocation) { setStatus({ phase: 'stopped', attempted: 0, message: 'Cần HTTPS hoặc localhost và thiết bị hỗ trợ vị trí.' }); return; }
    const own = { cancel: new AbortController(), release: undefined as (() => void) | undefined, mode: nextMode }, token = getToken();
    control.current = own; setMode(nextMode); setStatus({ phase: 'connecting', message: 'Đang kiểm tra chuyến trước khi mở GPS…', attempted: 0 });
    const current = () => control.current === own && !own.cancel.signal.aborted && token === getToken() && journeyIsVisible();
    try {
      const permission = await devicePermission('geolocation');
      if (!current()) return;
      if (permission === 'denied' || (!manual && permission !== 'granted')) {
        stopping(permission === 'denied' ? LOCATION_SETTINGS_HELP : 'Hãy bật GPS để cấp quyền vị trí cho chuyến đi.');
        return;
      }
      await verifyGpsTrip(binding, own.cancel.signal);
      if (!current()) return;
      let recorded = false;
      own.release = startTripGps({ trip: binding, geo: navigator.geolocation, socket: publish ? createGpsSocket(token!) : null, current,
        offline: publish && owner ? {
          enabled: () => offlineGpsEnabled(owner),
          store: payload => enqueueOfflineGps(owner, binding.vehicle_id, payload, current),
        } : undefined,
        onMotion: next => { if (current()) {
          if (!recorded) { rememberDevicePermission('geolocation', 'granted'); recorded = true; }
          setSample(next); setNow(Date.now());
        } },
        onState: next => {
          if (!current()) return;
          setStatus(next);
          if (next.phase === 'ready' && publish && owner) {
            void flushOfflineGps(owner, () => getSessionSnapshot().user?.id === owner).catch(() => {});
          }
          if (next.phase === 'stopped') {
            control.current = null; own.cancel.abort(); setMode(null); setSample(null);
            notify.current({ sample: null, follow: false });
          }
        },
      });
    } catch (error) { if (current()) stopping(error instanceof Error ? error.message : 'Chưa xác nhận được chuyến đi.'); }
  }, [binding, stopping, acceptedTerms, allowSharing, owner]);
  // Layout cleanup invalidates callbacks before the next committed screen can interact.
  useLayoutEffect(() => {
    if (autoStart && allowSharing && pauseVersion === 0) void begin('publish');
    const hide = () => { if (!journeyIsVisible()) stopping('Đã tạm dừng khi rời màn hình. Cần chọn tiếp tục; chuyến trên máy chủ chưa tự kết thúc.'); };
    const releaseVisibility = observeJourneyVisibility(hide);
    return () => { stopping(); releaseVisibility(); };
  }, [autoStart, allowSharing, pauseVersion, begin, stopping]);
  useLayoutEffect(() => {
    if (trackForNavigation && pauseVersion === 0) void begin('guidance');
    else if (!trackForNavigation && control.current?.mode === 'guidance') stopping('Đã dừng định vị chỉ dẫn. Chuyến đi vẫn đang hoạt động.');
  }, [trackForNavigation, navigationResumeVersion, pauseVersion, begin, stopping]);
  useLayoutEffect(() => { if (pauseVersion > 0) stopping('Đã tạm dừng gửi để xử lý kết thúc chuyến. Nếu chuyến vẫn hoạt động, hãy chủ động tiếp tục.'); }, [pauseVersion, stopping]);
  const tracking = mode !== null, publishing = mode === 'publish';
  const stale = !!sample && now - sample.fix.timestamp > 15000;
  useLayoutEffect(() => { notify.current({ sample: tracking && !stale ? sample : null, follow: tracking && !stale && follow }); }, [sample, tracking, stale, follow]);
  useLayoutEffect(() => { if (tracking) return observeJourneyClock(() => setNow(Date.now())); }, [tracking]);
  useLayoutEffect(() => {
    if (!tracking) return;
    return observeDevicePermissionLoss('geolocation', () => {
      if (control.current) stopping(LOCATION_SETTINGS_HELP);
    });
  }, [tracking, stopping]);
  const button = 'min-h-11 rounded-lg border border-cyan-300/40 px-3 py-2 focus-visible:outline-2 focus-visible:outline-white disabled:opacity-50';
  return <section aria-label="Chia sẻ GPS chuyến đi" className="space-y-3 border-y border-cyan-300/20 bg-slate-900 p-4 text-sm text-slate-200 [overflow-wrap:anywhere]">
    <h2 className="text-base font-semibold text-white">Vị trí và tốc độ trong chuyến</h2>
    <p role="status" aria-label="Trạng thái chia sẻ GPS" className="text-cyan-100">{stale ? 'Vị trí đã cũ; đang chờ dữ liệu mới.' : status.message}</p>
    {tracking && <><p aria-label="Tốc độ thiết bị trong chuyến" className="text-2xl font-semibold tabular-nums text-cyan-200">{sample?.speedKmh == null || stale ? '— km/h' : `${sample.speedKmh.toFixed(1)} km/h`}</p>
      {sample && !stale && <p>Sai số ±{Math.ceil(sample.fix.accuracy)} m · {sample.speedSource === 'gps' ? 'Tốc độ thiết bị' : sample.speedSource === 'estimated' ? 'Tốc độ ước tính' : 'Đã có vị trí, đang chờ đủ dữ liệu tốc độ'}</p>}
    </>}
    {!acceptedTerms && <TermsLink from="trip" />}
    {acceptedTerms && <div className="flex flex-wrap gap-2">
      {tracking && <button type="button" className={button} onClick={() => stopping('Đã dừng định vị trên thiết bị này. Chuyến đi vẫn có thể đang hoạt động trên máy chủ.')}>
        {publishing ? 'Dừng chia sẻ GPS' : mode === 'guidance' ? 'Dừng định vị chỉ dẫn' : 'Dừng đo tốc độ'}
      </button>}
      {allowSharing && !publishing && <button type="button" className={tracking ? button : journeyPrimary} onClick={() => void begin('publish', true)}>{tracking ? 'Chia sẻ GPS trong chuyến' : 'Tiếp tục chia sẻ GPS'}</button>}
      {!tracking && <button type="button" className={button} onClick={() => void begin(trackForNavigation ? 'guidance' : 'device', true)}>{trackForNavigation ? 'Tiếp tục định vị chỉ dẫn' : 'Đo tốc độ bằng GPS'}</button>}
    </div>}
    {!tracking && <p className="text-xs text-slate-300">{locationHelp}</p>}
    {!allowSharing && <Link to="/setup?journey=1" className="inline-flex min-h-11 items-center text-sm text-cyan-200 underline underline-offset-4">Tùy chọn chia sẻ GPS</Link>}
    {allowSharing && <p className="text-xs text-amber-100">{t('Điểm GPS gửi lên được lưu cùng chuyến đi.', 'Uploaded GPS points are saved with this trip.')}</p>}
    {(publishing || status.attempted > 0) && <p className="text-xs text-slate-300">{t('Lần phát trực tiếp', 'Live send attempts')}: {status.attempted}</p>}
    {allowSharing && <Link to="/offline-sync" className="inline-flex min-h-11 items-center rounded text-sm text-cyan-200 underline focus-visible:outline-2 focus-visible:outline-cyan-200">{offlineEnabled ? t('Đã bật lưu GPS ngoại tuyến', 'Offline GPS storage is on') : t('Bật lưu GPS ngoại tuyến', 'Enable offline GPS storage')}</Link>}
    {!publishing && <p className="text-xs text-slate-300">Đo tốc độ trên thiết bị không gửi GPS. Theo dõi tạm dừng khi trình duyệt bị ẩn.</p>}
  </section>;
}
