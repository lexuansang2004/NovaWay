import { expect, test, type Page } from '@playwright/test';
import { finishInitialSetup } from './journey-setup-helpers';

const A = { id: '00000000-0000-4000-8000-000000000aa1', email: 'personal.a@example.com' };
const B = { id: '00000000-0000-4000-8000-000000000bb2', email: 'personal.b@example.com' };
const TOKEN = 'personal-fixture-a';
const CORS = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' };
const example = { full_name: 'Hồ sơ minh họa QA', birth_date: '2000-02-29', gender: 'unspecified',
  nationality: null, phone: '0900000123', residence: null, identity_number: '000000000123',
  identity_issued_on: null, identity_expires_on: null, identity_issued_by: null,
  license_class: null, license_number: null, license_expires_on: null };
type Data = typeof example;
type Row = { revision: number; profile: Data | null; verification_status: string; updated_at: string | null };
async function setup(page: Page, profile: Data | null = null) {
  const control = { mode: 'ok', writes: 0, reads: 0, release: () => {} };
  const rows: Record<string, Row> = { [TOKEN]: { revision: profile ? 1 : 0, profile, verification_status: profile ? 'self_declared' : 'not_submitted', updated_at: null },
    'personal-fixture-b': { revision: 0, profile: null, verification_status: 'not_submitted', updated_at: null } };
  await page.addInitScript(() => {
    if (!sessionStorage.getItem('__personal_seed')) { sessionStorage.setItem('__personal_seed', '1'); sessionStorage.setItem('novaway_web_token', 'personal-fixture-a'); }
    const scope = window as unknown as { __profileSensitiveCalls: string[] }; scope.__profileSensitiveCalls = [];
    if (navigator.mediaDevices) navigator.mediaDevices.getUserMedia = async () => { scope.__profileSensitiveCalls.push('camera'); throw Error('Unexpected camera'); };
    if (navigator.geolocation) {
      navigator.geolocation.getCurrentPosition = () => { scope.__profileSensitiveCalls.push('location'); };
      navigator.geolocation.watchPosition = () => { scope.__profileSensitiveCalls.push('location'); return 1; };
    }
  });
  await page.route('**/api/**', async route => {
    const r = route.request(), url = new URL(r.url()), token = r.headers().authorization?.replace('Bearer ', '') ?? '';
    const json = (status: number, data: unknown) => route.fulfill({ status, headers: CORS, contentType: 'application/json', body: JSON.stringify(data) });
    if (r.method() === 'OPTIONS') return route.fulfill({ status: 200, headers: CORS, body: '' });
    if (url.pathname === '/api/auth/me') return json(200, token === 'personal-fixture-b' ? B : A);
    if (url.pathname === '/api/auth/login') return json(200, { access_token: 'personal-fixture-b', user: B });
    if (url.pathname !== '/api/account/profile') return json(500, { error_code: 'UNEXPECTED', message: 'Unexpected API' });
    const row = rows[token];
    if (r.method() === 'GET') {
      control.reads++;
      if (control.mode === 'get-error') return json(503, { error_code: 'PROFILE_UNAVAILABLE', message: 'Hồ sơ chưa sẵn sàng.' });
      if (control.mode === 'get-hold') { await new Promise<void>(resolve => { control.release = resolve; }); }
      if (control.mode === 'get-401') return json(401, { error_code: 'UNAUTHORIZED', message: 'Phiên không sẵn sàng.' });
      return json(200, row);
    }
    control.writes++;
    const payload = r.postDataJSON() as { expected_revision: number; consent?: boolean; profile?: Data };
    if (control.mode === 'put-conflict' || (r.method() === 'PUT' && payload.expected_revision !== row.revision)) return json(409, { error_code: 'PROFILE_REVISION_CONFLICT', message: 'Hồ sơ đã thay đổi ở nơi khác.' });
    if (control.mode === 'put-error') return json(400, { error_code: 'VALIDATION_ERROR', message: 'Thông tin hồ sơ chưa hợp lệ.' });
    if (r.method() === 'PUT') {
      if (control.mode !== 'abort-before') Object.assign(row, { revision: row.revision + 1, profile: payload.profile, verification_status: 'self_declared', updated_at: '2026-11-12T00:00:00Z' });
      if (control.mode === 'abort-after' || control.mode === 'abort-before') return route.abort('failed');
      if (control.mode === 'put-hold') await new Promise<void>(resolve => { control.release = resolve; });
      return json(200, row);
    }
    expect(url.searchParams.get('revision')).toBe(String(row.revision));
    Object.assign(row, { revision: row.revision + 1, profile: null, verification_status: 'not_submitted', updated_at: null });
    return route.fulfill({ status: 204, headers: CORS });
  });
  return { control, rows };
}
const main = (p: Page) => p.getByRole('main');
const field = (p: Page, key: string) => p.locator('#profile-' + key);
async function pickDate(page: Page, key: string, iso: string) {
  await field(page, key).click();
  const dialog = page.getByRole('dialog');
  const year = Number(iso.slice(0, 4));
  const currentYear = Number(await dialog.getByRole('button', { name: /^Chọn năm,/ }).innerText());
  await dialog.getByRole('button', { name: /^Chọn năm,/ }).click();
  for (let n = 0; n < 20 && !await dialog.getByRole('button', { name: String(year), exact: true }).count(); n++) {
    await dialog.getByRole('button', { name: year < currentYear ? 'Nhóm năm trước' : 'Nhóm năm sau', exact: true }).click();
  }
  await dialog.getByRole('button', { name: String(year), exact: true }).click();
  await dialog.getByRole('combobox', { name: 'Tháng', exact: true }).selectOption(String(Number(iso.slice(5, 7))));
  const label = new Intl.DateTimeFormat('vi-VN', { dateStyle: 'full', timeZone: 'UTC' }).format(new Date(iso + 'T12:00:00Z'));
  await dialog.getByRole('button', { name: label, exact: true }).click();
  await expect(dialog).toHaveCount(0);
}
async function open(page: Page) { await page.goto('/account/profile'); await expect(main(page).getByRole('button', { name: /Bổ sung thông tin|Chỉnh sửa hồ sơ/ })).toBeVisible(); }
async function begin(page: Page) {
  await main(page).getByRole('button', { name: /Bổ sung thông tin|Chỉnh sửa hồ sơ/ }).click();
  await field(page, 'full_name').fill(example.full_name); await pickDate(page, 'birth_date', example.birth_date); await field(page, 'phone').fill(example.phone);
}
async function review(page: Page) {
  await main(page).getByRole('button', { name: 'Tiếp tục', exact: true }).click();
  await field(page, 'identity_number').fill(example.identity_number);
  await main(page).getByRole('button', { name: 'Tiếp tục', exact: true }).click();
  await expect(main(page).getByRole('heading', { name: 'Kiểm tra trước khi lưu' })).toBeVisible();
}
async function accept(page: Page) { await main(page).getByRole('checkbox').check(); }

