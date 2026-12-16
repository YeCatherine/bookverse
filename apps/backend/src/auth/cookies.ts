/** Returns the value of cookie `name` from a Cookie request header. */
export function readCookie(
  header: string | undefined,
  name: string,
): string | undefined {
  if (!header) return undefined;
  for (const part of header.split(';')) {
    const separator = part.indexOf('=');
    if (separator < 0) continue;
    if (part.slice(0, separator).trim() !== name) continue;
    const value = part.slice(separator + 1).trim();
    try {
      return decodeURIComponent(value);
    } catch {
      return undefined;
    }
  }
  return undefined;
}

export interface SessionCookieOptions {
  secure: boolean;
  /** Lifetime in seconds; 0 tells the browser to delete the cookie. */
  maxAgeSeconds: number;
}

/**
 * The Set-Cookie value for the session. HttpOnly keeps it away from page
 * scripts; SameSite=Lax keeps browsers from sending it with cross-site
 * POSTs, a first line of defence against CSRF.
 */
export function sessionCookie(
  name: string,
  value: string,
  { secure, maxAgeSeconds }: SessionCookieOptions,
): string {
  return [
    `${name}=${encodeURIComponent(value)}`,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
    `Max-Age=${maxAgeSeconds}`,
    ...(secure ? ['Secure'] : []),
  ].join('; ');
}
