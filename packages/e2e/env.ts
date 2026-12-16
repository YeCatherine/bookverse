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
 * FIXTURE_CONTROL_PORT: the full-stack API's test-only control port
 * (apps/backend/test/support/fixture-control.ts), for data the public API
 * cannot write, such as chapters.
 */
export const FIXTURE_CONTROL_PORT = Number(
  process.env.FIXTURE_CONTROL_PORT ?? 5304
);
export const FIXTURE_CONTROL_URL = `http://127.0.0.1:${FIXTURE_CONTROL_PORT}`;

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

/**
 * E2E_REUSE_FRONTEND=true lets a dev-mode run reuse a Next.js dev server
 * already listening on FRONTEND_PORT. Without it an occupied port fails the
 * run at once, so the suites never silently test another checkout's server
 * or an unrelated app. It must have been started with the same
 * NEXT_PUBLIC_API_BASE_URL. Production runs never reuse.
 */
export const REUSE_FRONTEND = process.env.E2E_REUSE_FRONTEND === 'true';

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
        reuseExistingServer: REUSE_FRONTEND,
        timeout: 120_000,
      };
