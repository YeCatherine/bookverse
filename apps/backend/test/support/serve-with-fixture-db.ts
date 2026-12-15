/**
 * Runs the real API against a throw-away MySQL for browser tests:
 *   npx ts-node test/support/serve-with-fixture-db.ts
 *
 * TEST_MYSQL_PORT (default 5309) - fixture MySQL port
 * PORT / CORS_ORIGIN               - API settings, as for main.ts
 *
 * The database starts empty and lives only as long as this process.
 */
import globalSetup from './global-setup';

async function main() {
  await globalSetup();
  // main.ts bootstraps the server on import, reading the MYSQL_* variables
  // that globalSetup has just exported.
  await import('../../src/main');
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
