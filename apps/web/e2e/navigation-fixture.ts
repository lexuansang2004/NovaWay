import { acceptedOnboarding } from './accepted-onboarding';
import { expect, type Page } from '@playwright/test';
import type { JourneyRangeProfile } from '@novaway/shared-types';
const TRIP = { id: '00000000-0000-4000-8000-000000000971', vehicle_id: '00000000-0000-4000-8000-000000000972', status: 'active', started_at: '2026-11-01T00:00:00Z', ended_at: null };
const CORS = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' };
const PIXEL = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=', 'base64');
const plans = { provider: 'here', transport_mode: 'scooter', traffic_used: false, routes: [0, 1].map(i => ({ id: 'route-' + i, distance_m: 220 + i * 50, duration_seconds: 90 + i * 30, polyline: [[10.77, 106.7], [10.771, 106.7 + i * 0.0001], [10.772, 106.7]], steps: [{ offset: 0, action: 'depart', direction: '', instruction: 'Đi thẳng' }, { offset: 1, action: 'turn', direction: 'right', instruction: 'Rẽ phải ở giao lộ' }, { offset: 2, action: 'arrive', direction: '', instruction: 'Đến điểm đã chọn' }] })) };
export async function fixture(page: Page, o: { accuracy?: number; failure?: number; errorCode?: string; held?: boolean; noPip?: boolean; share?: boolean; voice?: 'local' | 'cloud'; holdLocation?: boolean; longInstructions?: boolean; safetyPreview?: boolean; controlledSpeech?: boolean; controlledWelcome?: boolean; endSuccess?: boolean; staleRoutes?: number; locationPermission?: PermissionState; vehiclePhoto?: boolean | 'cutout'; vehicleType?: 'car' | 'motorbike'; rangeProfile?: JourneyRangeProfile; hereSpeed?: boolean; reroute?: 'success' | 'held' | 'rate-limit' | 'offline' | 'transient' } = {}) {
  const requests: { path: string; body: Record<string, unknown> }[] = [], errors: string[] = []; let release = () => {};
  page.on('pageerror', e => errors.push(e.message));
  await page.addInitScript(o => {
    sessionStorage.setItem('novaway_web_token', 'synthetic-navigation-session');
    localStorage.setItem('novaway.journey-setup.v1:nav-user', JSON.stringify({ share: o.share ?? false, match: true }));
    Object.defineProperty(navigator.permissions, 'query', { value: async () => ({ state: o.locationPermission ?? 'granted' }) });
    Object.defineProperty(window, '__navProbe', { value: { calls: 0, success: null } });
    const locationProbe = { calls: 0, pending: [] as { success: PositionCallback; error: PositionErrorCallback }[] };
    Object.defineProperty(window, '__locationProbe', { value: locationProbe });
    if (o.voice) {
      const spoken: string[] = [], callbacks: {type:string;index:number;text:string}[] = [];
      const p = { spoken, canceled: 0, callbacks, controlled: !!o.controlledSpeech, active: -1,
        start: () => {}, end: () => {}, fail: () => {}, late: () => {}, finishWelcome: () => {}, welcomeActive: false, overlap: 0 };
      Object.defineProperty(window, '__voiceProbe', { value: p });
      let current: SpeechSynthesisUtterance | null = null;
      const saved: {u:SpeechSynthesisUtterance;start:SpeechSynthesisUtterance['onstart'];end:SpeechSynthesisUtterance['onend']}[]=[];
      class Utterance { text: string; constructor(text: string) { this.text = text; } }
      p.start=()=>{if(current){callbacks.push({type:'start',index:p.active,text:current.text});current.onstart?.({} as SpeechSynthesisEvent);}};
      p.end=()=>{const old=current;if(old){callbacks.push({type:'end',index:p.active,text:old.text});current=null;p.active=-1;old.onend?.({} as SpeechSynthesisEvent);}};
      p.fail=()=>{const old=current;if(old){callbacks.push({type:'error',index:p.active,text:old.text});current=null;p.active=-1;old.onerror?.({error:'synthetic'} as SpeechSynthesisErrorEvent);}};
      p.late=()=>{for(const old of saved){if(old.u===current)continue;callbacks.push({type:'late',index:saved.indexOf(old),text:old.u.text});old.start?.call(old.u,{} as SpeechSynthesisEvent);old.end?.call(old.u,{} as SpeechSynthesisEvent);old.end?.call(old.u,{} as SpeechSynthesisEvent);}};
      const synth = Object.assign(new EventTarget(), { getVoices: () => [{ lang: 'vi-VN', localService: o.voice === 'local', name: 'Synthetic voice' }],
        resume: () => {}, cancel: () => { p.canceled++;const old=current;current=null;p.active=-1;if(old)callbacks.push({type:'cancel',index:saved.findIndex(s=>s.u===old),text:old.text});old?.onerror?.({ error: 'canceled' } as SpeechSynthesisErrorEvent); },
        speak: (u: SpeechSynthesisUtterance) => { if(current||p.welcomeActive)p.overlap++;current=u;p.active=saved.length;spoken.push(u.text);saved.push({u,start:u.onstart,end:u.onend});callbacks.push({type:'command',index:p.active,text:u.text});
          if(!o.controlledSpeech){u.onstart?.({} as SpeechSynthesisEvent);setTimeout(()=>{if(current===u){current=null;p.active=-1;u.onend?.({} as SpeechSynthesisEvent);}},20);}
        },
      });
      if(o.controlledWelcome){
        class FixtureWelcome extends EventTarget {
          play(){p.welcomeActive=true;if(current)p.overlap++;p.finishWelcome=()=>{p.welcomeActive=false;this.dispatchEvent(new Event('ended'));};return Promise.resolve();}
          pause(){p.welcomeActive=false;} currentTime=0;
        }
        Object.defineProperty(window,'Audio',{configurable:true,value:FixtureWelcome});
      }
      Object.defineProperty(window, 'speechSynthesis', { configurable: true, value: synth }); Object.defineProperty(window, 'SpeechSynthesisUtterance', { configurable: true, value: Utterance });
    }
    Object.defineProperty(navigator, 'geolocation', { configurable: true, value: {
      getCurrentPosition: (s: PositionCallback, e: PositionErrorCallback) => { locationProbe.calls++; if (o.holdLocation) locationProbe.pending.push({ success: s, error: e }); else s({ timestamp: Date.now(), coords: { latitude: 10.77, longitude: 106.7, accuracy: o.accuracy ?? 5 } } as GeolocationPosition); },
      watchPosition: (s: PositionCallback) => { const p = (window as unknown as { __navProbe: { calls: number; success: PositionCallback } }).__navProbe; p.calls++; p.success = s; return p.calls; }, clearWatch: () => {},
    } });
    if (o.noPip) Object.defineProperty(window, 'documentPictureInPicture', { value: undefined });
  }, o);
  await page.route('**/api/**', async route => {
    const r = route.request(), path = new URL(r.url()).pathname;
    if (r.method() === 'OPTIONS') return route.fulfill({ headers: CORS, body: '' });
    const json = (body: unknown, status = 200) => route.fulfill({ status, headers: CORS, contentType: 'application/json', body: JSON.stringify(body) });
    if (r.method() === 'POST') requests.push({ path, body: r.postDataJSON() });
    if (path === '/api/auth/me') return json({ id: 'nav-user', email: 'nav@example.com', onboarding: acceptedOnboarding });
    if (path === '/api/trips') return json({ trips: [TRIP] });
    if (path === '/api/trips/' + TRIP.id) return json(TRIP);
    if (o.endSuccess && path === '/api/trips/' + TRIP.id + '/end') return json({...TRIP,status:'ended',ended_at:new Date().toISOString()});
    if (path === '/api/vehicles/' + TRIP.vehicle_id + '/journey-photo') {
      if (o.rangeProfile) return json({
        brand_model: 'Xe mẫu QA', photo: null, range_profile: o.rangeProfile,
        road_profile: { width_mm: 700, length_mm: 1943, geometry_confirmed: true },
      });
      if (o.vehicleType) return json({ brand_model: 'Xe mẫu QA', vehicle_type: o.vehicleType, photo: null });
      return json(o.vehiclePhoto ? {
        brand_model: 'Xe mẫu QA',
        photo: 'data:image/png;base64,' + PIXEL.toString('base64'),
        ...(o.vehiclePhoto === 'cutout' ? { photo_kind: 'captured', road_profile: { scene_style: 'photo' } } : { overhead_photo: 'data:image/png;base64,' + PIXEL.toString('base64') }),
      } : { brand_model: null, photo: null });
    }
    if (path === '/api/navigation/status') return json({ enabled: true, provider: 'here' });
    if (path === '/api/navigation/destinations') return json({ items: [{ id: 'public', label: 'Địa điểm công cộng mẫu', position: { lat: 10.772, lng: 106.7 } }] });
    if (path === '/api/navigation/routes') {
      const count = requests.filter(entry => entry.path === path).length;
      if (count <= (o.staleRoutes ?? 0)) return json({ error_code: 'NAV_ORIGIN_STALE' }, 400);
      if (count > 1 && o.reroute) {
        if (o.reroute === 'held') await new Promise<void>(resolve => { release = resolve; });
        if (o.reroute === 'rate-limit') return json({ error_code: 'RATE_LIMITED' }, 429);
        if (o.reroute === 'offline' || (o.reroute === 'transient' && count === 2)) return json({ error_code: 'NAVIGATION_UNAVAILABLE' }, 503);
        const { origin, destination } = r.postDataJSON();
        return json({ ...plans, routes: [{ ...plans.routes[0], id: 'new-route', duration_seconds: 420,
          polyline: [[origin.lat, origin.lng], [origin.lat + 0.0007, origin.lng], [destination.lat, destination.lng]],
          steps: [plans.routes[0].steps[0], { offset: 1, action: 'turn', direction: 'left', instruction: 'Rẽ trái theo tuyến mới' }, plans.routes[0].steps[2]],
        }] });
      }
      if (o.hereSpeed) return json({ ...plans, routes: [{ ...plans.routes[0], here_speed_limits: [
        { from_offset: 0, to_offset: 1, kmh: 40 }, { from_offset: 1, to_offset: 2, kmh: 30 },
      ] }] });
      if (o.held) await new Promise<void>(r => { release = r; }); return o.failure ? json({ error_code: o.errorCode, message: 'private upstream detail' }, o.failure) : json(o.safetyPreview ? {...plans,routes:[{...plans.routes[0],distance_m:2224,polyline:[[10.77,106.7],[10.78,106.7],[10.79,106.7]],steps:plans.routes[0].steps}]} : o.longInstructions ? { ...plans, routes: plans.routes.map(r => ({ ...r, steps: r.steps.map((s, i) => i === 1 ? { ...s, instruction: 'Rẽ phải vào đường mẫu có tên dài để kiểm tra xuống dòng; mở phần chi tiết để đọc toàn bộ chỉ dẫn của tuyến đường này. '.repeat(3) } : s) })) } : plans); }
    return json({ vehicles: [] });
  });
  // Local and deployed builds use different paths for the same map resources.
  await page.route(/(?:maps\.hereapi\.com|\/here)\/v3\/copyright\?/, r => r.fulfill({ headers: CORS, contentType: 'application/json', body: JSON.stringify({ copyrights: { base: [{ label: 'Synthetic fixture', minLevel: 0, maxLevel: 30, boundingBoxes: [] }] }, resources: { base: { styles: { 'explore.day': ['base'], 'explore.night': ['base'], 'explore.satellite.day': ['base'] } } } }) }));
  await page.route(/(?:maps\.hereapi\.com|\/here)\/v3\/base\//, r => r.fulfill({ headers: CORS, contentType: 'image/png', body: PIXEL }));
  await page.routeWebSocket('**/socket.io/**', ws => { ws.send('0{"sid":"nav","upgrades":[],"pingInterval":25000,"pingTimeout":20000}'); ws.onMessage(raw => { if (String(raw).startsWith('40/realtime,')) { ws.send('40/realtime,{"sid":"nav-room"}'); ws.send('42/realtime,["connection:ready",{"authenticated":true}]'); } }); });
  await page.goto(o.safetyPreview?'/journey-safety.html':'/start-trip'); await expect(page.getByRole('button', { name: 'Đi đến đâu?', exact: true })).toBeVisible();
  return { requests, errors, release: () => release() };
}
export async function search(page: Page) {
  await page.getByRole('button', { name: 'Đi đến đâu?', exact: true }).click();
  await page.getByLabel('Địa điểm hoặc địa chỉ ở Việt Nam', { exact: true }).fill('Địa điểm công cộng');
  await page.getByRole('button', { name: 'Tìm điểm đến', exact: true }).click();
  await page.getByRole('button', { name: 'Địa điểm công cộng mẫu', exact: true }).click();
  await page.getByRole('button', { name: 'Tính tuyến đường', exact: true }).click();
}
export async function sample(page: Page, lat: number, accuracy = 5, heading?: number, lng = 106.7) {
  await page.evaluate(({ lat, lng, accuracy, heading }) => { (window as unknown as { __navProbe: { success: PositionCallback } }).__navProbe.success?.({ timestamp: Date.now(), coords: { latitude: lat, longitude: lng, accuracy, speed: 2, heading } } as GeolocationPosition); }, { lat, lng, accuracy, heading });
}
