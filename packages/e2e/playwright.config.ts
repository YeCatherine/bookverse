import { defineConfig, devices } from '@playwright/test';
import { E2E_TIMEZONE, FRONTEND_URL, frontendServer } from './env';

/** UI suite: the frontend against a fixture-backed mock of the REST API. */
export default defineConfig({
  testDir: './tests/ui',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: 0,
  reporter: [['list']],
  use: {
    timezoneId: E2E_TIMEZONE,
    baseURL: FRONTEND_URL,
    trace: 'retain-on-failure',
  },
  projects: [{ name: 'ui', use: { ...devices['Desktop Chrome'] } }],
  webServer: frontendServer,
});
