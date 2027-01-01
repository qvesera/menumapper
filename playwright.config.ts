import { defineConfig } from '@playwright/test';

const PORT = Number(process.env.E2E_PORT ?? 3312);
const BASE_URL = process.env.E2E_BASE_URL ?? `http://127.0.0.1:${PORT}`;

/**
 * Runs against a production build (`npm run start`) so the assertions match what
 * ships: same CSS chunking, same service worker registration path.
 *
 *   npm run test:e2e        # builds, starts the server, runs everything
 *   npm run test:e2e:only   # reuse an existing build / server
 *   npm run test:visual:update  # accept new screenshot baselines
 */
export default defineConfig({
  testDir: './tests',
  fullyParallel: false,
  workers: 1,
  forbidOnly: Boolean(process.env.CI),
  retries: 0,
  timeout: 60_000,
  expect: {
    timeout: 10_000,
    toHaveScreenshot: { maxDiffPixelRatio: 0.01, animations: 'disabled', caret: 'hide' },
  },
  reporter: [['list']],
  use: {
    baseURL: BASE_URL,
    viewport: { width: 430, height: 932 },
    deviceScaleFactor: 1,
    colorScheme: 'light',
    timezoneId: 'Asia/Kolkata',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  webServer: process.env.E2E_BASE_URL
    ? undefined
    : {
        command: `npm run start -- -p ${PORT}`,
        url: `${BASE_URL}/api/health`,
        // Never reuse a server: a stale process from an earlier run serves the old build.
        reuseExistingServer: false,
        timeout: 120_000,
      },
});
