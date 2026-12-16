/**
 * Runs the real API against a throw-away MySQL for browser tests:
 *   npx ts-node test/support/serve-with-fixture-db.ts
 *
 * TEST_MYSQL_PORT (default 5309) - fixture MySQL port
 * PORT / CORS_ORIGIN               - API settings, as for main.ts
 * SEED_SAMPLE_CATALOG=true         - load the sample catalog before serving
 * FIXTURE_CONTROL_PORT             - also start the test-only control port
 *                                    (fixture-control.ts) on 127.0.0.1
 * DEMO_ACCOUNTS=true               - also create a demo reader and editor
 *                                    (reader@example.test and
 *                                    editor@example.test, password
 *                                    `bookverse-demo`) for local demos only
 *
 * The database lives only as long as this process.
 */
import { DataSource } from 'typeorm';
import { dataSourceOptions } from '../../src/database/data-source-options';
import { seedCatalog } from '../../src/database/seed/seed';
import { hashPassword } from '../../src/auth/password';
import globalSetup from './global-setup';
import { startFixtureControl } from './fixture-control';

/** Public demo password for the throw-away demo database (12+ characters). */
const DEMO_PASSWORD = 'bookverse-demo';

async function main() {
  await globalSetup();
  if (process.env.SEED_SAMPLE_CATALOG === 'true') {
    const dataSource = await new DataSource(dataSourceOptions()).initialize();
    console.log('Seeded sample catalog:', await seedCatalog(dataSource));
    await dataSource.destroy();
  }
  if (process.env.DEMO_ACCOUNTS === 'true') {
    // Synthetic accounts in a database that is deleted when this process
    // ends; never used outside a local demo.
    const dataSource = await new DataSource(dataSourceOptions()).initialize();
    const passwordHash = await hashPassword(DEMO_PASSWORD);
    for (const [email, displayName, role] of [
      ['reader@example.test', 'Demo Reader', 'reader'],
      ['editor@example.test', 'Demo Editor', 'editor'],
    ]) {
      await dataSource.query(
        'INSERT INTO account (email, displayName, passwordHash, role) VALUES (?, ?, ?, ?)',
        [email, displayName, passwordHash, role],
      );
    }
    await dataSource.destroy();
    console.log(
      `Demo accounts: reader@example.test and editor@example.test, password "${DEMO_PASSWORD}"`,
    );
  }
  if (process.env.FIXTURE_CONTROL_PORT) {
    await startFixtureControl(Number(process.env.FIXTURE_CONTROL_PORT));
  }
  // main.ts bootstraps the server on import, reading the MYSQL_* variables
  // that globalSetup has just exported.
  await import('../../src/main');
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
