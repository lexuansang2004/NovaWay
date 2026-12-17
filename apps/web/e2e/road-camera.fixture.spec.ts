import { expect, test, type Page } from '@playwright/test';
import qrcode from 'qrcode-generator';
import { createHash } from 'node:crypto';
import { fixture, sample, search } from './navigation-fixture';
import { closeJourneyInformation, openJourneyInformation, openMapDetails } from './map-test-controls';
import { ROAD_MARKER } from '../src/services/roadCamera';

interface CameraProbe {
  calls: MediaStreamConstraints[];
  tracks: MediaStreamTrack[];
  show: (scale: number) => void;
  release: () => void;
}
type FixtureWindow = Window & { roadCameraProbe: CameraProbe };

async function installCamera(page: Page, mode: 'live' | 'held' | 'denied' = 'live', syntheticDeviceId?: string) {
  const qr = qrcode(0, 'M');
  qr.addData(ROAD_MARKER);
  qr.make();
  const count = qr.getModuleCount();
  const matrix = Array.from({ length: count }, (_, y) =>
    Array.from({ length: count }, (_, x) => qr.isDark(y, x)));
  await page.addInitScript(({ matrix, mode, syntheticDeviceId }) => {
    let scale = 8;
    let release = () => {};
    const camera = { calls: [] as MediaStreamConstraints[], tracks: [] as MediaStreamTrack[],
      show: (next: number) => { scale = next; }, release: () => release() };
    Object.defineProperty(window, 'roadCameraProbe', { value: camera });
    Object.defineProperty(navigator.mediaDevices, 'getUserMedia', { value: async (options: MediaStreamConstraints) => {
      camera.calls.push(options);
      if (mode === 'denied') throw new DOMException('synthetic denied', 'NotAllowedError');
      const canvas = document.createElement('canvas');
      canvas.width = 640; canvas.height = 480;
      const ctx = canvas.getContext('2d')!;
      const paint = () => {
        ctx.fillStyle = '#fff';
        ctx.fillRect(0, 0, 640, 480);
        ctx.fillStyle = '#000';
        const size = scale * matrix.length;
        const left = 320 - size / 2, top = 240 - size / 2;
        for (const [y, row] of matrix.entries()) {
          for (const [x, dark] of row.entries()) {
            if (dark && scale > 0) ctx.fillRect(left + x * scale, top + y * scale, scale, scale);
          }
        }
      };
      paint();
      const media = canvas.captureStream(15);
      const track = media.getVideoTracks()[0];
      if (syntheticDeviceId) {
        const getSettings = track.getSettings.bind(track);
        Object.defineProperty(track, 'getSettings', { value: () => ({ ...getSettings(), deviceId: syntheticDeviceId }) });
      }
      camera.tracks.push(track);
      const timer = window.setInterval(() => {
        if (track.readyState === 'ended') window.clearInterval(timer);
        else paint();
      }, 70);
      if (mode === 'held') await new Promise<void>(resolve => { release = resolve; });
      return media;
    } });
  }, { matrix, mode, syntheticDeviceId });
}

const cameraPane = (page: Page) => page.getByRole('region', { name: 'Camera trước đường' });

const trackStates = (page: Page) => page.evaluate(() =>
  (window as FixtureWindow).roadCameraProbe.tracks.map(track => track.readyState));