test('AC-PERSONAL-01/02: three steps, back preserves values, explicit consent, save and reload', async ({ page }) => {
  const { control, rows } = await setup(page); await open(page); await begin(page);
  await main(page).getByRole('button', { name: 'Tiếp tục', exact: true }).click();
  await main(page).getByRole('button', { name: 'Quay lại', exact: true }).click();
  await expect(field(page, 'full_name')).toHaveValue(example.full_name);
  await review(page); await expect(main(page).getByRole('button', { name: 'Lưu hồ sơ', exact: true })).toBeDisabled();
  expect(control.writes).toBe(0); await accept(page); await main(page).getByRole('button', { name: 'Lưu hồ sơ', exact: true }).click();
  await expect(main(page).getByText('Đã lưu thông tin hồ sơ tự khai.', { exact: true })).toBeVisible();
  expect(rows[TOKEN].profile).toEqual(example); expect(control.writes).toBe(1);
  await page.reload(); await expect(main(page).getByText(example.full_name, { exact: true })).toBeVisible();
  await expect(main(page).getByText('Thông tin tự khai · Chưa đối chiếu', { exact: true })).toBeVisible();
  await page.getByText('Giấy tờ đã khai báo', { exact: true }).click();
  await expect(main(page).getByText(example.identity_number, { exact: true })).toHaveCount(0);
  await main(page).getByRole('button', { name: 'Hiện số giấy tờ của tôi' }).click();
  await expect(main(page).getByText(example.identity_number, { exact: true })).toBeVisible();
});
test('AC-PERSONAL-03: invalid name and ID stay on their step and focus the error', async ({ page }) => {
  await setup(page); await open(page); await main(page).getByRole('button', { name: 'Bổ sung thông tin' }).click();
  await main(page).getByRole('button', { name: 'Tiếp tục', exact: true }).click(); await expect(field(page, 'full_name')).toBeFocused();
  await field(page, 'full_name').fill(example.full_name); await main(page).getByRole('button', { name: 'Tiếp tục', exact: true }).click();
  await field(page, 'identity_number').fill('123'); await main(page).getByRole('button', { name: 'Tiếp tục', exact: true }).click();
  await expect(field(page, 'identity_number')).toBeFocused(); await expect(page.getByText('Nhập đủ 12 chữ số hoặc để trống.')).toBeVisible();
});
test('AC-PERSONAL-04: cancel does not store a draft or call capture/location', async ({ page }) => {
  const { control } = await setup(page); await open(page); await begin(page);
  await main(page).getByRole('button', { name: 'Hủy chỉnh sửa' }).click();
  expect(control.writes).toBe(0);
  expect(await page.evaluate(() => JSON.stringify({ ...localStorage, ...sessionStorage }))).not.toContain(example.full_name);
  expect(await page.evaluate(() => (window as unknown as { __profileSensitiveCalls: string[] }).__profileSensitiveCalls)).toEqual([]);
  await main(page).getByRole('button', { name: 'Bổ sung thông tin' }).click(); await expect(field(page, 'full_name')).toHaveValue('');
});
test('AC-PERSONAL-06: initial read error cannot become an empty editable profile; retry recovers', async ({ page }) => {
  const { control } = await setup(page); control.mode = 'get-error'; await page.goto('/account/profile');
  await expect(main(page).getByRole('alert')).toBeVisible(); await expect(main(page).getByRole('button', { name: 'Bổ sung thông tin' })).toHaveCount(0);
  control.mode = 'ok'; await main(page).getByRole('button', { name: 'Thử tải hồ sơ lại' }).click(); await expect(main(page).getByRole('button', { name: 'Bổ sung thông tin' })).toBeVisible();
});
test('AC-PERSONAL-06: read timeout retains session and never invents a blank revision', async ({ page }) => {
  await page.clock.install(); const { control } = await setup(page); control.mode = 'get-hold'; await page.goto('/account/profile');
  await expect(main(page).getByText('Đang tải hồ sơ…', { exact: true })).toBeVisible(); await page.clock.fastForward(15_001);
  await expect(main(page).getByRole('alert')).toBeVisible(); await expect(main(page).getByRole('button', { name: 'Bổ sung thông tin' })).toHaveCount(0);
  expect(await page.evaluate(() => sessionStorage.getItem('novaway_web_token'))).toBe(TOKEN);
  control.mode = 'ok'; control.release();
});
for (const mode of ['put-error', 'put-conflict']) test('AC-PERSONAL-05/06: ' + mode + ' preserves the draft and never reports success', async ({ page }) => {
  const { control } = await setup(page); await open(page); await begin(page); await review(page); await accept(page); control.mode = mode;
  await main(page).getByRole('button', { name: 'Lưu hồ sơ', exact: true }).click(); await expect(main(page).getByRole('alert')).toBeVisible();
  await expect(main(page).getByText('Đã lưu thông tin hồ sơ tự khai.', { exact: true })).toHaveCount(0);
  if (mode === 'put-conflict') {
    await expect(main(page).getByRole('button', { name: 'Lưu hồ sơ', exact: true })).toBeDisabled();
    control.mode = 'ok'; await main(page).getByRole('button', { name: 'Tải bản mới và bỏ bản nháp' }).click(); await expect(main(page).getByRole('button', { name: 'Bổ sung thông tin' })).toBeVisible();
  } else { await main(page).getByRole('button', { name: 'Quay lại', exact: true }).click(); await expect(field(page, 'identity_number')).toHaveValue(example.identity_number); }
});
for (const mode of ['abort-after', 'abort-before']) test('AC-PERSONAL-06: reconcile ' + mode + ' without sending a second write', async ({ page }) => {
  const { control } = await setup(page); await open(page); await begin(page); await review(page); await accept(page); control.mode = mode;
  await main(page).getByRole('button', { name: 'Lưu hồ sơ', exact: true }).click(); await expect(main(page).getByRole('button', { name: 'Kiểm tra kết quả' })).toBeVisible();
  await expect(main(page).getByRole('button', { name: 'Lưu hồ sơ', exact: true })).toBeDisabled(); control.mode = 'ok';
  await main(page).getByRole('button', { name: 'Kiểm tra kết quả' }).click();
  if (mode === 'abort-after') await expect(main(page).getByText('Đã đối chiếu: máy chủ đã lưu hồ sơ.', { exact: true })).toBeVisible();
  else await expect(main(page).getByRole('button', { name: 'Tải bản mới và bỏ bản nháp' })).toBeVisible();
  expect(control.writes).toBe(1);
});
test('AC-PERSONAL-06: repeated clicks send one in-flight write', async ({ page }) => {
  const { control } = await setup(page); await open(page); await begin(page); await review(page); await accept(page); control.mode = 'put-hold';
  await main(page).getByRole('button', { name: 'Lưu hồ sơ', exact: true }).evaluate(el => { (el as HTMLButtonElement).click(); (el as HTMLButtonElement).click(); });
  await expect.poll(() => control.writes).toBe(1); await expect(main(page).getByRole('button', { name: 'Đang lưu…' })).toBeDisabled();
  control.release(); await expect(main(page).getByText('Đã lưu thông tin hồ sơ tự khai.', { exact: true })).toBeVisible(); expect(control.writes).toBe(1);
});
test('AC-PERSONAL-07: deletion is explicit and keeps the session', async ({ page }) => {
  const { control, rows } = await setup(page, example); await open(page);
  await main(page).getByRole('button', { name: 'Xóa thông tin hồ sơ', exact: true }).click(); expect(control.writes).toBe(0);
  await main(page).getByRole('button', { name: 'Giữ hồ sơ' }).click(); await expect(main(page).getByText(example.full_name, { exact: true })).toBeVisible();
  await main(page).getByRole('button', { name: 'Xóa thông tin hồ sơ', exact: true }).click();
  await main(page).getByRole('button', { name: 'Xác nhận xóa hồ sơ', exact: true }).click();
  await expect(main(page).getByRole('button', { name: 'Bổ sung thông tin' })).toBeVisible(); expect(rows[TOKEN].profile).toBeNull(); expect(rows[TOKEN].revision).toBe(2);
  expect(await page.evaluate(() => sessionStorage.getItem('novaway_web_token'))).toBe(TOKEN);
});
test('AC-PERSONAL-03: expired declared documents show a warning, not verified identity', async ({ page }) => {
  await setup(page, { ...example, identity_expires_on: '2020-01-01' } as Data); await open(page);
  await expect(main(page).getByText(/Có ngày hết hạn giấy tờ đã qua/)).toBeVisible();
  await expect(main(page).getByText('Thông tin tự khai · Chưa đối chiếu', { exact: true })).toBeVisible();
});
for (const width of [320, 390, 768, 1280]) test('AC-PERSONAL-02: wizard reflows at ' + width + ' including enlarged text', async ({ page }) => {
  await page.setViewportSize({ width, height: 844 }); await setup(page); await open(page); await begin(page);
  if (width === 320 || width === 1280) await page.addStyleTag({ content: 'html {font-size:32px!important}' });
  for (let step = 0; step < 3; step++) {
    const geometry = await page.evaluate(() => ({ viewport: innerWidth, doc: document.documentElement.scrollWidth, main: document.querySelector('main')!.scrollWidth, box: document.querySelector('main')!.clientWidth }));
    expect(geometry.doc).toBeLessThanOrEqual(geometry.viewport + 1); expect(geometry.main).toBeLessThanOrEqual(geometry.box + 1);
    if (step === 2) break;
    await main(page).getByRole('button', { name: 'Tiếp tục', exact: true }).click();
    if (step === 0) await field(page, 'identity_number').fill(example.identity_number);
  }
});

