import { acceptedOnboarding } from './accepted-onboarding';
import { expect, test, type Page } from '@playwright/test';
import { expectOriginalFrame } from './camera-preview-checks';

// Synthetic canvas only, no person's face/camera or real descriptor. Tests UI lifecycle, not recognition.
const EMPTY = { enabled: true, enrolled: false, expires_at: null, retention_days: 30, presentation_only: true };
const REGISTERED = { ...EMPTY, enrolled: true, expires_at: '2026-12-02T00:00:00.000Z' };
async function fixture(page: Page, options: { enabled?: boolean; enrolled?: boolean; vehicles?: boolean; late?: boolean; denied?: boolean; postError?: boolean } = {}) {
  const calls: { method: string; path: string; body: unknown; token?: string }[] = [];
  let status = options.enrolled ? REGISTERED : EMPTY;
  await page.addInitScript(({ late, denied }) => {
    sessionStorage.setItem('novaway_web_token', 'fixture-driver-profile-token');
    const probe = { requested: 0, streams: [] as MediaStream[], release: () => {}, stopped: 0 };
    Object.defineProperty(window, '__driverProbe', { value: probe });
    navigator.mediaDevices.getUserMedia = async () => {
      probe.requested++;
      if (denied) throw new DOMException('fixture', 'NotAllowedError');
      if (late) await new Promise<void>((r) => { probe.release = r; });
      const c = document.createElement('canvas'); c.width = 640; c.height = 480;
      const ctx = c.getContext('2d')!;
      for (const [color, x, y] of [['red', 0, 0], ['blue', 320, 0], ['lime', 0, 240], ['yellow', 320, 240]] as const) {
        ctx.fillStyle = color; ctx.fillRect(x, y, 320, 240);
      }
      const s = c.captureStream(10);
      for (const track of s.getTracks()) { const stop = track.stop.bind(track); track.stop = () => { probe.stopped++; stop(); }; }
      probe.streams.push(s); return s;
    };
  }, { late: !!options.late, denied: !!options.denied });
  await page.route('**/api/**', async (route) => {
    const r = route.request(); const path = new URL(r.url()).pathname;
    const headers = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };
    if (r.method() === 'OPTIONS') return route.fulfill({ headers, body: '' });
    calls.push({ method: r.method(), path, body: r.postDataJSON(), token: r.headers().authorization });
    const json = (data: unknown, code = 200) => route.fulfill({ status: code, headers, contentType: 'application/json', body: JSON.stringify(data) });
    if (path === '/api/auth/me') return json({ id: 'driver-profile-a', email: 'driver.profile@example.com', onboarding: acceptedOnboarding });
    if (path === '/api/vehicles') return json({ vehicles: options.vehicles === false ? [] : [{ id: 'fixture-vehicle' }] });
    if (path === '/api/driver-identity/profile') {
      if (r.method() === 'POST') {
        if (options.postError) return route.abort();
        status = REGISTERED; return json(status, 201);
      }
      if (r.method() === 'DELETE') { status = EMPTY; return route.fulfill({ status: 204, headers }); }
      return json({ ...status, enabled: options.enabled ?? true });
    }
    return json({ error_code: 'UNEXPECTED_FIXTURE' }, 500);
  });
  return { calls };
}
const probe = (page: Page) => page.evaluate(() => {
  const p = (window as unknown as { __driverProbe: { requested: number; stopped: number; streams: MediaStream[] } }).__driverProbe;
  return { requested: p.requested, stopped: p.stopped, live: p.streams.flatMap(s => s.getTracks()).filter(t => t.readyState === 'live').length };
});
async function prepare(page: Page) {
  await page.getByRole('checkbox').check(); await page.getByLabel('Mật khẩu hiện tại').fill('fixture-password-only');
  await page.getByRole('button', { name: 'Mở camera đăng ký', exact: true }).click();
}
async function threeFrames(page: Page) {
  for (let i = 1; i <= 3; i++) {
    await expect.poll(() => page.locator('video').evaluate(v => v.readyState)).toBeGreaterThanOrEqual(2);
    await page.getByRole('button', { name: `Chụp khung ${i}`, exact: true }).click();
  }
}

