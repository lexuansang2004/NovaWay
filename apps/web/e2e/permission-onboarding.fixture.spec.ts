import { expect, test, type Page } from '@playwright/test';
import { NOVAWAY_TERMS_VERSION, type AccountOnboarding } from '@novaway/shared-types';
import { acceptedOnboarding } from './accepted-onboarding';

test.use({ viewport: { width: 390, height: 844 } });

const initial: AccountOnboarding = { onboarding_seen_at: null, terms_version: null, terms_accepted_at: null };
const vehicle = { id: 'permission-vehicle', type: 'motorbike', license_plate: 'QA-PERM', brand_model: 'Xe mẫu', is_active: true };
const trip = { id: 'permission-trip', vehicle_id: vehicle.id, status: 'active', started_at: '2026-12-06T00:00:00Z' };

async function setup(page: Page) {
  const accounts = new Map<string, AccountOnboarding>();
  let activeTrip = false;
  const writes: { account: string; action: string }[] = [];
  await page.addInitScript(() => {
    class Status extends EventTarget {
      state: PermissionState = 'prompt';
      change(state: PermissionState) { this.state = state; this.dispatchEvent(new Event('change')); }
    }
    const states = { geolocation: new Status(), camera: new Status() };
    const counters = { location: 0, camera: 0, watch: 0, cleared: 0, tracks: [] as MediaStreamTrack[] };
    const restore = (key: keyof typeof states) => {
      const old = sessionStorage.getItem('browser-test-' + key) as PermissionState | null;
      if (old) states[key].state = old;
    };
    restore('geolocation'); restore('camera');
    const set = (name: keyof typeof states, state: PermissionState) => {
      sessionStorage.setItem('browser-test-' + name, state);
      states[name].change(state);
    };
    Object.defineProperty(window, 'permissionsQA', { value: { set, counters } });
    Object.defineProperty(navigator.permissions, 'query', { value: async ({ name }: { name: keyof typeof states }) => states[name] });
    const fix = () => ({ timestamp: Date.now(), coords: { latitude: 10.77, longitude: 106.7, accuracy: 7, speed: 2, heading: 40 } }) as GeolocationPosition;
    Object.defineProperty(navigator, 'geolocation', { value: {
      getCurrentPosition(success: PositionCallback) { counters.location++; set('geolocation', 'granted'); success(fix()); },
      watchPosition(success: PositionCallback) { counters.watch++; success(fix()); return 1; },
      clearWatch() { counters.cleared++; },
    } });
    Object.defineProperty(navigator.mediaDevices, 'getUserMedia', { value: async () => {
      counters.camera++; set('camera', 'granted');
      const canvas = document.createElement('canvas'); canvas.width = 320; canvas.height = 240;
      const ctx = canvas.getContext('2d')!;
      ctx.fillRect(0, 0, 320, 240);
      const media = canvas.captureStream(15);
      const track = media.getVideoTracks()[0]; counters.tracks.push(track);
      const timer = window.setInterval(() => {
        if (track.readyState === 'ended') window.clearInterval(timer);
        else ctx.fillRect(0, 0, 320, 240);
      }, 65);
      return media;
    } });
  });
  await page.route('**/api/**', async route => {
    const req = route.request(), path = new URL(req.url()).pathname;
    const headers = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' };
    if (req.method() === 'OPTIONS') return route.fulfill({ headers });
    const json = (body: unknown) => route.fulfill({ json: body, headers });
    const tokenAccount = (req.headers().authorization ?? '').replace('Bearer qa-', '');
    const user = (account: string) => ({ id: account, email: account + '@example.test', onboarding: accounts.get(account) ?? initial });
    if (path.endsWith('/auth/login')) {
      const account = String(req.postDataJSON().email).split('@')[0];
      return json({ access_token: 'qa-' + account, user: user(account) });
    }
    if (path.endsWith('/auth/me')) return json(user(tokenAccount));
    if (path.endsWith('/auth/onboarding')) {
      const input = req.postDataJSON();
      writes.push({ action: input.action, account: tokenAccount });
      if (input.action === 'accept') {
        expect(input.terms_version).toBe(NOVAWAY_TERMS_VERSION);
        accounts.set(tokenAccount, acceptedOnboarding);
      } else {
        accounts.set(tokenAccount, { ...user(tokenAccount).onboarding, onboarding_seen_at: acceptedOnboarding.onboarding_seen_at });
      }
      return json(user(tokenAccount).onboarding);
    }
    if (path === '/api/vehicles' || path.endsWith('/available-vehicles')) return json({ vehicles: [vehicle] });
    if (path === '/api/trips') return json({ trips: activeTrip ? [trip] : [] });
    if (path === '/api/trips/' + trip.id) return json(trip);
    if (path === '/api/navigation/status') return json({ enabled: true, provider: 'here' });
    return json({});
  });
  return { writes, activateTrip: () => { activeTrip = true; } };
}

