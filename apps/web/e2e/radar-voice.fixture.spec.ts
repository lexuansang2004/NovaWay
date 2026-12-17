import { expect, test, type Page } from '@playwright/test';
import { fixture, search } from './navigation-fixture';
import { closeJourneyInformation } from './map-test-controls';
import type { RadarVoiceEvent } from '../src/services/radarVoice';
const TIME = new Date('2026-11-19T05:00:00Z');
const qa = (p: Page) => p.getByTestId('journey-safety-qa');
const events = async (p: Page): Promise<RadarVoiceEvent[]> =>
  (await p.getByTestId('radar-voice-events').locator('li').allTextContents()).map(t => JSON.parse(t));
const phases = async (p: Page) => (await events(p)).filter(e => e.channel === 'radar').map(e => e.phase);
const snapshot = async (p: Page) => JSON.parse((await p.getByTestId('radar-snapshot').textContent())!);
const probe = (p: Page) => p.evaluate(() => (window as unknown as { __voiceProbe: {
  spoken: string[]; active: number; canceled: number; overlap: number; welcomeActive: boolean;
} }).__voiceProbe);
async function controls(p: Page, work: () => Promise<unknown>) {
  if (!await qa(p).evaluate(e => (e as HTMLDetailsElement).open)) await qa(p).locator(':scope > summary').click();
  await work();
}
async function open(p: Page, options: { voice?: boolean; scenario?: string; welcome?: boolean } = {}) {
  await p.clock.install({ time: TIME }); await p.clock.pauseAt(TIME); await p.emulateMedia({ reducedMotion: 'reduce' });
  await fixture(p, { safetyPreview: true, share: false, voice: 'local', controlledSpeech: true, controlledWelcome: options.welcome ?? false, endSuccess: true });
  await p.getByRole('button', { name: 'Bật Radar mô phỏng', exact: true }).click();
  if (options.scenario) await p.getByLabel('Kịch bản Radar', { exact: true }).selectOption(options.scenario);
  if (options.voice !== false) await p.getByRole('button', { name: 'Bật Radar Voice QA', exact: true }).click();
}
async function emergency(p: Page) {
  await p.getByLabel('Kịch bản Radar', { exact: true }).selectOption('static');
  await p.getByLabel('Đông entity (m)', { exact: true }).fill('20');
}
async function complete(p: Page) {
  await p.getByRole('button', { name: 'Speech STARTED', exact: true }).click();
  await p.getByRole('button', { name: 'Speech COMPLETED', exact: true }).click();
}
async function guidance(p: Page) {
  await qa(p).locator(':scope > summary').click(); await search(p);
  await p.getByRole('button', { name: 'Bắt đầu chỉ dẫn', exact: true }).click();
}
const audits = new WeakMap<Page, { errors: string[]; requests: string[]; blocked: string[] }>();
test.beforeEach(async ({ page }) => {
  const audit = { errors: [] as string[], requests: [] as string[], blocked: [] as string[] }; audits.set(page, audit);
  page.on('pageerror', e => audit.errors.push(e.message)); page.on('request', r => audit.requests.push(r.url()));
  await page.route('**/*', r => {
    const u = new URL(r.request().url());
    if (u.origin === 'http://127.0.0.1:5197' && !/^\/(api|here)(\/|$)/.test(u.pathname)) return r.fallback();
    audit.blocked.push(u.href); return r.abort();
  });
  await page.addInitScript(() => document.addEventListener('DOMContentLoaded', () => {
    const icon = document.createElement('link'); icon.rel = 'icon'; icon.href = 'data:image/svg+xml,<svg xmlns="http://www.w3.org/2000/svg"/>'; document.head.append(icon);
  }, { once: true }));
});
test.afterEach(async ({ page }, info) => {
  const audit = audits.get(page)!;
  await info.attach('voice-network', { body: JSON.stringify(audit), contentType: 'application/json' });
  expect(audit.errors).toEqual([]); expect(audit.blocked).toEqual([]);
  expect(audit.requests.every(url => {
    const u = new URL(url); return u.origin === 'http://127.0.0.1:5197' ||
      u.origin === 'http://127.0.0.1:5319' && u.pathname.startsWith('/api/') ||
      u.origin === 'https://maps.hereapi.com' && u.pathname.startsWith('/v3/');
  })).toBe(true);
});

