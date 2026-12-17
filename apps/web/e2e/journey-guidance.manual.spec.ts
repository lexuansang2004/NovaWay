import { test } from '@playwright/test';
import { fixture, search } from './navigation-fixture';
// Optional attended native-UI fixture. No owner DB, HERE call, real identity or fake production GPS.
test('manual guidance fixture with real local speech and explicitly synthetic GPS', async ({ page }) => {
  test.skip(process.env.NOVAWAY_MANUAL_GUIDANCE !== '1', 'Attended computer-use fixture only'); test.setTimeout(900000);
  await fixture(page, { share: false });
  await search(page);
  await page.evaluate(() => {
    const banner = document.createElement('aside'); banner.setAttribute('aria-label', 'Bảng kiểm thử mô phỏng');
    banner.style.cssText = 'position:fixed;bottom:4px;left:4px;z-index:99999;max-width:310px;padding:10px;background:#713f12;color:white;border:2px solid #fde047;border-radius:12px;font:12px sans-serif;';
    const label = document.createElement('p'); label.textContent = 'KIỂM THỬ — GPS/API MÔ PHỎNG. Không phải tài khoản hoặc hành trình thật.'; banner.append(label);
    for (const [text, latitude, accuracy] of [['GPS gần đúng', 10.77, 69], ['GPS chính xác', 10.77, 5], ['Gần chỗ rẽ', 10.7708, 5], ['Qua chỗ rẽ', 10.7712, 5]] as const) {
      const button = document.createElement('button'); button.textContent = text; button.style.cssText = 'margin:3px;padding:8px;background:#fef3c7;color:#451a03;border-radius:8px;';
      button.onclick = () => (window as unknown as { __navProbe: { success: PositionCallback } }).__navProbe.success?.({ timestamp: Date.now(), coords: { latitude, longitude: 106.7, accuracy, speed: 2 } } as GeolocationPosition);
      banner.append(button);
    }
    document.body.append(banner);
  });
  await page.waitForEvent('close', { timeout: 850000 });
});
