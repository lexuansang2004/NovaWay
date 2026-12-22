import { expect, test, type Page } from '@playwright/test';
import { fixture } from './navigation-fixture';

const width = 720, height = 1280, fps = 30;
const measured = { near: 2.6, far: 14, width: 2.4, cameraHeight: 1.2, frontOffset: .5, vehicleWidth: .7 };
const pitch = .22, focal = 690;
const pitchSine = Math.sin(pitch), pitchCosine = Math.cos(pitch);

// Independent pinhole projection from measured world points into the test camera.
function pixel(east: number, forward: number, up = 0) {
  const down = measured.cameraHeight - up;
  const depth = forward * pitchCosine + down * pitchSine;
  return { x: width / 2 + focal * east / depth, y: height / 2 + focal * (down * pitchCosine - forward * pitchSine) / depth };
}
const markers = [
  pixel(-measured.width / 2, measured.near), pixel(measured.width / 2, measured.near),
  pixel(measured.width / 2, measured.far), pixel(-measured.width / 2, measured.far),
];

function targetAt(distance: number) {
  const bottom = pixel(0, distance).y;
  const top = pixel(0, distance, 1.4).y;
  const left = pixel(-.8, distance).x;
  return { kind: 'car', label: 'Ô tô', x: left, y: top, width: width - 2 * left, height: bottom - top };
}
const validationDistance = 6;
const staticBox = targetAt(validationDistance);
const movingBoxes = [11, 10, 9, 8, 7, 6, 5, 4].map(distance => ({
  box: targetAt(distance), gap: distance - measured.frontOffset,
}));

