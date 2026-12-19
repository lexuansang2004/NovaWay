import { expect, test } from '@playwright/test';
import { fixture } from './navigation-fixture';

for (const width of [320, 1280]) {
  test('Google Maps service search at ' + width, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    await fixture(page);
    await page.goto('/dashboard');
    await page.getByText('Dịch vụ gần đây', { exact: true }).click();
    const link = page.getByRole('link', { name: 'Tìm trên Google Maps' });
    const query = async () => new URL((await link.getAttribute('href'))!).searchParams.get('query');
    expect(await query()).toBe('Trạm xăng gần đây');
    await page.getByRole('button', { name: 'Sửa xe máy' }).click();
    expect(await query()).toBe('Sửa xe máy gần đây');
    await page.getByRole('button', { name: 'Ô tô', exact: true }).click();
    expect(await query()).toBe('Sửa ô tô gần đây');
    await page.getByRole('button', { name: 'Bãi đỗ ô tô' }).click();
    expect(await query()).toBe('Bãi đỗ ô tô gần đây');
    await page.getByRole('button', { name: 'Bệnh viện' }).click();
    expect(await query()).toBe('Bệnh viện gần đây');
    const term = 'Gò Vấp & Q.1 #2';
    await page.getByRole('searchbox').fill(term);
    expect(await query()).toBe(term);
    await expect(link).toHaveAttribute('rel', 'noopener noreferrer');
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    await page.context().route('https://www.google.com/maps/**', route => route.fulfill({ body: 'Test' }));
    const popup = page.waitForEvent('popup');
    await link.click();
    await expect(await popup).toHaveURL('https://www.google.com/maps/search/?api=1&query=G%C3%B2+V%E1%BA%A5p+%26+Q.1+%232');
    await expect(page).toHaveURL(/\/dashboard$/);
  });
}
