import { expect, test } from '@playwright/test';
import { fixture, search, sample } from './navigation-fixture';
test.describe('NAV-W01 synthetic navigation', () => {
  test('unavailable Vietnamese instructions explain the cause without retrying or starting guidance', async ({ page }) => {
    const f = await fixture(page, { failure: 503, errorCode: 'NAV_INSTRUCTIONS_UNAVAILABLE' }); await search(page);
    await expect(page.getByRole('alert')).toHaveText('Chưa nhận được chỉ dẫn tiếng Việt cho tuyến này. Vui lòng thử lại sau.');
    await expect(page.getByRole('button', { name: 'Bắt đầu chỉ dẫn', exact: true })).toHaveCount(0);
    await page.clock.install(); await page.clock.fastForward(30000);
    expect(f.requests).toHaveLength(2); expect(f.requests.every(r => r.path.startsWith('/api/navigation/'))).toBe(true);
    await page.getByRole('button', { name: 'Đóng chỉ đường', exact: true }).click();
    await expect(page.getByRole('button', { name: 'Kết thúc chuyến đi', exact: true })).toBeVisible(); expect(f.errors).toEqual([]);
  });
  test('submits one contextual place lookup and lets the user choose the result', async ({ page }) => {
    const f = await fixture(page); await page.getByRole('button', { name: 'Đi đến đâu?', exact: true }).click();
    await expect(page.getByText('Tìm tên địa điểm và địa chỉ quanh vị trí thiết bị gần nhất.', { exact: true })).toBeVisible();
    await page.getByLabel('Địa điểm hoặc địa chỉ ở Việt Nam', { exact: true }).fill('Trường mẫu'); expect(f.requests).toHaveLength(0);
    await page.getByRole('button', { name: 'Tìm điểm đến', exact: true }).click();
    await expect(page.getByRole('button', { name: 'Địa điểm công cộng mẫu', exact: true })).toBeVisible(); expect(f.requests).toHaveLength(1);
    expect(f.requests[0].body.at).toEqual({ lat: 10.77, lng: 106.7 }); await expect(page.getByRole('heading', { name: 'Điểm đến đã chọn', exact: true })).toHaveCount(0);
  });
  test('without a usable context explains address search and does not send coarse GPS', async ({ page }) => {
    const f = await fixture(page, { accuracy: 6000 }); await page.getByRole('button', { name: 'Đi đến đâu?', exact: true }).click();
    await expect(page.getByText(/Chưa có vị trí gần đây: hãy nhập địa chỉ đầy đủ/)).toBeVisible();
    await page.getByLabel('Địa điểm hoặc địa chỉ ở Việt Nam', { exact: true }).fill('12 Đường mẫu'); await page.getByRole('button', { name: 'Tìm điểm đến', exact: true }).click();
    await expect(page.getByRole('button', { name: 'Địa điểm công cộng mẫu', exact: true })).toBeVisible(); expect(f.requests[0].body).not.toHaveProperty('at');
  });
  test('an exhausted budget blocks further requests across dialogs but still permits local voice testing', async ({ page }) => {
    const f = await fixture(page, { failure: 429, errorCode: 'NAV_BUDGET_EXHAUSTED', voice: 'local' }); await search(page);
    await expect(page.getByRole('alert')).toContainText('Chờ không tự khôi phục');
    await expect(page.getByRole('button', { name: 'Tính tuyến đường', exact: true })).toBeDisabled();
    await page.getByRole('button', { name: 'Thử giọng chỉ đường', exact: true }).click();
    await expect.poll(() => page.evaluate(() => (window as unknown as { __voiceProbe: { spoken: string[] } }).__voiceProbe.spoken)).toEqual(['Đây là giọng chỉ dẫn tuyến đường của Nô va Uây.']);
    await page.getByRole('button', { name: 'Đóng chỉ đường', exact: true }).click();
    await page.getByRole('button', { name: 'Đi đến đâu?', exact: true }).click();
    await expect(page.getByRole('button', { name: 'Tính tuyến đường', exact: true })).toBeDisabled();
    await page.getByRole('button', { name: 'Chọn điểm đến khác', exact: true }).click();
    const input = page.getByRole('textbox', { name: 'Địa điểm hoặc địa chỉ ở Việt Nam' });
    await expect(input).toHaveValue('');
    await input.fill('Địa điểm khác');
    await expect(page.getByRole('button', { name: 'Tìm điểm đến', exact: true })).toBeDisabled();
    await expect(page.getByRole('alert')).toContainText('trần yêu cầu HERE'); expect(f.requests).toHaveLength(2); expect(f.errors).toEqual([]);
  });
  test('a temporary rate limit does not become a permanent budget lock', async ({ page }) => {
    const f = await fixture(page, { failure: 429, errorCode: 'RATE_LIMITED' }); await search(page);
    await expect(page.getByRole('alert')).toContainText('giới hạn tần suất');
    await expect(page.getByRole('button', { name: 'Tính tuyến đường', exact: true })).toBeEnabled();
    await page.getByRole('button', { name: 'Tính tuyến đường', exact: true }).click();
    await expect(page.getByRole('alert')).toContainText('giới hạn tần suất'); expect(f.requests).toHaveLength(3);
  });
  test('local voice reads maneuver stages once, mute stops future directions and stores only the preference', async ({ page }) => {
    await fixture(page, { share: false, voice: 'local' }); await search(page);
    await page.getByRole('button', { name: 'Giọng chỉ đường', exact: true }).click();
    await expect(page.getByRole('button', { name: 'Giọng chỉ đường', exact: true })).toHaveAttribute('aria-pressed', 'true');
    await page.getByRole('button', { name: 'Bắt đầu chỉ dẫn', exact: true }).click();
    await expect.poll(() => page.evaluate(() => (window as unknown as { __navProbe: { calls: number } }).__navProbe.calls)).toBe(1);
    await sample(page, 10.77); const spoken = () => page.evaluate(() => (window as unknown as { __voiceProbe: { spoken: string[] } }).__voiceProbe.spoken.filter(s => s.includes('Rẽ phải')));
    await expect.poll(spoken).toHaveLength(1); await page.clock.install(); await page.clock.fastForward(2000); await sample(page, 10.7701);
    expect(await spoken()).toHaveLength(1); await page.clock.fastForward(2000); await sample(page, 10.7708); await expect.poll(spoken).toHaveLength(2);
    await page.getByRole('button', { name: 'Giọng chỉ đường', exact: true }).click();
    const count = await page.evaluate(() => (window as unknown as { __voiceProbe: { spoken: string[] } }).__voiceProbe.spoken.length);
    await page.clock.fastForward(2000); await sample(page, 10.7712); expect(await page.evaluate(() => (window as unknown as { __voiceProbe: { spoken: string[] } }).__voiceProbe.spoken.length)).toBe(count);
    expect(await page.evaluate(() => JSON.parse(localStorage.getItem('novaway.journey-voice.v1:nav-user')!))).toEqual({ version: 1, enabled: false });
  });
  test('cloud-only voice is never invoked and the local requirement is explained', async ({ page }) => {
    await fixture(page, { voice: 'cloud' }); await search(page); await page.getByRole('button', { name: 'Giọng chỉ đường', exact: true }).click();
    await expect(page.getByRole('status', { name: 'Trạng thái giọng chỉ đường' })).toContainText('chưa có giọng tiếng Việt cục bộ');
    expect(await page.evaluate(() => (window as unknown as { __voiceProbe: { spoken: string[] } }).__voiceProbe.spoken)).toEqual([]);
  });
  test('searches only on submit, displays alternatives/instructions and keeps one map across menus', async ({ page }) => {
    const f = await fixture(page); await page.getByRole('button', { name: 'Đi đến đâu?', exact: true }).click();
    await page.getByLabel('Địa điểm hoặc địa chỉ ở Việt Nam', { exact: true }).fill('Địa điểm'); expect(f.requests).toHaveLength(0);
    await page.getByRole('button', { name: 'Tìm điểm đến', exact: true }).click(); await page.getByRole('button', { name: 'Địa điểm công cộng mẫu', exact: true }).click(); await page.getByRole('button', { name: 'Tính tuyến đường', exact: true }).click();
    await expect(page.getByRole('group', { name: 'Các tuyến đường' })).toBeVisible(); expect(f.requests).toHaveLength(2);
    expect(f.requests[1].body).not.toHaveProperty('transportMode');
    await page.getByRole('button', { name: /Tuyến 2/ }).click(); await expect(page.getByRole('button', { name: /Tuyến 2/ })).toHaveAttribute('aria-pressed', 'true');
    await page.getByRole('button', { name: 'Các bước chỉ dẫn', exact: true }).click(); await expect(page.getByRole('list', { name: 'Hướng dẫn từng chặng' })).toContainText('Rẽ phải');
    await page.getByRole('button', { name: 'Đóng chỉ đường', exact: true }).click();
    const canvas = await page.locator('.maplibregl-canvas').elementHandle();
    await page.getByRole('button', { name: 'Mở menu điều hướng', exact: true }).click(); await page.getByRole('link', { name: 'Dashboard', exact: true }).click();
    await expect(page.getByTestId('compact-journey')).toContainText('Xem tuyến'); expect(await canvas?.evaluate(c => c.isConnected)).toBe(true);
    await page.getByRole('button', { name: 'Mở bản đồ chuyến đi', exact: true }).click();
    await page.getByRole('button', { name: /Xem tuyến/ }).click(); await expect(page.getByRole('button', { name: /Tuyến 2/ })).toHaveAttribute('aria-pressed', 'true');
    expect(f.requests).toHaveLength(2); expect(f.errors).toEqual([]);
    expect(await page.evaluate(() => Object.keys(sessionStorage))).toEqual(['novaway_web_token']);
  });
  test('map pick uses actual clicked coordinates and guidance waits for precise GPS automatically', async ({ page }) => {
    const f = await fixture(page, { accuracy: 70 }); await page.getByRole('button', { name: 'Đi đến đâu?', exact: true }).click();
    await page.getByRole('button', { name: 'Chọn trên bản đồ', exact: true }).click();
    await page.locator('.maplibregl-canvas').click({ position: { x: 740, y: 400 } });
    await expect(page.getByRole('heading', { name: 'Điểm đến đã chọn' })).toBeVisible();
    await expect(page.getByText(/gần đúng, chỉ xem tuyến/)).toBeVisible();
    await page.getByRole('button', { name: 'Tính tuyến đường', exact: true }).click(); await page.getByRole('button', { name: 'Bắt đầu chỉ dẫn', exact: true }).click();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Chờ GPS chính xác để chỉ dẫn', exact: true })).toBeVisible(); expect(f.requests).toHaveLength(1);
    await expect.poll(() => page.evaluate(() => (window as unknown as { __navProbe: { calls: number } }).__navProbe.calls)).toBe(1);
    const dest = f.requests[0].body.destination as { lat: number; lng: number }; expect(Number.isFinite(dest.lat)).toBe(true); expect(Number.isFinite(dest.lng)).toBe(true);
  });
  test('one click starts local-only tracking without GPS sharing consent, then good fixes enable guidance', async ({ page }) => {
    const f = await fixture(page, { share: false }); await search(page);
    await page.getByRole('button', { name: 'Bắt đầu chỉ dẫn', exact: true }).click();
    await expect.poll(() => page.evaluate(() => (window as unknown as { __navProbe: { calls: number } }).__navProbe.calls)).toBe(1);
    await sample(page, 10.77, 69); await expect(page.getByRole('button', { name: 'Chờ GPS chính xác để chỉ dẫn', exact: true })).toBeVisible();
    await page.clock.install(); await page.clock.fastForward(2000); await sample(page, 10.77, 8);
    await expect(page.getByRole('button', { name: /Rẽ phải ở giao lộ/ })).toBeVisible();
    await page.getByLabel('GPS chuyến đi', { exact: true }).click();
    await expect(page.getByRole('button', { name: 'Dừng định vị chỉ dẫn', exact: true })).toBeVisible();
    await expect(page.getByRole('status', { name: 'Trạng thái chia sẻ GPS' })).toContainText('không gửi GPS');
    expect(f.requests).toHaveLength(2); expect(await page.evaluate(() => (window as unknown as { __navProbe: { calls: number } }).__navProbe.calls)).toBe(1);
  });
  for (const status of [429, 503, 422]) test(`friendly ${status} and no automatic retries`, async ({ page }) => {
    const f = await fixture(page, { failure: status }); await search(page); await expect(page.getByRole('alert')).toBeVisible();
    await expect(page.getByRole('alert')).not.toContainText('private upstream'); await page.waitForTimeout(1100); expect(f.requests).toHaveLength(2);
  });
  test('cancel ignores late routes and does not resurrect the selected destination', async ({ page }) => {
    const f = await fixture(page, { held: true }); await search(page); await expect(page.getByRole('button', { name: 'Đang tính tuyến…', exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'Chọn điểm đến khác', exact: true }).click(); f.release();
    const dialog = page.getByRole('dialog', { name: 'Bạn muốn đi đâu?' });
    await expect(dialog).toBeVisible();
    const input = dialog.getByRole('textbox', { name: 'Địa điểm hoặc địa chỉ ở Việt Nam' });
    await expect(input).toHaveValue('');
    await expect(input).toBeFocused();
    await input.fill('Địa chỉ khác');
    await expect(dialog.getByRole('button', { name: 'Tìm điểm đến' })).toBeEnabled();
    await expect(page.getByRole('group', { name: 'Các tuyến đường' })).toHaveCount(0);
  });
  test('good measured samples advance, stale GPS pauses and arrival never ends the trip', async ({ page }) => {
    const f = await fixture(page, { share: true });
    await expect.poll(() => page.evaluate(() => (window as unknown as { __navProbe: { calls: number } }).__navProbe.calls)).toBe(1);
    await sample(page, 10.77);
    await search(page); await page.getByRole('button', { name: 'Bắt đầu chỉ dẫn', exact: true }).click();
    await expect(page.getByRole('dialog')).toHaveCount(0); await page.clock.install(); await page.clock.fastForward(4000); await sample(page, 10.771);
    await page.clock.fastForward(16000); await expect(page.getByRole('button', { name: 'Chờ GPS chính xác để chỉ dẫn', exact: true })).toBeVisible();
    await sample(page, 10.772); await expect(page.getByRole('button', { name: '0 m · Đến điểm đã chọn', exact: true })).toBeVisible();
    await page.clock.fastForward(2000); await sample(page, 10.772);
    await expect(page.getByRole('button', { name: 'Đã đến gần điểm đến', exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Kết thúc chuyến đi', exact: true })).toBeVisible(); expect(f.requests.every(r => r.path.startsWith('/api/navigation/'))).toBe(true);
  });
  test('real Document PiP retains selected route and restores it after closing', async ({ page }) => {
    await fixture(page); await search(page); await page.getByRole('button', { name: 'Đóng chỉ đường', exact: true }).click();
    await page.getByLabel('Thông tin chuyến đi', { exact: true }).click();
    const [pip] = await Promise.all([page.context().waitForEvent('page'), page.getByRole('button', { name: 'Bản đồ nổi trên ứng dụng khác', exact: true }).click()]);
    await expect(pip.getByTestId('compact-journey')).toContainText('Xem tuyến'); await expect(pip.getByRole('img', { name: 'Điểm đến đã chọn', exact: true })).toBeAttached();
    await pip.close(); await expect(page.getByRole('button', { name: /Xem tuyến/ })).toBeVisible();
  });
  for (const viewport of [{ width: 320, height: 640 }, { width: 390, height: 660 }, { width: 844, height: 390 }]) {
    test(`mobile Journey menu and map disclosures remain usable at ${viewport.width} × ${viewport.height}`, async ({ page }) => {
      await page.setViewportSize(viewport);
      await fixture(page);
      const menu = page.getByRole('button', { name: 'Mở menu điều hướng' });
      await menu.click();
      await expect(page.getByRole('dialog', { name: 'Điều hướng NovaWay' })).toBeVisible();
      await page.getByRole('button', { name: 'Đóng menu điều hướng' }).click();
      await expect(menu).toBeFocused();

      const info = page.getByLabel('Thông tin chuyến đi', { exact: true });
      const map = page.getByTestId('map-details').locator('summary');
      const zoom = page.getByRole('group', { name: 'Thu phóng bản đồ' });
      const destination = page.getByText('Đi đến đâu?', { exact: true });
      const panels = page.locator('[data-journey-map-disclosure][open]');

      await info.click();
      await expect(panels).toHaveCount(1);
      const information = page.getByRole('dialog', { name: 'Kết nối và GPS' });
      await expect(information).toBeVisible();
      await expect(destination).toBeHidden();
      await information.getByRole('button', { name: 'Đóng thông tin chuyến đi' }).click();
      await expect(information).toBeHidden();
      await map.click();
      await expect(panels).toHaveCount(1);
      const panel = page.getByRole('dialog', { name: 'Chi tiết bản đồ' });
      await expect(panel).toBeVisible();
      expect(await panel.boundingBox()).toEqual({x: 0, y: 0, ...viewport});
      await test.info().attach('mobile-map-details', { body: await page.screenshot(), contentType: 'image/png' });
      await panel.getByRole('button', { name: 'Đóng chi tiết bản đồ' }).click();
      await expect(map).toBeFocused();
      await expect(zoom).toBeVisible();
      await page.getByRole('button', { name: 'Phóng to bản đồ' }).click();
      await expect(panels).toHaveCount(0);
      await expect(destination).toBeVisible();
    });
  }
  for (const width of [320, 390, 1280]) test(`keyboard and ${width}px reflow`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 }); await fixture(page); await search(page);
    const box = await page.getByRole('dialog').boundingBox(); expect(box!.x).toBeGreaterThanOrEqual(0); expect(box!.x + box!.width).toBeLessThanOrEqual(width);
    expect(await page.getByRole('dialog').evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
    const start = await page.getByRole('button', { name: 'Bắt đầu chỉ dẫn', exact: true }).boundingBox(); expect(start!.y + start!.height).toBeLessThanOrEqual(800);
    await page.keyboard.press('Escape'); await expect(page.getByRole('dialog')).toHaveCount(0);
  });
});