async function installPortraitScene(page: Page, virtualPlayback: boolean) {
  await page.addInitScript(({ width, height, fps, markers, staticBox, virtualPlayback }) => {
    interface Scene {
      showGround: boolean; approach: boolean; beta: number; kmh: number;
      opticalOnly: boolean; signal: string | null;
      box: typeof staticBox; expectedTtc: number | null;
    }
    const scene: Scene = { showGround: false, approach: false, beta: 90, kmh: 0, box: staticBox, expectedTtc: null, opticalOnly: false, signal: null };
    const virtualFrames = new WeakMap<HTMLVideoElement, HTMLCanvasElement>();
    if (virtualPlayback) {
      // Windows WebKit lacks a playable canvas camera stream. Retain its native dialog and Canvas paths.
      const drawImage = CanvasRenderingContext2D.prototype.drawImage;
      CanvasRenderingContext2D.prototype.drawImage = function (frame: CanvasImageSource, ...coordinates: number[]) {
        const source = frame instanceof HTMLVideoElement ? virtualFrames.get(frame) ?? frame : frame;
        Reflect.apply(drawImage, this, [source, ...coordinates]);
      };
    }
    const trialTones: number[] = [], completedTones: number[] = [];
    if (typeof AudioContext !== 'undefined') {
      const original = AudioContext.prototype.createOscillator;
      AudioContext.prototype.createOscillator = function () {
        const oscillator = original.call(this);
        const start = oscillator.start.bind(oscillator), stop = oscillator.stop.bind(oscillator);
        let timestamp = 0;
        oscillator.addEventListener('ended', () => completedTones.push(this.currentTime - timestamp));
        oscillator.start = (when = 0) => { timestamp = when; start(when); };
        oscillator.stop = (when = 0) => { if (when > timestamp) trialTones.push(Math.round(when - timestamp)); stop(when); };
        return oscillator;
      };
    }
    Object.assign(window, { portraitRoadScene: scene, trialTones, completedTones });
    const mediaDevices = navigator.mediaDevices ?? Object.create(null);
    if (!navigator.mediaDevices) Object.defineProperty(navigator, 'mediaDevices', { value: mediaDevices });
    Object.defineProperty(mediaDevices, 'getUserMedia', { value: async () => {
      const surface = document.createElement('canvas');
      surface.width = width;
      surface.height = height;
      const ctx = surface.getContext('2d')!;
      const paint = () => {
        ctx.fillStyle = scene.showGround ? '#25313c' : '#50372c';
        ctx.fillRect(0, 0, width, height);
        ctx.fillStyle = scene.showGround ? '#101f2b' : '#684638';
        ctx.fillRect(0, 0, width, height * .36);
        if (!scene.showGround) return;
        for (const mark of markers) {
          ctx.fillStyle = '#ffcf5e';
          ctx.fillRect(mark.x - 10, mark.y - 10, 20, 20);
        }
        ctx.fillStyle = '#128da5';
        const box = scene.box;
        ctx.fillRect(box.x, box.y, box.width, box.height);
        ctx.fillStyle = '#172b34';
        ctx.fillRect(box.x + box.width * .13, box.y + box.height * .17, box.width * .74, box.height * .35);
      };
      paint();
      const settings = () => ({ width, height, frameRate: fps, deviceId: 'portrait-fixed-rear', facingMode: 'environment' });
      if (virtualPlayback) {
        let active = true, openedAt: number | null = null;
        const track = Object.assign(new EventTarget(), {
          getSettings: settings, muted: false, stop: () => { active = false; window.clearInterval(timer); },
        });
        Object.defineProperty(track, 'readyState', { get: () => active ? 'live' : 'ended' });
        const timer = window.setInterval(paint, 1000 / fps);
        const stream = { getVideoTracks: () => [track], getTracks: () => [track] };
        const video = document.querySelector<HTMLVideoElement>('[data-testid="journey-camera-pane"] video')!;
        virtualFrames.set(video, surface);
        let srcObject: typeof stream | null = null;
        Object.defineProperties(video, {
          srcObject: { configurable: true, get: () => srcObject, set: value => { srcObject = value; } },
          readyState: { configurable: true, get: () => srcObject ? 4 : 0 },
          videoWidth: { configurable: true, get: () => srcObject ? width : 0 },
          videoHeight: { configurable: true, get: () => srcObject ? height : 0 },
          currentTime: { configurable: true, get: () => openedAt === null ? 0 : (performance.now() - openedAt) / 1000 },
          paused: { configurable: true, get: () => openedAt === null },
          play: { configurable: true, value: async () => { openedAt = performance.now(); } },
        });
        return stream;
      }
      const media = surface.captureStream(fps);
      const track = media.getVideoTracks()[0];
      Object.defineProperty(track, 'getSettings', { value: settings });
      const timer = window.setInterval(() => {
        if (track.readyState === 'ended') window.clearInterval(timer);
        else paint();
      }, 1000 / fps);
      return media;
    } });
  }, { width, height, fps, markers, staticBox, virtualPlayback });
  await page.route('**/src/services/roadObjectDetector.ts*', route => route.fulfill({
    contentType: 'application/javascript',
    body: `
      const moving = ${JSON.stringify(movingBoxes)}, stationary = ${JSON.stringify(staticBox)};
      const retreating = ${JSON.stringify([6, 6.7, 7.4, 8.1, 8.8, 9.5].map(targetAt))};
      export async function openRoadObjectDetector() {
        let index = 0;
        let retreatIndex = 0;
        let measurements = [];
        return {
          detect(_, at) {
            const scene = window.portraitRoadScene;
            if (!scene.showGround) return [];
            if (scene.signal) {
              if (scene.signal !== 'green-go') retreatIndex = 0;
              const box = scene.signal === 'green-go' ? retreating[Math.min(retreatIndex++, retreating.length - 1)] : stationary;
              scene.box = box;
              return [box, {kind:'traffic light',label:'Đèn giao thông',x:330,y:390,width:35,height:16,
                signalColor: scene.signal === 'red' ? 'red' : 'green'}];
            }
            if (!scene.approach) {
              index = 0;
              measurements = [];
              scene.box = stationary;
              scene.expectedTtc = null;
              return [stationary];
            }
            const reading = moving[Math.min(index++, moving.length - 1)];
            measurements = [...measurements.slice(-2), { at, gap: reading.gap }];
            if (measurements.length === 3) {
              const [a, b, c] = measurements;
              const closing = 1000 * ((a.gap - b.gap) / (b.at - a.at) + (b.gap - c.gap) / (c.at - b.at)) / 2;
              scene.expectedTtc = closing > 0 ? reading.gap / closing : null;
            }
            const box = scene.opticalOnly ? {...reading.box, y: stationary.y + stationary.height - reading.box.height} : reading.box;
            scene.box = box;
            return [box];
          },
          close() {}
        };
      }`,
  }));
}

