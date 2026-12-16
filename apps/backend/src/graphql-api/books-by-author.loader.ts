import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Book } from '../book/entities/book.entity';
import { toPage } from './connection';
import { BookConnection, BookModel } from './models';
// dataloader is CommonJS (`export =`) and esModuleInterop is off.
import DataLoader = require('dataloader');

/** One author's page of books: `first` books with an id above `afterId`. */
export type AuthorBooksPage = {
  authorId: number;
  first: number;
  afterId: number;
};

type Row = {
  id: number;
  title: string;
  pageCount: number;
  releaseDate: string;
  authorId: number;
};

/**
 * Batches "a page of author N's books": every author a GraphQL request
 * shows gets their page from one windowed query (per distinct page size and
 * cursor, which is one in practice) and their totals from one count query.
 * One DataLoader per request, so nothing is cached across requests or users.
 */
@Injectable()
export class BooksByAuthorLoader {
  private readonly loaders = new WeakMap<
    object,
    DataLoader<AuthorBooksPage, BookConnection, string>
  >();

  constructor(
    @InjectRepository(Book)
    private readonly bookRepository: Repository<Book>,
  ) {}

  load(request: object, page: AuthorBooksPage): Promise<BookConnection> {
    let loader = this.loaders.get(request);
    if (!loader) {
      loader = new DataLoader((pages) => this.batch(pages), {
        cacheKeyFn: ({ authorId, first, afterId }) =>
          `${authorId}:${first}:${afterId}`,
      });
      this.loaders.set(request, loader);
    }
    return loader.load(page);
  }

  private async batch(
    pages: readonly AuthorBooksPage[],
  ): Promise<BookConnection[]> {
    const authorIds = [...new Set(pages.map((page) => page.authorId))];
    const groups = new Map<string, AuthorBooksPage[]>();
    for (const page of pages) {
      const key = `${page.first}:${page.afterId}`;
      groups.set(key, [...(groups.get(key) ?? []), page]);
    }

    const [totals, ...groupRows] = await Promise.all([
      this.countBooks(authorIds),
      ...[...groups.values()].map((group) => this.pageRows(group)),
    ]);
    const rowsByPage = new Map<string, Row[]>();
    [...groups.values()].forEach((group, i) => {
      for (const page of group) {
        rowsByPage.set(
          `${page.authorId}:${page.first}:${page.afterId}`,
          groupRows[i].filter((row) => row.authorId === page.authorId),
        );
      }
    });

    return pages.map((page) => {
      const rows =
        rowsByPage.get(`${page.authorId}:${page.first}:${page.afterId}`) ?? [];
      const models: BookModel[] = rows.map((row) => ({
        id: row.id,
        title: row.title,
        pageCount: row.pageCount,
        releaseDate: row.releaseDate,
        authorId: row.authorId,
      }));
      return {
        ...toPage('book', models, page.first),
        totalCount: totals.get(page.authorId) ?? 0,
      };
    });
  }

  /**
   * Up to `first + 1` books of each author after the cursor (the extra row
   * says another page follows), numbered per author by id.
   */
  private async pageRows(group: AuthorBooksPage[]): Promise<Row[]> {
    const { first, afterId } = group[0];
    const rows: Row[] = await this.bookRepository.query(
      `SELECT id, title, pageCount, releaseDate, authorId
         FROM (
           SELECT b.id, b.title, b.pageCount, b.releaseDate, b.authorId,
                  ROW_NUMBER() OVER (PARTITION BY b.authorId ORDER BY b.id) AS position
             FROM book b
            WHERE b.authorId IN (?) AND b.id > ?
         ) ranked
        WHERE position <= ?
        ORDER BY authorId, id`,
      [group.map((page) => page.authorId), afterId, first + 1],
    );
    return rows.map((row) => ({ ...row, authorId: Number(row.authorId) }));
  }

  private async countBooks(authorIds: number[]): Promise<Map<number, number>> {
    const rows: Array<{ authorId: number; total: string | number }> =
      await this.bookRepository.query(
        `SELECT authorId, COUNT(*) AS total FROM book
          WHERE authorId IN (?) GROUP BY authorId`,
        [authorIds],
      );
    return new Map(
      rows.map((row) => [Number(row.authorId), Number(row.total)]),
    );
  }
}
