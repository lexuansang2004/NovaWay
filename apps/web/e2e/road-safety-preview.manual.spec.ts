import { expect, test } from '@playwright/test';

test('attended road safety preview with synthetic signs and no real device or provider', async ({ page }) => {
  test.skip(process.env.NOVAWAY_MANUAL_SAFETY_PREVIEW !== '1', 'Attended Computer Use only'); test.setTimeout(900000);
  await page.route('**/*', route => ['localhost', '127.0.0.1'].includes(new URL(route.request().url()).hostname) ? route.continue() : route.abort());
  await page.goto('/road-safety-preview.html'); await expect(page.getByRole('note')).toContainText('MÔ PHỎNG');
  await page.waitForEvent('close', { timeout: 850000 });
});