test('mobile journey shows real QR geometry plus the existing GPS feed and keeps the map interactive and releases the track on stop', async ({ page }, testInfo) => {
  await page.setViewportSize({ width: 390, height: 720 });
  await installCamera(page);
  const app = await fixture(page, { share: true });
  await expect.poll(() => page.evaluate(() => (window as unknown as { __navProbe: { calls: number } }).__navProbe.calls)).toBe(1);
  const camera = cameraPane(page);
  const map = page.getByTestId('journey-map-pane');
  const [cameraBox, mapBox] = await Promise.all([camera.boundingBox(), map.boundingBox()]);
  expect(cameraBox!.y + cameraBox!.height).toBeCloseTo(mapBox!.y, 0);
  expect(mapBox!.height).toBeGreaterThan(cameraBox!.height);
  await expect(camera.getByTestId('road-camera-speed')).toHaveText('— km/h');
  await expect(camera.getByTestId('road-camera-range')).toHaveText('— m');
  expect(await trackStates(page)).toEqual([]);

  await sample(page, 10.77);
  await expect(camera.getByTestId('road-camera-speed')).toHaveText('7,2 km/h');
  await camera.getByRole('button', { name: 'Bật camera sau' }).click();
  await expect(camera.getByText('Đã thấy mốc · cần hiệu chuẩn')).toBeVisible();
  expect(await page.evaluate(() => (window as FixtureWindow).roadCameraProbe.calls)).toEqual([{
    audio: false,
    video: { facingMode: { exact: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } },
  }]);
  await camera.getByLabel('Hiệu chuẩn khoảng cách thử', { exact: true }).click();
  await camera.getByRole('button', { name: 'Hiệu chuẩn', exact: true }).click();
  await expect(camera.getByTestId('road-camera-range')).toHaveText('≈ 1 m');
  await page.evaluate(() => (window as FixtureWindow).roadCameraProbe.show(4));
  await expect(camera.getByTestId('road-camera-range')).toHaveText('≈ 2 m');
  expect(await camera.evaluate(element => element.scrollWidth <= element.clientWidth)).toBe(true);
  await map.getByRole('button', { name: 'Phóng to bản đồ' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  expect(await trackStates(page)).toEqual(['live']);
  await page.screenshot({ path: testInfo.outputPath('road-camera-mobile.png') });
  await page.clock.install();
  await page.clock.fastForward(16_000);
  await expect(camera.getByTestId('road-camera-speed')).toHaveText('— km/h');
  await page.evaluate(() => (window as FixtureWindow).roadCameraProbe.show(0));
  await expect(camera.getByTestId('road-camera-range')).toHaveText('— m');
  await camera.getByRole('button', { name: 'Tắt camera', exact: true }).click();
  await expect(camera).toBeVisible();
  expect(await trackStates(page)).toEqual(['ended']);
  expect(app.errors).toEqual([]);
  expect(app.requests).toEqual([]);
});

test('iPhone GPS controls remain reachable during a live camera and preserve the canvas and stream', async ({page}, info) => {
  await page.setViewportSize({ width: 375, height: 685 });
  await page.clock.setFixedTime(new Date('2026-12-06T19:18:00+07:00'));
  await page.addInitScript(() => {
    Object.defineProperty(window, 'documentPictureInPicture', { value: undefined });
  });
  await installCamera(page);
  await fixture(page, { share: false, locationPermission: 'prompt' });
  const camera = cameraPane(page), canvas = page.locator('canvas.maplibregl-canvas');
  await expect(canvas).toBeVisible();
  await canvas.evaluate(node => node.setAttribute('data-gps-test-canvas', 'original'));
  await camera.getByRole('button', { name: 'Bật camera sau', exact: true }).click();
  await expect(camera.getByRole('button', { name: 'Tắt camera', exact: true })).toBeVisible();
  await openJourneyInformation(page);
  const panel = page.getByRole('dialog', { name: 'Kết nối và GPS' });
  await expect(panel).toBeVisible();
  const rect = await panel.boundingBox();
  expect(rect).toEqual({ x: 0, y: 0, width: 375, height: 685 });
  await expect(panel.getByRole('button',{name:'Đóng thông tin chuyến đi'})).toBeFocused();
  await expect(panel.getByRole('status', { name: 'Kết nối chuyến đi' })).toBeVisible();
  await expect(panel.getByRole('button', { name: 'Đo tốc độ bằng GPS', exact: true })).toHaveCount(0);
  await closeJourneyInformation(page);
  await expect(page.getByLabel('Thông tin chuyến đi', { exact: true })).toBeFocused();
  const gps = page.getByTestId('journey-gps-controls');
  const gpsButton = gps.locator('summary');
  await gpsButton.click();
  const gpsPanel = page.getByRole('dialog', { name: 'Vị trí và GPS' });
  await expect(gpsPanel).toBeVisible();
  expect(await gpsPanel.boundingBox()).toEqual({ x: 0, y: 0, width: 375, height: 685 });
  const closeGps = gpsPanel.getByRole('button', { name: 'Đóng GPS chuyến đi' });
  await expect(closeGps).toBeFocused();
  await expect(gpsPanel.getByRole('button', { name: 'Kết thúc chuyến đi', exact: true })).toHaveCount(0);
  expect(await page.getByRole('button', { name: 'Kết thúc chuyến đi', exact: true }).evaluate(button => {
    const rect = button.getBoundingClientRect();
    return !!document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2)?.closest('dialog:modal');
  })).toBe(true);
  await gps.getByRole('button', { name: 'Đo tốc độ bằng GPS', exact: true }).click();
  await expect.poll(() => page.evaluate(() => (window as unknown as {__navProbe: {calls: number}}).__navProbe.calls)).toBe(1);
  await sample(page, 10.77);
  await expect(gps.getByLabel('Tốc độ thiết bị trong chuyến')).toHaveText('7.2 km/h');
  await page.screenshot({ path: info.outputPath('iphone-gps-live-camera.png') });
  await closeGps.click();
  await expect(gpsButton).toBeFocused();
  const night = page.getByTestId('map-details').locator('summary');
  await expect(night).toContainText('Ban đêm');
  await night.click();
  const mapDetails = page.getByRole('dialog', { name: 'Chi tiết bản đồ' });
  expect(await mapDetails.boundingBox()).toEqual({ x: 0, y: 0, width: 375, height: 685 });
  await expect(mapDetails.getByText(/Tự động · Ban đêm/)).toBeVisible();
  await page.screenshot({ path: info.outputPath('iphone-night-map-live-camera.png') });
  await page.keyboard.press('Escape');
  await expect(night).toBeFocused();
  await expect(page.getByRole('button', { name: 'Kết thúc chuyến đi', exact: true })).toBeVisible();
  expect(await page.evaluate(() => (window as unknown as {__navProbe: {calls: number}}).__navProbe.calls)).toBe(1);
  await expect(camera.getByTestId('road-camera-speed')).toHaveText('7,2 km/h');
  await expect(canvas).toHaveAttribute('data-gps-test-canvas','original');
  expect(await trackStates(page)).toEqual(['live']);
  await openJourneyInformation(page);
  await page.keyboard.press('Escape');
  await expect(panel).toBeHidden();
  await expect(camera.getByRole('button', {name:'Tắt camera'})).toBeVisible();
});

test('iPhone map details and voice-only guidance preserve a live camera and active route', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 685 });
  await page.clock.install();
  await installCamera(page);
  const app = await fixture(page, { share: false, voice: 'local' });
  const camera = cameraPane(page), map = page.getByTestId('journey-map-pane'), hud = page.getByTestId('journey-guidance-hud');
  const canvas = map.locator('canvas.maplibregl-canvas');
  await canvas.evaluate(node => node.setAttribute('data-guidance-test-canvas', 'original'));
  await camera.getByRole('button', { name: 'Bật camera sau' }).click();
  await expect(camera.getByRole('button', { name: 'Tắt camera', exact: true })).toBeVisible();

  await openMapDetails(page);
  const panel = page.getByRole('dialog', { name: 'Chi tiết bản đồ' });
  expect(await panel.boundingBox()).toEqual({ x: 0, y: 0, width: 375, height: 685 });
  await expect(panel.getByText(/giờ Việt Nam/)).toBeVisible();
  await expect(panel.getByText(/Tâm ngắm/)).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(panel).toBeHidden();
  await expect(page.getByTestId('map-details').locator('summary')).toBeFocused();

  await search(page);
  await page.getByRole('button', { name: 'Bắt đầu chỉ dẫn', exact: true }).click();
  await expect.poll(() => page.evaluate(() => (window as unknown as { __navProbe: { calls: number } }).__navProbe.calls)).toBe(1);
  await sample(page, 10.77);
  await expect(hud.getByTestId('guidance-distance')).toHaveText('110 m');
  const before = await map.boundingBox();
  const spoken = () => page.evaluate(() => (window as unknown as { __voiceProbe: { spoken: string[] } }).__voiceProbe.spoken);
  await hud.getByRole('button', { name: 'Giọng chỉ đường' }).click();
  await expect.poll(async () => (await spoken()).some(line => /rẽ phải ở giao lộ/i.test(line))).toBe(true);
  const playCount = (await spoken()).length;
  await hud.getByRole('button', { name: 'Ẩn chỉ dẫn' }).click();
  await expect(hud).toHaveCount(0);
  const restore = page.getByRole('button', { name: 'Hiện chỉ dẫn', exact: true });
  await expect(restore).toBeFocused();
  await expect(page.getByRole('button', { name: 'Giọng chỉ đường', exact: true })).toHaveAttribute('aria-pressed', 'true');
  expect((await map.boundingBox())!.height).toBeGreaterThan(before!.height + 35);
  await page.clock.fastForward(4000);
  await sample(page, 10.7708);
  await expect.poll(async () => (await spoken()).length).toBeGreaterThan(playCount);
  await restore.click();
  await expect(hud.getByTestId('guidance-distance')).toHaveText('20 m');
  await expect(hud.getByRole('button', { name: 'Ẩn chỉ dẫn' })).toBeFocused();
  await expect(canvas).toHaveAttribute('data-guidance-test-canvas', 'original');
  expect(await trackStates(page)).toEqual(['live']);
  expect(app.requests).toHaveLength(2);
  expect(app.errors).toEqual([]);
});

