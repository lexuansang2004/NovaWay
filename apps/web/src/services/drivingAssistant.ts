import { privateNanoRequest } from "@novaway/shared-types";
import type { JourneyVehiclePhoto } from '@novaway/shared-types';
import type { MotionSample } from './deviceMotion';
import type { HereSpeedContext } from './hereRouteSpeed';
import type { useJourneyNavigation } from './useJourneyNavigation';
import type { useJourneySafety } from './useJourneySafety';
import { navDistance, navDuration, navigationGuidance } from './navigationPresentation';
import { roadSpeed } from './roadCamera';

type Quality = 'reported' | 'measured' | 'estimated' | 'verified' | 'experimental';
interface Fact<T> {
  value: T;
  source: string;
  observedAt: number;
  expiresAt: number | null;
  quality: Quality;
}

export const assistantChoices = [
  { intent: 'turn', label: 'Hướng rẽ' },
  { intent: 'distance', label: 'Còn bao xa?' },
  { intent: 'eta', label: 'Còn bao lâu?' },
  { intent: 'speed', label: 'Tốc độ hiện tại' },
  { intent: 'limit', label: 'Giới hạn tốc độ' },
  { intent: 'vehicle', label: 'Xe đang dùng' },
] as const;

type Intent = typeof assistantChoices[number]['intent'];
type UnknownIntent = 'traffic' | 'cameras' | 'charge' | 'odometer' | 'expense' | 'maintenance';
export type DrivingIntent = Intent | UnknownIntent | 'rest' | 'safety' | 'ttc' | 'unrecognized';
type Navigation = ReturnType<typeof useJourneyNavigation>;
type Safety = ReturnType<typeof useJourneySafety>;
export interface LoadedJourneyVehicle { value: JourneyVehiclePhoto; observedAt: number }

const unknownLabels: Record<UnknownIntent, string> = {
  traffic: 'giao thông trực tiếp', cameras: 'camera giao thông', charge: 'mức pin',
  odometer: 'công-tơ-mét', expense: 'chi phí xe', maintenance: 'lịch bảo dưỡng',
};

function fact<T>(value: T, source: string, observedAt: number, quality: Quality, expiresAt: number | null = null): Fact<T> {
  return { value, source, observedAt, expiresAt, quality };
}

export function drivingContext({ nav, routeObservedAt, sample, vehicle, hereSpeed, safety, now }: {
  nav: Navigation; routeObservedAt: number; sample: MotionSample | null; vehicle: LoadedJourneyVehicle | null;
  hereSpeed: HereSpeedContext | null; safety: Safety; now: number;
}) {
  const detail = navigationGuidance(nav);
  const measuredSpeed = roadSpeed(sample, now);
  const sampleAt = sample?.fix.timestamp ?? 0;
  const expires = sampleAt + 15_000;
  const active = detail?.state === 'ready' && nav.route && sample && expires > now;
  const verifiedSafety = active && safety.mode === 'live' && safety.snapshot?.catalog.source === 'verified' &&
    safety.context?.route === nav.route && safety.result.status === 'ready' ? safety.snapshot : null;
  const safetyExpiry = verifiedSafety
    ? Math.min(expires, verifiedSafety.catalog.validUntil, verifiedSafety.position.timestamp + 15_000) : 0;
  const safe = verifiedSafety && safetyExpiry > now;
  const hereLimit = active && !safety.result.conflict ? hereSpeed?.current : undefined;
  const safeLimit = safe && !safety.result.conflict ? safety.result.currentLimit : null;
  return {
    vehicle: vehicle ? fact({ name: vehicle.value.brand_model, type: vehicle.value.vehicle_type, profile: vehicle.value.road_profile },
      'Hồ sơ xe', vehicle.observedAt, 'reported') : null,
    route: nav.route ? fact(nav.route.id, 'Tuyến HERE đã chọn', routeObservedAt, 'reported') : null,
    progress: active ? fact(nav.progress.meters, 'GPS trên tuyến HERE', sampleAt, 'estimated', expires) : null,
    guidance: active ? fact(detail, 'HERE và GPS thiết bị', sampleAt, 'estimated', expires) : null,
    arrived: detail?.state === 'arrived' && nav.quality && sample !== null && expires > now,
    eta: active && detail.remainingSeconds != null
      ? fact(detail.remainingSeconds, 'Tuyến HERE và tiến độ GPS', sampleAt, 'estimated', expires) : null,
    speed: measuredSpeed && expires > now ? fact(measuredSpeed.kmh,
      measuredSpeed.source === 'gps' ? 'GPS thiết bị' : 'Ước tính từ GPS', sampleAt,
      measuredSpeed.source === 'gps' ? 'measured' : 'estimated', expires) : null,
    speedLimit: safeLimit != null && verifiedSafety ? fact(safeLimit, 'Biển báo đã xác minh',
      verifiedSafety.position.timestamp, 'verified', safetyExpiry)
      : hereLimit != null ? fact(hereLimit, 'HERE theo tuyến', sampleAt, 'reported', expires) : null,
    safetyEvents: safe && verifiedSafety ? fact(safety.result.alerts, 'Danh mục an toàn đã xác minh',
      verifiedSafety.position.timestamp, 'verified', safetyExpiry) : null,
    ttc: { quality: 'experimental' as const },
  };
}

