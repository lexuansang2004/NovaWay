import { acceptedOnboarding } from './accepted-onboarding';
import { Buffer } from 'node:buffer';
import { expect, test, type Page } from '@playwright/test';

const FRIEND = 'nwu_' + 'ab'.repeat(18);

async function ready(page: Page) {
  await page.setViewportSize({ width: 375, height: 685 });
  await page.addInitScript(() => sessionStorage.setItem('novaway_web_token', 'synthetic-profile-token'));
}

test('puts the friend status next to the name and keeps undisclosed status hidden', async ({ page }) => {
  await ready(page);
  const friend = { id: 'relation', account_id: FRIEND, public_name: 'Nguyễn An với tên hiển thị dài trên điện thoại' };
  const friends = [
    { ...friend, online: true },
    { ...friend, id: 'offline', account_id: 'nwu_' + 'bc'.repeat(18), public_name: 'Bạn vừa rời', online: false, offline_minutes: 5 },
    { ...friend, id: 'recent', account_id: 'nwu_' + 'cd'.repeat(18), public_name: 'Bạn vừa thoát', online: false, offline_minutes: 0 },
    { ...friend, id: 'private', account_id: 'nwu_' + 'de'.repeat(18), public_name: 'Bạn giữ riêng', online: null, offline_minutes: null },
  ];
  await page.route('**/api/**', async route => {
    const path = new URL(route.request().url()).pathname;
    const headers = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': 'GET,POST,OPTIONS' };
    if (route.request().method() === 'OPTIONS') return route.fulfill({ headers });
    const data = path === '/api/auth/me' ? { id: 'status-owner', email: 'status@example.test', onboarding: acceptedOnboarding }
      : path === '/api/connections/me' ? { ...friend, discoverable: true }
      : path === '/api/connections' ? { friends, incoming: [], outgoing: [] }
      : [];
    await route.fulfill({ headers, json: data });
  });
  await page.goto('/connections');
  const cards = page.getByRole('region', { name: 'Bạn bè' }).getByRole('article');
  const active = cards.filter({ hasText: friend.public_name }).getByTestId('friend-presence');
  await expect(active).toHaveText('Online');
  await expect(active).toHaveAttribute('data-state', 'online');
  await expect(cards.filter({ hasText: 'Bạn vừa rời' }).getByTestId('friend-presence')).toHaveText('Offline cách đây 5 phút');
  await expect(cards.filter({ hasText: 'Bạn vừa thoát' }).getByTestId('friend-presence')).toHaveText('Offline dưới 1 phút');
  await expect(cards.filter({ hasText: 'Bạn giữ riêng' }).getByTestId('friend-presence')).toHaveCount(0);

  await page.setViewportSize({ width: 320, height: 640 });
  expect(await cards.evaluateAll(elements => elements.every(card => card.scrollWidth <= card.clientWidth))).toBe(true);
  const name = await cards.filter({ hasText: friend.public_name }).getByText(friend.public_name).boundingBox();
  const badge = await active.boundingBox();
  expect(badge!.x).toBeGreaterThanOrEqual(name!.x + name!.width);
});

