import { NanoPet } from './NanoPet';
import {RoadMemory} from './RoadMemory';
import { useRoadForwardCue } from '@/services/useRoadForwardCue';
import { useLocale } from '@/contexts/locale';
import { useAuth } from '@/contexts/AuthContext';
import { acceptedCurrentTerms } from '@/services/authSession';
import { TermsLink } from '@/components/TermsLink';
import { CAMERA_SETTINGS_HELP, DeviceCameraDenied, observeDevicePermissionLoss, openDeviceCamera } from '@/services/devicePermissions';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Camera, SlidersHorizontal } from 'lucide-react';
import jsQR from 'jsqr';
import qrcode from 'qrcode-generator';
import { roadHeading } from '@/services/roadHeading';
import { useRoadCapture } from '@/services/useRoadCapture';
import { localRoadRangeKey, profileCalibration, readLocalRoadRange, saveLocalRoadRange, type LocalRoadRangeProfile } from '@/services/roadRangeProfile';
import { isRoadVehicle, roadGroups, roadObjectCount, ROAD_RED_METERS, visibleRoadItems } from '@/services/roadObjectPresentation';
import { rangeFromBox } from '@/services/roadGroundRange';
import { advanceRoadCrowd, roadCrowdConfirmed, type RoadCameraWarning, type RoadCrowdSequence } from '@/services/roadCameraWarning';
import type { JourneyVehiclePhoto } from '@novaway/shared-types';
import { useRoadOrientation } from '@/services/useRoadOrientation';
import type { MotionSample } from '@/services/deviceMotion';
import { RoadScanScene } from './RoadScanScene';
import { RoadCalibrationDialog, type RoadCalibrationInput } from './RoadCalibrationDialog';
import { advanceRoadDeparture, roadDepartureAnnouncing } from '@/services/roadSignalDeparture';
import { presetGround, roadMountPreset } from '@/services/roadMountPreset';
import { useRoadObjectScan } from '@/services/useRoadObjectScan';
import { journeySecondary } from '@/components/JourneyCard';
import {
  calibrateRoadMarker, freshMarker, markerSide, roadRange,
  ROAD_MARKER, ROAD_MARKER_MAX_AGE_MS, ROAD_RANGE_MAX_METERS, ROAD_RANGE_MIN_METERS,
  type MarkerObservation, type RoadCalibration,
} from '@/services/roadCamera';

type Speed = { kmh: number; source: 'gps' | 'estimated' | 'vehicle' } | null;
type Phase = 'idle' | 'starting' | 'live';
type LabelRect = { x: number; y: number; width: number; height: number };

function placeRoadLabel(box: LabelRect, frame: { width: number; height: number },
  font: number, label: string, metrics: string, occupied: LabelRect[], insetX: number, insetY: number) {
  const width = Math.min(frame.width - 2 * insetX - 8, Math.max(label.length, metrics.length) * font * .6 + 12);
  const height = font * (metrics ? 2.55 : 1.4);
  if (width <= 0 || frame.height - 2 * insetY < height + 8) return null;
  const x = Math.max(insetX + 4, Math.min(box.x + (box.width - width) / 2, frame.width - insetX - width - 4));
  const below = box.y + box.height + 4;
  const candidates = [box.y + 4, box.y - height - 4, below, below - height - 8, box.y + height + 8]
    .map(value => Math.max(insetY + 4, Math.min(value, frame.height - insetY - height - 4)));
  const y = candidates.find(top => occupied.every(other =>
    x >= other.x + other.width + 4 || x + width + 4 <= other.x ||
    top >= other.y + other.height + 4 || top + height + 4 <= other.y));
  if (y === undefined) return null;
  const placement = { x, y, width, height };
  occupied.push(placement);
  return placement;
}

const measurementFormat = new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 1 });
const mountFormat = new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 2 });

const cameraViewButton = 'min-h-9 rounded-lg border border-cyan-200/25 px-2 text-xs font-semibold text-cyan-100 focus-visible:outline-2';
const scanEnabled = import.meta.env.VITE_ROAD_SCAN_ENABLED === 'true';
const laptopCamera = import.meta.env.DEV && import.meta.env.VITE_ROAD_CAMERA_LAPTOP === 'true' &&
  ['localhost', '127.0.0.1'].includes(window.location.hostname);

const portraitVideoQuery = '(max-width: 640px) and (orientation: portrait)';

