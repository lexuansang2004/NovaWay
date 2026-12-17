import { acceptedOnboarding } from './accepted-onboarding';
import { expect, test, type Page, type Route } from '@playwright/test';

const header = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' };
const json = (route: Route, value: unknown) => route.fulfill({
  status: 200, headers: header, contentType: 'application/json', body: JSON.stringify(value),
});
async function account(page: Page) {
  await page.setViewportSize({ width: 375, height: 620 });
  await page.addInitScript(() => sessionStorage.setItem('novaway_web_token', 'ios-mobile-fixture-token'));
  await page.route('**/api/**', route => {
    const path = new URL(route.request().url()).pathname;
    if (route.request().method() === 'OPTIONS') return route.fulfill({ headers: header, body: '' });
    if (path.endsWith('/auth/me')) return json(route, { id: 'mobile-test-user', email: 'mobile-test@example.com', onboarding: acceptedOnboarding });
    if (path.endsWith('/vehicles')) return json(route, { vehicles: [{ id: 'vehicle-test', type: 'motorbike', license_plate: 'QA-NOVA-001', brand_model: 'Yamaha Nouvo', is_active: true }] });
    if (path.endsWith('/driver-identity/profile')) return json(route, { enabled: true, enrolled: true, expires_at: '2040-11-01T00:00:00Z' });
    if (path.endsWith('/presence-preference')) return json(route, { mode: 'automatic', visible: true });
    if (path.endsWith('/trips')) return json(route, { trips: [] });
    return json(route, {});
  });
}

test('iPhone keeps device permissions in privacy with an outlined button', async ({ page }) => {
  await account(page);
  await page.goto('/settings');
  await expect(page.getByRole('heading', { name: 'Cài đặt', exact: true })).toBeVisible();
  await expect(page.getByRole('link', { name: /Quyền thiết bị/ })).toHaveCount(0);
  await page.goto('/account/privacy');
  const link = page.getByRole('link', { name: 'Quyền thiết bị và chia sẻ GPS' });
  await expect(link).toBeVisible();
  const style = await link.evaluate(element => [getComputedStyle(element).borderTopStyle, element.getBoundingClientRect().height]);
  expect(style[0]).toBe('solid');
  expect(style[1] as number).toBeGreaterThanOrEqual(44);
  await link.click();
  await expect(page).toHaveURL(/\/setup\?privacy=1$/);
  await page.getByRole('button', { name: 'Để sau' }).click();
  await expect(page).toHaveURL(/\/account\/privacy$/);
});

test('iPhone offers two photo inputs and corrects model specifications automatically', async ({ page }) => {
  await account(page);
  await page.route('**/api/vehicles/identify', route => {
    if (route.request().method() === 'OPTIONS') return route.fulfill({ headers: header, body: '' });
    const model = String(route.request().postDataJSON().model);
    const lite = model.endsWith('Lite');
    const id = lite ? 'vinfast-evo-grand-lite' : 'vinfast-evo-grand';
    const label = lite ? 'VinFast Evo Grand Lite' : 'VinFast Evo Grand';
    return json(route, { identified: id, evidence: 'model-name', sourceStatus: 'manufacturer',
      matches: [{ id, label, type: 'motorbike', source: 'https://vinfastauto.com/', profile: {
        catalog_id: id, engine: lite ? '1.900 W' : '2.250 W', width_mm: 683, length_mm: 1856, height_mm: 1133,
      } }],
    });
  });
  await page.goto('/vehicles');
  await page.getByRole('button', { name: 'Thêm phương tiện', exact: true }).click();
  const [camera] = await Promise.all([page.waitForEvent('filechooser'), page.getByRole('button', { name: 'Chụp ảnh xe' }).click()]);
  expect(await camera.element().getAttribute('capture')).toBe('environment');
  const [library] = await Promise.all([page.waitForEvent('filechooser'), page.getByRole('button', { name: 'Chọn từ thư viện ảnh' }).click()]);
  expect(await library.element().getAttribute('capture')).toBeNull();
  await library.setFiles({ name: 'bad-photo.jpg', mimeType: 'image/jpeg', buffer: Buffer.from('not an image') });
  await expect(page.getByRole('alert')).toContainText('Không mở được ảnh');
  const name = page.getByRole('textbox', { name: 'Hãng/Dòng xe (tuỳ chọn)' });
  await name.fill('Evo Grand Lite');
  await expect(name).toHaveValue('VinFast Evo Grand Lite');
  await expect(page.getByRole('textbox', { name: 'Động cơ' })).toHaveValue('1.900 W');
  await name.fill('Evo Grand');
  await expect(name).toHaveValue('VinFast Evo Grand');
  await expect(page.getByRole('textbox', { name: 'Động cơ' })).toHaveValue('2.250 W');
  await expect(page.getByRole('checkbox', { name: /Đã đối chiếu kích thước/ })).not.toBeChecked();
});

