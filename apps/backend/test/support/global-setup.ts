import { randomBytes } from 'crypto';
import { createDB } from 'mysql-memory-server';

export type FixtureDB = Awaited<ReturnType<typeof createDB>>;

/**
 * Starts a throw-away MySQL server for the e2e suite and exposes its
 * connection settings through the same MYSQL_* variables the app reads.
 *
 * The server binary is downloaded once into the OS temp directory (never
 * into the repository). Each run gets a fresh, empty data directory and a
 * random password, so no state or credential outlives the test process.
 */
export default async function globalSetup(): Promise<void> {
  const port = Number(process.env.TEST_MYSQL_PORT ?? 5309);
  const version = process.env.TEST_MYSQL_VERSION ?? '8.0.x';
  const password = randomBytes(12).toString('hex');
  const user = 'bookverse_test';

  // The `mysql` 2.x driver cannot negotiate caching_sha2_password, so the
  // fixture user authenticates with mysql_native_password like the
  // docker-compose service does.
  const db: FixtureDB = await createDB({
    version,
    port,
    xEnabled: 'OFF',
    dbName: 'bookverse_test',
    logLevel: 'ERROR',
    initSQLString: [
      `CREATE USER '${user}'@'%' IDENTIFIED WITH mysql_native_password BY '${password}';`,
      `GRANT ALL ON *.* TO '${user}'@'%';`,
      // Like the official Docker image, whatever TZ this process runs in.
      `SET GLOBAL time_zone = '+00:00';`,
    ].join(' '),
  });

  process.env.MYSQL_HOST = '127.0.0.1';
  process.env.MYSQL_PORT = String(db.port);
  process.env.MYSQL_USER = user;
  process.env.MYSQL_PASSWORD = password;
  process.env.MYSQL_DATABASE = db.dbName;

  (globalThis as { __FIXTURE_DB__?: FixtureDB }).__FIXTURE_DB__ = db;
}
