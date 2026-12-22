import {RoadPins} from '@/components/journey/RoadMemory';
import { useLocale } from '@/contexts/locale';
import { Gauge, MapPin, WifiOff, Maximize2, Minimize2, PictureInPicture2 } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link, useSearchParams } from 'react-router-dom';
import { TripMap } from '@/components/map/TripMap';
import { useJourney } from '@/contexts/journeyContext';
import { observeJourneyClock } from '@/services/journeyVisibility';
import { JourneyPreflight } from './JourneyPreflight';
import { EndTripControl } from './EndTripControl';
import { DeviceMotionPanel, type MotionView } from './DeviceMotionPanel';
import { playJourneyWelcome, prepareJourneyAudio } from '@/services/journeyAudio';
import { TripGpsPanel } from './TripGpsPanel';
import { useAuth } from '@/contexts/AuthContext';
import { readJourneySetup } from '@/services/journeySetup';
import { LOCATION_SETTINGS_HELP } from '@/services/devicePermissions';
import { journeySecondary } from '@/components/JourneyCard';
import type { LocalStartedTrip } from '@/services/localTripStart';
import type { DeviceFix } from '@/services/deviceLocation';
import { useJourneyNavigation } from '@/services/useJourneyNavigation';
import { preferredNavigationFix } from '@/services/journeyNavigation';
import { hereSpeedAtRoutePosition, measureHereSpeedRoute } from '@/services/hereRouteSpeed';
import { JourneyNavigation } from '@/components/journey/JourneyNavigation';
import { JourneyInformation, JourneyMapDisclosure } from '@/components/journey/JourneyInformation';
import { navigationSummary } from '@/services/navigationPresentation';
import { useJourneyVoice } from '@/services/useJourneyVoice';
import { journeyTerrainVoiceSource } from '@/services/journeyVoice';
import { RoadCameraPanel } from '@/components/journey/RoadCameraPanel';
import { roadSpeed } from '@/services/roadCamera';
import { JourneyVoiceControl } from '@/components/journey/JourneyVoiceControl';
import { DrivingAssistantPanel } from '@/components/journey/DrivingAssistantPanel';
import { nanoLabel, useNano } from '@/services/useNano';
import { drivingContext, respondToDriver, type DrivingIntent, type LoadedJourneyVehicle } from '@/services/drivingAssistant';
import { getJourneyVehiclePhoto } from '@/services/vehiclesService';
import { useJourneySafety, useTerrainDemo } from '@/services/useJourneySafety';
import { JourneySafetyCard, JourneySafetyDetails, JourneySpeedLimit, JourneyTerrainDemo } from '@/components/journey/JourneySafety';

const EMPTY_ROUTE: [] = [];

// R5-9 — connectionStatus values that mean the position on screen may be
// stale, worth telling the user about rather than looking like a live feed.
const STALE_CONNECTION_LABEL: Record<string, string> = {
  disconnected: 'Mất kết nối trực tiếp — đang thử kết nối lại...',
  error: 'Không kết nối được máy chủ — đang thử lại...',
  rejected: 'Phiên kết nối trực tiếp không còn hiệu lực. Hãy đăng nhập lại để kết nối.',
};

