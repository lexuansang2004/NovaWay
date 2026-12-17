import { useEffect, useState } from 'react';
import { CloudUpload } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { useLocale } from '@/contexts/locale';
import { panel, primary, secondary } from '@/components/vehicle-access/access-ui';
import { clearOfflineGps, flushOfflineGps, observeOfflineGps, offlineGpsCounts,
  offlineGpsEnabled, setOfflineGps } from '@/services/offlineTripSync';
import { getSessionSnapshot } from '@/services/authSession';

function OfflineSyncSettings({ owner }: { owner: string }) {
  const { t } = useLocale();
  const [enabled, setEnabled] = useState(() => offlineGpsEnabled(owner));
  const [connected, setConnected] = useState(navigator.onLine);
  const [counts, setCounts] = useState<{ queued: number; failed: number } | null>(null);
  const [storageError, setStorageError] = useState(false);
  const [problem, setProblem] = useState(false);
  const [busy, setBusy] = useState(false);
  const [confirm, setConfirm] = useState(false);

  useEffect(() => {
    let active = true;
    let generation = 0;
    const refresh = () => {
      const expected = ++generation;
      setConnected(navigator.onLine);
      setEnabled(offlineGpsEnabled(owner));
      void offlineGpsCounts(owner).then(value => {
        if (active && generation === expected) { setCounts(value); setStorageError(false); }
      }).catch(() => { if (active && generation === expected) setStorageError(true); });
    };
    refresh();
    const unsubscribe = observeOfflineGps(refresh);
    return () => { active = false; unsubscribe(); };
  }, [owner]);

  const run = async (action: () => Promise<void>) => {
    setBusy(true);
    setProblem(false);
    try { await action(); }
    catch { setProblem(true); }
    finally { setBusy(false); setConfirm(false); }
  };

  return <div className="mx-auto w-full max-w-3xl space-y-5 p-4 text-slate-200 sm:p-8">
    <header className="space-y-2">
      <CloudUpload aria-hidden="true" className="size-8 text-cyan-300" />
      <h1 className="text-2xl font-semibold text-white sm:text-3xl">{t('Đồng bộ ngoại tuyến', 'Offline sync')}</h1>
      <p className="text-sm text-slate-300">{t('Lưu tạm GPS khi mất kết nối trong chuyến đang mở. NovaWay gửi lại khi có mạng và tài khoản này đang đăng nhập.', 'Keep trip GPS temporarily when the connection drops during an open trip. NovaWay syncs it when online and signed in to this account.')}</p>
    </header>
    <section className={panel+' space-y-4'}>
      <label className="flex min-h-11 items-center gap-3 font-semibold text-white">
        <input type="checkbox" className="size-5 shrink-0 accent-cyan-400" checked={enabled} disabled={storageError || counts === null}
          onChange={event => { try { setOfflineGps(owner, event.target.checked); setProblem(false); } catch { setProblem(true); } }} />
        {t('Lưu GPS khi mất kết nối', 'Keep GPS when disconnected')}
      </label>
      <p className="text-sm text-slate-300">{t('Chỉ lưu khi bạn bật chia sẻ GPS của chuyến. Giới hạn 5.000 điểm, tối đa 7 ngày trên trình duyệt này. Tắt tùy chọn sẽ tạm dừng gửi bù.', 'Requires trip GPS sharing. Up to 5,000 points for seven days in this browser. Turning the option off pauses syncing.')}</p>
      <div className="grid grid-cols-2 gap-3" aria-live="polite">
        <div><p className="text-sm text-slate-300">{t('Chờ đồng bộ', 'Waiting to sync')}</p><strong className="text-2xl">{counts?.queued ?? '—'}</strong></div>
        <div><p className="text-sm text-slate-300">{t('Điểm bị từ chối', 'Rejected points')}</p><strong className="text-2xl">{counts?.failed ?? '—'}</strong></div>
      </div>
      <p role="status" className="text-sm text-cyan-100">{connected ? t('Thiết bị báo có kết nối mạng', 'Device reports a network connection') : t('Đang ngoại tuyến', 'Offline')}</p>
      {storageError && <p role="alert">{t('Trình duyệt chưa cho phép lưu dữ liệu ngoại tuyến.', 'This browser could not open offline storage.')}</p>}
      {problem && <p role="alert">{t('Thao tác chưa thực hiện được. Kiểm tra kết nối hoặc bộ nhớ trình duyệt rồi thử lại.', 'The action could not finish. Check the connection or browser storage and try again.')}</p>}
      <div className="flex flex-wrap gap-2">
        <button className={primary} type="button" disabled={busy || !connected || !enabled || !counts?.queued}
          onClick={() => void run(() => flushOfflineGps(owner, () => getSessionSnapshot().user?.id === owner))}>{busy ? t('Đang xử lý…', 'Working…') : t('Đồng bộ ngay', 'Sync now')}</button>
        <button className={secondary} type="button" disabled={busy || !counts || !(counts.queued || counts.failed)} onClick={() => setConfirm(true)}>{t('Xóa hàng đợi', 'Clear queue')}</button>
      </div>
      {confirm && <div className="space-y-2 rounded-lg border border-amber-300/40 p-3">
        <p>{t('Xóa mọi điểm GPS còn lưu trên thiết bị cho tài khoản này?', 'Delete all GPS points still stored on this device for this account?')}</p>
        <div className="flex flex-wrap gap-2"><button type="button" className={secondary} disabled={busy} onClick={() => void run(() => clearOfflineGps(owner))}>{t('Xác nhận xóa', 'Confirm deletion')}</button>
          <button type="button" className={secondary} onClick={() => setConfirm(false)}>{t('Hủy', 'Cancel')}</button></div>
      </div>}
    </section>
    <p className="text-sm text-slate-400">{t('Tuyến đã mở có thể dùng GPS trên thiết bị. Tìm tuyến mới, tải vùng bản đồ mới và kết thúc chuyến cần kết nối.', 'An open route can use device GPS. Finding a new route, loading new map areas, and ending the trip require a connection.')}</p>
  </div>;
}

export default function OfflineSyncPage() {
  const { user } = useAuth();
  return user ? <OfflineSyncSettings key={user.id} owner={user.id} /> : null;
}
