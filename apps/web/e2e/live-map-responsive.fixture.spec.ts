import { expect, test, type Page, type WebSocketRoute } from '@playwright/test';
import { openJourneyInformation, openMapDetails } from './map-test-controls';
import { acceptedOnboarding } from './accepted-onboarding';

// WEB-07: real LiveMapPage, useLiveTrip, Socket.IO client and MapLibre canvas.
// Only HTTP/Socket.IO wire data, style and raster tiles are synthetic fixtures.
// CSS font stress is not native browser/text zoom or a device certification.
const TOKEN = 'fixture-live-map-token';
const TRIP_ID = '00000000-0000-4000-8000-000000000077';
const USER = { id: '00000000-0000-4000-8000-000000000007', email: 'live.map@example.com', onboarding: acceptedOnboarding };
const TRIP = { id: TRIP_ID, vehicle_id: '00000000-0000-4000-8000-000000000017', status: 'active', started_at: '2026-01-01T00:00:00.000Z', ended_at: null, distance_km: 0, duration_minutes: 0, mismatch_warning_count: 0 };
const CORS = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' };
const STALE = 'Mất kết nối trực tiếp — đang thử kết nối lại...';
const ERROR = 'Không kết nối được máy chủ — đang thử lại...';
const EMPTY = 'Chưa có chuyến đi nào đang diễn ra';
const ATTRIBUTION = 'Fixture map attribution';
const PIXEL = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=', 'base64');
interface FixtureOptions { noTrip?: boolean; waiting?: boolean; tileFailure?: boolean; pollError?: boolean; copyrightFailure?: boolean }

