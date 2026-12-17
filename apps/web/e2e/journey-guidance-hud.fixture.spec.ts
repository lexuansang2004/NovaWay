import { expect, test } from '@playwright/test';
import { fixture, search, sample } from './navigation-fixture';
import { closeJourneyInformation, closeMapDetails, openMapDetails } from './map-test-controls';

test('shows HERE speed changes in the iPhone layout and hides them for reverse or stale GPS', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 760 });
  await page.clock.install();
  const f = await fixture(page, { share: false, hereSpeed: true });
  await search(page);
  await page.getByRole('button', { name: 'Bắt đầu chỉ dẫn', exact: true }).click();
  await expect.poll(() => page.evaluate(() => (window as unknown as { __navProbe: { calls: number } }).__navProbe.calls)).toBe(1);
  const current = page.getByTestId('journey-current-limit'), next = page.getByTestId('journey-sign-alert');
  await expect(current).toHaveCount(0);
  await sample(page, 10.77, 5, 180);
  await expect(next).toHaveCount(0);
  await page.clock.fastForward(3000);
  await sample(page, 10.7705, 5, 0);
  await expect(current).toHaveText('40');
  await expect(next).toContainText('30 km/h theo tuyến');
  await page.getByRole('button', { name: 'Ẩn chỉ dẫn', exact: true }).click();
  await expect(next).toBeVisible();
  await next.getByTestId('journey-upcoming-sign').first().click();
  await expect(page.getByLabel('Biển báo trên tuyến', { exact: true })).toContainText('40 km/h · HERE theo tuyến');
  await closeJourneyInformation(page);
  await page.getByRole('button', { name: 'Hiện chỉ dẫn', exact: true }).click();
  await page.clock.fastForward(3000);
  await sample(page, 10.77105, 5, 0);
  await expect(current).toHaveText('30');
  await expect(next).toHaveCount(0);
  await page.clock.fastForward(11000);
  await page.clock.runFor(800);
  await expect(current).toHaveCount(0);
  expect(f.requests).toHaveLength(2);
  expect(f.errors).toEqual([]);
});