test('iPhone enrollment shows the shared scan layout and can scroll to its controls', async ({ page }) => {
  await account(page);
  await page.goto('/account/driver');
  const scanner = page.getByTestId('driver-scan-preview');
  await expect(scanner).toBeVisible();
  await expect(scanner).toContainText('0/3');
  const box = await scanner.locator('video').locator('..').boundingBox();
  expect(box!.height).toBeLessThan(230);
  await page.getByRole('button', { name: 'Mở camera đăng ký' }).scrollIntoViewIfNeeded();
  await expect(page.getByRole('button', { name: 'Mở camera đăng ký' })).toBeInViewport();
  await expect(page.getByRole('button', { name: 'Mở camera đăng ký' })).toBeDisabled();
});

test('iPhone explains a mismatched photo and fills a model after a separate badge photo', async ({ page }) => {
  await account(page);
  await page.goto('/vehicles');
  await page.getByRole('button', { name: 'Thêm phương tiện', exact: true }).click();
  const catalogModule = await page.evaluate(() => performance.getEntriesByType('resource')
    .map(entry => entry.name).find(name => new URL(name).pathname.endsWith('/services/vehicleCatalog.ts')));
  expect(catalogModule).toBeDefined();
  await page.route('**/src/services/vehicleSegmentation.ts', route => route.fulfill({
    contentType: 'application/javascript', body: `
      import { VehiclePhotoError } from ${JSON.stringify(catalogModule)};
      export async function isolateVehiclePhoto(canvas, type) {
        if (type !== 'car') throw new VehiclePhotoError('type-mismatch', 'car');
        return canvas.toDataURL('image/jpeg');
      }`,
  }));
  let attempts = 0;
  const profile = { catalog_id: 'vinfast-vf3', length_mm: 3190, width_mm: 1679, height_mm: 1652,
    source_url: 'https://vinfastauto.com/vn_vi/dat-coc-xe-dien-vf3' };
  await page.route('**/api/vehicles/identify', route => {
    if (route.request().method() === 'OPTIONS') return route.fulfill({ headers: header, body: '' });
    expect(route.request().postDataJSON().type).toBe('car');
    expect(route.request().postDataJSON().vehicle_photo).toMatch(/^data:image\/jpeg;base64,/);
    if (++attempts === 1) return json(route, { matches: [], identified: null, evidence: 'none', sourceStatus: 'none' });
    return json(route, { identified: 'vinfast-vf3', evidence: 'photo-text', sourceStatus: 'catalog',
      matches: [{ id: 'vinfast-vf3', label: 'VinFast VF 3', type: 'car', profile }] });
  });
  const sample = await page.evaluate(() => {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 96;
    canvas.getContext('2d')?.fillRect(0, 0, 96, 96);
    return canvas.toDataURL('image/jpeg').split(',')[1];
  });
  const payload = { name: 'sample.jpg', mimeType: 'image/jpeg', buffer: Buffer.from(sample, 'base64') };
  await page.locator('input[type="file"]').nth(1).setInputFiles(payload);
  const dialog = page.getByRole('alertdialog', { name: 'Ảnh khác loại xe đã chọn' });
  await expect(dialog).toBeVisible();
  await expect(dialog).toContainText('Bạn đang chọn Xe máy, còn ảnh có vẻ là Ô tô.');
  await expect(page.getByRole('img', { name: 'Xem trước ảnh xe mới' })).toHaveCount(0);
  await dialog.getByRole('button', { name: 'Đổi sang Ô tô' }).click();
  await expect(dialog).not.toBeVisible();
  await expect(page.getByRole('combobox', { name: 'Loại xe' })).toHaveValue('car');
  const preview = page.getByRole('img', { name: 'Xem trước ảnh xe mới' });
  await expect(preview).toBeVisible();
  const previewSource = await preview.getAttribute('src');
  const button = page.getByRole('button', { name: 'Bổ sung ảnh tem hoặc tên xe' });
  const [detail] = await Promise.all([page.waitForEvent('filechooser'), button.click()]);
  await detail.setFiles(payload);
  await expect(page.getByRole('textbox', { name: 'Hãng/Dòng xe (tuỳ chọn)' })).toHaveValue('VinFast VF 3');
  await expect(page.getByRole('spinbutton', { name: 'Dài (mm)' })).toHaveValue('3190');
  await expect(preview).toHaveAttribute('src', previewSource!);
  await expect(page.getByRole('checkbox', { name: /Đã đối chiếu kích thước/ })).not.toBeChecked();
});