async function fixture(page: Page, options: FixtureOptions = {}) {
  const calls: { method: string; path: string; token?: string; body: string | null }[] = [];
  const sockets: WebSocketRoute[] = [];
  const packets: string[] = [];
  let rejectConnections = false;
  let positionIndex = 0;
  let tileRequests = 0;
  await page.addInitScript((token) => {
    sessionStorage.setItem('novaway_web_token', token);
    Object.defineProperty(navigator.permissions, 'query', { value: async () => ({ state: 'granted' }) });
    if (!Object.hasOwn(navigator, 'geolocation')) Object.defineProperty(navigator, 'geolocation', { value: {
      getCurrentPosition: (_success: PositionCallback, error: PositionErrorCallback) => error({ code: 1 } as GeolocationPositionError),
    } });
  }, TOKEN);
  await page.route('**/api/**', async (route) => {
    const request = route.request();
    if (request.method() === 'OPTIONS') return route.fulfill({ status: 200, headers: CORS, body: '' });
    const path = new URL(request.url()).pathname;
    calls.push({ method: request.method(), path, token: request.headers()['authorization'], body: request.postData() });
    if (path === '/api/navigation/status') return route.fulfill({ status: 200, contentType: 'application/json', headers: CORS, body: JSON.stringify({ enabled: false, provider: null }) });
    const body = path === '/api/auth/me' ? USER : path === '/api/vehicles' ? { vehicles: [{ id: TRIP.vehicle_id, type: 'car', license_plate: 'QA-ENTRY', brand_model: 'Fixture', is_active: true }] } : path === '/api/trips' ? options.pollError ? { error_code: 'FIXTURE_SERVER_ERROR', message: 'Fixture trip polling error' } : { trips: options.noTrip ? [] : [TRIP] } : null;
    return route.fulfill({ status: options.pollError && path === '/api/trips' ? 500 : body ? 200 : 500, contentType: 'application/json', headers: CORS, body: JSON.stringify(body ?? { error_code: 'UNEXPECTED_FIXTURE_REQUEST', message: 'Unexpected fixture request' }) });
  });
  await page.route('https://maps.hereapi.com/v3/copyright?*', (route) => route.fulfill({
    status: options.copyrightFailure ? 503 : 200, contentType: 'application/json', headers: CORS,
    body: JSON.stringify({ copyrights: { fixture: [{ label: ATTRIBUTION, minLevel: 0, maxLevel: 30, boundingBoxes: [] }] },
      resources: { base: { styles: { 'explore.day': ['fixture'], 'explore.night': ['fixture'], 'explore.satellite.day': ['fixture'] } } } }),
  }));
  await page.route('https://maps.hereapi.com/v3/base/**', (route) => {
    tileRequests++;
    return options.tileFailure ? route.abort('failed') : route.fulfill({ contentType: 'image/png', headers: CORS, body: PIXEL });
  });
  const sendPosition = (speed = 38) => {
    positionIndex++;
    const payload = { trip_id: TRIP_ID, vehicle_id: TRIP.vehicle_id, latitude: 10.762622 + positionIndex * 0.0001, longitude: 106.660172 + positionIndex * 0.0001, speed_kmh: speed, timestamp: '2026-01-01T00:00:01.000Z' };
    sockets.at(-1)?.send(`42/realtime,${JSON.stringify(['location:broadcast', payload])}`);
  };
  await page.routeWebSocket('**/socket.io/**', (socket) => {
    sockets.push(socket);
    socket.send('0{"sid":"fixture-engine","upgrades":[],"pingInterval":25000,"pingTimeout":20000,"maxPayload":1000000}');
    socket.onMessage((message) => {
      const packet = String(message);
      packets.push(packet);
      if (packet.startsWith('40/realtime,')) {
        socket.send(rejectConnections ? '44/realtime,{"message":"Fixture connection rejected"}' : '40/realtime,{"sid":"fixture-namespace"}');
        if (!rejectConnections) socket.send('42/realtime,["connection:ready",{"authenticated":true}]');
      }
      if (packet.startsWith('42/realtime,["join:trip"') && !options.waiting) {
        sendPosition(37);
        sendPosition(38);
      }
      if (packet === '3') return;
    });
  });
  return {
    calls, packets, sendPosition,
    endTrip: () => { options.noTrip = true; },
    failTiles: () => { options.tileFailure = true; },
    recoverTiles: () => { options.tileFailure = false; },
    tileRequests: () => tileRequests,
    recoverCopyright: () => { options.copyrightFailure = false; },
    disconnect: () => sockets.at(-1)?.send('41/realtime,'),
    failConnection: () => { rejectConnections = true; sockets.at(-1)?.close(); },
  };
}

async function open(page: Page, options: FixtureOptions = {}) {
  const transport = await fixture(page, options);
  await page.goto('/start-trip');
  if (options.waiting) await openJourneyInformation(page);
  if (options.noTrip || options.waiting || options.pollError) await expect(page.getByText(options.waiting ? 'Chưa nhận được vị trí phương tiện. Bạn vẫn có thể kết thúc chuyến đi.' : options.pollError ? 'Chưa kiểm tra được trạng thái chuyến đi' : EMPTY, { exact: true })).toBeVisible();
  else {
    await expect(page.getByText('38 km/h', { exact: false })).toBeVisible();
    await expect(page.locator('.maplibregl-canvas')).toBeVisible();
    await expect(page.locator('.maplibregl-ctrl-attrib-inner')).toContainText(ATTRIBUTION);
    await expect.poll(transport.tileRequests).toBeGreaterThan(0);
  }
  return transport;
}

async function canvasFits(page: Page) {
  await expect.poll(() => page.locator('.maplibregl-canvas').evaluate((canvas) => {
    const box = canvas.getBoundingClientRect();
    const map = canvas.closest('.maplibregl-map')!.getBoundingClientRect();
    return { width: Math.round(box.width - map.width), height: Math.round(box.height - map.height), nonzero: box.width > 0 && box.height > 0, bitmap: Math.abs((canvas as HTMLCanvasElement).width - box.width * devicePixelRatio) <= 2 };
  })).toEqual({ width: 0, height: 0, nonzero: true, bitmap: true });
}

