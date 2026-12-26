import { DataSource, EntityManager } from 'typeorm';
import type { MysqlDataSourceOptions } from 'typeorm/driver/mysql/MysqlDataSourceOptions';
import { Author } from '../../author/entities/author.entity';
import { Book } from '../../book/entities/book.entity';
import { truncateAllTables } from '../truncate';
import { Chapter } from '../../chapter/entities/chapter.entity';
import { SeedAuthor, seedAuthors, seedBooks } from './catalog';
import { seedChapters } from './chapters';
import { assertResetAllowed } from './reset-guard';

export interface SeedResult {
  authorsCreated: number;
  booksCreated: number;
  booksUpdated: number;
  chaptersCreated: number;
  chaptersUpdated: number;
}

/**
 * Loads the fictional sample catalog.
 *
 * Idempotent: authors are matched by name and books by title and author,
 * and chapters by book and position, so re-running creates nothing new,
 * keeps ids, puts edited sample books and chapters back to their sample
 * values and leaves every other record alone.
 * `reset` empties all tables first. It is refused, before anything is
 * deleted, unless `confirmReset` is set and the connection points at a
 * known local database (see reset-guard.ts).
 */
export async function seedCatalog(
  dataSource: DataSource,
  {
    reset = false,
    confirmReset = false,
  }: { reset?: boolean; confirmReset?: boolean } = {},
): Promise<SeedResult> {
  if (reset) {
    const options = dataSource.options as MysqlDataSourceOptions;
    assertResetAllowed({
      confirmed: confirmReset,
      host: options.host,
      database: options.database,
      nodeEnv: process.env.NODE_ENV,
    });
    await truncateAllTables(dataSource);
  }

  return dataSource.transaction(async (manager) => {
    const result: SeedResult = {
      authorsCreated: 0,
      booksCreated: 0,
      booksUpdated: 0,
      chaptersCreated: 0,
      chaptersUpdated: 0,
    };
    const authors = new Map<SeedAuthor, Author>();
    for (const seed of seedAuthors) {
      authors.set(seed, await findOrCreateAuthor(manager, seed, result));
    }

    for (const seed of seedBooks) {
      const author = authors.get(seed.author);
      const book = await manager.findOne(Book, {
        where: { title: seed.title, author: { id: author.id } },
      });
      let bookId = book?.id;
      if (!book) {
        const { identifiers } = await manager.insert(Book, {
          title: seed.title,
          pageCount: seed.pageCount,
          releaseDate: seed.releaseDate,
          offlineAllowed: seed.offlineAllowed ?? false,
          author: { id: author.id },
        });
        bookId = identifiers[0].id;
        result.booksCreated++;
      } else if (
        book.pageCount !== seed.pageCount ||
        book.releaseDate !== seed.releaseDate ||
        book.offlineAllowed !== (seed.offlineAllowed ?? false)
      ) {
        await manager.update(Book, book.id, {
          pageCount: seed.pageCount,
          releaseDate: seed.releaseDate,
          offlineAllowed: seed.offlineAllowed ?? false,
        });
        result.booksUpdated++;
      }
      await seedBookChapters(manager, bookId, seed.title, result);
    }
    return result;
  });
}

async function findOrCreateAuthor(
  manager: EntityManager,
  seed: SeedAuthor,
  result: SeedResult,
): Promise<Author> {
  const existing = await manager.findOne(Author, {
    where: { firstName: seed.firstName, lastName: seed.lastName },
  });
  if (existing) {
    return existing;
  }
  result.authorsCreated++;
  const author = manager.create(Author, {
    firstName: seed.firstName,
    lastName: seed.lastName,
  });
  return manager.save(Author, author);
}

/** Adds missing sample chapters and restores edited ones, by position. */
async function seedBookChapters(
  manager: EntityManager,
  bookId: number,
  title: string,
  result: SeedResult,
) {
  const chapters = seedChapters[title] ?? [];
  for (const [index, seed] of chapters.entries()) {
    const position = index + 1;
    const existing = await manager.findOne(Chapter, {
      where: { book: { id: bookId }, position },
    });
    if (!existing) {
      await manager.insert(Chapter, {
        ...seed,
        position,
        book: { id: bookId },
      });
      result.chaptersCreated++;
    } else if (existing.title !== seed.title || existing.body !== seed.body) {
      await manager.update(Chapter, existing.id, seed);
      result.chaptersUpdated++;
    }
  }
}
