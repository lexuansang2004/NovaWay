import { useEffect, useState } from 'react';
import { vehicleManufacturerLink } from '@novaway/shared-types';
import { useLocale } from '@/contexts/locale';
import { vehicleCatalog } from '@/services/vehicleCatalog';
import { getJourneyVehiclePhoto, type Vehicle } from '@/services/vehiclesService';

export function VehicleProfileSummary({ vehicle }: { vehicle: Vehicle }) {
  const { t } = useLocale();
  const [open, setOpen] = useState(false);
  const [photo, setPhoto] = useState('');
  const [failed, setFailed] = useState(false);
  const profile = vehicle.road_profile;
  const source = vehicleManufacturerLink(profile?.source_url) ?? vehicleCatalog.find(item => item.id === profile?.catalog_id)?.source;

  useEffect(() => {
    if (!open || !vehicle.photo_kind) return;
    const controller = new AbortController();
    setPhoto('');
    setFailed(false);
    void getJourneyVehiclePhoto(vehicle.id, controller.signal).then(result => {
      if (!controller.signal.aborted) { setPhoto(result.photo ?? ''); setFailed(!result.photo); }
    }).catch(() => { if (!controller.signal.aborted) setFailed(true); });
    return () => controller.abort();
  }, [open, vehicle.id, vehicle.photo_kind]);

  const values = [
    [t('Phiên bản', 'Variant'), profile?.variant],
    [t('Mã kiểu loại', 'Model code'), profile?.model_code],
    [t('Đời xe', 'Model year'), profile?.model_year],
    [t('Màu xe', 'Color'), profile?.color],
    [t('Dài × rộng × cao', 'L × W × H'), profile?.length_mm && profile?.width_mm && profile?.height_mm ?
      [profile.length_mm, profile.width_mm, profile.height_mm].join(' × ') + ' mm' : null],
    [t('Động cơ', 'Engine'), [profile?.displacement_cc && profile.displacement_cc + ' cc', profile?.engine].filter(Boolean).join(' · ')],
  ];
  return <details className="min-w-0 rounded-xl border border-white/15 p-3" onToggle={event => setOpen(event.currentTarget.open)}>
    <summary className="cursor-pointer text-cyan-100">{t('Thông số và ảnh xe', 'Specifications and photo')}</summary>
    {open && <div className="mt-3 space-y-3">
      {photo && <figure><img src={photo} alt={vehicle.brand_model ?? t('Ảnh phương tiện', 'Vehicle photo')} className="max-h-52 max-w-full rounded-lg object-contain" />
        {vehicle.photo_kind === 'reference' && <figcaption className="text-sm text-slate-400">{t('Ảnh tham chiếu', 'Reference image')}</figcaption>}
      </figure>}
      {vehicle.photo_kind && !photo && <p role="status" className="text-sm">{failed ? t('Chưa tải được ảnh xe.', 'Could not load photo.') : t('Đang tải ảnh…', 'Loading photo…')}</p>}
      <dl className="grid gap-2 text-sm sm:grid-cols-2">{values.filter(([, value]) => value).map(([label, value]) =>
        <div key={String(label)}><dt className="text-slate-400">{label}</dt><dd>{value}</dd></div>)}</dl>
      {source && <a className="text-sm text-cyan-100 underline" href={source} target="_blank" rel="noreferrer">{t('Nguồn nhà sản xuất', 'Manufacturer source')}</a>}
    </div>}
  </details>;
}
