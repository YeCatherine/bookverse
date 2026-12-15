/**
 * Ports are configurable so several checkouts can run side by side.
 * FRONTEND_PORT: Next.js under test. API_PORT: the backend URL the
 * frontend is pointed at (mocked with page.route in the `ui` project).
 */
export const FRONTEND_PORT = Number(process.env.FRONTEND_PORT ?? 5301);
export const API_PORT = Number(process.env.API_PORT ?? 5302);
export const API_BASE_URL = `http://localhost:${API_PORT}`;