test('AC-PERSONAL-06: mutation timeout requires reconciliation and never automatically retries', async ({ page }) => {
  await page.clock.install(); const { control } = await setup(page); await open(page); await begin(page); await review(page); await accept(page);
  control.mode = 'put-hold'; await main(page).getByRole('button', { name: 'Lưu hồ sơ', exact: true }).click();
  await expect.poll(() => control.writes).toBe(1); await page.clock.fastForward(25_001);
  await expect(main(page).getByRole('button', { name: 'Kiểm tra kết quả' })).toBeVisible();
  control.mode = 'ok'; control.release(); await main(page).getByRole('button', { name: 'Kiểm tra kết quả' }).click();
  await expect(main(page).getByText('Đã đối chiếu: máy chủ đã lưu hồ sơ.', { exact: true })).toBeVisible();
  expect(control.writes).toBe(1);
});
test('AC-PERSONAL-06: profile 401 does not clear or overwrite the session', async ({ page }) => {
  const { control } = await setup(page); control.mode = 'get-401'; await page.goto('/account/profile');
  await expect(main(page).getByRole('alert')).toBeVisible();
  expect(await page.evaluate(() => sessionStorage.getItem('novaway_web_token'))).toBe(TOKEN);
});
test('AC-PERSONAL-06: late account A response ignoring abort cannot populate account B', async ({ page }) => {
  await setup(page);
  await page.addInitScript(() => {
    const original = window.fetch.bind(window);
    const scope = window as unknown as { __releaseOldProfile: (() => void)[] }; scope.__releaseOldProfile = [];
    window.fetch = (input, options) => {
      if (String(input).endsWith('/account/profile') && (options?.headers as Record<string, string>)?.Authorization === 'Bearer personal-fixture-a') {
        return new Promise<Response>(resolve => scope.__releaseOldProfile.push(() => resolve(new Response(JSON.stringify({
          revision: 1, profile: { full_name: 'Old account A private declaration' }, verification_status: 'self_declared', updated_at: null,
        }), { status: 200, headers: { 'Content-Type': 'application/json' } }))));
      }
      return original(input, options);
    };
  });
  await page.goto('/account/profile'); await expect(main(page).getByText('Đang tải hồ sơ…', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Tài khoản: ' + A.email }).click(); await page.getByRole('menuitem', { name: 'Đăng xuất' }).click();
  await page.getByLabel('Email').fill(B.email); await page.getByLabel('Mật khẩu').fill('synthetic-password');
  await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click(); await finishInitialSetup(page);
  await page.getByRole('button', { name: 'Tài khoản: ' + B.email }).click(); await page.getByRole('menuitem', { name: 'Hồ sơ cá nhân' }).click();
  await expect(main(page).getByRole('button', { name: 'Bổ sung thông tin' })).toBeVisible();
  await page.evaluate(() => (window as unknown as { __releaseOldProfile: (() => void)[] }).__releaseOldProfile.forEach(resolve => resolve()));
  await expect(main(page).getByText('Old account A private declaration', { exact: true })).toHaveCount(0);
  await expect(main(page).getByText(B.email, { exact: true })).toBeVisible();
  await main(page).getByRole('button', { name: 'Bổ sung thông tin' }).click(); await expect(field(page, 'full_name')).toHaveValue('');
});

test('AC-PUI-01/02: all four calendars preserve ISO dates, leap days and expiry validation', async ({ page }) => {
  const { rows, control } = await setup(page); await open(page); await begin(page);
  await expect(field(page, 'birth_date')).toHaveText('29/02/2000');
  await main(page).getByRole('button', { name: 'Tiếp tục', exact: true }).click();
  await pickDate(page, 'identity_issued_on', '2024-02-29');
  await pickDate(page, 'identity_expires_on', '2023-02-28');
  await main(page).getByRole('button', { name: 'Tiếp tục', exact: true }).click();
  await expect(page.getByText('Ngày hết hạn không được trước ngày cấp.', { exact: true })).toBeVisible();
  await expect(field(page, 'identity_expires_on')).toBeFocused();
  await pickDate(page, 'identity_expires_on', '2028-02-29');
  await pickDate(page, 'license_expires_on', '2030-10-05');
  await main(page).getByRole('button', { name: 'Tiếp tục', exact: true }).click();
  await expect(main(page).getByText('29/02/2024', { exact: true })).toBeVisible();
  await expect(main(page).getByText('29/02/2028', { exact: true })).toBeVisible();
  await accept(page); await main(page).getByRole('button', { name: 'Lưu hồ sơ', exact: true }).click();
  await expect(main(page).getByText('Đã lưu thông tin hồ sơ tự khai.', { exact: true })).toBeVisible();
  expect(rows[TOKEN].profile).toMatchObject({ birth_date: '2000-02-29', identity_issued_on: '2024-02-29', identity_expires_on: '2028-02-29', license_expires_on: '2030-10-05' });
  expect(control.writes).toBe(1);
});

test('AC-PUI-03: keyboard crosses month/year boundaries and Escape restores the original date and focus', async ({ page }) => {
  const { control } = await setup(page, example); await open(page);
  await main(page).getByRole('button', { name: 'Chỉnh sửa hồ sơ' }).click();
  const trigger = field(page, 'birth_date'); await trigger.focus(); await page.keyboard.press('Enter');
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByRole('button', { name: /29 tháng 2, 2000/ })).toBeFocused();
  await page.keyboard.press('ArrowRight'); await expect(dialog.getByRole('button', { name: /, 1 tháng 3, 2000$/ })).toBeFocused();
  await page.keyboard.press('Shift+PageDown'); await expect(dialog.getByRole('button', { name: /, 1 tháng 3, 2001$/ })).toBeFocused();
  await page.keyboard.press('PageUp'); await expect(dialog.getByRole('button', { name: /, 1 tháng 2, 2001$/ })).toBeFocused();
  await page.keyboard.press('Home'); await expect(dialog.getByRole('button', { name: /29 tháng 1, 2001/ })).toBeFocused();
  await page.keyboard.press('End'); await expect(dialog.getByRole('button', { name: /, 4 tháng 2, 2001$/ })).toBeFocused();
  await page.keyboard.press('Escape'); await expect(dialog).toHaveCount(0); await expect(trigger).toBeFocused();
  await expect(trigger).toHaveText('29/02/2000'); expect(control.writes).toBe(0);
  await page.keyboard.press('Space'); await page.keyboard.press('ArrowRight'); await page.keyboard.press('Enter');
  await expect(trigger).toHaveText('01/03/2000'); await expect(trigger).toBeFocused(); expect(control.writes).toBe(0);
  await trigger.click(); await page.mouse.click(4, 4);
  await expect(dialog).toHaveCount(0); await expect(trigger).toHaveText('01/03/2000'); await expect(trigger).toBeFocused();
});

test('AC-PUI-02: past dates, today, empty dates and upper boundary behave without auto-saving', async ({ page }) => {
  await page.clock.install({ time: new Date('2026-11-12T12:00:00Z') });
  const { control } = await setup(page); await open(page);
  await main(page).getByRole('button', { name: 'Bổ sung thông tin' }).click();
  await field(page, 'birth_date').click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByRole('button', { name: 'Tháng sau', exact: true })).toBeDisabled();
  await expect(dialog.getByRole('button', { name: /13 tháng 11, 2026/ })).toBeDisabled();
  await dialog.getByRole('button', { name: 'Hôm nay', exact: true }).click();
  await expect(field(page, 'birth_date')).toHaveText('12/11/2026');
  await field(page, 'birth_date').click(); await dialog.getByRole('button', { name: 'Bỏ chọn ngày', exact: true }).click();
  await expect(field(page, 'birth_date')).toHaveText('Chọn ngày');
  await pickDate(page, 'birth_date', '1900-01-01');
  await field(page, 'birth_date').click(); await page.keyboard.press('ArrowLeft');
  await expect(dialog.getByRole('button', { name: /, 1 tháng 1, 1900$/ })).toBeFocused();
  await expect(dialog.getByRole('button', { name: 'Tháng trước', exact: true })).toBeDisabled();
  await page.keyboard.press('Escape'); expect(control.writes).toBe(0);
});

