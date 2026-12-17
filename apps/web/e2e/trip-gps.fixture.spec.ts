import { acceptedOnboarding } from './accepted-onboarding';
import { expect, test, type Page, type WebSocketRoute } from '@playwright/test';
import { closeJourneyInformation, openJourneyInformation } from './map-test-controls';

// Real UI/Socket.IO/MapLibre; synthetic REST, GPS and raster. No physical-location claim.
const TRIP = { id: '00000000-0000-4000-8000-000000000971', vehicle_id: '00000000-0000-4000-8000-000000000972', status: 'active', started_at: '2026-11-01T00:00:00.000Z', ended_at: null };
const TOKEN = 'synthetic-trip-gps-session';
const CORS = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' };
const PIXEL = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=', 'base64');
interface Probe { calls: number; cleared: number[]; success: PositionCallback | null; failure: PositionErrorCallback | null }
async function fixture(page: Page, options: { detail?: 'ended' | 'wrong' | 'held'; ready?: boolean; endFail?: boolean; permission?: PermissionState; offlineOptIn?: boolean } = {}) {
  const batches: { trip_id: string; events: unknown[] }[] = [];
  const updates: Record<string, unknown>[] = [], sockets: WebSocketRoute[] = [], auth: unknown[] = [], joins: unknown[] = [], urls: string[] = [];
  let releaseDetail = () => {}, detailStarted = () => {}, detailSettled = () => {}, finished = false;
  const detailPending = new Promise<void>(resolve => { detailStarted = resolve; });
  const detailReleased = new Promise<void>(resolve => { releaseDetail = resolve; });
  const detailCompleted = new Promise<void>(resolve => { detailSettled = resolve; });
  await page.addInitScript(({ token, permission, offlineOptIn }) => {
    sessionStorage.setItem('novaway_web_token', token);
    if (offlineOptIn) {
      localStorage.setItem('novaway:web:offline-gps:gps-user', '1');
      Object.defineProperty(navigator, 'onLine', { get: () => !sessionStorage.getItem('qa-offline') });
    }
    localStorage.setItem('novaway.journey-setup.v1:gps-user', JSON.stringify({ share: true, match: true }));
    Object.defineProperty(navigator.permissions, 'query', { value: async () => ({ state: permission }) });
    const p: Probe = { calls: 0, cleared: [], success: null, failure: null };
    Object.defineProperty(window, '__tripGpsProbe', { value: p });
    Object.defineProperty(navigator, 'geolocation', { configurable: true, value: {
      getCurrentPosition: (_s: PositionCallback, e: PositionErrorCallback) => e({ code: 1 } as GeolocationPositionError),
      watchPosition: (s: PositionCallback, e: PositionErrorCallback) => { p.calls++; p.success = s; p.failure = e; return p.calls; },
      clearWatch: (id: number) => p.cleared.push(id),
    } });
  }, { token: TOKEN, permission: options.permission ?? 'granted', offlineOptIn: options.offlineOptIn });
  await page.route('**/api/**', async route => {
    const r = route.request(), path = new URL(r.url()).pathname;
    if (r.method() === 'OPTIONS') return route.fulfill({ headers: CORS, body: '' });
    const json = (value: unknown, status = 200) => route.fulfill({ status, headers: CORS, contentType: 'application/json', body: JSON.stringify(value) });
    if (path === '/api/auth/me') return json({ id: 'gps-user', email: 'trip.gps@example.com', onboarding: acceptedOnboarding });
    // GPS-only scenarios intentionally have no routing provider; unknown API calls still fail.
    if (path === '/api/navigation/status' && r.method() === 'GET') return json({ enabled: false, provider: 'here' });
    if (path === '/api/trips/sync') {
      const batch = r.postDataJSON(); batches.push(batch);
      return json({ status: 'success', accepted: batch.events.length, duplicate_count: 0, failed_count: 0, failed_events: [] });
    }
    if (path === '/api/trips') return json({ trips: finished ? [] : [TRIP] });
    if (path === `/api/trips/${TRIP.id}/end`) { if (options.endFail) return json({ message: 'synthetic failure' }, 500); finished = true; return json({ ...TRIP, status: 'ended', ended_at: new Date().toISOString() }); }
    if (path === `/api/trips/${TRIP.id}`) {
      if (options.detail === 'held') { detailStarted(); await detailReleased; }
      try {
        return await json({ ...TRIP, status: options.detail === 'ended' || finished ? 'ended' : 'active', vehicle_id: options.detail === 'wrong' ? 'another' : TRIP.vehicle_id });
      } finally { if (options.detail === 'held') detailSettled(); }
    }
    return json({ error_code: 'UNEXPECTED' }, 500);
  });
  await page.route('https://maps.hereapi.com/v3/copyright?*', r => r.fulfill({ headers: CORS, contentType: 'application/json', body: JSON.stringify({ copyrights: { base: [{ label: 'Synthetic fixture', minLevel: 0, maxLevel: 30, boundingBoxes: [] }] }, resources: { base: { styles: { 'explore.day': ['base'], 'explore.night': ['base'], 'explore.satellite.day': ['base'] } } } }) }));
  await page.route('https://maps.hereapi.com/v3/base/**', r => r.fulfill({ headers: CORS, contentType: 'image/png', body: PIXEL }));
  const send = (ws: WebSocketRoute, event: string, value: unknown) => ws.send('42/realtime,' + JSON.stringify([event, value]));
  await page.routeWebSocket('**/socket.io/**', ws => {
    urls.push(ws.url());
    sockets.push(ws); ws.send('0{"sid":"gps-engine","upgrades":[],"pingInterval":25000,"pingTimeout":20000}');
    ws.onMessage(raw => {
      const text = String(raw);
      if (text.startsWith('40/realtime,')) {
        auth.push(JSON.parse(text.slice('40/realtime,'.length))); ws.send('40/realtime,{"sid":"gps-room"}');
        if (options.ready !== false) send(ws, 'connection:ready', { authenticated: true });
      }
      if (text.startsWith('42/realtime,')) {
        const [event, payload] = JSON.parse(text.slice('42/realtime,'.length));
        if (event === 'join:trip') joins.push(payload);
        if (event === 'location:update') {
          updates.push(payload);
          for (const client of sockets) { try { send(client, 'location:broadcast', { ...payload, vehicle_id: TRIP.vehicle_id }); } catch { /* Closed observer is not a fixture failure. */ } }
        }
      }
    });
  });
  await page.goto('/start-trip'); await openGps(page);
  return { batches, updates, auth, joins, urls, detailPending, detailCompleted, finish: () => { finished = true; }, viewerReady: (authenticated: unknown = true) => send(sockets[0], 'connection:ready', { authenticated }), viewerReject: () => send(sockets[0], 'connection:rejected', {}), release: () => releaseDetail(), reject: (id: string) => send(sockets.at(-1)!, 'location:rejected', { client_event_id: id, error_code: 'TRIP_NOT_ACTIVE' }), ready: () => send(sockets.at(-1)!, 'connection:ready', { authenticated: true }) };
}
const status = (page: Page) => page.getByRole('status', { name: 'Trạng thái chia sẻ GPS' });
const probe = (page: Page) => page.evaluate(() => { const p = (window as unknown as { __tripGpsProbe: Probe }).__tripGpsProbe; return { calls: p.calls, cleared: p.cleared }; });
async function openGps(page: Page) {
  const panel = page.getByTestId('journey-gps-controls');
  if (await panel.getAttribute('open') === null) await panel.locator('summary').click();
  await expect(status(page)).toBeVisible();
}
async function closeGps(page: Page) {
  const panel = page.getByTestId('journey-gps-controls-panel');
  const close = panel.getByRole('button', { name: 'Đóng GPS chuyến đi' });
  if (await close.isVisible()) await close.click();
  else if (await panel.isVisible()) await page.getByTestId('journey-gps-controls').locator('summary').click();
  await expect(panel).toBeHidden();
}
async function resume(page: Page) {
  // Mounting the confirmed trip now starts sharing for an opted-in account.
  await expect(status(page)).not.toContainText('Chưa bật đo tốc độ');
}
async function emit(page: Page, o: { speed?: number | null; accuracy?: number; age?: number; lat?: number } = {}) {
  await page.evaluate(o => (window as unknown as { __tripGpsProbe: Probe }).__tripGpsProbe.success?.({ timestamp: Date.now() - (o.age ?? 0), coords: { latitude: o.lat ?? 10.77, longitude: 106.7, accuracy: o.accuracy ?? 5, speed: o.speed === undefined ? 2 : o.speed } } as GeolocationPosition), o);
}
test.describe('GPS-W02 foreground trip sharing', () => {
  test('opt-in GPS points persist while disconnected and sync by REST after reconnect', async ({ page }) => {
    const f = await fixture(page, { offlineOptIn: true });
    await resume(page);
    await expect(status(page)).toContainText('sẵn sàng');
    await page.evaluate(() => {
      sessionStorage.setItem('qa-offline', '1');
      window.dispatchEvent(new Event('offline'));
    });
    await emit(page);
    await expect(status(page)).toContainText('Đã lưu tạm GPS');
    expect(f.updates).toEqual([]);
    expect(f.batches).toEqual([]);
    await page.evaluate(() => { history.pushState({}, '', '/offline-sync'); window.dispatchEvent(new PopStateEvent('popstate')); });
    await expect(page.getByRole('heading', { name: 'Đồng bộ ngoại tuyến' })).toBeVisible();
    await expect(page.getByText('Chờ đồng bộ', { exact: true }).locator('..').locator('strong')).toHaveText('1');
    await page.reload();
    await expect(page.getByText('Chờ đồng bộ', { exact: true }).locator('..').locator('strong')).toHaveText('1');
    await page.evaluate(() => {
      sessionStorage.removeItem('qa-offline');
      window.dispatchEvent(new Event('online'));
    });
    await expect.poll(() => f.batches.length).toBe(1);
    expect(f.batches[0]).toMatchObject({ trip_id: TRIP.id, events: [{ vehicle_id: TRIP.vehicle_id, source: 'gps', speed_kmh: 7.2 }] });
    expect(f.updates).toEqual([]);
    await expect(page.getByText('Chờ đồng bộ', { exact: true }).locator('..').locator('strong')).toHaveText('0');
  });
  test('undecided location permission waits for an action and publishes only after a valid fix', async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 685 });
    const f = await fixture(page, { permission: 'prompt' });
    await expect(status(page)).toContainText('Hãy bật GPS để cấp quyền');
    expect((await probe(page)).calls).toBe(0);
    await page.getByRole('button', { name: 'Tiếp tục chia sẻ GPS', exact: true }).click();
    await expect(status(page)).toContainText('sẵn sàng');
    await expect.poll(async () => (await probe(page)).calls).toBe(1);
    expect(f.updates).toHaveLength(0);
    await emit(page, { speed: 2.5 });
    await expect.poll(() => f.updates.length).toBe(1);
    await closeJourneyInformation(page);
    await expect(page.getByTestId('road-camera-speed')).toHaveText('9 km/h');
    expect((await probe(page)).cleared).toEqual([]);
  });
  test('native geolocation denial gives in-panel recovery and releases the watch', async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 685 });
    const f = await fixture(page, { permission: 'prompt' });
    await expect(status(page)).toContainText('Hãy bật GPS để cấp quyền');
    await page.getByRole('button', { name: 'Tiếp tục chia sẻ GPS', exact: true }).click();
    await expect.poll(async () => (await probe(page)).calls).toBe(1);
    await page.evaluate(() => (window as unknown as { __tripGpsProbe: Probe }).__tripGpsProbe.failure?.({ code: 1 } as GeolocationPositionError));
    await expect(status(page)).toContainText('Vị trí bị chặn');
    await expect(status(page)).toContainText('Cài đặt');
    await expect(page.getByRole('button', { name: 'Tiếp tục chia sẻ GPS' })).toBeEnabled();
    expect(await probe(page)).toEqual({ calls: 1, cleared: [1] });
    expect(f.updates).toHaveLength(0);
  });
  test('viewer and publisher follow the nondefault API port and wait for authenticated ready', async ({ page }) => {
    const f = await fixture(page, { ready: false });
    await expect.poll(() => f.auth.length).toBe(2); expect(f.joins).toEqual([]);
    await closeGps(page);
    await openJourneyInformation(page);
    await expect(page.getByRole('status', { name: 'Kết nối chuyến đi', exact: true })).toContainText('Đang kết nối');
    await expect(page.getByRole('button', { name: 'Về vị trí phương tiện', exact: true })).toBeDisabled();
    await expect(page.getByRole('button', { name: 'Vị trí của tôi', exact: true })).toHaveAttribute('title', 'Tìm vị trí mới của thiết bị hiện tại để xem bản đồ');
    f.viewerReady('true'); await page.waitForTimeout(100); expect(f.joins).toEqual([]);
    f.viewerReady(); await expect.poll(() => f.joins).toEqual([{ trip_id: TRIP.id }]);
    await expect(page.getByRole('status', { name: 'Kết nối chuyến đi', exact: true })).toHaveText('Đã kết nối trực tiếp với máy chủ.');
    f.viewerReady(); await page.waitForTimeout(100); expect(f.joins).toHaveLength(1);
    await closeJourneyInformation(page); await openGps(page);
    await resume(page); await expect.poll(() => f.auth.length).toBe(2);
    await emit(page); expect(f.updates).toEqual([]); f.ready(); await expect(status(page)).toContainText('sẵn sàng');
    await emit(page); await expect.poll(() => f.updates.length).toBe(1);
    expect(f.urls.every(url => new URL(url).port === new URL(process.env.QA_EXPECTED_API_ORIGIN ?? 'http://localhost:3000').port)).toBe(true);
    await expect(page.getByRole('button', { name: 'Về vị trí phương tiện', exact: true })).toBeEnabled();
    await expect(page.getByRole('button', { name: 'Về vị trí phương tiện', exact: true })).toHaveAttribute('title', 'Theo dõi vị trí phương tiện từ chuyến đi');
  });
  test('authentication rejection directs sign-in and does not retry or erase the active trip', async ({ page }) => {
    const f = await fixture(page); await expect.poll(() => f.auth.length).toBe(2); f.viewerReject();
    await openJourneyInformation(page);
    await expect(page.getByText('Phiên kết nối trực tiếp không còn hiệu lực. Hãy đăng nhập lại để kết nối.', { exact: true })).toBeVisible();
    await page.waitForTimeout(1500); expect(f.auth).toHaveLength(2);
    await expect(page.getByRole('button', { name: 'Kết thúc chuyến đi', exact: true })).toBeVisible();
  });
  test('existing active trip and reload publish automatically with saved sharing consent', async ({ page }) => {
    const f = await fixture(page);
    await expect(status(page)).toContainText('sẵn sàng'); await emit(page, { speed: 2.5 });
    await expect.poll(() => f.updates.length).toBe(1); const p = f.updates[0];
    expect(Object.keys(p).sort()).toEqual(['trip_id', 'client_event_id', 'latitude', 'longitude', 'speed_kmh', 'accuracy_m', 'timestamp'].sort());
    expect(p).toMatchObject({ trip_id: TRIP.id, latitude: 10.77, longitude: 106.7, speed_kmh: 9, accuracy_m: 5 }); expect(p.client_event_id).toMatch(/^[a-f0-9-]{36}$/);
    expect(f.auth.every(a => (a as { token: string }).token === TOKEN)).toBe(true);
    await expect(page.getByRole('img', { name: 'Vị trí phương tiện', exact: true })).toBeVisible(); await expect(page.getByRole('img', { name: 'Vị trí thiết bị của tôi', exact: true })).toBeVisible();
    expect(await page.evaluate(() => Object.keys(localStorage).sort())).toEqual([
      'novaway.device-permission.v1:geolocation', 'novaway.journey-setup.v1:gps-user',
    ]);
    expect(await page.evaluate(() => Object.keys(sessionStorage))).toEqual(['novaway_web_token']);
    await page.reload(); await openGps(page);
    await expect(page.getByRole('button', { name: 'Dừng chia sẻ GPS', exact: true })).toBeEnabled();
    await expect.poll(async () => (await probe(page)).calls).toBe(1);
  });
  for (const detail of ['ended', 'wrong'] as const) test(`exact ${detail} detail never opens watch`, async ({ page }) => {
    const f = await fixture(page, { detail }); await resume(page); await expect(status(page)).toContainText('Chưa xác nhận'); expect((await probe(page)).calls).toBe(0); expect(f.updates).toEqual([]);
  });
  test('drag detaches the map and the GPS arrow resumes following without another watch', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 720 });
    await fixture(page);
    await expect(status(page)).toContainText('sẵn sàng');
    await closeGps(page);
    await emit(page);
    const map = page.getByTestId('journey-map-pane');
    const device = map.getByRole('img', { name: 'Vị trí thiết bị của tôi', exact: true });
    await expect(device).toBeVisible();
    const center = async () => {
      const panel = (await map.boundingBox())!, marker = (await device.boundingBox())!;
      return Math.abs(panel.x + panel.width / 2 - marker.x - marker.width / 2);
    };
    await expect.poll(center).toBeLessThan(18);
    const box = (await map.boundingBox())!;
    await page.mouse.move(box.x + 180, box.y + box.height / 2);
    await page.mouse.down(); await page.mouse.move(box.x + 260, box.y + box.height / 2, { steps: 8 }); await page.mouse.up();
    await expect.poll(center).toBeGreaterThan(35);
    await emit(page);
    await expect.poll(center).toBeGreaterThan(35);
    await map.getByRole('button', { name: 'Vị trí của tôi', exact: true }).click();
    await expect.poll(center).toBeLessThan(18);
    expect((await probe(page)).calls).toBe(1);
  });
  test('unmount before detail returns ignores late success', async ({ page }) => {
    const f = await fixture(page, { detail: 'held' }); await resume(page); await expect(status(page)).toContainText('Đang kiểm tra');
    await f.detailPending;
    await page.getByRole('button', { name: 'Mở menu điều hướng', exact: true }).click();
    await page.getByRole('link', { name: 'Dashboard', exact: true }).click(); await expect(page.getByTestId('compact-journey')).toBeVisible();
    const cancelled = page.waitForEvent('requestfailed', r => r.method() === 'GET' && new URL(r.url()).pathname === `/api/trips/${TRIP.id}`);
    await page.getByRole('button', { name: /^Tài khoản:/ }).click(); await page.getByRole('menuitem', { name: 'Đăng xuất', exact: true }).click();
    await expect(page).toHaveURL(/\/login$/); await expect(page.getByTestId('journey-workspace')).toHaveCount(0);
    expect((await cancelled).failure()?.errorText).toContain('ERR_ABORTED');
    f.release(); await f.detailCompleted;
    // Flush the released async response before checking for a resurrected watcher/workspace.
    await page.evaluate(() => new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
    expect(await probe(page)).toEqual({ calls: 0, cleared: [] }); expect(f.updates).toEqual([]);
    await expect(page.getByTestId('journey-workspace')).toHaveCount(0);
  });
  test('connected socket still waits for server authenticated ready', async ({ page }) => {
    const f = await fixture(page, { ready: false }); await resume(page); await expect.poll(async () => (await probe(page)).calls).toBe(1);
    await emit(page); expect(f.updates).toEqual([]); f.ready(); await expect(status(page)).toContainText('sẵn sàng');
    await page.clock.install(); await page.clock.fastForward(2000); await emit(page); await expect.poll(() => f.updates.length).toBe(1);
  });
  test('unknown speed, poor accuracy and stale coordinates never become uploaded zeros', async ({ page }) => {
    const f = await fixture(page); await resume(page); await expect(status(page)).toContainText('sẵn sàng'); await page.clock.install();
    await emit(page, { speed: null }); await page.clock.fastForward(2000); await emit(page, { accuracy: 80 }); await page.clock.fastForward(2000); await emit(page, { age: 16000 });
    await expect(page.getByLabel('Tốc độ thiết bị trong chuyến')).toHaveText('— km/h'); expect(f.updates).toEqual([]);
    await page.clock.fastForward(2000); await emit(page, { speed: 0 }); await expect.poll(() => f.updates.length).toBe(1); expect(f.updates[0].speed_kmh).toBe(0);
  });
  test('pause clears watch, and late callbacks do not publish', async ({ page }) => {
    const f = await fixture(page); await resume(page); await expect(status(page)).toContainText('sẵn sàng'); await emit(page); await expect.poll(() => f.updates.length).toBe(1);
    await page.getByRole('button', { name: 'Dừng chia sẻ GPS', exact: true }).click(); await expect.poll(async () => (await probe(page)).cleared).toEqual([1]);
    await emit(page, { speed: 30 }); expect(f.updates).toHaveLength(1); await expect(status(page)).toContainText('Chuyến đi vẫn');
  });
  test('hidden pauses without auto-resume when page returns', async ({ page }) => {
    const f = await fixture(page); await resume(page); await expect(status(page)).toContainText('sẵn sàng');
    await page.evaluate(() => { Object.defineProperty(document, 'hidden', { configurable: true, value: true }); document.dispatchEvent(new Event('visibilitychange')); });
    await expect(status(page)).toContainText('tạm dừng'); expect((await probe(page)).cleared).toEqual([1]);
    await page.evaluate(() => { Object.defineProperty(document, 'hidden', { configurable: true, value: false }); document.dispatchEvent(new Event('visibilitychange')); });
    await emit(page); expect((await probe(page)).calls).toBe(1); expect(f.updates).toEqual([]);
  });
  test('end pauses before request; failed end requires explicit GPS resume', async ({ page }) => {
    const f = await fixture(page, { endFail: true }); await resume(page); await expect(status(page)).toContainText('sẵn sàng');
    await page.getByRole('button', { name: 'Kết thúc chuyến đi', exact: true }).click(); await page.getByRole('button', { name: 'Xác nhận kết thúc', exact: true }).click();
    await expect(status(page)).toContainText('xử lý kết thúc'); await expect.poll(async () => (await probe(page)).cleared).toEqual([1]);
    await emit(page); expect(f.updates).toEqual([]); await expect(page.getByRole('button', { name: 'Tiếp tục chia sẻ GPS', exact: true })).toBeVisible();
  });
  test('own server rejection stops sharing and rejects queued callbacks', async ({ page }) => {
    const f = await fixture(page); await resume(page); await expect(status(page)).toContainText('sẵn sàng'); await emit(page); await expect.poll(() => f.updates.length).toBe(1);
    f.reject(f.updates[0].client_event_id as string); await expect(status(page)).toContainText('không còn hoạt động'); expect((await probe(page)).cleared).toEqual([1]);
    await emit(page); expect(f.updates).toHaveLength(1);
  });
  test('SPA navigation keeps one canvas and GPS publisher, return preserves the same trip', async ({ page }) => {
    const f = await fixture(page, { detail: 'held' }); await resume(page); await f.detailPending;
    await expect(status(page)).toContainText('Đang kiểm tra');
    const canvas = await page.locator('.maplibregl-canvas').elementHandle();
    await page.getByRole('button', { name: 'Mở menu điều hướng', exact: true }).click();
    await page.getByRole('link', { name: 'Dashboard', exact: true }).click(); await expect(page.getByTestId('compact-journey')).toBeVisible();
    expect(await canvas!.evaluate(node => node === document.querySelector('.maplibregl-canvas'))).toBe(true);
    expect(await probe(page)).toEqual({ calls: 0, cleared: [] });
    f.release(); await f.detailCompleted; await expect.poll(async () => (await probe(page)).calls).toBe(1);
    await expect.poll(() => f.auth.length).toBe(2);
    await expect(page.getByRole('status', { name: 'Trạng thái chia sẻ GPS', includeHidden: true })).toContainText('sẵn sàng');
    expect(await probe(page)).toEqual({ calls: 1, cleared: [] }); await emit(page); await expect.poll(() => f.updates.length).toBe(1);
    await page.getByRole('button', { name: 'Mở bản đồ chuyến đi', exact: true }).click();
    await expect(page.getByTestId('immersive-journey')).toBeVisible(); expect(await canvas!.evaluate(node => node === document.querySelector('.maplibregl-canvas'))).toBe(true);
    expect(await probe(page)).toEqual({ calls: 1, cleared: [] });
  });
  for (const width of [320, 390, 1280]) test(`compact map is readable and can collapse without recreating GPS at${width}`, async ({ page }) => {
    await page.setViewportSize({ width, height: 720 }); await fixture(page); await resume(page); await expect(status(page)).toContainText('sẵn sàng');
    await closeGps(page);
    await page.getByRole('button', { name: 'Mở menu điều hướng', exact: true }).click(); await page.getByRole('link', { name: 'Dashboard', exact: true }).click();
    const card = page.getByTestId('journey-workspace'); await expect(card).toHaveAttribute('data-mode', 'mini');
    const rect = (await card.boundingBox())!; expect(rect.width).toBeGreaterThanOrEqual(280); expect(rect.height).toBeGreaterThanOrEqual(240);
    expect(rect.x).toBeGreaterThanOrEqual(0); expect(rect.x + rect.width).toBeLessThanOrEqual(width); expect(rect.y + rect.height).toBeLessThanOrEqual(720);
    await expect(card.getByRole('link', { name: 'Điều khoản bản đồ', exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'Thu gọn bản đồ chuyến đi', exact: true }).click(); await expect(page.getByTestId('journey-bubble')).toBeVisible();
    expect(await probe(page)).toEqual({ calls: 1, cleared: [] }); await page.getByTestId('journey-bubble').click();
    await expect(page.getByTestId('compact-journey')).toBeVisible(); expect(await probe(page)).toEqual({ calls: 1, cleared: [] });
  });
  test('real Document PiP keeps the canvas and visible sharing; closing while hidden pauses', async ({ page }) => {
    const errors: string[] = []; page.on('pageerror', e => errors.push(e.message));
    await fixture(page); await resume(page); await expect(status(page)).toContainText('sẵn sàng');
    expect(await page.evaluate(() => !!window.documentPictureInPicture)).toBe(true);
    await openJourneyInformation(page);
    await page.getByRole('button', { name: 'Bản đồ nổi trên ứng dụng khác', exact: true }).click();
    await expect.poll(() => page.evaluate(() => !!window.documentPictureInPicture?.window?.document.querySelector('.maplibregl-canvas'))).toBe(true);
    await expect.poll(() => page.evaluate(() => {
      const win = window.documentPictureInPicture!.window!, canvas = win.document.querySelector('canvas')!;
      return Math.abs(canvas.getBoundingClientRect().width - win.innerWidth);
    })).toBeLessThan(2);
    await expect(page.getByText('Bản đồ chuyến đi đang ở cửa sổ nổi.', { exact: true })).toBeVisible();
    expect(await probe(page)).toEqual({ calls: 1, cleared: [] });
    await page.evaluate(() => { Object.defineProperty(document, 'hidden', { configurable: true, value: true }); document.dispatchEvent(new Event('visibilitychange')); });
    expect((await probe(page)).cleared).toEqual([]);
    await page.evaluate(() => window.documentPictureInPicture!.window!.close());
    await expect.poll(async () => (await probe(page)).cleared).toEqual([1]);
    await expect.poll(() => page.evaluate(() => !!document.querySelector('.maplibregl-canvas'))).toBe(true);
    await page.evaluate(() => { Object.defineProperty(document, 'hidden', { configurable: true, value: false }); document.dispatchEvent(new Event('visibilitychange')); });
    expect((await probe(page)).calls).toBe(1);
    expect(errors).toEqual([]);
  });
  test('mini map expires a stale speed instead of presenting it as current', async ({ page }) => {
    await page.clock.install(); await fixture(page); await resume(page); await expect(status(page)).toContainText('sẵn sàng'); await emit(page, { speed: 2.5 });
    await page.getByRole('button', { name: 'Mở menu điều hướng', exact: true }).click(); await page.getByRole('link', { name: 'Dashboard', exact: true }).click();
    const footer = page.getByTestId('compact-journey').locator('footer'); await expect(footer).toContainText('9 km/h');
    await page.clock.fastForward(16000); await expect(footer).toContainText('— km/h'); await expect(footer).toContainText('đã cũ');
  });
  test('ending elsewhere closes PiP and releases the publisher without keeping a mini map', async ({ page }) => {
    const f = await fixture(page); await resume(page); await expect(status(page)).toContainText('sẵn sàng');
    await openJourneyInformation(page);
    const opener = await page.getByRole('button', { name: 'Bản đồ nổi trên ứng dụng khác', exact: true }).elementHandle();
    await page.getByRole('button', { name: 'Bản đồ nổi trên ứng dụng khác', exact: true }).click();
    await expect.poll(() => page.evaluate(() => !!window.documentPictureInPicture?.window)).toBe(true);
    await page.getByRole('button', { name: 'Mở menu điều hướng', exact: true }).click(); await page.getByRole('link', { name: 'Dashboard', exact: true }).click();
    f.finish();
    await expect.poll(() => page.evaluate(() => window.documentPictureInPicture?.window == null), { timeout: 8000 }).toBe(true);
    await expect(page.getByTestId('compact-journey')).toHaveCount(0); await expect.poll(async () => (await probe(page)).cleared).toEqual([1]);
    expect(await opener!.evaluate(node => node.ownerDocument.activeElement === node)).toBe(false);
  });
  test('unsupported PiP explains the limit and still offers an in-app mini map', async ({ page }) => {
    await page.addInitScript(() => Object.defineProperty(window, 'documentPictureInPicture', { configurable: true, value: undefined }));
    await fixture(page); await openJourneyInformation(page); await expect(page.getByRole('button', { name: 'Bản đồ nổi trên ứng dụng khác', exact: true })).toBeDisabled();
    await expect(page.getByText(/Trình duyệt này chưa hỗ trợ cửa sổ nổi/)).toBeVisible();
    await page.getByRole('button', { name: 'Mở menu điều hướng', exact: true }).click(); await page.getByRole('link', { name: 'Dashboard', exact: true }).click();
    await expect(page.getByTestId('compact-journey')).toBeVisible(); await expect(page.getByRole('button', { name: 'Mở bản đồ chuyến đi', exact: true })).toBeEnabled();
  });
  test('signing out closes PiP and clears sharing from the old session', async ({ page }) => {
    const errors: string[] = []; page.on('pageerror', e => errors.push(e.message));
    await fixture(page); await resume(page); await expect(status(page)).toContainText('sẵn sàng');
    await openJourneyInformation(page);
    const opener = await page.getByRole('button', { name: 'Bản đồ nổi trên ứng dụng khác', exact: true }).elementHandle();
    await page.getByRole('button', { name: 'Bản đồ nổi trên ứng dụng khác', exact: true }).click();
    await expect.poll(() => page.evaluate(() => !!window.documentPictureInPicture?.window)).toBe(true);
    await page.getByRole('button', { name: 'Mở menu điều hướng', exact: true }).click(); await page.getByRole('link', { name: 'Dashboard', exact: true }).click();
    await page.getByRole('button', { name: /^Tài khoản:/ }).click(); await page.getByRole('menuitem', { name: 'Đăng xuất', exact: true }).click();
    await expect(page).toHaveURL(/\/login$/); await expect.poll(() => page.evaluate(() => window.documentPictureInPicture?.window == null)).toBe(true);
    await expect.poll(async () => (await probe(page)).cleared).toEqual([1]); await expect(page.getByTestId('journey-workspace')).toHaveCount(0);
    expect(await opener!.evaluate(node => node.ownerDocument.activeElement === node)).toBe(false);
    expect(errors).toEqual([]);
  });
  test('PiP denial keeps the full canvas and shows a recoverable message', async ({ page }) => {
    await page.addInitScript(() => Object.defineProperty(window, 'documentPictureInPicture', { configurable: true, value: { requestWindow: async () => { throw new DOMException('synthetic denial', 'NotAllowedError'); } } }));
    await fixture(page); await openJourneyInformation(page); await page.getByRole('button', { name: 'Bản đồ nổi trên ứng dụng khác', exact: true }).click();
    await expect(page.getByRole('alert')).toContainText('Chưa mở được cửa sổ nổi'); await expect(page.locator('.maplibregl-canvas')).toBeVisible();
  });
  for (const width of [320, 390, 1280]) test(`trip information fits and is keyboard reachable at${width}`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 }); await fixture(page); await closeGps(page); await openJourneyInformation(page);
    const close = page.getByRole('button', { name: 'Đóng thông tin chuyến đi', exact: true });
    if (width < 640) await expect(close).toBeFocused();
    else await page.getByLabel('Thông tin chuyến đi', { exact: true }).focus();
    const info = page.getByTestId('journey-information');
    const assistant = info.locator('summary').filter({ hasText: 'Trợ lý lái xe' });
    const navigation = info.getByRole('button', { name: 'Giọng chỉ đường', exact: true });
    const voiceTest = page.getByRole('button', { name: 'Thử giọng chỉ đường', exact: true });
    const safety = info.getByRole('button', { name: 'Giọng cảnh báo an toàn', exact: true });
    const mode = info.getByRole('combobox', { name: 'Chế độ cảnh báo biển báo', exact: true });
    const pip = info.getByRole('button', { name: 'Bản đồ nổi trên ứng dụng khác', exact: true });
    await expect(info.getByRole('button', { name: /chia sẻ GPS|Đo tốc độ bằng GPS/ })).toHaveCount(0);
    const controls = [assistant, navigation, ...(await voiceTest.isEnabled() ? [voiceTest] : []), safety, mode, pip];
    const reached: number[] = [];
    // Traverse actual focusable controls, checking no omission, cycle or invisible focus.
    for (let step = 0; step < 12; step++) {
      await page.keyboard.press('Tab');
      const index = (await Promise.all(controls.map(control => control.evaluate(node => node === document.activeElement)))).indexOf(true);
      expect(index, 'Tab must reach a visible journey control').toBeGreaterThanOrEqual(0);
      expect(reached, 'Tab must visit each journey control once').not.toContain(index);
      reached.push(index);
      const control = controls[index]; await expect(control).toBeVisible();
      expect(await control.evaluate(node => { const css = getComputedStyle(node); return css.outlineStyle !== 'none' && parseFloat(css.outlineWidth) > 0; }), 'Visible focus outline').toBe(true);
      if (index === controls.length - 1) break;
    }
    expect(reached).toEqual(controls.map((_, index) => index));
    await page.keyboard.press('Shift+Tab'); await expect(mode).toBeFocused();
    await page.keyboard.press('ArrowDown'); await expect(mode).toHaveValue('beginner');
    await page.keyboard.press('ArrowUp'); await expect(mode).toHaveValue('standard');
    await page.keyboard.press('Shift+Tab'); await expect(safety).toBeFocused();
    await page.keyboard.press('Space'); await expect(safety).toHaveAttribute('aria-pressed', 'false');
    await page.keyboard.press('Space'); await expect(safety).toHaveAttribute('aria-pressed', 'true');
    await page.keyboard.press('Tab'); await expect(mode).toBeFocused();
    await page.keyboard.press('Tab'); await expect(pip).toBeFocused();
    if (width < 640) {
      await page.keyboard.press('Escape');
      await expect(page.getByLabel('Thông tin chuyến đi', { exact: true })).toBeFocused();
    } else {
      await page.keyboard.press('Enter');
      await expect.poll(() => page.evaluate(() => !!window.documentPictureInPicture?.window?.document.querySelector('[data-testid="compact-journey"]'))).toBe(true);
      await page.evaluate(() => window.documentPictureInPicture!.window!.close());
      await expect(page.getByTestId('immersive-journey')).toBeVisible(); await page.bringToFront();
      await expect(pip).toBeFocused();
      expect(await pip.evaluate(node => node.matches(':focus-visible') && parseFloat(getComputedStyle(node).outlineWidth) > 0)).toBe(true);
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  });
  test('focus return after mouse/app restore keeps the same canvas and publisher', async ({ page }) => {
    await fixture(page); await resume(page); await expect(status(page)).toContainText('sẵn sàng');
    await openJourneyInformation(page);
    const canvas = await page.locator('.maplibregl-canvas').elementHandle();
    const pip = page.getByTestId('journey-information').getByRole('button', { name: 'Bản đồ nổi trên ứng dụng khác', exact: true });
    await pip.click(); await expect(page.getByRole('button', { name: 'Đưa bản đồ về đây', exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'Đưa bản đồ về đây', exact: true }).click();
    await expect(pip).toBeFocused(); await pip.click();
    await expect.poll(() => page.evaluate(() => !!window.documentPictureInPicture?.window)).toBe(true);
    await page.evaluate(() => window.documentPictureInPicture!.window!.close()); await expect(pip).toBeFocused();
    expect(await canvas!.evaluate(node => node === document.querySelector('.maplibregl-canvas'))).toBe(true);
    expect(await probe(page)).toEqual({ calls: 1, cleared: [] });
  });
  test('focus returns to the Mini opener and Tab reaches expand', async ({ page }) => {
    await fixture(page);
    await page.getByRole('button', { name: 'Mở menu điều hướng', exact: true }).click(); await page.getByRole('link', { name: 'Dashboard', exact: true }).click();
    const compact = page.getByTestId('compact-journey'), pip = compact.getByRole('button', { name: 'Bản đồ nổi trên ứng dụng khác', exact: true });
    await expect(compact).toBeVisible(); await pip.focus(); await page.keyboard.press('Enter');
    await expect.poll(() => page.evaluate(() => !!window.documentPictureInPicture?.window)).toBe(true);
    await page.evaluate(() => window.documentPictureInPicture!.window!.close()); await page.bringToFront();
    await expect(pip).toBeFocused(); await page.keyboard.press('Tab');
    await expect(compact.getByRole('button', { name: 'Mở bản đồ chuyến đi', exact: true })).toBeFocused();
  });
  test('focus falls back to the visible Full PiP control when Mini expand removes its opener', async ({ page }) => {
    await fixture(page);
    await openJourneyInformation(page);
    await page.getByRole('button', { name: 'Mở menu điều hướng', exact: true }).click(); await page.getByRole('link', { name: 'Dashboard', exact: true }).click();
    await page.getByTestId('compact-journey').getByRole('button', { name: 'Bản đồ nổi trên ứng dụng khác', exact: true }).click();
    await expect.poll(() => page.evaluate(() => !!window.documentPictureInPicture?.window?.document.querySelector('[data-testid="compact-journey"]'))).toBe(true);
    await page.evaluate(() => window.documentPictureInPicture!.window!.document.querySelector<HTMLButtonElement>('button[aria-label="Mở bản đồ chuyến đi"]')!.click());
    await expect(page.getByTestId('immersive-journey')).toBeVisible();
    await test.info().attach('focus-after-expand', { body: JSON.stringify(await page.evaluate(() => ({ focused: document.activeElement?.outerHTML, hasFocus: document.hasFocus(), controls: Array.from(document.querySelectorAll<HTMLElement>('[data-testid="journey-workspace"] button, summary')).map(n => ({ text: n.textContent, label: n.getAttribute('aria-label'), tab: n.tabIndex, visible: n.getClientRects().length > 0 })) }))), contentType: 'application/json' });
    await expect(page.getByTestId('journey-information').getByRole('button', { name: 'Bản đồ nổi trên ứng dụng khác', exact: true })).toBeFocused();
  });
  for (const unavailable of ['hidden', 'disabled'] as const) test(`focus avoids the ${unavailable} PiP opener`, async ({ page }) => {
    await fixture(page); await openJourneyInformation(page); await page.getByRole('button', { name: 'Bản đồ nổi trên ứng dụng khác', exact: true }).click();
    await expect.poll(() => page.evaluate(() => !!window.documentPictureInPicture?.window)).toBe(true);
    await page.evaluate(unavailable => {
      const win = window.documentPictureInPicture!.window!, info = win.document.querySelector<HTMLDetailsElement>('[data-testid="journey-information"]')!;
      if (unavailable === 'hidden') info.open = false;
      else Array.from(info.querySelectorAll('button')).find(b => b.textContent === 'Bản đồ nổi trên ứng dụng khác')!.disabled = true;
      win.close();
    }, unavailable);
    await test.info().attach('focus-after-unavailable', { body: JSON.stringify(await page.evaluate(() => ({ focused: document.activeElement?.outerHTML, hasFocus: document.hasFocus(), controls: Array.from(document.querySelectorAll<HTMLElement>('[data-testid="journey-workspace"] button, summary')).map(n => ({ text: n.textContent, label: n.getAttribute('aria-label'), tab: n.tabIndex, visible: n.getClientRects().length > 0 })) }))), contentType: 'application/json' });
    await expect(page.getByLabel('Thông tin chuyến đi', { exact: true })).toBeFocused();
  });
  test('focus already chosen on another control wins over PiP return', async ({ page }) => {
    await fixture(page); await openJourneyInformation(page); await page.getByRole('button', { name: 'Bản đồ nổi trên ứng dụng khác', exact: true }).click();
    await expect.poll(() => page.evaluate(() => !!window.documentPictureInPicture?.window)).toBe(true);
    const menu = page.getByRole('button', { name: 'Mở menu điều hướng', exact: true }); await menu.focus();
    await page.evaluate(() => window.documentPictureInPicture!.window!.close()); await expect(page.getByTestId('immersive-journey')).toBeVisible();
    await expect(menu).toBeFocused();
  });
  test('simulated background PiP close waits for foreground and cancels return on new input', async ({ page }) => {
    await fixture(page); await openJourneyInformation(page); const pip = page.getByTestId('journey-information').getByRole('button', { name: 'Bản đồ nổi trên ứng dụng khác', exact: true });
    await pip.focus(); await page.keyboard.press('Enter'); await expect.poll(() => page.evaluate(() => !!window.documentPictureInPicture?.window)).toBe(true);
    // Headless Chrome keeps hasFocus true across bringToFront; model browser visibility explicitly.
    const background = () => page.evaluate(() => { Object.defineProperty(document, 'hidden', { configurable: true, value: true }); Object.defineProperty(document, 'hasFocus', { configurable: true, value: () => false }); });
    const foreground = () => page.evaluate(() => { Object.defineProperty(document, 'hidden', { configurable: true, value: false }); Object.defineProperty(document, 'hasFocus', { configurable: true, value: () => true }); window.dispatchEvent(new Event('focus')); });
    await background();
    await page.evaluate(() => window.documentPictureInPicture!.window!.close()); await expect(page.getByTestId('immersive-journey')).toBeVisible();
    await expect(pip).not.toBeFocused(); await foreground(); await expect(pip).toBeFocused();
    await page.keyboard.press('Enter'); await expect.poll(() => page.evaluate(() => !!window.documentPictureInPicture?.window)).toBe(true);
    await background(); await page.evaluate(() => window.documentPictureInPicture!.window!.close());
    await expect(page.getByTestId('immersive-journey')).toBeVisible();
    const menu = page.getByRole('button', { name: 'Mở menu điều hướng', exact: true });
    await page.evaluate(() => document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', bubbles: true })));
    await menu.focus(); await foreground(); await expect(menu).toBeFocused();
  });
  test('an old repeated close cannot steal focus or close a quickly reopened PiP', async ({ page }) => {
    await fixture(page); await openJourneyInformation(page); const pip = page.getByTestId('journey-information').getByRole('button', { name: 'Bản đồ nổi trên ứng dụng khác', exact: true });
    await pip.focus(); await page.keyboard.press('Enter'); await expect.poll(() => page.evaluate(() => !!window.documentPictureInPicture?.window)).toBe(true);
    await page.evaluate(() => { const old = window.documentPictureInPicture!.window!; Object.defineProperty(window, '__closedFocusPip', { value: old }); old.close(); });
    await expect(pip).toBeFocused(); await page.keyboard.press('Enter'); await expect.poll(() => page.evaluate(() => !!window.documentPictureInPicture?.window)).toBe(true);
    await page.evaluate(() => (window as unknown as { __closedFocusPip: Window }).__closedFocusPip.dispatchEvent(new Event('pagehide')));
    await expect.poll(() => page.evaluate(() => !!window.documentPictureInPicture?.window?.document.querySelector('.maplibregl-canvas'))).toBe(true);
    await page.evaluate(() => window.documentPictureInPicture!.window!.close()); await expect(pip).toBeFocused();
  });
});
