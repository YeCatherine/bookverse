import { DataSource, EntityManager } from 'typeorm';
import { Author } from '../../author/entities/author.entity';
import { Book } from '../../book/entities/book.entity';
import { truncateAllTables } from '../truncate';
import { Chapter } from '../../chapter/entities/chapter.entity';
import { SeedAuthor, seedAuthors, seedBooks } from './catalog';
import { seedChapters } from './chapters';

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
          author: { id: author.id },
        });
        bookId = identifiers[0].id;
        result.booksCreated++;
      } else if (
        book.pageCount !== seed.pageCount ||
        book.releaseDate !== seed.releaseDate
      ) {
        await manager.update(Book, book.id, {
          pageCount: seed.pageCount,
          releaseDate: seed.releaseDate,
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