for (const width of [320, 390, 1280]) test('AC-PUI-03/04: calendar and action cards reflow at ' + width + ' with enlarged text', async ({ page }) => {
  await page.setViewportSize({ width, height: 844 }); await setup(page); await open(page);
  const actions = page.getByRole('group', { name: 'Thao tác tài khoản' });
  for (const [name, href] of [['Nhận diện tài xế', '/account/driver'], ['Đổi mật khẩu', '/account/password']]) {
    const link = actions.getByRole('link', { name, exact: true });
    await expect(link).toHaveAttribute('href', href);
    expect(await link.evaluate(el => getComputedStyle(el).textDecorationLine)).toBe('none');
    expect((await link.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    await link.focus(); await expect(link).toBeFocused();
  }
  await main(page).getByRole('button', { name: 'Bổ sung thông tin' }).click();
  await page.addStyleTag({ content: 'html {font-size:32px!important}' });
  await field(page, 'birth_date').click(); const dialog = page.getByRole('dialog');
  const verify = async () => {
    const box = (await dialog.boundingBox())!; expect(box.x).toBeGreaterThanOrEqual(0); expect(box.x + box.width).toBeLessThanOrEqual(width + 1);
    expect(box.y).toBeGreaterThanOrEqual(0); expect(box.y + box.height).toBeLessThanOrEqual(844 + 1);
    expect(await dialog.evaluate(el => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
  };
  await verify(); await dialog.getByRole('button', { name: /^Chọn năm,/ }).click(); await verify();
  await dialog.getByRole('button', { name: 'Về lịch tháng' }).click(); await page.keyboard.press('Escape');
  await expect(field(page, 'birth_date')).toBeFocused();
});

test('AC-PUI-05: calendar browsing stays local and cancelling keeps the saved profile untouched', async ({ page }) => {
  const { control, rows } = await setup(page, example); await open(page);
  const before = structuredClone(rows[TOKEN]), reads = control.reads;
  const external: string[] = []; page.on('request', r => { if (new URL(r.url()).origin !== new URL(page.url()).origin) external.push(r.url()); });
  await main(page).getByRole('button', { name: 'Chỉnh sửa hồ sơ' }).click();
  await pickDate(page, 'birth_date', '1999-05-15');
  await main(page).getByRole('button', { name: 'Hủy chỉnh sửa', exact: true }).click();
  expect(rows[TOKEN]).toEqual(before); expect(control.writes).toBe(0); expect(control.reads).toBe(reads); expect(external).toEqual([]);
  const stored = await page.evaluate(() => JSON.stringify({ ...localStorage, ...sessionStorage }));
  expect(stored).not.toContain(example.full_name); expect(stored).not.toContain(example.identity_number); expect(stored).not.toContain('1999-05-15');
  expect(await page.evaluate(() => (window as unknown as { __profileSensitiveCalls: string[] }).__profileSensitiveCalls)).toEqual([]);
});
