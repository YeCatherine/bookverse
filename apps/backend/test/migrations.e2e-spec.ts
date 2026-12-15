import { DataSource, DataSourceOptions } from 'typeorm';
import {
  dataSourceOptions,
  migrations,
} from '../src/database/data-source-options';
import { BaselineSchema1706566648000 } from '../src/database/migrations/1706566648000-BaselineSchema';

/**
 * Proves the migrations own the schema: they rebuild exactly what
 * `synchronize` produced, they are reversible without losing rows, and a
 * database that synchronize created before migrations existed adopts them
 * in place.
 */
describe('Schema migrations (e2e)', () => {
  const opened: DataSource[] = [];

  async function freshDatabase(
    name: string,
    overrides: Partial<DataSourceOptions> = {},
  ): Promise<DataSource> {
    const admin = await new DataSource({
      ...(dataSourceOptions() as DataSourceOptions),
      migrationsRun: false,
      migrations: [],
    } as DataSourceOptions).initialize();
    await admin.query(`DROP DATABASE IF EXISTS \`${name}\``);
    await admin.query(`CREATE DATABASE \`${name}\``);
    await admin.destroy();
    const ds = await new DataSource({
      ...dataSourceOptions(),
      database: name,
      migrationsRun: false,
      ...overrides,
    } as DataSourceOptions).initialize();
    opened.push(ds);
    return ds;
  }

  async function showCreate(ds: DataSource): Promise<Record<string, string>> {
    const tables: { name: string }[] = await ds.query(
      `SELECT TABLE_NAME AS name FROM information_schema.TABLES
       WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME <> 'migrations'
       ORDER BY TABLE_NAME`,
    );
    const result: Record<string, string> = {};
    for (const { name } of tables) {
      const [row] = await ds.query(`SHOW CREATE TABLE \`${name}\``);
      result[name] = row['Create Table'].replace(/ AUTO_INCREMENT=\d+/, '');
    }
    return result;
  }

  const pendingSchemaChanges = async (ds: DataSource) =>
    (await ds.driver.createSchemaBuilder().log()).upQueries.map((q) => q.query);

  const rows = async (ds: DataSource) => ({
    author: await ds.query('SELECT * FROM author ORDER BY id'),
    book: await ds.query('SELECT * FROM book ORDER BY id'),
  });

  async function insertSample(ds: DataSource) {
    await ds.query(
      "INSERT INTO author (firstName, lastName, createdAt, updatedAt) VALUES ('Elise', 'Rowan', '2024-01-02 03:04:05.123456', '2024-01-02 03:04:05.123456')",
    );
    await ds.query(
      "INSERT INTO book (title, pageCount, releaseDate, authorId, createdAt, updatedAt) VALUES ('The Quiet Grove', 312, '2023-04-18', 1, '2024-01-02 03:04:05.123456', '2024-02-03 04:05:06.654321')",
    );
  }

  afterAll(async () => {
    for (const ds of opened) {
      if (ds.isInitialized) await ds.destroy();
    }
  });

  it('builds exactly the schema that synchronize creates', async () => {
    const synced = await freshDatabase('bv_synchronized', {
      synchronize: true,
      migrations: [],
    });
    const migrated = await freshDatabase('bv_migrated');
    await migrated.runMigrations();

    expect(await showCreate(migrated)).toEqual(await showCreate(synced));
    expect(await pendingSchemaChanges(migrated)).toEqual([]);
  });

  it('starts from the baseline schema, which only lacks the updatedAt fix', async () => {
    const baseline = await freshDatabase('bv_baseline', {
      migrations: [BaselineSchema1706566648000],
    });
    await baseline.runMigrations();

    expect(await pendingSchemaChanges(baseline)).toEqual([
      'ALTER TABLE `book` CHANGE `updatedAt` `updatedAt` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6)',
    ]);
  });

  it('reverts and re-applies every migration without losing rows', async () => {
    const ds = await freshDatabase('bv_roundtrip');
    await ds.runMigrations();
    await insertSample(ds);
    const before = await rows(ds);

    await ds.undoLastMigration();
    const [{ EXTRA }] = await ds.query(
      "SELECT EXTRA FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'book' AND COLUMN_NAME = 'updatedAt'",
    );
    expect(EXTRA).not.toMatch(/on update/i);
    expect(await rows(ds)).toEqual(before);

    await ds.runMigrations();
    expect(await rows(ds)).toEqual(before);
    expect(await pendingSchemaChanges(ds)).toEqual([]);

    for (let i = 0; i < migrations.length; i++) {
      await ds.undoLastMigration();
    }
    expect(await showCreate(ds)).toEqual({});
    await ds.runMigrations();
    expect(Object.keys(await showCreate(ds))).toEqual(['author', 'book']);
  });

  it('adopts a database that synchronize created before migrations', async () => {
    const legacy = await freshDatabase('bv_legacy', {
      migrations: [BaselineSchema1706566648000],
      migrationsTableName: 'not_the_real_migrations_table',
    });
    // Recreate the pre-migration state: baseline tables with rows and no
    // record of any migration in the real `migrations` table.
    await legacy.runMigrations();
    await legacy.query('DROP TABLE not_the_real_migrations_table');
    await insertSample(legacy);
    const before = await rows(legacy);
    await legacy.destroy();

    const upgraded = await freshDatabaseWithoutReset('bv_legacy');
    const applied = await upgraded.runMigrations();

    expect(applied.map((m) => m.name)).toEqual(
      migrations.map((m) => new m().name),
    );
    expect(await rows(upgraded)).toEqual(before);
    expect(await pendingSchemaChanges(upgraded)).toEqual([]);
  });

  async function freshDatabaseWithoutReset(name: string) {
    const ds = await new DataSource({
      ...dataSourceOptions(),
      database: name,
      migrationsRun: false,
    } as DataSourceOptions).initialize();
    opened.push(ds);
    return ds;
  }
});
