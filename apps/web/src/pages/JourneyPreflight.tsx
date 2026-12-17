import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { JourneyCard, journeyPrimary, journeySecondary } from '@/components/JourneyCard';
import { listVehicles, type Vehicle } from '@/services/vehiclesService';
import type { JourneySetup } from '@/services/journeySetup';
import type { LocalStartedTrip } from '@/services/localTripStart';
import { JourneyIdentityStart } from './JourneyIdentityStart';
import { vehicleAccessEnabled,listAvailableVehicles,selectAvailableVehicle } from '@/services/vehicleAccess';
import { useAuth } from '@/contexts/AuthContext';
import { acceptedCurrentTerms } from '@/services/authSession';
import { TermsLink } from '@/components/TermsLink';

export function JourneyPreflight({ setup, onStarted, onIdentityLock, onPrepareAudio, onCancel }: {
  setup: JourneySetup | null;
  onStarted: (trip: LocalStartedTrip) => void;
  onIdentityLock: (locked: boolean) => void;
  onPrepareAudio: () => void;
  onCancel: () => void;
}) {
  const acceptedTerms = acceptedCurrentTerms(useAuth().user);
  const [vehicles, setVehicles] = useState<Vehicle[] | null>(null);
  const [vehicle, setVehicle] = useState('');
  const [error, setError] = useState('');
  const [retry, setRetry] = useState(0);
  const [step, setStep] = useState(0);
  const [locked, setLocked] = useState(false);
  useEffect(() => { onIdentityLock(locked); }, [locked, onIdentityLock]);
  useEffect(() => {
    if (!setup || !acceptedTerms) return;
    let cancelled = false;
    setError('');
    void (vehicleAccessEnabled?listAvailableVehicles():listVehicles()).then(items => {
      if (cancelled) return;
      setVehicles(items);
      setVehicle(items.find(v => v.is_active)?.id ?? '');
    }).catch(() => { if (!cancelled) setError('Chưa tải được phương tiện. Hãy kiểm tra kết nối và thử lại.'); });
    return () => { cancelled = true; };
  }, [retry, setup, acceptedTerms]);
  const selected = vehicles?.find(v => v.id === vehicle);
  if (!acceptedTerms) return <JourneyCard title="Chuẩn bị chuyến đi" steps={['Điều khoản', 'Chọn xe', 'Đối chiếu']} step={0}>
    <p>Cần đồng ý điều khoản sử dụng NovaWay trước khi bắt đầu chuyến.</p>
    <TermsLink from="journey" />
    <button type="button" className={journeySecondary + ' ml-2'} onClick={onCancel}>Quay lại</button>
  </JourneyCard>;
  if (!setup) return <JourneyCard title="Chuẩn bị chuyến đi" steps={['Thiết bị', 'Chọn xe', 'Đối chiếu']} step={0}>
    <p>Thiết lập vị trí, camera và lựa chọn chia sẻ trước chuyến đầu tiên.</p>
    <Link to="/setup?journey=1" className={journeyPrimary}>Thiết lập thiết bị</Link>
    <button type="button" className={journeySecondary + ' ml-2'} onClick={onCancel}>Quay lại</button>
  </JourneyCard>;
  return <JourneyCard title="Chuẩn bị chuyến đi" steps={['Chọn xe', 'Đối chiếu']} step={step}>
    {step === 0 ? <>
      <h2 className="text-lg font-semibold text-white">Chọn phương tiện</h2>
      {error ? <><p role="alert">{error}</p><button className={journeySecondary} onClick={() => setRetry(n => n + 1)}>Thử lại phương tiện</button></>
        : vehicles === null ? <p role="status">Đang kiểm tra phương tiện…</p>
        : vehicles.length === 0 ? <><p>Bạn chưa có phương tiện đăng ký.</p><Link to="/vehicles" className={journeyPrimary}>Đăng ký phương tiện</Link></>
        : <>
          <label className="block">Phương tiện
            <select aria-label="Phương tiện chuyến đi" value={vehicle} onChange={e => setVehicle(e.target.value)} className="mt-2 block min-h-11 w-full rounded-xl border border-slate-600 bg-slate-950 p-2 text-white">
              <option value="">Chọn phương tiện</option>
              {vehicles.map(v => <option value={v.id} key={v.id}>{v.license_plate} — {v.brand_model ?? (v.type === 'car' ? 'Ô tô' : 'Xe máy')}</option>)}
            </select>
          </label>
          {selected && !selected.is_active && !vehicleAccessEnabled&&<p>Hãy đặt xe này làm xe đang dùng trong mục Phương tiện.</p>}
          <button type="button" className={journeyPrimary} disabled={!selected||(vehicleAccessEnabled?locked:!selected.is_active)} onClick={()=>{if(vehicleAccessEnabled&&selected){setLocked(true);setError('');void selectAvailableVehicle(selected.id).then(()=>{setVehicles(items=>items?.map(v=>({...v,is_active:v.id===selected.id}))||null);setStep(1);}).catch(()=>setError('Quyền sử dụng xe có thể đã thay đổi. Hãy tải lại phương tiện.')).finally(()=>setLocked(false));}else setStep(1);}}>Tiếp tục đối chiếu</button>
        </>}
      <button type="button" className={journeySecondary + ' ml-2'} onClick={onCancel}>Quay lại</button>
    </> : <>
      <h2 className="text-lg font-semibold text-white">Đối chiếu khuôn mặt đã đăng ký</h2>
      <p className="text-slate-400">{selected?.license_plate} {selected?.brand_model}</p>
      <JourneyIdentityStart vehicle={selected} consent={setup.match} onLock={setLocked} onStarted={onStarted} onPrepareAudio={onPrepareAudio} />
      <button type="button" className={journeySecondary} disabled={locked} onClick={() => setStep(0)}>Đổi phương tiện</button>
    </>}
  </JourneyCard>;
}
