import { test, expect } from '@playwright/test';
test('road memory filters observations, persists only masked evidence and isolates accounts', async ({ page }) => {
  await page.goto('/');
  const result = await page.evaluate(async () => {
    const path = '/src/services/roadMemory.ts';
    const m = await import(path);
    const now = Date.now();
    const b = { kind: 'stop sign', width: 80, height: 80, x: 0, y: 0 };
    const scan = m.detector();
    const hits = [1, 2, 3].map((i) => !!scan([b], i * 250));
    const c = document.createElement('canvas');
    const ctx = c.getContext('2d')!;
    ctx.fillStyle = 'red';
    ctx.fillRect(0, 0, 50, 60);
    const image = m.proof(c, b, [b]);
    const blocked = m.proof(c, b, [b, { ...b, kind: 'person' }]);
    const gps = { fix: { latitude: 10.8, longitude: 106.6, accuracy: 6, timestamp: now }, heading: { degrees: 10 } };
    const p = m.locate(gps, now);
    const bad = m.locate(gps, now + 3001);
    const fixture = (provider: string, known = false) =>
      m.parseExtract(
        JSON.stringify({
          type: 'FeatureCollection',
          asOf: new Date(now).toISOString(),
          provider,
          bbox: [106, 10, 107, 11],
          features: known
            ? [{ geometry: { type: 'Point', coordinates: [106.6, 10.8] }, properties: { kind: 'stop' } }]
            : [],
        }),
        provider,
        now,
      );
    const states: string[] = [];
    await m.transact('test-driver', (book: import('../src/services/roadMemory').Book) => {
      states.push(m.compare(book, p, 'stop', now));
      book.sources.osm = fixture('osm', true);
      states.push(m.record(book, p, 'stop', image));
      book.sources.osm = fixture('osm');
      book.sources.mapillary = fixture('mapillary');
      states.push(m.compare(book, p, 'stop', now), m.record(book, p, 'stop', image), m.record(book, p, 'stop', image));
      m.record(book, { ...p, at: now + 61000 }, 'stop', image);
      m.record(book, { ...p, heading: 180 }, 'stop');
      m.record(book, { ...p, at: now - 7200001 }, 'flood');
    });
    return { hits, states, bad, blocked: !!blocked };
  });
  expect(result).toEqual({
    hits: [false, false, true],
    states: ['pending', 'known', 'missing', 'saved', 'duplicate'],
    bad: null,
    blocked: false,
  });
  await page.reload();
  expect(
    await page.evaluate(async () => {
      const path = '/src/services/roadMemory.ts';
      const m = await import(path);
      const { marks } = await m.transact('test-driver');
      const other = await m.transact('other');
      const empty = await m.transact('test-driver', (b: { marks: unknown[] }) => {
        b.marks = [];
      });
      return [
        marks.length,
        marks[1].photos.length,
        marks[1].photos[0].image.startsWith('data:image/png'),
        other.marks.length,
        empty.marks.length,
      ];
    }),
  ).toEqual([2, 2, true, 0, 0]);
});

test('camera control records three frames and previews the mask for three seconds', async ({ page }) => {
  await page.goto('/');
  await page.evaluate(async () => {
    const load = (url: string) => import(/* @vite-ignore */ url);
    const React = (await load('/node_modules/.vite/deps/react.js')).default;
    const { createRoot } = (await load('/node_modules/.vite/deps/react-dom_client.js')).default;
    const { RoadMemory } = await load('/src/components/journey/RoadMemory.tsx');
    const node = document.createElement('div');
    node.style.cssText = 'position:fixed;inset:0;background:black;color:white;z-index:999999';
    document.body.append(node);
    const root = createRoot(node);
    const c = document.createElement('canvas');
    c.width = c.height = 100;
    Object.assign(c, { videoWidth: 100, videoHeight: 100 });
    const g = c.getContext('2d')!;
    g.fillStyle = 'red';
    g.fillRect(0, 0, 60, 60);
    const video = { current: c };
    const render = (scan: boolean) =>
      root.render(
        React.createElement(RoadMemory, {
          uid: 'road-test',
          onStatus: (text: string) => { document.body.dataset.memoryStatus = text; },
          video,
          motion: {
            fix: { latitude: 10.8, longitude: 106.6, accuracy: 5, timestamp: Date.now() },
            heading: { degrees: 20 },
            speedKmh: 0,
          },
          frame: scan
            ? {
                at: performance.now(),
                width: 100,
                height: 100,
                objects: [{ x: 0, y: 0, width: 80, height: 80, kind: 'stop sign' }],
              }
            : null,
        }),
      );
    render(false);
    window.addEventListener('test-scan', () => render(true));
  });
  await page.getByText('Mốc đường riêng', { exact: false }).click();
  await page.getByRole('checkbox', { name: /Ghi GPS/ }).check();
  for (let i = 0; i < 3; i++) {
    await page.evaluate(() => window.dispatchEvent(new Event('test-scan')));
    await page.waitForTimeout(160);
  }
  await expect(page.locator('body')).toHaveAttribute('data-memory-status', /Đã lưu trên máy/);
  await page.getByText('Xác nhận và hiện trên bản đồ').click();
  await expect(page.getByText('Ẩn mốc')).toBeVisible();
  await page.getByText('Xem ảnh 3 giây').click();
  const photo = page.getByAltText('Ảnh lọc màu');
  await expect(photo).toBeVisible();
  await page.waitForTimeout(2600);
  await expect(photo).toBeVisible();
  await expect(photo).toHaveCount(0, { timeout: 900 });
  await page.getByRole('button', { name: 'Xóa', exact: true }).click();
  await expect(page.getByText('0 mốc · Tọa độ nơi quan sát')).toBeVisible();
});

