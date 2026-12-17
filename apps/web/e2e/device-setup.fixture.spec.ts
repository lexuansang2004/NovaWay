import { expect, test, type Page } from '@playwright/test';

// Lifecycle checks use synthetic transport and devices, independently of the
// actual Chrome permission/camera checks recorded outside Git.
interface Probe {
  hidden: boolean;
  cameras: number;
  stopped: number;
  location: (() => void)[];
  camera: (() => void)[];
}
async function fixture(page: Page, delayed = false, denied = false) {
  await page.addInitScript(({ delayed, denied }) => {
    sessionStorage.setItem('novaway_web_token', 'fixture-device-setup');
    const probe: Probe = { hidden: false, cameras: 0, stopped: 0, location: [], camera: [] };
    Object.defineProperty(window, '__setupLifecycle', { value: probe });
    Object.defineProperty(document, 'hidden', { get: () => probe.hidden });
    Object.defineProperty(navigator.permissions, 'query', { value: async () => ({ state: denied ? 'denied' : 'granted' }) });
    navigator.geolocation.getCurrentPosition = fix => {
      const complete = () => fix({ timestamp: Date.now(), coords: { latitude: 10, longitude: 106, accuracy: 72 } } as GeolocationPosition);
      probe.location.push(complete);
      if (!delayed) complete();
    };
    navigator.mediaDevices.getUserMedia = async () => {
      probe.cameras++;
      if (delayed) await new Promise<void>(resolve => probe.camera.push(resolve));
      return { getTracks: () => [{ stop: () => { probe.stopped++; } }] } as unknown as MediaStream;
    };
  }, { delayed, denied });
  await page.route('**/api/**', route => {
    expect(route.request().method()).toBe('GET');
    return route.fulfill({ contentType: 'application/json', headers: { 'access-control-allow-origin': '*' },
      body: JSON.stringify({ id: 'setup-lifecycle-fixture', email: 'setup.lifecycle@example.com' }) });
  });
  await page.goto('/setup');
  await expect(page.getByRole('heading', { name: 'Quyền vị trí', exact: true })).toBeVisible();
}
async function visibility(page: Page, hidden: boolean) {
  await page.evaluate(hidden => {
    (window as Window & { __setupLifecycle: Probe }).__setupLifecycle.hidden = hidden;
    document.dispatchEvent(new Event('visibilitychange'));
  }, hidden);
}
const location = (page: Page) => page.getByRole('button', { name: 'Cấp quyền vị trí', exact: true });
const camera = (page: Page) => page.getByRole('button', { name: 'Cấp quyền camera', exact: true });
const cancelled = (page: Page) => page.getByText('Đã dừng kiểm tra quyền khi rời trang.', { exact: true });
const cameraReady = (page: Page) => page.getByText('Camera sẵn sàng. Camera đã được đóng sau khi kiểm tra.', { exact: true });
const locationReady = (page: Page) => page.getByText('Đã nhận vị trí, sai số khoảng ±72 m.', { exact: true });
async function cameraStep(page: Page) {
  await page.getByRole('button', { name: 'Tiếp theo', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Quyền camera', exact: true })).toBeVisible();
}
async function releaseCamera(page: Page) {
  await page.evaluate(() => (window as Window & { __setupLifecycle: Probe }).__setupLifecycle.camera[0]());
  await expect.poll(() => page.evaluate(() => (window as Window & { __setupLifecycle: Probe }).__setupLifecycle.stopped)).toBe(1);
}
test('hiding an idle permission step does not invent a cancellation', async ({ page }) => {
  await fixture(page);
  await visibility(page, true);
  await visibility(page, false);
  await expect(cancelled(page)).toHaveCount(0);
  await expect(location(page)).toBeEnabled();
});
test('completed location result survives leaving and returning to the tab', async ({ page }) => {
  await fixture(page);
  await location(page).click();
  await expect(locationReady(page)).toBeVisible();
  await visibility(page, true);
  await visibility(page, false);
  await expect(locationReady(page)).toBeVisible();
  await expect(cancelled(page)).toHaveCount(0);
});
test('completed camera result survives focus changes and its track was stopped', async ({ page }) => {
  await fixture(page);
  await cameraStep(page);
  await camera(page).click();
  await expect(cameraReady(page)).toBeVisible();
  await visibility(page, true);
  await visibility(page, false);
  await expect(cameraReady(page)).toBeVisible();
  expect(await page.evaluate(() => (window as Window & { __setupLifecycle: Probe }).__setupLifecycle.stopped)).toBe(1);
});
test('completed denied result survives hiding without claiming a device grant', async ({ page }) => {
  await fixture(page, false, true);
  await location(page).click();
  const denied = page.getByText('Quyền đang bị chặn. Hãy cho phép trong cài đặt của trang trên trình duyệt.', { exact: true });
  await expect(denied).toBeVisible();
  await visibility(page, true);
  await visibility(page, false);
  await expect(denied).toBeVisible();
});
test('pending camera cancels on hide, releases a late stream and cannot report success', async ({ page }) => {
  await fixture(page, true);
  await cameraStep(page);
  await camera(page).click();
  await expect.poll(() => page.evaluate(() => (window as Window & { __setupLifecycle: Probe }).__setupLifecycle.cameras)).toBe(1);
  await visibility(page, true);
  await visibility(page, false);
  await expect(cancelled(page)).toBeVisible();
  await releaseCamera(page);
  await expect(cancelled(page)).toBeVisible();
  await expect(cameraReady(page)).toHaveCount(0);
});
test('a late cancelled fix cannot complete the next permission attempt', async ({ page }) => {
  await fixture(page, true);
  await location(page).click();
  await expect(location(page)).toBeDisabled();
  await visibility(page, true);
  await visibility(page, false);
  await expect(cancelled(page)).toBeVisible();
  await location(page).click();
  await page.evaluate(() => (window as Window & { __setupLifecycle: Probe }).__setupLifecycle.location[0]());
  await expect(locationReady(page)).toHaveCount(0);
  await expect(location(page)).toBeDisabled();
  await page.evaluate(() => (window as Window & { __setupLifecycle: Probe }).__setupLifecycle.location[1]());
  await expect(locationReady(page)).toBeVisible();
});
test('changing steps cancels a pending camera and still stops its late stream', async ({ page }) => {
  await fixture(page, true);
  await cameraStep(page);
  await camera(page).click();
  await expect(camera(page)).toBeDisabled();
  await page.getByRole('button', { name: 'Tiếp theo', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Lựa chọn cho chuyến đi', exact: true })).toBeVisible();
  await releaseCamera(page);
  await expect(cameraReady(page)).toHaveCount(0);
  await expect(page.getByRole('checkbox').nth(0)).not.toBeChecked();
  await expect(page.getByRole('checkbox').nth(1)).not.toBeChecked();
});