test('iPhone asks for the vehicle edition before applying manufacturer specifications', async ({ page }) => {
  await account(page);
  const model = 'Honda Air Blade 125 phiên bản Tiêu Chuẩn';
  const id = 'oem-honda-air-blade-160125-93';
  const source = 'https://www.honda.com.vn/xe-may/san-pham/air-blade-160125?category=2&version=93';
  await page.route('**/api/vehicles/identify', route => {
    if (route.request().method() === 'OPTIONS') return route.fulfill({ headers: header, body: '' });
    const selected = route.request().postDataJSON().candidate_id;
    const base = { id, label: model, type: 'motorbike', source, profile: {} };
    if (selected) expect(selected).toBe(id);
    return json(route, { identified: selected ? id : null, evidence: 'model-name', sourceStatus: 'manufacturer',
      matches: selected ? [{ ...base, profile: { catalog_id: id, length_mm: 1884, width_mm: 687, height_mm: 1085, source_url: source } }] :
        [base, { ...base, id: 'oem-honda-air-blade-160125-87', label: 'Honda Air Blade 160 phiên bản Tiêu Chuẩn' }] });
  });
  await page.goto('/vehicles');
  await page.getByRole('button', { name: 'Thêm phương tiện', exact: true }).click();
  await page.getByRole('textbox', { name: 'Hãng/Dòng xe (tuỳ chọn)' }).fill('Air Blade');
  const length = page.getByRole('spinbutton', { name: 'Dài (mm)' });
  const suggestion = page.getByRole('button', { name: 'Xác nhận ' + model });
  await expect(suggestion).toBeVisible();
  await expect(length).toHaveValue('');
  await suggestion.click();
  await expect(length).toHaveValue('1884');
  await expect(page.getByRole('link', { name: /Nguồn nhà sản xuất/ })).toHaveAttribute('href', source);
  await expect(page.getByRole('checkbox', { name: /Đã đối chiếu kích thước/ })).not.toBeChecked();
});

test('iPhone Face ID reply fills credentials and only a successful sign-in saves them', async ({ page }) => {
  const email = 'saved-user@example.test', password = 'synthetic-fixture-password';
  const user = { id: 'saved-user', email, onboarding: { onboarding_seen_at: null, terms_version: null, terms_accepted_at: null } };
  await page.addInitScript(({ email, password }) => {
    let reads = 0;
    const actions: string[] = [];
    Object.defineProperty(window, '__rememberActions', { value: actions });
    Object.defineProperty(window, 'webkit', { value: { messageHandlers: { novaWaySignIn: {
      postMessage: async ({ action }: { action: string }) => {
        actions.push(action);
        if (action === 'read') return ++reads === 1 ? {} : { email, password };
        if (action === 'save') return { saved: true };
        return { available: true, email };
      },
    } } } });
  }, { email, password });
  let requests = 0;
  await page.route('**/api/**', async route => {
    const pathname = new URL(route.request().url()).pathname;
    if (route.request().method() === 'OPTIONS') return route.fulfill({ headers: header, body: '' });
    if (pathname.endsWith('/auth/login')) {
      expect(route.request().postDataJSON()).toEqual({ email, password });
      requests++;
      if (requests === 1) return route.fulfill({ status: 401, headers: header, json: { message: 'Sai thông tin đăng nhập' } });
      return json(route, { access_token: 'synthetic-token', user });
    }
    if (pathname.endsWith('/auth/me')) return json(route, user);
    return json(route, {});
  });
  const actions = () => page.evaluate(() => (window as unknown as { __rememberActions: string[] }).__rememberActions);
  await page.goto('/login');
  const saved = page.getByRole('button', { name: /Dùng Face ID/ });
  const field = page.getByLabel('Mật khẩu', { exact: true });
  await saved.click();
  await expect(page.getByRole('status')).toContainText('Chưa mở khóa được');
  await expect(field).toHaveValue('');
  await saved.click();
  await expect(field).toHaveValue(password);
  expect(requests).toBe(0);
  await page.getByRole('checkbox', { name: /Ghi nhớ tài khoản/ }).check();
  await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click();
  await expect.poll(() => requests).toBe(1);
  expect(await actions()).not.toContain('save');
  await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click();
  await expect(page).toHaveURL(/\/setup\?welcome=1$/);
  expect((await actions()).filter(action => action !== 'status')).toEqual(['read', 'read', 'save']);
});