async function startSensorFeed(page: Page) {
  await page.evaluate(() => {
    const app = window as unknown as { portraitRoadScene: { beta: number; kmh: number }; __navProbe: { success: PositionCallback } };
    function tick() {
      const scene = app.portraitRoadScene;
      const orientation = Object.assign(new Event('deviceorientationabsolute'), {
        alpha: 0, beta: scene.beta, gamma: 0, absolute: true,
      });
      window.dispatchEvent(orientation);
      app.__navProbe.success?.({
        timestamp: Date.now(),
        coords: { latitude: 10.77, longitude: 106.7, accuracy: 7, speed: scene.kmh / 3.6, heading: scene.kmh ? 0 : null },
      } as GeolocationPosition);
    }
    tick();
    window.setInterval(tick, 200);
  });
}

async function sceneState(page: Page, state: { kmh?: number; showGround?: boolean; beta?: number; approach?: boolean; opticalOnly?: boolean; signal?: string | null }) {
  await page.evaluate(update => {
    Object.assign((window as unknown as { portraitRoadScene: object }).portraitRoadScene, update);
  }, state);
}

test('portrait 720 × 1280 calibration recovers known ground distance and TTC after a 2.8 km/h check', async ({ page, browserName }, info) => {
  test.skip(process.env.VITE_ROAD_SCAN_ENABLED !== 'true', 'Requires road detection.');
  await page.setViewportSize({ width: 390, height: 740 });
  await installPortraitScene(page, browserName === 'webkit');
  const app = await fixture(page, { share: true, vehicleType: 'motorbike' });
  const camera = page.getByRole('region', { name: 'Camera trước đường' });
  const enable = camera.getByRole('button', { name: 'Bật camera sau' });
  const infoButton = camera.getByLabel('Thông tin camera', { exact: true });
  const readiness = camera.getByTestId('road-ttc-readiness');
  await enable.click();
  await startSensorFeed(page);
  await infoButton.click();
  await expect(camera.getByTestId('camera-track-format')).toHaveText('720 × 1280 · 30 FPS');
  await expect(camera.getByTestId('road-mount-estimated')).toHaveText('Ước tính mặc định');
  await camera.getByRole('button', { name: 'Hiệu chỉnh khoảng cách', exact: true }).click();

  const editor = page.getByRole('dialog', { name: 'Hiệu chỉnh khoảng cách camera' });
  const image = editor.getByRole('button', { name: 'Ảnh camera để chọn bốn mốc' });
  const save = editor.getByRole('button', { name: 'Lưu hiệu chỉnh' });
  await expect(editor.getByRole('heading')).toBeInViewport();
  await expect(save).toBeDisabled();
  await expect(image).toHaveAttribute('aria-disabled', 'false');
  await sceneState(page, { showGround: true });
  // Wait for a fresh colored frame to be painted by the synthetic camera.
  await expect.poll(async () => camera.locator('video').evaluate(element => element.currentTime)).toBeGreaterThan(.3);
  await editor.getByRole('button', { name: 'Chụp lại ảnh' }).click();
  await expect(image).toHaveAttribute('aria-disabled', 'false');
  const compact = (await image.boundingBox())!;
  expect(compact.height).toBeLessThan(300);
  await editor.getByRole('button', { name: 'Phóng ảnh' }).click();
  const size = (await image.boundingBox())!;
  expect(size.height).toBeGreaterThan(compact.height * 1.2);
  expect(size.width / size.height).toBeCloseTo(width / height, 2);
  for (const marker of markers) await image.click({ position: { x: size.width * marker.x / width, y: size.height * marker.y / height } });
  await editor.getByRole('button', { name: 'Thu ảnh' }).click();
  await expect(editor.getByRole('status')).toContainText('Đã chọn bốn mốc');
  for (const [key, value] of Object.entries(measured)) {
    await editor.locator(`input[name="${key}"]`).fill(String(value).replace('.', ','));
  }
  await editor.screenshot({ path: info.outputPath('portrait-calibration.png') });
  await save.click();
  await expect(editor).toHaveCount(0);
  await expect(camera.getByTestId('road-range-profile-status')).toHaveText('Đang ước tính khoảng cách theo hiệu chỉnh.');
  await expect(camera.getByTestId('road-mount-estimated')).toHaveCount(0);
  const overlay = camera.getByTestId('road-scan-overlay');
  const independentMeters = Math.hypot(validationDistance, measured.cameraHeight);
  await expect.poll(async () => {
    const text = await overlay.textContent();
    const meters = text?.match(/Cam ≈ (\d+(?:[,.]\d+)?) m/)?.[1];
    return meters ? Math.abs(Number(meters.replace(',', '.')) - independentMeters) : Infinity;
  }).toBeLessThan(.18);

  await sceneState(page, { kmh: 2.8 });
  await expect(readiness).toHaveAttribute('data-state', 'slow');
  await expect(camera.getByTestId('road-camera-speed')).toHaveText('2,8 km/h');
  await expect(overlay.getByTestId('road-ttc-badge')).toHaveText('TTC · <5 km/h');
  await sceneState(page, { kmh: 7.2, approach: true });
  const ttcBadge = overlay.getByTestId('road-ttc-badge');
  await expect.poll(() => page.evaluate(() => {
    const value = document.querySelector('[data-testid="road-ttc-badge"]')?.textContent?.match(/TTC ≈ (\d+(?:[,.]\d+)?) s/)?.[1];
    const expected = (window as unknown as { portraitRoadScene: { expectedTtc: number | null } }).portraitRoadScene.expectedTtc;
    return value && expected !== null ? Math.abs(Number(value.replace(',', '.')) - expected) : Infinity;
  })).toBeLessThan(.4);
  await expect(readiness).toHaveAttribute('data-state', 'ready');
  await infoButton.click();
  await camera.screenshot({ path: info.outputPath('portrait-ttc.png') });

  await sceneState(page, { beta: 96 });
  await expect(ttcBadge).toHaveText('TTC · Cam');
  await expect(overlay).not.toContainText('Cam ≈');
  await expect(camera.getByTestId('road-mount-estimated')).toHaveCount(0);
  await page.reload();
  await sceneState(page, { showGround: true });
  await enable.click();
  await startSensorFeed(page);
  await expect(overlay).toContainText('Cam ≈');
  expect(app.errors).toEqual([]);
});

