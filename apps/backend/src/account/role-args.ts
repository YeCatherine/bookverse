import { ACCOUNT_ROLES, AccountRole } from './entities/account.entity';

export interface RoleChange {
  email: string;
  role: AccountRole;
}

/**
 * Reads `--email <address> --role <reader|editor>` for the account:role
 * command. Throws a message meant for the person running it.
 */
export function parseRoleArgs(argv: string[]): RoleChange {
  const value = (flag: string) => {
    const index = argv.indexOf(flag);
    return index >= 0 ? argv[index + 1] : undefined;
  };
  const email = value('--email')?.trim().toLowerCase();
  const role = value('--role');
  if (!email || !email.includes('@')) {
    throw new Error(
      'Usage: npm run account:role -- --email <address> --role <reader|editor>',
    );
  }
  if (!ACCOUNT_ROLES.includes(role as AccountRole)) {
    throw new Error(`--role must be one of: ${ACCOUNT_ROLES.join(', ')}`);
  }
  return { email, role: role as AccountRole };
}
