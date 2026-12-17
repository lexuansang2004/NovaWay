import { useEffect, useRef, useState } from 'react';
import { DriverCameraPreview } from '@/components/DriverCameraPreview';
import { Link } from 'react-router-dom';
import { ApiError } from '@/lib/apiClient';
import { getDriverProfile, type DriverProfileStatus } from '@/services/driverProfile';
import type { Vehicle } from '@/services/vehiclesService';
import { reconcileLocalStart, startLocalTrip, UncertainLocalStartError, type LocalStartedTrip } from '@/services/localTripStart';
import { devicePermission, DRIVER_CAMERA } from '@/services/journeySetup';
import { CAMERA_SETTINGS_HELP, DeviceCameraDenied, observeDevicePermissionLoss, openDeviceCamera } from '@/services/devicePermissions';
import { journeyPrimary, journeySecondary } from '@/components/JourneyCard';

export function JourneyIdentityStart({ vehicle, consent, onLock, onStarted, onPrepareAudio }: {
  vehicle: Vehicle | undefined; consent: boolean;
  onLock: (locked: boolean) => void; onStarted: (trip: LocalStartedTrip) => void; onPrepareAudio: () => void;
}) {
  const [profile, setProfile] = useState<DriverProfileStatus | null>(null);
  const [camera, setCamera] = useState(false), [opening, setOpening] = useState(false);
  const [count, setCount] = useState(0), [busy, setBusy] = useState(false), [now, setNow] = useState(Date.now());
  const [message, setMessage] = useState('Đang kiểm tra mẫu nhận diện…'), [uncertain, setUncertain] = useState<string | null>(null);
  const [retryAt, setRetryAt] = useState(0);
  const retrySeconds = Math.max(0, Math.ceil((retryAt - now) / 1000));
  const alive = useRef(false), media = useRef<MediaStream | null>(null), frames = useRef<string[]>([]);
  const cameraLease = useRef(0), work = useRef(false), operation = useRef<AbortController | null>(null), pending = useRef<string | null>(null);
  const captureTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const video = useRef<HTMLVideoElement>(null);
  const locked = opening || camera || count > 0 || busy || uncertain !== null;
  useEffect(() => { onLock(locked); }, [locked, onLock]);
  const stopMedia = (discard: boolean) => {
    cameraLease.current++; clearTimeout(captureTimer.current); media.current?.getTracks().forEach(t => t.stop()); media.current = null;
    if (video.current) video.current.srcObject = null;
    if (discard) { frames.current.fill(''); frames.current = []; }
    if (alive.current) { setCamera(false); setOpening(false); if (discard) setCount(0); }
  };
  useEffect(() => {
    alive.current = true;
    const hide = () => {
      if (!document.hidden) return;
      if (!media.current && !pending.current && !operation.current) return;
      operation.current?.abort(); stopMedia(true);
      if (pending.current) { setUncertain(pending.current); setMessage('Đã dừng camera. Yêu cầu có thể đã được xử lý; hãy kiểm tra lại khi quay về.'); }
      else setMessage('Đã dừng camera khi rời màn hình.');
    };
    document.addEventListener('visibilitychange', hide);
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => { alive.current = false; operation.current?.abort(); stopMedia(true); clearInterval(timer); document.removeEventListener('visibilitychange', hide); };
  }, []);
  async function refreshProfile() {
    if (work.current) return;
    const c = new AbortController(); operation.current = c;
    try { const p = await getDriverProfile(c.signal); if (alive.current && !c.signal.aborted) { setProfile(p); setMessage(''); } }
    catch { if (alive.current && !c.signal.aborted) setMessage('Chưa tải được mẫu nhận diện. Hãy thử tải lại.'); }
    finally { if (operation.current === c) operation.current = null; }
  }
  useEffect(() => { void refreshProfile(); }, []);
  useEffect(() => {
    if (!camera) return;
    return observeDevicePermissionLoss('camera', () => { stopMedia(true); setMessage(CAMERA_SETTINGS_HELP); });
  }, [camera]);
  const enrolled = profile?.enabled === true && profile.enrolled === true && profile.presentation_only === true && !!profile.expires_at && Date.parse(profile.expires_at) > now;
  const ready = !!vehicle?.is_active && enrolled && consent;
  const button = journeySecondary;
  async function open() {
    if (!ready || locked || Date.now() < retryAt) return;
    if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia) { setMessage('Cần camera trong trình duyệt hỗ trợ HTTPS hoặc localhost.'); return; }
    onPrepareAudio();
    setOpening(true); setMessage('Đang mở camera…'); const own = ++cameraLease.current;
    try {
      const permission = await devicePermission('camera');
      if (!alive.current || own !== cameraLease.current || document.hidden) return;
      if (permission === 'denied' || permission === 'prompt') {
        stopMedia(true);
        setMessage(permission === 'denied' ? CAMERA_SETTINGS_HELP : 'Cần cấp quyền camera trong thiết lập thiết bị.');
        return;
      }
      const stream = await openDeviceCamera(DRIVER_CAMERA, () => alive.current && own === cameraLease.current && !document.hidden);
      if (!alive.current || own !== cameraLease.current || document.hidden) { stream.getTracks().forEach(t => t.stop()); return; }
      media.current = stream; setCamera(true); setOpening(false);
      const preview = video.current;
      if (!preview) { stopMedia(true); return; }
      preview.srcObject = stream;
      void preview.play().catch(() => {});
      setMessage('Đưa mặt vào giữa khung, đủ sáng. Camera sẽ tự thu ba khung hình.');
      const deadline = Date.now() + 12_000;
      function next() {
        if (!alive.current || own !== cameraLease.current || document.hidden || !preview) return;
        if (Date.now() > deadline || !stream.getVideoTracks().some(track => track.readyState === 'live')) {
          stopMedia(true); setMessage('Chưa nhận được đủ khung hình. Kiểm tra camera và thử lại.'); return;
        }
        if (capture(preview) && frames.current.length === 3) {
          stopMedia(false);
          void submit();
          return;
        }
        captureTimer.current = setTimeout(next, frames.current.length ? 800 : 300);
      }
      captureTimer.current = setTimeout(next, 1800);
    } catch (error) { if (alive.current && own === cameraLease.current) {
      stopMedia(true); setMessage(error instanceof DeviceCameraDenied ? CAMERA_SETTINGS_HELP : 'Không mở được camera. Kiểm tra quyền camera rồi thử lại.');
    } }
  }
  function capture(v: HTMLVideoElement) {
    if (v.readyState < 2 || !v.videoWidth || !v.videoHeight || frames.current.length >= 3) return false;
    const c = document.createElement('canvas'), scale = Math.min(640 / v.videoWidth, 480 / v.videoHeight, 1);
    c.width = Math.round(v.videoWidth * scale); c.height = Math.round(v.videoHeight * scale); const ctx = c.getContext('2d'); if (!ctx) return false;
    try {
      ctx.drawImage(v, 0, 0, c.width, c.height); const encoded = c.toDataURL('image/jpeg', 0.8).split(',')[1];
      if (!encoded || encoded.length > 262144) return false;
      frames.current.push(encoded); setCount(frames.current.length);
      return true;
    } catch {
      return false;
    } finally { ctx.clearRect(0, 0, c.width, c.height); c.width = 0; c.height = 0; }
  }
  async function submit(recheck = false) {
    if (work.current || !vehicle || (!recheck && (!ready || frames.current.length !== 3))) return;
    const id = recheck ? uncertain : crypto.randomUUID(); if (!id) return;
    pending.current = id; work.current = true; setBusy(true); setMessage(recheck ? 'Đang kiểm tra đúng yêu cầu…' : 'Đang đối chiếu và gửi yêu cầu bắt đầu…');
    const c = new AbortController(); operation.current = c;
    try {
      const trip = recheck ? await reconcileLocalStart(id, vehicle.id, c.signal) : await startLocalTrip(id, vehicle.id, frames.current, c.signal);
      if (!alive.current || c.signal.aborted || operation.current !== c) return;
      pending.current = null; setUncertain(null); stopMedia(true);
      setMessage(trip.status === 'active' ? 'Máy chủ xác nhận chuyến đi đang hoạt động.' : 'Yêu cầu này đã kết thúc; không bắt đầu chuyến mới.');
      onStarted(trip);
    } catch (e) {
      if (!alive.current || c.signal.aborted || operation.current !== c) return;
      if (e instanceof ApiError && e.status === 429) setRetryAt(Date.now() + (e.retryAfterSeconds ?? 60) * 1000);
      if (recheck || e instanceof UncertainLocalStartError) { setUncertain(id); setMessage(new UncertainLocalStartError().message); }
      else { pending.current = null; setUncertain(null); setMessage(e instanceof ApiError ? e.message : 'Chưa thể bắt đầu chuyến đi. Hãy kiểm tra lại các điều kiện.'); }
    } finally {
      frames.current.fill(''); frames.current = [];
      if (operation.current === c) { operation.current = null; work.current = false; if (alive.current) { setBusy(false); setCount(0); } }
    }
  }
  return <div className="space-y-3" aria-label="Đối chiếu tài xế trước chuyến">
    {!enrolled ? <><p className="font-semibold">Chưa thể xác thực tài xế</p><p>Chuyến đi cần mẫu khuôn mặt đã đăng ký còn hiệu lực.</p>
      <Link to="/account/driver" className={button + ' inline-flex items-center'}>Đăng ký nhận diện tài xế</Link>
      <button type="button" disabled={locked} className={button} onClick={() => void refreshProfile()}>Tải lại nhận diện</button></>
      : <><p>Camera sẽ đối chiếu với mẫu đã lưu của tài khoản này.</p>
        {!consent && <p>Cần đồng ý đối chiếu tài xế trong thiết lập thiết bị.</p>}</>}
    {!locked && <button type="button" className={journeyPrimary} disabled={!ready || retrySeconds > 0} onClick={() => void open()}>Xác thực tài xế và bắt đầu</button>}
    {!locked && <Link to="/setup?journey=1" className={button + ' ml-2'}>Thiết lập thiết bị</Link>}
    <DriverCameraPreview videoRef={video} active={camera} count={count} busy={busy} label="Camera đối chiếu tài xế" />
    <div className="flex flex-wrap gap-3">
      {uncertain && <button type="button" className={button} disabled={busy} onClick={() => { onPrepareAudio(); void submit(true); }}>Kiểm tra lại yêu cầu</button>}
      {(camera || opening || count > 0 || busy) && <button type="button" className={button} onClick={() => {
        operation.current?.abort(); stopMedia(true);
        if (pending.current) { setUncertain(pending.current); setMessage('Đã dừng chờ; yêu cầu có thể đã được xử lý. Hãy kiểm tra lại yêu cầu.'); }
        else setMessage('Đã hủy và giải phóng khung hình tạm.');
      }}>{busy ? 'Dừng chờ kết quả' : 'Hủy đối chiếu'}</button>}
    </div>
    <p role="status" aria-label="Trạng thái bắt đầu chuyến" aria-busy={busy}>{message}</p>
    {retrySeconds > 0 && <p role="timer">Có thể thử lại sau {retrySeconds} giây.</p>}
  </div>;
}
