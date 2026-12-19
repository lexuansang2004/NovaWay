import { chromium } from '@playwright/test';
import { createServer } from 'vite';
import assert from 'node:assert/strict';
const server = await createServer({
  server: { host: '127.0.0.1', port: 5367, strictPort: true },
});
await server.listen();
const browser = await chromium.launch({
  channel: 'chrome',
  args: [
    '--use-fake-device-for-media-stream',
    '--use-fake-ui-for-media-stream',
  ],
});
try {
  const p = await browser.newPage({ viewport: { width: 390, height: 844 } });
  p.setDefaultTimeout(12000);
  p.on('pageerror', (e) => console.log(e.message));
  await p.goto('http://127.0.0.1:5367/sign.html');
  await p
    .locator('input[type=file]')
    .setInputFiles({
      name: 'test.json',
      mimeType: 'application/json',
      buffer: Buffer.from(JSON.stringify({ elements: [] })),
    });
  await p.getByText(/0 điểm/).waitFor();
  await p.getByText('Quét STOP').click();
  await p.waitForFunction(
    () => document.querySelector('video').readyState >= 2,
  );
  await p.getByText('Chụp vùng giữa').click();
  await p.locator('canvas').click();
  await p.locator('input[type=checkbox]').check();
  await p.getByText('Lưu mốc thử').click();
  await p.locator('article img').waitFor();
  await p.reload();
  await p.locator('article img').waitFor();
  await p.evaluate(() => {
    window.times = [];
    new MutationObserver(() => {
      const on = !!document.querySelector('aside');
      if (on !== !!(window.times.length % 2))
        window.times.push(performance.now());
    }).observe(document.body, { childList: true, subtree: true });
  });
  await p.getByText('Phát lại tuyến').click();
  await p.locator('aside img').waitFor();

  await p.locator('aside').waitFor({ state: 'detached' });
  const duration = await p.evaluate(() => window.times[1] - window.times[0]);
  console.log('popup ms', duration);
  assert(Math.abs(duration - 3000) < 350);
  await p.waitForTimeout(750);
  assert.equal(await p.locator('aside').count(), 0);
  await p.getByText('Dừng', { exact: true }).click();
  await p.getByText('Xóa mốc và ảnh').click();
  await p.locator('article').waitFor({ state: 'detached' });
  await p.reload();
  await p.getByText(/Mốc đã duyệt · 0/).waitFor();
  console.log('PASS');
} finally {
  await browser.close();
  await server.close();
}