test('shares only opted-in evidence and recovers from a network failure', async ({ page }) => {
  await page.goto('/');
  const events: Record<string, unknown>[] = [];
  await page.route('**/road-memory/observe', async (route) => {
    const data = route.request().postDataJSON();
    events.push(data);
    if (events.length === 1) return route.abort();
    return route.fulfill({ json: { id: data.id, state: 'review', osm: 'miss', mapillary: 'miss' } });
  });
  const result = await page.evaluate(async () => {
    const load = (url: string) => import(/* @vite-ignore */ url);
    const { syncRoad } = await load('/src/services/roadCloud.ts');
    const { record, transact } = await load('/src/services/roadMemory.ts');
    sessionStorage.setItem('novaway_web_token', 'fixture');
    const uid = 'test-road-offline',
      tripId = crypto.randomUUID();
    const spot = { lat: 10.77, lng: 106.69, heading: 60, accuracy: 7, at: Date.now() };
    const controller = new AbortController();
    await transact(uid, (b: unknown) => record(b, spot, 'stop'));
    await syncRoad(uid, tripId, controller.signal);
    const obs = { ...spot, id: crypto.randomUUID(), mask: '01'.repeat(1152), state: 'waiting', kind: 'light' };
    await transact(uid, (b: unknown) => record(b, spot, 'light', undefined, obs));
    await syncRoad(uid, tripId, controller.signal).catch(() => null);
    const before = (await transact(uid)).marks[0].shared[0];
    await syncRoad(uid, tripId, controller.signal);
    const after = (await transact(uid)).marks[0].shared[0];
    return [before.state, after.state, after.mask === undefined];
  });
  expect(events).toHaveLength(2);
  expect(events[0]).toEqual(events[1]);
  expect(events[0]).toMatchObject({ kind: 'light', consent: true });
  expect(events[0]).not.toHaveProperty('image');
  expect(result).toEqual(['waiting', 'review', true]);
});

test('account consensus refreshes on verification and loss of a vote', async ({ page }) => {
  await page.goto('/');
  let polls = 0;
  await page.route('**/road-memory/status', (route) =>
    route.fulfill({
      json: {
        state: ++polls === 1 ? 'approved' : 'review',
        votes: polls === 1 ? 3 : 2,
        required: 3,
        trust: 80,
        osm: 'miss',
        mapillary: 'miss',
      },
    }),
  );
  const history = await page.evaluate(async () => {
    const load = (url: string) => import(/* @vite-ignore */ url);
    const { syncRoad } = await load('/src/services/roadCloud.ts');
    const { record, transact } = await load('/src/services/roadMemory.ts');
    sessionStorage.setItem('novaway_web_token', 'fixture');
    const uid = 'consensus',
      tripId = crypto.randomUUID();
    const spot = { lat: 10.77, lng: 106.69, heading: 60, accuracy: 7, at: Date.now() };
    await transact(uid, (b: unknown) =>
      record(b, spot, 'stop', undefined, { ...spot, id: crypto.randomUUID(), kind: 'stop', state: 'review' }),
    );
    const result = [];
    for (let i = 0; i < 2; i++) {
      await syncRoad(uid, tripId, new AbortController().signal);
      const { state, votes, required, trust } = (await transact(uid)).marks[0].shared[0];
      result.push([state, votes, required, trust]);
    }
    return result;
  });
  expect(history).toEqual([
    ['approved', 3, 3, 80],
    ['review', 2, 3, 80],
  ]);
});
