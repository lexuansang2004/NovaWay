import { useLocale } from '@/contexts/locale';
import { useEffect, useRef, useState } from 'react';
import { getToken } from '@/services/authService';
import { endExistingTrip } from '@/services/tripsService';

export function EndTripControl({ tripId, onEnded, onEnding, floating = false }: { tripId: string; onEnded: (id: string, reconciled: boolean) => void; onEnding?: () => void; floating?: boolean }) {
  const { t } = useLocale();
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const pending = useRef<AbortController | null>(null);
  const cancelButton = useRef<HTMLButtonElement>(null);
  useEffect(() => () => pending.current?.abort(), []);
  useEffect(() => { if (confirming) cancelButton.current?.focus(); }, [confirming]);
  const button = (floating ? 'min-h-[48px] rounded-xl border px-[12px] py-[10px] text-[14px]' : 'min-h-11 rounded-xl border px-4 py-2 text-sm') + ' font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white disabled:opacity-60';
  async function submit() {
    if (pending.current) return;
    onEnding?.();
    const owner = new AbortController(), token = getToken(); pending.current = owner;
    setBusy(true); setError(null);
    const current = () => !owner.signal.aborted && getToken() === token;
    try { const result = await endExistingTrip(tripId, owner.signal); if (current()) onEnded(result.id, result.reconciled); }
    catch (e: unknown) { if (current()) setError(e instanceof Error ? e.message : 'Chưa xác nhận được kết quả kết thúc chuyến.'); }
    finally { if (current()) { pending.current = null; setBusy(false); } }
  }
  return <section aria-label={t("Điều khiển chuyến đi", "Trip controls")} className={floating ? 'relative w-[min(50vw,13rem)] text-sm text-slate-100 [overflow-wrap:anywhere]' : 'shrink-0 space-y-2 border-b border-cyan-400/20 bg-slate-900 p-3 text-sm text-slate-200 [overflow-wrap:anywhere]'}>
    <button type="button" disabled={confirming} onClick={() => setConfirming(true)} className={button + (floating ? ' w-full rounded-full border-rose-300/40 bg-rose-950/95 shadow-xl backdrop-blur-md' : ' border-rose-300/50 bg-rose-950/50') + ' text-rose-100'}>{t("Kết thúc chuyến đi", "End trip")}</button>
    {confirming && <div role="group" aria-label={t("Xác nhận kết thúc chuyến đi", "Confirm end trip")} aria-busy={busy} className={floating ? 'absolute bottom-[calc(100%+0.75rem)] left-1/2 w-[min(26rem,calc(100vw-1.5rem))] -translate-x-1/2 space-y-3 rounded-2xl border border-white/15 bg-slate-950/95 p-4 shadow-xl backdrop-blur-md' : 'mt-2 space-y-2'}>
        <p>{t("Kết thúc chuyến đi hiện tại trên máy chủ?", "End the current trip on the server?")}</p>
        <div className="flex flex-wrap gap-2">
          <button type="button" ref={cancelButton} disabled={busy} onClick={() => { setConfirming(false); setError(null); }} className={button + ' border-slate-500'}>{t("Giữ chuyến đi", "Keep trip open")}</button>
          <button type="button" disabled={busy} onClick={() => void submit()} className={button + ' border-rose-300/50 bg-rose-950/50 text-rose-100'}>{busy ? t("Đang xác nhận kết thúc…", "Confirming trip end…") : t("Xác nhận kết thúc", "Confirm end trip")}</button>
        </div>
        {busy && <p role="status">{t("Đang gửi yêu cầu hoặc kiểm tra lại kết quả. Chưa coi chuyến đi là đã kết thúc.", "Checking whether the server has ended the trip.")}</p>}
        {error && <p role="alert">{error}</p>}
      </div>}
  </section>;
}
