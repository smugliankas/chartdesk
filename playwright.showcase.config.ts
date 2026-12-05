import { defineConfig } from '@playwright/test';
import base from './playwright.config';

// The README's screenshots (showcase/*.shot.ts): the real build, with made-up market data
// (showcase/market.ts), saved into docs/showcase/. `npm run showcase` makes them again.
export default defineConfig({
  ...base,
  testDir: 'showcase',
  testMatch: '*.shot.ts',
  fullyParallel: false,
  retries: 0,
  reporter: 'list',
  use: {
    ...base.use,
    timezoneId: 'America/New_York',
    locale: 'en-US',
    deviceScaleFactor: 2,
  },
  projects: [{ name: 'chromium', use: { ...base.projects![0].use, deviceScaleFactor: 2 } }],
});
