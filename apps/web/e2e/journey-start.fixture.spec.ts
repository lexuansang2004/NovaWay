import { acceptedOnboarding } from './accepted-onboarding';
import { expect, test, type Page, type WebSocketRoute } from '@playwright/test';
import { expectOriginalFrame } from './camera-preview-checks';
interface Options { rateLimited?: boolean; rejectRealtime?: boolean }
const API_ORIGIN = 'http://127.0.0.1:5319';
const SOCKET_ORIGIN = 'ws://127.0.0.1:5319';
const TOKEN = 'fixture-journey-start-token';
const NAMESPACE = '/realtime';
const DESTINATION = { id: 'public', label: 'Địa điểm công cộng mẫu', position: { lat: 10.772, lng: 106.7 } };
const PLAN = { provider: 'here', transport_mode: 'scooter', traffic_used: false, routes: [{
  id: 'route-0', distance_m: 220, duration_seconds: 90,
  polyline: [[10.77, 106.7], [10.771, 106.7], [10.772, 106.7]],
  steps: [{ offset: 0, action: 'depart', direction: '', instruction: 'Đi thẳng' },
    { offset: 1, action: 'turn', direction: 'right', instruction: 'Rẽ phải ở giao lộ' },
    { offset: 2, action: 'arrive', direction: '', instruction: 'Đến điểm đã chọn' }],
}] };
type FixtureEvent = { event: string; trip?: string; socket?: number; status?: number; method?: string; path?: string; payload?: unknown };
type FixtureSocket = { id: number; route: WebSocketRoute; authenticated: boolean; ready: boolean; joinedTrip?: string };
// Real application + synthetic REST/geolocation/canvas camera and audio adapter.
// No actual person, private GPS, real HERE key, recognition accuracy or physical speaker claim.
const VEHICLE = { id: '00000000-0000-4000-8000-000000000951', type: 'car', license_plate: 'QA-START-01', brand_model: 'Synthetic', is_active: true };
const CORS = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' };
const PIXEL = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=', 'base64');
interface Options { share?: boolean; match?: boolean;  enrolled?: boolean; accuracy?: number; age?: number; inactive?: boolean; expiry?: number; lateCamera?: boolean; denied?: boolean; permissionPrompt?: boolean; response?: 'reject' | 'lost' | 'unknown' | 'wrong' | 'pending'; exactReady?: boolean; terrain?: TerrainOptions }
interface TerrainOptions {
  response?: 'ok' | 'empty' | 'off-route' | 'invalid' | 'unauthorized' | 'bad-request' | 'error' | 'rate-limit';
  hold?: boolean;
  holdEnd?: boolean;
  holdSpeech?: boolean;
  controls?: boolean;
  lease?: boolean;
}
const TERRAIN_BBOX = '10.7699,106.6999,10.7721,106.7001';
const TERRAIN_POINT = { id: '00000000-0000-4000-8000-000000000052', location: { lat: 10.7715, lng: 106.7 }, severity: 'warning', description: 'Ổ gà mẫu' };
const TERRAIN_LATITUDES = [10.77, 10.7705, 10.7708, 10.7716];
interface Probe { requested: number; stopped: number; streams: MediaStream[]; audio: string[]; releaseCamera: () => void; watches: number; cleared: number[] }
async function fixture(page: Page, options: Options = {}) {
  const writes: { path: string; body: Record<string, unknown>; token?: string }[] = [];
  let current: { id: string; vehicle_id: string; status: string; started_at: string; presentation_only: boolean; ended_at?: string } | null = null;
  let releasePost = () => {};
  const heldTerrain: (() => void)[] = [];
  let releaseEnd = () => {};
  const events: FixtureEvent[] = [];
  const sockets = new Set<FixtureSocket>();
  let sequence = 0;
  let navigationTrip: string | undefined;
  const activeTrip = () => current?.status === 'active' && options.response !== 'wrong'
    && (options.response !== 'unknown' || options.exactReady) ? current : null;
  const sendEvent = (socket: FixtureSocket, name: string, payload: unknown) => {
    socket.route.send('42' + NAMESPACE + ',' + JSON.stringify([name, payload]));
  };
  const allowReady = (socket: FixtureSocket) => {
    const trip = activeTrip();
    if (!trip || navigationTrip !== trip.id || !socket.authenticated || socket.ready) return;
    socket.ready = true;
    const payload = { authenticated: true };
    sendEvent(socket, 'connection:ready', payload);
    events.push({ event: 'connection:ready', socket: socket.id, trip: trip.id, payload });
  };
  const publishLocation = (joinedTrip: string, eventTrip = joinedTrip) => {
    const recipients = [...sockets].filter(socket => socket.joinedTrip === joinedTrip);
    if (activeTrip()?.id !== joinedTrip) return 0;
    for (const socket of recipients) {
      sendEvent(socket, 'location:broadcast', { trip_id: eventTrip, vehicle_id: VEHICLE.id,
        latitude: 10.77, longitude: 106.7, speed_kmh: 31, timestamp: new Date().toISOString() });
      events.push({ event: 'location:broadcast', socket: socket.id, trip: eventTrip });
    }
    return recipients.length;
  };
  await page.routeWebSocket(url => url.origin === SOCKET_ORIGIN && url.pathname === '/socket.io/'
    && url.searchParams.get('EIO') === '4' && url.searchParams.get('transport') === 'websocket', route => {
    const socket: FixtureSocket = { id: ++sequence, route, authenticated: false, ready: false };
    sockets.add(socket);
    events.push({ event: 'engine:open', socket: socket.id, path: new URL(route.url()).pathname });
    route.send('0' + JSON.stringify({ sid: 'start-' + socket.id, upgrades: [], pingInterval: 25000, pingTimeout: 20000, maxPayload: 1000000 }));
    const heartbeat = setInterval(() => route.send('2'), 25000);
    heartbeat.unref();
    route.onClose(() => {
      clearInterval(heartbeat);
      events.push({ event: 'transport:close', socket: socket.id, trip: socket.joinedTrip });
      sockets.delete(socket);
    });
    route.onMessage(raw => {
      const frame = String(raw);
      if (frame === '3') return;
      if (frame === '41' + NAMESPACE + ',') {
        events.push({ event: 'namespace:disconnect', socket: socket.id, trip: socket.joinedTrip });
        socket.joinedTrip = undefined;
        socket.authenticated = false;
        socket.ready = false;
        return;
      }
      try {
        const connect = '40' + NAMESPACE + ',';
        if (frame.startsWith(connect) && !socket.authenticated) {
          const auth = JSON.parse(frame.slice(connect.length));
          route.send(connect + JSON.stringify({ sid: 'realtime-' + socket.id }));
          if (auth?.token !== TOKEN || options.rejectRealtime) {
            sendEvent(socket, 'connection:rejected', { error_code: 'UNAUTHORIZED' });
            events.push({ event: 'connection:rejected', socket: socket.id });
            route.close();
            return;
          }
          socket.authenticated = true;
          events.push({ event: 'namespace:authenticated', socket: socket.id });
          allowReady(socket);
          return;
        }
        const message = '42' + NAMESPACE + ',';
        if (frame.startsWith(message)) {
          const [name, body] = JSON.parse(frame.slice(message.length));
          if (name === 'join:trip' && socket.ready && !socket.joinedTrip && activeTrip()
            && body?.trip_id === activeTrip()?.id && Object.keys(body).length === 1) {
            socket.joinedTrip = body.trip_id;
            events.push({ event: 'join:trip', socket: socket.id, trip: body.trip_id, payload: { trip_id: body.trip_id } });
            // The Gateway returns void and this client emits without an acknowledgement callback.
            return;
          }
        }
      } catch {
        // Preserve a diagnostic for malformed packets without retaining credentials or raw frames.
      }
      events.push({ event: 'unexpected:frame', socket: socket.id });
    });
  });
  await page.addInitScript(({ options: o, token }) => {
    sessionStorage.setItem('novaway_web_token', token);
    localStorage.setItem('novaway.journey-setup.v1:start-user', JSON.stringify({ share: o.share ?? true, match: o.match ?? true }));
    Object.defineProperty(window, 'AudioContext', { value: undefined });
    Object.defineProperty(navigator.permissions, 'query', { value: async () => ({ state: o.permissionPrompt ? 'prompt' : 'granted' }) });
    const p: Probe = { requested: 0, stopped: 0, streams: [], audio: [], releaseCamera: () => {}, watches: 0, cleared: [] };
    Object.defineProperty(window, '__startProbe', { value: p });
    const terrainWatchers = new Map<number, PositionCallback>();
    if (o.terrain) {
      const config = o.terrain;
      let enabled = true;
      let first: number | null = null;
      let step = 0;
      const fixes: { latitude: number; longitude: number; accuracy: number; timestamp: number }[] = [];
      const listeners = new Set<() => void>();
      const speech: { event: string; text: string }[] = [];
      let overlaps = 0;
      let playing: SpeechSynthesisUtterance | null = null;
      const callbacks = (event: string, utterance: SpeechSynthesisUtterance) => speech.push({ event, text: utterance.text });
      class FixtureUtterance { text: string; constructor(text: string) { this.text = text; } }
      const synth = Object.assign(new EventTarget(), {
        getVoices: () => [{ lang: 'vi-VN', localService: true }],
        resume: () => {},
        cancel: () => {
          if (playing) callbacks('cancel', playing);
          playing = null;
        },
        speak: (utterance: SpeechSynthesisUtterance) => {
          if (playing) overlaps++;
          playing = utterance;
          callbacks('command', utterance);
          queueMicrotask(() => {
            if (playing !== utterance) return;
            callbacks('start', utterance);
            utterance.onstart?.({} as SpeechSynthesisEvent);
            if (playing !== utterance || config.holdSpeech) return;
            playing = null;
            callbacks('end', utterance);
            utterance.onend?.({} as SpeechSynthesisEvent);
          });
        },
      });
      Object.defineProperty(window, 'SpeechSynthesisUtterance', { configurable: true, value: FixtureUtterance });
      Object.defineProperty(window, 'speechSynthesis', { configurable: true, value: synth });
      const emit = (latitude: number, accuracy = 5) => {
        if (!enabled || !terrainWatchers.size) return false;
        const fix = { latitude, longitude: 106.7, accuracy, timestamp: Date.now() };
        first ??= fix.timestamp;
        fixes.push(fix);
        for (const watcher of terrainWatchers.values()) watcher({ timestamp: fix.timestamp, coords: { ...fix, speed: 2 } } as unknown as GeolocationPosition);
        return true;
      };
      const revoke = () => {
        enabled = false;
        for (const listener of listeners) listener();
        listeners.clear();
      };
      if (config.lease !== false) Object.defineProperty(window, '__novawayTerrainDemo', { value: {
        mode: 'SYNTHETIC_TERRAIN_DEMO', version: 1, runId: crypto.randomUUID(),
        hazard: { lat: 10.7715, lng: config.response === 'off-route' ? 106.7001 : 106.7, severity: 'warning', kind: 'pothole' },
        active: () => enabled, startedAt: () => first,
        ownsSession: (user: string, bearer: string) => user === 'start-user' && bearer === token,
        ownsFix: (fix: typeof fixes[number]) => fixes.some(f => f.timestamp === fix.timestamp &&
          f.latitude === fix.latitude && f.longitude === fix.longitude && f.accuracy === fix.accuracy),
        onRevoke: (listener: () => void) => { listeners.add(listener); return () => listeners.delete(listener); },
      } });
      Object.defineProperty(window, '__terrainFixture', { value: { emit, revoke, evidence: () => ({ fixes, speech, overlaps, watches: terrainWatchers.size }) } });
      if (config.controls) window.addEventListener('DOMContentLoaded', () => {
        const panel = document.createElement('aside');
        panel.setAttribute('aria-label', 'Vị trí mẫu QA');
        panel.style.cssText = 'position:fixed;left:12px;bottom:12px;z-index:1000;display:flex;gap:8px;padding:6px;background:#0f172a;color:white';
        const next = document.createElement('button');
        const off = document.createElement('button');
        const samples = [10.77, 10.7705, 10.7708, 10.7716];
        next.textContent = 'Mẫu GPS QA 1 / 4';
        next.onclick = () => {
          if (!emit(samples[step])) return;
          step++;
          next.disabled = step === samples.length;
          next.textContent = next.disabled ? 'Đã cấp 4 mẫu GPS QA' : 'Mẫu GPS QA ' + (step + 1) + ' / 4';
        };
        off.textContent = 'Tắt fixture địa hình';
        off.onclick = () => { revoke(); panel.remove(); };
        panel.append(next, off);
        document.body.append(panel);
      });
    }
    Object.defineProperty(navigator, 'geolocation', { value: {
      getCurrentPosition: (success: PositionCallback) => success({ timestamp: Date.now() - (o.age ?? 0), coords: { latitude: 10.77, longitude: 106.7, accuracy: o.accuracy ?? 8 } } as GeolocationPosition),
      watchPosition: (success: PositionCallback) => {
        const id = ++p.watches;
        if (o.terrain) terrainWatchers.set(id, success);
        return id;
      },
      clearWatch: (id: number) => { p.cleared.push(id); terrainWatchers.delete(id); },
    } });
    navigator.mediaDevices.getUserMedia = async () => {
      p.requested++; if (o.denied) throw new DOMException('synthetic denial', 'NotAllowedError');
      if (o.lateCamera) await new Promise<void>(r => { p.releaseCamera = r; });
      const c = document.createElement('canvas'); c.width = 640; c.height = 480; const ctx = c.getContext('2d')!;
      for (const [color, x, y] of [['red', 0, 0], ['blue', 320, 0], ['lime', 0, 240], ['yellow', 320, 240]] as const) {
        ctx.fillStyle = color; ctx.fillRect(x, y, 320, 240);
      }
      const s = c.captureStream(10); s.getTracks().forEach(t => { const stop = t.stop.bind(t); t.stop = () => { p.stopped++; stop(); }; }); p.streams.push(s); return s;
    };
    class FixtureAudio extends EventTarget {
      constructor(url: string) { super(); p.audio.push(url); }
      play() { queueMicrotask(() => this.dispatchEvent(new Event('ended'))); return Promise.resolve(); }
      pause() {}
    }
    Object.defineProperty(window, 'Audio', { value: FixtureAudio });
  }, { options, token: TOKEN });
  await page.route(API_ORIGIN + '/api/**', async route => {
    const r = route.request(), path = new URL(r.url()).pathname;
    if (r.method() === 'OPTIONS') return route.fulfill({ headers: CORS, body: '' });
    const json = (value: unknown, status = 200) => route.fulfill({ status, headers: CORS, contentType: 'application/json', body: JSON.stringify(value) });
    const method = r.method();
    const authorized = r.headers().authorization === 'Bearer ' + TOKEN;
    const unauthorized = () => json({ statusCode: 401, message: 'Unauthorized' }, 401);
    if (path === '/api/navigation/status' && method === 'GET') {
      if (!authorized) {
        events.push({ event: 'navigation:status', status: 401, method, path });
        return unauthorized();
      }
      const trip = activeTrip();
      const body = trip ? { enabled: true, provider: 'here' } : { enabled: false, provider: null };
      await route.fulfill({ status: 200, headers: { ...CORS, 'cache-control': 'no-store' }, json: body });
      events.push({ event: 'navigation:status', trip: trip?.id, status: 200, method, path, payload: body });
      navigationTrip = trip?.id;
      for (const socket of sockets) allowReady(socket);
      return;
    }
    if (path === '/api/terrain-warnings' && options.terrain) {
      const trip = activeTrip();
      const bbox = new URL(r.url()).searchParams.get('bbox');
      const result = options.terrain.response;
      const status = !authorized || !trip || result === 'unauthorized' ? 401
        : method !== 'GET' || bbox !== TERRAIN_BBOX || result === 'bad-request' ? 400
        : result === 'error' ? 500 : result === 'rate-limit' ? 429 : 200;
      const row = { ...TERRAIN_POINT, location: { ...TERRAIN_POINT.location, lng: result === 'off-route' ? 106.7001 : 106.7 } };
      const body = status !== 200
        ? { error_code: { 400: 'VALIDATION_ERROR', 401: 'UNAUTHORIZED', 429: 'TOO_MANY_REQUESTS', 500: 'INTERNAL_ERROR' }[status], message: 'Terrain fixture' }
        : { warnings: result === 'empty' ? [] : [result === 'invalid' ? { ...row, location: { lat: 'bad', lng: 106.7 } } : row] };
      events.push({ event: 'terrain:request', trip: trip?.id, method, path, payload: { bbox, authorized }, status });
      if (options.terrain.hold) await new Promise<void>(resolve => { heldTerrain.push(resolve); });
      try {
        await route.fulfill({ status, headers: { ...CORS, 'cache-control': 'no-store', ...(status === 429 ? { 'Retry-After': '5', 'access-control-expose-headers': 'Retry-After' } : {}) }, json: body });
        events.push({ event: 'terrain:response', trip: trip?.id, status, payload: body });
      } catch {
        events.push({ event: 'terrain:aborted', trip: trip?.id, status });
      }
      return;
    }
    if (method !== 'GET') writes.push({ path, body: r.postDataJSON(), token: r.headers().authorization });
    if (path === '/api/auth/me') return json({ id: 'start-user', email: 'start.fixture@example.com', onboarding: acceptedOnboarding });
    if (path === '/api/vehicles') return json({ vehicles: [{ ...VEHICLE, is_active: !options.inactive }] });
    if (path === '/api/vehicles/' + VEHICLE.id + '/journey-photo') {
      if (!authorized) return unauthorized();
      return json({ brand_model: VEHICLE.brand_model, photo: null });
    }
    if (path === '/api/driver-identity/profile') return json({ enabled: true, enrolled: options.enrolled ?? true, expires_at: new Date(Date.now() + (options.expiry ?? 60000)).toISOString(), retention_days: 30, presentation_only: true });
    if (path === '/api/trips') return json({ trips: current?.status === 'active' && (options.response !== 'unknown' || options.exactReady) ? [current] : [] });
    if (path === '/api/driver-identity/trips/start' && method === 'POST') {
      if (options.rateLimited) return route.fulfill({ status: 429, headers: { ...CORS, 'Retry-After': '12', 'access-control-expose-headers': 'Retry-After' }, contentType: 'application/json', body: JSON.stringify({ message: 'ThrottlerException: Too Many Requests' }) });
      const body = r.postDataJSON(); current = { id: body.request_id, vehicle_id: body.vehicle_id, status: 'active', started_at: new Date().toISOString(), presentation_only: true };
      if (options.response === 'reject') { current = null; return json({ error_code: 'DRIVER_NOT_MATCHED', message: 'Khuôn mặt chưa khớp mẫu đã đăng ký.' }, 403); }
      if (options.response === 'pending') await new Promise<void>(resolve => { releasePost = resolve; });
      if (options.response === 'lost' || options.response === 'unknown') return route.abort();
      const trip = options.response === 'wrong' ? { ...current, id: 'wrong-id' } : current;
      events.push({ event: 'start:response', trip: trip?.id, status: 201, method, path });
      try { return await json(trip, 201); } catch { return; }
    }
    if (current?.status === 'active' && path === '/api/trips/' + current.id + '/end' && method === 'POST') {
      if (!authorized) return unauthorized();
      if (options.terrain) events.push({ event: 'end:request', trip: current.id });
      if (options.terrain?.holdEnd) await new Promise<void>(resolve => { releaseEnd = resolve; });
      current = { ...current, status: 'ended', ended_at: new Date().toISOString() };
      events.push({ event: 'end:response', trip: current.id, status: 200, method, path });
      return json(current);
    }
    if ((path === '/api/navigation/destinations' || path === '/api/navigation/routes') && method === 'POST') {
      if (!authorized) return unauthorized();
      const trip = activeTrip();
      if (!trip || r.postDataJSON()?.trip_id !== trip.id) return json({ error_code: 'NOT_FOUND', message: 'Không tìm thấy chuyến đi.' }, 404);
      events.push({ event: 'navigation:request', trip: trip.id, status: 200, method, path });
      return json(path.endsWith('/destinations') ? { items: [DESTINATION] } : PLAN);
    }
    if (path === '/api/trips/' + current?.id && method === 'GET') {
      if (!current || (options.response === 'unknown' && !options.exactReady)) return json({ error_code: 'NOT_FOUND' }, 404);
      return json(options.response === 'wrong' ? { ...current, vehicle_id: 'wrong-vehicle' } : current);
    }
    events.push({ event: 'unexpected:route', status: 500, method, path });
    return json({ error_code: 'UNEXPECTED_FIXTURE' }, 500);
  });
  await page.route('https://maps.hereapi.com/v3/copyright?*', route => route.fulfill({ headers: CORS, contentType: 'application/json', body: JSON.stringify({ copyrights: { base: [{ label: 'Synthetic fixture', minLevel: 0, maxLevel: 30, boundingBoxes: [] }] }, resources: { base: { styles: { 'explore.day': ['base'], 'explore.night': ['base'], 'explore.satellite.day': ['base'] } } } }) }));
  await page.route('https://maps.hereapi.com/v3/base/**', route => route.fulfill({ headers: CORS, contentType: 'image/png', body: PIXEL }));
  await page.goto('/start-trip?start=1'); await expect(page.getByRole('combobox')).toBeVisible();
  if (!options.inactive) await page.getByRole('button', { name: 'Tiếp tục đối chiếu', exact: true }).click();
  return { writes, options, events, publishLocation, openSockets: () => sockets.size, releasePost: () => releasePost(), releaseTerrain: (index = 0) => heldTerrain[index]?.(), releaseEnd: () => releaseEnd() };
}
const probe = (page: Page) => page.evaluate(() => { const p = (window as unknown as { __startProbe: Probe }).__startProbe; return { requested: p.requested, stopped: p.stopped, live: p.streams.flatMap(s => s.getTracks()).filter(t => t.readyState === 'live').length, audio: p.audio }; });
const openButton = (page: Page) => page.getByRole('button', { name: 'Xác thực tài xế và bắt đầu', exact: true });
async function capture(page: Page) { await openButton(page).click(); }
test.describe('TRIP-W02 local matched journey UI', () => {
  test('429 closes camera, shows a Vietnamese wait and countdown without retrying', async ({ page }) => {
    await page.clock.install();
    const f = await fixture(page, { rateLimited: true }); await capture(page);
    await page.clock.fastForward(6000);
    await expect(page.getByRole('status', { name: 'Trạng thái bắt đầu chuyến' })).toContainText('Vui lòng chờ');
    await expect(page.getByRole('timer')).toContainText('giây'); await expect(openButton(page)).toBeDisabled();
    expect(f.writes).toHaveLength(1); expect((await probe(page)).live).toBe(0); expect((await probe(page)).audio).toEqual([]);
    await page.evaluate(() => { Object.defineProperty(document, 'hidden', { configurable: true, value: true }); document.dispatchEvent(new Event('visibilitychange')); });
    await expect(page.getByRole('status', { name: 'Trạng thái bắt đầu chuyến' })).toContainText('Vui lòng chờ');
    await page.clock.fastForward(13000); await expect(openButton(page)).toBeEnabled();
    expect(f.writes).toHaveLength(1); expect((await probe(page)).requested).toBe(1);
    await expect(page.getByText(/Too Many Requests|ThrottlerException/)).toHaveCount(0);
  });
  for (const mirrored of [true, false]) test(`preview mirror=${mirrored} keeps original matching pixels`, async ({ page }) => {
    const f = await fixture(page); await openButton(page).click();
    const flip = page.getByRole('button', { name: 'Lật ngang hình xem trước', exact: true });
    await expect(flip).toHaveAttribute('aria-pressed', 'true');
    if (!mirrored) await flip.click();
    await expect(flip).toHaveAttribute('aria-pressed', String(mirrored));
    expect(await page.locator('video').evaluate(v => getComputedStyle(v).transform)).toBe(mirrored ? 'matrix(-1, 0, 0, 1, 0, 0)' : 'none');
    await expect(flip).toHaveCount(0);
    await expect(page.getByRole('status', { name: 'Xác nhận chuyến đi' })).toContainText('xác nhận bắt đầu chuyến đi');
    for (const frame of f.writes[0].body.frames as string[]) await expectOriginalFrame(page, frame);
    expect((await probe(page)).requested).toBe(1); expect((await probe(page)).live).toBe(0);
  });
  test('driver matching keeps its own consent', async ({ page }) => {
    const f = await fixture(page, { match: false });
    await expect(page.getByText('Cần đồng ý đối chiếu tài xế trong thiết lập thiết bị.')).toBeVisible();
    await expect(openButton(page)).toBeDisabled(); expect((await probe(page)).requested).toBe(0); expect(f.writes).toEqual([]);
  });
  test('GPS sharing is optional for camera matching', async ({ page }) => {
    const f = await fixture(page, { share: false });
    await expect(openButton(page)).toBeEnabled();
    expect(f.writes).toEqual([]);
  });
  test('a missing browser grant sends camera setup back to onboarding without prompting mid-trip', async ({ page }) => {
    const f = await fixture(page, { permissionPrompt: true });
    await openButton(page).click();
    await expect(page.getByRole('status', { name: 'Trạng thái bắt đầu chuyến' })).toContainText('Cần cấp quyền camera');
    await expect(page.getByRole('link', { name: 'Thiết lập thiết bị', exact: true })).toHaveAttribute('href', '/setup?journey=1');
    expect((await probe(page)).requested).toBe(0); expect(f.writes).toEqual([]);
  });
  test('missing reference blocks camera', async ({ page }) => {
    const f = await fixture(page, { enrolled: false }); await expect(page.getByText('Chưa thể xác thực tài xế', { exact: true })).toBeVisible();
    await expect(openButton(page)).toBeDisabled(); expect(f.writes).toEqual([]); expect((await probe(page)).requested).toBe(0);
  });
  test('inactive vehicle cannot advance to camera', async ({ page }) => {
    const f = await fixture(page, { inactive: true }); await page.getByRole('combobox').selectOption(VEHICLE.id);
    await expect(page.getByRole('button', { name: 'Tiếp tục đối chiếu' })).toBeDisabled();
    expect((await probe(page)).requested).toBe(0); expect(f.writes).toEqual([]);
  });
  test('three RAM captures, one exact POST, confirmed parent greeting and observer refresh', async ({ page }) => {
    const f = await fixture(page, { accuracy: 90 }); await capture(page);
    expect(f.writes).toEqual([]); expect((await probe(page)).audio).toEqual([]);
    await expect(page.locator('.maplibregl-canvas')).toHaveCount(0);
    await expect(page.getByRole('status', { name: 'Xác nhận chuyến đi' })).toContainText('xác nhận bắt đầu chuyến đi');
    expect(f.writes).toHaveLength(1); const w = f.writes[0]; expect(w.path).toBe('/api/driver-identity/trips/start'); expect(w.token).toBe('Bearer fixture-journey-start-token');
    expect(Object.keys(w.body).sort()).toEqual(['request_id', 'vehicle_id', 'frames', 'consent', 'presentation_consent'].sort());
    expect(w.body.request_id).toMatch(/^[a-f0-9-]{36}$/); expect(w.body.vehicle_id).toBe(VEHICLE.id); expect(w.body.consent).toBe(true); expect(w.body.presentation_consent).toBe(true);
    expect(w.body.frames).toHaveLength(3); expect((await probe(page)).audio).toEqual(['/audio/journey-welcome-vi-en.wav']);
    await expect.poll(() => page.evaluate(() => (window as unknown as { __startProbe: Probe }).__startProbe.watches)).toBe(1);
    expect(await page.evaluate(() => Object.keys(localStorage).sort())).toEqual([
      'novaway.device-permission.v1:camera', 'novaway.device-permission.v1:geolocation', 'novaway.journey-setup.v1:start-user',
    ]);
    expect(await page.evaluate(() => Object.keys(sessionStorage))).toEqual(['novaway_web_token']);
  });
  test('mismatch has no greeting and releases all captures', async ({ page }) => {
    const f = await fixture(page, { response: 'reject' }); await capture(page);
    await expect(page.getByRole('status', { name: 'Trạng thái bắt đầu chuyến' })).toContainText('chưa khớp');
    expect(f.writes).toHaveLength(1); expect((await probe(page)).audio).toEqual([]); expect((await probe(page)).live).toBe(0); await expect(openButton(page)).toBeEnabled();
    await expect(page.getByRole('button', { name: 'Đối chiếu và bắt đầu', exact: true })).toHaveCount(0);
  });
  test('lost POST response reconciles exact id, greets once without another POST', async ({ page }) => {
    const f = await fixture(page, { response: 'lost' }); await capture(page);
    await expect(page.getByRole('status', { name: 'Xác nhận chuyến đi' })).toContainText('xác nhận bắt đầu chuyến đi'); expect(f.writes).toHaveLength(1); expect((await probe(page)).audio).toHaveLength(1);
  });
  test('uncertain result locks a new attempt; exact lookup can later confirm', async ({ page }) => {
    const f = await fixture(page, { response: 'unknown' }); await capture(page);
    await expect(page.getByRole('button', { name: 'Kiểm tra lại yêu cầu' })).toBeVisible(); await expect(openButton(page)).toHaveCount(0); await expect(page.getByRole('button', { name: 'Đổi phương tiện' })).toBeDisabled();
    expect((await probe(page)).audio).toEqual([]); f.options.exactReady = true;
    await page.getByRole('button', { name: 'Kiểm tra lại yêu cầu' }).click(); await expect(page.getByRole('status', { name: 'Xác nhận chuyến đi' })).toContainText('xác nhận bắt đầu chuyến đi');
    expect(f.writes).toHaveLength(1); expect((await probe(page)).audio).toHaveLength(1);
  });
  test('wrong identity ACK/lookup cannot greet or unlock a new attempt', async ({ page }) => {
    const f = await fixture(page, { response: 'wrong' }); await capture(page);
    await expect(page.getByRole('button', { name: 'Kiểm tra lại yêu cầu' })).toBeVisible(); expect((await probe(page)).audio).toEqual([]); expect(f.writes).toHaveLength(1);
  });
  test('late camera permission after cancel stops the resulting track', async ({ page }) => {
    const f = await fixture(page, { lateCamera: true }); await openButton(page).click(); await expect.poll(async () => (await probe(page)).requested).toBe(1); await page.getByRole('button', { name: 'Hủy đối chiếu' }).click();
    await page.evaluate(() => (window as unknown as { __startProbe: Probe }).__startProbe.releaseCamera());
    await expect.poll(async () => (await probe(page)).stopped).toBe(1); expect((await probe(page)).live).toBe(0); expect(f.writes).toEqual([]);
  });
  test('hidden/unmount release camera without sending frames', async ({ page }) => {
    const now = new Date();
    await page.clock.install({ time: now });
    await page.clock.pauseAt(now);
    const f = await fixture(page); await openButton(page).click(); await expect.poll(async () => (await probe(page)).live).toBe(1);
    await page.evaluate(() => { Object.defineProperty(document, 'hidden', { configurable: true, value: true }); document.dispatchEvent(new Event('visibilitychange')); });
    await expect.poll(async () => (await probe(page)).live).toBe(0); expect(f.writes).toEqual([]);
    await page.evaluate(() => { Object.defineProperty(document, 'hidden', { configurable: true, value: false }); }); await openButton(page).click();
    await expect.poll(async () => (await probe(page)).live).toBe(1);
    await page.getByRole('button', { name: 'Mở menu điều hướng', exact: true }).click();
    await page.getByRole('link', { name: 'Dashboard', exact: true }).click();
    await expect.poll(async () => (await probe(page)).live).toBe(0); expect(f.writes).toEqual([]);
  });
  test('cancel waiting POST keeps uncertainty and ignores its late response', async ({ page }) => {
    const f = await fixture(page, { response: 'pending' }); await capture(page);
    await expect.poll(() => f.writes.length).toBe(1); await page.getByRole('button', { name: 'Dừng chờ kết quả' }).click(); f.releasePost();
    await expect(page.getByRole('button', { name: 'Kiểm tra lại yêu cầu' })).toBeVisible(); expect((await probe(page)).audio).toEqual([]); expect((await probe(page)).live).toBe(0); expect(f.writes).toHaveLength(1);
  });
  test('observer seeing the committed trip does not erase an unresolved command', async ({ page }) => {
    await page.clock.install();
    const f = await fixture(page, { response: 'pending' }); await capture(page);
     await expect.poll(() => f.writes.length).toBe(1);
    await page.clock.fastForward(6000);
    await expect(page.getByRole('button', { name: 'Dừng chờ kết quả' })).toBeVisible();
    expect(await page.evaluate(() => (window as unknown as { __startProbe: Probe }).__startProbe.watches)).toBe(0);
    expect((await probe(page)).audio).toEqual([]); f.releasePost();
    await expect(page.getByRole('status', { name: 'Xác nhận chuyến đi' })).toContainText('xác nhận bắt đầu chuyến đi');
    expect(f.writes).toHaveLength(1); expect((await probe(page)).audio).toHaveLength(1);
  });
  test('camera denial is recoverable and never sends frames', async ({ page }) => {
    const f = await fixture(page, { denied: true }); await openButton(page).click();
    await expect(page.getByRole('status', { name: 'Trạng thái bắt đầu chuyến' })).toContainText('Camera bị chặn'); await expect(openButton(page)).toBeEnabled(); expect(f.writes).toEqual([]);
  });
  test('profile expiry while page stays open removes readiness', async ({ page }) => {
    await page.clock.install(); const f = await fixture(page, { expiry: 5000 }); await expect(openButton(page)).toBeEnabled();
    await page.clock.fastForward(6000); await expect(openButton(page)).toBeDisabled(); expect((await probe(page)).requested).toBe(0); expect(f.writes).toEqual([]);
  });
  for (const width of [320, 390, 1280]) test(`camera controls reflow and keyboard at${width}`, async ({ page }) => {
    await page.setViewportSize({ width, height: 720 }); const f = await fixture(page); await openButton(page).click();
    await page.addStyleTag({ content: 'html{font-size:32px}' }); expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
    await page.getByRole('button', { name: 'Hủy đối chiếu' }).focus(); await page.keyboard.press('Enter'); await expect.poll(async () => (await probe(page)).live).toBe(0); expect(f.writes).toEqual([]);
  });
});


