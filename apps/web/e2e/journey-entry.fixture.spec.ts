import { acceptedOnboarding } from './accepted-onboarding';
import { expect, test, type Page } from '@playwright/test';
import { openMapDetails } from './map-test-controls';

// Real app/components and bundled PCM playback; synthetic REST, geolocation and HERE transport.
// This suite never uses a real HERE key or certifies face matching/ignition.
const TOKEN = 'fixture-journey-entry-token';
const VEHICLE = { id: '00000000-0000-4000-8000-000000000123', type: 'car', license_plate: 'QA-ENTRY-01', brand_model: 'NovaWay QA', is_active: true };
const PIXEL = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=', 'base64');
const CORS = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' };
type GeoState = { calls: number; options?: PositionOptions; result: 'ok' | 'denied' | 'timeout' | 'fallback'; spoken: { text: string; lang: string }[] };
interface Options { empty?: boolean; vehicleError?: boolean; inactive?: boolean; geo?: GeoState['result']; noEnglish?: boolean; failNight?: boolean; audioError?: boolean; firstUse?: boolean }
async function fixture(page: Page, options: Options = {}) {
  const calls: { method: string; path: string; body: string | null; auth?: string }[] = [];
  const tiles: string[] = [];
  const audioRequests: number[] = [];
  page.on('response', response => { if (new URL(response.url()).pathname === '/audio/journey-welcome-vi-en.wav') audioRequests.push(response.status()); });
  if (options.audioError) await page.route('**/audio/journey-welcome-vi-en.wav', route => route.fulfill({ status: 503, body: '' }));
  await page.addInitScript(({ token, result, noEnglish, firstUse }) => {
    sessionStorage.setItem('novaway_web_token', token);
    if (!firstUse) localStorage.setItem('novaway.journey-setup.v1:entry-user', JSON.stringify({ share: true, match: true }));
    const state: GeoState = { calls: 0, result, spoken: [] };
    Object.defineProperty(window, '__entry', { value: state });
    Object.defineProperty(window, 'SpeechSynthesisUtterance', { value: class {
      text: string; lang = ''; voice: unknown;
      onend?: (event: unknown) => void;
      constructor(text: string) { this.text = text; }
    } });
    Object.defineProperty(navigator.permissions, 'query', { value: async () => ({ state: 'granted' }) });
    Object.defineProperty(navigator, 'geolocation', { value: {
      getCurrentPosition(success: PositionCallback, error: PositionErrorCallback, settings: PositionOptions) {
        state.calls++; state.options = settings;
        if (state.result !== 'ok' && (state.result !== 'fallback' || settings.enableHighAccuracy)) return error({ code: state.result === 'denied' ? 1 : 3 } as GeolocationPositionError);
        success({ coords: { latitude: 10.763, longitude: 106.661, accuracy: state.result === 'fallback' ? 69 : 18 }, timestamp: Date.now() } as GeolocationPosition);
      },
    } });
    Object.defineProperty(window, 'speechSynthesis', { value: {
      cancel() {}, getVoices: () => [{ lang: 'vi-VN', localService: true }, ...(!noEnglish ? [{ lang: 'en-US', localService: true }] : [])],
      speak(u: SpeechSynthesisUtterance) { state.spoken.push({ text: u.text, lang: u.lang }); setTimeout(() => u.onend?.({} as SpeechSynthesisEvent), 0); },
    } });
  }, { token: TOKEN, result: options.geo ?? 'ok', noEnglish: options.noEnglish ?? false, firstUse: options.firstUse ?? false });
  await page.route('**/api/**', route => {
    const r = route.request();
    if (r.method() === 'OPTIONS') return route.fulfill({ headers: CORS, body: '' });
    const path = new URL(r.url()).pathname;
    calls.push({ method: r.method(), path, body: r.postData(), auth: r.headers().authorization });
    const body = path === '/api/auth/me' ? { id: 'entry-user', email: 'journey@example.com', onboarding: acceptedOnboarding }
      : path === '/api/trips' ? { trips: [] }
      : path === '/api/driver-identity/profile' ? { enabled: false, enrolled: false, expires_at: null, retention_days: 30, presentation_only: true }
      : path === '/api/vehicles' ? { vehicles: options.empty ? [] : [{ ...VEHICLE, is_active: !options.inactive }] } : null;
    return route.fulfill({ status: !body || (path === '/api/vehicles' && options.vehicleError) ? 500 : 200, headers: CORS, contentType: 'application/json', body: JSON.stringify(body) });
  });
  await page.route('https://maps.hereapi.com/v3/copyright?*', route => route.fulfill({ headers: CORS, contentType: 'application/json', body: JSON.stringify({
    copyrights: { base: [{ label: 'Fixture supplier', minLevel: 0, maxLevel: 30, boundingBoxes: [] }] },
    resources: { base: { styles: { 'explore.day': ['base'], 'explore.night': ['base'], 'explore.satellite.day': ['base'] } } },
  }) }));
  await page.route('https://maps.hereapi.com/v3/base/**', route => {
    const style = new URL(route.request().url()).searchParams.get('style')!;
    tiles.push(style);
    return options.failNight && style === 'explore.night' ? route.abort('failed') : route.fulfill({ headers: CORS, contentType: 'image/png', body: PIXEL });
  });
  return { calls, tiles, options, audioRequests };
}
async function openMap(page: Page) {
  await page.goto('/start-trip');
  await page.getByRole('button', { name: 'Xem bản đồ', exact: true }).click();
  await openMapDetails(page);
}
const state = (page: Page) => page.evaluate(() => (window as Window & { __entry: GeoState }).__entry);
function noWrites(calls: Awaited<ReturnType<typeof fixture>>['calls']) {
  expect(calls.length).toBeGreaterThan(0);
  expect(calls.every(c => c.method === 'GET' && c.body === null && c.auth === `Bearer ${TOKEN}` && ['/api/auth/me', '/api/vehicles', '/api/trips', '/api/driver-identity/profile'].includes(c.path))).toBe(true);
}