function usePortraitVideo() {
  const [portrait, setPortrait] = useState(() => window.matchMedia(portraitVideoQuery).matches);
  useEffect(() => {
    const query = window.matchMedia(portraitVideoQuery);
    const update = () => setPortrait(query.matches);
    query.addEventListener('change', update);
    return () => query.removeEventListener('change', update);
  }, []);
  return portrait;
}
export function RoadCameraPanel({ memoryTrip, memoryUser, speed, vehicle, vehicleId, motion, now, onWarning, activateTone, nanoStandby, nanoStatus }: {
  speed: Speed;
  vehicle: JourneyVehiclePhoto | null;
  vehicleId: string;
  motion: MotionSample | null;
  now: number;
  onWarning: (warning: RoadCameraWarning | null) => void;
  activateTone: () => void;
  nanoStandby?: boolean;
  memoryUser?: string;
  memoryTrip?: string;
  nanoStatus?: string;
}) {
  const settings = useRef<HTMLDetailsElement>(null);
  const { t } = useLocale();
  const { user } = useAuth();
  const acceptedTerms = acceptedCurrentTerms(user);
  const video = useRef<HTMLVideoElement>(null);
  const videoStage = useRef<HTMLDivElement>(null);
  const stream = useRef<MediaStream | null>(null);
  const generation = useRef(0);
  const pending = useRef(false);
  const [phase, setPhase] = useState<Phase>('idle');
  const [cameraFormat, setCameraFormat] = useState<MediaTrackSettings | null>(null);
  const [memoryStatus, setMemoryStatus] = useState('');
  const [notice, setNotice] = useState('');
  const [reference, setReference] = useState('1');
  const [observation, setObservation] = useState<MarkerObservation | null>(null);
  const [calibration, setCalibration] = useState<RoadCalibration | null>(null);
  const [scanning, setScanning] = useState(false);
  const [showVideo, setShowVideo] = useState(false);
  const [fullFrame, setFullFrame] = useState(false);
  const [setup, setSetup] = useState<RoadCalibrationInput | null>(null);
  const [savedRange, setSavedRange] = useState<{ key: string; profile: LocalRoadRangeProfile } | null>(null);
  const [stageAspect, setStageAspect] = useState<number | null>(null);
  useEffect(() => {
    const stage = videoStage.current;
    if (!stage || !window.ResizeObserver) return;
    const observer = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect;
      if (width && height) setStageAspect(width / height);
    });
    observer.observe(stage);
    return () => observer.disconnect();
  }, []);
  const compass = useRoadOrientation(phase === 'live');
  const currentTime = Math.max(now, compass.orientation?.at ?? 0);
  const heading = roadHeading(compass.orientation, motion, currentTime);
  const capture = useRoadCapture(scanEnabled && phase === 'live', video);
  const calibrationKey = user?.id && capture ? localRoadRangeKey(user.id, vehicleId, capture) : null;
  const localProfile = useMemo(() => {
    if (!calibrationKey) return null;
    return savedRange?.key === calibrationKey ? savedRange.profile : readLocalRoadRange(calibrationKey);
  }, [calibrationKey, savedRange]);
  const profile = localProfile ?? vehicle?.range_profile;
  const preset = useMemo(() => roadMountPreset(vehicle), [vehicle]);
  const liveGround = useMemo(() => profile
    ? profileCalibration(profile, capture, compass.orientation, compass.screenAngle, currentTime)
    : presetGround(preset, capture, compass.orientation, compass.screenAngle, currentTime),
  [profile, preset, capture, compass.orientation, compass.screenAngle, currentTime]);
  const estimatedMount = !!liveGround?.estimatedMount;
  const scan = useRoadObjectScan(scanEnabled && scanning && phase === 'live' && !setup, video);
  const forwardProfile = useMemo(() => localProfile ? { geometry_confirmed: true, width_mm: localProfile.vehicleWidth * 1000 }
    : !profile && preset ? { geometry_confirmed: true, width_mm: preset.vehicleWidth * 1000 }
      : vehicle?.road_profile, [localProfile, profile, preset, vehicle?.road_profile]);
  const { forward, optical, recent, readiness, stopped, moving, lead } = useRoadForwardCue(scan.frame, liveGround, forwardProfile, motion,
    Date.now(), compass.orientation, heading?.degrees ?? null);
  const alertCue = forward?.contact ?? optical?.contact;
  const forwardCue = alertCue ?? recent?.contact;
  const forwardTarget = forward?.contact ? forward.object : optical?.object ?? recent?.object;
  const canShowScene = scanEnabled || !!vehicle?.photo;
  const showScene = phase === 'live' && canShowScene && !showVideo;
  const liveVideo = scanEnabled && phase === 'live' && !showScene;
  const detectedFrame = scan.frame;
  const frameAt = detectedFrame?.at;
  const [departureHistory, setDepartureHistory] = useState<ReturnType<typeof advanceRoadDeparture>>(null);
  const departure = roadDepartureAnnouncing(advanceRoadDeparture(departureHistory, detectedFrame, lead, stopped));
  useEffect(() => {
    setDepartureHistory(previous => advanceRoadDeparture(previous, detectedFrame, lead, stopped));
  }, [detectedFrame, lead, stopped]);
  const objectCount = useMemo(() => detectedFrame ? roadObjectCount(detectedFrame) : 0, [detectedFrame]);
  const [crowdHistory, setCrowdHistory] = useState<RoadCrowdSequence | null>(null);
  const crowded = frameAt !== undefined && roadCrowdConfirmed(advanceRoadCrowd(crowdHistory, frameAt, objectCount));
  useEffect(() => {
    setCrowdHistory(previous => frameAt === undefined ? null : advanceRoadCrowd(previous, frameAt, objectCount));
  }, [frameAt, objectCount]);
  const trialTarget = forwardTarget ?? forward?.object;
  const trialRange = estimatedMount && detectedFrame && trialTarget && isRoadVehicle(trialTarget)
    ? rangeFromBox(liveGround, trialTarget, detectedFrame) : null;
  const trialRed = !!(moving && trialRange && trialRange.cameraMeters <= ROAD_RED_METERS);
  const redZone = estimatedMount ? trialRed : moving && !!forward?.red;
  const triggerTone = redZone && (estimatedMount ? !!alertCue && alertCue.seconds <= 6
    : !!forward?.enteringRed && !!forward.closingOnPath);
  const warningKind = redZone ? 'red-zone' : departure ? 'departure' : crowded ? 'crowd' : null;
  useEffect(() => {
    onWarning(warningKind && frameAt !== undefined ? { kind: warningKind, frameAt, trigger: redZone ? triggerTone : undefined } : null);
  }, [onWarning, warningKind, frameAt, redZone, triggerTone]);
  useLayoutEffect(() => () => onWarning(null), [onWarning]);
  const visible = detectedFrame ? visibleRoadItems(detectedFrame, liveGround, forwardTarget ?? forward?.object) : [];
  const overlayLabels: LabelRect[] = [];
  const extra = (detectedFrame?.objects.length ?? 0) - visible.length;
  const scanFontSize = Math.max(16, (detectedFrame?.width ?? 0) / 27);
  const scanLabel = {
    loading: t("Đang tải nhận diện", "Loading detection"),
    waiting: t("Chờ hình ảnh camera", "Waiting for camera"),
    running: crowded ? t('Nhiều vật thể phía trước', 'Many objects ahead') + ' · ' + objectCount
      : visible.length ? visible.length + t(" đối tượng", " objects") + (extra ? ' · +' + extra : '')
      : t("Đang tìm đối tượng", "Looking for objects"),
    unavailable: t("Chưa mở được nhận diện", "Detection unavailable"),
  }[scan.status];
  const calibrationMessage = !profile
    ? estimatedMount
      ? t('Đang dùng hiệu chỉnh mặc định ước tính, chưa đo thực.', 'Using estimated default calibration without a survey.')
      : preset
        ? t('Cấu hình mặc định chờ camera hướng về đường, bật cảm biến và dùng zoom 1×.', 'Default setup needs a road-facing camera, motion sensors and 1× zoom.')
        : t("Cần hiệu chỉnh camera để đo khoảng cách.", "Calibrate the camera to measure distance.")
    : !liveGround
      ? t("Chưa đo khoảng cách vì góc camera chưa khớp hiệu chỉnh.", "Distance is unavailable until the camera matches its calibration.")
      : t("Đang ước tính khoảng cách theo hiệu chỉnh.", "Distance is estimated from the calibration.");
  const ttcMessage = {
    calibration: t('TTC chờ hiệu chỉnh khớp với camera đang dùng.', 'TTC is waiting for matching camera calibration.'),
    vehicle: t('TTC cần chiều rộng xe đã xác nhận.', 'TTC needs a confirmed vehicle width.'),
    camera: t('TTC chờ khung hình quét mới.', 'TTC is waiting for a fresh scan.'),
    gps: t('TTC chờ tốc độ GPS còn mới và đủ chính xác.', 'TTC is waiting for a recent, accurate GPS speed.'),
    slow: t('TTC khi đang di chuyển bắt đầu từ 5 km/h.', 'Moving TTC begins at 5 km/h.'),
    heading: t('TTC chờ hướng di chuyển hoặc hướng camera.', 'TTC is waiting for a travel or camera heading.'),
    target: estimatedMount ? t('TTC chờ theo dõi cùng xe phía trước hoặc có cự ly đủ điều kiện.', 'TTC is waiting for a stable lead vehicle or a usable range.')
      : t('TTC chờ chọn được vật thể có cự ly trong hành lang trước xe.', 'TTC is waiting for a ranged target in the vehicle path.'),
    tracking: t('TTC đang theo dõi cùng vật thể qua ba lần quét.', 'TTC is tracking the same target across three scans.'),
    closing: t('Chưa ghi nhận áp sát ổn định để tính TTC.', 'No consistent closing movement for TTC yet.'),
    ready: estimatedMount
      ? t('TTC thử theo cấu hình mặc định đang hiện trên khung.', 'Trial TTC from the default setup is displayed on the box.')
      : t('Đang hiển thị TTC ước tính trên khung vật thể.', 'Estimated TTC is displayed on the object box.'),
  }[readiness];
  const calibrationAllowed = !!(calibrationKey && capture && compass.orientation &&
    currentTime - compass.orientation.at <= 5_000 && (speed?.kmh ?? 0) <= 1);
  function takeCalibrationPhoto() {
    if (!calibrationAllowed || !capture || !compass.orientation || !video.current || video.current.readyState < 2) return false;
    setSetup({ capture, orientation: compass.orientation, angle: compass.screenAngle });
    return true;
  }

  const phone = usePortraitVideo();
  const cropVideo = phone && liveVideo && !fullFrame;
  const cropInsetX = cropVideo && stageAspect && detectedFrame ? Math.max(0, (detectedFrame.width - detectedFrame.height * stageAspect) / 2) : 0;
  const cropInsetY = cropVideo && stageAspect && detectedFrame ? Math.max(0, (detectedFrame.height - detectedFrame.width / stageAspect) / 2) : 0;
  const cameraSign = visible.find(item => item.group === 'signs')?.object.label;

  const qrUrl = useMemo(() => {
    const marker = qrcode(0, 'M');
    marker.addData(ROAD_MARKER);
    marker.make();
    return marker.createDataURL(8, 32);
  }, []);

  const release = useCallback(() => {
    generation.current++;
    pending.current = false;
    stream.current?.getTracks().forEach(track => track.stop());
    stream.current = null;
    if (video.current) video.current.srcObject = null;
  }, []);
  const stop = useCallback((message: string) => {
    release();
    setPhase('idle');
    setCameraFormat(null);
    setScanning(false);
    setFullFrame(false);
    setShowVideo(false);
    setSetup(null);
    setNotice(message);
    setObservation(null);
    setCalibration(null);
  }, [release]);

  useLayoutEffect(() => release, [release]);
  useEffect(() => {
    if (phase !== 'live') return;
    return observeDevicePermissionLoss('camera', () => stop(CAMERA_SETTINGS_HELP));
  }, [phase, stop]);
  useEffect(() => {
    const pause = () => {
      if (pending.current || stream.current) stop('Camera đã tắt khi bạn rời màn hình.');
    };
    const visibility = () => { if (document.hidden) pause(); };
    document.addEventListener('visibilitychange', visibility);
    window.addEventListener('pagehide', pause);
    return () => {
      document.removeEventListener('visibilitychange', visibility);
      window.removeEventListener('pagehide', pause);
    };
  }, [stop]);

  async function start() {
    if (!acceptedTerms || pending.current || stream.current || document.hidden) return;
    if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia) {
      setNotice('Cần mở NovaWay bằng HTTPS trên trình duyệt hỗ trợ camera.');
      return;
    }
    if (scanEnabled) activateTone();
    const own = ++generation.current;
    pending.current = true;
    setPhase('starting');
    setNotice('');
    try {
      const media = await openDeviceCamera({
        audio: false,
        video: { ...(!laptopCamera && { facingMode: { exact: 'environment' } }), width: { ideal: 1280 }, height: { ideal: 720 } },
      }, () => own === generation.current && !document.hidden && !!video.current);
      if (own !== generation.current || document.hidden || !video.current) {
        media.getTracks().forEach(track => track.stop());
        if (own === generation.current) stop('Hãy mở lại camera khi quay về màn hình này.');
        return;
      }
      stream.current = media;
      const track = media.getVideoTracks()[0];
      const facing = track?.getSettings().facingMode;
      if (!track || track.readyState !== 'live' || (!laptopCamera && facing && facing !== 'environment')) {
        stop(laptopCamera ? 'Trình duyệt chưa cung cấp được webcam.' : 'Trình duyệt chưa cung cấp được camera sau.');
        return;
      }
      track.addEventListener('ended', () => {
        if (own === generation.current) stop('Camera đã ngắt. Hãy bật lại để tiếp tục.');
      }, { once: true });
      video.current.srcObject = media;
      await video.current.play();
      if (own === generation.current) {
        setShowVideo(scanEnabled);
        setCameraFormat(track.getSettings());
        setScanning(scanEnabled);
        setPhase('live');
      }
    } catch (error) {
      if (own !== generation.current) return;
      stop(error instanceof DeviceCameraDenied ? CAMERA_SETTINGS_HELP : laptopCamera ? 'Không mở được webcam trên trình duyệt này.' : 'Không mở được camera sau trên trình duyệt này.');
    } finally {
      if (own === generation.current) pending.current = false;
    }
  }

  useEffect(() => {
    if (scanEnabled || phase !== 'live') return;
    const canvas = document.createElement('canvas');
    const context = canvas.getContext('2d', { willReadFrequently: true });
    const track = stream.current?.getVideoTracks()[0];
    const own = generation.current;
    let lastVideoTime = -1;
    let lastProgress = 0;
    let profile = '';
    const timer = window.setInterval(() => {
      if (own !== generation.current) return;
      const element = video.current;
      const now = performance.now();
      if (!context || !element || track?.muted || element.paused || element.readyState < 2
        || !element.videoWidth || !element.videoHeight) {
        setObservation(null);
        return;
      }
      if (element.currentTime === lastVideoTime) {
        if (now - lastProgress > ROAD_MARKER_MAX_AGE_MS) setObservation(null);
        return;
      }
      lastVideoTime = element.currentTime;
      lastProgress = now;
      const zoom = (track?.getSettings() as (MediaTrackSettings & { zoom?: number }) | undefined)?.zoom;
      const nextProfile = [element.videoWidth, element.videoHeight, zoom ?? 'default'].join(':');
      if (profile && profile !== nextProfile) {
        setCalibration(null);
      }
      profile = nextProfile;
      const width = Math.min(640, element.videoWidth);
      const height = Math.max(1, Math.round(width * element.videoHeight / element.videoWidth));
      if (canvas.width !== width || canvas.height !== height) {
        canvas.width = width;
        canvas.height = height;
      }
      try {
        context.drawImage(element, 0, 0, width, height);
        const frame = context.getImageData(0, 0, width, height);
        const marker = jsQR(frame.data, width, height, { inversionAttempts: 'dontInvert' });
        const side = markerSide(marker, width, height);
        setObservation(side !== null ? { side, profile, at: now } : null);
      } catch {
        setObservation(null);
      }
    }, 250);
    return () => { window.clearInterval(timer); canvas.width = 0; canvas.height = 0; };
  }, [phase]);

  const rangeNow = performance.now();
  const hasMarker = freshMarker(observation, rangeNow);
  const distance = roadRange(calibration, observation, rangeNow);
  const referenceMeters = reference.trim() ? Number(reference) : NaN;
  const rangeStatus = phase !== 'live' ? t("Camera đang tắt", "Camera is off")
    : !hasMarker ? t("Đưa mốc QR vào giữa khung", "Center the QR marker")
    : !calibration ? t("Đã thấy mốc · cần hiệu chuẩn", "Marker detected · calibrate first")
    : distance === null ? t("Ngoài phạm vi thử 0,5–5 m", "Outside 0.5–5 m test range")
    : t("Ước tính đến mốc QR", "Estimated distance to QR marker");

  const speedLabels = { gps: t("GPS thiết bị", "Device GPS"), estimated: t("Ước tính từ GPS", "GPS estimate"), vehicle: t("Vị trí phương tiện", "Vehicle location") };

  const speedText = speed ? measurementFormat.format(speed.kmh) : '—';
  const speedSource = speed ? speedLabels[speed.source] : motion ? t("GPS chưa có tốc độ", "GPS speed unavailable") : t("Bật GPS trong ⓘ", "Enable GPS in ⓘ");

  function applyCalibration() {
    const next = calibrateRoadMarker(referenceMeters, observation, performance.now());
    setCalibration(next);
    if (next && settings.current) settings.current.open = false;
  }

  return <section className="journey-camera-pane text-slate-100" aria-labelledby="road-camera-title" data-testid="journey-camera-pane" data-live-video={liveVideo}>
    <header className="journey-camera-header relative flex min-w-0 items-center gap-1.5">
      <h2 id="road-camera-title" className="relative min-w-0 flex-1 text-sm font-semibold leading-tight sm:text-base">
        <span className={nanoStatus ? 'sr-only' : undefined}>{t("Camera trước đường", "Road camera")}</span>
        {nanoStandby && <span role="status" aria-label="Đang chờ Hey Nano" title="Đang chờ Hey Nano"
          data-testid="nano-standby" className="absolute -left-2.5 top-1/2 size-1.5 -translate-y-1/2 rounded-full bg-emerald-300" />}
        {nanoStatus && <span role="status" aria-label={nanoStatus} title={nanoStatus} data-testid="nano-indicator"
          className="flex min-w-0 items-center gap-1 text-cyan-200">
          <NanoPet move={nanoStatus === 'Đang nghe câu hỏi' ? 'run' : 'wave'} />
          <span className="min-w-0 text-xs leading-tight sm:text-sm">{nanoStatus === 'Đang nghe câu hỏi' ? t('Nano · Đang nghe', 'Nano · Listening') :
            nanoStatus === 'Đang xử lý' ? t('Nano · Xử lý', 'Nano · Processing') :
            nanoStatus === 'Chờ micro' ? t('Nano · Chờ mic', 'Nano · Waiting') :
            t('Nano · Đang nói', 'Nano · Speaking')}</span>
        </span>}
      </h2>
      {!acceptedTerms && phase === 'idle' ? <TermsLink from="trip" /> : <button type="button" className={journeySecondary + ' shrink-0 min-h-11 px-2! py-1! text-xs sm:text-sm'}
        onClick={() => phase === 'idle' ? void start() : stop('')}>
        {phase === 'idle' ? (laptopCamera ? t("Bật webcam laptop", "Turn on laptop webcam") : t("Bật camera sau", "Turn on rear camera")) : phase === 'starting' ? t("Hủy mở camera", "Cancel camera startup") : t("Tắt camera", "Turn off camera")}
      </button>}
      {scanEnabled && phase === 'live' && <details className="journey-camera-calibration shrink-0" onToggle={event => {
        if (event.currentTarget.open) setCameraFormat(stream.current?.getVideoTracks()[0]?.getSettings() ?? null);
      }}>
        <summary aria-label={t("Thông tin camera", "Camera information")}
          className="grid h-11 w-9 cursor-pointer list-none place-items-center rounded-xl border border-white/15 text-cyan-200 focus-visible:outline-2 focus-visible:outline-cyan-200">
          <SlidersHorizontal aria-hidden="true" className="h-4 w-4" />
        </summary>
        <div className="journey-camera-settings rounded-xl border border-cyan-300/25 bg-slate-950/95 p-3 text-xs text-slate-200 shadow-xl">
          {memoryUser && !laptopCamera && <RoadMemory onStatus={setMemoryStatus} tripId={memoryTrip} key={memoryUser} uid={memoryUser} motion={motion} video={video} frame={detectedFrame} />}
          <p className="font-semibold">{t("Thông số luồng camera", "Camera stream format")}</p>
          <p className="mt-2" data-testid="camera-track-format">
            {cameraFormat?.width && cameraFormat.height ? cameraFormat.width + ' × ' + cameraFormat.height : t("Độ phân giải chưa báo", "Resolution unavailable")}
            {' · '}{cameraFormat?.frameRate ? measurementFormat.format(cameraFormat.frameRate) + ' FPS' : t("FPS chưa báo", "Frame rate unavailable")}
          </p>
          <p className="mt-2" data-testid="road-range-profile-status">{calibrationMessage}</p>
          {preset && !profile && <div className="mt-2 space-y-1 rounded-lg border border-cyan-200/15 p-2" data-testid="road-mount-preset">
            <p className="font-semibold">{preset.type === 'motorbike'
              ? t('Xe máy · Giữa tay lái', 'Motorbike · Handlebar center')
              : t('Ô tô · Giữa kính lái hoặc táp lô', 'Car · Windshield or dashboard center')}</p>
            <p>{t('Cao', 'Height')} {mountFormat.format(preset.cameraHeight)} m · {t('Tới đầu xe', 'To vehicle front')} {mountFormat.format(preset.frontOffset)} m</p>
          <p>{t('Khung đỏ nét đứt và bíp thử khi đang áp sát gần. Hiệu chỉnh thực để dùng ngưỡng 50/100 m.', 'Dashed red frames and trial tones indicate close approach. Survey the camera for the 50/100 m thresholds.')}</p>
          </div>}
          <p className="mt-2 font-medium text-cyan-100" data-testid="road-ttc-readiness" data-state={readiness}>{ttcMessage}</p>
          <p className="mt-2">{t('TTC ước tính thời gian tới tiếp xúc nếu vật thể tiếp tục áp sát. Chỉ số đang thử nghiệm.', 'TTC estimates time to contact if the object keeps closing in. This estimate is experimental.')}</p>
          {!compass.orientation && compass.permissionNeeded &&
            <button type="button" className={journeySecondary + ' mt-2'} onClick={() => void compass.enableCompass()}>{t('Bật cảm biến', 'Enable sensors')}</button>}
          <button type="button" className={journeySecondary + ' mt-2'} disabled={!calibrationAllowed}
            onClick={takeCalibrationPhoto}>
            {t('Hiệu chỉnh khoảng cách', 'Calibrate distance')}
          </button>
          {!calibrationAllowed &&
            <p className="mt-2">{t('Đỗ xe và chờ camera, cảm biến sẵn sàng để hiệu chỉnh.', 'Park and wait for the camera and sensors to set calibration.')}</p>}
          <p className="mt-2">{t("Nếu hình bị nhòe khi xe chạy, hãy dừng xe rồi siết giá đỡ và kiểm tra ống kính. Giá đỡ có giảm chấn giúp giảm rung truyền từ xe.", "If the picture blurs in motion, park before tightening the mount and checking the lens. A vibration-damping mount helps reduce vibration from the vehicle.")}</p>
        </div>
      </details>}
      {!scanEnabled && <details ref={settings} onToggle={event => { if (event.currentTarget.open) setShowVideo(true); }} className="journey-camera-calibration shrink-0">
        <summary aria-label={t("Hiệu chuẩn khoảng cách thử", "Calibrate test distance")} title={t("Hiệu chuẩn khoảng cách thử", "Calibrate test distance")}
          className="grid h-11 w-11 cursor-pointer list-none place-items-center rounded-xl border border-white/15 text-cyan-200 focus-visible:outline-2 focus-visible:outline-cyan-200">
          <SlidersHorizontal aria-hidden="true" className="h-5 w-5" />
        </summary>
        <div className="journey-camera-settings rounded-xl border border-cyan-300/25 bg-slate-950/95 p-3 text-sm shadow-xl">
          <label className="block font-semibold text-slate-200" htmlFor="road-camera-reference">{t("Khoảng cách đã đo (m)", "Measured distance (m)")}</label>
          <div className="mt-1 flex flex-wrap items-center gap-2">
            <input id="road-camera-reference" type="number" inputMode="decimal" min={ROAD_RANGE_MIN_METERS}
              max={ROAD_RANGE_MAX_METERS} step="any" value={reference}
              onChange={event => setReference(event.target.value)}
              className="min-h-11 w-24 rounded-lg border border-white/20 bg-slate-900 px-2" />
            <button type="button" className={journeySecondary} disabled={!hasMarker || !(referenceMeters >= ROAD_RANGE_MIN_METERS && referenceMeters <= ROAD_RANGE_MAX_METERS)}
              onClick={applyCalibration}>{t("Hiệu chuẩn", "Calibrate")}</button>
          </div>
          <p className="mt-2 text-xs text-slate-300">{t("Khi xe đỗ, đặt mốc QR hướng về camera và đo khoảng cách 0,5–5 m. Dùng cùng tấm mốc và giữ nguyên mức zoom.", "While parked, aim the marker at the camera and measure 0.5–5 m. Keep the same marker and zoom level.")}</p>
          <a href={qrUrl} download="novaway-moc-do.gif" className="inline-flex min-h-11 items-center text-cyan-200 underline">{t("Tải mốc QR NovaWay", "Download NovaWay QR marker")}</a>
        </div>
      </details>}
    </header>
    {setup && <RoadCalibrationDialog input={setup} video={video} defaults={preset ?? undefined}
      knownVehicleWidth={vehicle?.road_profile?.geometry_confirmed && vehicle.road_profile.width_mm ? vehicle.road_profile.width_mm / 1000 : undefined}
      onClose={() => setSetup(null)} onRetake={takeCalibrationPhoto} onSave={result => {
        if ((speed?.kmh ?? 0) > 1) return 'moving';
        if (!calibrationKey || !profileCalibration(result, capture, compass.orientation, compass.screenAngle, Date.now())) return 'capture-changed';
        if (!saveLocalRoadRange(calibrationKey, result)) return 'storage';
        setSavedRange({ key: calibrationKey, profile: result });
        setSetup(null);
        return 'saved';
      }} />}

    <div className="journey-camera-content" data-scene={showScene || liveVideo}>
      <div className="flex min-h-0 min-w-0 flex-col">
        {phase === 'live' && canShowScene && <div className="flex min-h-9 flex-wrap items-center gap-1 border-b border-cyan-200/15 bg-slate-950 px-2 py-0.5 sm:flex-nowrap">
          {scanning && <p className="min-w-0 flex-1 text-xs leading-tight text-cyan-100"
            role="status" data-testid="road-scan-status" data-state={scan.status}>{scanLabel}</p>}
          <div className="ml-auto flex flex-wrap justify-end gap-1">
            {phone && liveVideo && <button type="button" className={cameraViewButton}
              onClick={() => setFullFrame(value => !value)}>{fullFrame ? t("Lấp khung", "Fill frame") : t("Đủ khung", "Fit frame")}</button>}
            {scanEnabled && <button type="button" aria-pressed={scanning} className={cameraViewButton}
              onClick={() => setScanning(active => !active)}>{scanning ? t("Tạm dừng quét", "Pause scanning") : t("Quét tiếp", "Resume scanning")}</button>}
            <button type="button" className={cameraViewButton}
              onClick={() => setShowVideo(current => !current)}>{showScene ? 'Video' : t("Sơ đồ", "Diagram")}</button>
          </div>
        </div>}
        <div ref={videoStage} className="relative grid min-h-0 min-w-0 flex-1 place-items-center overflow-hidden bg-black">
          <video ref={video} muted playsInline aria-hidden={showScene} aria-label={laptopCamera ? "Hình ảnh webcam laptop" : "Hình ảnh camera sau"}
            className={'absolute inset-0 h-full w-full ' + (cropVideo ? 'object-cover object-center ' : 'object-contain ') + (phase === 'live' ? '' : 'invisible')} />
          {phase === 'live' ? (!showScene && !scanEnabled && <span aria-hidden="true" className="pointer-events-none relative h-1/3 w-1/3 rounded-lg border border-cyan-200/60" />)
            : <div className="relative flex flex-col items-center gap-1 p-2 text-center text-xs text-slate-300">
                <Camera aria-hidden="true" className="h-6 w-6 text-cyan-200/70" />
                <p role="status">{notice || (phase === 'starting' ? (laptopCamera ? t("Đang mở webcam…", "Starting webcam…") : t("Đang mở camera sau…", "Starting rear camera…")) : t("Camera đang tắt", "Camera is off"))}</p>
              </div>}
          {!showScene && detectedFrame && <svg
            className="pointer-events-none absolute inset-0 h-full w-full" aria-hidden="true"
            viewBox={'0 0 ' + detectedFrame.width + ' ' + detectedFrame.height}
            preserveAspectRatio={cropVideo ? 'xMidYMid slice' : 'xMidYMid meet'}
            data-testid="road-scan-overlay" data-object-count={visible.length}>
            {visible.map(({ object, group, estimate, band, trialBand }, index) => {
              const { label, x, y, width, height } = object;
              const target = !!forwardCue && forwardTarget === object;
              const metrics = estimate ? (estimatedMount ? t('Cam thử ≈ ', 'Trial cam ≈ ') : 'Cam ≈ ') + measurementFormat.format(estimate.cameraMeters) + ' m' : '';
              const contact = target ? (estimatedMount ? t('TTC thử ≈ ', 'Trial TTC ≈ ') : 'TTC ≈ ') + measurementFormat.format(forwardCue.seconds) + ' s' : group !== 'vehicles' ? 'TTC —' :
                ({ calibration: 'TTC · Cam', vehicle: 'TTC · Xe', camera: 'TTC · Cam', gps: 'TTC · GPS',
                  slow: 'TTC · <5 km/h', heading: t('TTC · Hướng', 'TTC · Heading'), target: t('TTC · Chờ xe', 'TTC · No track'),
                  tracking: t('TTC · Đang đo', 'TTC · Tracking'), closing: t('TTC · Chờ áp sát', 'TTC · No trend'),
                  ready: 'TTC —' })[readiness];
              const displayBand = band ?? trialBand;
              const borderColor = displayBand === 'red' ? '#ff515d' : displayBand === 'yellow' ? '#ffdc4e' : roadGroups[group].color;
              const badgeWidth = contact.length * scanFontSize * .54 + 12;
              const badgeX = Math.max(cropInsetX + 4, Math.min(x + width - badgeWidth, detectedFrame.width - cropInsetX - badgeWidth - 4));
              const badgeY = Math.max(cropInsetY + 4, Math.min(y + 3, detectedFrame.height - cropInsetY - scanFontSize * 1.4 - 4));
              const drawBadge = group !== 'signs' && (target || index < 3) &&
                x + width > cropInsetX && x < detectedFrame.width - cropInsetX && y + height > cropInsetY && y < detectedFrame.height - cropInsetY;
              if (drawBadge) overlayLabels.push({ x: badgeX, y: badgeY, width: badgeWidth, height: scanFontSize * 1.4 });
              const placement = group !== 'signs' && placeRoadLabel(object, detectedFrame, scanFontSize, label, metrics, overlayLabels, cropInsetX, cropInsetY);
              const labelX = placement ? placement.x + placement.width / 2 : 0;
              return <g key={index} data-testid={target ? 'road-forward-target' : undefined} data-road-band={band ?? 'none'}
                data-road-trial-band={trialBand ?? 'none'} data-ttc-source={target ? (forward?.contact ? 'ground' : 'optical') : undefined}>
                <rect x={x} y={y} width={width} height={height} rx={4}
                  fill="none" stroke={borderColor} strokeWidth={displayBand ? 3 : 2} strokeDasharray={trialBand ? '8 5' : undefined} vectorEffect="non-scaling-stroke" />
                {placement && <>
                  <rect {...placement} rx={5} fill="#07121d" fillOpacity={.92} />
                  <text x={labelX} y={placement.y + scanFontSize} textAnchor="middle"
                    fill="#f5fdff" fontWeight={700} fontSize={scanFontSize}>
                    {label}
                    {metrics && <tspan x={labelX} dy="1.15em">{metrics}</tspan>}
                  </text>
                </>}
                {drawBadge && <g aria-hidden="true">
                  <rect x={badgeX} y={badgeY} width={badgeWidth} height={scanFontSize * 1.4} rx={4}
                    fill="#07121d" fillOpacity={.96} stroke={target ? borderColor : '#63758a'} strokeWidth={1} vectorEffect="non-scaling-stroke" />
                  <text x={badgeX + badgeWidth / 2} y={badgeY + scanFontSize} textAnchor="middle"
                    fill={target ? borderColor : '#e2ebf6'} fontSize={scanFontSize * .87} fontWeight={700} data-testid="road-ttc-badge">{contact}</text>
                </g>}
              </g>;
            })}
          </svg>}
          {liveVideo && memoryStatus && <span role="status" className="pointer-events-none absolute bottom-10 left-1 z-10 max-w-[95%] rounded bg-slate-950/90 px-2 py-1 text-xs text-cyan-100">{memoryStatus}</span>}
          {liveVideo && cameraSign && <p className="road-preview-sign" data-testid="road-camera-sign">Camera · {cameraSign}</p>}
          {liveVideo && <div className="road-preview-info">
            <span aria-label={t("Tốc độ hành trình", "Trip speed")} data-testid="road-camera-speed">{speedText} km/h</span>
            <span className="text-slate-300">{speedSource}</span>
            {estimatedMount && <span data-testid="road-mount-estimated" className="text-amber-200">{t('Ước tính mặc định', 'Default estimate')}</span>}
            {!compass.orientation && compass.permissionNeeded &&
              <button type="button" onClick={() => void compass.enableCompass()}>{t("Bật cảm biến", "Enable sensors")}</button>}
          </div>}
          {(departure || (showScene && forwardCue)) && <p data-testid="road-approach-preview" role="status"
            className="pointer-events-none absolute right-1 top-1 z-10 max-w-[75%] rounded-lg border border-amber-300/70 bg-slate-950/95 px-2 py-1 text-xs font-semibold text-amber-100">
            {departure ? t('Xe phía trước di chuyển', 'Vehicle ahead is moving')
              : (estimatedMount ? t('TTC thử ≈ ', 'Trial TTC ≈ ') : 'TTC ≈ ') + measurementFormat.format(forwardCue!.seconds) + ' s'}
          </p>}
          {showScene && <RoadScanScene speed={speedText} speedSource={speedSource} vehicle={vehicle} frame={detectedFrame}
            ground={liveGround} heading={heading}
            compassPermission={compass.permissionNeeded} onCompass={() => void compass.enableCompass()}
            compassNotice={compass.permissionNotice} />}
        </div>
      </div>
      {!showScene && !liveVideo && <dl className="journey-camera-telemetry grid min-w-0 grid-cols-2 divide-x divide-white/10 border-t border-white/10 bg-slate-900">
        <div className="min-w-0 px-2 py-1.5 sm:px-3">
          <dt className="text-[11px] font-medium text-slate-300">{t("Tốc độ", "Speed")}</dt>
          <dd aria-label={t("Tốc độ hành trình", "Trip speed")} data-testid="road-camera-speed" className="text-base font-semibold leading-tight tabular-nums">{speedText} km/h</dd>
          <dd className="text-[10px] leading-tight text-slate-400">{speedSource}</dd>
        </div>
        <div className="min-w-0 px-2 py-1.5 sm:px-3">
          <dt className="text-[11px] font-medium text-slate-300">{t("Khoảng cách thử", "Test distance")}</dt>
          <dd data-testid="road-camera-range" className="text-base font-semibold leading-tight tabular-nums">{distance === null ? '—' : '≈ ' + measurementFormat.format(distance)} m</dd>
          <dd role="status" className="text-[10px] leading-tight text-slate-400">{rangeStatus}</dd>
        </div>
      </dl>}
    </div>
  </section>;
}
