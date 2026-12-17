import { expect, test, type Page, type WebSocketRoute } from '@playwright/test';
import { openJourneyInformation } from './map-test-controls';
const TOKEN = 'fixture-trip-end-token';
const TRIP = { id: '00000000-0000-4000-8000-000000000311', vehicle_id: '00000000-0000-4000-8000-000000000312', status: 'active', started_at: '2026-11-02T01:00:00Z', ended_at: null };
const ENDED = { ...TRIP, status: 'ended', ended_at: '2026-11-02T02:00:00Z', trip_log: { distance_km: 1, duration_minutes: 60, mismatch_warning_count: 0 } };
const CORS = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' };
const PIXEL = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=', 'base64');
interface Options { noPosition?: boolean; post?: 'ok' | 'lost' | 'error' | 'denied' | 'wrong' | 'hang'; detailHang?: boolean; committed?: boolean; lookupError?: boolean; lag?: boolean; ignoreAbort?: boolean }
async function fixture(page: Page, options: Options = {}) {
  const calls: { method: string; path: string; body: string | null; token?: string }[] = [];
  const packets: string[] = [];
  const hanging: (() => void)[] = [];
  let socket: WebSocketRoute | null = null, finished = false, holdNextPoll = false, held = false;
  let releasePoll: (() => void) | undefined;
  await page.addInitScript(({ token, ignoreAbort }) => {
    sessionStorage.setItem('novaway_web_token', token);
    Object.defineProperty(navigator, 'geolocation', { value: { getCurrentPosition: (_s: PositionCallback, e: PositionErrorCallback) => e({ code: 1 } as GeolocationPositionError) } });
    if (ignoreAbort) {
      const original = window.fetch.bind(window);
      const probe = { completedLists: 0 }; Object.defineProperty(window, '__endProbe', { value: probe });
      window.fetch = async (input, init) => {
        const r = await original(input, { ...init, signal: undefined });
        if (new URL(typeof input === 'string' ? input : input instanceof URL ? input.href : input.url, location.href).pathname === '/api/trips') {
          await r.clone().json(); probe.completedLists++;
        }
        return r;
      };
    }
  }, { token: TOKEN, ignoreAbort: options.ignoreAbort ?? false });
  await page.route('**/api/**', async route => {
    const r = route.request(), path = new URL(r.url()).pathname;
    if (r.method() === 'OPTIONS') return route.fulfill({ headers: CORS, body: '' });
    calls.push({ method: r.method(), path, body: r.postData(), token: r.headers().authorization });
    const respond = (value: unknown, status = 200) => route.fulfill({ status, headers: CORS, contentType: 'application/json', body: JSON.stringify(value) });
    if (path === '/api/auth/me') return respond({ id: 'end-user', email: 'trip.end@example.com' });
    if (path === '/api/trips') {
      if (options.lookupError) return respond({ error_code: 'FIXTURE_ERROR', message: 'lookup' }, 500);
      const trips = finished && !options.lag ? [] : [TRIP];
      if (holdNextPoll) { holdNextPoll = false; held = true; await new Promise<void>(resolve => { releasePoll = resolve; }); }
      return respond({ trips });
    }
    if (path === `/api/trips/${TRIP.id}/end` && r.method() === 'POST') {
      if (options.post === 'hang') { await new Promise<void>(resolve => hanging.push(resolve)); await route.abort('failed').catch(() => {}); return; }
      if (options.post === 'lost') { finished = options.committed ?? true; return route.abort('failed'); }
      if (options.post === 'denied') return respond({ error_code: 'UNAUTHORIZED', message: 'fixture' }, 401);
      if (options.post === 'error') return respond({ error_code: 'FIXTURE_ERROR', message: 'fixture' }, 500);
      if (options.post === 'wrong') return respond({ ...ENDED, id: 'other-trip' });
      finished = true; return respond(ENDED);
    }
    if (path === `/api/trips/${TRIP.id}`) {
      if (options.detailHang) { await new Promise<void>(resolve => hanging.push(resolve)); await route.abort('failed').catch(() => {}); return; }
      if (options.post === 'denied') return respond({ error_code: 'UNAUTHORIZED', message: 'fixture' }, 401);
      return respond(finished ? ENDED : TRIP);
    }
    return respond({ error_code: 'UNEXPECTED_FIXTURE_REQUEST' }, 500);
  });
  await page.route('https://maps.hereapi.com/v3/copyright?*', route => route.fulfill({ headers: CORS, contentType: 'application/json', body: JSON.stringify({ copyrights: { base: [{ label: 'Fixture map', minLevel: 0, maxLevel: 30, boundingBoxes: [] }] }, resources: { base: { styles: { 'explore.day': ['base'], 'explore.night': ['base'], 'explore.satellite.day': ['base'] } } } }) }));
  await page.route('https://maps.hereapi.com/v3/base/**', route => route.fulfill({ headers: CORS, contentType: 'image/png', body: PIXEL }));
  const broadcast = () => socket?.send(`42/realtime,${JSON.stringify(['location:broadcast', { trip_id: TRIP.id, vehicle_id: TRIP.vehicle_id, latitude: 10.77, longitude: 106.7, speed_kmh: 31, timestamp: '2026-11-02T01:01:00Z' }])}`);
  await page.routeWebSocket('**/socket.io/**', ws => {
    socket = ws; ws.send('0{"sid":"end-fixture","upgrades":[],"pingInterval":25000,"pingTimeout":20000}');
    ws.onMessage(message => {
      const text = String(message); packets.push(text);
      if (text.startsWith('40/realtime,')) { ws.send('40/realtime,{"sid":"end-room"}'); ws.send('42/realtime,["connection:ready",{"authenticated":true}]'); }
      if (text.includes('["join:trip"') && !options.noPosition) broadcast();
    });
  });
  return { calls, packets, options, hold: () => { holdNextPoll = true; }, held: () => held, release: () => releasePoll?.(), releaseHangs: () => hanging.forEach(resolve => resolve()), broadcast };
}
async function confirm(page: Page) {
  await page.getByRole('button', { name: 'Kết thúc chuyến đi', exact: true }).click();
  await page.getByRole('button', { name: 'Xác nhận kết thúc', exact: true }).click();
}
const posts = (f: Awaited<ReturnType<typeof fixture>>) => f.calls.filter(c => c.method === 'POST');
test.describe('TRIP-LIFE00 end existing trip', () => {
  test('active without GPS still has confirmation; keeping the trip does not write', async ({ page }) => {
    const f = await fixture(page, { noPosition: true }); await page.goto('/start-trip');
    await openJourneyInformation(page);
    await expect(page.getByText('Chưa nhận được vị trí phương tiện. Bạn vẫn có thể kết thúc chuyến đi.', { exact: true })).toBeVisible();
    await expect(page.getByText('Chưa có chuyến đi nào đang diễn ra', { exact: true })).toHaveCount(0);
    await page.getByRole('button', { name: 'Kết thúc chuyến đi', exact: true }).click();
    await expect(page.getByRole('button', { name: 'Giữ chuyến đi' })).toBeFocused();
    await page.getByRole('button', { name: 'Giữ chuyến đi' }).click();
    expect(posts(f)).toEqual([]); await expect(page.getByRole('button', { name: 'Kết thúc chuyến đi', exact: true })).toBeVisible();
  });
  test('confirmed end posts once with no body and keeps the existing canvas', async ({ page }) => {
    const f = await fixture(page, { lag: true }); await page.goto('/start-trip');
    const canvas = page.locator('.maplibregl-canvas'); await expect(canvas).toBeVisible(); const handle = await canvas.elementHandle();
    await page.getByRole('button', { name: 'Kết thúc chuyến đi', exact: true }).click();
    await page.getByRole('button', { name: 'Xác nhận kết thúc', exact: true }).dblclick();
    await expect(page.getByText('Máy chủ đã xác nhận kết thúc chuyến đi.', { exact: true })).toBeVisible();
    expect(posts(f)).toEqual([{ method: 'POST', path: `/api/trips/${TRIP.id}/end`, body: null, token: `Bearer ${TOKEN}` }]);
    await expect(page.getByRole('img', { name: 'Vị trí phương tiện', exact: true })).toHaveCount(0);
    expect(await handle!.evaluate(el => el.isConnected)).toBe(true);
    const count = f.calls.filter(c => c.path === '/api/trips').length;
    await expect.poll(() => f.calls.filter(c => c.path === '/api/trips').length, { timeout: 8000 }).toBeGreaterThan(count);
    await expect(page.getByRole('button', { name: 'Kết thúc chuyến đi', exact: true })).toHaveCount(0);
    await expect(page.getByRole('link', { name: 'Xem lịch sử chuyến đi' })).toHaveAttribute('href', '/trip-history');
  });
  test('lost POST response after commit reconciles to ended, never retries POST automatically', async ({ page }) => {
    const f = await fixture(page, { post: 'lost' }); await page.goto('/start-trip'); await confirm(page);
    await expect(page.getByText('Đã kiểm tra lại: máy chủ xác nhận chuyến đi đã kết thúc.', { exact: true })).toBeVisible();
    expect(posts(f)).toHaveLength(1); expect(f.calls.some(c => c.path === `/api/trips/${TRIP.id}` && c.method === 'GET')).toBe(true);
  });
  for (const post of ['error', 'wrong'] as const) test(`${post}: active reconciliation retains trip and explicit retry can succeed`, async ({ page }) => {
    const f = await fixture(page, { post }); await page.goto('/start-trip'); await confirm(page);
    await expect(page.getByRole('alert')).toContainText('Chuyến đi vẫn đang hoạt động');
    await expect(page.getByText('31 km/h', { exact: false })).toBeVisible(); expect(posts(f)).toHaveLength(1);
    f.options.post = 'ok'; await page.getByRole('button', { name: 'Xác nhận kết thúc', exact: true }).click();
    await expect(page.getByText('Máy chủ đã xác nhận kết thúc chuyến đi.', { exact: true })).toBeVisible(); expect(posts(f)).toHaveLength(2);
  });
  test('401 is unknown, retains the token, and never claims end', async ({ page }) => {
    const f = await fixture(page, { post: 'denied' }); await page.goto('/start-trip'); await confirm(page);
    await expect(page.getByRole('alert')).toContainText('Chưa xác nhận được chuyến đi đã kết thúc');
    expect(await page.evaluate(() => sessionStorage.getItem('novaway_web_token'))).toBe(TOKEN);
    await expect(page.getByText('Máy chủ đã xác nhận kết thúc chuyến đi.', { exact: true })).toHaveCount(0); expect(posts(f)).toHaveLength(1);
  });
  test('stalled POST and detail are bounded, preserve active state and never report success', async ({ page }) => {
    test.setTimeout(45000);
    const f = await fixture(page, { post: 'hang', detailHang: true });
    try {
      await page.goto('/start-trip'); await confirm(page);
      await expect(page.getByRole('button', { name: 'Đang xác nhận kết thúc…', exact: true })).toBeDisabled();
      await expect(page.getByRole('alert')).toContainText('Chưa xác nhận được chuyến đi đã kết thúc', { timeout: 35000 });
      await expect(page.getByText('31 km/h', { exact: false })).toBeVisible();
      expect(posts(f)).toHaveLength(1);
      expect(f.calls.filter(c => c.path === `/api/trips/${TRIP.id}`)).toHaveLength(1);
      await expect(page.getByRole('button', { name: 'Xác nhận kết thúc', exact: true })).toBeEnabled();
    } finally { f.releaseHangs(); }
  });
  test('pending pre-end poll ignoring abort cannot resurrect the ended trip', async ({ page }) => {
    const f = await fixture(page, { ignoreAbort: true }); await page.goto('/start-trip');
    await expect(page.getByText('31 km/h', { exact: false })).toBeVisible();
    f.hold(); await expect.poll(f.held, { timeout: 8000 }).toBe(true);
    const before = await page.evaluate(() => (window as Window & { __endProbe: { completedLists: number } }).__endProbe.completedLists);
    await confirm(page); await expect(page.getByText('Máy chủ đã xác nhận kết thúc chuyến đi.', { exact: true })).toBeVisible();
    f.release();
    await page.waitForFunction(value => (window as Window & { __endProbe: { completedLists: number } }).__endProbe.completedLists > value, before);
    await page.evaluate(() => new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
    await expect(page.getByRole('img', { name: 'Vị trí phương tiện', exact: true })).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Kết thúc chuyến đi', exact: true })).toHaveCount(0);
  });
  test('lookup error is distinct from absent trip and explicit retry recovers', async ({ page }) => {
    const f = await fixture(page, { lookupError: true, noPosition: true }); await page.goto('/start-trip');
    await expect(page.getByText('Chưa kiểm tra được trạng thái chuyến đi', { exact: true })).toBeVisible();
    await expect(page.getByText('Chưa có chuyến đi nào đang diễn ra', { exact: true })).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Bắt đầu', exact: true })).toBeDisabled();
    f.options.lookupError = false; await page.getByRole('button', { name: 'Thử lại trạng thái chuyến' }).click();
    await expect(page.getByRole('button', { name: 'Kết thúc chuyến đi', exact: true })).toBeVisible(); expect(posts(f)).toEqual([]);
  });
  test('page hide never sends an end request', async ({ page }) => {
    const f = await fixture(page); await page.goto('/start-trip'); await expect(page.getByRole('button', { name: 'Kết thúc chuyến đi', exact: true })).toBeVisible();
    await page.evaluate(() => { window.dispatchEvent(new Event('pagehide')); document.dispatchEvent(new Event('visibilitychange')); }); expect(posts(f)).toEqual([]);
  });
  for (const width of [320, 390, 1280]) test(`${width}px doubled text: end confirmation remains reachable`, async ({ page }) => {
    await page.setViewportSize({ width, height: 568 }); await fixture(page, { noPosition: true }); await page.goto('/start-trip');
    await page.addStyleTag({ content: 'html { font-size: 32px !important; }' }); await confirm(page);
    await expect(page.getByText('Máy chủ đã xác nhận kết thúc chuyến đi.', { exact: true })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  });
});