test('stops a stream that resolves after cancelling the camera request', async ({ page }) => {
  await installCamera(page, 'held');
  await fixture(page);
  const camera = cameraPane(page);
  await camera.getByRole('button', { name: 'Bật camera sau' }).click();
  await expect(camera.getByRole('button', { name: 'Hủy mở camera' })).toBeVisible();
  await camera.getByRole('button', { name: 'Hủy mở camera' }).click();
  await page.evaluate(() => (window as FixtureWindow).roadCameraProbe.release());
  await expect.poll(() => trackStates(page)).toEqual(['ended']);
});

test('backgrounding releases camera, and returning leaves camera off', async ({ page }) => {
  await installCamera(page);
  await fixture(page);
  const camera = cameraPane(page);
  await camera.getByRole('button', { name: 'Bật camera sau' }).click();
  await expect(camera.getByRole('button', { name: 'Tắt camera', exact: true })).toBeVisible();
  await page.evaluate(() => {
    Object.defineProperty(document, 'hidden', { configurable: true, value: true });
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await expect(camera.getByText('Camera đã tắt khi bạn rời màn hình.')).toBeVisible();
  expect(await trackStates(page)).toEqual(['ended']);
  await page.evaluate(() => {
    Object.defineProperty(document, 'hidden', { configurable: true, value: false });
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await expect(camera.getByRole('button', { name: 'Bật camera sau', exact: true })).toBeVisible();
});

test('permission denial does not display a distance', async ({ page }) => {
  await installCamera(page, 'denied');
  await fixture(page);
  const camera = cameraPane(page);
  await camera.getByRole('button', { name: 'Bật camera sau' }).click();
  await expect(camera.getByText(/Camera bị chặn.*Cài đặt/)).toBeVisible();
  await expect(camera.getByTestId('road-camera-range')).toHaveText('— m');
  expect(await trackStates(page)).toEqual([]);
});

test('leaving the full trip keeps the map and stops the camera track', async ({ page }) => {
  await installCamera(page);
  await fixture(page);
  const camera = cameraPane(page);
  await camera.getByRole('button', { name: 'Bật camera sau' }).click();
  await expect(camera.getByRole('button', { name: 'Tắt camera', exact: true })).toBeVisible();
  await page.evaluate(() => {
    window.history.pushState({}, '', '/vehicles');
    window.dispatchEvent(new PopStateEvent('popstate'));
  });
  await expect(camera).toHaveCount(0);
  await expect(page.getByTestId('compact-journey')).toBeVisible();
  expect(await trackStates(page)).toEqual(['ended']);
});

test('wide cockpit shows camera on the left and reflows on a landscape phone without replacing the stream or map', async ({ page }, testInfo) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await installCamera(page);
  const app = await fixture(page);
  const camera = cameraPane(page);
  await camera.getByRole('button', { name: 'Bật camera sau' }).click();
  await expect(camera.getByRole('button', { name: 'Tắt camera', exact: true })).toBeVisible();
  const map = page.getByTestId('journey-map-pane');
  const canvas = map.locator('canvas.maplibregl-canvas');
  await expect(canvas).toBeVisible();
  await canvas.evaluate(element => element.setAttribute('data-camera-test-original', 'true'));
  const [cameraBox, mapBox] = await Promise.all([camera.boundingBox(), map.boundingBox()]);
  expect(cameraBox!.x + cameraBox!.width).toBeCloseTo(mapBox!.x, 0);
  expect(cameraBox!.y).toBeCloseTo(mapBox!.y, 0);
  expect(mapBox!.width / cameraBox!.width).toBeCloseTo(2, 1);
  await map.getByRole('button', { name: 'Phóng to bản đồ' }).click();
  await search(page);
  await page.getByRole('button', { name: 'Bắt đầu chỉ dẫn', exact: true }).click();
  await sample(page, 10.77);
  await expect(map.getByTestId('journey-guidance-hud')).toBeVisible();
  await expect(camera.getByRole('button', { name: 'Tắt camera', exact: true })).toBeVisible();
  await page.screenshot({ path: testInfo.outputPath('road-camera-wide.png') });

  await page.setViewportSize({ width: 844, height: 390 });
  const [shortCamera, shortMap] = await Promise.all([camera.boundingBox(), map.boundingBox()]);
  const shortHud = await page.getByTestId('journey-guidance-hud').boundingBox();
  expect(shortCamera!.y + shortCamera!.height).toBeLessThan(shortHud!.y);
  expect(shortHud!.y + shortHud!.height).toBeLessThan(shortMap!.y);
  expect(shortMap!.height).toBeGreaterThan(shortCamera!.height);
  await expect(canvas).toHaveAttribute('data-camera-test-original', 'true');
  await map.getByRole('button', { name: 'Phóng to bản đồ' }).click();
  expect(await trackStates(page)).toEqual(['live']);
  expect(app.errors).toEqual([]);
});

test('active camera is stopped when confirming end from the map pane', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 720 });
  await installCamera(page);
  const app = await fixture(page, { endSuccess: true });
  const camera = cameraPane(page);
  await camera.getByRole('button', { name: 'Bật camera sau' }).click();
  await expect(camera.getByRole('button', { name: 'Tắt camera', exact: true })).toBeVisible();
  const map = page.getByTestId('journey-map-pane');
  await map.getByRole('button', { name: 'Kết thúc chuyến đi', exact: true }).click();
  expect(await trackStates(page)).toEqual(['live']);
  await map.getByRole('button', { name: 'Xác nhận kết thúc', exact: true }).click();
  await expect.poll(() => trackStates(page)).toEqual(['ended']);
  await expect(camera).toHaveCount(0);
  expect(app.requests.filter(request => request.path.endsWith('/end'))).toHaveLength(1);
});

