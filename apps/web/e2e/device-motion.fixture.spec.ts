import { acceptedOnboarding } from './accepted-onboarding';
import { expect, test, type Page } from '@playwright/test';
import { openJourneyInformation } from './map-test-controls';
// Real application/MapLibre, synthetic geolocation transport only. Not a physical-motion test.
const CORS = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' };
const PIXEL = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=', 'base64');
interface Probe { calls: number; cleared: number[]; success: PositionCallback | null; error: PositionErrorCallback | null }
async function fixture(page: Page, permission: PermissionState = 'granted') {
  const calls: { method: string; path: string }[] = [];
  await page.addInitScript(permission => {
    sessionStorage.setItem('novaway_web_token', 'device-motion-fixture-token');
    const probe: Probe = { calls: 0, cleared: [], success: null, error: null };
    Object.defineProperty(window, '__motionProbe', { value: probe });
    Object.defineProperty(navigator.permissions, 'query', { value: async () => ({ state: permission }) });
    Object.defineProperty(navigator, 'geolocation', { configurable: true, value: {
      getCurrentPosition: (_s: PositionCallback, e: PositionErrorCallback) => e({ code: 1 } as GeolocationPositionError),
      watchPosition: (s: PositionCallback, e: PositionErrorCallback) => { probe.calls++; probe.success = s; probe.error = e; return probe.calls; },
      clearWatch: (id: number) => probe.cleared.push(id),
    } });
  }, permission);
  await page.route('**/api/**', route => {
    const r = route.request(), path = new URL(r.url()).pathname;
    if (r.method() === 'OPTIONS') return route.fulfill({ headers: CORS, body: '' });
    calls.push({ method: r.method(), path });
    let value: unknown = { error_code: 'UNEXPECTED_REQUEST' };
    if (path === '/api/auth/me') value = { id: 'motion-user', email: 'motion.fixture@example.com', onboarding: acceptedOnboarding };
    if (path === '/api/vehicles') value = { vehicles: [{ id: '00000000-0000-4000-8000-000000000701', license_plate: 'QA-MOTION-01', type: 'motorbike', brand_model: 'Synthetic', is_active: true }] };
    if (path === '/api/trips') value = { trips: [] };
    return route.fulfill({ headers: CORS, contentType: 'application/json', body: JSON.stringify(value) });
  });
  await page.route('https://maps.hereapi.com/v3/copyright?*', route => route.fulfill({ headers: CORS, contentType: 'application/json', body: JSON.stringify({ copyrights: { base: [{ label: 'Synthetic fixture', minLevel: 0, maxLevel: 30, boundingBoxes: [] }] }, resources: { base: { styles: { 'explore.day': ['base'], 'explore.night': ['base'], 'explore.satellite.day': ['base'] } } } }) }));
  await page.route('https://maps.hereapi.com/v3/base/**', route => route.fulfill({ headers: CORS, contentType: 'image/png', body: PIXEL }));
  await page.goto('/start-trip');
  await page.getByRole('button', { name: 'Xem bản đồ', exact: true }).click();
  await openJourneyInformation(page);
  await expect(page.getByRole('button', { name: 'Theo dõi vị trí thiết bị', exact: true })).toBeVisible();
  return calls;
}
const state = (page: Page) => page.evaluate(() => {
  const p = (window as unknown as { __motionProbe: Probe }).__motionProbe;
  return { calls: p.calls, cleared: p.cleared };
});
async function emit(page: Page, options: { lat?: number; lng?: number; speed?: number | null; accuracy?: number; age?: number } = {}) {
  await page.evaluate(o => {
    const p = (window as unknown as { __motionProbe: Probe }).__motionProbe;
    p.success?.({ coords: { latitude: o.lat ?? 10.77, longitude: o.lng ?? 106.7, accuracy: o.accuracy ?? 5, speed: o.speed === undefined ? 2 : o.speed }, timestamp: Date.now() - (o.age ?? 0) } as GeolocationPosition);
  }, options);
}
const start = (page: Page) => page.getByRole('button', { name: 'Theo dõi vị trí thiết bị', exact: true }).click();
const speed = (page: Page) => page.getByLabel('Tốc độ thiết bị', { exact: true });

