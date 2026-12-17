import { acceptedOnboarding } from './accepted-onboarding';
import { expect, test, type Page } from '@playwright/test';

const CORS = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' };
const PIXEL = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=', 'base64');
async function fixture(page: Page) {
  const writes: string[] = [];
  await page.addInitScript(() => {
    sessionStorage.setItem('novaway_web_token', 'immersive-fixture');
    Object.defineProperty(navigator.permissions, 'query', { value: async () => ({ state: 'prompt' }) });
  });
  await page.route('**/api/**', route => {
    const r = route.request(), path = new URL(r.url()).pathname;
    if (r.method() === 'OPTIONS') return route.fulfill({ headers: CORS, body: '' });
    if (r.method() !== 'GET') writes.push(path);
    const body = path.endsWith('/auth/me') ? { id: 'immersive-fixture-user', email: 'map.fixture@example.com', onboarding: acceptedOnboarding }
      : path.endsWith('/trips') ? { trips: [{ id: 'immersive-fixture-trip', vehicle_id: 'immersive-vehicle', status: 'active', started_at: '2026-11-12T00:00:00Z' }] } : {};
    return route.fulfill({ headers: CORS, contentType: 'application/json', body: JSON.stringify(body) });
  });
  await page.routeWebSocket('**/socket.io/**', socket => {
    socket.send('0{"sid":"immersive","upgrades":[],"pingInterval":25000,"pingTimeout":20000,"maxPayload":1000000}');
    socket.onMessage(raw => { if (String(raw).startsWith('40/realtime,')) { socket.send('40/realtime,{"sid":"fixture"}'); socket.send('42/realtime,["connection:ready",{"authenticated":true}]'); } });
  });
  await page.route('https://maps.hereapi.com/v3/copyright?*', route => route.fulfill({ headers: CORS, contentType: 'application/json', body: JSON.stringify({ copyrights: { base: [] }, resources: { base: { styles: { 'explore.day': ['base'], 'explore.night': ['base'], 'explore.satellite.day': ['base'] } } } }) }));
  await page.route('https://maps.hereapi.com/v3/base/**', route => route.fulfill({ headers: CORS, contentType: 'image/png', body: PIXEL }));
  await page.goto('/start-trip');
  await expect(page.locator('.maplibregl-canvas')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Kết thúc chuyến đi', exact: true })).toBeVisible();
  return writes;
}
for (const viewport of [{ width: 320, height: 568 }, { width: 390, height: 844 }, { width: 844, height: 390 }, { width: 1280, height: 720 }]) {
  test(`canvas fills the viewport and floating controls fit ${viewport.width}x${viewport.height}`, async ({ page }) => {
    await page.setViewportSize(viewport);
    const writes = await fixture(page);
    await expect(page.getByTestId('desktop-navigation')).toHaveCount(0);
    const canvas = (await page.locator('.maplibregl-canvas').boundingBox())!;
    expect(canvas.x).toBeCloseTo(0); expect(canvas.y).toBeCloseTo(0);
    expect(canvas.width).toBeCloseTo(viewport.width); expect(canvas.height).toBeCloseTo(viewport.height);
    const end = (await page.getByRole('button', { name: 'Kết thúc chuyến đi', exact: true }).boundingBox())!;
    expect(end.x + end.width / 2).toBeCloseTo(viewport.width / 2, 0);
    expect(end.y).toBeGreaterThan(viewport.height - 120);
    const speed = (await page.getByLabel('Tốc độ hành trình', { exact: true }).boundingBox())!;
    expect(speed.x + speed.width).toBeLessThanOrEqual(end.x);
    for (const name of ['Mở menu điều hướng', 'Đường phố', 'Vệ tinh', 'Vị trí của tôi', 'Phóng to bản đồ', 'Thu nhỏ bản đồ']) {
      const rect = (await page.getByRole('button', { name, exact: true }).boundingBox())!;
      expect(rect.width).toBeGreaterThanOrEqual(44); expect(rect.height).toBeGreaterThanOrEqual(44);
      expect(rect.x).toBeGreaterThanOrEqual(0); expect(rect.x + rect.width).toBeLessThanOrEqual(viewport.width);
      expect(rect.y + rect.height).toBeLessThanOrEqual(viewport.height);
    }
    expect(await page.evaluate(() => document.documentElement.scrollHeight <= innerHeight && document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await expect(page.getByLabel('Tốc độ hành trình', { exact: true })).toContainText('—');
    const handle = await page.locator('.maplibregl-canvas').elementHandle();
    await page.getByRole('button', { name: 'Kết thúc chuyến đi', exact: true }).click();
    await expect(page.getByRole('group', { name: 'Xác nhận kết thúc chuyến đi' })).toBeVisible();
    await page.getByRole('button', { name: 'Giữ chuyến đi' }).click();
    expect(await handle!.evaluate(el => el.isConnected)).toBe(true); expect(writes).toEqual([]);
    await page.getByRole('button', { name: 'Mở menu điều hướng' }).click();
    await expect(page.getByRole('navigation', { name: 'Điều hướng chính' })).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByRole('button', { name: 'Mở menu điều hướng' })).toBeFocused();
    expect(await handle!.evaluate(el => el.isConnected)).toBe(true);
  });
}