test.describe('TRIP-W01 journey preparation', () => {
  test('initial device setup handles coarse fixes and records only explicit choices', async ({ page }) => {
    const f = await fixture(page, { firstUse: true, geo: 'fallback' });
    await page.goto('/start-trip?start=1');
    await page.getByRole('link', { name: 'Thiết lập thiết bị', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Quyền vị trí' })).toBeVisible();
    expect((await state(page)).calls).toBe(0);
    await page.getByRole('button', { name: 'Cấp quyền vị trí' }).click();
    await expect(page.getByText('Đã nhận vị trí, sai số khoảng ±69 m.')).toBeVisible();
    expect((await state(page)).calls).toBe(2);
    expect((await state(page)).options?.enableHighAccuracy).toBe(false);
    await page.getByRole('button', { name: 'Tiếp theo', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Quyền camera' })).toBeVisible();
    await page.getByRole('button', { name: 'Tiếp theo', exact: true }).click();
    await expect(page.getByRole('checkbox', { name: /đồng ý chia sẻ/ })).not.toBeChecked();
    await expect(page.getByRole('checkbox', { name: /đồng ý dùng camera/ })).not.toBeChecked();
    await page.getByRole('checkbox', { name: /đồng ý chia sẻ/ }).check();
    await page.getByRole('button', { name: 'Lưu và tiếp tục' }).click();
    await expect(page.getByRole('combobox')).toHaveValue(VEHICLE.id);
    expect(await page.evaluate(() => JSON.parse(localStorage.getItem('novaway.journey-setup.v1:entry-user')!))).toEqual({ share: true, match: false });
    expect(f.audioRequests).toEqual([]); noWrites(f.calls);
  });
  test('dashboard opens two distinct steps without requesting GPS or preview audio', async ({ page }) => {
    const f = await fixture(page);
    await page.goto('/dashboard');
    await page.getByRole('button', { name: 'Bắt đầu chuyến đi', exact: true }).click();
    await expect(page).toHaveURL(/\/start-trip\?start=1$/);
    await expect(page.getByRole('combobox', { name: 'Phương tiện chuyến đi' })).toHaveValue(VEHICLE.id);
    await expect(page.getByRole('button', { name: 'Xác thực tài xế và bắt đầu' })).toHaveCount(0);
    await page.getByRole('button', { name: 'Tiếp tục đối chiếu' }).click();
    await expect(page.getByRole('combobox')).toHaveCount(0);
    await expect(page.getByText('Chưa thể xác thực tài xế', { exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Xác thực tài xế và bắt đầu' })).toBeDisabled();
    await expect(page.getByRole('button', { name: 'Nghe lời chào' })).toHaveCount(0);
    await expect(page.locator('.maplibregl-canvas')).toHaveCount(0);
    expect((await state(page)).calls).toBe(0); expect(f.audioRequests).toEqual([]); noWrites(f.calls);
  });
  test('menu entry waits for Start, then no vehicles means registration with no location request', async ({ page }) => {
    const f = await fixture(page, { empty: true });
    await page.goto('/start-trip');
    await expect(page.getByRole('button', { name: 'Bắt đầu', exact: true })).toBeVisible();
    expect((await state(page)).calls).toBe(0);
    await page.getByRole('button', { name: 'Bắt đầu', exact: true }).click();
    await expect(page.getByRole('link', { name: 'Đăng ký phương tiện', exact: true })).toHaveAttribute('href', '/vehicles');
    expect((await state(page)).calls).toBe(0); expect(f.tiles).toEqual([]);
    await expect(page.locator('.maplibregl-canvas')).toHaveCount(0); noWrites(f.calls);
  });
  test('vehicle fetch failure blocks location until explicit successful retry', async ({ page }) => {
    const f = await fixture(page, { vehicleError: true }); await page.goto('/start-trip?start=1');
    await expect(page.getByRole('alert')).toContainText('Chưa tải được phương tiện');
    expect((await state(page)).calls).toBe(0);
    f.options.vehicleError = false;
    await page.getByRole('button', { name: 'Thử lại phương tiện' }).click();
    await expect(page.getByRole('combobox')).toHaveValue(VEHICLE.id);
    expect((await state(page)).calls).toBe(0); noWrites(f.calls);
  });
  test('does not silently activate an inactive registered vehicle', async ({ page }) => {
    const f = await fixture(page, { inactive: true }); await page.goto('/start-trip?start=1');
    await expect(page.getByRole('combobox')).toHaveValue('');
    await page.getByRole('combobox').selectOption(VEHICLE.id);
    await expect(page.getByRole('combobox')).toHaveValue(VEHICLE.id); noWrites(f.calls);
  });
  for (const geo of ['denied', 'timeout'] as const) test(`map location ${geo} with retry`, async ({ page }) => {
    const f = await fixture(page, { geo }); await openMap(page);
    await page.getByRole('button', { name: 'Vị trí của tôi' }).click();
    await expect(page.getByText(geo === 'denied' ? /Chưa được cấp quyền vị trí/ : /Thiết bị chưa trả vị trí/)).toBeVisible();
    expect((await state(page)).calls).toBe(geo === 'denied' ? 1 : 2);
    await page.evaluate(() => { (window as Window & { __entry: GeoState }).__entry.result = 'ok'; });
    await page.getByRole('button', { name: 'Vị trí của tôi', exact: true }).click();
    await expect(page.getByRole('img', { name: 'Vị trí thiết bị của tôi', exact: true })).toBeVisible();
    noWrites(f.calls);
  });
  for (const [before, after, label, style] of [
    ['2026-11-02T05:59:59+07:00', '2026-11-02T06:00:00+07:00', 'Ban ngày', 'explore.day'],
    ['2026-11-02T17:29:59+07:00', '2026-11-02T17:30:00+07:00', 'Ban đêm', 'explore.night'],
  ]) test(`automatic fixed Vietnam schedule crosses ${after}`, async ({ page }) => {
    await page.clock.setFixedTime(new Date(before));
    const f = await fixture(page); await openMap(page);
    await page.getByRole('button', { name: 'Vị trí của tôi', exact: true }).click();
    const canvas = page.locator('.maplibregl-canvas'); await expect(canvas).toBeVisible();
    const handle = await canvas.elementHandle();
    await expect(page.getByRole('button', { name: 'Đường phố', exact: true })).toHaveAttribute('aria-pressed', 'true');
    await page.clock.setFixedTime(new Date(after));
    await expect(page.getByText(`Tự động · ${label}`, { exact: false })).toBeVisible();
    await expect.poll(() => f.tiles.includes(style)).toBe(true);
    expect(await handle!.evaluate(el => el.isConnected)).toBe(true);
    expect((await state(page)).calls).toBe(1);
    await expect(page.getByRole('img', { name: 'Vị trí thiết bị của tôi', exact: true })).toHaveCount(1);
    noWrites(f.calls);
  });
  test('night tile failure retains map and successful explicit retry recovers', async ({ page }) => {
    await page.clock.setFixedTime(new Date('2026-11-02T17:29:00+07:00'));
    const f = await fixture(page, { failNight: true }); await openMap(page);
    await page.getByRole('button', { name: 'Vị trí của tôi', exact: true }).click();
    const canvas = page.locator('.maplibregl-canvas'); await expect(canvas).toBeVisible();
    await expect.poll(() => f.tiles.includes('explore.day')).toBe(true);
    // The error banner changes canvas height. Compare the same opaque raster
    // patch relative to the canvas, not the entire differently sized PNG.
    const rasterPatch = async () => {
      await canvas.scrollIntoViewIfNeeded();
      const box = (await canvas.boundingBox())!;
      return page.screenshot({ clip: { x: box.x + 8, y: box.y + 8, width: 32, height: 32 } });
    };
    await canvas.screenshot();
    const before = await rasterPatch();
    await page.clock.setFixedTime(new Date('2026-11-02T17:30:00+07:00'));
    await expect(page.getByRole('button', { name: 'Thử tải bản đồ lại', exact: true })).toBeVisible();
    await expect(canvas).toBeVisible();
    // Actual raster canvas must still contain the successful day source beneath the failed night candidate.
    expect(await rasterPatch()).toEqual(before);
    f.options.failNight = false;
    await page.getByRole('button', { name: 'Thử tải bản đồ lại', exact: true }).click();
    await expect(page.getByRole('button', { name: 'Thử tải bản đồ lại', exact: true })).toHaveCount(0);
    expect((await state(page)).calls).toBe(1); noWrites(f.calls);
  });
  test('page hide/unload is not treated as engine off or an end-trip write', async ({ page }) => {
    const f = await fixture(page); await page.goto('/start-trip?start=1');
    await expect(page.getByRole('combobox')).toBeVisible();
    await page.evaluate(() => { window.dispatchEvent(new Event('pagehide')); window.dispatchEvent(new Event('beforeunload')); document.dispatchEvent(new Event('visibilitychange')); });
    noWrites(f.calls);
  });
  for (const width of [320, 390, 1280]) test(`preparation at ${width}px and doubled CSS text remains reachable`, async ({ page }) => {
    await page.setViewportSize({ width, height: 568 });
    await fixture(page); await page.goto('/start-trip?start=1');
    await page.addStyleTag({ content: 'html { font-size: 32px !important; }' });
    await page.getByRole('button', { name: 'Tiếp tục đối chiếu' }).click();
    const start = page.getByRole('button', { name: 'Xác thực tài xế và bắt đầu', exact: true }); await start.scrollIntoViewIfNeeded(); await expect(start).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  });
});
