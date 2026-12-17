import { expect, test, type Page } from '@playwright/test';

async function open(page: Page) {
  const forbidden: string[] = [];
  // This QA HTML has no icon; prevent Chrome's implicit /favicon.ico 404 only.
  // Keep all explicit resource errors observable and leave production assets untouched.
  await page.addInitScript(() => document.addEventListener('DOMContentLoaded', () => {
    if (!document.querySelector('link[rel~="icon"]')) {
      const icon = document.createElement('link'); icon.rel = 'icon'; icon.href = 'data:image/svg+xml,<svg xmlns="http://www.w3.org/2000/svg"/>';
      document.head.append(icon);
    }
  }, { once: true }));
  page.on('request', r => { const u = new URL(r.url()); if (!['localhost', '127.0.0.1'].includes(u.hostname) || u.pathname.startsWith('/api/') || u.pathname.startsWith('/here/')) forbidden.push(u.origin + u.pathname); });
  await page.goto('/road-safety-preview.html'); await expect(page.getByRole('note')).toContainText('MÔ PHỎNG');
  await expect(page.getByRole('status', { name: 'Cảnh báo sắp tới' })).toContainText('Chưa có biển cần cảnh báo');
  return forbidden;
}
const status = (page: Page) => page.getByRole('status', { name: 'Cảnh báo sắp tới' });
test('approaches a known sign from outside 1km without applying the future limit early', async ({ page }) => {
  const forbidden = await open(page);
  await expect(page.getByRole('img', { name: 'Giới hạn hiện tại: 60', exact: true })).toBeVisible();
  await page.getByRole('button', { name: '1.001 m', exact: true }).click(); await expect(page.getByRole('list', { name: 'Các biển phía trước' }).getByRole('listitem')).toHaveCount(0);
  await page.getByRole('button', { name: '1.000 m', exact: true }).click(); await expect(status(page)).toContainText('1.000 m'); await expect(status(page)).toContainText('Giới hạn 40');
  await expect(page.getByRole('img', { name: 'Giới hạn hiện tại: 60', exact: true })).toBeVisible();
  await expect(page.getByLabel('Giới hạn sắp tới', { exact: true })).toContainText('Chưa áp dụng'); expect(forbidden).toEqual([]);
});
test('keeps nearby signs separate, updates distance, and changes the limit only after passing', async ({ page }) => {
  await open(page); await page.getByRole('button', { name: '780 m · ba biển', exact: true }).click();
  const items = page.getByRole('list', { name: 'Các biển phía trước' }).getByRole('listitem'); await expect(items).toHaveCount(3);
  for (const [i, distance] of ['780 m', '840 m', '900 m'].entries()) await expect(items.nth(i)).toContainText(distance);
  await expect(page.getByTestId('sign-opposite')).toHaveCount(0); await expect(page.getByTestId('sign-parallel')).toHaveCount(0); await expect(page.getByTestId('sign-bridge')).toHaveCount(0);
  await page.getByRole('button', { name: '450 m', exact: true }).click(); await expect(status(page)).toContainText('450 m');
  await page.getByRole('button', { name: 'Qua biển 40', exact: true }).click(); await expect(page.getByRole('img', { name: 'Giới hạn hiện tại: 40', exact: true })).toBeVisible();
  await expect(page.getByTestId('sign-ahead-40')).toHaveCount(0); await expect(page.getByLabel('Giới hạn sắp tới', { exact: true })).toContainText('30 km/h');
});
test('respects vehicle applicability and never derives a limit from the sample speed', async ({ page }) => {
  const forbidden = await open(page); await page.getByRole('button', { name: '450 m', exact: true }).click();
  await page.getByLabel('Phương tiện mẫu', { exact: true }).selectOption('car'); await expect(page.getByTestId('sign-car-only')).toBeVisible();
  await page.getByLabel('Phương tiện mẫu', { exact: true }).selectOption('scooter'); await expect(page.getByTestId('sign-car-only')).toHaveCount(0);
  await page.getByLabel('Tốc độ mẫu', { exact: true }).fill('90'); await expect(page.getByRole('img', { name: 'Giới hạn hiện tại: 60', exact: true })).toBeVisible(); expect(forbidden).toEqual([]);
});
for (const scenario of ['opposite', 'parallel', 'layer', 'stale', 'accuracy', 'expired', 'live']) {
  test(`withholds confident warnings for ${scenario}`, async ({ page }) => {
    await open(page); await page.getByRole('button', { name: '450 m', exact: true }).click();
    await page.getByLabel('Tình huống kiểm', { exact: true }).selectOption(scenario);
    await expect(page.getByRole('list', { name: 'Các biển phía trước' }).getByRole('listitem')).toHaveCount(0);
    await expect(page.getByRole('img', { name: 'Giới hạn hiện tại: Chưa có dữ liệu', exact: true })).toBeVisible();
    await expect(page.getByLabel('Tốc độ và giới hạn mẫu', { exact: true })).toContainText('Chưa có dữ liệu');
    await expect(status(page)).toContainText(['expired', 'live'].includes(scenario) ? 'Chưa có dữ liệu' : 'Chưa xác định chắc');
  });
}
for (const width of [320, 1280]) {
  test(`keyboard and reflow at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 }); await open(page);
    const range = page.getByLabel('Khoảng cách tới biển 40', { exact: true }); await range.focus(); await range.press('End'); await expect(range).toHaveValue('1400');
    await page.getByRole('button', { name: '1.000 m', exact: true }).click(); await expect(status(page)).toContainText('1.000 m');
    await page.getByRole('button', { name: '780 m · ba biển', exact: true }).click();
    const map = await page.getByRole('region', { name: 'Sơ đồ cảnh báo mẫu', exact: true }).boundingBox(), list = await page.getByRole('list', { name: 'Các biển phía trước' }).boundingBox();
    expect(list!.y + list!.height).toBeLessThanOrEqual(map!.y + map!.height); expect(list!.y).toBeGreaterThan(map!.y);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  });
}