for (const vehicleType of ['motorbike', 'car'] as const) {
  test(`automatic ${vehicleType} default fills the camera settings and shows trial range before any survey`, async ({ page, browserName }, info) => {
    test.skip(process.env.VITE_ROAD_SCAN_ENABLED !== 'true', 'Requires road detection.');
    await page.setViewportSize({ width: 390, height: 740 });
    await installPortraitScene(page, browserName === 'webkit');
    const app = await fixture(page, { share: true, vehicleType, voice: 'local' });
    const camera = page.getByRole('region', { name: 'Camera trước đường' });
    await camera.getByRole('button', { name: 'Bật camera sau' }).click();
    await sceneState(page, { beta: 90 - pitch * 180 / Math.PI, showGround: true });
    await startSensorFeed(page);
    const overlay = camera.getByTestId('road-scan-overlay');
    await expect(camera.getByTestId('road-mount-estimated')).toHaveText('Ước tính mặc định');
    await expect(overlay).toContainText('Cam thử ≈');
    await expect(overlay.locator('[data-road-band="red"],[data-road-band="yellow"]')).toHaveCount(0);
    await expect(overlay.locator('[data-road-trial-band="red"]')).toHaveCount(1);
    const infoButton = camera.getByLabel('Thông tin camera', { exact: true });
    await infoButton.click();
    const preset = camera.getByTestId('road-mount-preset');
    await expect(preset).toContainText(vehicleType === 'motorbike' ? 'Giữa tay lái' : 'Giữa kính lái');
    await camera.getByRole('button', { name: 'Hiệu chỉnh khoảng cách', exact: true }).click();
    const editor = page.getByRole('dialog');
    await expect(editor.locator('input[name="cameraHeight"]')).toHaveValue(vehicleType === 'motorbike' ? '1.15' : '1.35');
    await expect(editor.locator('input[name="frontOffset"]')).toHaveValue(vehicleType === 'motorbike' ? '0.55' : '1.6');
    await expect(editor.locator('input[name="vehicleWidth"]')).toHaveValue(vehicleType === 'motorbike' ? '0.75' : '1.8');
    await expect(editor.getByRole('button', { name: 'Lưu hiệu chỉnh' })).toBeDisabled();
    await editor.getByRole('button', { name: 'Đóng', exact: true }).click();
    await infoButton.click();
    await sceneState(page, { kmh: 7.2, approach: true, opticalOnly: true });
    await expect(overlay.getByTestId('road-ttc-badge')).toHaveText(/TTC thử ≈ .* s/);
    await expect(overlay.getByTestId('road-forward-target')).toHaveAttribute('data-ttc-source', 'optical');
    if (browserName === 'chromium') {
      await expect.poll(() => page.evaluate(() => (window as unknown as { trialTones: number[] }).trialTones)).toEqual([3]);
    }
    await camera.screenshot({ path: info.outputPath('default-mount-ttc.png') });
    if (browserName === 'chromium') {
      await expect.poll(() => page.evaluate(() => (window as unknown as { completedTones: number[] }).completedTones[0] ?? 0)).toBeGreaterThanOrEqual(2.9);
    }
    await expect(overlay.locator('[data-road-band="red"],[data-road-band="yellow"]')).toHaveCount(0);
    expect(app.errors).toEqual([]);
  });
}

