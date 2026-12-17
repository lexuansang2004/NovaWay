import { AlertTriangle } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { SafetyResult } from '@/services/roadSafety';
import type { TerrainDemoState } from '@/services/journeySafety';
import { navDistance } from '@/services/navigationPresentation';
import type { HereSpeedContext } from '@/services/hereRouteSpeed';
import { useReducedMotionNow } from '@/contexts/motionPreferenceContext';
import { useLocale } from '@/contexts/locale';

const signDistance = (m: number) => m < 1000 ? Math.round(m) + ' m' : navDistance(m);

export function JourneySafetyDetails({ result, hereSpeed }: { result: SafetyResult; hereSpeed: HereSpeedContext | null }) {
  const { t } = useLocale();
  const unknown = t('Chưa có dữ liệu', 'No data available');
  return <section aria-label={t('Biển báo trên tuyến', 'Signs on route')} className="space-y-2 rounded-2xl border border-white/15 p-3">
    <h3 className="font-semibold text-white">{t('Biển báo trên tuyến', 'Signs on route')}</h3>
    <p role="status" aria-label={t('Trạng thái dữ liệu biển báo', 'Sign data status')} className="text-xs text-slate-300">
      {result.status === 'unavailable' ? t('Chưa có dữ liệu biển báo đã kiểm chứng cho tuyến này.', 'Verified sign data is unavailable for this route.')
      : result.status === 'uncertain' ? t('Chờ vị trí khớp tuyến đủ chính xác để cảnh báo biển.', 'Waiting for an accurate route position before showing signs.')
      : result.conflict ? t('Dữ liệu giới hạn đang mâu thuẫn; hãy quan sát biển thực tế.', 'Speed-limit data conflicts. Follow the signs on the road.')
      : t('Đang kiểm các biển trong 1 km phía trước.', 'Checking for signs in the next 1 km.')}
    </p>
    <p className="text-xs text-slate-300">{t('Giới hạn hiện tại', 'Current limit')}: {result.currentLimit !== null ? result.currentLimit + ' km/h' : hereSpeed ? hereSpeed.current + ' km/h · ' + t('HERE theo tuyến', 'HERE route') : unknown}</p>
    {result.upcomingLimit && <p className="text-xs text-cyan-200">{t('Sắp tới', 'Upcoming')} {result.upcomingLimit.event.limitKmh} km/h · {t('còn', 'in')} {signDistance(result.upcomingLimit.distanceM)}</p>}
    {!result.upcomingLimit && hereSpeed?.ahead && <p className="text-xs text-cyan-200">{t('Sắp tới', 'Upcoming')} {hereSpeed.ahead.kmh} km/h · {t('còn', 'in')} {signDistance(hereSpeed.ahead.distanceM)} · {t('HERE theo tuyến', 'HERE route')}</p>}
    <ul aria-label={t('Các biển sắp tới', 'Upcoming signs')} className="space-y-2 text-xs">
      {result.alerts.map(a => <li key={a.event.id} className="flex justify-between gap-3 border-t border-white/10 pt-2"><span className="min-w-0 [overflow-wrap:anywhere]">{a.event.label}</span><strong className="shrink-0 text-cyan-100">{signDistance(a.distanceM)}</strong></li>)}
    </ul>
  </section>;
}

export function JourneySafetyCard({ result, hereSpeed, onOpen }: { result: SafetyResult; hereSpeed: HereSpeedContext | null; onOpen: () => void }) {
  const { t } = useLocale();
  const alerts = result.status === 'ready' ? result.alerts : [];
  const cards = alerts.map(({ event, distanceM }) => ({
    id: event.id, distanceM, limit: event.limitKmh,
    label: event.label,
  }));
  if (hereSpeed?.ahead && !alerts.some(item => item.event.kind === 'speed_limit')) {
    const { kmh, distanceM } = hereSpeed.ahead;
    cards.push({ id: 'here-reference', distanceM, limit: kmh,
      label: kmh + ' km/h ' + t('theo tuyến', 'on route') });
    cards.sort((a, b) => a.distanceM - b.distanceM);
  }
  if (cards.length === 0) return null;
  const details = t('Xem biển báo phía trước', 'View signs ahead');
  return <ul data-journey-full data-testid="journey-sign-alert" aria-label={t('Biển báo phía trước', 'Signs ahead')}
    className="journey-sign-alert flex w-max max-w-full snap-x gap-1.5 overflow-x-auto overscroll-x-contain px-0.5 py-0.5">
    {cards.map((card, index) => <li key={card.id} className="min-w-0 shrink-0 snap-start">
      <button type="button" data-testid="journey-upcoming-sign"
        aria-label={index === 0 ? details : details + ' · ' + card.label + ' · ' + signDistance(card.distanceM)}
        onClick={onOpen}
        className="flex min-h-11 w-40 max-w-full items-center gap-1.5 rounded-xl border border-amber-200/50 bg-slate-950/95 px-2 py-1 text-left text-white shadow-lg focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-cyan-200 sm:w-48">
        {card.limit ? <span aria-hidden="true" className="grid size-8 shrink-0 place-items-center rounded-full border-[3px] border-red-500 bg-white text-sm font-bold leading-none text-slate-950">{card.limit}</span>
        : <AlertTriangle aria-hidden="true" className="size-5 shrink-0 text-amber-200" />}
        <span className="min-w-0">
          <span className="block text-[10px] font-semibold leading-tight text-amber-100">{signDistance(card.distanceM)}{card.id === 'here-reference' && ' · HERE'}</span>
          <strong title={card.label} className="line-clamp-2 block break-words text-xs leading-tight">{card.label}</strong>
        </span>
      </button>
    </li>)}
  </ul>;
}