async function login(page: Page, account: string) {
  await page.goto('/login');
  await page.getByLabel('Email', { exact: true }).fill(account + '@example.test');
  await page.getByLabel('Mật khẩu', { exact: true }).fill('permission-fixture-only');
  await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click();
}

type Probe = { permissionsQA: { set(name: 'geolocation' | 'camera', state: PermissionState): void; counters: {
  location: number; camera: number; watch: number; cleared: number; tracks: MediaStreamTrack[];
} } };
const counters = (page: Page) => page.evaluate(() => {
  const { tracks, ...counts } = (window as unknown as Probe).permissionsQA.counters;
  return { ...counts, live: tracks.filter(track => track.readyState === 'live').length };
});
const change = (page: Page, name: 'geolocation' | 'camera', state: PermissionState) =>
  page.evaluate(({ name, state }) => (window as unknown as Probe).permissionsQA.set(name, state), { name, state });

test('first sign-in, skip, terms gate, acceptance and separate accounts on the same device', async ({ page }, info) => {
  const fixture = await setup(page);
  await login(page, 'first');
  await expect(page).toHaveURL(/setup\?welcome=1$/);
  await expect(page.getByRole('heading', { name: 'Quyền vị trí' })).toBeVisible();
  await page.getByRole('button', { name: 'Để sau' }).click();
  await expect(page).toHaveURL(/dashboard$/);
  expect(fixture.writes).toEqual([{ action: 'dismiss', account: 'first' }]);
  expect(await counters(page)).toMatchObject({ location: 0, camera: 0, watch: 0 });

  await page.goto('/start-trip?start=1');
  await expect(page.getByText(/Cần đồng ý điều khoản sử dụng/)).toBeVisible();
  await page.screenshot({ path: info.outputPath('01-terms-gate.png'), animations: 'disabled' });
  await page.getByRole('link', { name: 'Xem và đồng ý điều khoản' }).click();
  await expect(page.getByRole('heading', { name: 'Điều khoản sử dụng NovaWay' })).toBeVisible();
  await page.getByRole('button', { name: 'Đồng ý điều khoản' }).click();
  await expect(page).toHaveURL(/start-trip\?start=1$/);
  await expect(page.getByLabel('Phương tiện chuyến đi')).toBeVisible();
  expect(fixture.writes.at(-1)).toEqual({ action: 'accept', account: 'first' });
  expect(await counters(page)).toMatchObject({ location: 0, camera: 0, watch: 0 });

  await page.evaluate(() => sessionStorage.removeItem('novaway_web_token'));
  await login(page, 'first');
  await expect(page).toHaveURL(/dashboard$/);
  await change(page, 'geolocation', 'granted');
  await page.evaluate(() => sessionStorage.removeItem('novaway_web_token'));
  await login(page, 'second');
  await expect(page).toHaveURL(/setup\?welcome=1$/);
  await expect(page.getByText('Đã cấp quyền trên thiết bị này.')).toBeVisible();
  expect(await counters(page)).toMatchObject({ location: 0, camera: 0 });
});

