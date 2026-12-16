import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import { Book } from '../book/entities/book.entity';
import { BookModel } from './models';
// dataloader is CommonJS (`export =`) and esModuleInterop is off.
import DataLoader = require('dataloader');

/**
 * Batches "books of author N": the books of every author a GraphQL request
 * shows come from one query. One DataLoader per request.
 */
@Injectable()
export class BooksByAuthorLoader {
  private readonly loaders = new WeakMap<
    object,
    DataLoader<number, BookModel[]>
  >();

  constructor(
    @InjectRepository(Book)
    private readonly bookRepository: Repository<Book>,
  ) {}

  load(request: object, authorId: number): Promise<BookModel[]> {
    let loader = this.loaders.get(request);
    if (!loader) {
      loader = new DataLoader((ids: readonly number[]) => this.batch(ids));
      this.loaders.set(request, loader);
    }
    return loader.load(authorId);
  }

  private async batch(authorIds: readonly number[]): Promise<BookModel[][]> {
    const rows = await this.bookRepository.find({
      where: { author: { id: In([...authorIds]) } },
      // Puts the author's id (not the author) on `author`.
      loadRelationIds: { relations: ['author'] },
      order: { id: 'ASC' },
    });
    const byAuthor = new Map<number, BookModel[]>(
      authorIds.map((id) => [id, []]),
    );
    for (const row of rows) {
      const authorId = row.author as unknown as number;
      byAuthor.get(authorId)?.push({
        id: row.id,
        title: row.title,
        pageCount: row.pageCount,
        releaseDate: row.releaseDate,
        authorId,
      });
    }
    return authorIds.map((id) => byAuthor.get(id) ?? []);
  }
}
