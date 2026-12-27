import { DataSource, DataSourceOptions } from 'typeorm';
import {
  dataSourceOptions,
  migrations,
} from '../src/database/data-source-options';
import { BaselineSchema1706566648000 } from '../src/database/migrations/1706566648000-BaselineSchema';
import { BookUpdatedAtOnUpdate1797361533000 } from '../src/database/migrations/1797361533000-BookUpdatedAtOnUpdate';
import { BookReleaseDateAsDate1797373930000 } from '../src/database/migrations/1797373930000-BookReleaseDateAsDate';

/**
 * Proves the migrations own the schema: they rebuild exactly what
 * `synchronize` produced, they are reversible without losing rows (a
 * migration whose down() would drop tables holding rows refuses instead),
 * and a database that synchronize created before migrations existed
 * adopts them in place.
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

  const releaseDates = async (ds: DataSource) =>
    (
      await ds.query(
        "SELECT title, DATE_FORMAT(releaseDate, '%Y-%m-%d %H:%i:%s') AS releaseDate FROM book ORDER BY id",
      )
    ).map((r: { title: string; releaseDate: string }) => [
      r.title,
      r.releaseDate,
    ]);

  const columnType = async (ds: DataSource, column: string) =>
    (
      await ds.query(
        "SELECT COLUMN_TYPE AS type FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'book' AND COLUMN_NAME = ?",
        [column],
      )
    )[0].type;

  /** Rows without releaseDate, whose type the migrations change. */
  const otherColumns = async (ds: DataSource) => {
    const { author, book } = await rows(ds);
    return {
      author,
      book: book.map((row: Record<string, unknown>) => {
        const rest = { ...row };
        // releaseDate changes type (migration 3); offlineAllowed is a new
        // flag (migration 8) that comes and goes with its migration.
        delete rest.releaseDate;
        delete rest.offlineAllowed;
        return rest;
      }),
    };
  };

  const rows = async (ds: DataSource) => ({
    author: await ds.query('SELECT * FROM author ORDER BY id'),
    book: await ds.query('SELECT * FROM book ORDER BY id'),
  });

  async function insertSample(ds: DataSource, withLegacyTimes = false) {
    await ds.query(
      "INSERT INTO author (firstName, lastName, createdAt, updatedAt) VALUES ('Elise', 'Rowan', '2024-01-02 03:04:05.123456', '2024-01-02 03:04:05.123456')",
    );
    await ds.query(
      "INSERT INTO book (title, pageCount, releaseDate, authorId, createdAt, updatedAt) VALUES ('The Quiet Grove', 312, '2023-04-18', 1, '2024-01-02 03:04:05.123456', '2024-02-03 04:05:06.654321')",
    );
    if (withLegacyTimes) {
      // A datetime with a time of day, as old rows may have.
      await ds.query(
        "INSERT INTO book (title, pageCount, releaseDate, authorId, createdAt, updatedAt) VALUES ('The Cedar Letters', 248, '2022-09-06 16:30:00', 1, '2024-01-02 03:04:05.123456', '2024-02-03 04:05:06.654321')",
      );
    }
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

  it('starts from the baseline schema and changes only what later migrations name', async () => {
    const baseline = await freshDatabase('bv_baseline', {
      migrations: [BaselineSchema1706566648000],
    });
    await baseline.runMigrations();

    const pending = await pendingSchemaChanges(baseline);
    expect(pending).toContain(
      'ALTER TABLE `book` CHANGE `updatedAt` `updatedAt` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6)',
    );
    // Everything else the entities want is book.releaseDate (migration 3),
    // the chapter table (migration 4) or the account and library tables
    // (migration 5) or the reading tables (migration 7) or
    // book.offlineAllowed (migration 8).
    const laterTables = [
      '`chapter`',
      '`account`',
      '`session`',
      '`reading_list`',
      '`reading_list_item`',
      '`reading_progress`',
      '`annotation`',
    ];
    const unexplained = pending.filter(
      (q) =>
        !q.includes('`updatedAt` `updatedAt`') &&
        !q.includes('`releaseDate`') &&
        !q.includes('`offlineAllowed`') &&
        !laterTables.some((table) => q.includes(table)),
    );
    expect(unexplained).toEqual([]);
  });

  /** Runs `work` with the operator's answer to where the dates were written. */
  const withSourceOffset = async <T>(
    offset: string,
    work: () => Promise<T>,
  ) => {
    process.env.RELEASE_DATE_SOURCE_OFFSET = offset;
    try {
      return await work();
    } finally {
      delete process.env.RELEASE_DATE_SOURCE_OFFSET;
    }
  };

  /** An adopted database whose books hold these DATETIME release dates. */
  const legacyDates = async (name: string, stored: string[]) => {
    const ds = await freshDatabase(name);
    await undoableRunUpTo(ds, 'BookUpdatedAtOnUpdate1797361533000');
    for (const releaseDate of stored)
      await ds.query(
        'INSERT INTO book (title, pageCount, releaseDate) VALUES (?, 1, ?)',
        [releaseDate, releaseDate],
      );
    return ds;
  };

  const days = async (ds: DataSource) =>
    (await releaseDates(ds)).map(([, day]: string[]) => day.slice(0, 10));

  it('refuses to guess the day of release dates that hold a time, and changes nothing', async () => {
    // The old API in Los Angeles stored the day 2023-01-01 like the second.
    const stored = ['2023-04-18 00:00:00', '2022-12-31 16:00:00'];
    const ds = await legacyDates('bv_dates_refused', stored);
    await expect(ds.runMigrations()).rejects.toThrow(
      /1 book has a release date with a time of day \(first: #2, 2022-12-31 16:00:00\).*Nothing was changed.*RELEASE_DATE_SOURCE_OFFSET/s,
    );
    expect(await columnType(ds, 'releaseDate')).toBe('datetime');
    expect((await releaseDates(ds)).map((r: string[]) => r[1])).toEqual(stored);

    for (const wrong of ['PST', '-8', '+15:00', ''])
      await withSourceOffset(wrong, () =>
        expect(ds.runMigrations()).rejects.toThrow(
          /RELEASE_DATE_SOURCE_OFFSET/,
        ),
      );
    expect(await columnType(ds, 'releaseDate')).toBe('datetime');

    // With the answer, the same database migrates to the end.
    await withSourceOffset('-08:00', () => ds.runMigrations());
    expect(await days(ds)).toEqual(['2023-04-18', '2023-01-01']);
    expect(await pendingSchemaChanges(ds)).toEqual([]);
  });

  it.each([
    // Winter and summer (one hour more) in Los Angeles, and before 1970.
    [
      '-08:00',
      ['2022-12-31 16:00:00', '2023-06-30 17:00:00', '1950-12-31 16:00:00'],
      ['2023-01-01', '2023-07-01', '1951-01-01'],
    ],
    ['+09:00', ['2023-01-01 09:00:00'], ['2023-01-01']],
    // London: winter dates sit at midnight and are left alone.
    [
      '+00:00',
      ['2023-01-01 00:00:00', '2023-07-01 01:00:00'],
      ['2023-01-01', '2023-07-01'],
    ],
    // Midnight is a day already, whatever the offset.
    ['+09:00', ['2023-04-18 00:00:00'], ['2023-04-18']],
  ])(
    'reads release dates written at %s as the day that was meant: %j',
    async (offset, stored, meant) => {
      const ds = await legacyDates('bv_dates_offset', stored);
      await withSourceOffset(offset, () => ds.runMigrations());
      expect(await days(ds)).toEqual(meant);
    },
  );

  it('turns releaseDate into a DATE that keeps each stored calendar day, and back', async () => {
    const ds = await freshDatabase('bv_release_date', {
      migrations: [
        BaselineSchema1706566648000,
        BookUpdatedAtOnUpdate1797361533000,
      ],
    });
    await ds.runMigrations();
    await insertSample(ds, true);
    const kept = await otherColumns(ds);
    await ds.destroy();

    const upgraded = await freshDatabaseWithoutReset('bv_release_date', {
      migrations: [
        BaselineSchema1706566648000,
        BookUpdatedAtOnUpdate1797361533000,
        BookReleaseDateAsDate1797373930000,
      ],
    });
    // One row has a time of day; its stored day is the one to keep.
    await withSourceOffset('+00:00', () => upgraded.runMigrations());
    expect(await columnType(upgraded, 'releaseDate')).toBe('date');
    expect(await releaseDates(upgraded)).toEqual([
      ['The Quiet Grove', '2023-04-18 00:00:00'],
      ['The Cedar Letters', '2022-09-06 00:00:00'],
    ]);
    expect(await otherColumns(upgraded)).toEqual(kept);

    await upgraded.undoLastMigration();
    expect(await columnType(upgraded, 'releaseDate')).toBe('datetime');
    expect(await releaseDates(upgraded)).toEqual([
      ['The Quiet Grove', '2023-04-18 00:00:00'],
      ['The Cedar Letters', '2022-09-06 00:00:00'],
    ]);
    expect(await otherColumns(upgraded)).toEqual(kept);
  });

  const appliedMigrations = async (ds: DataSource) =>
    (await ds.query('SELECT name FROM migrations ORDER BY id')).map(
      (r: { name: string }) => r.name,
    );

  /** Applies every migration, then reverts the ones newer than `name`. */
  const undoableRunUpTo = async (ds: DataSource, name: string) => {
    await ds.runMigrations();
    await undoNewerThan(ds, name);
  };

  /** Reverts the migrations newer than `name`, newest first. */
  const undoNewerThan = async (ds: DataSource, name: string) => {
    while ((await appliedMigrations(ds)).at(-1) !== name) {
      await ds.undoLastMigration();
    }
  };

  const BASELINE_REFUSAL =
    /BaselineSchema1706566648000 refuses to drop tables that hold data: author \(1 row\), book \(\d rows?\)\. Nothing was changed\./;

  it('reverts every migration above the baseline without losing rows, then refuses to drop the baseline tables', async () => {
    const ds = await freshDatabase('bv_roundtrip');
    await ds.runMigrations();
    await insertSample(ds);
    const before = await rows(ds);
    const kept = await otherColumns(ds);

    // Undo the newest migrations one by one down to the baseline.
    for (let i = 1; i < migrations.length; i++) {
      await ds.undoLastMigration();
      expect(await otherColumns(ds)).toEqual(kept);
      expect(await releaseDates(ds)).toEqual([
        ['The Quiet Grove', '2023-04-18 00:00:00'],
      ]);
    }
    const [{ EXTRA }] = await ds.query(
      "SELECT EXTRA FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'book' AND COLUMN_NAME = 'updatedAt'",
    );
    expect(EXTRA).not.toMatch(/on update/i);

    // Reverting the baseline would drop author and book with their rows.
    await expect(ds.undoLastMigration()).rejects.toThrow(BASELINE_REFUSAL);
    expect(await appliedMigrations(ds)).toEqual([
      'BaselineSchema1706566648000',
    ]);
    expect(await otherColumns(ds)).toEqual(kept);

    await ds.runMigrations();
    expect(await rows(ds)).toEqual(before);
    expect(await pendingSchemaChanges(ds)).toEqual([]);
  });

  it('reverts every migration on an empty database and re-applies them', async () => {
    const ds = await freshDatabase('bv_roundtrip_empty');
    await ds.runMigrations();

    for (let i = 0; i < migrations.length; i++) {
      await ds.undoLastMigration();
    }
    expect(await showCreate(ds)).toEqual({});
    expect(await appliedMigrations(ds)).toEqual([]);

    await ds.runMigrations();
    expect(Object.keys(await showCreate(ds))).toEqual([
      'account',
      'annotation',
      'author',
      'book',
      'chapter',
      'reading_list',
      'reading_list_item',
      'reading_progress',
      'session',
    ]);
    expect(await pendingSchemaChanges(ds)).toEqual([]);
  });

  it('refuses to drop the chapter table while it holds chapters', async () => {
    const ds = await freshDatabase('bv_chapter_rows');
    await ds.runMigrations();
    await insertSample(ds);
    await ds.query(
      "INSERT INTO chapter (position, title, body, bookId) VALUES (1, 'Arrival', 'Sample text.', 1)",
    );

    // The later migrations (empty tables, the shelves column, the
    // offline flag) go first.
    await undoNewerThan(ds, 'CreateChapter1797375965000');
    await expect(ds.undoLastMigration()).rejects.toThrow(
      /CreateChapter1797375965000 refuses to drop tables that hold data: chapter \(1 row\)\. Nothing was changed\./,
    );
    expect(await ds.query('SELECT title FROM chapter')).toEqual([
      { title: 'Arrival' },
    ]);
    expect((await appliedMigrations(ds)).at(-1)).toBe(
      'CreateChapter1797375965000',
    );

    // Once the chapters are gone the migration reverts normally.
    await ds.query('DELETE FROM chapter');
    await ds.undoLastMigration();
    expect(Object.keys(await showCreate(ds))).toEqual(['author', 'book']);
  });

  it('refuses to drop the account and library tables while they hold rows', async () => {
    const ds = await freshDatabase('bv_library_rows');
    await ds.runMigrations();
    await insertSample(ds);
    await ds.query(
      "INSERT INTO account (email, displayName, passwordHash) VALUES ('reader-a@example.test', 'Reader A', 'not-a-real-hash')",
    );
    await ds.query(
      "INSERT INTO reading_list (name, ownerId) VALUES ('Autumn reading', 1)",
    );
    await ds.query(
      'INSERT INTO reading_list_item (position, listId, bookId) VALUES (1, 1, 1)',
    );

    // The offline flag and the empty reading tables go, then shelves
    // revert keeping every row.
    await undoNewerThan(ds, 'CreateAccountsAndLibrary1797391699000');
    expect(await ds.query('SELECT name FROM reading_list')).toEqual([
      { name: 'Autumn reading' },
    ]);
    await expect(ds.undoLastMigration()).rejects.toThrow(
      /CreateAccountsAndLibrary1797391699000 refuses to drop tables that hold data: account \(1 row\), reading_list \(1 row\), reading_list_item \(1 row\)\. Nothing was changed\./,
    );
    expect((await appliedMigrations(ds)).at(-1)).toBe(
      'CreateAccountsAndLibrary1797391699000',
    );
    expect(await ds.query('SELECT name FROM reading_list')).toEqual([
      { name: 'Autumn reading' },
    ]);

    // Deleting the account empties all of its tables through the cascade.
    await ds.query('DELETE FROM account');
    const [{ n }] = await ds.query(
      'SELECT COUNT(*) AS n FROM reading_list_item',
    );
    expect(Number(n)).toBe(0);
    await ds.undoLastMigration();
    expect(Object.keys(await showCreate(ds))).toEqual([
      'author',
      'book',
      'chapter',
    ]);
  });

  it('refuses to drop the reading tables while they hold progress or notes', async () => {
    const ds = await freshDatabase('bv_reading_rows');
    await ds.runMigrations();
    await insertSample(ds);
    await ds.query(
      "INSERT INTO account (email, displayName, passwordHash) VALUES ('reader-b@example.test', 'Reader B', 'not-a-real-hash')",
    );
    await ds.query(
      'INSERT INTO reading_progress (chapter, paragraph, offset, accountId, bookId) VALUES (1, 0, 0, 1, 1)',
    );
    await ds.query(
      "INSERT INTO annotation (clientId, chapter, paragraph, start, end, quote, version, accountId, bookId) VALUES ('7b0c4a8e-2f51-4c51-9a55-0d6f0c1e2a01', 1, 0, 0, 6, 'Sample', 1, 1, 1)",
    );
    await undoNewerThan(ds, 'CreateReadingProgressAndAnnotations1797404000000');
    await expect(ds.undoLastMigration()).rejects.toThrow(
      /CreateReadingProgressAndAnnotations1797404000000 refuses to drop tables that hold data: annotation \(1 row\), reading_progress \(1 row\)\. Nothing was changed\./,
    );
    expect((await appliedMigrations(ds)).at(-1)).toBe(
      'CreateReadingProgressAndAnnotations1797404000000',
    );
    // Deleting the book takes its progress and notes with it.
    await ds.query('DELETE FROM book');
    await ds.undoLastMigration();
    expect(Object.keys(await showCreate(ds))).not.toContain('annotation');
  });

  it('adds the offline flag off for existing books and drops it without losing books', async () => {
    const ds = await freshDatabase('bv_offline_flag');
    await undoableRunUpTo(
      ds,
      'CreateReadingProgressAndAnnotations1797404000000',
    );
    await insertSample(ds);
    await ds.runMigrations();
    expect(
      await ds.query('SELECT title, offlineAllowed FROM book ORDER BY id'),
    ).toEqual([{ title: 'The Quiet Grove', offlineAllowed: 0 }]);

    await undoNewerThan(ds, 'CreateReadingProgressAndAnnotations1797404000000');
    const columns = await ds.query(
      "SELECT COLUMN_NAME AS name FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'book'",
    );
    expect(columns.map((c: { name: string }) => c.name)).not.toContain(
      'offlineAllowed',
    );
    expect(await ds.query('SELECT title FROM book')).toEqual([
      { title: 'The Quiet Grove' },
    ]);
  });

  it('compares emails exactly, keeping every account, and refuses to go back when that would merge two', async () => {
    const ds = await freshDatabase('bv_email_exact');
    await undoableRunUpTo(ds, 'AddBookOfflineAllowed1797420000000');
    const add = (email: string) =>
      ds.query(
        "INSERT INTO account (email, displayName, passwordHash, updatedAt) VALUES (?, 'Reader', 'not-a-real-hash', '2024-02-03 04:05:06.654321')",
        [email],
      );
    const accounts = () =>
      ds.query(
        "SELECT email, DATE_FORMAT(updatedAt, '%Y-%m-%d %H:%i:%s.%f') AS updatedAt FROM account ORDER BY id",
      );
    const updatedAt = '2024-02-03 04:05:06.654321';
    await add('rene@example.test');
    // Not written by the API (it lower-cases), but it could sign in before.
    await add('By.Hand@example.test');

    await ds.runMigrations();
    expect(await accounts()).toEqual([
      { email: 'rene@example.test', updatedAt },
      { email: 'by.hand@example.test', updatedAt },
    ]);
    const find = (email: string) =>
      ds.query('SELECT id FROM account WHERE email = ?', [email]);
    expect(await find('ren\u00e9@example.test')).toEqual([]);
    expect(await find('rene@example.test')).toHaveLength(1);

    // Another mailbox now, so another account; the old column cannot hold both.
    await add('ren\u00e9@example.test');
    await expect(
      undoNewerThan(ds, 'AddBookOfflineAllowed1797420000000'),
    ).rejects.toThrow(/Duplicate entry/);
    expect(await accounts()).toHaveLength(3);
    expect(await find('rene@example.test')).toHaveLength(1);

    await ds.query('DELETE FROM account WHERE email = ?', [
      'ren\u00e9@example.test',
    ]);
    await undoNewerThan(ds, 'AddBookOfflineAllowed1797420000000');
    expect(await accounts()).toHaveLength(2);
    expect(await find('ren\u00e9@example.test')).toHaveLength(1);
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
    await insertSample(legacy, true);
    const kept = await otherColumns(legacy);
    await legacy.destroy();

    const upgraded = await freshDatabaseWithoutReset('bv_legacy');
    const applied = await withSourceOffset('+00:00', () =>
      upgraded.runMigrations(),
    );

    expect(applied.map((m) => m.name)).toEqual(
      migrations.map((m) => new m().name),
    );
    expect(await otherColumns(upgraded)).toEqual(kept);
    expect(await releaseDates(upgraded)).toEqual([
      ['The Quiet Grove', '2023-04-18 00:00:00'],
      ['The Cedar Letters', '2022-09-06 00:00:00'],
    ]);
    expect(await pendingSchemaChanges(upgraded)).toEqual([]);

    // Reverting everything on the adopted database stops at the baseline,
    // whose tables hold rows it never created.
    for (let i = 1; i < migrations.length; i++) {
      await upgraded.undoLastMigration();
    }
    await expect(upgraded.undoLastMigration()).rejects.toThrow(
      BASELINE_REFUSAL,
    );
    expect(await appliedMigrations(upgraded)).toEqual([
      'BaselineSchema1706566648000',
    ]);
    expect(await otherColumns(upgraded)).toEqual(kept);
    // Migration 3 keeps the calendar day only; its down() cannot restore
    // the time of day a legacy row had.
    expect(await releaseDates(upgraded)).toEqual([
      ['The Quiet Grove', '2023-04-18 00:00:00'],
      ['The Cedar Letters', '2022-09-06 00:00:00'],
    ]);
  });

  async function freshDatabaseWithoutReset(
    name: string,
    overrides: Partial<DataSourceOptions> = {},
  ) {
    const ds = await new DataSource({
      ...dataSourceOptions(),
      database: name,
      migrationsRun: false,
      ...overrides,
    } as DataSourceOptions).initialize();
    opened.push(ds);
    return ds;
  }
});
