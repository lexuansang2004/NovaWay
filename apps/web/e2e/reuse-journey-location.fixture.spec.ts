import { expect, test, type Page } from '@playwright/test';
import { fixture, sample } from './navigation-fixture';

async function deliver(page: Page, accuracy = 5, code = 0) {
  await expect.poll(() => page.evaluate(() => (window as unknown as { __locationProbe: { pending: unknown[] } }).__locationProbe.pending.length)).toBeGreaterThan(0);
  await page.evaluate(({ accuracy, code }) => {
    const p = (window as unknown as { __locationProbe: { pending: { success: PositionCallback; error: PositionErrorCallback }[] } }).__locationProbe.pending.shift();
    if (!p) throw Error('Expected a pending isolated location request');
    if (code) p.error({ code } as GeolocationPositionError);
    else p.success({ timestamp: Date.now(), coords: { latitude: 10.77, longitude: 106.7, accuracy } } as GeolocationPosition);
  }, { accuracy, code });
}
const calls = (p: Page) => p.evaluate(() => (window as unknown as { __locationProbe: { calls: number } }).__locationProbe.calls);
async function destination(page: Page) {
  await page.getByRole('button', { name: 'Đi đến đâu?', exact: true }).click();
  await page.getByLabel('Địa điểm hoặc địa chỉ ở Việt Nam', { exact: true }).fill('Địa điểm công cộng');
  await page.getByRole('button', { name: 'Tìm điểm đến', exact: true }).click();
  await page.getByRole('button', { name: 'Địa điểm công cộng mẫu', exact: true }).click();
}
const calculate = (p: Page) => p.getByRole('button', { name: 'Tính tuyến đường', exact: true });

test('fresh journey/map fix is reused without a second lookup or redundant location action', async ({ page }) => {
  const f = await fixture(page); await destination(page);
  await expect(page.getByRole('status', { name: 'Vị trí tính tuyến' })).toContainText('Dùng vị trí hiện tại của chuyến đi');
  await expect(page.getByRole('button', { name: /Lấy vị trí mới|Cập nhật vị trí/ })).toHaveCount(0);
  await calculate(page).click(); await expect(page.getByRole('group', { name: 'Các tuyến đường' })).toBeVisible();
  expect(await calls(page)).toBe(1); expect(f.requests.filter(r => r.path.endsWith('/routes'))).toHaveLength(1); expect(f.errors).toEqual([]);
});

for (const reduced of [false, true]) test(`stale fix refreshes once then calculates automatically; reduced motion=${reduced}`, async ({ page }) => {
  await page.emulateMedia({ reducedMotion: reduced ? 'reduce' : 'no-preference' });
  const f = await fixture(page, { holdLocation: true }); await deliver(page); await destination(page); await page.clock.install(); await page.clock.fastForward(31_001);
  await calculate(page).click(); const busy = page.getByRole('button', { name: 'Đang cập nhật vị trí…', exact: true });
  await expect(busy).toBeDisabled(); await expect(busy).toHaveAttribute('aria-busy', 'true');
  expect(await busy.getByTestId('route-origin-spinner').evaluate(el => getComputedStyle(el).animationName)).toBe(reduced ? 'none' : 'spin');
  expect(await calls(page)).toBe(2); expect(f.requests.filter(r => r.path.endsWith('/routes'))).toHaveLength(0);
  await deliver(page); await expect(page.getByRole('group', { name: 'Các tuyến đường' })).toBeVisible();
  expect(await calls(page)).toBe(2); expect(f.requests.filter(r => r.path.endsWith('/routes'))).toHaveLength(1); expect(f.errors).toEqual([]);
});

test('joins initial pending map lookup instead of starting another', async ({ page }) => {
  const f = await fixture(page, { holdLocation: true }); await destination(page); await calculate(page).click();
  await expect(page.getByRole('button', { name: 'Đang cập nhật vị trí…' })).toBeDisabled(); expect(await calls(page)).toBe(1);
  await deliver(page); await expect(page.getByRole('group', { name: 'Các tuyến đường' })).toBeVisible();
  expect(f.requests.filter(r => r.path.endsWith('/routes'))).toHaveLength(1); expect(f.errors).toEqual([]);
});

for (const cancel of ['close', 'change', 'hide'] as const) test(`${cancel} cancels pending route intent and ignores late location`, async ({ page }) => {
  const f = await fixture(page, { holdLocation: true }); await deliver(page); await destination(page); await page.clock.install(); await page.clock.fastForward(31_001); await calculate(page).click();
  await expect(page.getByRole('button', { name: 'Đang cập nhật vị trí…' })).toBeDisabled();
  if (cancel === 'close') await page.getByRole('button', { name: 'Đóng chỉ đường', exact: true }).click();
  else if (cancel === 'change') await page.getByRole('button', { name: 'Chọn điểm đến khác', exact: true }).click();
  else await page.evaluate(() => { Object.defineProperty(document, 'hidden', { configurable: true, value: true }); document.dispatchEvent(new Event('visibilitychange')); });
  await deliver(page); await page.clock.fastForward(1000);
  expect(f.requests.filter(r => r.path.endsWith('/routes'))).toHaveLength(0); expect(f.errors).toEqual([]);
});

