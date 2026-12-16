/**
 * npm run seed                        - load the sample catalog (idempotent)
 * npm run seed:reset -- --yes-reset   - empty every table, then load it;
 *   only for a loopback MYSQL_HOST and an allow-listed database name
 *   (see reset-guard.ts)
 */
import 'reflect-metadata';
import { config } from 'dotenv';
import { DataSource } from 'typeorm';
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
  const dataSource = await new DataSource({
    ...dataSourceOptions(process.env),
    migrationsRun: true,
  }).initialize();
  try {
    const result = await seedCatalog(dataSource, { reset, confirmReset });
    console.log(`Seeded sample catalog${reset ? ' after reset' : ''}:`, result);
  } finally {
    await dataSource.destroy();
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