test('default mount lead departure requires a red-green change and the same vehicle pulling away', async ({ page, browserName }) => {
  test.skip(process.env.VITE_ROAD_SCAN_ENABLED !== 'true', 'Requires road detection.');
  await page.setViewportSize({ width: 390, height: 740 });
  await installPortraitScene(page, browserName === 'webkit');
  await fixture(page, { share: true, vehicleType: 'motorbike', voice: 'local' });
  const camera = page.getByRole('region', { name: 'Camera trước đường' });
  await camera.getByRole('button', { name: 'Bật camera sau' }).click();
  await sceneState(page, { beta: 90 - pitch * 180 / Math.PI, showGround: true, signal: 'red' });
  await startSensorFeed(page);
  await expect(camera.getByTestId('road-mount-estimated')).toBeVisible();
  await expect(camera.getByTestId('road-scan-overlay').locator('[data-road-trial-band="red"]')).toHaveCount(1);
  await page.waitForTimeout(1800);
  await sceneState(page, { signal: 'green-stopped' });
  await page.waitForTimeout(1800);
  await expect(camera.getByTestId('road-approach-preview')).toHaveCount(0);
  await sceneState(page, { signal: 'green-go' });
  await expect(camera.getByTestId('road-approach-preview')).toHaveText('Xe phía trước di chuyển');
  await expect.poll(() => page.evaluate(() => (window as unknown as { __voiceProbe: { spoken: string[] } }).__voiceProbe.spoken)).toContain('Xe phía trước di chuyển.');
});
