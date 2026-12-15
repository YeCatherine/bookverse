import { defineConfig, devices } from '@playwright/test';
import { API_BASE_URL, FRONTEND_PORT } from './env';

export default defineConfig({
  testDir: './tests',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: 0,
  reporter: [['list']],
  use: {
    baseURL: `http://localhost:${FRONTEND_PORT}`,
    trace: 'retain-on-failure',
  },
  projects: [
    {
      name: 'ui',
      testDir: './tests/ui',
      use: { ...devices['Desktop Chrome'] },
    },
  ],
  webServer: {
    command: `npx next dev -p ${FRONTEND_PORT}`,
    cwd: '../../apps/frontend',
    url: `http://localhost:${FRONTEND_PORT}`,
    env: { NEXT_PUBLIC_API_BASE_URL: API_BASE_URL },
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
  },
});