async function labelsFit(page: Page) {
  const main = page.getByRole('main');
  const speed = page.getByText('38 km/h', { exact: false });
  const stale = page.getByText(STALE, { exact: false });
  const error = page.getByText(ERROR, { exact: false });
  const labels = [speed, ...(await stale.count() ? [stale] : []), ...(await error.count() ? [error] : [])];
  const mainBox = (await main.boundingBox())!;
  const boxes = [];
  for (const label of labels) {
    const box = (await label.boundingBox())!;
    boxes.push(box);
    expect(box.x).toBeGreaterThanOrEqual(mainBox.x);
    expect(box.x + box.width).toBeLessThanOrEqual(mainBox.x + mainBox.width + 1);
    expect(await label.evaluate((node) => node.scrollWidth <= node.clientWidth + 1 && node.scrollHeight <= node.clientHeight + 1)).toBe(true);
  }
  if (boxes.length === 2) {
    const [a, b] = boxes;
    expect(a.x + a.width <= b.x || b.x + b.width <= a.x || a.y + a.height <= b.y || b.y + b.height <= a.y).toBe(true);
  }
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
}

async function attributionReachable(page: Page) {
  const attribution = page.locator('.maplibregl-ctrl-attrib');
  await attribution.scrollIntoViewIfNeeded();
  await expect(attribution).toBeInViewport({ ratio: 0.99 });
  const toggle = attribution.getByRole('button');
  if (await toggle.isVisible()) await toggle.click();
  const target = page.locator('.maplibregl-ctrl-attrib-inner');
  await expect(target).toContainText(ATTRIBUTION);
  await expect(target).toBeVisible();
  const hit = await target.evaluate((el) => {
    const box = el.getBoundingClientRect();
    const top = document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2);
    return { clear: el.contains(top), top: top?.outerHTML.slice(0, 250), box: { x: box.x, y: box.y, width: box.width, height: box.height } };
  });
  expect(hit, 'copyright must not be obstructed by journey controls').toMatchObject({ clear: true });
}

function readOnly(transport: Awaited<ReturnType<typeof fixture>>) {
  expect(transport.calls.length).toBeGreaterThan(0);
  expect(transport.calls.every((call) => call.method === 'GET' && call.body === null && call.token === `Bearer ${TOKEN}` && ['/api/auth/me', '/api/trips', '/api/navigation/status'].includes(call.path))).toBe(true);
  expect(transport.packets.some((packet) => packet.includes(`"token":"${TOKEN}"`))).toBe(true);
  expect(transport.packets.some((packet) => packet === `42/realtime,["join:trip",{"trip_id":"${TRIP_ID}"}]`)).toBe(true);
  expect(transport.packets.some((packet) => packet.includes('location:update'))).toBe(false);
}