test.describe('ID-B01 reference lifecycle UI', () => {
  for (const mirrored of [true, false]) test(`preview mirror=${mirrored} keeps original enrollment pixels`, async ({ page, context, baseURL }) => {
    await context.grantPermissions(['camera'], { origin: baseURL });
    const f = await fixture(page); await page.goto('/account/driver'); await prepare(page);
    const flip = page.getByRole('button', { name: 'Lật ngang hình xem trước', exact: true });
    await expect(flip).toHaveAttribute('aria-pressed', 'true');
    if (!mirrored) { await flip.focus(); await page.keyboard.press('Space'); }
    await expect(flip).toHaveAttribute('aria-pressed', String(mirrored));
    const transform = await page.locator('video').evaluate(v => getComputedStyle(v).transform);
    expect(transform).toBe(mirrored ? 'matrix(-1, 0, 0, 1, 0, 0)' : 'none');
    await threeFrames(page);
    await expect(flip).toHaveCount(0);
    await page.getByRole('button', { name: 'Lưu mẫu mã hóa', exact: true }).click();
    await expect(page.getByText('Đã đăng ký', { exact: true })).toBeVisible();
    const frames = (f.calls.find(c => c.method === 'POST')!.body as { frames: string[] }).frames;
    for (const frame of frames) await expectOriginalFrame(page, frame);
    expect((await probe(page)).requested).toBe(1); expect((await probe(page)).live).toBe(0);
    expect(await page.evaluate(() => Object.entries(localStorage))).toEqual([
      ['novaway.device-permission.v1:camera', 'granted'],
    ]);
  });
  test('active camera mirror control reflows at320 with large text', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 568 }); await fixture(page); await page.goto('/account/driver'); await prepare(page);
    await page.addStyleTag({ content: 'html{font-size:32px}' });
    const flip = page.getByRole('button', { name: 'Lật ngang hình xem trước', exact: true });
    await flip.focus(); await page.keyboard.press('Enter'); await expect(flip).toHaveAttribute('aria-pressed', 'false');
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
    await page.getByRole('button', { name: 'Hủy đăng ký', exact: true }).click(); expect((await probe(page)).live).toBe(0);
  });
  test('actual wrapped vehicle contract remains valid after refresh', async ({ page }) => {
    await fixture(page); await page.goto('/account/driver');
    await expect(page.getByRole('button', { name: 'Mở camera đăng ký', exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'Tải lại trạng thái', exact: true }).click();
    await expect(page.getByRole('status', { name: 'Trạng thái nhận diện' })).toHaveText('Đã tải lại trạng thái.');
    await page.getByRole('checkbox').check(); await page.getByLabel('Mật khẩu hiện tại').fill('fixture-password-only');
    await expect(page.getByRole('button', { name: 'Mở camera đăng ký', exact: true })).toBeEnabled();
    expect((await probe(page)).requested).toBe(0);
  });
  test('malformed bare-array response never authorizes capture', async ({ page }) => {
    await fixture(page);
    await page.route('**/api/vehicles', route => route.fulfill({ headers: { 'access-control-allow-origin': '*' }, contentType: 'application/json', body: JSON.stringify([{ id: 'fixture-vehicle' }]) }));
    await page.goto('/account/driver');
    await expect(page.getByRole('status', { name: 'Trạng thái nhận diện' })).toContainText('Chưa tải được trạng thái');
    await expect(page.getByRole('button', { name: 'Mở camera đăng ký', exact: true })).toHaveCount(0);
    expect((await probe(page)).requested).toBe(0);
  });
  test('no camera before separate consent and password, no persistence of captures', async ({ page }) => {
    const f = await fixture(page); await page.goto('/account/driver');
    const open = page.getByRole('button', { name: 'Mở camera đăng ký', exact: true });
    await expect(open).toBeDisabled(); await page.getByRole('checkbox').check(); await expect(open).toBeDisabled();
    expect((await probe(page)).requested).toBe(0); expect(f.calls.every(c => c.method === 'GET')).toBe(true);
    await page.getByLabel('Mật khẩu hiện tại').fill('fixture-password-only'); await expect(open).toBeEnabled();
    expect(await page.evaluate(() => Object.keys(localStorage))).toEqual([]);
  });
  for (const option of [{ enabled: false }, { vehicles: false }]) test(`prerequisite ${JSON.stringify(option)} never opens camera`, async ({ page }) => {
    await fixture(page, option); await page.goto('/account/driver');
    await expect(page.getByRole('heading', { name: 'Nhận diện tài xế', exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Mở camera đăng ký', exact: true })).toHaveCount(0);
    expect((await probe(page)).requested).toBe(0);
  });
  test('three RAM captures, one authenticated POST, clears password/tracks and no trip unlock', async ({ page }) => {
    const f = await fixture(page); await page.goto('/account/driver'); await prepare(page); await threeFrames(page);
    expect((await probe(page)).live).toBe(0);
    expect(f.calls.filter(c => c.method === 'POST')).toHaveLength(0);
    await page.getByRole('button', { name: 'Lưu mẫu mã hóa', exact: true }).dblclick();
    await expect(page.getByText('Đã đăng ký', { exact: true })).toBeVisible();
    const writes = f.calls.filter(c => c.method !== 'GET'); expect(writes).toHaveLength(1);
    expect(writes[0].token).toBe('Bearer fixture-driver-profile-token');
    const body = writes[0].body as { frames: string[]; current_password: string; consent: boolean };
    expect(body.consent).toBe(true); expect(body.frames).toHaveLength(3);
    expect(body.frames.every(s => !s.startsWith('data:') && s.length <= 262144)).toBe(true);
    await expect(page.getByLabel('Mật khẩu hiện tại')).toHaveValue('');
    await expect(page.getByRole('status', { name: 'Trạng thái nhận diện' })).toContainText('Đã lưu mẫu mã hóa');
    await expect(page.getByTestId('driver-scan-preview').getByText('0/3', { exact: true })).toBeVisible();
    expect(await page.evaluate(() => Object.keys(sessionStorage))).toEqual(['novaway_web_token']);
    expect(writes.some(c => c.path.includes('/trips') || c.path.includes('/verify'))).toBe(false);
  });
  test('cancel after capture stops stream, discards frames and never sends them', async ({ page }) => {
    const f = await fixture(page); await page.goto('/account/driver'); await prepare(page);
    await expect.poll(() => page.locator('video').evaluate(v => v.readyState)).toBeGreaterThanOrEqual(2);
    await page.getByRole('button', { name: 'Chụp khung 1' }).click(); await page.getByRole('button', { name: 'Hủy đăng ký' }).click();
    expect((await probe(page)).live).toBe(0); await expect(page.getByLabel('Mật khẩu hiện tại')).toHaveValue('');
    expect(f.calls.filter(c => c.method !== 'GET')).toHaveLength(0);
  });
  test('late camera resolution after cancel is stopped without a preview', async ({ page }) => {
    await fixture(page, { late: true }); await page.goto('/account/driver'); await prepare(page);
    await page.getByRole('button', { name: 'Hủy đăng ký' }).click();
    await page.evaluate(() => (window as unknown as { __driverProbe: { release: () => void } }).__driverProbe.release());
    await expect.poll(async () => (await probe(page)).stopped).toBeGreaterThan(0);
    expect((await probe(page)).live).toBe(0); await expect(page.locator('video')).toBeHidden();
  });
  test('SPA navigation releases every camera track', async ({ page }) => {
    await fixture(page); await page.goto('/account/driver'); await prepare(page);
    await expect(page.locator('video')).toBeVisible(); await page.getByRole('link', { name: 'Dashboard', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Dashboard', exact: true })).toBeVisible();
    expect((await probe(page)).live).toBe(0);
  });
  test('hidden page releases capture and requires a fresh action', async ({ page }) => {
    await fixture(page); await page.goto('/account/driver'); await prepare(page);
    await page.evaluate(() => { Object.defineProperty(document, 'hidden', { configurable: true, value: true }); document.dispatchEvent(new Event('visibilitychange')); });
    expect((await probe(page)).live).toBe(0); await expect(page.getByLabel('Mật khẩu hiện tại')).toHaveValue('');
  });
  test('camera denial stays recoverable without writes', async ({ page }) => {
    const f = await fixture(page, { denied: true }); await page.goto('/account/driver'); await prepare(page);
    await expect(page.getByRole('status', { name: 'Trạng thái nhận diện', exact: true })).toContainText('Cài đặt');
    expect(f.calls.filter(c => c.method !== 'GET')).toHaveLength(0);
  });
  test('unknown enrollment outcome does not auto retry and discards frames', async ({ page }) => {
    const f = await fixture(page, { postError: true }); await page.goto('/account/driver'); await prepare(page); await threeFrames(page);
    await page.getByRole('button', { name: 'Lưu mẫu mã hóa' }).click();
    await expect(page.getByRole('status', { name: 'Trạng thái nhận diện', exact: true })).toContainText('Chưa xác nhận được');
    expect(f.calls.filter(c => c.method === 'POST')).toHaveLength(1); expect((await probe(page)).live).toBe(0);
    await expect(page.getByTestId('driver-scan-preview').getByText('0/3', { exact: true })).toBeVisible();
  });
  test('deletion has confirmation, no camera/password, uses DELETE and can recheck', async ({ page }) => {
    const f = await fixture(page, { enrolled: true, enabled: false }); await page.goto('/account/driver');
    await page.getByRole('button', { name: 'Xóa mẫu', exact: true }).click(); expect(f.calls.filter(c => c.method === 'DELETE')).toHaveLength(0);
    await page.getByRole('button', { name: 'Xác nhận xóa mẫu', exact: true }).dblclick();
    await expect(page.getByText('Chưa có mẫu còn hiệu lực', { exact: true })).toBeVisible();
    expect(f.calls.filter(c => c.method === 'DELETE')).toHaveLength(1); expect((await probe(page)).requested).toBe(0);
    await page.getByRole('button', { name: 'Tải lại trạng thái' }).click(); await expect(page.getByRole('status', { name: 'Trạng thái nhận diện', exact: true })).toHaveText('Đã tải lại trạng thái.');
  });
  for (const width of [320, 390, 1280]) test(`reflow and keyboard at${width}`, async ({ page }) => {
    await page.setViewportSize({ width, height: 720 }); await fixture(page); await page.goto('/account/driver');
    await expect(page.getByRole('checkbox')).toBeVisible();
    await page.addStyleTag({ content: 'html{font-size:32px}' });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
    await page.getByRole('checkbox').focus(); await page.keyboard.press('Space'); await page.keyboard.press('Tab');
    await expect(page.getByLabel('Mật khẩu hiện tại')).toBeFocused();
  });
});