test('denial, OS change, granting, new journey and revocation release GPS and camera', async ({ page }, info) => {
  const fixture = await setup(page);
  await login(page, 'permissions');
  await expect(page).toHaveURL(/setup\?welcome=1$/);
  await change(page, 'geolocation', 'denied');
  await expect(page.getByText(/Vị trí bị chặn\. Trên iPhone/)).toBeVisible();
  await page.getByRole('button', { name: 'Kiểm tra lại quyền' }).click();
  expect((await counters(page)).location).toBe(0);
  await page.screenshot({ path: info.outputPath('02-denied-settings.png'), animations: 'disabled' });
  await change(page, 'geolocation', 'prompt');
  await page.getByRole('button', { name: 'Cấp quyền vị trí' }).click();
  await expect(page.getByText('Đã cấp quyền trên thiết bị này.')).toBeVisible();
  expect((await counters(page)).location).toBe(1);
  await page.getByRole('button', { name: 'Tiếp theo' }).click();
  await page.getByRole('button', { name: 'Cấp quyền camera' }).click();
  await expect(page.getByText('Đã cấp quyền trên thiết bị này.')).toBeVisible();
  await expect.poll(() => counters(page)).toMatchObject({ camera: 1, live: 0 });
  await page.getByRole('button', { name: 'Tiếp theo' }).click();
  await page.getByRole('button', { name: 'Đồng ý điều khoản' }).click();
  await page.getByRole('checkbox', { name: /đồng ý chia sẻ vị trí/ }).check();
  await page.getByRole('button', { name: 'Lưu và tiếp tục' }).click();
  await expect(page).toHaveURL(/dashboard$/);
  await page.goto('/setup?settings=1');
  await expect(page.getByText('Đã cấp quyền trên thiết bị này.')).toBeVisible();
  expect(await counters(page)).toMatchObject({ camera: 0, location: 0 });

  fixture.activateTrip();
  await page.goto('/start-trip');
  await expect.poll(async () => (await counters(page)).watch).toBe(1);
  const camera = page.getByTestId('journey-camera-pane');
  await camera.getByRole('button', { name: 'Bật camera sau' }).click();
  await expect.poll(() => counters(page)).toMatchObject({ camera: 1, live: 1 });
  await change(page, 'camera', 'denied');
  await expect(camera.getByText(/Camera bị chặn\. Trên iPhone/)).toBeVisible();
  await expect.poll(() => counters(page)).toMatchObject({ camera: 1, live: 0 });
  await change(page, 'geolocation', 'prompt');
  await expect.poll(async () => (await counters(page)).cleared).toBeGreaterThan(0);
  expect((await counters(page)).watch).toBe(1);
  await camera.screenshot({ path: info.outputPath('03-revocation-stopped.png'), animations: 'disabled' });
  const gps = page.getByTestId('journey-gps-controls');
  await gps.locator('summary').click();
  await expect(gps.getByRole('status', { name: 'Trạng thái chia sẻ GPS' })).toContainText('Cài đặt');
  await change(page, 'geolocation', 'granted');
  await change(page, 'camera', 'granted');
  expect(await counters(page)).toMatchObject({ watch: 1, camera: 1, live: 0 });
  await gps.getByRole('button', { name: 'Tiếp tục chia sẻ GPS' }).click();
  await expect.poll(async () => (await counters(page)).watch).toBe(2);
  await gps.getByRole('button', { name: 'Đóng GPS chuyến đi', exact: true }).click();
  await expect(gps).not.toHaveAttribute('open', '');
  await camera.getByRole('button', { name: 'Bật camera sau' }).click();
  await expect.poll(() => counters(page)).toMatchObject({ camera: 2, live: 1 });
});

test('real Chromium permission query observes grant and clearing overrides', async ({ context, baseURL }) => {
  await context.grantPermissions(['geolocation', 'camera'], { origin: baseURL });
  const native = await context.newPage();
  await native.goto('/login');
  const permission = (name: PermissionName) => native.evaluate(async name => (await navigator.permissions.query({ name })).state, name);
  expect(await permission('geolocation')).toBe('granted');
  expect(await permission('camera' as PermissionName)).toBe('granted');
  await context.clearPermissions();
  await expect.poll(() => permission('geolocation')).toBe('prompt');
  await expect.poll(() => permission('camera' as PermissionName)).toBe('prompt');
});