test('uses a private friend alias and checks permission before creating a draft', async ({ page }) => {
  await ready(page);
  let allowed = true;
  await page.route('**/api/**', async route => {
    const path = new URL(route.request().url()).pathname;
    const headers = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' };
    if (route.request().method() === 'OPTIONS') return route.fulfill({ headers });
    const person = { id: 'relation', account_id: FRIEND, public_name: 'Nguyễn An' };
    const data = path === '/api/auth/me' ? { id: 'owner', email: 'qa@example.test', onboarding: acceptedOnboarding }
      : path === '/api/connections/me' ? { ...person, discoverable: true }
      : path === '/api/connections' ? { friends: [person], incoming: [], outgoing: [] }
      : path === '/api/connections/safety-contacts' ? [{ account_id: FRIEND, public_name: person.public_name, safety_email: allowed ? 'friend@example.test' : null }]
      : path === '/api/connections/blocks' ? [] : { trips: [] };
    await route.fulfill({ headers, json: data });
  });
  await page.goto('/connections');
  await page.getByRole('button', { name: 'Chỉnh tên gợi nhớ' }).click();
  await page.getByLabel('Tên gợi nhớ').fill('Chị An');
  await page.getByRole('button', { name: 'Lưu tên' }).click();
  await expect(page.getByText('Chị An', { exact: true })).toBeVisible();
  await expect(page.getByText('Tên công khai · Nguyễn An')).toBeVisible();
  await page.goto('/account/privacy');
  await page.getByRole('button', { name: 'Thêm từ bạn bè NovaWay' }).click();
  await expect(page.getByText('Chị An', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Chọn', exact: true }).click();
  await expect(page.getByLabel('Email', { exact: true })).toHaveValue('');
  await page.getByRole('checkbox', { name: 'SOS thủ công' }).check();
  await page.getByRole('button', { name: 'Lưu người liên hệ' }).click();
  await page.getByRole('button', { name: 'SOS thủ công' }).click();
  await expect(page.getByRole('link', { name: 'Mở Email' })).toHaveAttribute('href', /^mailto:friend@example\.test/);
  expect(await page.evaluate(() => Object.values(localStorage).join(' '))).not.toContain('friend@example.test');
  allowed = false;
  await page.getByRole('button', { name: 'SOS thủ công' }).click();
  await expect(page.getByRole('alert')).toContainText('chưa chia sẻ email');
  await expect(page.getByRole('link', { name: 'Mở Email' })).toHaveCount(0);
});

test('requires a photo for a new web vehicle and prepares an exact catalog match', async ({ page }) => {
  await ready(page);
  let input: Record<string, unknown> | undefined;
  await page.route('**/api/**', async route => {
    const path = new URL(route.request().url()).pathname;
    const headers = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' };
    if (route.request().method() === 'OPTIONS') return route.fulfill({ headers });
    if (path === '/api/vehicles' && route.request().method() === 'POST') {
      input = route.request().postDataJSON();
      return route.fulfill({ headers, status: 201, json: { ...input, id: 'probe', is_active: false } });
    }
    const data = path === '/api/auth/me' ? { id: 'owner', email: 'qa@example.test', onboarding: acceptedOnboarding }
      : path.startsWith('/api/vehicle') ? { vehicles: [] } : { trips: [] };
    await route.fulfill({ headers, json: data });
  });
  await page.goto('/vehicles');
  await page.getByRole('button', { name: 'Thêm phương tiện' }).click();
  await page.getByLabel('Biển số').fill('99QA-0101');
  await page.getByLabel('Hãng/Dòng xe').fill('Yamaha Nouvo GP 2015');
  await page.getByRole('button', { name: 'Tra cứu theo dòng xe' }).click();
  await page.getByRole('button', { name: /Dùng thông số Yamaha Nouvo FI GP/ }).click();
  await expect(page.getByLabel('Mã kiểu loại')).toHaveValue('2XC1');
  await page.getByRole('button', { name: 'Lưu', exact: true }).click();
  await expect(page.getByRole('alert')).toContainText('ảnh xe trước khi lưu');
  expect(input).toBeUndefined();
  const image = await page.evaluate(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 100;
    canvas.height = 80;
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = '#102733';
    ctx.fillRect(0, 0, 120, 80);
    return canvas.toDataURL('image/jpeg').split(',')[1];
  });
  await page.locator('input[type=file]').setInputFiles({ name: 'vehicle.jpg', mimeType: 'image/jpeg', buffer: Buffer.from(image, 'base64') });
  await expect(page.getByRole('alert')).toContainText('Chưa tách được xe trong ảnh');
  await expect(page.getByRole('img', { name: 'Xem trước ảnh xe mới' })).toHaveCount(0);
  expect(input).toBeUndefined();

  const reference = process.env.NOVAWAY_FIXTURE_VEHICLE_PHOTO;
  if (!reference) return;
  await page.locator('input[type=file]').setInputFiles(reference);
  await expect(page.getByRole('img', { name: 'Xem trước ảnh xe mới' })).toBeVisible();
  await page.getByRole('button', { name: 'Lưu', exact: true }).click();
  await expect.poll(() => input?.road_profile).toMatchObject({ model_year: 2015, model_code: '2XC1', geometry_confirmed: false });
  expect(input?.vehicle_photo).toEqual(expect.stringMatching(/^data:image\/jpeg;base64,/));
});

