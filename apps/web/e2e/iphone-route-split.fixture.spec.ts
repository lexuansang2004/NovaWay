import { expect, test } from '@playwright/test';
import { fixture, search } from './navigation-fixture';

test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, reducedMotion: 'reduce' });

test('iPhone planner shares the journey map and fits the selected route in both orientations', async ({ page }, info) => {
  const run = await fixture(page);
  const liveMap = page.getByTestId('journey-canvas-host');
  const canvas = await liveMap.locator('canvas.maplibregl-canvas').elementHandle();
  const panel = page.getByTestId('journey-route-panel');
  const preview = page.getByRole('region', { name: 'Xem trước tuyến trên bản đồ' });
  const dialog = page.getByRole('dialog');
  const start = dialog.getByRole('button', { name: 'Bắt đầu chỉ dẫn', exact: true });
  const origin = preview.getByRole('img', { name: 'Vị trí thiết bị của tôi' });
  const pin = preview.getByRole('img', { name: 'Điểm đến đã chọn' });
  const fit = preview.getByRole('button', { name: 'Xem toàn tuyến' });
  const span = async () => Math.abs((await pin.boundingBox())!.y - (await origin.boundingBox())!.y);
  const expectOriginalMap = async (host: typeof preview) => {
    const target = host.locator('canvas.maplibregl-canvas');
    await expect(target).toHaveCount(1);
    expect(await target.evaluate((node, original) => node === original, canvas)).toBe(true);
  };

  await search(page);
  await expect(dialog).toBeVisible();
  await expectOriginalMap(preview);
  await expect.poll(async () => {
    const [list, map] = [await panel.boundingBox(), await preview.boundingBox()];
    return list && map && list.y < map.y && Math.abs(list.height - map.height) < 2;
  }).toBe(true);
  await expect(preview.getByText('Tuyến 1 · 220 m', { exact: true })).toBeVisible();
  await dialog.getByRole('button', { name: /Tuyến 2/ }).click();
  await expect(dialog.getByRole('button', { name: /Tuyến 2/ })).toHaveAttribute('aria-pressed', 'true');
  await expect(preview.getByText('Tuyến 2 · 270 m', { exact: true })).toBeVisible();
  await expect(start).toContainText('2 phút');
  await expect(start).toBeInViewport();
  expect(run.requests.filter(request => request.path.startsWith('/api/navigation/')).map(request => request.path))
    .toEqual(['/api/navigation/destinations', '/api/navigation/routes']);

  await fit.click();
  await expect(pin).toBeInViewport();
  await expect(origin).toBeInViewport();
  const fitted = await span();
  await preview.getByRole('button', { name: 'Phóng to bản đồ' }).click();
  await expect.poll(span).toBeGreaterThan(fitted * 1.5);
  const zoomed = await span();
  await fit.click();
  await expect.poll(span).toBeLessThan(zoomed * 0.8);
  await expect(pin).toBeInViewport({ ratio: 1 });
  await expect(origin).toBeInViewport({ ratio: 1 });
  await page.screenshot({ path: info.outputPath('NovaWay-390x844.png') });

  await page.setViewportSize({ width: 844, height: 390 });
  await expect.poll(async () => {
    const [list, map] = [await panel.boundingBox(), await preview.boundingBox()];
    return list && map && list.x < map.x && Math.abs(list.width - map.width) < 2;
  }).toBe(true);
  await expect(start).toBeInViewport();
  await expect(dialog.getByRole('button', { name: /Tuyến 2/ })).toBeInViewport({ ratio: 1 });
  await expect(pin).toBeInViewport();
  await expect(origin).toBeInViewport();
  await expectOriginalMap(preview);
  await page.screenshot({ path: info.outputPath('NovaWay-844x390.png') });

  await dialog.getByRole('button', { name: 'Chọn điểm đến khác', exact: true }).click();
  const input = dialog.getByLabel('Địa điểm hoặc địa chỉ ở Việt Nam', { exact: true });
  await expect(input).toBeFocused();
  await expect(input).toHaveValue('');
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await expectOriginalMap(liveMap);
  expect(run.errors).toEqual([]);
});
