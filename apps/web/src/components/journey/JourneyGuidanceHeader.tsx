import { useLocale } from '@/contexts/locale';
import { ArrowUp, CornerUpLeft, CornerUpRight, Flag, MapPin, Navigation, RotateCw, Undo2 } from 'lucide-react';
import { navDistance, navDuration, navigationManeuverIcon, type GuidanceDetail } from '@/services/navigationPresentation';
import type { useJourneyVoice } from '@/services/useJourneyVoice';
import { JourneyVoiceControl } from './JourneyVoiceControl';
import type { ReactNode } from 'react';

const icons = { left: CornerUpLeft, right: CornerUpRight, straight: ArrowUp, uturn: Undo2, roundabout: RotateCw, arrive: Flag, unknown: Navigation };
export function JourneyGuidanceHeader({ detail, summary, onOpen, voice, displayToggle }: {
  detail: GuidanceDetail; summary: string; onOpen: () => void; voice: ReturnType<typeof useJourneyVoice>; displayToggle: ReactNode;
}) {
  const { t } = useLocale();
  const ready = detail.state === 'ready', Icon = ready ? icons[navigationManeuverIcon(detail.action, detail.direction)] : detail.state === 'arrived' ? Flag : detail.state === 'rerouting' ? RotateCw : MapPin;
  return <section data-journey-full data-journey-overlay-control data-testid="journey-guidance-hud" aria-label={t("Hướng dẫn tiếp theo", "Next direction")} className="journey-guidance-hud min-w-0">
    <div className={'journey-guidance-row flex items-start gap-1 rounded-2xl border bg-slate-950/95 p-2 text-white shadow-xl backdrop-blur-md ' + (detail.state === 'waiting' || detail.state === 'off-route' ? 'border-amber-300/50' : 'border-cyan-300/40')}>
      <button type="button" aria-label={summary} title={t("Mở chi tiết chỉ đường", "Open directions")} onClick={onOpen} className="journey-guidance-main flex min-h-14 min-w-0 flex-1 items-start gap-3 rounded-xl p-1 text-left focus-visible:outline-2 focus-visible:outline-cyan-200 sm:p-2">
        <Icon aria-hidden="true" className={'journey-guidance-icon mt-1 h-8 w-8 shrink-0 ' + (ready ? 'text-cyan-200' : 'text-slate-300')} />
        <span className="journey-guidance-copy min-w-0 flex-1" data-ready={ready ? true : undefined}>
          {ready && <span className="journey-guidance-distance block"><span className="journey-guidance-distance-caption block text-xs text-cyan-100/70">{t("Còn khoảng", "About")}</span><strong data-testid="guidance-distance" className="block text-2xl leading-tight tabular-nums">{navDistance(detail.distance!)}</strong></span>}
          <span className="journey-guidance-instruction line-clamp-3 text-base font-semibold leading-snug [overflow-wrap:anywhere]">{detail.instruction}</span>
          {ready && detail.remainingSeconds !== undefined && <span data-testid="guidance-eta" className="block text-[10px] leading-tight text-slate-300">
            {t('Còn khoảng ', 'About ') + navDuration(detail.remainingSeconds, t('phút', 'min'))}
          </span>}
          {detail.following && <span data-testid="guidance-following" className="journey-guidance-next mt-2 block border-t border-white/15 pt-2 text-sm font-normal leading-5 text-slate-300"><span className="line-clamp-2 [overflow-wrap:anywhere]">{detail.following}</span></span>}
          {detail.state === 'waiting' && <span className="journey-guidance-status-note mt-1 block text-xs font-normal text-slate-300">{t("Tiến độ tạm dừng đến khi nhận vị trí đủ chính xác.", "Progress is paused until GPS is accurate.")}</span>}
          {detail.state === 'off-route' && <span className="journey-guidance-status-note mt-1 block text-xs font-normal text-slate-300">{t("Mở chi tiết để kiểm tra và yêu cầu tính lại.", "Open directions to review or recalculate.")}</span>}
          {detail.state === 'arrived' && <span className="journey-guidance-status-note mt-1 block text-xs font-normal text-slate-300">{t("Chuyến đi vẫn đang diễn ra.", "Your trip is still active.")}</span>}
        </span>
      </button>
      <div className="shrink-0"><JourneyVoiceControl voice={voice} /></div>
      {displayToggle}
    </div>
  </section>;
}
