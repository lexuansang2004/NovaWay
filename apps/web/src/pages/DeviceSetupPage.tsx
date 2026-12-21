import { MicrophonePermission } from '@/components/MicrophonePermission';
import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { JourneyCard, journeyPrimary, journeySecondary } from '@/components/JourneyCard';
import { useAuth } from '@/contexts/AuthContext';
import { locateDevice, locationErrorText } from '@/services/deviceLocation';
import { DRIVER_CAMERA, readJourneySetup, saveJourneySetup } from '@/services/journeySetup';
import { saveAccountOnboarding, acceptedCurrentTerms } from '@/services/authSession';
import { NOVAWAY_TERMS_VERSION } from '@novaway/shared-types';
import { CAMERA_SETTINGS_HELP, LOCATION_SETTINGS_HELP, DeviceCameraDenied, devicePermission, lastDevicePermission,
  observeDevicePermission, openDeviceCamera, rememberDevicePermission, type DevicePermissionState } from '@/services/devicePermissions';

export default function DeviceSetupPage() {
  const { user } = useAuth();
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const back = params.get('journey') === '1' ? '/start-trip?start=1'
    : params.get('trip') === '1' ? '/start-trip' : params.get('driver') === '1' ? '/account/driver'
      : params.get('vehicles') === '1' ? '/vehicles' : params.get('access') === '1' ? '/vehicle-access'
        : params.get('privacy') === '1' ? '/account/privacy' : params.get('settings') === '1' ? '/settings' : '/dashboard';
  const termsOnly = params.get('step') === 'terms';
  const [step, setStep] = useState(() => termsOnly ? 2 : params.get('step') === 'camera' ? 1 : 0);
  const [choice, setChoice] = useState(() => (user && readJourneySetup(user.id)) || { share: false, match: false });
  const [message, setMessage] = useState('');
  const [waiting, setWaiting] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState('');
  const [permissionState, setPermissionState] = useState<DevicePermissionState>('unknown');
  const permissionName = step === 0 ? 'geolocation' : 'camera';
  const settingsHelp = step === 0 ? LOCATION_SETTINGS_HELP : CAMERA_SETTINGS_HELP;
  const checking = useRef(false);
  const owner = useRef(0);
  const release = useRef<(() => void) | undefined>(undefined);
  const heading = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    heading.current?.focus({ preventScroll: true });
    const pending = release, lease = owner, active = checking;
    const hide = () => { if (document.hidden && active.current) { active.current = false; lease.current++; pending.current?.(); setWaiting(false); setMessage('Đã dừng kiểm tra quyền khi rời trang.'); } };
    document.addEventListener('visibilitychange', hide);
    return () => { active.current = false; lease.current++; pending.current?.(); document.removeEventListener('visibilitychange', hide); };
  }, [step]);
  useEffect(() => {
    if (step > 1) return;
    return observeDevicePermission(permissionName, state => {
      setPermissionState(state);
      if (state === 'granted') setMessage('');
    });
  }, [permissionName, step]);

  function goTo(next: number) {
    setPermissionState('unknown');
    setWaiting(false);
    setMessage('');
    setSaveError('');
    setStep(next);
  }

  async function check() {
    if (checking.current) return;
    checking.current = true;
    const own = ++owner.current;
    setWaiting(true); setMessage(step === 0 ? 'Đang tìm vị trí…' : 'Đang kiểm tra camera…');
    const finish = (next: string) => { if (owner.current === own) { checking.current = false; setWaiting(false); setMessage(next); } };
    const permission = await devicePermission(permissionName);
    if (owner.current !== own) return;
    setPermissionState(permission);
    if (permission === 'denied') { finish(settingsHelp); return; }
    if (permission === 'granted') { finish(''); return; }
    if (step === 0) {
      if (!navigator.geolocation) { finish('Trình duyệt chưa hỗ trợ vị trí.'); return; }
      release.current = locateDevice(navigator.geolocation, fix => {
        if (owner.current !== own) return;
        rememberDevicePermission('geolocation', 'granted');
        setPermissionState('granted');
        finish(`Đã nhận vị trí, sai số khoảng ±${Math.ceil(fix.accuracy)} m.`);
      }, code => {
        if (owner.current !== own) return;
        if (code === 1) { rememberDevicePermission('geolocation', 'denied'); setPermissionState('denied'); }
        else void devicePermission('geolocation').then(state => { if (owner.current === own) setPermissionState(state); });
        finish(code === 1 ? LOCATION_SETTINGS_HELP : locationErrorText(code));
      });
    } else {
      try {
        const stream = await openDeviceCamera(DRIVER_CAMERA, () => owner.current === own && !document.hidden);
        stream.getTracks().forEach(track => track.stop());
        if (owner.current !== own) return;
        setPermissionState('granted');
        finish('Camera sẵn sàng. Camera đã được đóng sau khi kiểm tra.');
      } catch (error) {
        if (owner.current !== own) return;
        if (error instanceof DeviceCameraDenied) setPermissionState('denied');
        finish(error instanceof DeviceCameraDenied ? CAMERA_SETTINGS_HELP : 'Chưa mở được camera. Kiểm tra thiết bị rồi thử lại.');
      }
    }
  }

  async function finishSetup(saveChoices: boolean) {
    if (!user || saving) return;
    setSaving(true); setSaveError('');
    try {
      if (user.onboarding && !user.onboarding.onboarding_seen_at) await saveAccountOnboarding({ action: 'dismiss' });
      if (saveChoices || !readJourneySetup(user.id)) saveJourneySetup(user.id, saveChoices ? choice : { share: false, match: false });
      navigate(back, { replace: true });
    } catch { setSaveError('Chưa lưu được trạng thái thiết lập vào tài khoản. Hãy thử lại hoặc tiếp tục trong phiên này.'); }
    finally { setSaving(false); }
  }

  async function acceptTerms() {
    if (saving) return;
    setSaving(true); setSaveError('');
    try {
      await saveAccountOnboarding({ action: 'accept', terms_version: NOVAWAY_TERMS_VERSION });
      if (termsOnly) {
        if (user && !readJourneySetup(user.id)) saveJourneySetup(user.id, { share: false, match: false });
        navigate(back, { replace: true });
      } else goTo(3);
    } catch (error) {
      setSaveError(error instanceof Error ? error.message : 'Chưa lưu được xác nhận vào tài khoản. Hãy thử lại.');
    } finally { setSaving(false); }
  }

  return <JourneyCard title="Thiết lập thiết bị" steps={['Vị trí', 'Camera & Micro', 'Điều khoản', 'Chia sẻ']} step={step}>
    <h2 ref={heading} tabIndex={-1} className="text-lg font-semibold text-white">{['Quyền vị trí', 'Quyền camera', 'Điều khoản sử dụng NovaWay', 'Lựa chọn cho chuyến đi'][step]}</h2>
    {step === 0 && <p>Cho phép NovaWay lấy vị trí để hiển thị trên bản đồ và đo tốc độ khi thiết bị cung cấp dữ liệu.</p>}
    {step === 1 && <p>Cho phép dùng camera trước để đối chiếu với mẫu tài xế đã đăng ký. Bước kiểm tra này không chụp ảnh.</p>}
    {step < 2 ? <>
      {permissionState === 'granted' ? <p role="status" className="text-emerald-200">Đã cấp quyền trên thiết bị này.</p> : <>
        {permissionState === 'denied' && <p role="status" className="text-amber-100">{settingsHelp}</p>}
        {permissionState === 'unknown' && lastDevicePermission(permissionName) === 'denied' && <p className="text-amber-100">Lần trước chưa cấp quyền. {settingsHelp}</p>}
        {permissionState === 'unknown' && lastDevicePermission(permissionName) === 'granted' && <p className="text-slate-400">Quyền từng được cấp. Trình duyệt chưa báo trạng thái hiện tại.</p>}
        <button type="button" className={journeyPrimary} disabled={waiting} onClick={() => void check()}>{permissionState === 'denied' ||
          (permissionState === 'unknown' && lastDevicePermission(permissionName) !== null) ? 'Kiểm tra lại quyền' : step === 0 ? 'Cấp quyền vị trí' : 'Cấp quyền camera'}</button>
      </>}
      {message && (permissionState !== 'denied' || message !== settingsHelp) && <p role="status">{message}</p>}
      {step === 1 && <MicrophonePermission />}
      <p className="text-slate-400">Trình duyệt quản lý thời hạn quyền. Bạn có thể kiểm tra lại tại đây nếu quyền thay đổi.</p>
    </> : step === 2 ? <div className="space-y-3">
      <p className="text-xs text-slate-400">Phiên bản {NOVAWAY_TERMS_VERSION}</p>
      <p>NovaWay hỗ trợ định tuyến, quản lý phương tiện và theo dõi hành trình. Hãy tuân thủ biển báo, điều kiện đường thực tế và chỉ thao tác trên thiết bị khi an toàn.</p>
      <p>NovaWay dùng vị trí trên thiết bị khi bạn sử dụng tính năng định vị. Bạn quyết định riêng việc chia sẻ GPS. Camera dùng cho đối chiếu tài xế, ảnh phương tiện hoặc quan sát đường tùy tính năng bạn mở.</p>
      <Link to="/account/privacy" className="text-cyan-200 underline">Quyền riêng tư và các lựa chọn chia sẻ</Link>
      {acceptedCurrentTerms(user) ? <p role="status" className="text-emerald-200">Tài khoản đã đồng ý phiên bản này.</p>
        : <button type="button" className={journeyPrimary} disabled={saving} onClick={() => void acceptTerms()}>Đồng ý điều khoản</button>}
    </div> : <div className="space-y-3">
      <label className="flex items-start gap-3"><input type="checkbox" className="mt-1 h-5 w-5 shrink-0" checked={choice.share} onChange={e => setChoice({ ...choice, share: e.target.checked })} />Tôi đồng ý chia sẻ vị trí khi chủ động bắt đầu chuyến đi.</label>
      <label className="flex items-start gap-3"><input type="checkbox" className="mt-1 h-5 w-5 shrink-0" checked={choice.match} onChange={e => setChoice({ ...choice, match: e.target.checked })} />Tôi đồng ý dùng camera để đối chiếu khuôn mặt đã đăng ký trong bản trình diễn.</label>
      <p className="text-xs text-slate-400">GPS gửi lên được lưu cùng chuyến. Tự động xóa GPS sau 30 ngày chưa hoàn tất. Đối chiếu cục bộ không lưu ảnh chụp và chưa được chứng nhận chống ảnh giả.</p>
    </div>}
    {saveError && <p role="alert" className="text-amber-100">{saveError}</p>}
    <div className="flex flex-wrap gap-2">
      {step > 0 && !termsOnly && <button type="button" className={journeySecondary} disabled={saving} onClick={() => goTo(step - 1)}>Quay lại</button>}
      {!termsOnly && (step < 3 ? <button type="button" className={journeySecondary} disabled={saving} onClick={() => goTo(step + 1)}>Tiếp theo</button>
        : <button type="button" className={journeyPrimary} disabled={saving} onClick={() => void finishSetup(true)}>Lưu và tiếp tục</button>)}
      <button type="button" className={journeySecondary} disabled={saving} onClick={() => void finishSetup(false)}>Để sau</button>
      {saveError && <Link to={back} className={journeySecondary}>Tiếp tục trong phiên này</Link>}
    </div>
  </JourneyCard>;
}