test('the selected trip vehicle anchors the scan scene while switching views keeps the same camera and map', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await installCamera(page);
  const app = await fixture(page, { vehiclePhoto: true });
  const camera = cameraPane(page);
  const map = page.getByTestId('journey-map-pane');
  const scene = camera.getByTestId('road-scan-scene');
  const own = scene.getByRole('img', { name: 'Xe mẫu QA · Mô hình 3D minh họa' });

  await expect(camera.getByTestId('road-camera-own-vehicle')).toHaveCount(0);
  await camera.getByRole('button', { name: 'Bật camera sau' }).click();
  await expect(own).toBeVisible();
  const [stage, photo] = await Promise.all([scene.boundingBox(), own.boundingBox()]);
  expect(photo!.x + photo!.width / 2).toBeCloseTo(stage!.x + stage!.width / 2, 0);
  expect(photo!.y).toBeGreaterThan(stage!.y + stage!.height * 0.42);
  const firstFace = await own.locator('polygon').last().getAttribute('points');
  expect(photo!.width).toBeGreaterThan(stage!.width * 0.3);
  await page.evaluate(() => window.dispatchEvent(new DeviceOrientationEvent('deviceorientationabsolute',
    { alpha: 90, beta: 90, gamma: 0, absolute: true })));
  await expect(own).toHaveAttribute('data-heading', '270');
  await expect(own.locator('polygon').last()).not.toHaveAttribute('points', firstFace!);
  await expect(scene.getByTestId('road-camera-speed')).toHaveText('— km/h');
  await expect(map.locator('canvas.maplibregl-canvas')).toBeVisible();

  await camera.getByRole('button', { name: 'Video', exact: true }).click();
  await expect(scene).toHaveCount(0);
  await expect(camera.getByText('Đã thấy mốc · cần hiệu chuẩn')).toBeVisible();
  await camera.getByRole('button', { name: 'Sơ đồ', exact: true }).click();
  await expect(own).toBeVisible();

  await page.setViewportSize({ width: 390, height: 720 });
  const [mobileScene, mobilePhoto, mobileMap] = await Promise.all([
    scene.boundingBox(), own.boundingBox(), map.boundingBox(),
  ]);
  expect(mobilePhoto!.x + mobilePhoto!.width / 2).toBeCloseTo(mobileScene!.x + mobileScene!.width / 2, 0);
  expect(mobileScene!.y + mobileScene!.height).toBeLessThanOrEqual(mobileMap!.y);
  expect(await trackStates(page)).toEqual(['live']);
  await camera.getByLabel('Hiệu chuẩn khoảng cách thử', { exact: true }).click();
  await expect(scene).toHaveCount(0);
  await expect(camera.getByLabel('Khoảng cách đã đo (m)')).toBeVisible();
  expect(app.errors).toEqual([]);
});

