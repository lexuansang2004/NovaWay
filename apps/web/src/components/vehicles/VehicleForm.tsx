import { vehicleCandidates, vehicleManufacturerLink, type RoadVehicleProfile, type VehicleCatalogEntry, type VehicleIdentityResult } from '@novaway/shared-types';
import { prepareVehicleLookupPhoto, prepareVehiclePhoto, VehiclePhotoError, vehicleCatalog } from '@/services/vehicleCatalog';
import { useLocale } from '@/contexts/locale';
import { useAuth } from '@/contexts/AuthContext';
import { acceptedCurrentTerms } from '@/services/authSession';
import { TermsLink } from '@/components/TermsLink';
import { CAMERA_SETTINGS_HELP, observeDevicePermission, type DevicePermissionState } from '@/services/devicePermissions';
import { useEffect, useId, useRef, useState, type ChangeEvent } from 'react';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { identifyVehicle, type Vehicle, type VehicleInput, type VehicleType } from '@/services/vehiclesService';

interface VehicleFormProps {
  initialValue?: Vehicle;
  onSubmit: (input: VehicleInput) => Promise<void>;
  onCancel: () => void;
}

export function VehicleForm({ initialValue, onSubmit, onCancel }: VehicleFormProps) {
  const { t } = useLocale();
  const acceptedTerms = acceptedCurrentTerms(useAuth().user);
  const [cameraPermission, setCameraPermission] = useState<DevicePermissionState>('unknown');
  useEffect(() => observeDevicePermission('camera', setCameraPermission), []);
  const [details, setDetails] = useState<RoadVehicleProfile>(initialValue?.road_profile ?? {});
  const [photo, setPhoto] = useState('');
  const [photoView, setPhotoView] = useState(initialValue?.road_profile?.photo_view ?? 'standard');
  const [showModel, setShowModel] = useState(initialValue?.road_profile?.scene_style !== 'photo');
  const [loadingPhoto, setLoadingPhoto] = useState(false);
  const [photoError, setPhotoError] = useState<string | null>(null);
  const [photoLookupState, setPhotoLookupState] = useState<'unreadable' | 'unavailable' | null>(null);
  const [mismatch, setMismatch] = useState<{ file: File; detected: VehicleType } | null>(null);
  const [lookup, setLookup] = useState<VehicleIdentityResult | null>(null);
  const [lookingUp, setLookingUp] = useState(false);
  const [edited, setEdited] = useState(false);
  const generation = useRef(0);
  const photoLookup = useRef<AbortController | null>(null);
  const selectionLookup = useRef<AbortController | null>(null);
  const modelRevision = useRef(0);
  const cameraInput = useRef<HTMLInputElement>(null);
  const libraryInput = useRef<HTMLInputElement>(null);
  const detailInput = useRef<HTMLInputElement>(null);
  const mismatchDialog = useRef<HTMLDialogElement>(null);
  const mismatchPreview = useRef<HTMLImageElement>(null);
  const lastLookupPhoto = useRef('');
  const [type, setType] = useState<VehicleType>(initialValue?.type ?? 'motorbike');
  const [licensePlate, setLicensePlate] = useState(initialValue?.license_plate ?? '');
  const [brandModel, setBrandModel] = useState(initialValue?.brand_model ?? '');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const errorId = useId();
  const mismatchHeading = useId();
  const vf3TrimList = useId();
  const sources = lookup?.matches.find(entry => entry.id === details.catalog_id)
    ?? vehicleCatalog.find(entry => entry.id === details.catalog_id);
  const sourceUrl = vehicleManufacturerLink(details.source_url) ?? sources?.source;
  const dimensions = [details.length_mm, details.width_mm, details.height_mm];
  const readyGeometry = dimensions.every(value => typeof value === 'number');
  const electric = /^điện\b/iu.test(details.engine ?? '');
  const extended = ['variant', 'model_code', 'color', 'engine'] as const;
  const numbers = [
    ['model_year', t('Đời xe', 'Model year'), 1980, 2100],
    ['length_mm', t('Dài (mm)', 'Length (mm)'), 600, 12000],
    ['width_mm', t('Rộng (mm)', 'Width (mm)'), 300, 3000],
    ['height_mm', t('Cao (mm)', 'Height (mm)'), 400, 4000],
    ['displacement_cc', t('Dung tích (cc)', 'Displacement (cc)'), 1, 10000],
  ] as const;

  useEffect(() => () => { generation.current++; photoLookup.current?.abort(); selectionLookup.current?.abort(); }, []);

  useEffect(() => {
    const dialog = mismatchDialog.current;
    if (!mismatch || !dialog) return;
    const url = URL.createObjectURL(mismatch.file);
    if (mismatchPreview.current) mismatchPreview.current.src = url;
    if (!dialog.open) dialog.showModal();
    return () => URL.revokeObjectURL(url);
  }, [mismatch]);

  useEffect(() => {
    const model = brandModel.trim();
    if (!edited || model.length < 3) return;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setLookingUp(true);
      const local = vehicleCandidates(model, type);
      const result = await identifyVehicle({ type, model }, controller.signal).catch(() => local);
      if (controller.signal.aborted) return;
      setLookingUp(false);
      setLookup(result);
      const exact = result.matches.find(candidate => candidate.id === result.identified);
      if (exact) {
        setBrandModel(exact.label);
        setEdited(false);
        setDetails(previous => ({ color: previous.color, color_hex: previous.color_hex,
          ...exact.profile, geometry_confirmed: false }));
      }
    }, 450);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [brandModel, edited, type]);

  function applyCandidate(candidate: VehicleCatalogEntry) {
    setBrandModel(candidate.label);
    setEdited(false);
    setLookingUp(false);
    setDetails(previous => ({ color: previous.color, color_hex: previous.color_hex,
      ...candidate.profile, geometry_confirmed: false }));
  }

  async function chooseCandidate(candidate: VehicleCatalogEntry) {
    const revision = ++modelRevision.current;
    photoLookup.current?.abort();
    selectionLookup.current?.abort();
    setEdited(false);
    setError(null);
    if (!candidate.id.startsWith('oem-') || candidate.profile.source_url) {
      setLookup(previous => previous ? { ...previous, matches: [candidate], identified: candidate.id } : previous);
      applyCandidate(candidate);
      return;
    }
    const controller = new AbortController();
    selectionLookup.current = controller;
    setLookingUp(true);
    try {
      const result = await identifyVehicle({ type, model: candidate.label, candidate_id: candidate.id }, controller.signal);
      if (controller.signal.aborted || modelRevision.current !== revision) return;
      const verified = result.matches.find(entry => entry.id === candidate.id && entry.id === result.identified);
      if (!verified?.profile.source_url) throw new Error();
      setLookup(result);
      applyCandidate(verified);
    } catch {
      if (!controller.signal.aborted && modelRevision.current === revision) {
        setLookingUp(false);
        setError(t('Chưa lấy được bảng thông số của phiên bản này. Hãy thử lại hoặc nhập từ tài liệu xe.',
          'Specifications for this version are unavailable. Try again or enter them from the vehicle documents.'));
      }
    }
  }

  function changePhoto(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (file) void choosePhoto(file);
  }

  function describePhotoFailure(failure: unknown) {
    const reason = failure instanceof VehiclePhotoError ? failure.reason : 'not-isolated';
    return {
      size: t('Chọn ảnh xe có dung lượng tối đa 30 MB.', 'Choose a vehicle photo of at most 30 MB.'),
      decode: t('Không mở được ảnh này. Hãy thử ảnh JPEG hoặc PNG.', 'Could not open this photo. Try JPEG or PNG.'),
      'too-small': t('Ảnh quá nhỏ. Hãy chọn ảnh rõ hơn.', 'This photo is too small. Choose a clearer photo.'),
      'type-mismatch': t('Ảnh khác loại xe đã chọn.', 'This photo does not match the selected vehicle type.'),
      'not-isolated': t('Chưa tách được xe. Chọn ảnh sáng, thấy trọn một xe.', 'Could not isolate the vehicle. Use a well-lit photo of one whole vehicle.'),
    }[reason];
  }

  function resetType(nextType: VehicleType) {
    generation.current++; modelRevision.current++; photoLookup.current?.abort(); selectionLookup.current?.abort();
    setType(nextType); setBrandModel(''); setEdited(false); setDetails({});
    setPhoto(''); setPhotoView('standard'); setPhotoError(null); setPhotoLookupState(null);
    lastLookupPhoto.current = '';
    setLoadingPhoto(false); setLookingUp(false); setLookup(null); setError(null);
  }

  async function runPhotoLookup(
    data: string, currentType: VehicleType, current: number, revision: number,
    allowAutoFill: boolean, controller: AbortController,
  ) {
    lastLookupPhoto.current = data;
    setPhotoLookupState(null);
    setLookingUp(true);
    try {
      const result = await identifyVehicle({ type: currentType, vehicle_photo: data }, controller.signal);
      if (controller.signal.aborted || current !== generation.current || revision !== modelRevision.current) return;
      if (!result.matches.length) { setPhotoLookupState('unreadable'); return; }
      setLookup(result);
      const exact = result.matches.find(candidate => candidate.id === result.identified);
      if (exact && allowAutoFill) applyCandidate(exact);
    } catch {
      if (!controller.signal.aborted && current === generation.current && revision === modelRevision.current) {
        setPhotoLookupState('unavailable');
      }
    } finally {
      if (!controller.signal.aborted && current === generation.current && revision === modelRevision.current) {
        setLookingUp(false);
      }
    }
  }

  async function choosePhoto(file: File, currentType = type, allowAutoFill = !brandModel.trim(), view = photoView) {
    const current = ++generation.current;
    const currentModel = modelRevision.current;
    photoLookup.current?.abort();
    const controller = new AbortController();
    photoLookup.current = controller;
    setError(null);
    setPhotoError(null);
    setPhotoLookupState(null);
    setLookingUp(false);
    setLoadingPhoto(true);
    let next: string;
    try {
      next = await prepareVehiclePhoto(file, currentType, view === 'overhead');
    } catch (failure) {
      if (current !== generation.current) return;
      if (failure instanceof VehiclePhotoError && failure.reason === 'type-mismatch' && failure.detectedType) {
        setMismatch({ file, detected: failure.detectedType });
      } else {
        setPhotoError(describePhotoFailure(failure));
      }
      setLoadingPhoto(false);
      return;
    }
    if (current !== generation.current || controller.signal.aborted) return;
    setPhoto(next);
    setPhotoView(view);
    setLoadingPhoto(false);
    if (modelRevision.current !== currentModel) return;
    if (allowAutoFill) setLookup(null);
    await runPhotoLookup(next, currentType, current, currentModel, allowAutoFill, controller);
  }

  async function lookupDetailPhoto(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    const current = ++generation.current;
    const revision = modelRevision.current;
    photoLookup.current?.abort();
    const controller = new AbortController();
    photoLookup.current = controller;
    setPhotoError(null);
    setLoadingPhoto(true);
    let prepared: string;
    try {
      prepared = await prepareVehicleLookupPhoto(file);
    } catch (failure) {
      if (current === generation.current) {
        setPhotoError(describePhotoFailure(failure));
        setLoadingPhoto(false);
      }
      return;
    }
    if (current !== generation.current || controller.signal.aborted) return;
    setLoadingPhoto(false);
    if (revision !== modelRevision.current) return;
    await runPhotoLookup(prepared, type, current, revision, !brandModel.trim(), controller);
  }

  function retryPhotoLookup() {
    if (!lastLookupPhoto.current) return;
    photoLookup.current?.abort();
    const controller = new AbortController();
    photoLookup.current = controller;
    void runPhotoLookup(lastLookupPhoto.current, type, generation.current, modelRevision.current, !brandModel.trim(), controller);
  }

  function dismissMismatch() {
    mismatchDialog.current?.close();
    setMismatch(null);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if ((!initialValue || initialValue.type !== type) && !photo) {
      setError(t('Chụp hoặc chọn ảnh đúng loại xe trước khi lưu.', 'Take or select a photo of the selected vehicle type before saving.'));
      return;
    }
    const hasCapturedPhoto = Boolean(photo || initialValue?.photo_kind === 'captured');
    setSubmitting(true);
    try {
      await onSubmit({ type, license_plate: licensePlate, brand_model: brandModel || undefined,
        road_profile: Object.keys(details).length || initialValue?.road_profile || hasCapturedPhoto
          ? { ...details, ...(electric ? { displacement_cc: undefined } : {}), ...(hasCapturedPhoto ? { photo_view: photoView, scene_style: showModel ? 'compass-3d' : 'photo' } : {}) }
          : undefined,
        vehicle_photo: photo || undefined });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Đã xảy ra lỗi. Vui lòng thử lại.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form
      onSubmit={handleSubmit}
      aria-label="Thông tin phương tiện"
      aria-busy={submitting}
      aria-describedby={error ? errorId : undefined}
      className="@container flex min-w-0 flex-col gap-4 rounded-xl border border-cyan-400/20 bg-slate-900/60 p-3 [overflow-wrap:anywhere] sm:p-5"
    >
      <div className="grid min-w-0 grid-cols-1 gap-4 @min-[38rem]:grid-cols-3">
        <div className="flex min-w-0 flex-col gap-1.5">
          <label htmlFor="vehicle-type" className="text-sm font-medium text-cyan-50/80">
            Loại xe
          </label>
          <select
            id="vehicle-type"
            value={type}
            onChange={(e) => resetType(e.target.value as VehicleType)}
            className="h-auto min-h-11 w-full min-w-0 rounded-md border border-white/10 bg-slate-950/60 px-3 py-2 text-base text-white focus-visible:border-cyan-400/60 focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-cyan-400/30"
          >
            <option value="motorbike">Xe máy</option>
            <option value="car">Ô tô</option>
          </select>
        </div>

        <div className="flex min-w-0 flex-col gap-1.5">
          <label htmlFor="license-plate" className="text-sm font-medium text-cyan-50/80">
            Biển số
          </label>
          <Input
            id="license-plate"
            value={licensePlate}
            onChange={(e) => setLicensePlate(e.target.value)}
            placeholder="59A-12345"
            required
            className="h-auto min-h-11 border-white/10 bg-slate-950/60 py-2 text-base text-white placeholder:text-slate-500 focus-visible:border-cyan-400/60 focus-visible:ring-cyan-400/30 md:text-base"
          />
        </div>

        <div className="flex min-w-0 flex-col gap-1.5">
          <label htmlFor="brand-model" className="text-sm font-medium text-cyan-50/80">
            Hãng/Dòng xe (tuỳ chọn)
          </label>
          <Input
            id="brand-model"
            value={brandModel}
            onChange={(e) => {
              modelRevision.current++;
              if (!loadingPhoto) photoLookup.current?.abort();
              selectionLookup.current?.abort();
              setLookingUp(false); setLookup(null); setEdited(true); setBrandModel(e.target.value);
              setPhotoLookupState(null);
              setDetails(previous => ({ color: previous.color, color_hex: previous.color_hex }));
            }}
            placeholder="Honda SH"
            className="h-auto min-h-11 border-white/10 bg-slate-950/60 py-2 text-base text-white placeholder:text-slate-500 focus-visible:border-cyan-400/60 focus-visible:ring-cyan-400/30 md:text-base"
          />
        </div>
      </div>

      <fieldset className="min-w-0 space-y-3 rounded-xl border border-white/15 p-3">
        <legend className="px-2 font-semibold">{t('Ảnh phương tiện', 'Vehicle photo')}</legend>
        <div className="flex flex-wrap gap-2">
          <input ref={cameraInput} type="file" accept="image/*" capture="environment" hidden onChange={changePhoto} />
          <input ref={libraryInput} type="file" accept="image/*" hidden onChange={changePhoto} />
          <input ref={detailInput} type="file" accept="image/*" hidden onChange={lookupDetailPhoto} />
          {acceptedTerms ? <Button type="button" variant="outline" className="min-h-11" disabled={submitting} onClick={() => {
            if (cameraPermission === 'denied') setPhotoError(CAMERA_SETTINGS_HELP);
            else cameraInput.current?.click();
          }}>{t('Chụp ảnh xe', 'Take vehicle photo')}</Button> : <TermsLink from="vehicles" />}
          <Button type="button" variant="outline" className="min-h-11" disabled={submitting} onClick={() => libraryInput.current?.click()}>{t('Chọn từ thư viện ảnh', 'Choose from photo library')}</Button>
        </div>
        {loadingPhoto && <p role="status">{t('Đang xử lý ảnh…', 'Processing your photo…')}</p>}
        {photoError && <p role="alert" className="text-sm text-red-400">{photoError}</p>}
        {photo && <img src={photo} alt={t('Xem trước ảnh xe mới', 'New vehicle photo preview')} className="max-h-44 rounded-lg object-contain" />}
        <label className="flex min-h-11 items-center gap-2 text-sm text-slate-200">
          <input type="checkbox" className="size-5 accent-cyan-400" checked={showModel} disabled={loadingPhoto || submitting}
            onChange={event => setShowModel(event.target.checked)} />
          {t('Hiển thị mô hình 3D theo hướng la bàn', 'Show a compass-oriented 3D model')}
        </label>
        {photoLookupState === 'unreadable' && <div className="space-y-2">
          <p role="status" className="text-sm text-cyan-100">{t('Đã nhận ảnh xe. Chưa đọc rõ tên mẫu để điền thông số.', 'Vehicle photo accepted. The model name was not clear enough to fill specifications.')}</p>
          <Button type="button" variant="outline" className="min-h-11" disabled={submitting || loadingPhoto || lookingUp}
            onClick={() => detailInput.current?.click()}>{t('Bổ sung ảnh tem hoặc tên xe', 'Add a photo of the model badge')}</Button>
        </div>}
        {photoLookupState === 'unavailable' && <div className="space-y-2">
          <p role="status" className="text-sm text-amber-200">{t('Chưa kết nối được bộ tra cứu. Ảnh xe vẫn được giữ.', 'The lookup service is unavailable. Your vehicle photo is still selected.')}</p>
          <Button type="button" variant="outline" className="min-h-11" disabled={submitting || loadingPhoto || lookingUp}
            onClick={retryPhotoLookup}>{t('Thử nhận diện lại', 'Retry identification')}</Button>
        </div>}
        {initialValue?.photo_kind === 'reference' && !photo && <p className="text-sm text-slate-400">{t('Đang dùng ảnh tham chiếu của dòng xe.', 'A reference image is saved for this model.')}</p>}
        <p className="text-xs text-slate-400">{t('Chụp trọn một xe đang đỗ. Ảnh xem trước chỉ giữ phần xe trên nền trung tính.', 'Photograph one whole parked vehicle. The preview keeps the vehicle on a neutral background.')}</p>
        <dialog ref={mismatchDialog} role="alertdialog" aria-labelledby={mismatchHeading} onClose={() => setMismatch(null)}
          className="m-auto w-[min(92vw,25rem)] rounded-2xl border border-cyan-300/30 bg-slate-900 p-5 text-white shadow-2xl backdrop:bg-slate-950/75">
          <h2 id={mismatchHeading} className="text-lg font-semibold">{t('Ảnh khác loại xe đã chọn', 'Wrong vehicle type in photo')}</h2>
          {mismatch && <>
            <p className="mt-2 text-sm text-slate-300">{mismatch.detected === 'car'
              ? t('Bạn đang chọn Xe máy, còn ảnh có vẻ là Ô tô.', 'You selected Motorcycle, but this photo appears to show a Car.')
              : t('Bạn đang chọn Ô tô, còn ảnh có vẻ là Xe máy.', 'You selected Car, but this photo appears to show a Motorcycle.')}</p>
            <img ref={mismatchPreview} alt={t('Ảnh vừa chọn', 'Selected photo')} className="mt-3 max-h-32 rounded-lg object-contain" />
            <div className="mt-4 flex flex-wrap gap-2">
              <Button type="button" className="min-h-11" onClick={() => {
                dismissMismatch();
                resetType(mismatch.detected);
                void choosePhoto(mismatch.file, mismatch.detected, true, photoView);
              }}>{mismatch.detected === 'car' ? t('Đổi sang Ô tô', 'Switch to Car') : t('Đổi sang Xe máy', 'Switch to Motorcycle')}</Button>
              <Button type="button" variant="outline" className="min-h-11" onClick={() => { dismissMismatch(); libraryInput.current?.click(); }}>
                {t('Chọn ảnh khác', 'Choose another photo')}</Button>
              <Button type="button" variant="ghost" className="min-h-11" onClick={dismissMismatch}>{t('Đóng', 'Close')}</Button>
            </div>
          </>}
        </dialog>
      </fieldset>

      <fieldset className="min-w-0 space-y-3 rounded-xl border border-white/15 p-3">
        <legend className="px-2 font-semibold">{t('Thông số phương tiện', 'Vehicle specifications')}</legend>
        {lookingUp && <p role="status">{t('Đang nhận dạng và tra thông số…', 'Identifying the model and checking specifications…')}</p>}
        {lookup && !lookingUp && (!details.catalog_id || lookup.matches.some(entry => entry.id !== details.catalog_id)) && <div className="space-y-2">
          {lookup.matches.length > 1 && <p className="text-sm text-slate-300">{t('Chọn đúng phiên bản xe của bạn.', 'Select your vehicle version.')}</p>}
          {lookup.matches.length ? lookup.matches.map(candidate => <button key={candidate.id} type="button"
            className="block min-h-11 rounded-lg border border-cyan-300/40 px-3 text-left text-cyan-100"
            onClick={() => void chooseCandidate(candidate)}>
            {t('Xác nhận ', 'Confirm ') + candidate.label}
          </button>) : <p role="status" className="text-sm text-slate-400">{t('Chưa xác định được xe từ thông tin hiện có. Hãy nhập tên dòng và phiên bản nếu biết.', 'The vehicle could not be identified. Enter the model and version if known.')}</p>}
        </div>}
        {lookup?.evidence === 'photo-reference' && <p role="status" className="text-sm text-cyan-100">
          {t('Đã đối chiếu dòng xe với ảnh tham chiếu. Kiểm tra tên và phiên bản trước khi lưu.', 'Model matched against reference photos. Check the name and trim before saving.')}
        </p>}
        {electric && <p className="text-sm text-slate-400">{t('Dung tích xi-lanh không áp dụng cho xe điện.', 'Cylinder displacement does not apply to electric vehicles.')}</p>}
        {sourceUrl && <a className="block text-sm text-cyan-200 underline" href={sourceUrl} target="_blank" rel="noreferrer">{t('Nguồn nhà sản xuất · ', 'Manufacturer source · ') + (sources?.label ?? brandModel)}</a>}
        {details.catalog_id === 'vinfast-vf3' && <datalist id={vf3TrimList}><option value="Eco" /><option value="Plus" /></datalist>}
        <div className="grid gap-3 sm:grid-cols-2">
          {extended.map(key => <label key={key} className="space-y-1 text-sm">
            <span>{({ variant: t('Phiên bản', 'Variant'), model_code: t('Mã kiểu loại', 'Model code'),
              color: t('Màu xe', 'Vehicle color'), engine: t('Động cơ', 'Engine') })[key]}</span>
            <Input value={details[key] ?? ''} list={key === 'variant' && details.catalog_id === 'vinfast-vf3' ? vf3TrimList : undefined} placeholder={sourceUrl && key !== 'engine' ? t('Cần xác nhận trên xe hoặc giấy tờ', 'Confirm against your vehicle or documents') : undefined} maxLength={key === 'model_code' ? 30 : key === 'engine' ? 80 : 60}
              onChange={event => setDetails({ ...details, [key]: event.target.value,
                ...(['variant', 'model_code'].includes(key) ? { geometry_confirmed: false } : {}) })} />
          </label>)}
          <label className="space-y-1 text-sm">
            <span>{t('Màu biểu tượng xe', 'Vehicle symbol color')}</span>
            <input type="color" className="block h-11 w-16 rounded border border-white/20 bg-slate-900 p-1"
              value={details.color_hex ?? '#74dcfa'} onChange={event => setDetails({ ...details, color_hex: event.target.value })} />
          </label>
          {numbers.filter(([key]) => key !== 'displacement_cc' || !electric).map(([key, text, min, max]) => <label key={key} className="space-y-1 text-sm">
            <span>{text}</span><Input type="number" min={min} max={max} step="1" inputMode="numeric" value={details[key] ?? ''}
              onChange={event => setDetails({ ...details, [key]: event.target.value === '' ? undefined : event.target.valueAsNumber,
                ...(key !== 'displacement_cc' ? { geometry_confirmed: false } : {}) })} />
          </label>)}
        </div>
        <label className="flex min-h-11 items-center gap-2 text-sm">
          <input className="size-5 accent-cyan-400" type="checkbox" checked={details.geometry_confirmed === true}
            disabled={!readyGeometry} onChange={event => setDetails({ ...details, geometry_confirmed: event.target.checked })} />
          {t('Đã đối chiếu kích thước với xe này hoặc giấy tờ của xe', 'I confirmed these dimensions against this vehicle or its documents')}
        </label>
      </fieldset>

      {error && <p id={errorId} role="alert" className="min-w-0 text-sm font-medium text-red-400">{error}</p>}

      <div className="flex min-w-0 flex-wrap items-center gap-2">
        <Button
          type="submit"
          disabled={submitting || loadingPhoto || lookingUp}
          className="h-auto min-h-11 min-w-11 max-w-full whitespace-normal border-0 bg-gradient-to-r from-cyan-400 to-emerald-400 font-semibold text-slate-950 [overflow-wrap:anywhere] hover:from-cyan-300 hover:to-emerald-300"
        >
          {submitting ? 'Đang lưu...' : 'Lưu'}
        </Button>
        <Button
          type="button"
          variant="ghost"
          onClick={onCancel}
          className="h-auto min-h-11 min-w-11 max-w-full whitespace-normal text-slate-300 [overflow-wrap:anywhere] hover:bg-white/5 hover:text-white"
        >
          Huỷ
        </Button>
      </div>
    </form>
  );
}
