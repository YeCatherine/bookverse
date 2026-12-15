import { DataSource, EntityManager } from 'typeorm';
import { Author } from '../../author/entities/author.entity';
import { Book } from '../../book/entities/book.entity';
import { truncateAllTables } from '../truncate';
import { SeedAuthor, seedAuthors, seedBooks } from './catalog';

export interface SeedResult {
  authorsCreated: number;
  booksCreated: number;
  booksUpdated: number;
}

/** Local calendar date of a DATETIME read by the mysql driver. */
function toDateOnly(value: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${value.getFullYear()}-${pad(value.getMonth() + 1)}-${pad(
    value.getDate(),
  )}`;
}

/**
 * Loads the fictional sample catalog.
 *
 * Idempotent: authors are matched by name and books by title and author,
 * so re-running creates nothing new, keeps ids, puts edited sample books
 * back to their sample values and leaves every other record alone.
 * `reset` empties all tables first; it is refused when NODE_ENV is
 * "production".
 */
export async function seedCatalog(
  dataSource: DataSource,
  { reset = false }: { reset?: boolean } = {},
): Promise<SeedResult> {
  if (reset) {
    if (process.env.NODE_ENV === 'production') {
      throw new Error(
        'Refusing to reset the database when NODE_ENV=production',
      );
    }
    await truncateAllTables(dataSource);
  }

  return dataSource.transaction(async (manager) => {
    const result: SeedResult = {
      authorsCreated: 0,
      booksCreated: 0,
      booksUpdated: 0,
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
      if (!book) {
        await manager.insert(Book, {
          title: seed.title,
          pageCount: seed.pageCount,
          releaseDate: seed.releaseDate as unknown as Date,
          author: { id: author.id },
        });
        result.booksCreated++;
      } else if (
        book.pageCount !== seed.pageCount ||
        toDateOnly(book.releaseDate) !== seed.releaseDate
      ) {
        await manager.update(Book, book.id, {
          pageCount: seed.pageCount,
          releaseDate: seed.releaseDate as unknown as Date,
        });
        result.booksUpdated++;
      }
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
