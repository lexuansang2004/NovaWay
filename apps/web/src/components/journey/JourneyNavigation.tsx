import { useLocale } from '@/contexts/locale';
import { useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { Dialog } from 'radix-ui';
import { Navigation, Search, X, MapPin, ArrowUpRight, LoaderCircle, Eye, EyeOff } from 'lucide-react';
import { journeyPrimary, journeySecondary } from '@/components/JourneyCard';
import type { useJourneyNavigation } from '@/services/useJourneyNavigation';
import { navDistance, navDuration, navigationGuidance, navigationSummary } from '@/services/navigationPresentation';
import { JourneyGuidanceHeader } from './JourneyGuidanceHeader';
type Model = ReturnType<typeof useJourneyNavigation>;
import { usableOrigin, usableSearchContext } from '@/services/journeyNavigation';
import type { DeviceFix } from '@/services/deviceLocation';
import { JourneyVoiceControl } from './JourneyVoiceControl';
import type { useJourneyVoice } from '@/services/useJourneyVoice';
import { useReducedMotionNow } from '@/contexts/motionPreferenceContext';
import { useNarrowJourneyLayout } from './useNarrowJourneyLayout';
export function JourneyNavigation({ nav, fix, now, onLocate, onTrack, voice, locating = false, upcomingSign, guidanceDock, attachPreviewMap }: {
  nav: Model; fix: DeviceFix | null; now: number; onLocate: () => void; onTrack: () => void; voice: ReturnType<typeof useJourneyVoice>;
  locating?: boolean; upcomingSign?: ReactNode; guidanceDock: HTMLElement | null;
  attachPreviewMap: (slot: HTMLDivElement | null) => void;
}) {
  const { t } = useLocale();
  const [query, setQuery] = useState(''), [stepsOpen, setStepsOpen] = useState(false);
  const [guidanceVisible, setGuidanceVisible] = useState(true);
  const narrow = useNarrowJourneyLayout();
  const guidanceToggle = useRef<HTMLButtonElement>(null);
  const restoreToggleFocus = useRef(false);
  useLayoutEffect(() => {
    if (restoreToggleFocus.current) guidanceToggle.current?.focus({ preventScroll: true });
    restoreToggleFocus.current = false;
  }, [guidanceVisible]);
  const reduced = useReducedMotionNow();
  const input = useRef<HTMLInputElement>(null), scrollArea = useRef<HTMLDivElement>(null);
  const focusSearch = useRef(false);
  useLayoutEffect(() => {
    if (!nav.open) return;
    if (scrollArea.current) scrollArea.current.scrollTop = 0;
    if (!nav.destination && focusSearch.current) {
      focusSearch.current = false;
      input.current?.focus({ preventScroll: true });
    }
  }, [nav.open, nav.destination]);

  function changeDestination() {
    focusSearch.current = true;
    setQuery('');
    setStepsOpen(false);
    nav.changeDestination();
  }
  if (!nav.available) return null;
  const goodOrigin = usableOrigin(fix, Math.max(now, Date.now())), searchContext = usableSearchContext(fix, Math.max(now, Date.now())), summary = navigationSummary(nav);
  const guidance = navigationGuidance(nav);
  const docked = narrow && !!guidanceDock;
  const DisplayIcon = guidanceVisible ? EyeOff : Eye;
  const displayLabel = guidanceVisible ? t("Ẩn chỉ dẫn", "Hide guidance") : t("Hiện chỉ dẫn", "Show guidance");
  const displayToggle = <button type="button" ref={guidanceToggle} aria-label={displayLabel} title={displayLabel}
    className={'flex h-11 shrink-0 items-center justify-center gap-1.5 rounded-xl border border-white/15 bg-slate-950/95 text-xs font-semibold text-cyan-200 focus-visible:outline-2 focus-visible:outline-cyan-200 ' + (guidanceVisible ? 'w-11' : 'min-w-11 px-2')}
    onClick={() => { restoreToggleFocus.current = true; setGuidanceVisible(!guidanceVisible); }}>
    <DisplayIcon aria-hidden="true" className="h-5 w-5 shrink-0" />
    {!guidanceVisible && <span className="journey-restore-label">{displayLabel}</span>}
  </button>;
  const guidanceStack = guidance && <div data-journey-full
    className={docked ? 'journey-docked-stack' : 'journey-guidance-stack pointer-events-none absolute left-[max(12px,env(safe-area-inset-left))] right-[max(12px,env(safe-area-inset-right))] top-[calc(max(12px,env(safe-area-inset-top))+64px)] z-20 mx-auto flex max-w-2xl flex-col gap-1 [&>*]:pointer-events-auto'}>
    {guidanceVisible && <JourneyGuidanceHeader detail={guidance} summary={summary} onOpen={() => nav.setOpen(true)} voice={voice} displayToggle={displayToggle} />}
    {upcomingSign}
  </div>;
  return <>
    {guidance ? <>
      {docked ? createPortal(guidanceStack, guidanceDock) : guidanceStack}
      {!guidanceVisible && <div data-journey-full data-journey-overlay-control className="journey-guidance-restore absolute left-[max(12px,env(safe-area-inset-left))] top-[calc(max(12px,env(safe-area-inset-top))+56px)] z-20 flex gap-1">
        {displayToggle}<JourneyVoiceControl voice={voice} />
      </div>}
    </> : <div data-journey-full data-journey-overlay-control className="journey-route-launcher absolute left-3 top-[132px] z-20 max-w-[min(340px,calc(100%-24px))]">
      {nav.picking ? <div className="rounded-2xl border border-cyan-300/40 bg-slate-950/95 p-3 text-sm shadow-xl"><p>{t("Chạm lên bản đồ để chọn điểm đến.", "Tap the map to choose your destination.")}</p><button type="button" onClick={nav.cancelPick} className={journeySecondary + ' mt-2'}>{t("Hủy chọn điểm", "Cancel selection")}</button></div> : <button type="button" onClick={() => nav.setOpen(true)} className="flex min-h-11 max-w-full items-center gap-2 rounded-2xl border border-cyan-300/30 bg-slate-950/95 px-4 py-3 text-left text-sm text-white shadow-xl focus-visible:outline-2 focus-visible:outline-cyan-200"><Navigation aria-hidden="true" className="h-5 w-5 shrink-0 text-cyan-200" /><span className="min-w-0 line-clamp-2">{summary || t("Đi đến đâu?", "Where to?")}</span></button>}
    </div>}
    <Dialog.Root open={nav.open} onOpenChange={v => v ? nav.setOpen(true) : nav.close()}>
      <Dialog.Portal><Dialog.Overlay className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-sm" />
        <Dialog.Content className="journey-route-planner fixed z-50 overflow-hidden bg-slate-900 text-slate-100 shadow-2xl">
          <div data-testid="journey-route-panel" className="journey-route-panel min-h-0 min-w-0 [overflow-wrap:anywhere]">
          <header className="flex min-w-0 items-center justify-between gap-2 border-b border-white/10 px-4 py-2">
            <div className="min-w-0">
              <Dialog.Title className="text-lg font-semibold leading-tight" aria-label={nav.plan ? t("Tuyến đường của bạn", "Your route") : undefined}>{nav.plan ? t("Chọn tuyến đường", "Choose a route") : nav.destination ? t("Điểm đến đã chọn", "Selected destination") : t("Bạn muốn đi đâu?", "Where would you like to go?")}</Dialog.Title>
              <Dialog.Description className={nav.plan ? 'mt-1 text-xs text-slate-400' : 'sr-only'}>{nav.plan ? t("HERE · Ước tính, không dùng giao thông trực tiếp.", "HERE estimate without live traffic.") : t("Chọn điểm đến để xem các tuyến.", "Choose a destination to see routes.")}</Dialog.Description>
            </div>
            {nav.destination && !nav.guiding && <button type="button" onClick={changeDestination} aria-label={t("Chọn điểm đến khác", "Choose another destination")} className={journeySecondary + ' shrink-0 px-2 text-xs'}>{t("Đổi điểm đến", "Change destination")}</button>}
            <Dialog.Close aria-label={t("Đóng chỉ đường", "Close directions")} className="grid h-11 w-11 shrink-0 place-items-center rounded-xl border border-white/15 focus-visible:outline-2 focus-visible:outline-cyan-200"><X aria-hidden="true" className="h-5 w-5" /></Dialog.Close>
          </header>
          <div ref={scrollArea} className="min-h-0 space-y-2 overflow-y-auto overscroll-contain px-4 py-2">
            {!nav.destination && <><form onSubmit={e => { e.preventDefault(); nav.search(query); }} className="space-y-3"><label htmlFor="journey-destination" className="block text-sm font-semibold">{t("Địa điểm hoặc địa chỉ ở Việt Nam", "Place or address in Vietnam")}</label><input ref={input} id="journey-destination" enterKeyHint="search" value={query} maxLength={160} onChange={e => setQuery(e.target.value)} autoComplete="off" placeholder={t("Nhập ít nhất 3 ký tự", "Enter at least 3 characters")} className="min-h-11 w-full rounded-xl border border-sky-200/25 bg-slate-950 p-3 text-base outline-cyan-300" /><button type="submit" disabled={nav.busy || nav.budgetExhausted || query.trim().length < 3} className={journeyPrimary + ' w-full gap-2'}><Search aria-hidden="true" className="h-4 w-4" />{nav.busy ? t("Đang tìm…", "Searching…") : t("Tìm điểm đến", "Find destination")}</button></form><div className="flex flex-wrap items-center gap-2 text-xs text-slate-300"><p className="min-w-0 flex-1">{searchContext ? t("Tìm tên địa điểm và địa chỉ quanh vị trí thiết bị gần nhất.", "Search for places and addresses near your last device location.") : t("Chưa có vị trí gần đây: hãy nhập địa chỉ đầy đủ, hoặc lấy vị trí để tìm theo tên địa điểm.", "Enter a full address or update your location to search nearby.")}</p>{!searchContext && <button type="button" onClick={onLocate} disabled={locating} aria-busy={locating} className={journeySecondary + ' gap-2'}>{locating && <LoaderCircle aria-hidden="true" className={'h-4 w-4 ' + (reduced ? '' : 'animate-spin')} />}{locating ? t("Đang tìm vị trí…", "Finding your location…") : t("Cập nhật vị trí", "Update location")}</button>}</div><button type="button" onClick={nav.pick} disabled={nav.busy} className={journeySecondary + ' w-full gap-2'}><MapPin aria-hidden="true" className="h-4 w-4" />{t("Chọn trên bản đồ", "Choose on map")}</button><ul className="space-y-2">{nav.places.map(place => <li key={place.id}><button type="button" onClick={() => nav.choose(place)} className="min-h-11 w-full rounded-xl border border-white/15 p-3 text-left text-sm hover:bg-cyan-300/10">{place.label}</button></li>)}</ul></>}
            {nav.destination && <div className="rounded-2xl border border-cyan-300/25 bg-cyan-300/5 px-3 py-2"><p className="text-xs text-cyan-200">{t("Điểm đến", "Destination")}</p><p className="font-semibold leading-tight">{nav.destination.label}</p></div>}
            {nav.destination && !nav.guiding && <p role="status" aria-label={t("Vị trí tính tuyến", "Route origin")} className="text-xs text-slate-300">{nav.waitingOrigin ? t("Đang tự cập nhật vị trí của chuyến đi…", "Updating your trip location…") : goodOrigin ? t("Dùng vị trí hiện tại của chuyến đi · ±", "Current trip location · ±") + Math.ceil(fix.accuracy) + ' m' + (fix.accuracy > 50 ? t(" · gần đúng, chỉ xem tuyến", " · approximate, route preview only") : '') : t("Vị trí sẽ tự cập nhật khi bạn tính tuyến.", "Your location will refresh when you calculate the route.")}</p>}
            {nav.destination && !nav.plan && <button type="button" onClick={nav.calculate} aria-busy={nav.busy} disabled={nav.busy || nav.budgetExhausted} className={journeyPrimary + ' w-full gap-2'}>{nav.waitingOrigin ? <LoaderCircle data-testid="route-origin-spinner" aria-hidden="true" className={'h-5 w-5 ' + (reduced ? '' : 'animate-spin')} /> : <ArrowUpRight aria-hidden="true" className="h-5 w-5" />}{nav.waitingOrigin ? t("Đang cập nhật vị trí…", "Updating location…") : nav.busy ? t("Đang tính tuyến…", "Calculating route…") : t("Tính tuyến đường", "Calculate route")}</button>}
            {nav.plan && <><div role="group" aria-label={t("Các tuyến đường", "Routes")} className="grid gap-2">{nav.plan.routes.map((r, i) => <button key={r.id} type="button" disabled={nav.guiding} aria-pressed={i === nav.selected} onClick={() => nav.select(i)} className={'flex min-h-12 items-center justify-between gap-3 rounded-2xl border px-3 py-1.5 text-left ' + (i === nav.selected ? 'border-cyan-300 bg-cyan-300/10' : 'border-white/15')}><span className="text-sm">Tuyến {i + 1}{nav.plan?.transport_mode === 'scooter' ? t(" · Xe máy", " · Scooter") : t(" · Ô tô", " · Car")}</span><span className="text-right"><strong className="block leading-tight text-cyan-200">{navDuration(r.duration_seconds)}</strong><span className="block text-xs leading-tight">{navDistance(r.distance_m)}</span></span></button>)}</div>
              <p role="status" className="text-sm text-cyan-100">{summary}</p>
              <p className="text-xs text-slate-400">{t("Tuyến theo loại xe từ HERE. Chưa kiểm giờ cấm và kích thước xe cụ thể; hãy đối chiếu biển báo thực tế.", "HERE routes are based on vehicle type. Follow posted restrictions for vehicle dimensions and hours.")}</p>
              {nav.guiding && (!nav.quality || nav.progress.outside >= 3) && <p className="text-sm text-amber-200">{nav.progress.recovery ? t("Đã nhận lại GPS. Đang đối chiếu vị trí với tuyến đường.", "GPS restored. Checking your position against the route.") : !nav.quality ? t("GPS chưa đủ chính xác hoặc đã cũ. Tiến độ đang tạm dừng.", "GPS is inaccurate or stale. Route progress is paused.") : nav.rerouting ? t("Đang tìm tuyến đến điểm đến đã chọn.", "Finding a route to the same destination.") : t("NovaWay tự tính lại khi xác nhận đi lệch tuyến. Bạn cũng có thể tính lại từ vị trí hiện tại.", "NovaWay reroutes when a deviation is confirmed. You can also recalculate from your current location.")}</p>}
              <button type="button" onClick={() => setStepsOpen(v => !v)} className={journeySecondary} aria-expanded={stepsOpen}>{t("Các bước chỉ dẫn", "Directions")}</button>
              {stepsOpen && <ol aria-label={t("Hướng dẫn từng chặng", "Turn-by-turn directions")} className="space-y-3 text-sm">{nav.route?.steps.map((step, i) => <li key={i} className="flex gap-3 border-b border-white/10 pb-2"><span className="text-cyan-300">{i + 1}</span><span>{step.instruction}</span></li>)}</ol>}
              {nav.guiding && !nav.quality && <button type="button" onClick={() => { nav.close(); onTrack(); }} className={journeySecondary + ' w-full'}>{t("Kiểm tra định vị chỉ dẫn", "Check navigation location")}</button>}
              {nav.progress.arrived && <p className="text-sm text-emerald-200">{t("Bạn đã đến gần điểm đến. Chuyến đi vẫn tiếp tục cho đến khi bạn kết thúc.", "You are near your destination. The trip continues until you end it.")}</p>}
            </>}
            {nav.error && <p role="alert" className="rounded-xl border border-amber-300/30 bg-amber-300/5 p-3 text-sm text-amber-200">{nav.error}</p>}
            {nav.destination && nav.guiding && <button type="button" onClick={nav.stop} className={journeySecondary + ' w-full'}>{t("Dừng chỉ dẫn", "Stop navigation")}</button>}
            <JourneyVoiceControl voice={voice} expanded />
          </div>
          {nav.plan && nav.guiding && nav.progress.outside >= 3 && <footer className="border-t border-white/10 bg-slate-900 px-4 py-2">
            <button type="button" onClick={nav.calculate} disabled={nav.busy || nav.rerouting || nav.budgetExhausted} className={journeyPrimary + ' w-full'}>{nav.busy || nav.rerouting ? t("Đang tính lại…", "Recalculating…") : t("Tính lại từ vị trí hiện tại", "Recalculate from current location")}</button>
          </footer>}
          {nav.plan && !nav.guiding && <footer className="space-y-1 border-t border-white/10 bg-slate-900 px-4 py-2">
            <button type="button" onClick={nav.start} className={journeyPrimary + ' w-full gap-1'} aria-describedby="route-start-location">{t("Bắt đầu chỉ dẫn", "Start navigation")}{nav.route && <span aria-hidden="true">{'· ' + navDuration(nav.route.duration_seconds)}</span>}</button>
            <p id="route-start-location" className="text-xs text-slate-400">{t("Tự bật định vị cục bộ. Chỉ đọc hướng rẽ khi GPS đủ chính xác; không tự chia sẻ vị trí.", "Uses location on this device. Turns are spoken when GPS is accurate. Sharing requires your permission.")}</p>
          </footer>}
          </div>
          <section aria-label={t("Xem trước tuyến trên bản đồ", "Route map preview")} data-testid="journey-route-preview" className="journey-route-preview relative min-h-0 min-w-0 overflow-hidden bg-slate-950">
            <div ref={attachPreviewMap} className="absolute inset-0" />
            {nav.route && <p aria-live="polite" className="pointer-events-none absolute left-3 top-3 z-20 rounded-xl border border-sky-200/25 bg-slate-950/90 px-3 py-2 text-xs font-semibold text-slate-100">
              {t("Tuyến", "Route")} {nav.selected + 1} · {navDistance(nav.route.distance_m)}
            </p>}
          </section>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  </>;
}
