import { useState } from 'react';
import { Bike, Car, ChevronDown, ExternalLink, Fuel, Hospital, MapPin, ParkingCircle, Wrench } from 'lucide-react';
import { useLocale } from '@/contexts/locale';

export function NearbyServices() {
  const { t } = useLocale();
  const [car, setCar] = useState(false);
  const [keyword, setKeyword] = useState('');
  const [selected, setSelected] = useState(0);
  const vehicle = car ? t('ô tô', 'car') : t('xe máy', 'motorcycle');
  const services = [
    { icon: Fuel, label: t('Trạm xăng', 'Gas station') },
    { icon: ParkingCircle, label: t('Bãi đỗ ' + vehicle, vehicle + ' parking') },
    { icon: Wrench, label: t('Sửa ' + vehicle, vehicle + ' repair') },
    { icon: Hospital, label: t('Bệnh viện', 'Hospital') },
  ];
  const search = keyword.trim() || services[selected].label + t(' gần đây', ' near me');
  const url = new URL('https://www.google.com/maps/search/');
  url.searchParams.set('api', '1');
  url.searchParams.set('query', search);

  const choice = 'flex min-h-11 items-center justify-center gap-2 rounded-xl border border-slate-600 px-2 py-2 text-sm text-slate-200 aria-pressed:border-cyan-400 aria-pressed:bg-cyan-400/10 aria-pressed:text-cyan-200';
  return (
    <details className="group min-w-0 rounded-2xl border border-slate-700 bg-slate-900 text-white">
      <summary className="flex min-h-14 cursor-pointer list-none items-center gap-3 px-4 font-semibold [&::-webkit-details-marker]:hidden">
        <MapPin className="size-5 text-cyan-300" aria-hidden />
        {t('Dịch vụ gần đây', 'Nearby services')}
        <ChevronDown aria-hidden className="ml-auto size-5 group-open:rotate-180" />
      </summary>
      <div className="grid gap-3 px-4 pb-4">
        <div className="grid grid-cols-2 gap-2" role="group" aria-label={t('Loại xe', 'Vehicle type')}>
          <button type="button" className={choice} aria-pressed={!car} onClick={() => setCar(false)}>
            <Bike aria-hidden className="size-4" />{t('Xe máy', 'Motorcycle')}
          </button>
          <button type="button" className={choice} aria-pressed={car} onClick={() => setCar(true)}>
            <Car aria-hidden className="size-4" />{t('Ô tô', 'Car')}
          </button>
        </div>
        <div className="grid grid-cols-2 gap-2 md:grid-cols-4">
          {services.map(({ icon: Icon, label }, index) => (
            <button key={index} type="button" className={choice} aria-pressed={!keyword.trim() && selected === index}
              onClick={() => { setSelected(index); setKeyword(''); }}>
              <Icon aria-hidden className="size-4 shrink-0" />{label}
            </button>
          ))}
        </div>
        <label className="grid min-w-0 gap-1 text-sm text-slate-300">
          {t('Hoặc nhập tên, địa chỉ', 'Or enter a name or address')}
          <input type="search" maxLength={160} value={keyword} onChange={event => setKeyword(event.target.value)}
            placeholder={t('Ví dụ, tiệm sửa xe Gò Vấp', 'e.g. repair shop in Go Vap')}
            className="min-h-11 min-w-0 rounded-xl border border-slate-600 bg-slate-950 px-3 text-base text-white" />
        </label>
        <a href={url.href} target="_blank" rel="noopener noreferrer"
          className="flex min-h-12 items-center justify-center gap-2 rounded-xl bg-cyan-300 px-3 text-center font-semibold text-slate-950">
          {t('Tìm trên Google Maps', 'Search Google Maps')} <ExternalLink aria-hidden className="size-4" />
        </a>
      </div>
    </details>
  );
}