test.describe('QA-JOURNEY-01B Start and realtime fixture', () => {
  const joined = (f: Awaited<ReturnType<typeof fixture>>) => f.events.filter(e => e.event === 'join:trip');
  const start = async (page: Page, f: Awaited<ReturnType<typeof fixture>>) => {
    const path = '/api/driver-identity/trips/start';
    const response = page.waitForResponse(r => r.url() === API_ORIGIN + path && r.request().method() === 'POST');
    await capture(page);
    const result = await response;
    expect(result.status()).toBe(201);
    const trip = await result.json();
    expect(trip).toMatchObject({ id: f.writes.find(w => w.path === path)?.body.request_id, vehicle_id: VEHICLE.id, status: 'active' });
    await expect(page.getByRole('button', { name: 'Kết thúc chuyến đi', exact: true })).toBeVisible();
    return trip.id as string;
  };

  test('START-01–06,10: Start, status, readiness, real join and fixture-only Navigation/realtime', async ({ page }, testInfo) => {
    const requests: string[] = [], browserSockets: string[] = [], socketErrors: string[] = [], pageErrors: string[] = [];
    page.on('request', r => requests.push(r.url()));
    page.on('websocket', s => {
      browserSockets.push(s.url());
      s.on('socketerror', error => socketErrors.push(error));
    });
    page.on('pageerror', error => pageErrors.push(error.message));
    const f = await fixture(page);
    try {
      const status = page.waitForResponse(r => r.url() === API_ORIGIN + '/api/navigation/status' && r.request().method() === 'GET');
      const trip = await start(page, f);
      const response = await status;
      expect(response.status()).toBe(200);
      expect(response.headers()['cache-control']).toBe('no-store');
      expect(await response.json()).toEqual({ enabled: true, provider: 'here' });
      await expect.poll(() => joined(f).length).toBe(1);
      const [join] = joined(f);
      expect(join.payload).toEqual({ trip_id: trip });
      const ordered = f.events.filter(e => e.trip === trip && (e.socket === undefined || e.socket === join.socket));
      expect(ordered.map(e => e.event)).toEqual(['start:response', 'navigation:status', 'connection:ready', 'join:trip']);
      expect(ordered[2].payload).toEqual({ authenticated: true });
      const info = page.getByLabel('Thông tin chuyến đi', { exact: true });
      await info.click();
      await expect(page.getByRole('status', { name: 'Kết nối chuyến đi' })).toContainText('Đã kết nối trực tiếp');
      await info.click();
      expect(f.publishLocation(trip, VEHICLE.id)).toBe(1);
      await expect(page.getByRole('img', { name: 'Vị trí phương tiện', exact: true })).toHaveCount(0);
      expect(f.publishLocation(trip)).toBe(1);
      await expect(page.getByRole('img', { name: 'Vị trí phương tiện', exact: true })).toBeVisible();

      await page.getByRole('button', { name: 'Đi đến đâu?', exact: true }).click();
      await page.getByLabel('Địa điểm hoặc địa chỉ ở Việt Nam', { exact: true }).fill('Trường mẫu');
      await page.getByRole('button', { name: 'Tìm điểm đến', exact: true }).click();
      await page.getByRole('button', { name: DESTINATION.label, exact: true }).click();
      await page.getByRole('button', { name: 'Tính tuyến đường', exact: true }).click();
      await expect(page.getByRole('button', { name: 'Bắt đầu chỉ dẫn', exact: true })).toBeEnabled();
      expect(f.events.filter(e => e.event === 'navigation:request').map(e => [e.trip, e.path])).toEqual([
        [trip, '/api/navigation/destinations'], [trip, '/api/navigation/routes'],
      ]);
      expect(joined(f)).toHaveLength(1);
      expect(f.events.filter(e => e.event.startsWith('unexpected:'))).toEqual([]);
      expect(pageErrors).toEqual([]);
      expect(requests.filter(url => {
        const u = new URL(url);
        return u.origin !== 'http://127.0.0.1:5197' && u.origin !== API_ORIGIN
          && !(u.origin === 'https://maps.hereapi.com' && (u.pathname === '/v3/copyright' || u.pathname.startsWith('/v3/base/')));
      })).toEqual([]);
      expect(browserSockets.every(url => {
        const u = new URL(url);
        return u.origin === 'ws://127.0.0.1:5197' || (u.origin === SOCKET_ORIGIN && u.pathname === '/socket.io/');
      })).toBe(true);
      expect(socketErrors).toEqual([]);
      await expect(page.locator('[data-testid="radar-simulator"], [data-testid="journey-radar-hud"]')).toHaveCount(0);
    } finally {
      await testInfo.attach('start-fixture-events', { body: JSON.stringify(f.events), contentType: 'application/json' });
    }
  });

  for (const action of ['end', 'logout'] as const) {
    test('START-07/08: ' + action + ' closes the joined room and drops subsequent broadcasts', async ({ page }, testInfo) => {
      const f = await fixture(page);
      try {
        const trip = await start(page, f);
        await expect.poll(() => joined(f).length).toBe(1);
        const [join] = joined(f);
        expect(f.publishLocation(trip)).toBe(1);
        await expect(page.getByRole('img', { name: 'Vị trí phương tiện', exact: true })).toBeVisible();
        if (action === 'end') {
          await page.getByRole('button', { name: 'Kết thúc chuyến đi', exact: true }).click();
          await page.getByRole('button', { name: 'Xác nhận kết thúc', exact: true }).click();
          await expect(page.getByText('Máy chủ đã xác nhận kết thúc chuyến đi.', { exact: true })).toBeVisible();
          expect(f.events.filter(e => e.event === 'end:response')).toMatchObject([{ trip, status: 200, method: 'POST' }]);
        } else {
          await page.getByRole('button', { name: 'Mở menu điều hướng', exact: true }).click();
          await page.getByRole('button', { name: /Tài khoản/ }).click();
          await page.getByRole('menuitem', { name: 'Đăng xuất', exact: true }).click();
          await expect(page).toHaveURL(/\/login$/);
          expect(await page.evaluate(() => sessionStorage.getItem('novaway_web_token'))).toBeNull();
        }
        await expect.poll(f.openSockets).toBe(0);
        expect(f.events.filter(e => e.socket === join.socket).map(e => e.event)).toEqual(expect.arrayContaining(['transport:close']));
        expect(f.publishLocation(trip)).toBe(0);
        await expect(page.getByRole('img', { name: 'Vị trí phương tiện', exact: true })).toHaveCount(0);
        expect(joined(f)).toHaveLength(1);
      } finally {
        await testInfo.attach('start-fixture-events', { body: JSON.stringify(f.events), contentType: 'application/json' });
      }
    });
  }

  test('START-09: distinguishes unavailable, unauthorized, wrong route/method and websocket rejection', async ({ page }, testInfo) => {
    const f = await fixture(page, { rejectRealtime: true });
    const request = (path: string, method = 'GET', token?: string) => page.evaluate(async ({ url, method, token }) => {
      const r = await fetch(url, { method, headers: token ? { Authorization: 'Bearer ' + token } : undefined });
      return { status: r.status, body: await r.json() };
    }, { url: API_ORIGIN + path, method, token });
    try {
      expect(await request('/api/navigation/status', 'GET', TOKEN)).toEqual({ status: 200, body: { enabled: false, provider: null } });
      expect(await request('/api/navigation/status')).toEqual({ status: 401, body: { statusCode: 401, message: 'Unauthorized' } });
      expect(await request('/api/navigation/status', 'GET', 'invalid-fixture-token')).toMatchObject({ status: 401 });
      for (const [path, method] of [['/api/navigation/status', 'POST'], ['/api/navigation/status/unknown', 'GET']]) {
        expect(await request(path, method, TOKEN)).toEqual({ status: 500, body: { error_code: 'UNEXPECTED_FIXTURE' } });
      }
      const trip = await start(page, f);
      await expect.poll(() => f.events.some(e => e.event === 'connection:rejected')).toBe(true);
      await expect.poll(f.openSockets).toBe(0);
      await expect(page.getByRole('button', { name: 'Đi đến đâu?', exact: true })).toBeVisible();
      expect(f.events.some(e => e.event === 'connection:ready')).toBe(false);
      expect(joined(f)).toEqual([]);
      expect(f.publishLocation(trip)).toBe(0);
    } finally {
      await testInfo.attach('start-fixture-events', { body: JSON.stringify(f.events), contentType: 'application/json' });
    }
  });
});