export function parseDrivingIntent(query: string): DrivingIntent {
  if (query.length > 120) return 'unrecognized';
  const input = query.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replace(/đ/g, 'd')
    .replace(/[^a-z0-9 ]+/g, ' ').trim().replace(/\s+/g, ' ')
    .replace(/^(?:nova(?:way)? |(?:hey )?nano(?: oi)? |xin |lam on |cho toi biet )+/, '').replace(/ (?:vay|nhe|a|khong nhi|nhi)$/, '');
  const patterns: [DrivingIntent, RegExp][] = [
    ['rest', /^(?:(?:toi|minh|em|anh) )?(?:dang |hoi |rat )?(?:buon ngu|met moi|met qua|can nghi ngoi)(?: qua| roi)?$/],
    ['turn', /^(?:sap toi |tiep theo )?(?:toi |minh )?(?:can |phai )?re (?:trai hay phai|huong nao|ben nao)$/],
    ['distance', /^con bao xa(?: nua)?(?: (?:thi |khi )?(?:den|toi)(?: noi| dich)?)?$/],
    ['eta', /^con bao lau(?: nua)?(?: thi)? (?:den|toi)(?: noi| dich)?$/],
    ['speed', /^(?:(?:toi|minh|xe|xe toi) )?dang (?:chay|di) (?:voi toc do )?bao nhieu(?: (?:km h|ki lo met|kilomet|km)(?: mot gio| tren gio| gio)?)?$/],
    ['speed', /^toc do (?:cua (?:toi|xe) |hien tai )?(?:la )?bao nhieu$/],
    ['turn', /^(?:(?:nhac lai |doc lai )?(?:huong re|buoc re|chi dan)(?: tiep theo)?|re (?:huong nao|o dau)|di huong nao)$/],
    ['distance', /^(?:con bao xa|khoang cach(?: con lai)?|con bao nhieu (?:km|cay so))$/],
    ['eta', /^(?:eta|con bao lau|bao lau (?:thi )?(?:den|toi)|thoi gian(?: con lai)?)$/],
    ['speed', /^(?:toc do(?: hien tai)?|dang di bao nhieu(?: km h)?|dang chay bao nhieu)$/],
    ['limit', /^(?:gioi han toc do|toc do (?:toi da|cho phep)|gioi han bao nhieu)$/],
    ['vehicle', /^(?:xe|phuong tien) (?:minh|toi|anh|em|chung ta) (?:dang )?(?:dung|su dung|lai|di) (?:la )?(?:(?:xe|loai xe|phuong tien) )?(?:gi|nao)$/],
    ['vehicle', /^(?:xe dang dung|thong tin xe|xe gi|phuong tien(?: hien tai)?)$/],
    ['safety', /^(?:canh bao(?: an toan)?|co canh bao gi)$/],
    ['ttc', /^(?:ttc|thoi gian va cham|nguy co va cham)$/],
    ['traffic', /^(?:giao thong|tinh trang giao thong|ket xe|un tac)$/],
    ['cameras', /^(?:camera giao thong|camera toc do|co camera toc do khong)$/],
    ['charge', /^(?:soc|muc pin|con bao nhieu pin|pin con bao nhieu)$/],
    ['odometer', /^(?:odo|cong to met|quang duong tich luy)$/],
    ['expense', /^(?:chi phi|chi phi xe|ton bao nhieu tien)$/],
    ['maintenance', /^(?:bao duong|lich bao duong|khi nao bao duong)$/],
  ];
  return patterns.find(([, pattern]) => pattern.test(input))?.[0] ?? 'unrecognized';
}