export function JourneySpeedLimit({ result, hereSpeed, standaloneClass }: {
  result: SafetyResult; hereSpeed: HereSpeedContext | null; standaloneClass?: string;
}) {
  const { t } = useLocale();
  const reduced = useReducedMotionNow();
  const current = result.conflict ? undefined : result.currentLimit ?? hereSpeed?.current;
  const hereSourced = result.currentLimit === null && hereSpeed !== null;
  const [last, setLast] = useState<{ value: number; here: boolean } | null>(null);
  useEffect(() => {
    if (current !== undefined) { setLast({ value: current, here: hereSourced }); return; }
    if (reduced) { setLast(null); return; }
    const timer = window.setTimeout(() => setLast(null), 240);
    return () => window.clearTimeout(timer);
  }, [current, hereSourced, reduced]);

  const leaving = current === undefined;
  const shown = leaving ? last : { value: current, here: hereSourced };
  if (!shown || (leaving && reduced)) return null;
  return <div data-journey-full={standaloneClass ? '' : undefined} data-limit-phase={leaving ? 'exit' : 'active'}
    className={(standaloneClass ?? 'mt-2 border-t border-white/15 pt-2') + (reduced ? '' : ' journey-limit-animate')}
    aria-hidden={leaving ? true : undefined}
    onAnimationEnd={event => { if (event.target === event.currentTarget && leaving) setLast(null); }}>
    <span aria-label={t('Giới hạn tốc độ hiện tại', 'Current speed limit')}
      data-testid={leaving ? undefined : 'journey-current-limit'}
      className="mx-auto grid h-10 w-10 place-items-center rounded-full border-[4px] border-red-500 bg-white text-lg font-bold leading-none text-slate-950 sm:h-14 sm:w-14 sm:text-2xl">{shown.value}</span>
    <span className="mt-1 block text-[9px] leading-tight text-slate-300">{shown.here ? t('HERE · Tuyến', 'HERE · Route') : t('Giới hạn', 'Limit')}</span>
  </div>;
}

export function JourneyTerrainDemo({ state }: { state: TerrainDemoState }) {
  if (state.phase === 'off') return null;
  const { cue } = state;
  const status = state.phase === 'loading' ? 'Đang lấy dữ liệu mẫu.'
    : state.phase === 'clear' ? 'Chưa có điểm mẫu phù hợp phía trước.'
    : state.phase === 'unavailable' ? 'Chưa có dữ liệu địa hình mẫu.'
    : 'Chờ vị trí mẫu hợp lệ.';
  return <section
    data-journey-full
    data-testid="journey-terrain-demo"
    data-phase={state.phase}
    aria-label="Mô phỏng cảnh báo địa hình"
    className="pointer-events-none absolute right-3 bottom-24 z-20 w-[min(17rem,calc(100%-92px))] rounded-xl border border-amber-200/60 bg-slate-950/95 px-3 py-2 text-white shadow-xl"
  >
    <h2 className="text-xs font-semibold text-amber-100">MÔ PHỎNG CẢNH BÁO ĐỊA HÌNH</h2>
    <p className="text-[10px] text-slate-300">TERRAIN SIMULATION — DỮ LIỆU MÔ PHỎNG</p>
    {cue ? <div data-testid="journey-terrain-warning" data-severity={cue.severity} data-distance-m={cue.aheadM} className="mt-1 flex gap-2">
      <AlertTriangle aria-hidden="true" className="h-5 w-5 shrink-0 text-amber-200" />
      <div className="min-w-0">
        <p className="line-clamp-2 break-words text-sm font-semibold">{cue.description ?? 'Không có mô tả mẫu'}</p>
        <p className="text-xs text-amber-100">{cue.severity === 'danger' ? 'Nguy hiểm' : 'Cảnh báo'} · {signDistance(cue.aheadM)} phía trước</p>
      </div>
    </div> : <p role="status" className="mt-1 text-xs text-slate-300">{status}</p>}
  </section>;
}
