import { useCallback, useEffect, useRef, useState } from 'react';
import { AccountNavigationLink } from '@/components/account/AccountNavigationLink';
import { Camera, ShieldCheck, Trash2 } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { acceptedCurrentTerms } from '@/services/authSession';
import { TermsLink } from '@/components/TermsLink';
import { CAMERA_SETTINGS_HELP, DeviceCameraDenied, observeDevicePermissionLoss, openDeviceCamera } from '@/services/devicePermissions';
import { DRIVER_CAMERA } from '@/services/journeySetup';
import { ApiError } from '@/lib/apiClient';
import { Button } from '@/components/ui/button';
import { DriverCameraPreview } from '@/components/DriverCameraPreview';
import { deleteDriverProfile, enrollDriverProfile, getDriverProfile, getDriverVehicles, type DriverProfileStatus } from '@/services/driverProfile';

export default function DriverProfilePage() {
  const { user } = useAuth();
  return <DriverProfilePanel key={user?.id} />;
}

function DriverProfilePanel() {
  const acceptedTerms = acceptedCurrentTerms(useAuth().user);
  const [profile, setProfile] = useState<DriverProfileStatus | null>(null);
  const [vehicles, setVehicles] = useState(false);
  const [password, setPassword] = useState('');
  const [consent, setConsent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [opening, setOpening] = useState(false);
  const [camera, setCamera] = useState(false);
  const [count, setCount] = useState(0);
  const [message, setMessage] = useState('Đang tải trạng thái nhận diện…');
  const [confirmDelete, setConfirmDelete] = useState(false);
  const video = useRef<HTMLVideoElement>(null);
  const stream = useRef<MediaStream | null>(null);
  const frames = useRef<string[]>([]);
  const operation = useRef<AbortController | null>(null);
  const alive = useRef(false);
  const lease = useRef(0);
  const working = useRef(false);
  const disposeCapture = useCallback(() => {
    alive.current = false; lease.current++;
    operation.current?.abort(); stream.current?.getTracks().forEach((t) => t.stop());
    stream.current = null; frames.current.fill(''); frames.current = [];
  }, []);

  function stopCamera() {
    lease.current++;
    stream.current?.getTracks().forEach((t) => t.stop()); stream.current = null;
    if (video.current) video.current.srcObject = null;
    setCamera(false); setOpening(false);
  }
  function clearCapture() {
    stopCamera(); frames.current.fill(''); frames.current = []; setCount(0); setPassword('');
  }
  useEffect(() => {
    if (!camera) return;
    return observeDevicePermissionLoss('camera', () => { clearCapture(); setMessage(CAMERA_SETTINGS_HELP); });
  }, [camera]);

  useEffect(() => {
    alive.current = true;
    const c = new AbortController();
    operation.current = c;
    void Promise.all([
      getDriverProfile(c.signal),
      getDriverVehicles(c.signal),
    ]).then(([p, v]) => {
      if (!alive.current || c.signal.aborted) return;
      setProfile(p); setVehicles(v.length > 0); setMessage('');
    }).catch(() => { if (alive.current && !c.signal.aborted) setMessage('Chưa tải được trạng thái. Hãy thử tải lại.'); });
    const hide = () => {
      if (document.hidden) {
        clearCapture(); operation.current?.abort();
        setMessage('Đã dừng camera khi rời màn hình. Nếu đang lưu, hãy tải lại trạng thái.');
      }
    };
    document.addEventListener('visibilitychange', hide);
    return () => {
      disposeCapture();
      document.removeEventListener('visibilitychange', hide);
    };
  }, [disposeCapture]);

  async function refresh() {
    if (working.current) return;
    working.current = true; setBusy(true);
    const c = new AbortController(); operation.current = c;
    try {
      const [p, v] = await Promise.all([getDriverProfile(c.signal), getDriverVehicles(c.signal)]);
      if (!c.signal.aborted && alive.current) { setProfile(p); setVehicles(v.length > 0); setMessage('Đã tải lại trạng thái.'); }
    } catch { if (alive.current) setMessage('Chưa tải được trạng thái. Không có thay đổi nào được xác nhận.'); }
    finally { working.current = false; if (alive.current) setBusy(false); }
  }

  async function openCamera() {
    if (!acceptedTerms || !profile?.enabled || !vehicles || !consent || !password || opening || camera || working.current) return;
    frames.current.fill(''); frames.current = []; setCount(0);
    setOpening(true); setMessage('Đang xin quyền camera…');
    const generation = ++lease.current;
    try {
      const media = await openDeviceCamera(DRIVER_CAMERA, () => alive.current && generation === lease.current && !document.hidden);
      if (!alive.current || generation !== lease.current || document.hidden) { media.getTracks().forEach((t) => t.stop()); return; }
      stream.current = media; setCamera(true); setMessage('Giữ một khuôn mặt rõ trong khung; chụp ba lần, thay đổi góc nhìn nhẹ.');
      if (video.current) { video.current.srcObject = media; await video.current.play(); }
    } catch (error) { if (alive.current && generation === lease.current) {
      stopCamera(); setMessage(error instanceof DeviceCameraDenied ? CAMERA_SETTINGS_HELP : 'Không mở được camera. Kiểm tra quyền và thiết bị, rồi thử lại.');
    } }
    finally { if (alive.current && generation === lease.current) setOpening(false); }
  }

  function capture() {
    const v = video.current;
    if (!camera || !v || v.readyState < 2 || !v.videoWidth || frames.current.length >= 3) return;
    const canvas = document.createElement('canvas');
    const scale = Math.min(640 / v.videoWidth, 480 / v.videoHeight, 1);
    canvas.width = Math.round(v.videoWidth * scale); canvas.height = Math.round(v.videoHeight * scale);
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    try {
      ctx.drawImage(v, 0, 0, canvas.width, canvas.height);
      const encoded = canvas.toDataURL('image/jpeg', 0.8).split(',')[1];
      if (!encoded || encoded.length > 262144) { setMessage('Khung hình quá lớn; thử lại với ánh sáng tốt hơn.'); return; }
      frames.current.push(encoded); setCount(frames.current.length);
      if (frames.current.length === 3) { stopCamera(); setMessage('Đã thu ba khung trong bộ nhớ. Chọn Lưu mẫu mã hóa để xử lý.'); }
    } finally { ctx.clearRect(0, 0, canvas.width, canvas.height); canvas.width = 0; canvas.height = 0; }
  }

  async function save() {
    if (working.current || !consent || !password || frames.current.length !== 3) return;
    working.current = true; setBusy(true); stopCamera();
    const c = new AbortController(); operation.current = c;
    try {
      const p = await enrollDriverProfile(password, frames.current, c.signal);
      if (!c.signal.aborted && alive.current) { setProfile(p); setMessage('Đã lưu mẫu mã hóa. Ảnh chụp không được lưu trữ.'); setConsent(false); }
    } catch (e) {
      if (alive.current) setMessage(e instanceof ApiError ? e.message : 'Chưa xác nhận được kết quả lưu. Hãy tải lại trạng thái trước khi thử lại.');
    } finally { clearCapture(); working.current = false; if (alive.current) setBusy(false); }
  }

  async function remove() {
    if (working.current) return;
    working.current = true; setBusy(true); clearCapture();
    const c = new AbortController(); operation.current = c;
    try {
      await deleteDriverProfile(c.signal);
      if (!c.signal.aborted && alive.current) { setProfile((p) => p ? { ...p, enrolled: false, expires_at: null } : p); setConfirmDelete(false); setMessage('Đã xóa mẫu trên hệ thống đang chạy.'); }
    } catch { if (alive.current) setMessage('Chưa xác nhận được việc xóa. Hãy tải lại trạng thái rồi thử lại nếu cần.'); }
    finally { working.current = false; if (alive.current) setBusy(false); }
  }

  return <div className="mx-auto flex w-full min-w-0 max-w-3xl flex-col gap-5 px-3 py-6 sm:px-6">
    <header><ShieldCheck aria-hidden="true" className="mb-3 h-8 w-8 text-cyan-300" /><h1 className="text-2xl font-semibold">Nhận diện tài xế</h1>
      <p className="mt-2 text-slate-400">Đăng ký khuôn mặt cho tài khoản của bạn để chuẩn bị đối chiếu trước chuyến đi.</p></header>
    <section className="rounded-2xl border border-cyan-400/20 bg-slate-900/60 p-4 sm:p-6" aria-label="Trạng thái mẫu">
      <h2 className="font-semibold">Mẫu nhận diện mã hóa</h2>
      <p className="mt-2">{profile?.enrolled ? 'Đã đăng ký' : profile ? 'Chưa có mẫu còn hiệu lực' : 'Chưa xác định trạng thái'}</p>
      {profile?.expires_at && <p className="mt-2">Hết hạn: <time dateTime={profile.expires_at}>{new Date(profile.expires_at).toLocaleString('vi-VN')}</time></p>}
      <p className="mt-2 text-sm text-slate-400">Mẫu đặc trưng được mã hóa và hết hạn sau 30 ngày kể từ đăng ký. Có thể xóa sớm. Không lưu ảnh/video khuôn mặt. Việc xóa bản sao lưu và WAL cần xác minh riêng.</p>
      <Button variant="outline" className="mt-3 min-h-11" onClick={() => void refresh()} disabled={busy || camera || opening}>Tải lại trạng thái</Button>
      {profile?.enrolled && <div className="mt-3">
        {!confirmDelete ? <Button variant="outline" className="min-h-11" disabled={busy} onClick={() => { clearCapture(); setConfirmDelete(true); }}><Trash2 aria-hidden="true" className="mr-2 h-4 w-4" />Xóa mẫu</Button> : <div className="flex flex-wrap items-center gap-3"><p>Xóa mẫu nhận diện của tài khoản này?</p><Button className="min-h-11" disabled={busy} onClick={() => void remove()}>Xác nhận xóa mẫu</Button><Button variant="outline" className="min-h-11" disabled={busy} onClick={() => setConfirmDelete(false)}>Giữ mẫu</Button></div>}
      </div>}
    </section>
    <p className="rounded-xl border border-amber-400/20 p-4 text-sm text-amber-100">Đối chiếu cục bộ phục vụ trình diễn; chưa được chứng nhận chống ảnh/video giả mạo. Đăng ký mẫu chưa tự xác nhận bạn là tài xế đã được kiểm duyệt, chưa mở khóa chuyến đi.</p>
    {!profile?.enabled ? <p>Bộ xử lý cục bộ chưa sẵn sàng; camera chưa được bật.</p> : !vehicles ? <AccountNavigationLink to="/vehicles" direction="forward">Đăng ký phương tiện trước khi đăng ký mẫu</AccountNavigationLink> : <section className="flex min-w-0 flex-col gap-4 rounded-2xl border border-white/10 p-4 sm:p-6" aria-label="Đăng ký mẫu">
      <h2 className="font-semibold">{profile.enrolled ? 'Đăng ký lại mẫu' : 'Đăng ký mẫu'}</h2>
      <p className="text-sm text-slate-300">Đặt camera ngang tầm mắt, ánh sáng ở phía trước. Giữ toàn bộ khuôn mặt ở giữa, chiếm khoảng một phần ba khung; chỉ đổi góc nhẹ giữa ba lần thu.</p>
      <label className="flex min-h-11 items-start gap-3"><input type="checkbox" checked={consent} disabled={busy || camera || opening || count > 0} onChange={(e) => setConsent(e.target.checked)} className="mt-1 h-5 w-5 shrink-0" /><span>Tôi đồng ý xử lý khuôn mặt để tạo mẫu đặc trưng mã hóa trong 30 ngày; tôi có thể xóa mẫu bất kỳ lúc nào.</span></label>
      <label className="flex flex-col gap-2">Mật khẩu hiện tại<input type="password" autoComplete="current-password" maxLength={128} value={password} disabled={busy || camera || opening || count > 0} onChange={(e) => setPassword(e.target.value)} className="min-h-11 min-w-0 rounded-lg border border-white/20 bg-slate-950 px-3 focus-visible:outline-2 focus-visible:outline-cyan-300" /></label>
      <DriverCameraPreview videoRef={video} active={camera} count={count} busy={busy} enrollment label="Camera đăng ký nhận diện" />
      <div className="flex flex-wrap gap-3">{!acceptedTerms ? <TermsLink from="driver" /> : <Button className="min-h-11" disabled={!consent || !password || busy || camera || opening || count > 0} onClick={() => void openCamera()}><Camera aria-hidden="true" className="mr-2 h-4 w-4" />{opening ? 'Đang mở camera…' : 'Mở camera đăng ký'}</Button>}
        {camera && <Button className="min-h-11" onClick={capture}>Chụp khung {count + 1}</Button>}
        {count === 3 && <Button className="min-h-11" disabled={busy} onClick={() => void save()}>Lưu mẫu mã hóa</Button>}
        {(camera || opening || count > 0) && <Button className="min-h-11" variant="outline" disabled={busy} onClick={() => { clearCapture(); setMessage('Đã hủy và giải phóng khung hình tạm.'); }}>Hủy đăng ký</Button>}
      </div>
    </section>}
    <p role="status" aria-label="Trạng thái nhận diện" aria-live="polite" aria-busy={busy} className="min-h-6 [overflow-wrap:anywhere]">{busy ? 'Đang xử lý… ' : ''}{message}</p>
    <AccountNavigationLink to="/start-trip?start=1">Về chuẩn bị chuyến đi</AccountNavigationLink>
  </div>;
}
