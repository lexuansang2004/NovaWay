import { expect, test, type Page } from '@playwright/test';
import { fixture } from './navigation-fixture';

// Isolated GPS/API/HERE transports; no fake owner GPS, camera, DB writes or paid requests.
async function deliver(page: Page, code = 0) {
  await page.evaluate(code => {
    const probe = (window as unknown as { __locationProbe: { pending: { success: PositionCallback; error: PositionErrorCallback }[] } }).__locationProbe;
    const pending = probe.pending.shift(); if (!pending) throw Error('Expected a pending synthetic lookup');
    if (code) pending.error({ code } as GeolocationPositionError);
    else pending.success({ timestamp: Date.now(), coords: { latitude: 10.77, longitude: 106.7, accuracy: 5 } } as GeolocationPosition);
  }, code);
}
const calls = (page: Page) => page.evaluate(() => (window as unknown as { __locationProbe: { calls: number } }).__locationProbe.calls);
const busy = (page: Page) => page.getByRole('button', { name: 'Đang tìm vị trí…', exact: true });
async function settled(page: Page) { await fixture(page, { holdLocation: true }); await expect(busy(page)).toBeVisible(); await deliver(page); await expect(page.getByRole('button', { name: 'Vị trí của tôi', exact: true })).toBeEnabled(); }

for (const reduced of [false, true]) test(`lookup button responds immediately, prevents duplicates and respects reduced motion=${reduced}`, async ({ page }) => {
  await page.emulateMedia({ reducedMotion: reduced ? 'reduce' : 'no-preference' });
  const f = await fixture(page, { holdLocation: true });
  const pending = busy(page); await expect(pending).toBeDisabled(); await expect(pending).toHaveAttribute('aria-busy', 'true');
  const spinner = pending.getByTestId('device-location-spinner'); await expect(spinner).toBeVisible();
  expect(await spinner.evaluate(el => getComputedStyle(el).animationName)).toBe(reduced ? 'none' : 'spin');
  expect(await calls(page)).toBe(1); await deliver(page);
  await page.getByRole('button', { name: 'Vị trí của tôi', exact: true }).click(); await expect(busy(page)).toBeDisabled();
  expect(await calls(page)).toBe(2); await deliver(page);
  await expect(page.getByRole('button', { name: 'Vị trí của tôi', exact: true })).toBeEnabled();
  await expect(page.getByRole('status', { name: 'Trạng thái tìm vị trí thiết bị' })).toContainText('Đã nhận'); expect(f.requests).toHaveLength(0); expect(f.errors).toEqual([]);
});

test('dialog and map share one busy state, with success and denied cleanup', async ({ page }) => {
  await settled(page); await page.getByRole('button', { name: 'Đi đến đâu?', exact: true }).click();
  await page.getByLabel('Địa điểm hoặc địa chỉ ở Việt Nam', { exact: true }).fill('Địa điểm mẫu');
  await page.getByRole('button', { name: 'Tìm điểm đến', exact: true }).click(); await page.getByRole('button', { name: 'Địa điểm công cộng mẫu', exact: true }).click();
  await page.clock.install(); await page.clock.fastForward(31_001);
  await page.getByRole('button', { name: 'Tính tuyến đường', exact: true }).click();
  await expect(page.getByRole('dialog').getByRole('button', { name: 'Đang cập nhật vị trí…', exact: true })).toBeDisabled();
  await expect(page.locator('[title="Đang tìm vị trí mới của thiết bị…"]')).toHaveAttribute('aria-busy', 'true'); expect(await calls(page)).toBe(2);
  await deliver(page); await expect(page.getByRole('group', { name: 'Các tuyến đường' })).toBeVisible();
  await page.getByRole('button', { name: 'Đóng chỉ đường', exact: true }).click();
  await page.getByRole('button', { name: 'Vị trí của tôi', exact: true }).click(); await deliver(page, 1);
  await expect(page.getByRole('status', { name: 'Trạng thái tìm vị trí thiết bị' })).toContainText('Chưa được cấp quyền');
});

test('fallback keeps the button busy and a hard deadline releases it without accepting a late fix', async ({ page }) => {
  await settled(page); await page.clock.install(); await page.getByRole('button', { name: 'Vị trí của tôi', exact: true }).click();
  await deliver(page, 3); await expect(busy(page)).toBeDisabled(); expect(await calls(page)).toBe(3);
  await deliver(page); await expect(page.getByRole('button', { name: 'Vị trí của tôi', exact: true })).toBeEnabled();
  await page.getByRole('button', { name: 'Vị trí của tôi', exact: true }).click(); await page.clock.fastForward(32001);
  await expect(page.getByRole('button', { name: 'Vị trí của tôi', exact: true })).toBeEnabled();
  await expect(page.getByRole('status', { name: 'Trạng thái tìm vị trí thiết bị' })).toContainText('Thiết bị chưa trả vị trí');
  await deliver(page); await expect(page.getByRole('status', { name: 'Trạng thái tìm vị trí thiết bị' })).toContainText('Thiết bị chưa trả vị trí');
});
