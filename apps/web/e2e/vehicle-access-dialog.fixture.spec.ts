import { expect, test, type Locator, type Page } from '@playwright/test';

// Run against a local build with VITE_VEHICLE_ACCESS_ENABLED=true.
// Synthetic routes exercise the actual React UI without signing or creating agreements.
test.skip(process.env.E2E_VEHICLE_ACCESS_UI !== 'true', 'Requires the vehicle-access UI build');

const vehicle = { id: '00000000-0000-4000-8000-000000000811', type: 'motorbike', license_plate: 'DEMO-UI-811', brand_model: 'Phương tiện kiểm thử', is_active: true };
const friend = { id: '00000000-0000-4000-8000-000000000812', account_id: `nwu_${'b'.repeat(36)}`, public_name: 'Đối tác kiểm thử' };
const CORS = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' };

async function fixture(page: Page) {
  const writes: string[] = [];
  await page.addInitScript(() => {
    if (/^https?:$/.test(location.protocol)) sessionStorage.setItem('novaway_web_token', 'fixture-dialog-token');
  });
  await page.route('**/api/**', async route => {
    const request = route.request(), path = new URL(request.url()).pathname;
    const json = (value: unknown) => route.fulfill({ status: 200, contentType: 'application/json', headers: CORS, body: JSON.stringify(value) });
    if (request.method() === 'OPTIONS') return json({});
    if (request.method() !== 'GET') writes.push(`${request.method()} ${path}`);
    if (path === '/api/auth/me') return json({ id: '00000000-0000-4000-8000-000000000810', email: 'dialog.fixture@example.com' });
    if (path === '/api/vehicles' || path === '/api/vehicle-access/available') return json({ vehicles: [vehicle] });
    if (path === '/api/connections') return json({ friends: [friend], incoming: [], outgoing: [] });
    if (path === '/api/vehicle-access/agreements') return json({ pending: [], active: [], history: [] });
    if (path === '/api/vehicle-access/capabilities') return json({ enabled: true, can_review: false });
    if (path === '/api/vehicle-access/resolve') return json({ receipt_id: '00000000-0000-4000-8000-000000000813', expires_at: '2099-01-01T00:00:00Z', vehicle: { type: vehicle.type, brand_model: vehicle.brand_model, plate_hint: 'DEMO-***' }, owner: friend });
    return route.fulfill({ status: 500, contentType: 'application/json', headers: CORS, body: JSON.stringify({ message: 'Unexpected fixture request' }) });
  });
  return writes;
}

async function fullyExposed(target: Locator) {
  // No scrollIntoView: controls must already be reachable when a step opens.
  await expect(target).toBeVisible();
  expect(await target.evaluate(element => {
    const box = element.getBoundingClientRect();
    if (box.top < 0 || box.bottom > innerHeight || box.left < 0 || box.right > innerWidth) return false;
    return [0.1, 0.9].every(y => [0.1, 0.9].every(x => {
      const hit = document.elementFromPoint(box.left + box.width * x, box.top + box.height * y);
      return hit !== null && element.contains(hit);
    }));
  })).toBe(true);
}

for (const viewport of [{ width: 1396, height: 660 }, { width: 1280, height: 550 }, { width: 390, height: 664 }, { width: 844, height: 390 }]) {
  for (const direction of ['invite', 'request'] as const) {
    for (const kind of ['borrow', 'rent'] as const) {
      test(`${viewport.width}x${viewport.height} ${direction} ${kind}: navigation stays exposed`, async ({ page }) => {
        await page.setViewportSize(viewport);
        const writes = await fixture(page);
        let opener: Locator;
        if (direction === 'invite') {
          await page.goto('/vehicles');
          opener = page.getByRole('button', { name: kind === 'borrow' ? 'Mời mượn' : 'Mời thuê', exact: true });
          await opener.click();
        } else {
          await page.goto(`/vehicle-access#vehicle=nwv_${'a'.repeat(48)}`);
          opener = page.getByRole('button', { name: kind === 'borrow' ? 'Yêu cầu mượn' : 'Yêu cầu thuê', exact: true });
          await opener.click();
        }
        let dialog = page.getByRole('dialog');
        await expect(dialog).toHaveCount(1);
        await fullyExposed(dialog.getByRole('button', { name: 'Đã chuẩn bị, bắt đầu' }));
        await dialog.getByRole('button', { name: 'Đã chuẩn bị, bắt đầu' }).click();
        const next = dialog.getByRole('button', { name: 'Tiếp tục', exact: true });
        await fullyExposed(next);
        await fullyExposed(dialog.getByRole('button', { name: 'Quay lại', exact: true }));
        if (direction === 'invite') {
          await next.click();
          await expect(dialog.getByRole('heading', { name: 'Ai sẽ sử dụng xe?' })).toBeVisible();
          await expect(dialog.getByRole('alert')).toContainText('Hãy chọn đúng đối tác');
          await fullyExposed(next);
          await dialog.getByLabel('Chọn bạn trong danh bạ').selectOption(friend.account_id);
          await fullyExposed(next);
        }
        await next.click();
        await expect(dialog.getByRole('heading', { name: 'Thời gian và điều khoản', exact: true })).toBeVisible();
        await fullyExposed(next);
        await fullyExposed(dialog.getByRole('button', { name: 'Quay lại', exact: true }));
        await page.keyboard.press('Escape');
        if (direction === 'request') {
          // Closing the draft restores the preview; it has not created an agreement.
          dialog = page.getByRole('dialog');
          await expect(dialog.getByRole('heading', { name: 'Xác nhận đúng phương tiện' })).toBeVisible();
        } else {
          await expect(page.getByRole('dialog')).toHaveCount(0);
          await expect(opener).toBeFocused();
        }
        if (direction === 'request') {
          // Development StrictMode may replay the idempotent receipt lookup.
          expect(writes.length).toBeGreaterThan(0);
          expect(writes.every(call => call === 'POST /api/vehicle-access/resolve')).toBe(true);
        } else expect(writes).toEqual([]);
      });
    }
  }
}
