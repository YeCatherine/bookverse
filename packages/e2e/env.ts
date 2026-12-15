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

/**
 * E2E_TIMEZONE (an IANA name) runs the browser and the API process in
 * that time zone, to prove dates do not move between zones.
 */
export const E2E_TIMEZONE = process.env.E2E_TIMEZONE;

/**
 * E2E_FRONTEND=production runs `next build` + `next start` instead of
 * `next dev`, so the suites can check the bundle users actually get.
 * NEXT_PUBLIC_API_BASE_URL is inlined at build time, so it is passed to
 * the build step too. A production run never reuses a running server:
 * that could be a dev server with different behaviour.
 */
export const FRONTEND_MODE =
  process.env.E2E_FRONTEND === 'production' ? 'production' : 'dev';

/** Next.js server pointed at API_BASE_URL. */
export const frontendServer: {
  command: string;
  cwd: string;
  url: string;
  env: Record<string, string>;
  reuseExistingServer: boolean;
  timeout: number;
} =
  FRONTEND_MODE === 'production'
    ? {
        command: `npx next build && npx next start -p ${FRONTEND_PORT}`,
        cwd: '../../apps/frontend',
        url: FRONTEND_URL,
        env: {
          NEXT_PUBLIC_API_BASE_URL: API_BASE_URL,
          NEXT_TELEMETRY_DISABLED: '1',
        },
        reuseExistingServer: false,
        timeout: 300_000,
      }
    : {
        command: `npx next dev -p ${FRONTEND_PORT}`,
        cwd: '../../apps/frontend',
        url: FRONTEND_URL,
        env: { NEXT_PUBLIC_API_BASE_URL: API_BASE_URL },
        reuseExistingServer: !process.env.CI,
        timeout: 120_000,
      };
