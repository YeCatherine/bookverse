/**
 * `seed:reset` empties every table, so it only runs when all of these
 * hold:
 * - the caller confirmed it explicitly (`--yes-reset` on the CLI);
 * - the database server is on this machine (MYSQL_HOST is a loopback
 *   name or address);
 * - the database is one of the known local ones: `mydb` from
 *   apps/backend/.env.example, `bookverse_dev`, or the test fixture's
 *   `bookverse_test`;
 * - NODE_ENV is not "production".
 *
 * The host check cannot tell a remote database reached through an SSH
 * tunnel or port forward (it also answers on 127.0.0.1) from a local one.
 * The database-name allow-list and the explicit confirmation are the real
 * safeguards.
 */
export const RESETTABLE_DATABASES = ['mydb', 'bookverse_dev', 'bookverse_test'];
export const LOCAL_HOSTS = ['localhost', '127.0.0.1', '::1'];

export interface ResetTarget {
  confirmed: boolean;
  host: string | undefined;
  database: string | undefined;
  nodeEnv?: string;
}

/** Why a reset is refused, or null when it may run. */
export function resetRefusal(target: ResetTarget): string | null {
  const reasons: string[] = [];
  if (!target.confirmed) {
    reasons.push('it was not confirmed (pass --yes-reset)');
  }
  if (!LOCAL_HOSTS.includes(target.host ?? '')) {
    reasons.push(
      `MYSQL_HOST "${target.host ?? ''}" is not one of ${LOCAL_HOSTS.join(
        ', ',
      )}`,
    );
  }
  if (!RESETTABLE_DATABASES.includes(target.database ?? '')) {
    reasons.push(
      `database "${
        target.database ?? ''
      }" is not one of ${RESETTABLE_DATABASES.join(', ')}`,
    );
  }
  if (target.nodeEnv === 'production') {
    reasons.push('NODE_ENV is production');
  }
  return reasons.length > 0
    ? `Refusing to reset the database: ${reasons.join(
        '; ',
      )}. Nothing was changed.`
    : null;
}

export function assertResetAllowed(target: ResetTarget): void {
  const refusal = resetRefusal(target);
  if (refusal) {
    throw new Error(refusal);
  }
}
