import { defineConfig, devices } from '@playwright/test';
import {
  E2E_TIMEZONE,
  API_BASE_URL,
  API_PORT,
  FIXTURE_CONTROL_PORT,
  FRONTEND_URL,
  TEST_MYSQL_PORT,
  frontendServer,
} from './env';

/**
 * Full-stack suite: the frontend against the real NestJS API backed by a
 * throw-away MySQL. Tests share one database, so they run one at a time
 * and reset it through the API before each test.
 */
export default defineConfig({
  testDir: './tests/fullstack',
  fullyParallel: false,
  workers: 1,
  forbidOnly: !!process.env.CI,
  retries: 0,
  reporter: [['list']],
  use: {
    timezoneId: E2E_TIMEZONE,
    baseURL: FRONTEND_URL,
    trace: 'retain-on-failure',
  },
  projects: [{ name: 'fullstack', use: { ...devices['Desktop Chrome'] } }],
  webServer: [
    {
      command: 'npx ts-node test/support/serve-with-fixture-db.ts',
      cwd: '../../apps/backend',
      url: `${API_BASE_URL}/`,
      env: {
        PORT: String(API_PORT),
        CORS_ORIGIN: FRONTEND_URL,
        TEST_MYSQL_PORT: String(TEST_MYSQL_PORT),
        FIXTURE_CONTROL_PORT: String(FIXTURE_CONTROL_PORT),
        ...(E2E_TIMEZONE ? { TZ: E2E_TIMEZONE } : {}),
      },
      // Never reuse: the suite deletes every record it can see, so it must
      // only ever talk to the API it started on the fixture database.
      reuseExistingServer: false,
      timeout: 180_000,
    },
    frontendServer,
  ],
});