type TerrainProbe = {
  emit(lat: number, accuracy?: number): boolean;
  revoke(): void;
  evidence(): { fixes: { timestamp: number }[]; speech: { event: string; text: string }[]; overlaps: number; watches: number };
};
const terrainProbe = (page: Page) => page.evaluate(() =>
  (window as Window & { __terrainFixture: TerrainProbe }).__terrainFixture.evidence());
const terrainGet = (f: Awaited<ReturnType<typeof fixture>>) => f.events.filter(r => r.event === 'terrain:request');
const terrainCue = (page: Page) => page.getByTestId('journey-terrain-warning');

async function terrainGuidance(page: Page, options?: TerrainOptions) {
  const f = await fixture(page, { terrain: options });
  return terrainDrive(page, f);
}

async function terrainDrive(page: Page, f: Awaited<ReturnType<typeof fixture>>) {
  const options = f.options.terrain;
  const startingRequests = terrainGet(f).length;
  const started = page.waitForResponse(r => r.url().endsWith('/api/driver-identity/trips/start') && r.request().method() === 'POST');
  const status = page.waitForResponse(r => r.url().endsWith('/api/navigation/status') && r.request().method() === 'GET');
  await openButton(page).click();
  const response = await started;
  expect(response.status()).toBe(201);
  const trip = (await response.json()).id as string;
  expect((await status).status()).toBe(200);
  await page.getByRole('button', { name: 'Kết thúc chuyến đi', exact: true }).waitFor();
  const gps = page.getByTestId('journey-gps-controls').locator('summary');
  await gps.click();
  await page.getByRole('button', { name: 'Dừng chia sẻ GPS', exact: true }).click();
  await gps.click();
  await page.getByRole('button', { name: 'Đi đến đâu?', exact: true }).click();
  await page.getByLabel('Địa điểm hoặc địa chỉ ở Việt Nam', { exact: true }).fill('Trường mẫu');
  await page.getByRole('button', { name: 'Tìm điểm đến', exact: true }).click();
  await page.getByRole('button', { name: DESTINATION.label, exact: true }).click();
  await page.getByRole('button', { name: 'Tính tuyến đường', exact: true }).click();
  await page.getByRole('button', { name: 'Bắt đầu chỉ dẫn', exact: true }).click();
  if (options) await expect.poll(async () => (await terrainProbe(page)).watches).toBe(1);
  expect(terrainGet(f)).toHaveLength(startingRequests);
  return { f, trip };
}

