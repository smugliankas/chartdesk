import { defineConfig, devices } from '@playwright/test';

// Click-through tests of the web app (e2e/*.e2e.ts): the real build in a real browser, with
// the market data made up in e2e/market.ts, so they need no network and give the same
// result every time. `npm run e2e` builds the app and runs them.
// Node's `process` (this file runs in Node), without adding Node's types to the app's type check.
declare const process: { env: Record<string, string | undefined> };

const PORT = 4173;

export default defineConfig({
  testDir: 'e2e',
  testMatch: '*.e2e.ts',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL: `http://127.0.0.1:${PORT}/`,
    viewport: { width: 1440, height: 900 },
    colorScheme: 'dark',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [
    {
      name: 'chromium',
      use: {
        ...devices['Desktop Chrome'],
        viewport: { width: 1440, height: 900 },
        // The tests read English texts: the app follows the browser's language on first start.
        locale: 'en-US',
        // A browser already on the machine instead of Playwright's own download, if given.
        launchOptions: process.env.E2E_CHROME ? { executablePath: process.env.E2E_CHROME } : {},
      },
    },
  ],
  webServer: {
    command: `npx vite build --logLevel warn && npx vite preview --host 127.0.0.1 --port ${PORT} --strictPort`,
    url: `http://127.0.0.1:${PORT}/`,
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
  },
});
