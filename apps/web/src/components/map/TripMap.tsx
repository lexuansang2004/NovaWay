import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import Map, { Marker, Source, Layer, AttributionControl, type MapRef } from 'react-map-gl/maplibre';
import { LocateFixed, MapPin, Satellite, Plus, Minus, RotateCcw, Navigation, LoaderCircle, Maximize } from 'lucide-react';
import 'maplibre-gl/dist/maplibre-gl.css';
import { buildSegmentLengths, splitRouteAtDistance } from '@/services/routeGeometry';
import { useReducedMotionNow } from '@/contexts/motionPreferenceContext';
import { useLocale } from '@/contexts/locale';
import { accuracyArea, locateDevice as locateDeviceFix, locationErrorText, type DeviceFix } from '@/services/deviceLocation';
import { devicePermission, LOCATION_SETUP_REQUIRED } from '@/services/journeySetup';
import { LOCATION_SETTINGS_HELP, observeDevicePermissionLoss, rememberDevicePermission } from '@/services/devicePermissions';
import { useAuth } from '@/contexts/AuthContext';
import { acceptedCurrentTerms } from '@/services/authSession';
import { TermsLink } from '@/components/TermsLink';
import { useRoadScheme } from '@/services/useRoadScheme';
import { JourneyMapDisclosure } from '@/components/journey/JourneyInformation';
import { configuredHereKey, configuredHereOrigin, createHereStyle, hereAttribution, hasFreshHereCopyrights, loadHereCopyrights, HERE_NOTICES_URL,
  type HereCopyrights, type HereMapMode, type MapBounds } from '@/services/hereMaps';

// Minimal local GeoJSON LineString feature shape — avoids adding @types/geojson
// as an explicit dependency just for this one type (pnpm's strict isolation
// means the transitive copy bundled with maplibre-gl isn't importable here).
interface LineStringFeature {
  type: 'Feature';
  properties: Record<string, never>;
  geometry: { type: 'LineString'; coordinates: [number, number][] };
}

// R2-3 — Leaflet -> MapLibre GL JS + Protomaps (docs/architecture/TDR-tile-provider-spike.md,
// R1-7). Chỉ thay bên trong TripMap, route/marker/overlay bên ngoài vẫn dùng chung interface
// [lat, lng] cũ — MapLibre's [lng, lat] convention chỉ dùng nội bộ file này (xem toLngLat).
//
// QUAN TRỌNG: package.json ghim `maplibre-gl` ở v5.x, KHÔNG được nâng lên v6 mà không
// test kỹ trước. `react-map-gl`/`@vis.gl/react-maplibre@8.1.1` chỉ build/test với
// maplibre-gl@^5.0.0 (dù peerDependencies ghi lỏng >=4.0.0, tưởng chừng cho phép v6).
// v6.0.0 gây lỗi thật: style/tile fetch thành công (network 200, đúng dữ liệu), map
// mount không crash, nhưng KHÔNG source nào (kể cả GeoJSON tĩnh, không qua network)
// bao giờ báo `isSourceLoaded: true` — canvas WebGL render trống hoàn toàn, không throw
// lỗi nào. Xác nhận qua so sánh trực tiếp: demo chính thức của maplibre.org (vanilla JS)
// vẫn render đúng trong cùng môi trường, chỉ riêng app này (qua react-map-gl) bị trống —
// hạ maplibre-gl xuống 5.24.0 (khớp devDependency thật của react-map-gl) fix hoàn toàn,
// không cần đổi gì khác trong file này.

const HERE_KEY = configuredHereKey(import.meta.env.VITE_HERE_API_KEY);
const HERE_ORIGIN = configuredHereOrigin(import.meta.env.VITE_HERE_BASE_URL);
const MODES = [
  { id: 'road' as const, label: 'Đường phố', Icon: MapPin },
  { id: 'satellite' as const, label: 'Vệ tinh', Icon: Satellite },
];

export type LatLng = [number, number];