async function terrainSample(page: Page, latitude: number, advance = 3000, accuracy = 5) {
  if (advance) await page.clock.fastForward(advance);
  expect(await page.evaluate(({ latitude, accuracy }) =>
    (window as Window & { __terrainFixture: TerrainProbe }).__terrainFixture.emit(latitude, accuracy), { latitude, accuracy })).toBe(true);
}
async function terrainEnd(page: Page) {
  await page.getByRole('button', { name: 'Kết thúc chuyến đi', exact: true }).click();
  await page.getByRole('button', { name: 'Xác nhận kết thúc', exact: true }).click();
}

test.describe('Terrain automatic simulation', () => {
  test('TC-01–06,09,11: fixes request Terrain, warn, speak once, pass and end', async ({ page }, info) => {
    const errors: string[] = [];
    const requests: string[] = [];
    page.on('pageerror', error => errors.push(error.message));
    page.on('request', r => requests.push(r.url()));
    const { f, trip } = await terrainGuidance(page, {});
    try {
      await page.clock.install();
      await expect(page.getByTestId('journey-terrain-demo')).toHaveAttribute('data-phase', 'waiting');
      await expect(terrainCue(page)).toHaveCount(0);
      await terrainSample(page, TERRAIN_LATITUDES[0], 0);
      await expect.poll(() => terrainGet(f)).toHaveLength(1);
      expect(terrainGet(f)[0]).toMatchObject({ trip, method: 'GET', path: '/api/terrain-warnings', status: 200, payload: { bbox: TERRAIN_BBOX, authorized: true } });
      await expect(page.getByTestId('journey-terrain-demo')).toHaveAttribute('data-phase', 'clear');
      expect(f.events.find(e => e.event === 'terrain:response')?.payload).toEqual({ warnings: [TERRAIN_POINT] });
      await terrainSample(page, TERRAIN_LATITUDES[1]);
      await expect(terrainCue(page)).toHaveCount(0);
      await terrainSample(page, TERRAIN_LATITUDES[2]);
      await expect(terrainCue(page)).toBeVisible();
      await expect(terrainCue(page)).toContainText('Ổ gà mẫu');
      await expect(terrainCue(page)).toHaveAttribute('data-severity', 'warning');
      await expect(terrainCue(page)).toContainText('78 m');
      expect(Number(await terrainCue(page).getAttribute('data-distance-m'))).toBeCloseTo(77.84, 2);
      await expect(page.getByTestId('journey-terrain-demo')).toContainText('TERRAIN SIMULATION — DỮ LIỆU MÔ PHỎNG');
      await expect(page.getByText('MÔ PHỎNG CẢNH BÁO ĐỊA HÌNH', { exact: true })).toBeVisible();
      await expect(page.getByRole('button', { name: 'Cảnh báo địa hình mẫu', exact: true })).toHaveCount(0);
      await expect.poll(async () => (await terrainProbe(page)).speech.map(e => e.event)).toEqual(['command', 'start', 'end']);
      expect((await terrainProbe(page)).speech[0].text).toBe('Mô phỏng địa hình. Phía trước có ổ gà mẫu.');
      expect((await terrainProbe(page)).overlaps).toBe(0);
      await page.screenshot({ path: info.outputPath('terrain-eligible.png') });
      await terrainSample(page, TERRAIN_LATITUDES[2], 0);
      await terrainSample(page, TERRAIN_LATITUDES[2], 1000);
      expect(terrainGet(f)).toHaveLength(1);
      expect((await terrainProbe(page)).speech).toHaveLength(3);
      await terrainSample(page, TERRAIN_LATITUDES[3]);
      await expect(terrainCue(page)).toHaveCount(0);
      await terrainEnd(page);
      await expect(page.getByText('Máy chủ đã xác nhận kết thúc chuyến đi.', { exact: true })).toBeVisible();
      await expect(page.getByTestId('journey-terrain-demo')).toHaveCount(0);
      expect((await terrainProbe(page)).watches).toBe(0);
      expect(errors).toEqual([]);
      expect(f.events.some(e => e.event === 'unexpected:frame')).toBe(false);
      expect(requests.filter(url => {
        const u = new URL(url);
        return u.origin !== 'http://127.0.0.1:5197' && u.origin !== API_ORIGIN
          && !(u.origin === 'https://maps.hereapi.com' && (u.pathname === '/v3/copyright' || u.pathname.startsWith('/v3/base/')));
      })).toEqual([]);
    } finally {
      await info.attach('terrain-events', { body: JSON.stringify(f.events), contentType: 'application/json' });
      await info.attach('terrain-position-and-voice', { body: JSON.stringify(await terrainProbe(page)), contentType: 'application/json' });
    }
  });

  for (const variant of ['off-route', 'invalid', 'empty', 'bad-request', 'unauthorized', 'error', 'rate-limit'] as const) {
    test('TC-06–08: fails closed for ' + variant, async ({ page }, info) => {
      const { f } = await terrainGuidance(page, { response: variant });
      await page.clock.install();
      await terrainSample(page, TERRAIN_LATITUDES[0], 0);
      await expect.poll(() => f.events.find(e => e.event === 'terrain:response')?.status).toBe(
        { 'off-route': 200, invalid: 200, empty: 200, 'bad-request': 400, unauthorized: 401, error: 500, 'rate-limit': 429 }[variant]);
      await expect(page.getByTestId('journey-terrain-demo')).toHaveAttribute('data-phase',
        variant === 'empty' || variant === 'off-route' ? 'clear' : 'unavailable');
      await terrainSample(page, TERRAIN_LATITUDES[1]);
      await terrainSample(page, TERRAIN_LATITUDES[2]);
      await expect.poll(() => terrainGet(f)).toHaveLength(variant === 'rate-limit' ? 2 : 1);
      if (variant === 'rate-limit') {
        await page.clock.fastForward(6000);
        await terrainSample(page, TERRAIN_LATITUDES[2], 0);
        expect(terrainGet(f)).toHaveLength(2);
      }
      await expect(terrainCue(page)).toHaveCount(0);
      expect((await terrainProbe(page)).speech).toEqual([]);
      await info.attach('terrain-events', { body: JSON.stringify(f.events), contentType: 'application/json' });
    });
  }

  test('TC-08: timeout clears data and bounds retry', async ({ page }, info) => {
    const { f } = await terrainGuidance(page, { hold: true });
    await page.clock.install();
    try {
      await terrainSample(page, TERRAIN_LATITUDES[0], 0);
      await expect.poll(() => terrainGet(f)).toHaveLength(1);
      await page.clock.fastForward(5100);
      await expect(page.getByTestId('journey-terrain-demo')).toHaveAttribute('data-phase', 'unavailable');
      f.releaseTerrain();
      await terrainSample(page, TERRAIN_LATITUDES[1]);
      expect(terrainGet(f)).toHaveLength(1);
      expect((await terrainProbe(page)).speech).toEqual([]);
      await expect(terrainCue(page)).toHaveCount(0);
    } finally {
      f.releaseTerrain();
      await info.attach('terrain-events', { body: JSON.stringify(f.events), contentType: 'application/json' });
    }
  });

  for (const action of ['end', 'logout', 'revoke'] as const) {
    test('TC-10–12: previous response cannot restore ' + action, async ({ page }, info) => {
      const { f, trip } = await terrainGuidance(page, { hold: true, holdEnd: action === 'end' });
      await page.clock.install();
      try {
        await terrainSample(page, TERRAIN_LATITUDES[0], 0);
        await expect.poll(() => terrainGet(f)).toHaveLength(1);
        if (action === 'end') {
          await terrainEnd(page);
          await expect.poll(() => f.events.some(e => e.event === 'end:request' && e.trip === trip)).toBe(true);
        } else if (action === 'revoke') {
          await page.evaluate(() => (window as Window & { __terrainFixture: TerrainProbe }).__terrainFixture.revoke());
        } else {
          await page.getByRole('button', { name: 'Mở menu điều hướng', exact: true }).click();
          await page.getByRole('button', { name: 'Tài khoản' }).click();
          await page.getByRole('menuitem', { name: 'Đăng xuất', exact: true }).click();
          await expect(page).toHaveURL(/\/login$/);
        }
        await expect(page.getByTestId('journey-terrain-demo')).toHaveCount(0);
        f.releaseTerrain();
        await expect.poll(() => f.events.some(e => e.event === 'terrain:response' || e.event === 'terrain:aborted')).toBe(true);
        await expect(terrainCue(page)).toHaveCount(0);
        expect((await terrainProbe(page)).speech).toEqual([]);
        expect(terrainGet(f)).toHaveLength(1);
        if (action === 'end') {
          f.releaseEnd();
          await expect(page.getByText('Máy chủ đã xác nhận kết thúc chuyến đi.', { exact: true })).toBeVisible();
          await expect(page.getByTestId('journey-terrain-demo')).toHaveCount(0);
        }
      } finally {
        f.releaseTerrain();
        f.releaseEnd();
        await info.attach('terrain-events', { body: JSON.stringify(f.events), contentType: 'application/json' });
      }
    });
  }

  test('TC-05,11: End cancels an active speech callback before the End acknowledgement', async ({ page }, info) => {
    const { f } = await terrainGuidance(page, { holdEnd: true, holdSpeech: true });
    await page.clock.install();
    try {
      await terrainSample(page, TERRAIN_LATITUDES[0], 0);
      await expect(page.getByTestId('journey-terrain-demo')).toHaveAttribute('data-phase', 'clear');
      await terrainSample(page, TERRAIN_LATITUDES[2]);
      await expect(terrainCue(page)).toBeVisible();
      await expect.poll(async () => (await terrainProbe(page)).speech.map(v => v.event)).toEqual(['command', 'start']);
      await terrainEnd(page);
      await expect(page.getByTestId('journey-terrain-demo')).toHaveCount(0);
      await expect.poll(async () => (await terrainProbe(page)).speech.map(v => v.event)).toEqual(['command', 'start', 'cancel']);
      f.releaseEnd();
      await expect(page.getByText('Máy chủ đã xác nhận kết thúc chuyến đi.', { exact: true })).toBeVisible();
      expect((await terrainProbe(page)).speech.map(v => v.event)).toEqual(['command', 'start', 'cancel']);
    } finally {
      f.releaseEnd();
      await info.attach('terrain-position-and-voice', { body: JSON.stringify(await terrainProbe(page)), contentType: 'application/json' });
    }
  });

  test('TC-10: delayed response from the ended trip cannot replace the next trip', async ({ page }, info) => {
    const { f, trip } = await terrainGuidance(page, { hold: true });
    await page.clock.install();
    try {
      await terrainSample(page, TERRAIN_LATITUDES[0], 0);
      await expect.poll(() => terrainGet(f)).toHaveLength(1);
      await terrainEnd(page);
      await page.getByRole('button', { name: 'Chuẩn bị chuyến mới', exact: true }).click();
      await page.getByRole('button', { name: 'Tiếp tục đối chiếu', exact: true }).click();
      const next = await terrainDrive(page, f);
      expect(next.trip).not.toBe(trip);
      await terrainSample(page, TERRAIN_LATITUDES[0], 0);
      await expect.poll(() => terrainGet(f)).toHaveLength(2);
      f.releaseTerrain(1);
      await expect(page.getByTestId('journey-terrain-demo')).toHaveAttribute('data-phase', 'clear');
      f.releaseTerrain(0);
      await expect.poll(() => f.events.some(e => e.trip === trip && ['terrain:response', 'terrain:aborted'].includes(e.event))).toBe(true);
      await expect(page.getByTestId('journey-terrain-demo')).toHaveAttribute('data-phase', 'clear');
      await terrainSample(page, TERRAIN_LATITUDES[2]);
      await expect(terrainCue(page)).toBeVisible();
      expect(terrainGet(f).map(e => e.trip)).toEqual([trip, next.trip]);
    } finally {
      f.releaseTerrain(0);
      f.releaseTerrain(1);
      await info.attach('terrain-events', { body: JSON.stringify(f.events), contentType: 'application/json' });
    }
  });

  test('TC-05,09: mute preserves HUD and only one cue is heard after refetch and reverse movement', async ({ page }) => {
    const { f } = await terrainGuidance(page, {});
    await page.clock.install();
    const detail = page.getByLabel('Thông tin chuyến đi', { exact: true });
    await detail.click();
    const mute = page.getByRole('button', { name: 'Giọng cảnh báo an toàn', exact: true });
    await mute.click();
    await expect(mute).toHaveAttribute('aria-pressed', 'false');
    await detail.click();
    await terrainSample(page, TERRAIN_LATITUDES[0], 0);
    await expect(page.getByTestId('journey-terrain-demo')).toHaveAttribute('data-phase', 'clear');
    await terrainSample(page, TERRAIN_LATITUDES[2]);
    await expect(terrainCue(page)).toBeVisible();
    expect((await terrainProbe(page)).speech).toEqual([]);
    await detail.click();
    await mute.click();
    await detail.click();
    await expect.poll(async () => (await terrainProbe(page)).speech.map(e => e.event)).toEqual(['command', 'start', 'end']);
    await terrainSample(page, 10.7706);
    await expect(terrainCue(page)).toHaveCount(0);
    await terrainSample(page, 10.7707);
    await expect(terrainCue(page)).toHaveCount(0);
    await terrainSample(page, 10.7709, 7000);
    await expect.poll(() => terrainGet(f)).toHaveLength(2);
    await expect(terrainCue(page)).toBeVisible();
    expect((await terrainProbe(page)).speech).toHaveLength(3);
  });

  test('TC-09: reopening from Mini requires fresh progress and preserves the one-cue ledger', async ({ page }, info) => {
    const { f } = await terrainGuidance(page, {});
    await page.clock.install();
    await terrainSample(page, TERRAIN_LATITUDES[0], 0);
    await expect(page.getByTestId('journey-terrain-demo')).toHaveAttribute('data-phase', 'clear');
    await terrainSample(page, TERRAIN_LATITUDES[2]);
    await expect(terrainCue(page)).toBeVisible();
    await expect.poll(async () => (await terrainProbe(page)).speech.map(e => e.event)).toEqual(['command', 'start', 'end']);

    await page.getByRole('button', { name: 'Mở menu điều hướng', exact: true }).click();
    await page.getByRole('link', { name: 'Dashboard', exact: true }).click();
    await expect(page.getByTestId('journey-terrain-demo')).toHaveCount(0);
    await page.getByRole('button', { name: 'Mở bản đồ chuyến đi', exact: true }).click();
    await expect(page.getByTestId('journey-terrain-demo')).toHaveAttribute('data-phase', 'waiting');
    expect(terrainGet(f)).toHaveLength(1);

    await terrainSample(page, 10.7709);
    await expect.poll(() => terrainGet(f)).toHaveLength(2);
    await expect(page.getByTestId('journey-terrain-demo')).toHaveAttribute('data-phase', 'clear');
    await terrainSample(page, 10.771);
    await expect(terrainCue(page)).toBeVisible();
    expect((await terrainProbe(page)).speech.map(e => e.event)).toEqual(['command', 'start', 'end']);
    await info.attach('terrain-events', { body: JSON.stringify(f.events), contentType: 'application/json' });
  });

  test('TC-12: Journey defaults to fixture off even with valid synthetic fixes', async ({ page }) => {
    const { f } = await terrainGuidance(page, { lease: false });
    await page.clock.install();
    await terrainSample(page, TERRAIN_LATITUDES[0], 0);
    await terrainSample(page, TERRAIN_LATITUDES[2]);
    await expect(page.getByTestId('journey-guidance-hud')).toContainText('Rẽ phải');
    await expect(page.getByTestId('journey-terrain-demo')).toHaveCount(0);
    await expect(terrainCue(page)).toHaveCount(0);
    await expect(page.getByTestId('journey-radar-hud')).toHaveCount(0);
    expect(terrainGet(f)).toHaveLength(0);
    expect(f.events.some(e => e.path === '/api/terrain-warnings')).toBe(false);
  });
});
