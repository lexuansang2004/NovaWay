import { useEffect, useId, useLayoutEffect, useRef, useState, type RefObject } from 'react';
import { useLocale } from '@/contexts/locale';
import { journeySecondary } from '@/components/JourneyCard';
import { MAX_GROUND_RANGE_METERS, type GroundPoint } from '@/services/roadGroundRange';
import { makeLocalRoadRange, type LocalRoadRangeProfile, type RoadCapture } from '@/services/roadRangeProfile';
import type { RoadOrientation } from '@/services/roadHeading';
import type { RoadMountPreset } from '@/services/roadMountPreset';

export interface RoadCalibrationInput {
  capture: RoadCapture;
  orientation: RoadOrientation;
  angle: number;
}

type CalibrationSaveResult = 'saved' | 'moving' | 'capture-changed' | 'storage';

function readMeters(value: FormDataEntryValue | null) {
  const text = typeof value === 'string' ? value.trim() : '';
  return /^(?:\d+(?:[.,]\d+)?|[.,]\d+)$/.test(text) ? Number(text.replace(',', '.')) : NaN;
}

export function RoadCalibrationDialog({ video, input, knownVehicleWidth, defaults, onClose, onRetake, onSave }: {
  video: RefObject<HTMLVideoElement | null>;
  input: RoadCalibrationInput;
  knownVehicleWidth?: number;
  defaults?: RoadMountPreset;
  onClose: () => void;
  onRetake: () => boolean;
  onSave: (profile: LocalRoadRangeProfile) => CalibrationSaveResult;
}) {
  const { t } = useLocale();
  const dialog = useRef<HTMLDialogElement>(null), canvas = useRef<HTMLCanvasElement>(null);
  const title = useRef<HTMLHeadingElement>(null), titleId = useId();
  const [points, setPoints] = useState<GroundPoint[]>([]);
  const [cursor, setCursor] = useState<GroundPoint>({ x: .5, y: .5 });
  const [error, setError] = useState('');
  const [invalidField, setInvalidField] = useState('');
  const [snapshotReady, setSnapshotReady] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const labels = [t('gần trái', 'near left'), t('gần phải', 'near right'), t('xa phải', 'far right'), t('xa trái', 'far left')];
  const fields = [
    ['near', t('Chân camera tới hàng gần', 'Camera base to near row'), 1, MAX_GROUND_RANGE_METERS - 2],
    ['far', t('Chân camera tới hàng xa', 'Camera base to far row'), 3, MAX_GROUND_RANGE_METERS],
    ['width', t('Chiều rộng hình chữ nhật', 'Rectangle width'), 1, 10],
    ['cameraHeight', t('Camera cao so với mặt đường', 'Camera height above ground'), .3, 3],
    ['frontOffset', t('Chân camera tới đầu xe', 'Camera base to vehicle front'), 0, MAX_GROUND_RANGE_METERS - 2],
    ['vehicleWidth', t('Rộng xe', 'Vehicle width'), .3, 3],
  ] as const;

  useLayoutEffect(() => {
    const modal = dialog.current;
    modal?.showModal();
    title.current?.focus({ preventScroll: true });
    if (modal) modal.scrollTop = 0;
    return () => modal?.close();
  }, []);

  useEffect(() => {
    setSnapshotReady(false);
    try {
      const stream = video.current;
      const context = canvas.current?.getContext('2d');
      if (!stream || stream.readyState < 2 || stream.videoWidth !== input.capture.width ||
          stream.videoHeight !== input.capture.height || !context) return;
      context.drawImage(stream, 0, 0, input.capture.width, input.capture.height);
      setSnapshotReady(true);
    } catch {
      // Keep marker entry disabled until a fresh camera image can be captured.
    }
  }, [input, video]);

  function addPoint(point: GroundPoint) {
    if (!snapshotReady || point.x <= 0 || point.x >= 1 || point.y <= 0 || point.y >= 1) return;
    setError('');
    setPoints(previous => previous.length < 4 ? [...previous, point] : previous);
  }

  const retake = () => {
    if (!onRetake()) {
      setError(t('Đỗ xe và chờ camera, cảm biến sẵn sàng rồi chụp lại.', 'Park and wait for the camera and sensors before retaking the photo.'));
      return;
    }
    setPoints([]);
    setCursor({ x: .5, y: .5 });
    setError('');
  };
  const pictureWidth = input.capture.width / input.capture.height * (expanded ? 64 : 37);

  return <dialog ref={dialog} aria-labelledby={titleId} onCancel={event => { event.preventDefault(); onClose(); }}
    className="m-auto max-h-[91dvh] w-[min(94vw,36rem)] overflow-auto overscroll-contain rounded-xl border border-cyan-300/30 bg-slate-950 p-4 text-white backdrop:bg-slate-950/80">
    <h2 id={titleId} ref={title} tabIndex={-1} className="text-base font-semibold focus:outline-none">{t('Hiệu chỉnh khoảng cách camera', 'Calibrate camera distance')}</h2>
    <p className="my-2 text-xs leading-relaxed text-slate-300">{t('Khi xe đỗ, cố định điện thoại hướng ra mặt đường phẳng. Đặt bốn mốc đã đo thành hình chữ nhật sao cho camera thấy đủ cả bốn.',
      'Park, secure the phone facing level ground and place four measured marks in a rectangle visible to the camera.')}</p>
    <div className="flex flex-wrap items-center justify-between gap-2 pb-2 text-xs text-cyan-100">
      <button type="button" className={journeySecondary + ' min-h-9!'} onClick={retake}>{t('Chụp lại ảnh', 'Retake photo')}</button>
      <button type="button" className="min-h-9 underline" aria-pressed={expanded} onClick={() => setExpanded(value => !value)}>
        {expanded ? t('Thu ảnh', 'Shrink preview') : t('Phóng ảnh', 'Enlarge preview')}
      </button>
    </div>
    {!snapshotReady && <p role="status" className="pb-2 text-xs text-amber-200">
      {t('Chưa có ảnh camera để đặt mốc. Bấm Chụp lại ảnh.', 'Camera image unavailable. Tap Retake photo to place marks.')}
    </p>}
    <div role="button" tabIndex={0} aria-label={t('Ảnh camera để chọn bốn mốc', 'Camera image for placing four marks')}
      aria-disabled={!snapshotReady} style={{ width: `min(100%, ${pictureWidth}dvh)` }}
      onClick={event => {
        const bounds = event.currentTarget.getBoundingClientRect();
        addPoint({ x: (event.clientX - bounds.left) / bounds.width, y: (event.clientY - bounds.top) / bounds.height });
      }}
      onKeyDown={event => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          addPoint(cursor);
        }
        const movement: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
        const delta = movement[event.key];
        if (delta) {
          event.preventDefault();
          setCursor(point => ({
            x: Math.max(.01, Math.min(.99, point.x + delta[0] * .01)),
            y: Math.max(.01, Math.min(.99, point.y + delta[1] * .01)),
          }));
        }
      }} className="group relative mx-auto cursor-crosshair overflow-hidden rounded bg-black ring-1 ring-white/20 focus-visible:outline-2 focus-visible:outline-cyan-300">
      <canvas ref={canvas} width={input.capture.width} height={input.capture.height} className="block w-full" />
      <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true" className="pointer-events-none absolute inset-0 h-full w-full">
        {points.length >= 2 && <polyline
          points={(points.length === 4 ? [...points, points[0]] : points).map(point => `${point.x * 100},${point.y * 100}`).join(' ')}
          fill="none" stroke="#00ddf4" strokeWidth={1.5} vectorEffect="non-scaling-stroke" />}
        {points.map((point, index) => <g key={index}>
          <circle cx={point.x * 100} cy={point.y * 100} r={2} fill="#00ddf4" stroke="black" strokeWidth=".5" />
          <text x={point.x * 100 + 2} y={point.y * 100 - 2} fill="white" fontSize="5" stroke="black" strokeWidth=".5" paintOrder="stroke">{index + 1}</text>
        </g>)}
        <circle cx={cursor.x * 100} cy={cursor.y * 100} r={1.6} fill="white" stroke="black" strokeWidth=".5" className="invisible group-focus-visible:visible" />
      </svg>
    </div>
    <div className="mt-2 flex items-center justify-between gap-2 text-xs text-cyan-100">
      <p role="status">{points.length < 4
        ? `${points.length + 1}/4 · ${t('Chọn mốc ', 'Select ')}${labels[points.length]}`
        : t('Đã chọn bốn mốc', 'Four marks placed')}</p>
      <button type="button" className="min-h-9 underline disabled:opacity-50" disabled={!points.length}
        onClick={() => { setPoints([]); setError(''); }}>{t('Chọn lại mốc', 'Reset marks')}</button>
    </div>
    <form className="mt-2" noValidate onSubmit={event => {
      event.preventDefault();
      if (!snapshotReady || points.length !== 4) return;
      const form = event.currentTarget;
      const values = new FormData(form);
      const read = (key: string) => readMeters(values.get(key));
      setInvalidField('');
      for (const [name, label, min, max] of fields) {
        const value = read(name);
        if (Number.isFinite(value) && value >= min && value <= max) continue;
        setInvalidField(name);
        setError(`${label} ${t('cần nằm trong khoảng', 'must be between')} ${min}–${max} m.`);
        (form.elements.namedItem(name) as HTMLInputElement | null)?.focus();
        return;
      }
      if (read('far') < read('near') + 2 || read('frontOffset') >= read('near')) {
        setError(t('Hàng xa phải cách hàng gần ít nhất 2 m. Độ lệch tới đầu xe phải nhỏ hơn cự ly tới hàng gần.',
          'The rows must be at least 2 m apart. The front offset must be shorter than the near distance.'));
        return;
      }
      const profile = makeLocalRoadRange(input.capture, input.orientation, input.angle, points, {
        near: read('near'), far: read('far'), width: read('width'),
        cameraHeight: read('cameraHeight'), frontOffset: read('frontOffset'),
      }, read('vehicleWidth'));
      if (!profile) { setError(t('Bốn mốc chưa tạo thành vùng đo hợp lệ. Chọn lần lượt gần trái, gần phải, xa phải, xa trái.',
        'The marks do not define a valid survey area. Select near left, near right, far right and far left.')); return; }
      const result = onSave(profile);
      if (result === 'moving') setError(t('Đỗ xe trước khi lưu hiệu chỉnh.', 'Park before saving calibration.'));
      if (result === 'capture-changed') setError(t('Camera hoặc góc gắn đã thay đổi. Chụp lại ảnh rồi chọn lại bốn mốc.', 'Camera or mount angle changed. Retake the photo and place the four marks again.'));
      if (result === 'storage') setError(t('Thiết bị không lưu được hồ sơ hiệu chỉnh.', 'This device could not save the calibration profile.'));
    }}>
      <p className="mb-2 text-xs leading-relaxed text-slate-300">{t('Chân camera là điểm ngay dưới ống kính trên mặt đường. Nhập số đo bằng mét, ví dụ 1,2.',
        'The camera base is the point on the ground directly under the lens. Enter measurements in meters, such as 1.2.')}
        {defaults && <> {t('Đối chiếu các số đã điền với số đo thực trước khi lưu.', 'Check the prefilled values against your actual measurements before saving.')}</>}
      </p>
      <div className="grid grid-cols-2 gap-2 text-xs">
        {fields.map(([name, label]) => <label key={name} className="min-w-0">{label} (m)
          <input name={name} type="text" inputMode="decimal" required aria-invalid={invalidField === name}
            onChange={() => { if (invalidField === name) { setInvalidField(''); setError(''); } }}
            defaultValue={name === 'vehicleWidth' ? knownVehicleWidth ?? defaults?.vehicleWidth : defaults?.[name]}
            className="mt-1 min-h-10 w-full rounded border border-white/25 bg-slate-900 px-2 text-base" />
        </label>)}
      </div>
      {error && <p role="alert" className="mt-2 text-xs text-amber-200">{error}</p>}
      <div className="mt-3 flex justify-end gap-2">
        <button type="button" className={journeySecondary} onClick={onClose}>{t('Đóng', 'Close')}</button>
        <button type="submit" className={journeySecondary} disabled={!snapshotReady || points.length !== 4}>{t('Lưu hiệu chỉnh', 'Save calibration')}</button>
      </div>
    </form>
  </dialog>;
}
