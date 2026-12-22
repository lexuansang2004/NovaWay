import { expect, test, type Page } from '@playwright/test';
import { fixture, sample, search } from './navigation-fixture';

async function begin(page: Page, mode: 'success' | 'held' | 'rate-limit' | 'offline' | 'transient') {
  await page.setViewportSize({ width: 390, height: 740 });
  await page.route('**/here/**', route => route.fulfill({ status: 503, body: '' }));
  const app = await fixture(page, { reroute: mode, voice: 'local' });
  await search(page);
  await page.getByRole('button', { name: 'Giọng chỉ đường', exact: true }).click();
  await page.getByRole('button', { name: 'Bắt đầu chỉ dẫn', exact: true }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect.poll(() => page.evaluate(() => (window as unknown as { __navProbe: { calls: number } }).__navProbe.calls)).toBe(1);
  await page.clock.install();
  await sample(page, 10.77);
  return { ...app, routes: () => app.requests.filter(r => r.path.endsWith('/routes')) };
}

async function moveOutside(page: Page, movement = true) {
  for (let i = 0; i < 3; i++) {
    await page.clock.fastForward(2200);
    await sample(page, 10.77008 + i * (movement ? .00016 : .000012), 8, 0, 106.70065);
  }
}

test('reroutes from measured position to the same destination and replaces guidance, ETA and voice', async ({ page }) => {
  const app = await begin(page, 'held');
  await moveOutside(page);
  await expect(page.getByRole('button', { name: 'Đang tính lại tuyến', exact: true })).toBeVisible();
  expect(app.routes()).toHaveLength(2);
  expect(app.routes()[1].body).toMatchObject({ destination: app.routes()[0].body.destination, origin: { lng: 106.70065 }, origin_accuracy_m: 8 });
  expect(Number((app.routes()[1].body.origin as { lat: number }).lat)).toBeCloseTo(10.7704, 6);
  app.release();
  await expect(page.getByTestId('journey-guidance-hud')).toContainText('Rẽ trái theo tuyến mới');
  await expect(page.getByTestId('guidance-eta')).toHaveText('Còn khoảng 7 phút');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await page.clock.fastForward(3000);
  await sample(page, 10.77095, 8, 0, 106.70065);
  const spoken = () => page.evaluate(() => (window as unknown as { __voiceProbe: { spoken: string[] } }).__voiceProbe.spoken);
  await expect.poll(async () => (await spoken()).some(text => /tuyến mới/i.test(text))).toBe(true);
  await expect.poll(async () => (await spoken()).filter(text => text.startsWith('Đã cập nhật tuyến.'))).toHaveLength(1);
  expect(app.routes()).toHaveLength(2);
  expect(app.errors).toEqual([]);
});

test('GPS jitter stays local and a rejected reroute is not repeated during a sustained deviation', async ({ page }) => {
  const app = await begin(page, 'rate-limit');
  await moveOutside(page, false);
  expect(app.routes()).toHaveLength(1);
  await moveOutside(page);
  await expect.poll(() => app.routes().length).toBe(2);
  await expect(page.getByRole('button', {name:'Bạn có thể đã ra ngoài tuyến',exact:true})).toBeVisible();
  await page.clock.fastForward(61_000);
  await sample(page, 10.77004, 8, 0, 106.70065);
  await expect(page.getByTestId('journey-guidance-hud')).toContainText('Đang xác nhận lại vị trí GPS');
  expect(app.routes()).toHaveLength(2);
  await moveOutside(page);
  expect(app.routes()).toHaveLength(2);
  await page.getByRole('button', {name:'Bạn có thể đã ra ngoài tuyến',exact:true}).click();
  await expect(page.getByRole('button', {name:'Tính lại từ vị trí hiện tại'})).toBeEnabled();
});

test('resumes the same destination after a transient routing failure during a deviation', async ({ page }) => {
  const app = await begin(page, 'transient');
  await moveOutside(page);
  await expect.poll(() => app.routes().length).toBe(2);
  await expect(page.getByRole('button', { name: 'Bạn có thể đã ra ngoài tuyến', exact: true })).toBeVisible();
  const spoken = () => page.evaluate(() => (window as unknown as { __voiceProbe: { spoken: string[] } }).__voiceProbe.spoken);
  await expect.poll(async () => (await spoken()).filter(text => text === 'Bạn đã lệch tuyến.')).toHaveLength(1);
  await page.clock.fastForward(61_000);
  await sample(page, 10.77004, 8, 0, 106.70065);
  await expect(page.getByTestId('journey-guidance-hud')).toContainText('Đang xác nhận lại vị trí GPS');
  expect(app.routes()).toHaveLength(2);
  await moveOutside(page);
  await expect.poll(() => app.routes().length).toBe(3);
  expect(app.routes()[2].body.destination).toEqual(app.routes()[0].body.destination);
  await expect(page.getByTestId('journey-guidance-hud')).toContainText('Rẽ trái theo tuyến mới');
  await expect(page.getByTestId('guidance-eta')).toHaveText('Còn khoảng 7 phút');
  expect((await spoken()).filter(text => text === 'Bạn đã lệch tuyến.')).toHaveLength(1);
});

test('manual recalculation while guiding keeps the trip in guidance without a second start', async ({ page }) => {
  const app = await begin(page, 'success');
  await moveOutside(page, false);
  await page.getByRole('button', { name: 'Bạn có thể đã ra ngoài tuyến', exact: true }).click();
  const recalculate = page.getByRole('button', { name: 'Tính lại từ vị trí hiện tại', exact: true });
  await page.setViewportSize({ width: 390, height: 660 });
  await expect(recalculate).toBeInViewport();
  await recalculate.click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.getByTestId('journey-guidance-hud')).toContainText('Rẽ trái theo tuyến mới');
  expect(app.routes()).toHaveLength(2);
  await expect(page.getByRole('button', { name: 'Kết thúc chuyến đi', exact: true })).toBeVisible();
});

test('late reroute cannot bring back guidance after the driver stops it', async ({ page }) => {
  const app = await begin(page, 'held');
  await moveOutside(page);
  await page.getByRole('button', { name: 'Đang tính lại tuyến', exact: true }).click();
  await page.getByRole('button', { name: 'Dừng chỉ dẫn', exact: true }).click();
  app.release();
  await expect(page.getByRole('button', { name: 'Đi đến đâu?', exact: true })).toBeVisible();
  await expect(page.getByTestId('journey-guidance-hud')).toHaveCount(0);
});
