export interface AppConfig {
  /** TCP port the HTTP server listens on. */
  port: number;
  /** Origins allowed by CORS. */
  corsOrigins: string[];
}

export const DEFAULT_PORT = 3000;
export const DEFAULT_CORS_ORIGINS = ['http://localhost:3030'];

/**
 * Reads the HTTP settings from the environment.
 *
 * PORT          - listening port, defaults to 3000.
 * CORS_ORIGIN   - comma-separated list of allowed origins, defaults to the
 *                 frontend dev server (http://localhost:3030).
 */
export function readAppConfig(env: NodeJS.ProcessEnv = process.env): AppConfig {
  return {
    port: parsePort(env.PORT),
    corsOrigins: parseOrigins(env.CORS_ORIGIN),
  };
}

function parsePort(raw: string | undefined): number {
  if (raw === undefined || raw.trim() === '') {
    return DEFAULT_PORT;
  }
  const port = Number(raw);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error(
      `PORT must be an integer between 1 and 65535, got "${raw}"`,
    );
  }
  return port;
}

function parseOrigins(raw: string | undefined): string[] {
  const origins = (raw ?? '')
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);
  return origins.length > 0 ? origins : [...DEFAULT_CORS_ORIGINS];
}
