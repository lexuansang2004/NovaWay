import { expect, test } from '@playwright/test';
import { acceptedOnboarding } from './accepted-onboarding';

test('iPhone viewport can set contact permissions and prepare a location or SOS email', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 685 });
  let account = 'safety-a';
  await page.addInitScript(() => {
    sessionStorage.setItem('novaway_web_token', 'synthetic-safety-token');
    Object.defineProperty(navigator, 'geolocation', { value: {
      getCurrentPosition: (success: PositionCallback) => success({ timestamp: Date.now(),
        coords: { latitude: 10.77, longitude: 106.7, accuracy: 6 } } as GeolocationPosition),
    } });
  });
  await page.route('**/api/**', async route => {
    const headers = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' };
    if (route.request().method() === 'OPTIONS') return route.fulfill({ headers });
    const isSession = new URL(route.request().url()).pathname === '/api/auth/me';
    await route.fulfill({ headers, json: isSession ? { id: account, email: account + '@example.test', onboarding: acceptedOnboarding } : { trips: [] } });
  });
  await page.goto('/account/privacy');
  const file = page.locator('input[type=file]');
  await file.setInputFiles({ name: 'contact.vcf', mimeType: 'text/vcard', buffer: Buffer.from(
    ['BEGIN:VCARD', 'VERSION:3.0', 'FN:Mai thử nghiệm',
      'item1.EMAIL;TYPE=INTERNET:recipient@example.test', 'TEL;TYPE=CELL:+84901234567',
      'NOTE:ignored', 'END:VCARD', ''].join('\r\n')) });
  await expect(page.getByLabel('Tên người liên hệ')).toHaveValue('Mai thử nghiệm');
  await expect(page.getByLabel('Email', { exact: true })).toHaveValue('recipient@example.test');
  await expect(page.getByLabel('Số điện thoại')).toHaveValue('+84901234567');
  await expect(page.getByRole('checkbox', { name: 'Chia sẻ vị trí một lần' })).not.toBeChecked();
  await page.getByRole('checkbox', { name: 'Chia sẻ vị trí một lần' }).check();
  await page.getByRole('checkbox', { name: 'SOS thủ công' }).check();
  await page.getByRole('button', { name: 'Lưu người liên hệ' }).click();
  await expect(page.getByRole('button', { name: 'Báo đã đến an toàn' })).toHaveCount(0);
  await page.getByRole('button', { name: 'SOS thủ công' }).click();
  await expect(page.getByLabel('Xem trước nội dung')).toHaveValue('Tôi cần trợ giúp. Vui lòng liên hệ với tôi ngay.');
  await expect(page.getByRole('link', { name: 'Mở Email' })).toHaveAttribute('href', /^mailto:recipient@example\.test\?/);
  await expect(page.getByRole('link', { name: 'Mở Tin nhắn' })).toHaveAttribute('href', 'sms:+84901234567');
  await page.getByRole('button', { name: 'Chia sẻ vị trí một lần' }).click();
  await expect(page.getByLabel('Xem trước nội dung')).toHaveValue(/maps\/search\/\?api=1&query=10\.77000%2C106\.70000/);

  await page.goto('/settings');
  await page.getByRole('radio', { name: 'English' }).check();
  await expect(page.getByRole('heading', { name: 'Settings' })).toBeVisible();
  await page.goto('/offline-sync');
  await expect(page.getByRole('heading', { name: 'Offline sync' })).toBeVisible();
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  await page.goto('/account/privacy');
  await expect(page.getByRole('button', { name: 'Mai thử nghiệm', exact: true })).toBeVisible();
  account = 'safety-b';
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Quyền riêng tư và an toàn' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Mai thử nghiệm' })).toHaveCount(0);
});

