import { useState, type RefObject } from 'react';
import { FlipHorizontal2, ScanFace } from 'lucide-react';
import { useLocale } from '@/contexts/locale';

/** Preview orientation never changes the video pixels read by the capture canvas. */
export function DriverCameraPreview({ videoRef, active, label, count, busy, enrollment = false }: {
  videoRef: RefObject<HTMLVideoElement | null>; active: boolean; label: string;
  count: number; busy: boolean; enrollment?: boolean;
}) {
  const { t } = useLocale();
  const [mirrored, setMirrored] = useState(true);
  const status = busy ? t('Đang xử lý', 'Processing') : count === 3 ? t('Đã thu đủ', 'Frames ready')
    : active ? t('Đang thu khung hình', 'Capturing frames') : t('Sẵn sàng quét', 'Ready to scan');
  const stages = [
    { text: t('Căn khuôn mặt', 'Align face'), on: active || count > 0 || busy },
    { text: t('Thu khung hình', 'Capture frames'), on: count > 0 || busy },
    { text: enrollment ? t('Lưu mẫu', 'Save template') : t('Đối chiếu', 'Compare'), on: busy },
  ];
  return <div data-testid="driver-scan-preview" className="mx-auto w-full min-w-0 max-w-xl space-y-3 rounded-2xl border border-cyan-300/15 bg-slate-950/60 p-3 text-center sm:p-4">
    <div className="relative mx-auto aspect-square w-[min(60vw,35svh,15rem)] overflow-hidden rounded-full border-2 border-cyan-300/40 bg-slate-900 shadow-[0_0_20px_#22d3ee20]">
      <video ref={videoRef} muted playsInline autoPlay aria-label={label} hidden={!active}
        className="absolute inset-0 h-full w-full object-cover"
        style={{ transform: mirrored ? 'scaleX(-1)' : 'none' }} />
      <div aria-hidden="true" className="pointer-events-none absolute inset-[8%] rounded-full border border-dashed border-cyan-200/45" />
      <div aria-hidden="true" className="pointer-events-none absolute inset-x-[28%] inset-y-[15%] grid place-items-center rounded-[50%] border border-cyan-200/60 bg-cyan-400/5">
        {!active && <ScanFace className="h-4/5 w-4/5 text-cyan-300/80" strokeWidth={1.25} />}
      </div>
    </div>
    <p aria-live="polite" className="inline-flex gap-2 rounded-full border border-cyan-300/20 px-3 py-1 text-xs font-medium text-cyan-100">
      {status}<span className="tabular-nums text-cyan-300">{count}/3</span>
    </p>
    {active && <div className="flex flex-wrap items-center justify-center gap-2">
      <p className="text-sm text-slate-300">{t('Giữ khuôn mặt ở giữa khung.', 'Keep your face centered.')}</p>
      <button type="button" aria-label={t('Lật ngang hình xem trước', 'Mirror preview')} title={t('Lật ngang hình xem trước', 'Mirror preview')}
        aria-pressed={mirrored} onClick={() => setMirrored(value => !value)}
        className="grid size-11 shrink-0 place-items-center rounded-xl border border-cyan-300/30 text-cyan-100 focus-visible:outline-2 focus-visible:outline-white">
        <FlipHorizontal2 aria-hidden="true" className="size-4" />
      </button>
    </div>}
    <ol className="grid grid-cols-3 gap-2 text-xs font-medium">
      {stages.map(stage => <li key={stage.text} className={'rounded-lg border px-1.5 py-2 ' + (stage.on
        ? 'border-cyan-300/40 bg-cyan-400/10 text-cyan-100' : 'border-white/10 text-slate-400')}>{stage.text}</li>)}
    </ol>
  </div>;
}