interface TripMapProps {
  pickingDestination?: boolean;
  onDestinationPick?: (point: LatLng) => void;
  destination?: LatLng | null;
  locateVersion?: number;
  alternativeRoutes?: LatLng[][];
  compact?: boolean;
  externalDeviceFix?: DeviceFix | null;
  deviceTrail?: LatLng[];
  followDevice?: boolean;
  previewOpen?: boolean;
  onDeviceRecenter?: () => void;
  onDevicePan?: () => void;
  route: LatLng[];
  position: LatLng | null;
  /** Quãng đường đã đi (mét) dọc route — nếu có, route hiển thị phần còn lại (sáng) tính
   * từ vị trí hiện tại tới điểm cuối, phản ánh tiến độ thực; nếu không có thì vẽ route
   * tĩnh nguyên vệt (dùng cho lúc preview trước khi chạy chuyến). */
  progressMeters?: number;
  /** Lịch sử vị trí GPS thật đã đi qua — độc lập với `route`/guidance, nên vẫn có ngay
   * cả khi chưa chọn điểm đến (free-drive). Luôn vẽ mờ, không phải đường chỉ dẫn. */
  trail?: LatLng[];
  children?: ReactNode;
  autoLocate?: boolean;
  onLocationChange?: (fix: DeviceFix | null, error?: string) => void;
  onLocatingChange?: (locating: boolean) => void;
}

function toLngLat([lat, lng]: LatLng): [number, number] {
  return [lng, lat];
}

function toLineString(points: LatLng[]): LineStringFeature {
  return { type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: points.map(toLngLat) } };
}

function VehicleMarkerIcon() {
  return (
    <div
      style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        width: 42,
        height: 42,
        borderRadius: 9999,
        border: '3px solid white',
        background: '#0369a1',
        boxShadow: '0 3px 14px rgba(2,32,64,0.35)',
      }}
    >
      <svg aria-hidden="true" width="24" height="24" viewBox="0 0 24 24" fill="white">
        <path d="m12 3 8 18-8-5-8 5Z" />
      </svg>
    </div>
  );
}

