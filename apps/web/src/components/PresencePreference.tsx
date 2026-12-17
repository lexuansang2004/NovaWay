import { useEffect, useState } from 'react';
import { useLocale } from '@/contexts/locale';
import { panel } from '@/components/vehicle-access/access-ui';
import { connectionsApi, type PresenceMode, type PresenceSettings } from '@/services/vehicleAccess';

const modeOf = (settings: PresenceSettings): PresenceMode => settings.mode ?? (settings.visible ? 'automatic' : 'hidden');

export function PresencePreference() {
  const { t } = useLocale();
  const [mode, setMode] = useState<PresenceMode | null>(null);
  const [working, setWorking] = useState(false);
  const [failed, setFailed] = useState(false);
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    void connectionsApi.get<PresenceSettings>('/presence-preference', controller.signal)
      .then(result => { if (!controller.signal.aborted) { setMode(modeOf(result)); setFailed(false); } })
      .catch(() => { if (!controller.signal.aborted) setFailed(true); });
    return () => controller.abort();
  }, [retry]);

  async function change(next: PresenceMode) {
    setWorking(true);
    setFailed(false);
    try { setMode(modeOf(await connectionsApi.updatePresence(next))); }
    catch { setFailed(true); }
    finally { setWorking(false); }
  }

  const choices: { value: PresenceMode; label: string; detail: string }[] = [
    { value: 'automatic', label: t('Tự động', 'Automatic'),
      detail: t('Bạn bè thấy Online khi bạn hoạt động và số phút khi bạn ngoại tuyến.', 'Friends see Online when you are active and elapsed minutes when you are offline.') },
    { value: 'offline', label: t('Hiện Offline', 'Appear offline'),
      detail: t('Bạn bè thấy Offline. Số phút bắt đầu tính từ lúc bạn chọn.', 'Friends see Offline. The timer begins when you select this option.') },
    { value: 'hidden', label: t('Ẩn hoàn toàn', 'Hide status'),
      detail: t('Ẩn nhãn trạng thái và số phút với bạn bè.', 'Hide the status label and elapsed minutes from friends.') },
  ];

  return <section className={panel + ' space-y-3'}>
    <h2 id="presence-choices" className="text-lg font-semibold text-white">{t('Trạng thái hoạt động', 'Active status')}</h2>
    <fieldset aria-labelledby="presence-choices" disabled={mode === null || working} className="space-y-2">
      {choices.map(({ value, label, detail }) => <label key={value} className="flex min-h-11 items-start gap-3 rounded-xl border border-slate-700 p-3">
        <input type="radio" name="friend-presence" className="mt-0.5 size-5 shrink-0 accent-cyan-400" checked={mode === value}
          aria-label={label} aria-describedby={'presence-detail-' + value} onChange={() => void change(value)} />
        <span><span className="block font-medium">{label}</span><span id={'presence-detail-' + value} className="text-sm text-slate-300">{detail}</span></span>
      </label>)}
    </fieldset>
    {failed && <p role="alert" className="text-sm text-amber-100">{t('Chưa cập nhật được trạng thái.', 'Could not update your status.')}{' '}
      <button type="button" className="min-h-11 underline" onClick={() => setRetry(value => value + 1)}>{t('Kiểm tra lại', 'Check again')}</button>
    </p>}
  </section>;
}