test('camera track diagnostics do not restart capture or pause detection', async ({ page }) => {
  test.skip(process.env.VITE_ROAD_SCAN_ENABLED !== 'true', 'The on-device road detector must be enabled for this fixture.');
  await page.setViewportSize({ width: 390, height: 740 });
  await page.route('**/here/**', request => request.fulfill({ status: 503, body: '' }));
  await installCamera(page);
  await fixture(page);
  const camera = cameraPane(page);
  await camera.getByRole('button', { name: 'Bật camera sau' }).click();
  await expect(camera.getByTestId('road-scan-status')).toHaveAttribute('data-state', 'running');
  await camera.getByLabel('Thông tin camera', { exact: true }).click();
  await expect(camera.getByTestId('camera-track-format')).toHaveText(/640 × 480 · 15 FPS/);
  await expect(camera.getByTestId('road-range-profile-status')).toHaveText('Cần hiệu chỉnh camera để đo khoảng cách.');
  await expect(camera.getByText('Xe chưa có hồ sơ giá gắn')).toHaveCount(0);
  await expect(camera.getByText(/siết giá đỡ/)).toBeVisible();
  await expect(camera.getByTestId('road-scan-status')).toHaveAttribute('data-state', 'running');
  await expect(camera.getByRole('button', { name: 'Tạm dừng quét' })).toBeVisible();
  expect(await trackStates(page)).toEqual(['live']);
});