test('HUD waits for reliable GPS, shows the next turn and opens details without another route request', async ({ page }) => {
  const f = await fixture(page, { share: false, voice: 'local' }); await search(page);
  await expect(page.getByTestId('journey-guidance-hud')).toHaveCount(0);
  await page.getByRole('button', { name: 'Bắt đầu chỉ dẫn', exact: true }).click();
  const hud = page.getByTestId('journey-guidance-hud'); await expect(hud).toBeVisible();
  await expect(hud).toContainText('Chờ GPS chính xác'); await expect(hud.getByTestId('guidance-distance')).toHaveCount(0);
  await expect.poll(() => page.evaluate(() => (window as unknown as { __navProbe: { calls: number } }).__navProbe.calls)).toBe(1);
  await sample(page, 10.77); await expect(hud).toContainText('Rẽ phải ở giao lộ'); await expect(hud.getByTestId('guidance-distance')).toHaveText('110 m');
  await expect(hud.getByTestId('guidance-following')).toContainText('Sau đó');
  await hud.getByRole('button', { name: 'Giọng chỉ đường', exact: true }).click(); await expect(hud.getByRole('button', { name: 'Giọng chỉ đường', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await hud.getByRole('button', { name: /Rẽ phải ở giao lộ/ }).click(); await expect(page.getByRole('dialog')).toBeVisible();
  await page.getByRole('button', { name: 'Các bước chỉ dẫn', exact: true }).click(); await expect(page.getByRole('list', { name: 'Hướng dẫn từng chặng' })).toContainText('Rẽ phải');
  await page.getByRole('button', { name: 'Đóng chỉ đường', exact: true }).click(); await expect(hud).toBeVisible();
  await page.clock.install(); await page.clock.fastForward(16000); await expect(hud).toContainText('Chờ GPS chính xác'); await expect(hud.getByTestId('guidance-distance')).toHaveCount(0);
  expect(f.requests).toHaveLength(2); expect(f.errors).toEqual([]);
});

test('HUD is hidden in the mini map and returns with the same route when reopening the full map', async ({ page }) => {
  const f = await fixture(page, { share: false }); await search(page); await page.getByRole('button', { name: 'Bắt đầu chỉ dẫn', exact: true }).click();
  await expect(page.getByTestId('journey-guidance-hud')).toBeVisible();
  await page.getByRole('button', { name: 'Mở menu điều hướng', exact: true }).click(); await page.getByRole('link', { name: 'Dashboard', exact: true }).click();
  await expect(page.getByTestId('journey-guidance-hud')).toBeHidden();
  await page.getByRole('button', { name: 'Mở bản đồ chuyến đi', exact: true }).click();
  await expect(page.getByTestId('journey-guidance-hud')).toBeVisible(); expect(f.requests).toHaveLength(2); expect(f.errors).toEqual([]);
});

test('off-route samples suppress the old turn arrow and distance while retaining manual route controls', async ({ page }) => {
  await fixture(page, { share: false }); await search(page); await page.getByRole('button', { name: 'Bắt đầu chỉ dẫn', exact: true }).click(); await sample(page, 10.77);
  await page.clock.install();
  for (let i = 0; i < 3; i++) {
    await page.clock.fastForward(3000);
    await page.evaluate(() => (window as unknown as { __navProbe: { success: PositionCallback } }).__navProbe.success?.({ timestamp: Date.now(), coords: { latitude: 10.77, longitude: 106.7007, accuracy: 5, speed: 0 } } as GeolocationPosition));
  }
  const hud = page.getByTestId('journey-guidance-hud'); await expect(hud).toContainText('Bạn có thể đã ra ngoài tuyến'); await expect(hud.getByTestId('guidance-distance')).toHaveCount(0);
  await hud.getByRole('button', { name: 'Bạn có thể đã ra ngoài tuyến', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Tính lại từ vị trí hiện tại', exact: true })).toBeVisible();
});

for (const viewport of [{ width: 320, height: 640 }, { width: 390, height: 844 }, { width: 740, height: 360 }, { width: 1280, height: 800 }]) {
  test(`HUD reflows without covering map controls or end trip at ${viewport.width}x${viewport.height}`, async ({ page }) => {
    await page.setViewportSize(viewport); await fixture(page, { share: false, longInstructions: true }); await search(page); await page.getByRole('button', { name: 'Bắt đầu chỉ dẫn', exact: true }).click();
    await sample(page, 10.77); const hud = page.getByTestId('journey-guidance-hud'); await expect(hud.getByTestId('guidance-distance')).toBeVisible();
    const bounds = await hud.boundingBox(), end = await page.getByRole('button', { name: 'Kết thúc chuyến đi', exact: true }).boundingBox();
    expect(bounds!.x).toBeGreaterThanOrEqual(0); expect(bounds!.x + bounds!.width).toBeLessThanOrEqual(viewport.width);
    expect(bounds!.y + bounds!.height).toBeLessThan(end!.y); expect(await hud.evaluate(e => e.scrollWidth <= e.clientWidth)).toBe(true);
    const details = page.getByTestId('map-details').locator('summary');
    const mapDetails = await details.boundingBox();
    if (viewport.width < 640 || viewport.height <= 480) {
      const map = await page.getByTestId('journey-map-pane').boundingBox();
      expect(bounds!.y + bounds!.height).toBeLessThanOrEqual(map!.y);
      await expect(hud.getByTestId('guidance-following')).toBeHidden();
    } else {
      expect(mapDetails!.y + mapDetails!.height).toBeLessThanOrEqual(bounds!.y);
    }
    await openMapDetails(page);
    await closeMapDetails(page);
    await sample(page, 10.770002);
    await hud.getByRole('button', { name: /Rẽ phải/ }).focus(); await page.keyboard.press('Enter'); await expect(page.getByRole('dialog')).toBeVisible();
    await page.keyboard.press('Escape'); await expect(hud).toBeVisible();
  });
}

for (const [time, label] of [['08:00:00', 'Ban ngày'], ['20:00:00', 'Ban đêm']] as const) {
  test(`HUD keeps its following instruction readable with the ${label} map`, async ({ page }) => {
    await page.clock.setFixedTime(new Date(`2026-11-16T${time}+07:00`));
    await fixture(page, { share: false }); await search(page);
    await page.getByRole('button', { name: 'Bắt đầu chỉ dẫn', exact: true }).click(); await sample(page, 10.77);
    await expect(page.getByTestId('map-details').locator('summary')).toContainText(label);
    const following = page.getByTestId('guidance-following'); await expect(following).toBeVisible();
    const bounds = await following.evaluate(el => {
      const clip = el.querySelector('span') ?? el, range = document.createRange(); range.selectNodeContents(clip);
      return { textBottom: range.getBoundingClientRect().bottom, visibleBottom: clip.getBoundingClientRect().bottom };
    });
    expect(bounds.textBottom).toBeLessThanOrEqual(bounds.visibleBottom + 1);
  });
}
