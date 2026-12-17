import { useCallback, useId, useLayoutEffect, useRef, type ReactNode, type RefObject } from 'react';
import { ChevronDown, Info, X } from 'lucide-react';
import { useNarrowJourneyLayout } from './useNarrowJourneyLayout';
import { useLocale } from '@/contexts/locale';

export function JourneyInformation({ details, compact, attention, children, onOpenChange }: {
  details: RefObject<HTMLDetailsElement | null>;
  compact: boolean;
  attention: boolean;
  children: ReactNode;
  onOpenChange?: (open: boolean) => void;
}) {
  return <JourneyMapDisclosure details={details} compact={compact} kind="trip" onOpenChange={onOpenChange} summary={<>
    <Info aria-hidden="true" className="h-5 w-5 shrink-0" />
    {attention && <span aria-label="Cần kiểm tra kết nối" className="h-2 w-2 rounded-full bg-amber-300" />}
  </>}>{children}</JourneyMapDisclosure>;
}

export function JourneyMapDisclosure({ details, compact, kind, summary, children, onOpenChange }: {
  details: RefObject<HTMLDetailsElement | null>;
  compact: boolean;
  kind: 'trip' | 'map' | 'gps';
  summary: ReactNode;
  children: ReactNode;
  onOpenChange?: (open: boolean) => void;
}) {
  const { t } = useLocale();
  const panel = useRef<HTMLDialogElement>(null);
  const trigger = useRef<HTMLElement>(null);
  const closeButton = useRef<HTMLButtonElement>(null);
  const titleId = useId();
  const fullScreen = useNarrowJourneyLayout();
  const map = kind === 'map';
  const gps = kind === 'gps';
  const label = map ? t('Chi tiết bản đồ', 'Map details') : gps ? t('GPS chuyến đi', 'Trip GPS') : t('Thông tin chuyến đi', 'Journey information');
  const title = kind === 'trip' ? t('Kết nối và GPS', 'Connection and GPS') : gps ? t('Vị trí và GPS', 'Location and GPS') : label;
  const closeLabel = map ? t('Đóng chi tiết bản đồ', 'Close map details')
    : gps ? t('Đóng GPS chuyến đi', 'Close trip GPS') : t('Đóng thông tin chuyến đi', 'Close journey information');
  const testId = map ? 'map-details' : gps ? 'journey-gps-controls' : 'journey-information';

  const syncPanel = useCallback(() => {
    const dialog = panel.current;
    if (!dialog) return;
    const modal = dialog.matches(':modal');
    const visible = !compact && !!details.current?.open;
    onOpenChange?.(visible);
    if (modal && (!visible || !fullScreen)) dialog.close();
    if (!visible) { dialog.removeAttribute('open'); return; }
    if (!fullScreen) { dialog.setAttribute('open', ''); return; }
    if (!modal) {
      dialog.removeAttribute('open');
      dialog.showModal();
      closeButton.current?.focus({ preventScroll: true });
    }
  }, [compact, details, fullScreen, onOpenChange]);
  useLayoutEffect(syncPanel, [syncPanel]);

  function close() {
    if (details.current) details.current.open = false;
    syncPanel();
    trigger.current?.focus({ preventScroll: true });
  }

  return <details ref={details} name="journey-map-panels" data-journey-map-disclosure data-journey-full
    data-testid={testId} data-map-details={map ? '' : undefined}
    onToggle={event => { if (event.target === event.currentTarget) syncPanel(); }}
    className={map ? 'absolute right-[max(12px,env(safe-area-inset-right))] top-[calc(max(12px,env(safe-area-inset-top))+3.75rem)] z-[21] text-xs text-slate-200'
      : gps ? 'absolute left-[max(12px,env(safe-area-inset-left))] top-[calc(max(12px,env(safe-area-inset-top))+3.75rem)] z-20 text-xs font-semibold'
        : 'journey-information absolute left-[calc(max(12px,env(safe-area-inset-left))+52px)] top-[max(12px,env(safe-area-inset-top))] z-20'}>
    <summary ref={trigger} aria-label={label} aria-haspopup={fullScreen ? 'dialog' : undefined}
      className={'flex h-11 cursor-pointer list-none items-center justify-center gap-2 border border-white/15 bg-slate-950/90 text-slate-100 shadow-lg backdrop-blur-md focus-visible:outline-2 focus-visible:outline-cyan-300 ' +
        (map ? 'rounded-xl px-2.5' : 'w-11 rounded-2xl')}>
      {map && <ChevronDown aria-hidden="true" className="h-4 w-4 shrink-0" />}
      {summary}
    </summary>
    <dialog ref={panel} role={fullScreen ? undefined : 'region'} aria-labelledby={titleId} data-testid={testId + '-panel'}
      data-journey-dropdown-panel={fullScreen ? undefined : kind} data-full-screen={fullScreen}
      className={'journey-information-panel fixed right-3 m-0 max-w-md overflow-auto overscroll-contain rounded-2xl border border-white/15 bg-slate-950 text-sm text-slate-200 shadow-xl [overflow-wrap:anywhere] ' +
        (map ? 'left-3 top-[calc(max(12px,env(safe-area-inset-top))+7rem)] w-auto sm:left-auto sm:w-80'
          : gps ? 'left-3 top-[calc(max(12px,env(safe-area-inset-top))+7rem)] w-[min(21rem,calc(100%-1.5rem))] font-normal'
            : 'left-3 top-[calc(max(12px,env(safe-area-inset-top))+52px)] w-auto')}
      onCancel={event => { event.preventDefault(); close(); }}
      onClose={event => { if (fullScreen && !compact && !event.currentTarget.open && details.current?.open) close(); }}>
      <header className="journey-information-header">
        <h2 id={titleId} className="text-lg font-semibold text-white">{title}</h2>
        <button ref={closeButton} type="button" onClick={close} aria-label={closeLabel}
          className="grid h-11 w-11 shrink-0 place-items-center rounded-xl border border-white/15 text-slate-100 focus-visible:outline-2 focus-visible:outline-cyan-200">
          <X aria-hidden="true" className="h-5 w-5" />
        </button>
      </header>
      <div className="journey-information-content">{children}</div>
    </dialog>
  </details>;
}
