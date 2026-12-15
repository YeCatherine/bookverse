/**
 * Ports are configurable so several checkouts can run side by side.
 * FRONTEND_PORT: Next.js under test. API_PORT: the backend URL the
 * frontend is pointed at (mocked in the `ui` suite, real in `fullstack`).
 * TEST_MYSQL_PORT: the throw-away MySQL behind the real API.
 */
export const FRONTEND_PORT = Number(process.env.FRONTEND_PORT ?? 5301);
export const API_PORT = Number(process.env.API_PORT ?? 5302);
export const TEST_MYSQL_PORT = Number(process.env.TEST_MYSQL_PORT ?? 5309);
export const FRONTEND_URL = `http://localhost:${FRONTEND_PORT}`;
export const API_BASE_URL = `http://localhost:${API_PORT}`;

/** Next.js dev server pointed at API_BASE_URL. */
export const frontendServer = {
  command: `npx next dev -p ${FRONTEND_PORT}`,
  cwd: '../../apps/frontend',
  url: FRONTEND_URL,
  env: { NEXT_PUBLIC_API_BASE_URL: API_BASE_URL },
  reuseExistingServer: !process.env.CI,
  timeout: 120_000,
};