test('inaccurate result blocks HERE, but explicit retry obtains a valid origin', async ({ page }) => {
  const f = await fixture(page, { holdLocation: true }); await deliver(page, 500); await destination(page);
  await page.clock.install();
  await calculate(page).click(); await deliver(page, 500);
  await expect(page.getByRole('button', { name: 'Đang cập nhật vị trí…' })).toBeDisabled();
  expect(f.requests.filter(r => r.path.endsWith('/routes'))).toHaveLength(0);
  await page.clock.fastForward(33_100);
  await expect(page.getByRole('alert')).toContainText('sai số ±500 m'); expect(f.requests.filter(r => r.path.endsWith('/routes'))).toHaveLength(0);
  await calculate(page).click(); await deliver(page); await expect(page.getByRole('group', { name: 'Các tuyến đường' })).toBeVisible();
  expect(await calls(page)).toBe(3); expect(f.requests.filter(r => r.path.endsWith('/routes'))).toHaveLength(1); expect(f.errors).toEqual([]);
});

test('denied and deadline show controlled errors, release busy state and do not auto retry', async ({ page }) => {
  const f = await fixture(page, { holdLocation: true }); await destination(page); await calculate(page).click(); await deliver(page, 5, 1);
  await expect(page.getByRole('alert')).toContainText('Chưa được cấp quyền'); await expect(calculate(page)).toBeEnabled();
  await page.clock.install(); await calculate(page).click(); await expect.poll(() => calls(page)).toBe(2); await page.clock.fastForward(32_001);
  await expect(calculate(page)).toBeEnabled(); await expect(page.getByRole('alert')).toContainText('Thiết bị chưa trả vị trí');
  await deliver(page); await page.clock.fastForward(60_000); expect(await calls(page)).toBe(2); expect(f.requests.filter(r => r.path.endsWith('/routes'))).toHaveLength(0); expect(f.errors).toEqual([]);
});

test('a newer sample from the existing journey watch satisfies the origin wait', async ({ page }) => {
  const f = await fixture(page, { holdLocation: true, share: true });
  await expect.poll(() => page.evaluate(() => (window as unknown as { __navProbe: { calls: number } }).__navProbe.calls)).toBe(1);
  await sample(page, 10.77);
  await destination(page); await page.clock.install(); await page.clock.fastForward(31_001); await calculate(page).click();
  await expect(page.getByRole('button', { name: 'Đang cập nhật vị trí…' })).toBeDisabled(); await sample(page, 10.7702);
  await expect(page.getByRole('group', { name: 'Các tuyến đường' })).toBeVisible();
  await deliver(page); expect(f.requests.filter(r => r.path.endsWith('/routes'))).toHaveLength(1);
  expect(await page.evaluate(() => (window as unknown as { __navProbe: { calls: number } }).__navProbe.calls)).toBe(1); expect(f.errors).toEqual([]);
});

for (const rejectedAttempts of [1, 2]) test(`backend rejects origin ${rejectedAttempts} time(s); only one refresh uses a newer device timestamp`, async ({ page }) => {
  const f = await fixture(page, { holdLocation: true, staleRoutes: rejectedAttempts });
  await deliver(page, 18);
  await destination(page);
  await calculate(page).click();
  await expect(page.getByRole('button', { name: 'Đang cập nhật vị trí…', exact: true })).toBeDisabled();
  expect(await calls(page)).toBe(2);
  const routeRequests = () => f.requests.filter(r => r.path.endsWith('/routes'));
  expect(routeRequests()).toHaveLength(1);
  await deliver(page, 7);
  if (rejectedAttempts === 1) await expect(page.getByRole('group', { name: 'Các tuyến đường' })).toBeVisible();
  else await expect(page.getByRole('alert')).toContainText('kiểm tra ngày giờ tự động');
  expect(await calls(page)).toBe(2);
  expect(routeRequests()).toHaveLength(2);
  expect(Date.parse(String(routeRequests()[1].body.origin_timestamp))).toBeGreaterThan(Date.parse(String(routeRequests()[0].body.origin_timestamp)));
  expect(routeRequests()[1].body.origin_accuracy_m).toBe(7);
});

test('mobile explicit map lookup can request permission and shows visible progress', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 660 });
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await fixture(page, { holdLocation: true, locationPermission: 'prompt' });
  expect(await calls(page)).toBe(0);
  await page.getByRole('button', { name: 'Vị trí của tôi', exact: true }).click();
  await expect(page.getByText('Đang tìm vị trí…', { exact: true })).toBeVisible();
  const busy = page.getByRole('button', { name: 'Đang tìm vị trí…', exact: true });
  await expect(busy).toHaveAttribute('aria-busy', 'true');
  expect(await busy.getByTestId('device-location-spinner').evaluate(el => getComputedStyle(el).animationName)).toBe('spin');
  await expect.poll(() => calls(page)).toBe(1);
  await deliver(page, 6);
  await expect(page.getByTestId('map-details').locator('summary')).toContainText('±6 m');
});
