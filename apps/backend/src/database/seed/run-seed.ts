/**
 * npm run seed                        - load the sample catalog (idempotent)
 * npm run seed:reset -- --yes-reset   - empty every table, then load it;
 *   only for a loopback MYSQL_HOST and an allow-listed database name
 *   (see reset-guard.ts)
 */
import 'reflect-metadata';
import { config } from 'dotenv';
import { DataSource, MigrationExecutor } from 'typeorm';
import { dataSourceOptions } from '../data-source-options';
import { assertResetAllowed } from './reset-guard';
import { seedCatalog } from './seed';

config({ path: '.env' });

async function main() {
  const reset = process.argv.includes('--reset');
  const confirmReset = process.argv.includes('--yes-reset');
  if (reset) {
    // Refuse before connecting, so a wrong target is never touched.
    assertResetAllowed({
      confirmed: confirmReset,
      host: process.env.MYSQL_HOST,
      database: process.env.MYSQL_DATABASE,
      nodeEnv: process.env.NODE_ENV,
    });
  }
  // Like the API: pending migrations run first unless
  // DB_MIGRATIONS_RUN=false, in which case the schema is left alone.
  const dataSource = await new DataSource(
    dataSourceOptions(process.env),
  ).initialize();
  try {
    await refusePendingMigrations(dataSource);
    const result = await seedCatalog(dataSource, { reset, confirmReset });
    console.log(`Seeded sample catalog${reset ? ' after reset' : ''}:`, result);
  } finally {
    await dataSource.destroy();
  }
}

/** Seeding needs the current schema; never create it behind the user's back. */
async function refusePendingMigrations(dataSource: DataSource) {
  const pending = await new MigrationExecutor(
    dataSource,
  ).getPendingMigrations();
  if (pending.length > 0) {
    throw new Error(
      `${pending.length} migration${pending.length === 1 ? ' is' : 's are'} ` +
        'pending and DB_MIGRATIONS_RUN=false, ' +
        'so the seed will not change the schema. Run `npm run migration:run` ' +
        'first, or seed without DB_MIGRATIONS_RUN=false.',
    );
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