export function TripMap({ compact = false, pickingDestination = false, onDestinationPick, destination, locateVersion = 0, alternativeRoutes = [], route, position, progressMeters, trail = [], children, autoLocate = false, onLocationChange, onLocatingChange, externalDeviceFix, deviceTrail = [], followDevice = false, previewOpen = false, onDevicePan, onDeviceRecenter }: TripMapProps) {
  const { t } = useLocale();
  const acceptedTerms = acceptedCurrentTerms(useAuth().user);
  const previewingRoute = previewOpen && route.length > 0;
  const mapDetails = useRef<HTMLDetailsElement>(null);
  const [latitude, longitude] = position ?? [16.047, 108.206];
  const mapRef = useRef<MapRef>(null);
  const firstVehicleFix = useRef(!!position);
  const draggedBeforeFix = useRef(false);
  const reduced = useReducedMotionNow();
  const scheduled = useRoadScheme();
  const [kind, setKind] = useState<'road' | 'satellite'>('road');
  const targetMode = kind === 'satellite' ? 'satellite' : scheduled;
  const [mode, setMode] = useState<HereMapMode>(targetMode);
  const [follow, setFollow] = useState(false);
  const [revision, setRevision] = useState(0);
  const [sourceRevision, setSourceRevision] = useState(0);
  const [fallbackRevision, setFallbackRevision] = useState<number | null>(null);
  const [fallbackMode, setFallbackMode] = useState<HereMapMode>(targetMode);
  const candidateFailed = useRef(false);
  const [metadata, setMetadata] = useState<HereCopyrights | null>(null);
  const [metadataState, setMetadataState] = useState<'loading' | 'ready' | 'error'>('loading');
  const [tileError, setTileError] = useState(false);
  const [deviceFix, setDeviceFix] = useState<DeviceFix | null>(null);
  const [locating, setLocating] = useState(false);
  const [locationError, setLocationError] = useState<string | null>(null);
  const lookup = useRef(0);
  const handledLocateVersion = useRef(locateVersion);
  const lookupPending = useRef(false);
  const stopLookup = useRef<(() => void) | undefined>(undefined);
  const externalWasUsed = useRef(false);
  const firstDeviceCenter = useRef(true);
  const notifyLocation = useRef(onLocationChange);
  const notifyLocating = useRef(onLocatingChange);
  useEffect(() => { notifyLocation.current = onLocationChange; }, [onLocationChange]);
  useEffect(() => { notifyLocating.current = onLocatingChange; }, [onLocatingChange]);
  useEffect(() => { notifyLocating.current?.(locating); }, [locating]);
  useEffect(() => () => { notifyLocating.current?.(false); }, []);
  useEffect(() => () => { lookup.current++; lookupPending.current = false; stopLookup.current?.(); }, []);
  const [mapLoaded, setMapLoaded] = useState(false);
  const [view, setView] = useState<{ bounds: MapBounds; zoom: number }>({
    bounds: { west: longitude - 0.03, east: longitude + 0.03, south: latitude - 0.03, north: latitude + 0.03 }, zoom: position ? 16 : 5,
  });
  const segmentLengths = useMemo(() => buildSegmentLengths(route), [route]);
  const mapStyle = useMemo(() => createHereStyle(HERE_KEY, mode, metadata !== null, sourceRevision, HERE_ORIGIN, fallbackRevision ?? undefined, fallbackMode), [mode, metadata, sourceRevision, fallbackRevision, fallbackMode]);
  const attribution = metadata ? [...new Set([mode, ...(fallbackRevision === null ? [] : [fallbackMode])])].map(m => hereAttribution(metadata, m, view.bounds, view.zoom, new Date().getFullYear())).join(' · ')
    : `© ${new Date().getFullYear()} HERE · <a href="${HERE_NOTICES_URL}" target="_blank" rel="noopener noreferrer">Điều khoản bản đồ</a>`;

  useEffect(() => {
    if (targetMode === mode) return;
    if (fallbackRevision === null && metadata) {
      setFallbackMode(mode);
      setFallbackRevision(sourceRevision);
    }
    candidateFailed.current = false;
    setTileError(false);
    setSourceRevision(n => n + 1);
    setMode(targetMode);
  }, [targetMode, mode, metadata, fallbackRevision, sourceRevision]);

  useEffect(() => {
    if (!HERE_KEY) return;
    const controller = new AbortController();
    let refresh: ReturnType<typeof setTimeout> | undefined;
    async function load() {
      setMetadataState('loading');
      try {
        const data = await loadHereCopyrights(HERE_KEY!, AbortSignal.any([controller.signal, AbortSignal.timeout(8000)]), HERE_ORIGIN);
        if (controller.signal.aborted) return;
        setMetadata(data);
        setMetadataState('ready');
        refresh = setTimeout(() => void load(), 24 * 60 * 60 * 1000);
      } catch {
        if (!controller.signal.aborted) {
          setMetadataState('error');
          if (!hasFreshHereCopyrights(HERE_KEY!, HERE_ORIGIN)) setMetadata(null);
        }
      }
    }
    void load();
    return () => { controller.abort(); clearTimeout(refresh); };
  }, [revision]);

  const updateView = useCallback(() => {
    const map = mapRef.current;
    if (!map) return;
    const b = map.getBounds();
    if (b) setView({ bounds: { west: b.getWest(), east: b.getEast(), south: b.getSouth(), north: b.getNorth() }, zoom: Math.floor(map.getZoom()) });
  }, []);
  useEffect(() => {
    if (!mapLoaded) return;
    const map = mapRef.current?.getMap(); if (!map) return;
    const container = map.getContainer(); let frame = 0, clock = window, alive = true;
    const schedule = () => {
      if (frame) clock.cancelAnimationFrame(frame);
      clock = (container.ownerDocument.defaultView ?? window) as typeof window;
      frame = clock.requestAnimationFrame(() => {
        frame = 0;
        if (alive && container.clientWidth > 0 && container.clientHeight > 0) { map.resize(); updateView(); }
      });
    };
    // Deferring writes avoids ResizeObserver delivery loops during PiP adoption/return.
    const observer = new ResizeObserver(schedule); observer.observe(container); schedule();
    return () => { alive = false; observer.disconnect(); if (frame) clock.cancelAnimationFrame(frame); };
  }, [mapLoaded, updateView]);

  const locateDevice = useCallback(async (trigger: 'user' | 'automatic') => {
    if (!acceptedTerms || document.hidden || lookupPending.current) return;
    const request = ++lookup.current;
    externalWasUsed.current = false;
    setLocationError(null);
    if (!navigator.geolocation) {
      const message = 'Trình duyệt này chưa hỗ trợ lấy vị trí thiết bị.';
      setLocationError(message); notifyLocation.current?.(null, message); return;
    }
    lookupPending.current = true;
    setLocating(true);
    const fail = (message: string) => {
      if (request !== lookup.current) return;
      lookupPending.current = false;
      setLocating(false);
      setLocationError(message);
      notifyLocation.current?.(null, message);
    };
    if (trigger === 'user') {
      const permission = await devicePermission('geolocation');
      if (request !== lookup.current) return;
      if (document.hidden) {
        fail('Đã dừng tìm vị trí khi rời bản đồ.');
        return;
      }
      if (permission === 'denied') {
        fail(LOCATION_SETTINGS_HELP);
        return;
      }
    }
    stopLookup.current = locateDeviceFix(navigator.geolocation, fix => {
      if (request !== lookup.current) return;
      rememberDevicePermission('geolocation', 'granted');
      setDeviceFix(fix);
      notifyLocation.current?.(fix);
      lookupPending.current = false;
      setLocating(false);
      setFollow(false);
    }, code => {
      if (request !== lookup.current) return;
      if (code === 1) rememberDevicePermission('geolocation', 'denied');
      fail(code === 1 ? LOCATION_SETTINGS_HELP : locationErrorText(code));
    });
  }, [acceptedTerms]);

  const hasDeviceFix = deviceFix !== null;
  useEffect(() => observeDevicePermissionLoss('geolocation', () => {
    if (!lookupPending.current && !hasDeviceFix) return;
    lookup.current++;
    lookupPending.current = false;
    stopLookup.current?.();
    setLocating(false);
    setDeviceFix(null);
    setLocationError(LOCATION_SETTINGS_HELP);
    notifyLocation.current?.(null, LOCATION_SETTINGS_HELP);
  }), [hasDeviceFix]);

  useEffect(() => {
    if (!acceptedTerms || !autoLocate) return;
    let active = true;
    void devicePermission('geolocation').then(permission => {
      if (active && permission === 'granted' && !document.hidden) void locateDevice('automatic');
    });
    return () => { active = false; };
  }, [acceptedTerms, autoLocate, locateDevice]);
  useEffect(() => {
    if (locateVersion === handledLocateVersion.current) return;
    handledLocateVersion.current = locateVersion;
    if (locateVersion > 0) void locateDevice('user');
  }, [locateVersion, locateDevice]);

  useEffect(() => {
    if (!externalDeviceFix) return;
    externalWasUsed.current = true;
    stopLookup.current?.();
    lookup.current++; lookupPending.current = false;
    setLocating(false); setLocationError(null);
    setDeviceFix(current => !current || externalDeviceFix.timestamp >= current.timestamp ? externalDeviceFix : current);
    notifyLocation.current?.(externalDeviceFix);
  }, [externalDeviceFix]);

  useEffect(() => {
    if (previewingRoute || !deviceFix || !mapLoaded || (externalWasUsed.current && !followDevice)) return;
    if (externalWasUsed.current && !firstDeviceCenter.current) {
      mapRef.current?.jumpTo({ center: [deviceFix.longitude, deviceFix.latitude] });
      return;
    }
    firstDeviceCenter.current = false;
    const radius = Math.max(100, deviceFix.accuracy);
    const dy = radius / 111_195;
    const dx = Math.min(180, dy / Math.max(0.001, Math.cos(deviceFix.latitude * Math.PI / 180)));
    mapRef.current?.fitBounds([[deviceFix.longitude - dx, Math.max(-85, deviceFix.latitude - dy)], [deviceFix.longitude + dx, Math.min(85, deviceFix.latitude + dy)]],
      { padding: 55, maxZoom: 16, duration: 0 });
  }, [deviceFix, mapLoaded, externalDeviceFix, followDevice, previewingRoute]);

  function recenterDevice() {
    setFollow(false);
    onDeviceRecenter?.();
    if (externalDeviceFix && Date.now() - externalDeviceFix.timestamp <= 15000) {
      firstDeviceCenter.current = false;
      mapRef.current?.jumpTo({ center: [externalDeviceFix.longitude, externalDeviceFix.latitude] });
    } else {
      void locateDevice('user');
    }
  }

  function retryMap() {
    setTileError(false);
    candidateFailed.current = false;
    if (fallbackRevision === null) setFallbackMode(mode);
    setFallbackRevision(previous => metadata ? previous ?? sourceRevision : null);
    setSourceRevision(n => n + 1);
    setRevision(n => n + 1);
  }

  useEffect(() => {
    if (previewingRoute || firstVehicleFix.current || !position || !mapLoaded) return;
    firstVehicleFix.current = true;
    if (!draggedBeforeFix.current && !deviceFix) mapRef.current?.jumpTo({ center: [longitude, latitude], zoom: 16 });
  }, [position, mapLoaded, longitude, latitude, deviceFix, previewingRoute]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    if (reduced) map.stop();
    if (!previewingRoute && follow && position) map.easeTo({ center: [longitude, latitude], duration: reduced ? 0 : 350 });
  }, [latitude, longitude, follow, reduced, position, previewingRoute]);

  // "Đã đi" giờ lấy từ lịch sử GPS thật (prop `trail`), không còn derive từ route — chỉ
  // cần phần "còn lại" (guidance phía trước) từ việc tách route theo tiến độ.
  const remaining = useMemo(() => {
    if (previewOpen || progressMeters === undefined) return route;
    return splitRouteAtDistance(route, segmentLengths, progressMeters).remaining;
  }, [route, segmentLengths, progressMeters, previewOpen]);

  const fitRoute = useCallback(() => {
    const map = mapRef.current?.getMap();
    if (route.length === 0 || !map) return;
    const { clientWidth, clientHeight } = map.getContainer();
    if (!clientWidth || !clientHeight) return;
    let [south, west] = route[0];
    let [north, east] = route[0];
    for (const [lat, lng] of route) {
      south = Math.min(south, lat);
      west = Math.min(west, lng);
      north = Math.max(north, lat);
      east = Math.max(east, lng);
    }
    const padding = Math.min(54, Math.floor(clientWidth / 5), Math.floor(clientHeight / 4));
    map.resize();
    map.fitBounds([[west, south], [east, north]], {
      padding, maxZoom: 18, duration: reduced ? 0 : 350,
    });
  }, [route, reduced]);

  useEffect(() => {
    if (!mapLoaded || route.length === 0) return;
    const container = mapRef.current?.getContainer();
    const owner = container?.ownerDocument.defaultView;
    if (!container || !owner) return;
    if (!previewOpen) {
      fitRoute();
      return;
    }
    let frame = 0;
    const schedule = () => {
      owner.cancelAnimationFrame(frame);
      frame = owner.requestAnimationFrame(fitRoute);
    };
    const observer = new ResizeObserver(schedule);
    observer.observe(container);
    return () => { observer.disconnect(); owner.cancelAnimationFrame(frame); };
  }, [mapLoaded, route, previewOpen, fitRoute]);

  const notice = !HERE_KEY ? 'Bản đồ HERE chưa được kết nối.'
    : metadataState === 'error' || tileError ? 'Không tải được bản đồ HERE. Vị trí chuyến đi vẫn được giữ.'
    : metadataState === 'loading' ? 'Đang tải bản đồ HERE…' : null;

  return (
    <div className="novaway-trip-map absolute inset-0 min-h-0 min-w-0 bg-slate-100">
      {previewingRoute && <button type="button" onClick={fitRoute} className="absolute right-3 top-3 z-20 flex min-h-11 items-center gap-1.5 rounded-xl border border-sky-200/25 bg-slate-950/90 px-2.5 text-xs font-medium text-white focus-visible:outline-2 focus-visible:outline-cyan-200">
        <Maximize aria-hidden="true" className="h-4 w-4" />{t("Xem toàn tuyến", "Fit route")}
      </button>}
      <div data-map-toolbar className="absolute right-[max(12px,env(safe-area-inset-right))] top-[max(12px,env(safe-area-inset-top))] z-20 flex items-center gap-[4px] rounded-2xl border border-white/20 bg-slate-950/90 p-[4px] text-white shadow-lg backdrop-blur-md">
        <div className="flex gap-[4px]" role="group" aria-label="Kiểu bản đồ HERE">
          {MODES.map(({ id, label, Icon }) => (
            <button key={id} type="button" aria-label={label} aria-pressed={kind === id}
              onClick={() => setKind(id)}
              className={'flex h-[44px] w-[44px] items-center justify-center rounded-xl text-xs font-semibold focus-visible:outline-2 focus-visible:outline-cyan-200 ' + (kind === id ? 'bg-cyan-300/20 text-cyan-100' : 'text-slate-300 hover:bg-white/10')}>
              <Icon aria-hidden="true" className="h-[20px] w-[20px] shrink-0" /><span className="sr-only">{label}</span>
            </button>
          ))}
        </div>
        <button type="button" aria-label="Về vị trí phương tiện" aria-pressed={follow} disabled={!position}
          title={position ? 'Theo dõi vị trí phương tiện từ chuyến đi' : 'Chưa nhận được vị trí phương tiện từ máy chủ'}
          onClick={() => { if (position) { setFollow(true); mapRef.current?.easeTo({ center: [position[1], position[0]], duration: 0 }); } }}
          className="flex h-[44px] w-[44px] shrink-0 items-center justify-center rounded-xl text-cyan-100 hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-cyan-200 disabled:opacity-40">
          <LocateFixed aria-hidden="true" className="h-[20px] w-[20px]" />
        </button>
        {!acceptedTerms ? <TermsLink from="trip" icon /> : <button type="button" aria-label={locating ? 'Đang tìm vị trí…' : 'Vị trí của tôi'} onClick={recenterDevice} disabled={locating} aria-busy={locating}
          title={locating ? 'Đang tìm vị trí mới của thiết bị…' : 'Tìm vị trí mới của thiết bị hiện tại để xem bản đồ'}
          className={'flex h-[44px] w-[44px] items-center justify-center rounded-xl text-cyan-100 hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-cyan-200 disabled:opacity-70 ' + (locating ? 'bg-cyan-300/15 ring-1 ring-cyan-200/30' : '')}>
          {locating ? <LoaderCircle data-testid="device-location-spinner" aria-hidden="true" className={'h-[20px] w-[20px] ' + (reduced ? '' : 'animate-spin')} /> : <Navigation aria-hidden="true" className="h-[20px] w-[20px]" />}
        </button>}
        <span role="status" aria-label="Trạng thái tìm vị trí thiết bị" className="sr-only">{locating ? 'Đang tìm vị trí mới của thiết bị…' : locationError ?? (deviceFix ? 'Đã nhận được vị trí thiết bị.' : '')}</span>
      </div>
      <JourneyMapDisclosure details={mapDetails} compact={compact} kind="map" summary={
        <span className="max-w-[9rem] truncate">{locating ? 'Đang tìm vị trí…' : (kind === 'road' ? (scheduled === 'street' ? 'Ban ngày' : 'Ban đêm') : 'Vệ tinh') + (deviceFix ? ' · ±' + Math.ceil(deviceFix.accuracy) + ' m' : '')}</span>
      }>
        <div className="p-4">
          <p>{kind === 'road' ? 'Tự động · ' + (scheduled === 'street' ? 'Ban ngày' : 'Ban đêm') + ' · giờ Việt Nam (06:00–17:30)' : 'Ảnh vệ tinh'}</p>
          <p className="mt-3 text-slate-300">Tâm ngắm: theo vị trí phương tiện trong chuyến; chỉ bật khi máy chủ đã gửi vị trí. Mũi tên: tìm vị trí mới của thiết bị đang dùng để xem bản đồ.</p>
          {(locating || locationError || deviceFix) && <div role="status" className="mt-3 space-y-2 text-sm">
            {(locationError === LOCATION_SETUP_REQUIRED || locationError === LOCATION_SETTINGS_HELP) && <Link to="/setup?trip=1" className="inline-flex min-h-11 items-center text-cyan-200 underline">Thiết lập quyền vị trí</Link>}
            <p>{locating ? 'Đang yêu cầu vị trí từ thiết bị…' : locationError ?? (deviceFix && 'Vị trí thiết bị: độ chính xác khoảng ±' + Math.ceil(deviceFix.accuracy).toLocaleString('vi-VN') + ' m.' + (deviceFix.accuracy > 50 ? ' Vị trí gần đúng; thiết bị chưa cung cấp độ chính xác cao.' : ''))}</p>
            <p className="text-xs text-slate-400">Chỉ dùng để xem bản đồ; không cập nhật vị trí chuyến đi.</p>
            {deviceFix && <p className="text-xs text-slate-400">Lần tìm gần nhất: {new Date(deviceFix.timestamp).toLocaleTimeString('vi-VN')}.</p>}
          </div>}
        </div>
      </JourneyMapDisclosure>
      {notice && <div data-map-notice data-journey-overlay-control role="status" className="absolute left-3 right-16 top-[calc(max(12px,env(safe-area-inset-top))+7rem)] z-10 flex max-w-md flex-wrap items-center gap-1 rounded-2xl border border-amber-200/30 bg-slate-950/90 px-3 py-2 text-xs text-amber-100 shadow-lg [overflow-wrap:anywhere]">
        <span className="min-w-0 flex-1">{notice}</span>
        {HERE_KEY && (metadataState === 'error' || tileError) && <button type="button" onClick={retryMap} disabled={metadataState === 'loading'} className="flex min-h-11 items-center gap-1 rounded-lg px-2 font-semibold underline focus-visible:outline-2 focus-visible:outline-amber-200 disabled:opacity-60"><RotateCcw aria-hidden="true" className="h-4 w-4" />Thử tải bản đồ lại</button>}
      </div>}
      <div className="absolute inset-0 min-h-0 min-w-0">
    <Map
      trackResize={false}
      dragPan={!compact}
      scrollZoom={!compact}
      doubleClickZoom={!compact}
      touchZoomRotate={!compact}
      cursor={pickingDestination && !compact ? 'crosshair' : undefined}
      onClick={event => { if (pickingDestination && !compact) onDestinationPick?.([event.lngLat.lat, event.lngLat.lng]); }}
      ref={mapRef}
      initialViewState={{ longitude, latitude, zoom: position ? 16 : 5 }}
      mapStyle={mapStyle}
      attributionControl={false}
      onLoad={() => { setMapLoaded(true); updateView(); }}
      onMove={updateView}
      onDragStart={() => {
        if (previewOpen) return;
        draggedBeforeFix.current = true;
        firstDeviceCenter.current = false;
        setFollow(false);
        onDevicePan?.();
      }}
      onIdle={() => {
        const map = mapRef.current?.getMap();
        const id = `here-${mode}-${sourceRevision}`;
        if (fallbackRevision !== null && !candidateFailed.current && map?.getSource(id) && map.isSourceLoaded(id)) {
          setFallbackRevision(null);
          setTileError(false);
        }
      }}
      onError={event => {
        const { sourceId } = event as unknown as { sourceId?: string };
        if (!sourceId || sourceId === `here-${mode}-${sourceRevision}`) candidateFailed.current = true;
        setTileError(true);
      }}
      style={{ position: 'absolute', inset: 0, zIndex: 0 }}
    >
      <AttributionControl key={attribution} position="bottom-left" compact={false} customAttribution={attribution} />
      {alternativeRoutes.map((points, index) => points.length > 1 && <Source key={index} id={'alternative-' + index} type="geojson" data={toLineString(points)}><Layer id={'alternative-line-' + index} type="line" paint={{ 'line-color': '#94a3b8', 'line-width': 5, 'line-opacity': 0.7 }} /></Source>)}
      {destination && <Marker longitude={destination[1]} latitude={destination[0]} anchor="bottom"><div role="img" aria-label="Điểm đến đã chọn" className="rounded-full border-2 border-white bg-rose-700 p-2 shadow-lg"><MapPin aria-hidden="true" className="h-6 w-6 text-white" /></div></Marker>}
      {deviceTrail.length > 1 && <Source id="device-motion-trail" type="geojson" data={toLineString(deviceTrail)}>
        <Layer id="device-motion-trail-line" type="line" paint={{ 'line-color': '#2563eb', 'line-width': 4, 'line-opacity': 0.8 }} />
      </Source>}
      {deviceFix && <>
        <Source id="device-accuracy" type="geojson" data={accuracyArea(deviceFix)}>
          <Layer id="device-accuracy-fill" type="fill" paint={{ 'fill-color': '#2563eb', 'fill-opacity': 0.12 }} />
          <Layer id="device-accuracy-outline" type="line" paint={{ 'line-color': '#2563eb', 'line-width': 1, 'line-opacity': 0.5 }} />
        </Source>
        <Marker longitude={deviceFix.longitude} latitude={deviceFix.latitude}>
          <div role="img" aria-label="Vị trí thiết bị của tôi" className="h-5 w-5 rounded-full border-3 border-white bg-blue-600 shadow-lg" />
        </Marker>
      </>}
      {/* Trail: lịch sử vị trí GPS thật đã đi qua — mờ, dashed, khác hẳn guidance route.
          Vẽ trước để guidance (nếu có) luôn nổi lên trên nếu trùng đoạn. */}
      {trail.length > 1 && (
        <Source id="trail" type="geojson" data={toLineString(trail)}>
          <Layer
            type="line"
            paint={{ 'line-color': '#94a3b8', 'line-width': 4, 'line-opacity': 0.6, 'line-dasharray': [2, 6] }}
          />
        </Source>
      )}
      {/* Guidance còn lại: sáng rõ, đây là tuyến tài xế cần đi tiếp. Không vẽ gì nếu chưa
          có route (vd: chưa chọn điểm đến) — tránh route cyan kéo dài sẵn không có ý nghĩa. */}
      {remaining.length > 1 && (
        <Source id="remaining" type="geojson" data={toLineString(remaining)}>
          <Layer id="route-casing" type="line" layout={{ 'line-join': 'round', 'line-cap': 'round' }} paint={{ 'line-color': previewOpen ? '#082f49' : '#ffffff', 'line-width': 9, 'line-opacity': 0.95 }} />
          <Layer id="route-guidance" type="line" layout={{ 'line-join': 'round', 'line-cap': 'round' }} paint={{ 'line-color': previewOpen ? '#67e8f9' : '#0284c7', 'line-width': 5, 'line-opacity': 1 }} />
        </Source>
      )}
      {position && <Marker longitude={position[1]} latitude={position[0]}>
        <div role="img" aria-label="Vị trí phương tiện"><VehicleMarkerIcon /></div>
      </Marker>}
      {children}
    </Map>
        <div data-map-zoom role="group" aria-label="Thu phóng bản đồ" className="absolute bottom-[calc(max(28px,env(safe-area-inset-bottom))+8px)] right-3 z-10 flex flex-col [@media(max-height:300px)]:flex-row overflow-hidden rounded-2xl border border-slate-200 bg-white text-slate-800 shadow-lg">
          <button type="button" aria-label="Phóng to bản đồ" onClick={() => mapRef.current?.zoomIn({ duration: reduced ? 0 : 200 })} className="flex h-[44px] w-[44px] items-center justify-center border-b border-slate-200 hover:bg-sky-50 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-sky-700"><Plus aria-hidden="true" className="h-[20px] w-[20px]" /></button>
          <button type="button" aria-label="Thu nhỏ bản đồ" onClick={() => mapRef.current?.zoomOut({ duration: reduced ? 0 : 200 })} className="flex h-[44px] w-[44px] items-center justify-center hover:bg-sky-50 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-sky-700"><Minus aria-hidden="true" className="h-[20px] w-[20px]" /></button>
        </div>
      </div>
    </div>
  );
}
