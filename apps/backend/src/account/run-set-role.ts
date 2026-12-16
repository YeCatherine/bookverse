/**
 * npm run account:role -- --email <address> --role <reader|editor>
 *
 * Gives an existing account a role. Editors can create, edit and delete
 * books and authors; readers only manage their own library. The account
 * must already exist (sign up first).
 */
import 'reflect-metadata';
import { config } from 'dotenv';
import { DataSource } from 'typeorm';
import { dataSourceOptions } from '../database/data-source-options';
import { parseRoleArgs } from './role-args';

config({ path: '.env' });

async function main() {
  const { email, role } = parseRoleArgs(process.argv.slice(2));
  const dataSource = await new DataSource(
    dataSourceOptions(process.env),
  ).initialize();
  try {
    const result = await dataSource.query(
      'UPDATE account SET role = ? WHERE email = ?',
      [role, email],
    );
    if (result.affectedRows !== 1)
      throw new Error(`No account with email ${email}`);
    console.log(
      `${email} is now ${role === 'editor' ? 'an editor' : 'a reader'}`,
    );
  } finally {
    await dataSource.destroy();
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
