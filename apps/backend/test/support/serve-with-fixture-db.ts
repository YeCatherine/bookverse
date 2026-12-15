/**
 * Runs the real API against a throw-away MySQL for browser tests:
 *   npx ts-node test/support/serve-with-fixture-db.ts
 *
 * TEST_MYSQL_PORT (default 5309) - fixture MySQL port
 * PORT / CORS_ORIGIN               - API settings, as for main.ts
 * SEED_SAMPLE_CATALOG=true         - load the sample catalog before serving
 *
 * The database lives only as long as this process.
 */
import { DataSource } from 'typeorm';
import { dataSourceOptions } from '../../src/database/data-source-options';
import { seedCatalog } from '../../src/database/seed/seed';
import globalSetup from './global-setup';

async function main() {
  await globalSetup();
  if (process.env.SEED_SAMPLE_CATALOG === 'true') {
    const dataSource = await new DataSource(dataSourceOptions()).initialize();
    console.log('Seeded sample catalog:', await seedCatalog(dataSource));
    await dataSource.destroy();
  }
  // main.ts bootstraps the server on import, reading the MYSQL_* variables
  // that globalSetup has just exported.
  await import('../../src/main');
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
