import { mkdirSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { isAbsolute, join, relative, resolve, sep } from 'node:path';
import { defineConfig, devices } from '@playwright/test';

// RDR-01B: reviewed fixtures only. Never inherit a deployed E2E target or owner profile.
const origin = 'http://127.0.0.1:5197';
const apiOrigin = 'http://127.0.0.1:5319';
const artifacts = resolve(process.env.NOVAWAY_FIXTURE_ARTIFACT_DIR
  ?? mkdtempSync(join(tmpdir(), 'novaway-fixture-')));
const inside = relative(resolve(import.meta.dirname, '../..'), artifacts);
if (!inside || (!isAbsolute(inside) && !inside.startsWith('..' + sep))) {
  throw new Error('Fixture artifacts must be outside the repository.');
}
mkdirSync(artifacts, { recursive: true });
process.env.NOVAWAY_FIXTURE_ARTIFACT_DIR = artifacts;
// Existing GPS fixture verifies that Socket.IO follows the configured API port.
process.env.QA_EXPECTED_API_ORIGIN = apiOrigin;

const suites = [
  'road-safety-preview.spec.ts',
  'road-safety-import.spec.ts',
  'traffic-sign-voice.spec.ts',
  'journey-sign-integration.fixture.spec.ts',
  'destination-navigation.fixture.spec.ts',
  'driving-assistant.fixture.spec.ts',
  'dashboard-holiday-lights.fixture.spec.ts',
  'permission-onboarding.fixture.spec.ts',
  'iphone-route-split.fixture.spec.ts',
  'field-test-reroute.fixture.spec.ts',
  'reuse-journey-location.fixture.spec.ts',
  'journey-guidance-hud.fixture.spec.ts',
  'device-motion.fixture.spec.ts',
  'trip-gps.fixture.spec.ts',
  'journey-privacy.fixture.spec.ts',
  ...(process.env.NOVAWAY_FIXTURE_FRIENDS === 'true' ? ['friends-vehicle-profile.fixture.spec.ts'] : []),
  'road-camera.fixture.spec.ts',
  'road-memory.fixture.spec.ts',
  'road-camera-portrait.fixture.spec.ts',
  'radar-simulator.fixture.spec.ts',
  'radar-journey-hud.fixture.spec.ts',
  'radar-voice.fixture.spec.ts',
  'journey-start.fixture.spec.ts',
  'ios-journey-update.fixture.spec.ts',
];

export default defineConfig({
  testDir: './e2e',
  testMatch: suites.map(suite => '**/e2e/' + suite),
  fullyParallel: false,
  forbidOnly: true,
  workers: 1,
  retries: 0,
  outputDir: join(artifacts, 'test-results'),
  reporter: [
    ['list'],
    ['json', { outputFile: join(artifacts, 'results.json') }],
    ['html', { outputFolder: join(artifacts, 'html'), open: 'never' }],
  ],
  use: {
    ...devices['Desktop Chrome'],
    channel: 'chrome',
    headless: true,
    baseURL: origin,
    serviceWorkers: 'block',
    launchOptions: {
      args: [
        // Order matters: remove implicit loopback bypass before allowing the QA port.
        // Using launch args avoids Playwright appending <-loopback> after our rule.
        '--proxy-server=http://127.0.0.1:9',
        '--proxy-bypass-list=<-loopback>;127.0.0.1:5197',
        '--disable-quic',
        '--enable-unsafe-swiftshader',
        '--log-net-log=' + join(artifacts, 'chrome-netlog-' + process.pid + '.json'),
      ],
    },
    trace: 'on',
    screenshot: 'on',
  },
  projects: [{ name: 'system-chrome-fixture' }],
  webServer: {
    command: 'pnpm exec vite --host 127.0.0.1 --port 5197 --strictPort',
    url: origin + '/journey-safety.html',
    reuseExistingServer: false,
    env: {
      COREPACK_ENABLE_NETWORK: '0',
      VITE_VEHICLE_ACCESS_ENABLED: process.env.NOVAWAY_FIXTURE_FRIENDS === 'true' ? 'true' : 'false',
      VITE_API_BASE_URL: apiOrigin + '/api',
      VITE_HERE_API_KEY: 'fixture-here-key-not-for-live-use',
      VITE_HERE_BASE_URL: '',
      VITE_LOCAL_NAVIGATION_ENABLED: 'true',
    },
  },
});