test.describe('responsive live map — fixture transports, real map', () => {
  test.beforeAll(async ({ browser }) => console.info(`WEB-07 fixture browser: ${browser.version()}`));
  test('ending the trip keeps the same map canvas without an invented vehicle', async ({ page }) => {
    const transport = await open(page);
    const canvas = await page.locator('.maplibregl-canvas').elementHandle();
    transport.endTrip();
    await expect(page.getByRole('img', { name: 'Vị trí phương tiện', exact: true })).toHaveCount(0, { timeout: 8000 });
    await expect(page.locator('.maplibregl-canvas')).toBeVisible();
    expect(await canvas!.evaluate(node => node.isConnected)).toBe(true);
    await expect(page.getByRole('button', { name: 'Vị trí của tôi', exact: true })).toBeVisible();
    await expect(page.getByLabel('Tốc độ hành trình', { exact: true })).toContainText('—');
    readOnly(transport);
  });
  test('failed tile retry preserves loaded imagery and later recovers', async ({ page }) => {
    const pageErrors: string[] = [];
    page.on('pageerror', error => pageErrors.push(error.message));
    await page.emulateMedia({ reducedMotion: 'reduce' });
    const transport = await open(page);
    const canvas = page.locator('.maplibregl-canvas');
    // Wait for the successful images before causing a failure on a new zoom level.
    await expect(canvas).toBeVisible();
    await canvas.screenshot();
    transport.failTiles();
    await page.getByRole('button', { name: 'Phóng to bản đồ', exact: true }).click();
    await expect(page.getByRole('button', { name: 'Thử tải bản đồ lại', exact: true })).toBeVisible();
    const patch = async () => {
      const box = (await canvas.boundingBox())!;
      return page.screenshot({ clip: { x: box.x + 16, y: box.y + box.height / 2, width: 64, height: 64 } });
    };
    const before = await patch();
    const calls = transport.tileRequests();
    await page.getByRole('button', { name: 'Thử tải bản đồ lại', exact: true }).click();
    await expect.poll(transport.tileRequests).toBeGreaterThan(calls);
    await expect(page.getByRole('button', { name: 'Thử tải bản đồ lại', exact: true })).toBeVisible();
    expect(await patch()).toEqual(before);
    transport.recoverTiles();
    await page.getByRole('button', { name: 'Thử tải bản đồ lại', exact: true }).click();
    await expect(page.getByRole('button', { name: 'Thử tải bản đồ lại', exact: true })).toHaveCount(0);
    await expect(page.getByText('38 km/h', { exact: false })).toBeVisible();
    expect(pageErrors).toEqual([]);
    readOnly(transport);
  });
  test('map browsing without a trip never invents a vehicle or starts tracking', async ({ page }) => {
    const transport = await open(page, { noTrip: true });
    expect(transport.tileRequests()).toBe(0);
    await page.getByRole('button', { name: 'Xem bản đồ', exact: true }).click();
    await expect(page.locator('.maplibregl-canvas')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Về vị trí phương tiện', exact: true })).toBeDisabled();
    await expect(page.getByRole('button', { name: 'Vị trí của tôi', exact: true })).toBeVisible();
    await expect(page.getByRole('img', { name: 'Vị trí phương tiện', exact: true })).toHaveCount(0);
    await expect(page.getByLabel('Tốc độ hành trình', { exact: true })).toContainText('—');
    expect(transport.calls.every(call => call.method === 'GET')).toBe(true);
    expect(transport.packets.some(packet => packet.includes('location:update'))).toBe(false);
  });
  test('device lookup starts automatically, uses reported accuracy and never writes trip GPS', async ({ page }) => {
    await page.addInitScript(() => {
      const state = { calls: 0, options: null as PositionOptions | null, complete: null as (() => void) | null };
      Object.defineProperty(window, '__deviceLookup', { value: state });
      Object.defineProperty(navigator, 'geolocation', { value: {
        getCurrentPosition: (success: PositionCallback, _error: PositionErrorCallback, options: PositionOptions) => {
          state.calls++;
          state.options = options;
          state.complete = () => success({ coords: { latitude: 10.763, longitude: 106.661, accuracy: 18 }, timestamp: Date.now() } as GeolocationPosition);
        },
      } });
    });
    const transport = await open(page);
    await expect.poll(() => page.evaluate(() => (window as Window & { __deviceLookup: { calls: number } }).__deviceLookup.calls)).toBe(1);
    const stored = await page.evaluate(() => ({ local: { ...localStorage }, session: { ...sessionStorage } }));
    await expect(page.getByRole('button', { name: 'Đang tìm vị trí…', exact: true })).toBeDisabled();
    expect(await page.evaluate(() => {
      const state = (window as Window & { __deviceLookup: { calls: number; options: PositionOptions; complete: () => void } }).__deviceLookup;
      state.complete();
      return { calls: state.calls, options: state.options };
    })).toEqual({ calls: 1, options: { enableHighAccuracy: true, maximumAge: 0, timeout: 12000 } });
    await openMapDetails(page);
    await expect(page.getByText('Vị trí thiết bị: độ chính xác khoảng ±18 m.', { exact: true })).toBeVisible();
    await expect(page.getByRole('img', { name: 'Vị trí thiết bị của tôi', exact: true })).toBeVisible();
    await expect(page.getByRole('img', { name: 'Vị trí phương tiện', exact: true })).toHaveCount(1);
    transport.sendPosition(49);
    await expect(page.getByText('49 km/h', { exact: false })).toBeVisible();
    expect(await page.evaluate(() => ({ local: { ...localStorage }, session: { ...sessionStorage } }))).toEqual(stored);
    readOnly(transport);
  });
  for (const scenario of ['denied', 'timeout', 'stale', 'approximate'] as const) test(`device lookup handles ${scenario} without replacing the vehicle`, async ({ page }) => {
    await page.addInitScript(scenario => {
      Object.defineProperty(navigator, 'geolocation', { value: {
        getCurrentPosition: (success: PositionCallback, error: PositionErrorCallback) => {
          if (scenario === 'denied' || scenario === 'timeout') error({ code: scenario === 'denied' ? 1 : 3 } as GeolocationPositionError);
          else success({ coords: { latitude: 10.763, longitude: 106.661, accuracy: 1200 }, timestamp: Date.now() - (scenario === 'stale' ? 60000 : 0) } as GeolocationPosition);
        },
      } });
    }, scenario);
    const transport = await open(page);
    await page.getByRole('button', { name: 'Vị trí của tôi', exact: true }).click();
    await openMapDetails(page);
    const message = { denied: 'Chưa được cấp quyền vị trí.', timeout: 'Thiết bị chưa trả vị trí.', stale: 'Vị trí nhận được đã cũ hoặc không hợp lệ.', approximate: 'Vị trí gần đúng; thiết bị chưa cung cấp độ chính xác cao.' }[scenario];
    await expect(page.getByTestId('map-details').getByText(message, { exact: false })).toBeVisible();
    await expect(page.getByRole('img', { name: 'Vị trí thiết bị của tôi', exact: true })).toHaveCount(scenario === 'approximate' ? 1 : 0);
    transport.sendPosition(47);
    await expect(page.getByText('47 km/h', { exact: false })).toBeVisible();
    readOnly(transport);
  });
  test('copyright control updates after delayed metadata and style changes', async ({ page }) => {
    await fixture(page);
    let release!: () => void;
    const ready = new Promise<void>(resolve => { release = resolve; });
    await page.route('https://maps.hereapi.com/v3/copyright?*', async route => {
      await ready;
      await route.fulfill({ contentType: 'application/json', headers: CORS,
        body: JSON.stringify({ copyrights: {
          base: [{ label: ATTRIBUTION, minLevel: 0, maxLevel: 20, boundingBoxes: [] }],
          sat: [{ label: 'Fixture satellite supplier', minLevel: 0, maxLevel: 20, boundingBoxes: [] }],
        }, resources: { base: { styles: { 'explore.day': ['base'], 'explore.night': ['base'], 'explore.satellite.day': ['base', 'sat'] } } } }),
      });
    });
    await page.goto('/start-trip');
    await expect(page.locator('.maplibregl-canvas')).toBeVisible();
    release();
    const attribution = page.locator('.maplibregl-ctrl-attrib-inner');
    await expect(attribution).toContainText(ATTRIBUTION);
    await page.getByRole('button', { name: 'Vệ tinh', exact: true }).click();
    await expect(attribution).toContainText('Fixture satellite supplier');
    await page.getByRole('button', { name: 'Đường phố', exact: true }).click();
    await expect(attribution).toContainText(ATTRIBUTION);
    await expect(attribution).not.toContainText('Fixture satellite supplier');
  });
  test('HERE styles and controls preserve trip position, session and live updates', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.clock.setFixedTime(new Date('2026-11-02T10:00:00+07:00'));
    const urls: string[] = [];
    page.on('request', request => { if (request.url().startsWith('https://maps.hereapi.com/v3/base/')) urls.push(request.url()); });
    const transport = await open(page);
    for (const [name, style] of [['Vệ tinh', 'explore.satellite.day'], ['Đường phố', 'explore.day']]) {
      await page.getByRole('button', { name, exact: true }).click();
      await expect(page.getByRole('button', { name, exact: true })).toHaveAttribute('aria-pressed', 'true');
      await expect.poll(() => urls.some(url => new URL(url).searchParams.get('style') === style)).toBe(true);
      await expect(page.locator('.maplibregl-marker')).toHaveCount(1);
    }
    await page.getByRole('button', { name: 'Phóng to bản đồ', exact: true }).click();
    await page.getByRole('button', { name: 'Về vị trí phương tiện', exact: true }).click();
    transport.sendPosition(42);
    await expect(page.getByText('42 km/h', { exact: false })).toBeVisible();
    await expect(page).toHaveURL(/\/start-trip$/);
    expect(await page.evaluate(() => sessionStorage.getItem('novaway_web_token'))).toBe(TOKEN);
    await attributionReachable(page);
    readOnly(transport);
  });

  test('copyright failure blocks tiles and explicit retry recovers without changing the trip', async ({ page }) => {
    const transport = await fixture(page, { copyrightFailure: true });
    await page.goto('/start-trip');
    await expect(page.getByText('Không tải được bản đồ HERE. Vị trí chuyến đi vẫn được giữ.', { exact: true })).toBeVisible();
    expect(transport.tileRequests()).toBe(0);
    await expect(page.getByText('38 km/h', { exact: false })).toBeVisible();
    transport.recoverCopyright();
    await page.getByRole('button', { name: 'Thử tải bản đồ lại', exact: true }).click();
    await expect.poll(() => transport.tileRequests()).toBeGreaterThan(0);
    await expect(page.getByText('Không tải được bản đồ HERE. Vị trí chuyến đi vẫn được giữ.', { exact: true })).toHaveCount(0);
    readOnly(transport);
  });
  for (const viewport of [{ width: 320, height: 568 }, { width: 360, height: 800 }, { width: 390, height: 844 }, { width: 430, height: 932 }, { width: 844, height: 390 }, { width: 1024, height: 768 }, { width: 1280, height: 720 }]) {
    test(`${viewport.width}×${viewport.height}: connected, disconnected, attribution and canvas`, async ({ page }) => {
      await page.setViewportSize(viewport);
      const transport = await open(page);
      await canvasFits(page);
      await labelsFit(page);
      transport.disconnect();
      await openJourneyInformation(page);
    await expect(page.getByText(STALE, { exact: false })).toBeVisible();
      await labelsFit(page);
      await attributionReachable(page);
      readOnly(transport);
    });
  }

  test('connection error keeps last position, speed and readable status', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 568 });
    const transport = await open(page);
    transport.failConnection();
    await openJourneyInformation(page);
    await expect(page.getByText(ERROR, { exact: false })).toBeVisible({ timeout: 15_000 });
    await labelsFit(page);
    await canvasFits(page);
    await attributionReachable(page);
    readOnly(transport);
  });

  for (const options of [{ noTrip: true }, { waiting: true }, { pollError: true }]) test(`trip lookup layout distinguishes absent, waiting and failed states ${JSON.stringify(options)}`, async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 180 });
    const transport = await open(page, options);
    const empty = page.getByText('waiting' in options ? 'Chưa nhận được vị trí phương tiện. Bạn vẫn có thể kết thúc chuyến đi.' : 'pollError' in options ? 'Chưa kiểm tra được trạng thái chuyến đi' : EMPTY, { exact: true });
    await empty.scrollIntoViewIfNeeded();
    await expect(empty).toBeInViewport({ ratio: 0.99 });
    expect(await empty.evaluate((el) => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
    // GPS-W02: an active trip can display its base map before the first broadcast.
    await expect(page.locator('.maplibregl-canvas')).toHaveCount('waiting' in options ? 1 : 0);
    expect(transport.calls.every((call) => call.method === 'GET')).toBe(true);
  });

  test('tile failure preserves real canvas, live data and attribution', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 568 });
    const transport = await open(page, { tileFailure: true });
    await canvasFits(page);
    await labelsFit(page);
    await attributionReachable(page);
    transport.sendPosition(51);
    await expect(page.getByText('51 km/h', { exact: false })).toBeVisible();
    readOnly(transport);
  });

  test('touch/DPR2 orientation retains real marker updates and usable attribution', async ({ browser, baseURL }) => {
    const context = await browser.newContext({ baseURL, viewport: { width: 390, height: 844 }, hasTouch: true, deviceScaleFactor: 2 });
    try {
      const page = await context.newPage();
      const transport = await open(page);
      expect(await page.evaluate(() => ({ touch: navigator.maxTouchPoints, dpr: devicePixelRatio }))).toEqual({ touch: 1, dpr: 2 });
      const marker = page.locator('.maplibregl-marker');
      const before = (await marker.boundingBox())!;
      transport.sendPosition(43);
      await expect(page.getByText('43 km/h', { exact: false })).toBeVisible();
      await expect.poll(async () => {
        const after = (await marker.boundingBox())!;
        return Math.abs(after.x - before.x) + Math.abs(after.y - before.y);
      }).toBeGreaterThan(0);
      await page.setViewportSize({ width: 844, height: 390 });
      await canvasFits(page);
      await attributionReachable(page);
      await expect(page.getByText('43 km/h', { exact: false })).toBeVisible();
      const trigger = page.getByRole('button', { name: 'Mở menu điều hướng' });
      await trigger.tap();
      await page.getByRole('button', { name: 'Đóng menu điều hướng' }).tap();
      await expect(page.getByTestId('navigation-backdrop')).toHaveCount(0);
      await page.locator('.maplibregl-canvas').tap({ position: { x: 200, y: 200 } });
      readOnly(transport);
    } finally {
      await context.close();
    }
  });

  test('lg boundary and container-only resize update actual canvas without losing live data', async ({ page }) => {
    const transport = await open(page);
    for (const width of [1023, 1024, 1025, 1024, 1023, 320, 844]) {
      await page.setViewportSize({ width, height: width === 844 ? 390 : 800 });
      await canvasFits(page);
      await labelsFit(page);
      await expect(page).toHaveURL(/\/start-trip$/);
    }
    // No window resize: emulate layout container changing independently.
    await page.getByRole('main').evaluate((main) => { main.style.width = '310px'; main.style.flex = 'none'; });
    await canvasFits(page);
    await page.getByRole('main').evaluate((main) => { main.style.width = ''; main.style.flex = ''; });
    await canvasFits(page);
    transport.sendPosition(42);
    await expect(page.getByText('42 km/h', { exact: false })).toBeVisible();
    readOnly(transport);
  });

  test('CSS doubled text, low height and closed drawer leave map/attribution usable', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 180 });
    const transport = await open(page);
    transport.disconnect();
    await openJourneyInformation(page);
    await expect(page.getByText(STALE, { exact: false })).toBeVisible();
    await page.addStyleTag({ content: 'html { font-size: 32px !important; }' });
    await labelsFit(page);
    await canvasFits(page);
    const trigger = page.getByRole('button', { name: 'Mở menu điều hướng' });
    await trigger.click();
    await page.getByRole('button', { name: 'Đóng menu điều hướng' }).click();
    await expect(trigger).toBeFocused();
    await expect(page.getByTestId('navigation-backdrop')).toHaveCount(0);
    // Inspect the unobstructed map after closing the optional information card.
    await page.getByLabel('Thông tin chuyến đi', { exact: true }).click();
    await attributionReachable(page);
    const canvas = page.locator('.maplibregl-canvas');
    await canvas.scrollIntoViewIfNeeded();
    await canvas.click({ position: { x: 4, y: 90 } });
    await expect(canvas).toBeFocused();
    readOnly(transport);
  });
});