async function installDetectionSequence(page: Page) {
  await page.route('**/src/services/roadObjectDetector.ts*', route => route.fulfill({
    contentType: 'application/javascript',
    body: `
      export async function openRoadObjectDetector() {
        let frame = 0;
        let previousScene;
        const box = (x, bottom, kind = 'car', label = 'Ô tô') => ({
          kind, label, x, y: 110, width: 50, height: bottom - 110
        });
        return {
          detect() {
            const scene = window.roadWarningScene;
            if (scene !== previousScene) frame = 0;
            previousScene = scene;
            if (scene === 'crowd') return [100, 170, 240, 310, 380].map(x => box(x, 270, 'person', 'Người'));
            if (scene === 'closing') return [box(295, 480 * [.60, .65, .70, .75, .80][Math.min(frame++, 4)]),
              box(370, 330, 'motorcycle', 'Xe máy')];
            if (scene === 'long-zones') {
              const bottom = meters => 480 * (.85 - (meters - 2) * .5 / 118);
              return [box(135, bottom(40)), box(295, bottom(70)), box(435, bottom(105))];
            }
            if (['red', 'green-stopped', 'green-go'].includes(scene)) {
              const bottom = scene === 'green-go' ? [.70, .67, .63, .59, .56][Math.min(frame++, 4)] : .73;
              return [box(295, 480 * bottom), { kind: 'traffic light', label: 'Đèn giao thông',
                x: 290, y: 45, width: 60, height: 17, signalColor: scene === 'red' ? 'red' : 'green' }];
            }
            return [box(295, 250)];
          },
          close() {}
        };
      }`,
  }));
}

const cameraSpeech = (page: Page) => page.evaluate(() =>
  (window as unknown as { __voiceProbe: { spoken: string[] } }).__voiceProbe.spoken);

const fixtureRange = {
  camera_hash: createHash('sha256').update('novaway:mount:v1:fixture-road-camera').digest('hex'),
  frame_width: 640, frame_height: 480, screen_angle: 0 as const, zoom: null, beta: 90, gamma: 0,
  ground: { near: 2, far: 12, width: 4, cameraHeight: 1, frontOffset: .5 },
  corners: [{ x: .16, y: .85 }, { x: .84, y: .85 }, { x: .84, y: .35 }, { x: .16, y: .35 }],
};

async function installCameraMotion(page: Page, speed: number) {
  await page.evaluate(initialSpeed => {
    const read = () => {
      window.dispatchEvent(new DeviceOrientationEvent('deviceorientationabsolute', { alpha: 0, beta: 90, gamma: 0, absolute: true }));
      (window as unknown as { __navProbe: { success: PositionCallback } }).__navProbe.success?.({
        timestamp: Date.now(),
        coords: { latitude: 10.77, longitude: 106.7, accuracy: 5, speed: initialSpeed, heading: initialSpeed ? 0 : null },
      } as GeolocationPosition);
    };
    read();
    window.setInterval(read, 300);
  }, speed);
}

async function installToneProbe(page: Page) {
  await page.addInitScript(() => {
    const durations: number[] = [];
    const probe = { durations, finished: 0 };
    Object.assign(window, { roadToneProbe: probe });
    const tone = AudioContext.prototype.createOscillator;
    AudioContext.prototype.createOscillator = function () {
      const oscillator = tone.call(this);
      oscillator.addEventListener('ended', () => { probe.finished++; });
      const start = oscillator.start.bind(oscillator), stop = oscillator.stop.bind(oscillator);
      let started = 0;
      oscillator.start = (when = 0) => { started = when; start(when); };
      oscillator.stop = (when = 0) => {
        if (when > started) durations.push(when - started);
        stop(when);
      };
      return oscillator;
    };
  });
}

