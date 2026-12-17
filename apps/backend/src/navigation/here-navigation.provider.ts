import { HttpException, HttpStatus, UnprocessableEntityException } from '@nestjs/common';
import { decode } from '@here/flexpolyline';
import type { HereRouteSpeed } from '@novaway/shared-types';
import { NavPlace, NavPlan, NavPoint, NavRoute, NavStep, NavigationProvider } from './navigation-provider';
import { navigationInstructionsUnavailable, navigationUnavailable } from './navigation-errors';

type RecordValue = Record<string, unknown>;
const object = (v: unknown): RecordValue => v && typeof v === 'object' && !Array.isArray(v) ? v as RecordValue : {};
const text = (v: unknown, max = 400): string => typeof v === 'string' ? v.replace(/<[^>]*>/g, '').trim().slice(0, max) : '';
const number = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v >= 0;
const validPoint = (p: NavPoint) => Number.isFinite(p.lat) && Number.isFinite(p.lng) && Math.abs(p.lat) <= 90 && Math.abs(p.lng) <= 180;
const noRoute = () => new UnprocessableEntityException({ error_code: 'NAV_ROUTE_NOT_FOUND', message: 'Chưa tìm được tuyến phù hợp với phương tiện. Hãy chọn điểm đến khác.' });

function appendSpeedLimits(limits: HereRouteSpeed[], payload: unknown, base: number, end: number) {
  if (!Array.isArray(payload) || payload.length > end + 1) return;
  const spans = payload.map(object);
  const offsets = spans.map(span => typeof span.offset === 'number' ? span.offset : NaN);
  if (offsets.some((offset, i) => !Number.isInteger(offset) || offset < 0 || offset > end || (i > 0 && offset <= offsets[i - 1]))) return;
  for (const [i, span] of spans.entries()) {
    if (!number(span.maxSpeed)) continue;
    // HERE maxSpeed uses m/s. A missing or unlimited span leaves a gap.
    const kmh = Math.round(span.maxSpeed * 3.6);
    const from_offset = base + offsets[i];
    const to_offset = base + (offsets[i + 1] ?? end);
    if (kmh < 1 || kmh > 200 || from_offset >= to_offset) continue;
    const last = limits.at(-1);
    if (last?.to_offset === from_offset && last.kmh === kmh) last.to_offset = to_offset;
    else limits.push({ from_offset, to_offset, kmh });
  }
}

