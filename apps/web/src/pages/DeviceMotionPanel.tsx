import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { devicePermission, LOCATION_SETUP_REQUIRED } from '@/services/journeySetup';
import { LOCATION_SETTINGS_HELP, observeDevicePermissionLoss, rememberDevicePermission } from '@/services/devicePermissions';
import { useAuth } from '@/contexts/AuthContext';
import { acceptedCurrentTerms } from '@/services/authSession';
import { TermsLink } from '@/components/TermsLink';
import { Gauge, Navigation, Square } from 'lucide-react';
import { locationErrorText } from '@/services/deviceLocation';
import { watchDeviceMotion, type MotionSample } from '@/services/deviceMotion';

export interface MotionView { sample: MotionSample | null; follow: boolean }
export function DeviceMotionPanel({ onChange, follow, onFollowChange }: { onChange: (view: MotionView) => void; follow: boolean; onFollowChange: (follow: boolean) => void }) {
  const acceptedTerms = acceptedCurrentTerms(useAuth().user);
  const [status, setStatus] = useState<'off' | 'waiting' | 'tracking' | 'paused' | 'error'>('off');
  const [sample, setSample] = useState<MotionSample | null>(null);
  const [message, setMessage] = useState('');
  const [setupNeeded, setSetupNeeded] = useState(false);
  const [now, setNow] = useState(Date.now());
  const cleanup = useRef<(() => void) | null>(null);
  const generation = useRef(0);
  const notify = useRef(onChange);
  const latest = useRef<MotionSample | null>(null);
  const started = useRef(0);
  useEffect(() => { notify.current = onChange; }, [onChange]);
  const active = status === 'waiting' || status === 'tracking';
  const stale = !!sample && now - sample.fix.timestamp > 15000;
  useEffect(() => { notify.current({ sample: active && !stale ? sample : null, follow: active && !stale && follow }); }, [sample, active, stale, follow]);

  function stop(next: typeof status = 'off') {
    generation.current++; cleanup.current?.(); cleanup.current = null;
    latest.current = null; setSample(null); setStatus(next);
    notify.current({ sample: null, follow: false });
  }
  useEffect(() => {
    const hide = () => { if (document.hidden && cleanup.current) { stop('paused'); setMessage('Đã tạm dừng khi rời màn hình. Mở lại và chọn tiếp tục để theo dõi.'); } };
    document.addEventListener('visibilitychange', hide);
    const release = cleanup, owner = generation;
    return () => { owner.current++; release.current?.(); document.removeEventListener('visibilitychange', hide); };
  }, []);
  useEffect(() => {
    if (!active) return;
    const releasePermission = observeDevicePermissionLoss('geolocation', () => {
      stop('error'); setSetupNeeded(true); setMessage(LOCATION_SETTINGS_HELP);
    });
    const own = generation.current;
    const timer = setInterval(() => {
      if (own !== generation.current) return;
      setNow(Date.now());
      if (!latest.current && Date.now() - started.current >= 12000) setMessage('Đang thử nguồn định vị thường nếu GPS chính xác chưa có dữ liệu.');
    }, 1000);
    return () => { clearInterval(timer); releasePermission(); };
  }, [active]);

  async function start() {
    if (!acceptedTerms || cleanup.current || document.hidden) return;
    setSetupNeeded(false);
    if (!window.isSecureContext || !navigator.geolocation) {
      setStatus('error'); setMessage('Cần trình duyệt hỗ trợ vị trí và kết nối HTTPS hoặc localhost để theo dõi.'); return;
    }
    const own = ++generation.current;
    started.current = Date.now(); latest.current = null; setSample(null); setNow(Date.now());
    setStatus('waiting'); setMessage('Đang kiểm tra quyền và tìm vị trí mới…');
    cleanup.current = () => {}; // Let Stop, hide and unmount invalidate the pending permission query.
    const permission = await devicePermission('geolocation');
    if (own !== generation.current) return;
    if (permission === 'denied' || permission === 'prompt') {
      stop('error'); setSetupNeeded(true); setMessage(permission === 'denied' ? LOCATION_SETTINGS_HELP : LOCATION_SETUP_REQUIRED);
      return;
    }
    let failedSynchronously = false;
    const release = watchDeviceMotion(navigator.geolocation, next => {
      if (own !== generation.current) return;
      if (!latest.current) rememberDevicePermission('geolocation', 'granted');
      latest.current = next; setSample(next); setStatus('tracking'); setNow(Date.now());
      setMessage(next.discontinuity ? 'Vị trí vừa thay đổi lớn; đã ngắt nét đường và bỏ phép tính tốc độ ở đoạn này.' : '');
    }, code => {
      if (own !== generation.current) return;
      failedSynchronously = true; stop('error');
      if (code === 1) { rememberDevicePermission('geolocation', 'denied'); setSetupNeeded(true); }
      setMessage(code === 1 ? LOCATION_SETTINGS_HELP : locationErrorText(code));
    });
    if (failedSynchronously || own !== generation.current) release(); else cleanup.current = release;
  }
  const usableSpeed = active && !stale ? sample?.speedKmh : null;
  return <section aria-label="Theo dõi vị trí thiết bị" className="shrink-0 space-y-3 border-b border-sky-400/20 bg-slate-900 p-4 text-sm text-slate-200 [overflow-wrap:anywhere]">
    <div className="flex flex-wrap items-center justify-between gap-3"><h2 className="text-base font-semibold text-white">Vị trí và tốc độ thiết bị</h2>
      {!acceptedTerms ? <TermsLink from="trip" /> : active ? <button type="button" className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-rose-300/40 px-3 py-2 focus-visible:outline-2 focus-visible:outline-white" onClick={() => { stop(); setMessage('Đã dừng theo dõi vị trí thiết bị.'); }}><Square aria-hidden="true" className="h-4 w-4" />Dừng theo dõi thiết bị</button>
        : <button type="button" className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-cyan-300/40 px-3 py-2 focus-visible:outline-2 focus-visible:outline-white" onClick={() => void start()}><Navigation aria-hidden="true" className="h-4 w-4" />{status === 'paused' ? 'Tiếp tục theo dõi thiết bị' : 'Theo dõi vị trí thiết bị'}</button>}
    </div>
    <p className="text-xs text-slate-400">Theo dõi khi đang mở màn hình này. Vị trí chỉ hiển thị trên thiết bị, chưa gửi lên chuyến đi và không được lưu thành lịch sử.</p>
    {active && <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
      <p aria-label="Tốc độ thiết bị" className="flex items-center gap-2 text-xl font-semibold text-cyan-200"><Gauge aria-hidden="true" className="h-5 w-5" />{usableSpeed === null || usableSpeed === undefined ? '— km/h' : `${usableSpeed.toFixed(1)} km/h`}</p>
      <p>{stale ? 'Vị trí đã cũ — đang chờ dữ liệu mới' : sample ? sample.speedSource === 'gps' ? 'Tốc độ do thiết bị cung cấp' : sample.speedSource === 'estimated' ? 'Tốc độ ước tính từ vị trí' : 'Chưa đủ dữ liệu tin cậy để tính tốc độ' : 'Đang tìm vị trí…'}</p>
      {sample && <p>Sai số vị trí ±{Math.ceil(sample.fix.accuracy)} m · {new Date(sample.fix.timestamp).toLocaleTimeString('vi-VN')}{sample.fix.accuracy > 50 ? ' · Vị trí gần đúng' : ''}</p>}
      {sample && <p>Vệt thiết bị: {sample.trail.length} điểm gần nhất</p>}
      <label className="flex min-h-11 items-center gap-2"><input type="checkbox" checked={follow} onChange={e => onFollowChange(e.target.checked)} className="h-5 w-5" />Đưa bản đồ theo thiết bị</label>
    </div>}
    {setupNeeded && <Link to="/setup?journey=1" className="inline-flex min-h-11 items-center text-cyan-200 underline">Thiết lập quyền vị trí</Link>}
    {message && <p role="status" aria-label="Trạng thái theo dõi thiết bị">{message}</p>}
  </section>;
}
