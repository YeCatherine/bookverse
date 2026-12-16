import { defineConfig, devices } from '@playwright/test';
import {
  API_BASE_URL,
  API_PORT,
  E2E_TIMEZONE,
  FRONTEND_PORT,
  FRONTEND_URL,
  frontendServer,
} from './env';

/**
 * UI suite: the frontend against a fixture-backed fake of the API. Browser
 * requests are answered by `mockApi` (page.route), which tests can
 * override per case; the frontend's server-side requests reach the same
 * fake over HTTP (mock-api/server.js on API_PORT).
 */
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
  webServer: [
    {
      command: 'node mock-api/server.js',
      url: `${API_BASE_URL}/`,
      env: { API_PORT: String(API_PORT), FRONTEND_PORT: String(FRONTEND_PORT) },
      // Never reuse: anything else on API_PORT is not this fake.
      reuseExistingServer: false,
      timeout: 30_000,
    },
    frontendServer,
  ],
});