const toneDurations = (page: Page) => page.evaluate(() =>
  (window as unknown as { roadToneProbe: { durations: number[] } }).roadToneProbe.durations.map(Math.round));

test('camera warns once for a sustained crowd without inventing a range and stops when scanning pauses', async ({ page }) => {
  test.skip(process.env.VITE_ROAD_SCAN_ENABLED !== 'true', 'Requires the road scan cockpit.');
  await page.setViewportSize({ width: 390, height: 740 });
  await installCamera(page);
  await installDetectionSequence(page);
  await fixture(page, { voice: 'local', controlledSpeech: true });
  await page.evaluate(() => Object.assign(window, { roadWarningScene: 'crowd' }));
  const camera = cameraPane(page);
  await camera.getByRole('button', { name: 'Bật camera sau' }).click();
  await expect(camera.getByTestId('road-scan-overlay')).toHaveAttribute('data-object-count', '3');
  await expect(camera.getByTestId('road-scan-status')).toContainText('Nhiều vật thể phía trước · 5');
  await expect(camera.getByTestId('road-scan-overlay')).not.toContainText('≈');
  await expect(camera.getByTestId('road-ttc-badge').first()).toHaveText('TTC —');
  await expect.poll(() => cameraSpeech(page)).toEqual(['Nhiều vật thể phía trước. Hãy chú ý quan sát.']);
  await camera.getByRole('button', { name: 'Tạm dừng quét' }).click();
  await expect(camera.getByTestId('road-scan-overlay')).toHaveCount(0);
  await expect.poll(() => page.evaluate(() =>
    (window as unknown as { __voiceProbe: { canceled: number } }).__voiceProbe.canceled)).toBe(1);
});

test('calibrated GPS movement places TTC on the correct red box and schedules one 3-second tone', async ({ page }, info) => {
  test.skip(process.env.VITE_ROAD_SCAN_ENABLED !== 'true', 'Requires the road scan cockpit.');
  await page.setViewportSize({ width: 390, height: 740 });
  await installCamera(page, 'live', 'fixture-road-camera');
  await installDetectionSequence(page);
  await installToneProbe(page);
  await fixture(page, { voice: 'local', share: true, rangeProfile: fixtureRange });
  const camera = cameraPane(page);
  await camera.getByRole('button', { name: 'Bật camera sau' }).click();
  await installCameraMotion(page, 2);
  const overlay = camera.getByTestId('road-scan-overlay');
  const target = overlay.getByTestId('road-forward-target');
  await expect(overlay).toContainText('Cam ≈');
  await expect(camera.getByTestId('road-camera-speed')).toContainText(/7,2 km\/h/);
  expect(await toneDurations(page)).toEqual([]);
  await page.evaluate(() => Object.assign(window, { roadWarningScene: 'closing' }));
  await expect(target.getByTestId('road-ttc-badge')).toHaveText(/TTC ≈ .* s/);
  await expect(target).toHaveAttribute('data-road-band', 'red');
  await expect(overlay.locator(':scope > g:not([data-testid])').getByTestId('road-ttc-badge')).toHaveText('TTC —');
  await camera.screenshot({ path: info.outputPath('calibrated-camera-ttc.png') });
  await expect.poll(() => toneDurations(page)).toEqual([3]);
  await expect.poll(() => page.evaluate(() =>
    (window as unknown as { roadToneProbe: { finished: number } }).roadToneProbe.finished)).toBe(1);
  await expect(target).toHaveCount(0);
  await expect(overlay.locator('[data-road-band="red"]').first()).toBeVisible();
  expect(await toneDurations(page)).toEqual([3]);
});