export class HereNavigationProvider implements NavigationProvider {
  constructor(private readonly token: string, private readonly transport: typeof fetch = fetch) {}
  private async request(path: string, params: URLSearchParams): Promise<RecordValue> {
    params.set('apiKey', 'local-budget-proxy');
    try {
      const response = await this.transport(`http://127.0.0.1:5173/here/navigation/${path}?${params}`, {
        headers: { 'x-novaway-navigation': this.token }, redirect: 'error', signal: AbortSignal.timeout(14000),
      });
      if (response.status === 429) {
        const budget = response.headers.get('x-novaway-budget-exhausted') === '1';
        throw new HttpException({ error_code: budget ? 'NAV_BUDGET_EXHAUSTED' : 'RATE_LIMITED', message: budget ? 'Đã đạt giới hạn yêu cầu chỉ đường của bản chạy này. Không gửi thêm yêu cầu để tránh phát sinh phí.' : 'Dịch vụ chỉ đường đang giới hạn tần suất. Hãy thử lại sau.' }, HttpStatus.TOO_MANY_REQUESTS);
      }
      if (!response.ok) throw navigationUnavailable();
      return object(await response.json());
    } catch (error) { if (error instanceof HttpException) throw error; throw navigationUnavailable(); }
  }
  async destinations(query: string, at?: NavPoint): Promise<NavPlace[]> {
    if (at && !validPoint(at)) throw navigationUnavailable();
    const params = new URLSearchParams({ q: query, in: 'countryCode:VNM', limit: '5', lang: 'vi-VN' });
    if (at) params.set('at', `${at.lat},${at.lng}`);
    const body = await this.request(at ? 'discover' : 'geocode', params);
    if (!Array.isArray(body.items)) throw navigationUnavailable();
    const items: NavPlace[] = [];
    for (const raw of body.items.slice(0, 20)) {
      const item = object(raw), address = object(item.address), score = object(item.scoring).queryScore;
      if (!at && score !== undefined && (!number(score) || score < 0.7 || score > 1)) continue;
      const access = Array.isArray(item.access) ? item.access.map(object).find(p => validPoint(p as unknown as NavPoint)) : undefined;
      const p = access ?? object(item.position), position = { lat: p.lat as number, lng: p.lng as number }, id = text(item.id, 512);
      const title = text(item.title || address.label), addressLabel = text(address.label);
      const label = text(at && addressLabel ? addressLabel.includes(title) ? addressLabel : title + ' · ' + addressLabel : title);
      if (typeof position.lat !== 'number' || typeof position.lng !== 'number' || !validPoint(position) || !id || !label || (address.countryCode && address.countryCode !== 'VNM') || items.some(v => v.id === id)) continue;
      items.push({ id, label, position }); if (items.length === 5) break;
    }
    return items;
  }
  async routes(mode: 'car' | 'scooter', origin: NavPoint, destination: NavPoint): Promise<NavPlan> {
    const params = new URLSearchParams({ origin: `${origin.lat},${origin.lng}`, destination: `${destination.lat},${destination.lng}`, transportMode: mode, routingMode: 'fast',
      return: 'polyline,summary,actions,instructions', spans: 'maxSpeed', alternatives: '2', lang: 'vi', units: 'metric', departureTime: 'any', 'traffic[mode]': 'disabled' });
    if (mode === 'scooter') { params.set('scooter[allowHighway]', 'false'); params.set('avoid[features]', 'controlledAccessHighway'); }
    const body = await this.request('routes', params);
    if (!Array.isArray(body.routes)) throw navigationUnavailable();
    const routes: NavRoute[] = []; let invalidInstructions = false;
    for (const [index, raw] of body.routes.slice(0, 3).entries()) {
      const row = object(raw); if (!Array.isArray(row.sections) || !row.sections.length || row.sections.length > 40) continue;
      const notices = [row, ...row.sections.map(object)].flatMap(v => Array.isArray(v.notices) ? v.notices : []).map(object);
      if (notices.some(n => n.severity === 'critical' || /violated.*(?:vehicle|access|restriction)|(?:vehicle|access|turn)Restriction/i.test(String(n.code)) || (mode === 'scooter' && /highway/i.test(String(n.code)) && /avoid|violat/i.test(String(n.code))))) continue;
      const polyline: [number, number][] = [], steps: NavStep[] = []; let distance = 0, duration = 0, valid = true;
      const speedLimits: HereRouteSpeed[] = [];
      for (const rawSection of row.sections) {
        const section = object(rawSection), summary = object(section.summary), transport = object(section.transport);
        if (typeof section.polyline !== 'string' || section.polyline.length > 1000000 || !number(summary.length) || !number(summary.duration) || transport.mode !== mode) { valid = false; break; }
        if (typeof section.language !== 'string' || !['vi', 'vi-vn'].includes(section.language.toLowerCase())) { invalidInstructions = true; valid = false; break; }
        let points: [number, number][];
        try { points = decode(section.polyline).polyline.map(p => [p[0], p[1]]); } catch { valid = false; break; }
        if (points.length < 2 || points.length + polyline.length > 20000 || points.some(p => !validPoint({ lat: p[0], lng: p[1] }))) { valid = false; break; }
        if (polyline.length && Math.hypot(polyline.at(-1)![0] - points[0][0], polyline.at(-1)![1] - points[0][1]) > 0.0002) { valid = false; break; }
        const base = Math.max(0, polyline.length - 1); polyline.push(...(polyline.length ? points.slice(1) : points)); distance += summary.length; duration += summary.duration;
        appendSpeedLimits(speedLimits, section.spans, base, points.length - 1);
        if (!Array.isArray(section.actions) || section.actions.length > 2000) { valid = false; break; }
        for (const rawStep of section.actions) {
          const step = object(rawStep), offset = step.offset;
          if (!Number.isInteger(offset) || (offset as number) < 0 || (offset as number) >= points.length) { valid = false; break; }
          const action = text(step.action, 60); if (!action) { valid = false; break; }
          const instruction = text(step.instruction);
          if (!instruction) { invalidInstructions = true; valid = false; break; }
          steps.push({ offset: base + (offset as number), action, direction: text(step.direction, 40), instruction });
        }
        if (!valid || steps.length > 2000) { valid = false; break; }
      }
      if (valid && polyline.length >= 2 && steps.length && distance <= 1000000 && duration <= 604800) {
        routes.push({ id: text(row.id, 100) || `route-${index}`, distance_m: distance, duration_seconds: duration, polyline, steps: steps.sort((a, b) => a.offset - b.offset),
          ...(speedLimits.length ? { here_speed_limits: speedLimits } : {}) });
      }
    }
    if (!routes.length) throw invalidInstructions ? navigationInstructionsUnavailable() : noRoute();
    return { provider: 'here', transport_mode: mode, traffic_used: false, routes };
  }
}
