export interface AuthConfig {
  /** Name of the httpOnly cookie that carries the session token. */
  cookieName: string;
  /** Adds `Secure`, so the cookie only travels over HTTPS. */
  cookieSecure: boolean;
  /** How long a session lasts after sign-in, in milliseconds. */
  sessionTtlMs: number;
}

export const SESSION_COOKIE = 'bookverse_session';
export const SESSION_TTL_DAYS = 14;

/**
 * Reads the sign-in settings from the environment.
 *
 * SESSION_COOKIE_SECURE - "true" marks the cookie Secure (HTTPS only).
 *                         It is always Secure when NODE_ENV=production.
 */
export function readAuthConfig(
  env: NodeJS.ProcessEnv = process.env,
): AuthConfig {
  return {
    cookieName: SESSION_COOKIE,
    cookieSecure:
      env.SESSION_COOKIE_SECURE === 'true' || env.NODE_ENV === 'production',
    sessionTtlMs: SESSION_TTL_DAYS * 24 * 60 * 60 * 1000,
  };
}