test('a stopped camera colors both measured distance zones without a tone', async ({ page }) => {
  test.skip(process.env.VITE_ROAD_SCAN_ENABLED !== 'true', 'Requires the road scan cockpit.');
  await page.setViewportSize({ width: 390, height: 740 });
  await installCamera(page, 'live', 'fixture-road-camera');
  await installDetectionSequence(page);
  await installToneProbe(page);
  await fixture(page, { voice: 'local', share: true, rangeProfile: {
    ...fixtureRange, ground: { ...fixtureRange.ground, far: 120 },
  } });
  await page.evaluate(() => Object.assign(window, { roadWarningScene: 'long-zones' }));
  const camera = cameraPane(page);
  await camera.getByRole('button', { name: 'Bật camera sau' }).click();
  await installCameraMotion(page, 0);
  const overlay = camera.getByTestId('road-scan-overlay');
  await expect(overlay.locator('[data-road-band="red"]')).toHaveCount(1);
  await expect(overlay.locator('[data-road-band="yellow"]')).toHaveCount(1);
  await expect(overlay.locator('[data-road-band="none"]')).toHaveCount(1);
  expect(await toneDurations(page)).toEqual([]);
});

test('lead departure voice waits for a confirmed green and movement while the phone remains stopped', async ({ page }) => {
  test.skip(process.env.VITE_ROAD_SCAN_ENABLED !== 'true', 'Requires the road scan cockpit.');
  await page.setViewportSize({ width: 390, height: 740 });
  await installCamera(page, 'live', 'fixture-road-camera');
  await installDetectionSequence(page);
  await fixture(page, { voice: 'local', share: true, rangeProfile: fixtureRange });
  await page.evaluate(() => Object.assign(window, { roadWarningScene: 'red' }));
  const camera = cameraPane(page);
  await camera.getByRole('button', { name: 'Bật camera sau' }).click();
  await installCameraMotion(page, 0);
  await expect(camera.getByTestId('road-camera-speed')).toHaveText('0 km/h');
  await expect(camera.getByTestId('road-scan-overlay').locator('[data-road-band="red"]')).toHaveCount(1);
  await page.waitForTimeout(1600);
  await page.evaluate(() => Object.assign(window, { roadWarningScene: 'green-stopped' }));
  await page.waitForTimeout(1600);
  expect(await cameraSpeech(page)).toEqual([]);
  await page.evaluate(() => Object.assign(window, { roadWarningScene: 'green-go' }));
  await expect(camera.getByTestId('road-approach-preview')).toHaveText('Xe phía trước di chuyển');
  await expect.poll(() => cameraSpeech(page)).toEqual(['Xe phía trước di chuyển.']);
});

test('a driver can save surveyed ground markers without an existing server profile', async ({ page }) => {
  test.skip(process.env.VITE_ROAD_SCAN_ENABLED !== 'true', 'Requires the road scan cockpit.');
  await page.setViewportSize({ width: 390, height: 740 });
  await installCamera(page, 'live', 'fixture-road-camera');
  await installDetectionSequence(page);
  await fixture(page, { share: true });
  const camera = cameraPane(page);
  await camera.getByRole('button', { name: 'Bật camera sau' }).click();
  await installCameraMotion(page, 0);
  await camera.getByLabel('Thông tin camera', { exact: true }).click();
  await camera.getByRole('button', { name: 'Hiệu chỉnh khoảng cách', exact: true }).click();
  const editor = page.getByRole('dialog');
  const image = editor.getByRole('button', { name: 'Ảnh camera để chọn bốn mốc' });
  const size = (await image.boundingBox())!;
  for (const point of fixtureRange.corners) await image.click({ position: { x: size.width * point.x, y: size.height * point.y } });
  for (const [name, value] of Object.entries({ ...fixtureRange.ground, vehicleWidth: .7 })) {
    await editor.locator('input[name="' + name + '"]').fill(String(value));
  }
  await editor.getByRole('button', { name: 'Lưu hiệu chỉnh' }).click();
  await expect(editor).toHaveCount(0);
  await expect(camera.getByTestId('road-range-profile-status')).toHaveText('Đang ước tính khoảng cách theo hiệu chỉnh.');
  await expect(camera.getByTestId('road-scan-overlay')).toContainText('Cam ≈');
  await camera.getByRole('button', { name: 'Tắt camera' }).click();
  await camera.getByRole('button', { name: 'Bật camera sau' }).click();
  await expect(camera.getByTestId('road-scan-overlay')).toContainText('Cam ≈');
});

test('a saved processed vehicle photo appears even when there is no overhead image', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 720 });
  await installCamera(page);
  await fixture(page, { vehiclePhoto: 'cutout' });
  await cameraPane(page).getByRole('button', { name: 'Bật camera sau' }).click();
  const vehicle = page.getByTestId('road-camera-own-vehicle');
  await expect(vehicle.getByRole('img', { name: 'Xe mẫu QA' })).toBeVisible();
  await expect(vehicle.locator('.road-scan-vehicle-placeholder')).toHaveCount(0);
});
