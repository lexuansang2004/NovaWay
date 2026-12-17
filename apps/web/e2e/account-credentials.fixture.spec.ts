import { expect, test, type Page } from '@playwright/test';
// Synthetic account/password strings only. No private credentials, camera, HERE or real backend.
const EMAIL = 'account.fixture@example.com', TOKEN = 'account-fixture-token';
const OLD = 'SyntheticOld2026!', NEXT = 'SyntheticNew2026!';
interface Options { protected?: boolean; result?: 'duplicate' | 'wrong' | 'lost' | 'unauthorized' | 'pending' }
async function fixture(page: Page, options: Options = {}) {
  const writes: { path: string; body: Record<string, unknown>; token?: string }[] = [];
  let release = () => {};
  await page.addInitScript(({ token, protectedMode }) => { if (protectedMode) sessionStorage.setItem('novaway_web_token', token); }, { token: TOKEN, protectedMode: !!options.protected });
  await page.route('**/api/**', async route => {
    const r = route.request(), path = new URL(r.url()).pathname;
    const headers = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };
    if (r.method() === 'OPTIONS') return route.fulfill({ headers, body: '' });
    const json = (body: unknown, status = 200) => route.fulfill({ headers, status, contentType: 'application/json', body: JSON.stringify(body) });
    if (path === '/api/auth/me') return json({ id: 'account-a', email: EMAIL });
    if (r.method() !== 'POST') return json({ error_code: 'UNEXPECTED_FIXTURE' }, 500);
    writes.push({ path, body: r.postDataJSON(), token: r.headers().authorization });
    if (options.result === 'pending') await new Promise<void>(r => { release = r; });
    if (options.result === 'lost') return route.abort();
    if (options.result === 'duplicate') return json({ error_code: 'EMAIL_ALREADY_EXISTS', message: 'Email đã được sử dụng.' }, 409);
    if (options.result === 'wrong') return json({ error_code: 'CURRENT_PASSWORD_INVALID', message: 'Mật khẩu hiện tại chưa đúng.' }, 403);
    if (options.result === 'unauthorized') return json({ error_code: 'UNAUTHORIZED', message: 'Cần đăng nhập lại.' }, 401);
    try {
      if (path === '/api/auth/register') return await json({ id: 'new-account', email: r.postDataJSON().email, created_at: '2026-11-03T00:00:00.000Z' }, 201);
      if (path === '/api/auth/password') return await route.fulfill({ status: 204, headers });
    } catch { return; }
    return json({ error_code: 'UNEXPECTED_FIXTURE' }, 500);
  });
  return { writes, release: () => release() };
}
const status = (page: Page) => page.getByRole('status', { name: 'Trạng thái tài khoản' });
async function fillRegister(page: Page) {
  await page.getByLabel('Email đăng nhập', { exact: true }).fill(EMAIL);
  await page.getByLabel('Mật khẩu', { exact: true }).fill(NEXT); await page.getByLabel('Xác nhận mật khẩu', { exact: true }).fill(NEXT);
}
async function fillChange(page: Page) {
  await page.getByLabel('Mật khẩu hiện tại', { exact: true }).fill(OLD);
  await page.getByLabel('Mật khẩu mới', { exact: true }).fill(NEXT); await page.getByLabel('Xác nhận mật khẩu mới', { exact: true }).fill(NEXT);
}
test.describe('AUTH-W01 account owner controls', () => {
  test('login links to registration without creating an account or opening camera', async ({ page }) => {
    const f = await fixture(page); await page.goto('/login'); await page.getByRole('link', { name: 'Tạo tài khoản riêng' }).click();
    await expect(page.getByRole('heading', { name: 'Tạo tài khoản NovaWay' })).toBeVisible(); expect(f.writes).toEqual([]);
    await expect(page.getByRole('button', { name: 'Tạo tài khoản', exact: true })).toBeDisabled(); await expect(page.locator('video')).toHaveCount(0);
  });
  test('register validates confirmation and actual UTF8 bytes before a POST', async ({ page }) => {
    const f = await fixture(page); await page.goto('/register'); await page.getByLabel('Mật khẩu', { exact: true }).fill('short');
    await page.getByLabel('Xác nhận mật khẩu', { exact: true }).fill('different'); await expect(page.getByText('Hai lần nhập mật khẩu chưa khớp.')).toBeVisible();
    const long = 'ấ'.repeat(25); await page.getByLabel('Mật khẩu', { exact: true }).fill(long); await page.getByLabel('Xác nhận mật khẩu', { exact: true }).fill(long);
    await expect(page.getByRole('button', { name: 'Tạo tài khoản', exact: true })).toBeDisabled(); expect(f.writes).toEqual([]);
  });
  test('register exact unauthenticated contract, then clears secrets and requires explicit login', async ({ page }) => {
    const f = await fixture(page); await page.goto('/register'); await fillRegister(page); await page.getByRole('button', { name: 'Tạo tài khoản', exact: true }).dblclick();
    await expect(status(page)).toContainText('Đã tạo tài khoản'); expect(f.writes).toEqual([{ path: '/api/auth/register', body: { email: EMAIL, password: NEXT }, token: undefined }]);
    await expect(page.locator('input[type=password]')).toHaveCount(0); expect(await page.evaluate(() => Object.keys(sessionStorage))).toEqual([]); expect(await page.evaluate(() => Object.keys(localStorage))).toEqual([]);
    await page.getByRole('link', { name: 'Về đăng nhập', exact: true }).click(); await expect(page.getByRole('button', { name: 'Đăng nhập', exact: true })).toBeEnabled();
  });
  test('duplicate email is explicit, clears passwords, preserves email and never retries', async ({ page }) => {
    const f = await fixture(page, { result: 'duplicate' }); await page.goto('/register'); await fillRegister(page); await page.getByRole('button', { name: 'Tạo tài khoản', exact: true }).click();
    await expect(status(page)).toHaveText('Email đã được sử dụng.'); await expect(page.getByLabel('Mật khẩu', { exact: true })).toHaveValue(''); await expect(page.getByLabel('Xác nhận mật khẩu', { exact: true })).toHaveValue('');
    await expect(page.getByLabel('Email đăng nhập', { exact: true })).toHaveValue(EMAIL); expect(f.writes).toHaveLength(1);
  });
  test('unknown registration locks retry and guides checking login', async ({ page }) => {
    const f = await fixture(page, { result: 'lost' }); await page.goto('/register'); await fillRegister(page); await page.getByRole('button', { name: 'Tạo tài khoản', exact: true }).click();
    await expect(status(page)).toContainText('Chưa xác nhận'); await expect(page.getByRole('button', { name: 'Tạo tài khoản', exact: true })).toBeDisabled(); await expect(page.getByLabel('Mật khẩu', { exact: true })).toHaveValue(''); expect(f.writes).toHaveLength(1);
  });
  test('registration pending exposes busy state and permits no duplicate submit', async ({ page }) => {
    const f = await fixture(page, { result: 'pending' }); await page.goto('/register'); await fillRegister(page); await page.getByRole('button', { name: 'Tạo tài khoản', exact: true }).click();
    await expect(page.getByRole('form', { name: 'Đăng ký tài khoản' })).toHaveAttribute('aria-busy', 'true'); await expect(page.getByLabel('Email đăng nhập', { exact: true })).toBeDisabled();
    expect(f.writes).toHaveLength(1); f.release(); await expect(status(page)).toContainText('Đã tạo tài khoản');
  });
  test('read-only profile links to the separate password page', async ({ page }) => {
    const f = await fixture(page, { protected: true }); await page.goto('/account/profile'); await expect(page.locator('main form')).toHaveCount(0);
    await page.getByRole('link', { name: 'Đổi mật khẩu', exact: true }).click(); await expect(page.getByRole('heading', { name: 'Đổi mật khẩu', exact: true })).toBeVisible(); expect(f.writes).toEqual([]);
  });
  test('new password differs and confirmation is required', async ({ page }) => {
    const f = await fixture(page, { protected: true }); await page.goto('/account/password'); await page.getByLabel('Mật khẩu hiện tại', { exact: true }).fill(OLD);
    await page.getByLabel('Mật khẩu mới', { exact: true }).fill(OLD); await page.getByLabel('Xác nhận mật khẩu mới', { exact: true }).fill(OLD);
    await expect(page.getByRole('button', { name: 'Đổi mật khẩu và đăng nhập lại' })).toBeDisabled(); expect(f.writes).toEqual([]);
  });
  test('successful204 clears the session and leaves login usable with a success message', async ({ page }) => {
    const f = await fixture(page, { protected: true }); await page.goto('/account/password'); await fillChange(page); await page.getByRole('button', { name: 'Đổi mật khẩu và đăng nhập lại' }).click();
    await expect(page).toHaveURL(/\/login$/); await expect(page.getByText('Đã đổi mật khẩu. Hãy đăng nhập bằng mật khẩu mới.', { exact: true })).toBeVisible();
    expect(await page.evaluate(() => sessionStorage.getItem('novaway_web_token'))).toBeNull();
    expect(f.writes).toEqual([{ path: '/api/auth/password', body: { current_password: OLD, new_password: NEXT }, token: `Bearer ${TOKEN}` }]);
  });
  test('wrong current password retains session, clears all secret fields, no automatic retry', async ({ page }) => {
    const f = await fixture(page, { protected: true, result: 'wrong' }); await page.goto('/account/password'); await fillChange(page); await page.getByRole('button', { name: 'Đổi mật khẩu và đăng nhập lại' }).click();
    await expect(status(page)).toHaveText('Mật khẩu hiện tại chưa đúng.'); for (const name of ['Mật khẩu hiện tại', 'Mật khẩu mới', 'Xác nhận mật khẩu mới']) await expect(page.getByLabel(name, { exact: true })).toHaveValue('');
    expect(await page.evaluate(() => sessionStorage.getItem('novaway_web_token'))).toBe(TOKEN); expect(f.writes).toHaveLength(1);
  });
  test('unknown password result does not claim failure or retry and allows explicit re-login', async ({ page }) => {
    const f = await fixture(page, { protected: true, result: 'lost' }); await page.goto('/account/password'); await fillChange(page); await page.getByRole('button', { name: 'Đổi mật khẩu và đăng nhập lại' }).click();
    await expect(status(page)).toContainText('Chưa xác nhận'); await expect(page.getByRole('button', { name: 'Đổi mật khẩu và đăng nhập lại' })).toBeDisabled();
    await page.getByRole('link', { name: 'Về đăng nhập', exact: true }).click(); await expect(page).toHaveURL(/\/login$/); expect(await page.evaluate(() => sessionStorage.getItem('novaway_web_token'))).toBeNull(); expect(f.writes).toHaveLength(1);
  });
  test('revoked401 goes to login without retrying a password request', async ({ page }) => {
    const f = await fixture(page, { protected: true, result: 'unauthorized' }); await page.goto('/account/password'); await fillChange(page); await page.getByRole('button', { name: 'Đổi mật khẩu và đăng nhập lại' }).click();
    await expect(page).toHaveURL(/\/login$/); expect(f.writes).toHaveLength(1); expect(await page.evaluate(() => sessionStorage.getItem('novaway_web_token'))).toBeNull();
  });
  test('late response after leaving the password page cannot redirect or clear the current session', async ({ page }) => {
    const f = await fixture(page, { protected: true, result: 'pending' }); await page.goto('/account/password'); await fillChange(page); await page.getByRole('button', { name: 'Đổi mật khẩu và đăng nhập lại' }).click();
    await expect.poll(() => f.writes.length).toBe(1); await page.getByRole('link', { name: 'Dashboard', exact: true }).click();
    // First establish that navigation committed; click() alone is not an unmount barrier.
    await expect(page.getByRole('heading', { name: 'Dashboard', exact: true })).toBeVisible(); f.release();
    await expect(page.getByRole('heading', { name: 'Dashboard', exact: true })).toBeVisible(); expect(await page.evaluate(() => sessionStorage.getItem('novaway_web_token'))).toBe(TOKEN); expect(f.writes).toHaveLength(1);
  });
  for (const width of [320, 390, 1280]) test(`credential form reflow/keyboard at${width}`, async ({ page }) => {
    await page.setViewportSize({ width, height: 720 }); const f = await fixture(page, { protected: true }); await page.goto('/account/password'); await fillChange(page); await page.addStyleTag({ content: 'html{font-size:32px}' });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
    await page.getByRole('button', { name: 'Đổi mật khẩu và đăng nhập lại' }).focus(); await page.keyboard.press('Enter'); await expect(page).toHaveURL(/\/login$/); expect(f.writes).toHaveLength(1);
  });
});