export default function LiveMapPage({ compact = false, onExpand, onFloat, onCollapse, pipSupported = false, floatError = '' }: {
  compact?: boolean; onExpand?: () => void; onFloat?: () => void; onCollapse?: () => void; pipSupported?: boolean; floatError?: string;
}) {
  const { t } = useLocale();
  const { live } = useJourney();
  const { trip, position, speedKmh, positionMeasuredAt, trail, connectionStatus, lookup, refresh, confirmEnded } = live;
  const [clockNow, setClockNow] = useState(Date.now());
  const [locatingDevice, setLocatingDevice] = useState(false);
  const tripId = trip?.id;
  const [cameraReset, setCameraReset] = useState(0);
  const [guidanceDock, setGuidanceDock] = useState<HTMLDivElement | null>(null);
  // Move one map canvas between the journey and the planner without restarting it.
  const [mapHost] = useState(() => {
    const host = document.createElement('div');
    host.className = 'absolute inset-0';
    return host;
  });
  const liveMapSlot = useRef<HTMLDivElement>(null);
  const previewMapSlot = useRef<HTMLDivElement>(null);
  const attachLiveMap = useCallback((slot: HTMLDivElement | null) => {
    liveMapSlot.current = slot;
    if (slot && !previewMapSlot.current) slot.appendChild(mapHost);
  }, [mapHost]);
  const attachPreviewMap = useCallback((slot: HTMLDivElement | null) => {
    previewMapSlot.current = slot;
    (slot ?? liveMapSlot.current)?.appendChild(mapHost);
  }, [mapHost]);
  useEffect(() => { if (tripId) return observeJourneyClock(() => setClockNow(Date.now())); }, [tripId]);
  const [params, setParams] = useSearchParams();
  const { user } = useAuth();
  const setup = useMemo(() => user ? readJourneySetup(user.id) : null, [user]);
  const [preparing, setPreparing] = useState(() => params.get('start') === '1');
  const [browseMap, setBrowseMap] = useState(false);
  const [endedMessage, setEndedMessage] = useState<string | null>(null);
  const [deviceMotion, setDeviceMotion] = useState<MotionView>({ sample: null, follow: false });
  const [mapFix, setMapFix] = useState<DeviceFix | null>(null), [locateVersion, setLocateVersion] = useState(0);
  const [locationError, setLocationError] = useState('');
  const requestLocation = useCallback(() => { setLocationError(''); setLocateVersion(v => v + 1); }, []);
  const receiveLocation = useCallback((fix: DeviceFix | null, error?: string) => {
    if (fix) setMapFix(current => !current || fix.timestamp >= current.timestamp ? fix : current);
    if (error === LOCATION_SETTINGS_HELP) setMapFix(null);
    setLocationError(error ?? '');
  }, []);
  const [navigationResumeVersion, setNavigationResumeVersion] = useState(0);
  const navFix = preferredNavigationFix(deviceMotion.sample?.fix ?? null, mapFix, Math.max(clockNow, Date.now()));
  const navigation = useJourneyNavigation(tripId, navFix, deviceMotion.sample, clockNow, { locating: locatingDevice, error: locationError, locate: requestLocation });
  const safety=useJourneySafety(tripId,navigation,clockNow);
  const speedRoute = useMemo(() => measureHereSpeedRoute(navigation.route), [navigation.route]);
  const hereSpeed = navigation.guiding && !safety.result.conflict
    ? hereSpeedAtRoutePosition(speedRoute, navigation.progress, deviceMotion.sample, Math.max(clockNow, Date.now()))
    : null;
  const terrainDemo = useTerrainDemo(user?.id ?? '', tripId, !compact, navigation, deviceMotion.sample, clockNow);
  const voice = useJourneyVoice(user?.id ?? '', tripId, navigation, journeyTerrainVoiceSource,safety,deviceMotion.sample,terrainDemo.view.cue);
  const vehicleId = trip?.vehicle_id, userId = user?.id;
  const vehicleOwner = useMemo(() => ({ tripId, vehicleId, userId }), [tripId, vehicleId, userId]);
  const [journeyVehicle, setJourneyVehicle] = useState<(LoadedJourneyVehicle & { owner: typeof vehicleOwner }) | null>(null);
  const loadedVehicle = journeyVehicle?.owner === vehicleOwner ? journeyVehicle : null;
  useEffect(() => {
    if (!tripId || !vehicleId || !userId || compact || loadedVehicle) return;
    const request = new AbortController();
    void getJourneyVehiclePhoto(vehicleId, request.signal).then(value => {
      if (!request.signal.aborted) setJourneyVehicle({ owner: vehicleOwner, value, observedAt: Date.now() });
    }).catch(() => {});
    return () => request.abort();
  }, [vehicleOwner, loadedVehicle, tripId, vehicleId, userId, compact]);
  const assistantScope = useMemo(() => ({ vehicleOwner, route: navigation.route, cameraReset, observedAt: Date.now() }),
    [vehicleOwner, navigation.route, cameraReset]);
  const [informationOpen, setInformationOpen] = useState(false);
  const alternateRoutes = useMemo(() => navigation.plan?.routes.filter((_, i) => i !== navigation.selected).map(r => r.polyline) ?? [], [navigation.plan, navigation.selected]);
  useEffect(() => { setMapFix(null); }, [tripId]);
  const [followDevice, setFollowDevice] = useState(true);
  const [startMessage, setStartMessage] = useState('');
  const [journeyLocked, setJourneyLocked] = useState(false);
  const [gpsPauseVersion, setGpsPauseVersion] = useState(0);
  const gpsStop = useRef<(() => void) | null>(null);
  const gpsControls = useRef<HTMLDetailsElement>(null);
  const information = useRef<HTMLDetailsElement>(null);
  const openInformation = () => { if (information.current) information.current.open = true; };
  const greeting = useRef<AbortController | null>(null), greeted = useRef(new Set<string>());
  const welcomePending = useRef(false);
  const audio = useRef<ReturnType<typeof prepareJourneyAudio>>(null);
  useEffect(() => () => { greeting.current?.abort(); audio.current?.close(); }, []);
  useEffect(() => { if (trip) setBrowseMap(true); }, [trip]);
  useEffect(() => { if (params.get('start') === '1') setPreparing(true); }, [params]);

  const leavePreparation = () => {
    setPreparing(false);
    if (params.has('start')) {
      const next = new URLSearchParams(params);
      next.delete('start');
      setParams(next, { replace: true });
    }
  };
  function started(result: LocalStartedTrip) {
    setJourneyLocked(false); leavePreparation(); setBrowseMap(true); refresh();
    if (result.status !== 'active') { setStartMessage('Yêu cầu này đã kết thúc; không bắt đầu chuyến mới.'); return; }
    setGpsPauseVersion(0); setFollowDevice(true);
    setStartMessage('Máy chủ xác nhận bắt đầu chuyến đi.');
    if (greeted.current.has(result.id)) return;
    greeted.current.add(result.id);
    greeting.current?.abort();
    const controller = new AbortController();
    greeting.current = controller;
    welcomePending.current = true;
    voice.interruptAssistantInput();
    const releaseVoice = voice.holdWelcome();
    // QA uses the existing ended-aware fallback; the prepared buffer promise resolves at source.start().
    const welcome = releaseVoice ? playJourneyWelcome(controller.signal) : audio.current?.play(controller.signal) ?? playJourneyWelcome(controller.signal);
    void welcome.catch(() => {}).finally(() => {
      if (greeting.current === controller) welcomePending.current = false;
      releaseVoice?.();
    });
  }

  function askAssistant(intent: DrivingIntent) {
    return respondToDriver(intent, drivingContext({
      nav: navigation, routeObservedAt: assistantScope.observedAt, sample: deviceMotion.sample, vehicle: loadedVehicle,
      hereSpeed, safety, now: Date.now(),
    }));
  }

  const nano = useNano(user?.id && tripId && !compact && !journeyLocked ? user.id + ':' + tripId : null,
    assistantScope, voice, askAssistant, () => welcomePending.current || !!audio.current?.isPlaying());

  if (!compact && preparing && (!trip || journeyLocked) && (lookup === 'ready' || journeyLocked)) {
    return <div data-testid="journey-preflight-scroll" className="absolute inset-0 overflow-y-auto overscroll-contain pt-[calc(max(12px,env(safe-area-inset-top))+3rem)] pb-[max(12px,env(safe-area-inset-bottom))]">
      <JourneyPreflight setup={setup} onIdentityLock={setJourneyLocked} onCancel={leavePreparation}
        onPrepareAudio={() => { audio.current?.close(); audio.current = prepareJourneyAudio(); }} onStarted={started} />
    </div>;
  }
  if (!trip && !browseMap && !endedMessage) {
    return (
      <div className="flex min-h-full w-full min-w-0 items-center justify-center rounded-xl border border-cyan-400/20 bg-slate-900/60 p-6 [overflow-wrap:anywhere]">
        <div className="flex min-w-0 max-w-md flex-col items-center gap-3 text-center">
          <MapPin aria-hidden="true" className="h-8 w-8 shrink-0 text-slate-500" />
          <h1 className="text-xl font-semibold text-white">{t("Chuyến đi", "Journey")}</h1>
          <p role="status" className="text-lg font-semibold text-white">{lookup === 'loading' ? 'Đang kiểm tra chuyến đi…' : lookup === 'error' ? 'Chưa kiểm tra được trạng thái chuyến đi' : 'Chưa có chuyến đi nào đang diễn ra'}</p>
          <p className="text-sm text-slate-400">
            Chọn phương tiện và đối chiếu khuôn mặt đã đăng ký trước khi bắt đầu.
          </p>
          {lookup === 'error' && <button type="button" onClick={refresh} className="min-h-11 rounded-xl border border-sky-300/50 px-4 py-2 text-sky-100 focus-visible:outline-2 focus-visible:outline-white">Thử lại trạng thái chuyến</button>}
          <button type="button" disabled={lookup !== 'ready'} onClick={() => setPreparing(true)} className="min-h-11 rounded-xl bg-sky-500 px-5 py-3 font-semibold text-slate-950 hover:bg-sky-400 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white disabled:opacity-50">
            Bắt đầu
          </button>
          <button type="button" onClick={() => setBrowseMap(true)} className={journeySecondary}>Xem bản đồ</button>
        </div>
      </div>
    );
  }

  const staleLabel = STALE_CONNECTION_LABEL[connectionStatus];
  const speedClock = Math.max(clockNow, Date.now());
  const freshDevice = deviceMotion.sample && speedClock - deviceMotion.sample.fix.timestamp <= 15000 ? deviceMotion.sample : null;
  const freshVehicle = positionMeasuredAt !== null && speedClock - positionMeasuredAt <= 15000 && positionMeasuredAt <= speedClock + 1000;
  const displayedSpeed = freshDevice?.speedKmh ?? (position ? speedKmh : null);
  const speedSource = freshDevice?.speedKmh != null ? 'Thiết bị' : position ? 'Phương tiện' : 'Chưa có tốc độ';
  const splitCockpit = !!trip && !compact;
  const cameraSpeed = roadSpeed(freshDevice, speedClock) ??
    (position && freshVehicle && connectionStatus === 'connected' && speedKmh != null &&
      Number.isFinite(speedKmh) && speedKmh >= 0 ? { kmh: speedKmh, source: 'vehicle' as const } : null);

  return (
    <div data-testid={compact ? 'compact-journey' : 'immersive-journey'} data-guiding={navigation.guiding}
      className={'absolute inset-0 min-h-0 min-w-0 overflow-hidden bg-slate-950 ' + (compact ? 'journey-map-compact' : splitCockpit ? 'journey-road-split' : '')}>
      <h1 className="sr-only">{t("Chuyến đi", "Journey")}</h1>
      {startMessage && <p role="status" aria-label="Xác nhận chuyến đi" className="sr-only">{startMessage}</p>}
      {splitCockpit && <RoadCameraPanel memoryTrip={trip.id} memoryUser={journeyLocked ? undefined : user?.id} key={'road-camera:' + trip.id + ':' + cameraReset}
        speed={cameraSpeed} vehicleId={trip.vehicle_id} vehicle={loadedVehicle?.value ?? null} motion={freshDevice}
        now={clockNow} onWarning={voice.updateCameraWarning} activateTone={voice.activateCameraTone}
        nanoStandby={nano.phase === 'standby'}
        nanoStatus={nano.phase === 'speaking' || nano.phase === 'question' || nano.phase === 'waiting' || nano.phase === 'decoding' ? nanoLabel[nano.phase] : undefined} />}
      {splitCockpit && <div className="journey-guidance-dock" ref={setGuidanceDock} />}
      <div className="journey-map-surface relative h-full min-h-0 min-w-0" data-testid="journey-map-pane">
      {compact && <header className="absolute inset-x-0 top-0 z-20 flex h-11 items-center border-b border-white/10 bg-slate-950 px-2 text-xs">
        <span className={'mr-2 h-2 w-2 shrink-0 rounded-full ' + (connectionStatus === 'connected' ? 'bg-emerald-300' : 'bg-amber-300')} aria-hidden="true" />
        <span className="min-w-0 flex-1 truncate font-semibold" title={navigationSummary(navigation)}>{navigationSummary(navigation) || t("Chuyến đi đang diễn ra", "Trip in progress")}</span>
        {pipSupported && <button type="button" aria-label={t("Bản đồ nổi trên ứng dụng khác", "Floating map window")} title={t("Bản đồ nổi trên ứng dụng khác", "Floating map window")} onClick={onFloat} className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-cyan-200 focus-visible:outline-2 focus-visible:outline-cyan-200"><PictureInPicture2 aria-hidden="true" className="h-5 w-5" /></button>}
        <button type="button" aria-label={t("Mở bản đồ chuyến đi", "Open trip map")} title={t("Mở bản đồ chuyến đi", "Open trip map")} onClick={onExpand} className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-cyan-200 focus-visible:outline-2 focus-visible:outline-cyan-200"><Maximize2 aria-hidden="true" className="h-5 w-5" /></button>
        {onCollapse && <button type="button" aria-label={t("Thu gọn bản đồ chuyến đi", "Minimize trip map")} onClick={onCollapse} className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-slate-300 focus-visible:outline-2 focus-visible:outline-cyan-200"><Minimize2 aria-hidden="true" className="h-5 w-5" /></button>}
      </header>}
      <div ref={attachLiveMap} data-testid="journey-canvas-host" className={'absolute ' + (compact ? 'inset-x-0 top-11 bottom-11' : 'inset-0')} />
      {createPortal(<TripMap compact={compact} previewOpen={navigation.open && navigation.available} route={navigation.route?.polyline ?? EMPTY_ROUTE} alternativeRoutes={alternateRoutes} progressMeters={navigation.guiding ? navigation.progress.meters : undefined}
        pickingDestination={navigation.picking} onDestinationPick={p => navigation.choose({ id: 'map-point', label: t("Điểm đã chọn trên bản đồ", "Selected point on the map"), position: { lat: p[0], lng: p[1] } })}
        destination={navigation.destination ? [navigation.destination.position.lat, navigation.destination.position.lng] : null} locateVersion={locateVersion} onLocationChange={receiveLocation} onLocatingChange={setLocatingDevice}
        autoLocate={!compact && !!trip && !setup?.share && !mapFix} position={trip ? position : null} trail={trip ? trail : []}
        externalDeviceFix={deviceMotion.sample?.fix ?? null} deviceTrail={deviceMotion.sample?.trail ?? []}
        followDevice={deviceMotion.follow} onDevicePan={() => setFollowDevice(false)} onDeviceRecenter={() => setFollowDevice(true)}>
          {trip && user && !journeyLocked && !compact && <RoadPins key={user.id+trip.id} uid={user.id} tripId={trip.id} motion={freshDevice} />}
        </TripMap>, mapHost)}
      {trip && !navigation.guiding && <div data-journey-full data-journey-overlay-control className="journey-voice-launcher absolute left-[max(12px,env(safe-area-inset-left))] top-[190px] z-20"><JourneyVoiceControl voice={voice} /></div>}
      {trip && <JourneyTerrainDemo state={terrainDemo.view} />}
      {trip && <JourneyNavigation key={trip.id} nav={navigation} fix={navFix} now={clockNow} voice={voice} guidanceDock={guidanceDock} attachPreviewMap={attachPreviewMap}
        upcomingSign={<JourneySafetyCard result={safety.result} hereSpeed={hereSpeed} onOpen={openInformation}/>} locating={locatingDevice} onLocate={requestLocation} onTrack={() => {
        setNavigationResumeVersion(v => v + 1);
          if (gpsControls.current) {
            gpsControls.current.open = true;
            gpsControls.current.querySelector('summary')?.focus();
          }
      }} />}
      {compact && <footer className="absolute inset-x-0 bottom-0 z-20 flex h-11 items-center justify-between gap-2 border-t border-white/10 bg-slate-950 px-3 text-xs text-slate-300">
        <span className="min-w-0 truncate">{freshDevice ? 'Thiết bị · ±' + Math.ceil(freshDevice.fix.accuracy) + ' m' : position ? (freshVehicle && connectionStatus === 'connected' ? 'Vị trí phương tiện' : 'Vị trí phương tiện đã cũ') : 'Chờ vị trí phương tiện'}</span>
        <span className="shrink-0 font-semibold text-cyan-200">{displayedSpeed == null || (!freshDevice && (!freshVehicle || connectionStatus !== 'connected')) ? '—' : displayedSpeed.toFixed(0)} km/h</span>
      </footer>}
      <JourneyInformation details={information} compact={compact} attention={!!staleLabel || lookup === 'error'} onOpenChange={setInformationOpen}>
          <div className="space-y-2 p-4">
            <h2 className="font-semibold text-white">{trip ? t("Chuyến đi đang diễn ra", "Trip in progress") : 'Xem bản đồ'}</h2>
            {trip && !staleLabel && <p role="status" aria-label="Kết nối chuyến đi" className="text-slate-300">{connectionStatus === 'connected' ? 'Đã kết nối trực tiếp với máy chủ.' : 'Đang kết nối trực tiếp với máy chủ…'}</p>}
            {!trip && !endedMessage && <button type="button" onClick={() => setPreparing(true)} disabled={lookup !== 'ready'} className={journeySecondary}>Bắt đầu</button>}
            {staleLabel && <p className="flex gap-2 text-amber-200"><WifiOff aria-hidden="true" className="h-4 w-4 shrink-0" />{staleLabel}</p>}
            {lookup === 'error' && <div role="alert">
              <p>Chưa kiểm tra được trạng thái chuyến đi. Dữ liệu đang hiển thị có thể chưa mới nhất.</p>
              <button type="button" onClick={refresh} className={journeySecondary}>Thử lại trạng thái chuyến</button>
            </div>}
          </div>
          {!trip && <DeviceMotionPanel onChange={setDeviceMotion} follow={followDevice} onFollowChange={setFollowDevice} />}
          {trip && <div className="space-y-3 p-4">
            {informationOpen && !compact && <DrivingAssistantPanel scope={assistantScope} now={clockNow} voice={voice} nano={nano}
              ask={askAssistant} welcomePlaying={() => welcomePending.current || !!audio.current?.isPlaying()} />}
            <JourneySafetyDetails result={safety.result} hereSpeed={hereSpeed}/>
            <JourneyVoiceControl voice={voice} expanded />
            {!position && <p>{t("Chưa nhận được vị trí phương tiện. Bạn vẫn có thể kết thúc chuyến đi.", "Vehicle location unavailable. You can still end the trip.")}</p>}
            <button type="button" onClick={onFloat} disabled={!pipSupported || journeyLocked} className={journeySecondary}>{t("Bản đồ nổi trên ứng dụng khác", "Floating map window")}</button>
            <p className="text-xs text-slate-400">{pipSupported ? 'Mở cửa sổ nổi trước khi chuyển ứng dụng.' : 'Trình duyệt này chưa hỗ trợ cửa sổ nổi qua ứng dụng khác. Bản đồ vẫn tự thu nhỏ khi đổi menu NovaWay.'}</p>
            {floatError && <p role="alert" className="text-amber-200">{floatError}</p>}
          </div>}
      </JourneyInformation>
      {trip && <JourneyMapDisclosure details={gpsControls} compact={compact} kind="gps" summary="GPS">
        <TripGpsPanel key={'gps:' + trip.id} trip={trip} autoStart allowSharing={setup?.share === true} pauseVersion={gpsPauseVersion} stopControl={gpsStop} onChange={setDeviceMotion} follow={followDevice} trackForNavigation={navigation.guiding} navigationResumeVersion={navigationResumeVersion} />
      </JourneyMapDisclosure>}
      {!splitCockpit && <div data-journey-full aria-label={t("Tốc độ hành trình", "Trip speed")} className="journey-speed-display pointer-events-none absolute bottom-[calc(max(28px,env(safe-area-inset-bottom))+8px)] left-[max(12px,env(safe-area-inset-left))] z-20 w-[56px] rounded-2xl border border-white/15 bg-slate-950/90 px-[4px] py-[8px] text-center text-white shadow-lg backdrop-blur-md sm:w-[112px] sm:px-[12px]">
        <Gauge aria-hidden="true" className="mx-auto mb-[4px] h-[16px] w-[16px] text-cyan-300" />
        <p className="tabular-nums flex flex-col font-semibold"><span className="text-[20px] leading-none sm:text-[32px]">{displayedSpeed == null ? '—' : displayedSpeed.toFixed(0)}</span><span className="text-[10px] font-normal text-slate-300"> km/h</span></p>
        <p className="hidden text-[10px] text-slate-400 sm:block">{speedSource}</p>
        {trip && <JourneySpeedLimit result={safety.result} hereSpeed={hereSpeed}/>}
      </div>}
      {splitCockpit && <JourneySpeedLimit result={safety.result} hereSpeed={hereSpeed} standaloneClass="journey-speed-display pointer-events-none absolute bottom-[calc(max(28px,env(safe-area-inset-bottom))+8px)] left-[max(12px,env(safe-area-inset-left))] z-20 w-[56px] rounded-2xl border border-white/15 bg-slate-950/90 px-[4px] py-[8px] text-center text-white shadow-lg backdrop-blur-md sm:w-[112px] sm:px-[12px]" />}
      {trip && <div data-journey-full className="pointer-events-none absolute inset-x-0 bottom-[calc(max(28px,env(safe-area-inset-bottom))+8px)] z-20 flex justify-center">
        <div className="pointer-events-auto">
          <EndTripControl key={trip.id} floating tripId={trip.id} onEnding={() => { nano.stop(); setCameraReset(n => n + 1); terrainDemo.stopForEnd(); voice.stopTerrainDemo(); gpsStop.current?.(); setGpsPauseVersion(n => n + 1); }} onEnded={(id, reconciled) => {
            greeting.current?.abort(); audio.current?.close(); audio.current = null; setStartMessage('');
            confirmEnded(id); setPreparing(false);
            setEndedMessage(reconciled ? 'Đã kiểm tra lại: máy chủ xác nhận chuyến đi đã kết thúc.' : 'Máy chủ đã xác nhận kết thúc chuyến đi.');
          }} />
        </div>
      </div>}
      {endedMessage && <div className="absolute bottom-[calc(max(28px,env(safe-area-inset-bottom))+8px)] left-1/2 z-20 w-[min(28rem,calc(100%-1.5rem))] -translate-x-1/2 space-y-2 rounded-2xl border border-emerald-300/30 bg-slate-950/95 p-4 text-sm text-emerald-100 shadow-xl [overflow-wrap:anywhere]">
        <p role="status">{endedMessage}</p>
        <div className="flex flex-wrap gap-2">
          <Link to="/trip-history" className={journeySecondary}>{t("Xem lịch sử chuyến đi", "View trip history")}</Link>
          <Link to="/account/privacy" className={journeySecondary}>{t("Báo đã đến", "Check in")}</Link>
          <button type="button" onClick={() => { setEndedMessage(null); setPreparing(true); }} className={journeySecondary}>{t("Chuẩn bị chuyến mới", "Prepare a new trip")}</button>
        </div>
      </div>}
      </div>
    </div>
  );
}
