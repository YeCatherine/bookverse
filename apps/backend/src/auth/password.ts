import { hash, verify } from '@node-rs/argon2';

/** Shortest and longest password an account may use. */
export const PASSWORD_MIN_LENGTH = 12;
export const PASSWORD_MAX_LENGTH = 128;

/**
 * Hashes a password with Argon2id (the library default: m=19 MiB, t=2,
 * p=1, the OWASP minimum). The result embeds its own salt and settings.
 */
export function hashPassword(password: string): Promise<string> {
  return hash(password);
}

/** True when `password` matches `passwordHash`; false for any bad hash. */
export async function verifyPassword(
  passwordHash: string,
  password: string,
): Promise<boolean> {
  try {
    return await verify(passwordHash, password);
  } catch {
    return false;
  }
}

let dummyHash: Promise<string> | undefined;

/**
 * Spends the same time as checking a real password, so a sign-in with an
 * unknown email cannot be told apart from a wrong password by timing.
 */
export async function verifyAgainstDummy(password: string): Promise<false> {
  dummyHash ??= hash('bookverse-dummy-password-never-matches');
  await verifyPassword(await dummyHash, password);
  return false;
}