export interface AssistantAnswer {
  text: string;
  status: 'AVAILABLE' | 'UNKNOWN' | 'EXPERIMENTAL';
  evidence?: Omit<Fact<unknown>, 'value'>;
}

function answer<T>(text: string, data: Fact<T>): AssistantAnswer {
  return {
    text, status: 'AVAILABLE',
    evidence: { source: data.source, quality: data.quality, observedAt: data.observedAt, expiresAt: data.expiresAt },
  };
}
const missing = (text: string): AssistantAnswer => ({ text, status: 'UNKNOWN' });
const decimal = new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 1 });

function turnText(action: string, direction: string): string | null {
  const side = direction === 'left' ? 'trái' : direction === 'right' ? 'phải' : null;
  if (action.startsWith('roundabout')) return 'Đi qua vòng xuyến';
  if (action === 'uturn') return 'Quay đầu';
  if (action === 'arrive') return 'Đến gần điểm đến';
  if (action === 'continue') return 'Đi thẳng';
  if (side && action === 'turn') return 'Rẽ ' + side;
  if (side && action === 'keep') return 'Giữ bên ' + side;
  if (side && (action === 'exit' || action === 'ramp')) return 'Đi theo nhánh bên ' + side;
  return null;
}

export function respondToDriver(intent: DrivingIntent, context: ReturnType<typeof drivingContext>): AssistantAnswer {
  const { guidance, eta, speed, speedLimit, vehicle, safetyEvents } = context;
  if (intent === 'rest') return {
    text: 'Bạn hãy tìm nơi được phép dừng xe an toàn để nghỉ ngơi. Chỉ tiếp tục khi đã tỉnh táo.',
    status: 'AVAILABLE',
  };
  if (intent === 'turn' && guidance) {
    const turn = turnText(guidance.value.action, guidance.value.direction);
    const meters = guidance.value.distance;
    if (turn && meters != null) return answer(meters < 10 ? turn + ' ngay phía trước.' :
      turn + ' sau khoảng ' + navDistance(meters) + '.', guidance);
  }
  if (intent === 'distance' && guidance?.value.remainingMeters != null) {
    return answer('Còn khoảng ' + navDistance(guidance.value.remainingMeters) + ' đến điểm đến.', guidance);
  }
  if (intent === 'eta' && eta) return answer('Còn khoảng ' + navDuration(eta.value) + ' theo tuyến hiện tại.', eta);
  if ((intent === 'turn' || intent === 'distance' || intent === 'eta') && context.arrived) {
    return { text: 'Bạn đã đến gần điểm đến.', status: 'AVAILABLE' };
  }
  if (intent === 'speed' && speed) return answer((speed.quality === 'estimated' ? 'Tốc độ ước tính ' : 'Tốc độ hiện tại ') +
    decimal.format(speed.value) + ' km/h.', speed);
  if (intent === 'limit' && speedLimit) return answer('Giới hạn theo dữ liệu tuyến là ' + speedLimit.value + ' km/h.', speedLimit);
  if (intent === 'vehicle' && vehicle) {
    const kind = vehicle.value.type === 'car' ? 'Ô tô' : vehicle.value.type === 'motorbike' ? 'Xe máy' : null;
    const model = vehicle.value.name ?? vehicle.value.profile?.variant ?? '';
    const name = privateNanoRequest(model) || /[A-Za-z]\s*[-.]?\s*\d{3,}/.test(model) ? '' : model.replace(/[^\p{L}\p{N} -]/gu, ' ').trim().split(/\s+/).slice(0, 12).join(' ');
    if (kind || name) return answer('Xe đang dùng: ' + [kind, name].filter(Boolean).join(' · ') + '.', vehicle);
  }
  if (intent === 'safety' && safetyEvents) return answer(
    'Danh mục đã xác minh có ' + safetyEvents.value.length + ' mục phía trước.', safetyEvents);
  if (intent === 'ttc') return { text: 'Ước tính va chạm vẫn đang thử nghiệm.', status: 'EXPERIMENTAL' };
  const labels: Partial<Record<DrivingIntent, string>> = {
    turn: 'hướng rẽ', distance: 'quãng đường còn lại', eta: 'thời gian đến', speed: 'tốc độ',
    limit: 'giới hạn tốc độ', vehicle: 'thông tin xe', safety: 'cảnh báo đã xác minh', ...unknownLabels,
  };
  const label = labels[intent];
  return missing(label ? 'Chưa có dữ liệu đủ tin cậy về ' + label + '.' : 'Hãy chọn một câu hỏi có sẵn hoặc thử cách nói ngắn hơn.');
}
