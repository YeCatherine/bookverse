import { spawnSync } from 'child_process';
import { join } from 'path';
import { DataSource } from 'typeorm';
import {
  dataSourceOptions,
  migrations,
} from '../src/database/data-source-options';
import { seedAuthors, seedBooks } from '../src/database/seed/catalog';
import { seedChapters } from '../src/database/seed/chapters';
import { seedCatalog } from '../src/database/seed/seed';
import { resetDatabaseOf } from './support/reset-database';

describe('Sample catalog seed (e2e)', () => {
  let ds: DataSource;

  beforeAll(async () => {
    ds = await new DataSource(dataSourceOptions()).initialize();
  });

  beforeEach(async () => {
    await resetDatabaseOf(ds);
  });

  afterAll(async () => {
    await ds.destroy();
  });

  const snapshot = async () =>
    ds.query(
      `SELECT b.title, b.pageCount, DATE_FORMAT(b.releaseDate, '%Y-%m-%d') AS releaseDate,
              a.firstName, a.lastName
       FROM book b LEFT JOIN author a ON a.id = b.authorId ORDER BY b.title`,
    );
  const totalChapters = Object.values(seedChapters).reduce(
    (n, chapters) => n + chapters.length,
    0,
  );

  const count = async (table: string) =>
    Number((await ds.query(`SELECT COUNT(*) AS n FROM \`${table}\``))[0].n);

  it('loads every sample author and book with the right links', async () => {
    const result = await seedCatalog(ds);

    expect(result).toEqual({
      authorsCreated: seedAuthors.length,
      booksCreated: seedBooks.length,
      booksUpdated: 0,
      chaptersCreated: totalChapters,
      chaptersUpdated: 0,
    });
    expect(
      await ds.query(
        `SELECT b.title AS book, c.position, c.title FROM chapter c
         JOIN book b ON b.id = c.bookId ORDER BY b.title, c.position`,
      ),
    ).toEqual(
      Object.entries(seedChapters)
        .sort(([x], [y]) => (x < y ? -1 : 1))
        .flatMap(([book, chapters]) =>
          chapters.map((c, i) => ({ book, position: i + 1, title: c.title })),
        ),
    );
    expect(await count('author')).toBe(seedAuthors.length);
    expect(await snapshot()).toEqual(
      [...seedBooks]
        .sort((x, y) => (x.title < y.title ? -1 : 1))
        .map((b) => ({
          title: b.title,
          pageCount: b.pageCount,
          releaseDate: b.releaseDate,
          firstName: b.author.firstName,
          lastName: b.author.lastName,
        })),
    );
  });

  it('is idempotent: a second run creates nothing and keeps ids', async () => {
    await seedCatalog(ds);
    const ids = await ds.query('SELECT id, title FROM book ORDER BY id');

    expect(await seedCatalog(ds)).toEqual({
      authorsCreated: 0,
      booksCreated: 0,
      booksUpdated: 0,
      chaptersCreated: 0,
      chaptersUpdated: 0,
    });
    expect(await ds.query('SELECT id, title FROM book ORDER BY id')).toEqual(
      ids,
    );
  });

  it('keeps records that are not part of the sample', async () => {
    await ds.query(
      "INSERT INTO author (firstName, lastName) VALUES ('Local', 'Writer')",
    );
    await seedCatalog(ds);
    await seedCatalog(ds);
    expect(await count('author')).toBe(seedAuthors.length + 1);
  });

  it('restores edited sample books to the sample values', async () => {
    await seedCatalog(ds);
    await ds.query(
      "UPDATE book SET pageCount = 1 WHERE title = 'The Quiet Grove'",
    );
    expect(await seedCatalog(ds)).toMatchObject({ booksUpdated: 1 });
    const [{ pageCount }] = await ds.query(
      "SELECT pageCount FROM book WHERE title = 'The Quiet Grove'",
    );
    expect(pageCount).toBe(312);
  });

  it('restores an edited sample chapter and keeps chapter ids', async () => {
    await seedCatalog(ds);
    const ids = await ds.query('SELECT id FROM chapter ORDER BY id');
    await ds.query("UPDATE chapter SET body = 'edited' WHERE position = 1");
    expect(await seedCatalog(ds)).toMatchObject({
      chaptersCreated: 0,
      chaptersUpdated: Object.keys(seedChapters).length,
    });
    expect(await ds.query('SELECT id FROM chapter ORDER BY id')).toEqual(ids);
    expect(
      Number(
        (
          await ds.query(
            "SELECT COUNT(*) AS n FROM chapter WHERE body = 'edited'",
          )
        )[0].n,
      ),
    ).toBe(0);
  });

  it('reset empties every table before seeding once confirmed', async () => {
    await ds.query(
      "INSERT INTO author (firstName, lastName) VALUES ('Local', 'Writer')",
    );
    await seedCatalog(ds, { reset: true, confirmReset: true });
    expect(await count('author')).toBe(seedAuthors.length);
    expect(await count('book')).toBe(seedBooks.length);
    expect(await count('chapter')).toBe(totalChapters);
  });

  it('refuses an unconfirmed reset and deletes nothing', async () => {
    await ds.query(
      "INSERT INTO author (firstName, lastName) VALUES ('Local', 'Writer')",
    );
    await expect(seedCatalog(ds, { reset: true })).rejects.toThrow(
      'Refusing to reset the database: it was not confirmed (pass --yes-reset). Nothing was changed.',
    );
    expect(await count('author')).toBe(1);
    expect(await count('book')).toBe(0);
  });

  describe('seed CLI', () => {
    const backendDir = join(__dirname, '..');

    /** Runs src/database/seed/run-seed.ts like `npm run seed` does. */
    function runSeedCli(args: string[], env: Record<string, string> = {}) {
      const childEnv = { ...process.env, ...env };
      delete childEnv.NODE_OPTIONS;
      const result = spawnSync(
        process.execPath,
        ['-r', 'ts-node/register', 'src/database/seed/run-seed.ts', ...args],
        { cwd: backendDir, env: childEnv, encoding: 'utf8' },
      );
      return { status: result.status, output: result.stdout + result.stderr };
    }

    const localWriters = async () =>
      Number(
        (
          await ds.query(
            "SELECT COUNT(*) AS n FROM author WHERE firstName = 'Local'",
          )
        )[0].n,
      );

    beforeEach(async () => {
      await ds.query(
        "INSERT INTO author (firstName, lastName) VALUES ('Local', 'Writer')",
      );
    });

    it('refuses --reset without --yes-reset', async () => {
      const { status, output } = runSeedCli(['--reset']);
      expect(status).toBe(1);
      expect(output).toContain('it was not confirmed (pass --yes-reset)');
      expect(await localWriters()).toBe(1);
      expect(await count('book')).toBe(0);
    }, 60_000);

    it('refuses a database that is not on the allow-list, even with --yes-reset', async () => {
      const { status, output } = runSeedCli(['--reset', '--yes-reset'], {
        MYSQL_DATABASE: 'bookverse_shop',
      });
      expect(status).toBe(1);
      expect(output).toContain(
        'database "bookverse_shop" is not one of mydb, bookverse_dev, bookverse_test',
      );
      expect(await localWriters()).toBe(1);
    }, 60_000);

    it('refuses a database server that is not local, even with --yes-reset', async () => {
      const { status, output } = runSeedCli(['--reset', '--yes-reset'], {
        MYSQL_HOST: 'db.example.com',
      });
      expect(status).toBe(1);
      expect(output).toContain('MYSQL_HOST "db.example.com" is not one of');
      expect(await localWriters()).toBe(1);
    }, 60_000);

    it('resets and seeds with --yes-reset on the local test database', async () => {
      const { status, output } = runSeedCli(['--reset', '--yes-reset']);
      expect({ status, output }).toMatchObject({ status: 0 });
      expect(output).toContain('Seeded sample catalog after reset');
      expect(await localWriters()).toBe(0);
      expect(await count('author')).toBe(seedAuthors.length);
      expect(await count('book')).toBe(seedBooks.length);
    }, 60_000);

    describe('on a database without the schema', () => {
      const database = 'bv_seed_unmigrated';
      const tablesIn = async () =>
        (
          await ds.query(
            'SELECT TABLE_NAME AS name FROM information_schema.TABLES WHERE TABLE_SCHEMA = ? ORDER BY TABLE_NAME',
            [database],
          )
        ).map((r: { name: string }) => r.name);

      beforeEach(async () => {
        await ds.query(`DROP DATABASE IF EXISTS \`${database}\``);
        await ds.query(`CREATE DATABASE \`${database}\``);
      });

      afterAll(async () => {
        await ds.query(`DROP DATABASE IF EXISTS \`${database}\``);
      });

      it('leaves the schema alone when DB_MIGRATIONS_RUN=false', async () => {
        const { status, output } = runSeedCli([], {
          MYSQL_DATABASE: database,
          DB_MIGRATIONS_RUN: 'false',
        });
        expect(status).toBe(1);
        expect(output).toContain(
          `${migrations.length} migrations are pending and DB_MIGRATIONS_RUN=false`,
        );
        expect(
          (await tablesIn()).filter((name: string) => name !== 'migrations'),
        ).toEqual([]);
      }, 60_000);

      it('applies pending migrations first by default', async () => {
        const { status, output } = runSeedCli([], {
          MYSQL_DATABASE: database,
          DB_MIGRATIONS_RUN: 'true',
        });
        expect({ status, output }).toMatchObject({ status: 0 });
        expect(await tablesIn()).toEqual([
          'account',
          'annotation',
          'author',
          'book',
          'chapter',
          'migrations',
          'reading_list',
          'reading_list_item',
          'reading_progress',
          'session',
        ]);
      }, 60_000);
    });
  });
});