test.describe('GPS-W01 foreground device movement', () => {
  test('explicit start, real watch plumbing, updates device marker and speed without trip writes', async ({ page }) => {
    const calls = await fixture(page); expect((await state(page)).calls).toBe(0);
    await start(page); await emit(page, { speed: 2.5 });
    await expect(speed(page)).toHaveText('9.0 km/h'); await expect(page.getByText('Tốc độ do thiết bị cung cấp', { exact: true })).toBeVisible();
    await expect(page.getByRole('img', { name: 'Vị trí thiết bị của tôi', exact: true })).toBeVisible();
    await expect(page.getByRole('img', { name: 'Vị trí phương tiện', exact: true })).toHaveCount(0);
    await page.clock.install(); await page.clock.fastForward(2000); await emit(page, { lat: 10.77003, speed: 3 });
    await expect(speed(page)).toHaveText('10.8 km/h'); await expect(page.getByText('Vệt thiết bị: 2 điểm gần nhất')).toBeVisible();
    expect((await state(page)).calls).toBe(1); expect(calls.every(c => c.method === 'GET')).toBe(true);
    await expect(page.getByRole('button', { name: 'Xác thực tài xế và bắt đầu' })).toHaveCount(0);
  });
  test('permission prompt links to setup without starting a device watch', async ({ page }) => {
    const calls = await fixture(page, 'prompt');
    await start(page);
    await expect(page.getByRole('link', { name: 'Thiết lập quyền vị trí' })).toHaveAttribute('href', '/setup?journey=1');
    expect((await state(page)).calls).toBe(0);
    expect(calls.every(c => c.method === 'GET')).toBe(true);
  });
  test('missing speed and poor accuracy stay unknown, never a fake zero', async ({ page }) => {
    await fixture(page); await start(page); await emit(page, { speed: null }); await expect(speed(page)).toHaveText('— km/h');
    await page.clock.install(); await page.clock.fastForward(2000); await emit(page, { accuracy: 90, speed: 20 });
    await expect(speed(page)).toHaveText('— km/h'); await expect(page.getByText(/Sai số vị trí ±90 m/)).toBeVisible();
  });
  test('stale fixes lose speed then recover with a fresh measurement', async ({ page }) => {
    await page.clock.install(); await fixture(page); await start(page); await emit(page);
    await expect(speed(page)).toHaveText('7.2 km/h'); await page.clock.fastForward(16000);
    await expect(speed(page)).toHaveText('— km/h'); await expect(page.getByText('Vị trí đã cũ — đang chờ dữ liệu mới')).toBeVisible();
    await emit(page, { speed: 1 }); await expect(speed(page)).toHaveText('3.6 km/h');
  });
  test('out-of-order data cannot overwrite a newer speed', async ({ page }) => {
    await fixture(page); await start(page); await emit(page, { speed: 2 });
    await emit(page, { speed: 10, age: 1000 }); await expect(speed(page)).toHaveText('7.2 km/h');
  });
  test('stop clears the watch and late callbacks cannot restart tracking', async ({ page }) => {
    const calls = await fixture(page); await start(page); await emit(page);
    await page.getByRole('button', { name: 'Dừng theo dõi thiết bị', exact: true }).click();
    expect((await state(page)).cleared).toEqual([1]); await emit(page, { speed: 50 });
    await expect(speed(page)).toHaveCount(0); await expect(page.getByRole('button', { name: 'Theo dõi vị trí thiết bị', exact: true })).toBeVisible();
    expect(calls.every(c => c.method === 'GET')).toBe(true);
  });
  test('hidden page pauses, clears the watch and needs explicit resume', async ({ page }) => {
    await fixture(page); await start(page); await emit(page);
    await page.evaluate(() => { Object.defineProperty(document, 'hidden', { configurable: true, value: true }); document.dispatchEvent(new Event('visibilitychange')); });
    expect((await state(page)).cleared).toEqual([1]);
    await page.evaluate(() => { Object.defineProperty(document, 'hidden', { configurable: true, value: false }); document.dispatchEvent(new Event('visibilitychange')); });
    expect((await state(page)).calls).toBe(1); await page.getByRole('button', { name: 'Tiếp tục theo dõi thiết bị' }).click();
    expect((await state(page)).calls).toBe(2);
  });
  test('SPA unmount clears the watch and ignores late callbacks', async ({ page }) => {
    await fixture(page); await start(page); await emit(page);
    await page.getByRole('button', { name: 'Mở menu điều hướng', exact: true }).click();
    await page.getByRole('link', { name: 'Dashboard', exact: true }).click();
    // Navigation click can finish before React commits the passive-effect cleanup.
    // Wait for that observable cleanup, keeping the assertion sensitive to a leak.
    await expect.poll(async () => (await state(page)).cleared).toEqual([1]); await emit(page, { speed: 50 });
    await expect(page.getByRole('heading', { name: 'Dashboard', exact: true })).toBeVisible(); await expect(speed(page)).toHaveCount(0);
  });
  test('permission denial is explicit, does not log out, and can retry', async ({ page }) => {
    await fixture(page); await start(page);
    await page.evaluate(() => (window as unknown as { __motionProbe: Probe }).__motionProbe.error?.({ code: 1 } as GeolocationPositionError));
    await expect(page.getByRole('status', { name: 'Trạng thái theo dõi thiết bị' })).toContainText('quyền vị trí');
    expect((await state(page)).cleared).toEqual([1]); await start(page); expect((await state(page)).calls).toBe(2);
    expect(await page.evaluate(() => sessionStorage.getItem('novaway_web_token'))).toBe('device-motion-fixture-token');
  });
  test('timeout releases the watch and a pending waiting tick cannot replace the error', async ({ page }) => {
    await page.clock.install(); await fixture(page);
    await page.evaluate(() => {
      const original = window.setInterval.bind(window);
      Object.defineProperty(window, '__waitingTicks', { value: [] });
      window.setInterval = ((callback: TimerHandler, delay?: number, ...args: unknown[]) => {
        if (delay === 1000 && typeof callback === 'function') (window as unknown as { __waitingTicks: (() => void)[] }).__waitingTicks.push(callback as () => void);
        return original(callback, delay, ...args);
      }) as typeof window.setInterval;
    });
    await start(page); await page.clock.fastForward(12001);
    await page.evaluate(() => {
      (window as unknown as { __motionProbe: Probe }).__motionProbe.error?.({ code: 3 } as GeolocationPositionError);
      (window as unknown as { __motionProbe: Probe }).__motionProbe.error?.({ code: 3 } as GeolocationPositionError);
      // A timer queued before React commits cleanup may still execute.
      (window as unknown as { __waitingTicks: (() => void)[] }).__waitingTicks.forEach(tick => tick());
    });
    await expect(page.getByRole('status', { name: 'Trạng thái theo dõi thiết bị' })).toHaveText('Thiết bị chưa trả vị trí. Hãy bật dịch vụ vị trí hoặc thử trên điện thoại.');
    await expect(page.getByRole('button', { name: 'Theo dõi vị trí thiết bị', exact: true })).toBeVisible();
    expect((await state(page)).cleared).toEqual([1, 2]);
  });
  test('manual pan disables device-follow without stopping the watch', async ({ page }) => {
    await fixture(page); await start(page); await emit(page);
    const canvas = page.locator('.maplibregl-canvas'); await canvas.scrollIntoViewIfNeeded();
    const b = await canvas.boundingBox(); expect(b).not.toBeNull();
    await page.mouse.move(b!.x + b!.width / 2, b!.y + b!.height / 2); await page.mouse.down();
    await page.mouse.move(b!.x + b!.width / 2 + 70, b!.y + b!.height / 2, { steps: 8 }); await page.mouse.up();
    await expect(page.getByRole('checkbox', { name: 'Đưa bản đồ theo thiết bị' })).not.toBeChecked();
    expect((await state(page)).cleared).toEqual([]);
  });
  for (const width of [320, 390, 1280]) test(`reflow and keyboard at${width}`, async ({ page }) => {
    await page.setViewportSize({ width, height: 720 }); await fixture(page); await start(page); await emit(page);
    await page.addStyleTag({ content: 'html{font-size:32px}' });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
    await page.getByRole('button', { name: 'Dừng theo dõi thiết bị' }).focus(); await page.keyboard.press('Enter');
    await expect(page.getByRole('button', { name: 'Theo dõi vị trí thiết bị', exact: true })).toBeVisible();
  });
});