test('default-off and normal entry never dispatch Radar TTS', async ({ page }) => {
  await open(page, { voice: false }); await emergency(page);
  expect((await probe(page)).spoken).toEqual([]); expect(await events(page)).toEqual([]);
  await page.goto('/start-trip?radar=1&voice=true');
  await expect(page.getByRole('button', { name: 'Đi đến đâu?', exact: true })).toBeVisible();
  await expect(page.getByTestId('radar-voice-events')).toHaveCount(0); expect((await probe(page)).spoken).toEqual([]);
});
test('real wall clock automatic Speech callbacks complete within validity', async ({ page }) => {
  await fixture(page, { safetyPreview: true, voice: 'local', share: false, endSuccess: true });
  await page.getByRole('button', { name: 'Bật Radar mô phỏng', exact: true }).click();
  await page.getByRole('button', { name: 'Bật Radar Voice QA', exact: true }).click();
  await emergency(page);
  await expect.poll(() => phases(page)).toContain('COMPLETED');
  const es = (await events(page)).filter(e => e.channel === 'radar');
  const started = es.find(e => e.phase === 'STARTED')!, completed = es.find(e => e.phase === 'COMPLETED')!;
  expect(completed.wallMs - started.wallMs).toBeGreaterThanOrEqual(0);
  expect(completed.wallMs - started.wallMs).toBeLessThan(1000);
  expect((await snapshot(page)).encounterState.encounters[0].episode.candidate.status).toBe('DELIVERED');
});
test('real Hazard is pending until start and delivered only after completed', async ({ page }) => {
  await open(page, { scenario: 'escalation' }); await page.getByLabel('Đông entity (m)', { exact: true }).fill('45');
  await expect.poll(() => phases(page)).toEqual(['ELIGIBLE', 'ACCEPTED', 'PENDING']);
  expect((await snapshot(page)).encounterState.encounters[0].normalCandidate.status).toBe('ELIGIBLE');
  await page.getByRole('button', { name: 'Speech STARTED', exact: true }).click();
  await expect.poll(() => phases(page)).toContain('STARTED');
  expect((await snapshot(page)).encounterState.encounters[0].normalCandidate.status).toBe('ELIGIBLE');
  await page.getByRole('button', { name: 'Speech COMPLETED', exact: true }).click();
  await expect.poll(() => phases(page)).toContain('COMPLETED');
  expect((await snapshot(page)).encounterState.encounters[0].normalCandidate.status).toBe('DELIVERED');
  expect((await probe(page)).overlap).toBe(0);
});
test('Emergency preempts Terrain without false Terrain completion or replay', async ({ page }) => {
  await open(page); await guidance(page);
  await controls(page, () => page.getByRole('button', { name: 'Cảnh báo địa hình mẫu', exact: true }).click());
  await expect.poll(async () => (await probe(page)).spoken.length).toBe(1);
  await emergency(page); await expect.poll(async () => (await probe(page)).spoken.length).toBe(2);
  expect((await events(page)).some(e => e.channel === 'arbiter' && e.kind === 'terrain' && e.phase === 'CANCELLED' && e.reason === 'PREEMPTED')).toBe(true);
  await complete(page); expect((await probe(page)).spoken).toHaveLength(2); expect((await probe(page)).overlap).toBe(0);
});
test('Emergency preempts Sign urgent preserving45s cooldown', async ({ page }) => {
  await open(page); await guidance(page);
  await controls(page, () => page.getByLabel('Khoảng cách mẫu tới biển').fill('1000'));
  await page.getByRole('button', { name: 'Speech STARTED', exact: true }).click();
  await emergency(page); await expect.poll(async () => (await probe(page)).spoken.length).toBe(2); await complete(page);
  await page.getByRole('button', { name: 'Phát lại mẫu hiện tại', exact: true }).click();
  expect((await probe(page)).spoken).toHaveLength(2);
  expect((await events(page)).some(e => e.channel === 'arbiter' && e.kind === 'sign-urgent' && e.reason === 'PREEMPTED')).toBe(true);
});
test('Hazard waits below Terrain without false STARTED or delivery', async ({ page }) => {
  await open(page, { scenario: 'escalation' }); await guidance(page);
  await controls(page, () => page.getByRole('button', { name: 'Cảnh báo địa hình mẫu', exact: true }).click());
  await page.getByLabel('Đông entity (m)', { exact: true }).fill('45');
  expect((await probe(page)).spoken).toHaveLength(1); expect(await phases(page)).toContain('PENDING'); expect(await phases(page)).not.toContain('STARTED');
  await complete(page); await expect.poll(async () => (await probe(page)).spoken.length).toBe(2); await complete(page);
  expect((await probe(page)).overlap).toBe(0);
});
test('Emergency preempts Navigation through the same arbiter', async ({ page }) => {
  await open(page); await guidance(page);
  const voice = page.getByRole('button', { name: 'Giọng chỉ đường', exact: true });
  if (await voice.getAttribute('aria-pressed') === 'false') await voice.click();
  await expect(voice).toHaveAttribute('aria-pressed', 'true');
  await controls(page, async () => {
    await page.getByLabel('Tình huống mẫu', { exact: true }).selectOption('missing');
    await page.getByLabel('Tốc độ mẫu', { exact: true }).fill('45');
    const distanceToSign = page.getByLabel('Khoảng cách mẫu tới biển', { exact: true });
    // Keep fixes fresh and advance far enough to enter the next turn's voice window.
    for (const distance of [876, 751, 626, 501, 376, 251, 126, 26]) {
      await page.clock.fastForward(10_000);
      await distanceToSign.fill(String(distance));
    }
  });
  await expect.poll(async () => (await events(page)).some(e => e.channel === 'arbiter' && e.kind === 'navigation' && e.phase === 'ACCEPTED')).toBe(true);
  await expect.poll(async () => (await probe(page)).spoken.at(-1)).toMatch(/rẽ phải ở giao lộ/i);
  await page.getByRole('button', { name: 'Speech STARTED', exact: true }).click();
  await emergency(page);
  expect((await events(page)).some(e => e.channel === 'arbiter' && e.kind === 'radar-emergency' && e.phase === 'ACCEPTED')).toBe(true);
  expect((await events(page)).some(e => e.channel === 'arbiter' && e.kind === 'navigation' && e.reason === 'PREEMPTED_REQUEUED')).toBe(true);
  await complete(page);
  expect((await probe(page)).overlap).toBe(0);
});
test('Hazard waits below an ordinary beginner Sign', async ({ page }) => {
  await open(page, { scenario: 'escalation' }); await guidance(page);
  await page.getByLabel('Thông tin chuyến đi', { exact: true }).click();
  await page.getByLabel('Chế độ cảnh báo biển báo', { exact: true }).selectOption('beginner');
  await page.getByLabel('Thông tin chuyến đi', { exact: true }).click();
  await controls(page, () => page.getByLabel('Biển mẫu', { exact: true }).selectOption('R.301b'));
  await page.getByLabel('Khoảng cách mẫu tới biển').fill('1000');
  await expect.poll(async () => (await probe(page)).spoken.length).toBe(1);
  await page.getByLabel('Đông entity (m)', { exact: true }).fill('45');
  expect((await probe(page)).spoken).toHaveLength(1);
  expect((await events(page)).some(e => e.channel === 'arbiter' && e.kind === 'sign' && e.phase === 'ACCEPTED')).toBe(true);
  await complete(page); await expect.poll(async () => (await probe(page)).spoken.length).toBe(2);
  await complete(page); expect((await probe(page)).overlap).toBe(0);
});
test('completed Voice ACK preserves auto-drive and the single simulation clock', async ({ page }) => {
  await open(page); await emergency(page);
  await page.getByRole('button', { name: 'Resume', exact: true }).click();
  await page.clock.runFor(100); await complete(page);
  await expect(page.getByTestId('simulation-clock')).toContainText('RUNNING');
  const before = (await snapshot(page)).nowMs;
  await page.clock.runFor(100); expect((await snapshot(page)).nowMs).toBe(before + 100);
  expect((await probe(page)).spoken).toHaveLength(1);
  await page.getByRole('button', { name: 'Pause', exact: true }).click();
  const recorded = await snapshot(page);
  await page.getByRole('button', { name: 'Replay actions', exact: true }).click();
  expect(await snapshot(page)).toEqual(recorded);
});
test('episode wall expiry cancels before candidate2s; late callbacks cannot deliver', async ({ page }) => {
  await open(page); await emergency(page); await page.getByRole('button', { name: 'Speech STARTED', exact: true }).click();
  await page.clock.runFor(1000); await expect.poll(() => phases(page)).toContain('EXPIRED');
  expect((await probe(page)).active).toBe(-1);
  await page.getByRole('button', { name: 'Late callbacks', exact: true }).click(); expect(await phases(page)).not.toContain('COMPLETED');
  expect((await snapshot(page)).encounterState.encounters[0].episode.candidate.status).toBe('CANCELLED');
});
test('completion without start and duplicate late callbacks never deliver', async ({ page }) => {
  await open(page); await emergency(page); await page.getByRole('button', { name: 'Speech COMPLETED', exact: true }).click();
  await expect.poll(() => phases(page)).toContain('REJECTED');
  await page.getByRole('button', { name: 'Late callbacks', exact: true }).click(); expect(await phases(page)).not.toContain('COMPLETED');
});
test('manual simulated delivered ACK is never mistaken for Speech completion', async ({ page }) => {
  await open(page); await emergency(page);
  await page.getByRole('button', { name: /^SIMULATED ACK delivered EMERGENCY/ }).click();
  expect((await snapshot(page)).encounterState.encounters[0].episode.candidate.status).toBe('DELIVERED');
  await expect.poll(async () => (await probe(page)).active).toBe(-1);
  await page.getByRole('button', { name: 'Late callbacks', exact: true }).click();
  expect(await phases(page)).not.toContain('COMPLETED');
  expect((await events(page)).some(e => e.channel === 'radar' && e.phase === 'CANCELLED')).toBe(true);
});
test('reset fences old callback; new Emergency completes once', async ({ page }) => {
  await open(page); await emergency(page); await page.getByRole('button', { name: 'Speech STARTED', exact: true }).click();
  const old = (await snapshot(page)).encounterState.runId;
  await page.getByRole('button', { name: 'Reset Radar', exact: true }).click();
  await page.getByRole('button', { name: 'Late callbacks', exact: true }).click();
  await page.getByLabel('Đông entity (m)', { exact: true }).fill('20'); await complete(page);
  const delivered = (await events(page)).filter(e => e.channel === 'radar' && e.phase === 'COMPLETED');
  expect(delivered).toHaveLength(1); expect(delivered[0].runId).not.toBe(old);
});
test('Safety mute cancels Radar; unmute never revives a cancelled candidate', async ({ page }) => {
  await open(page); await emergency(page); await qa(page).locator(':scope > summary').click();
  await page.getByLabel('Thông tin chuyến đi', { exact: true }).click();
  await page.getByRole('button', { name: 'Giọng cảnh báo an toàn', exact: true }).click();
  await expect.poll(async () => (await probe(page)).active).toBe(-1);
  await page.getByRole('button', { name: 'Giọng cảnh báo an toàn', exact: true }).click();
  expect((await probe(page)).spoken).toHaveLength(1);
  await controls(page, () => page.getByRole('button', { name: 'Late callbacks', exact: true }).click());
  expect(await phases(page)).not.toContain('COMPLETED');
});
test('successful end-trip cancels active Radar and fences late callbacks', async ({ page }) => {
  await open(page); await emergency(page); await qa(page).locator(':scope > summary').click();
  await page.getByRole('button', { name: 'Kết thúc chuyến đi', exact: true }).click();
  await page.getByRole('button', { name: 'Xác nhận kết thúc', exact: true }).click();
  await expect(page.getByTestId('radar-simulator')).toHaveCount(0);
  await expect(page.getByRole('status').filter({ hasText: 'Máy chủ đã xác nhận kết thúc chuyến đi.' })).toBeVisible();
  expect((await probe(page)).active).toBe(-1);
  await page.evaluate(() => (window as unknown as { __voiceProbe: { late: () => void } }).__voiceProbe.late());
  expect((await probe(page)).spoken).toHaveLength(1);
});
test('logout unmount cancels active transport and ignores old callbacks', async ({ page }) => {
  await open(page); await emergency(page); await qa(page).locator(':scope > summary').click();
  await page.getByRole('button', { name: 'Mở menu điều hướng', exact: true }).click();
  await page.getByRole('link', { name: 'Dashboard', exact: true }).click();
  await page.getByRole('button', { name: /^Tài khoản:/ }).click();
  await page.getByRole('menuitem', { name: 'Đăng xuất', exact: true }).click();
  await expect(page.getByTestId('journey-workspace')).toHaveCount(0);
  expect((await probe(page)).active).toBe(-1);
  await page.evaluate(() => (window as unknown as { __voiceProbe: { late: () => void } }).__voiceProbe.late());
  expect((await probe(page)).spoken).toHaveLength(1);
});
test('welcome holds the lane; Emergency starts after ended and ACK waits for completion', async ({ page }) => {
  await open(page, { welcome: true });
  await page.getByRole('button', { name: 'Phát welcome WAV QA', exact: true }).click();
  expect((await probe(page)).welcomeActive).toBe(true);
  await emergency(page); expect((await probe(page)).spoken).toEqual([]); expect(await phases(page)).toContain('PENDING');
  await page.getByRole('button', { name: 'Welcome ENDED', exact: true }).click();
  await expect.poll(async () => (await probe(page)).spoken.length).toBe(1);
  await complete(page); expect((await probe(page)).overlap).toBe(0);
  expect((await events(page)).filter(e => e.channel === 'welcome').map(e => e.phase)).toEqual(['STARTED', 'COMPLETED']);
});
test('expired Emergency never resurrects after welcome ends', async ({ page }) => {
  await open(page, { welcome: true });
  await page.getByRole('button', { name: 'Phát welcome WAV QA', exact: true }).click();
  await emergency(page); await page.clock.runFor(1000);
  await page.getByRole('button', { name: 'Welcome ENDED', exact: true }).click();
  expect((await probe(page)).spoken).toEqual([]); expect(await phases(page)).toContain('EXPIRED');
});
test('opting into Radar during an already playing welcome still holds the same lane', async ({ page }) => {
  await open(page, { voice: false, welcome: true });
  await page.getByRole('button', { name: 'Phát welcome WAV QA', exact: true }).click();
  expect((await probe(page)).welcomeActive).toBe(true);
  await page.getByRole('button', { name: 'Bật Radar Voice QA', exact: true }).click();
  expect((await probe(page)).welcomeActive).toBe(true);
  await emergency(page); expect((await probe(page)).spoken).toEqual([]);
  await page.getByRole('button', { name: 'Welcome ENDED', exact: true }).click();
  await expect.poll(async () => (await probe(page)).spoken.length).toBe(1);
  await complete(page); expect((await probe(page)).overlap).toBe(0);
});
test('Replay cancels active transport and never replays audio from old callbacks', async ({ page }) => {
  await open(page); await emergency(page);
  await page.getByRole('button', { name: 'Speech STARTED', exact: true }).click();
  await page.getByRole('button', { name: 'Replay actions', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Bật Radar Voice QA', exact: true })).toHaveAttribute('aria-pressed', 'false');
  expect((await probe(page)).active).toBe(-1);
  await page.getByRole('button', { name: 'Late callbacks', exact: true }).click();
  expect(await phases(page)).not.toContain('COMPLETED');
  expect((await probe(page)).spoken).toHaveLength(1);
});
test('active transport survives Full Mini PiP without another engine or map remount', async ({ page }) => {
  await open(page); await emergency(page);
  await page.getByRole('button', { name: 'Speech STARTED', exact: true }).click();
  const canvas = await page.locator('.maplibregl-canvas').elementHandle();
  await qa(page).locator(':scope > summary').click();
  await page.getByRole('button', { name: 'Mở menu điều hướng', exact: true }).click();
  await page.getByRole('link', { name: 'Dashboard', exact: true }).click();
  const pip = page.getByRole('button', { name: 'Bản đồ nổi trên ứng dụng khác', exact: true });
  await pip.focus(); await pip.press('Enter');
  await expect.poll(() => page.evaluate(() => !!window.documentPictureInPicture?.window)).toBe(true);
  await page.evaluate(() => window.documentPictureInPicture!.window!.close());
  await page.bringToFront(); await expect(pip).toBeFocused();
  await page.getByRole('button', { name: 'Mở bản đồ chuyến đi', exact: true }).click();
  expect((await probe(page)).spoken).toHaveLength(1); expect((await probe(page)).active).toBe(0);
  expect(await canvas!.evaluate(n => n === document.querySelector('.maplibregl-canvas'))).toBe(true);
  await controls(page, () => page.getByRole('button', { name: 'Speech COMPLETED', exact: true }).click());
  await expect.poll(() => phases(page)).toContain('COMPLETED');
});
for (const width of [320, 390, 1280]) test('Voice keyboard Full/Mini/PiP at ' + width, async ({ page }) => {
  await page.setViewportSize({ width, height: 800 }); await open(page); await emergency(page);
  await page.getByRole('button', { name: 'Speech STARTED', exact: true }).focus(); await page.keyboard.press('Space');
  await page.getByRole('button', { name: 'Speech COMPLETED', exact: true }).focus(); await page.keyboard.press('Enter');
  await expect.poll(() => phases(page)).toContain('COMPLETED');
  const canvas = await page.locator('.maplibregl-canvas').elementHandle();
  await qa(page).locator(':scope > summary').click();
  await page.getByRole('button', { name: 'Mở menu điều hướng', exact: true }).click();
  await page.getByRole('link', { name: 'Dashboard', exact: true }).click();
  const pip = page.getByRole('button', { name: 'Bản đồ nổi trên ứng dụng khác', exact: true });
  await pip.focus(); await pip.press('Enter');
  await expect.poll(() => page.evaluate(() => !!window.documentPictureInPicture?.window)).toBe(true);
  await page.evaluate(() => window.documentPictureInPicture!.window!.close());
  await page.bringToFront(); await expect(pip).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(page.getByRole('button', { name: 'Mở bản đồ chuyến đi', exact: true })).toBeFocused();
  await page.keyboard.press('Enter');
  expect(await canvas!.evaluate(n => n === document.querySelector('.maplibregl-canvas'))).toBe(true);
  expect((await probe(page)).spoken).toHaveLength(1);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

for (const viewport of [{ width: 317, height: 792 }, { width: 320, height: 800 }, { width: 390, height: 844 }, { width: 1280, height: 800 }]) {
  test(`F1 Info center hit and mute controls at ${viewport.width}x${viewport.height}`, async ({ page }, info) => {
    await page.setViewportSize(viewport); await open(page, { voice: false });
    const toggle = qa(page).locator(':scope > summary');
    const trip = page.getByTestId('journey-information'), summary = trip.locator(':scope > summary');
    await toggle.click(); await expect(qa(page)).not.toHaveAttribute('open', '');
    const geometry = await summary.evaluate(e => {
      const i = e.getBoundingClientRect(), q = document.querySelector('[data-testid="journey-safety-qa"]')!.getBoundingClientRect();
      const hit = document.elementFromPoint(i.x + i.width / 2, i.y + i.height / 2);
      return { actual: { width: innerWidth, height: innerHeight }, info: i.toJSON(), qa: q.toJSON(),
        hitInfo: hit?.closest('summary') === e, intersection: Math.max(0, Math.min(i.right, q.right) - Math.max(i.left, q.left)) * Math.max(0, Math.min(i.bottom, q.bottom) - Math.max(i.top, q.top)) };
    });
    await info.attach('F1-viewport-hit-test', { body: JSON.stringify(geometry), contentType: 'application/json' });
    expect(geometry.actual).toEqual(viewport); expect(geometry.hitInfo).toBe(true); expect(geometry.intersection).toBe(0);
    await page.mouse.click(geometry.info.x + geometry.info.width / 2, geometry.info.y + geometry.info.height / 2);
    await expect(trip).toHaveAttribute('open', ''); await expect(qa(page)).not.toHaveAttribute('open', '');
    for (const label of ['Giọng chỉ đường', 'Giọng cảnh báo an toàn']) {
      const button = trip.getByRole('button', { name: label, exact: true });
      const initial = await button.getAttribute('aria-pressed');
      await button.click(); await expect(button).toHaveAttribute('aria-pressed', initial === 'true' ? 'false' : 'true');
      await button.click(); await expect(button).toHaveAttribute('aria-pressed', initial!);
    }
    // Verify both directions of keyboard travel and real activation, not a fixed Tab count.
    await closeJourneyInformation(page); await summary.focus(); await page.keyboard.press('Enter'); await expect(trip).toHaveAttribute('open', '');
    const close = trip.getByRole('button', { name: 'Đóng thông tin chuyến đi', exact: true });
    const start = viewport.width < 640 ? close : summary;
    const guidanceVoice = trip.getByRole('button', { name: 'Giọng chỉ đường', exact: true });
    await expect(start).toBeFocused();
    const controlCount = await trip.locator('summary, button, a[href], select, input, [tabindex="0"]').count();
    let presses = 0;
    do {
      await page.keyboard.press('Tab');
      presses++;
    } while (presses < controlCount && !await guidanceVoice.evaluate(button => document.activeElement === button));
    await expect(guidanceVoice).toBeFocused();
    for (let index = 0; index < presses; index++) await page.keyboard.press('Shift+Tab');
    await expect(start).toBeFocused();
    await page.keyboard.press(viewport.width < 640 ? 'Escape' : 'Space'); await expect(trip).not.toHaveAttribute('open', '');
    await expect(summary).toBeFocused();
    expect(await summary.evaluate(e => e.matches(':focus-visible') && getComputedStyle(e).outlineStyle !== 'none')).toBe(true);
    await toggle.focus(); await page.keyboard.press('Enter'); await expect(qa(page)).toHaveAttribute('open', '');
    await page.keyboard.press('Space'); await expect(qa(page)).not.toHaveAttribute('open', '');
    expect(await toggle.evaluate(e => e.matches(':focus-visible') && getComputedStyle(e).outlineStyle !== 'none')).toBe(true);
    await page.keyboard.press('Tab'); await expect(toggle).not.toBeFocused();
    await page.keyboard.press('Shift+Tab'); await expect(toggle).toBeFocused();
    await toggle.click(); await expect(qa(page)).toHaveAttribute('open', '');
    await toggle.click(); await expect(qa(page)).not.toHaveAttribute('open', '');
    const hitAreas = await page.evaluate(() => [...document.querySelectorAll('button,summary')]
      .filter(e => !e.closest('[data-testid="journey-safety-qa"]') && e.checkVisibility({ checkVisibilityCSS: true }))
      .map(e => { const r = e.getBoundingClientRect(), hit = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
        return { label: e.getAttribute('aria-label') ?? e.textContent, qaIntercepts: !!hit?.closest('[data-testid="journey-safety-qa"]') }; }));
    await info.attach('F1-control-hit-areas', { body: JSON.stringify(hitAreas), contentType: 'application/json' });
    expect(hitAreas.filter(e => e.qaIntercepts)).toEqual([]);
    const canvas = await page.locator('.maplibregl-canvas').elementHandle();
    await page.getByRole('button', { name: 'Mở menu điều hướng', exact: true }).click();
    await page.getByRole('link', { name: 'Dashboard', exact: true }).click();
    await expect(page.getByTestId('journey-workspace')).toHaveAttribute('data-mode', 'mini');
    await toggle.click(); await expect(qa(page)).toHaveAttribute('open', '');
    await toggle.click(); await expect(qa(page)).not.toHaveAttribute('open', '');
    const pip = page.getByRole('button', { name: 'Bản đồ nổi trên ứng dụng khác', exact: true });
    await pip.focus(); await page.keyboard.press('Enter');
    await expect.poll(() => page.evaluate(() => !!window.documentPictureInPicture?.window)).toBe(true);
    await page.evaluate(() => window.documentPictureInPicture!.window!.close());
    await page.bringToFront(); await expect(pip).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(page.getByRole('button', { name: 'Mở bản đồ chuyến đi', exact: true })).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(page.getByTestId('journey-workspace')).toHaveAttribute('data-mode', 'full');
    expect(await canvas!.evaluate(n => n === document.querySelector('.maplibregl-canvas'))).toBe(true);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  });
}
