import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import { Author } from '../author/entities/author.entity';
import { AuthorModel } from './models';
// dataloader is CommonJS (`export =`) and esModuleInterop is off.
import DataLoader = require('dataloader');

/**
 * Batches author lookups: all authors a GraphQL request asks for are
 * fetched with one query. One DataLoader per request (keyed by the request
 * object), so nothing is cached across requests or users.
 */
@Injectable()
export class AuthorLoader {
  private readonly loaders = new WeakMap<
    object,
    DataLoader<number, AuthorModel | null>
  >();

  constructor(
    @InjectRepository(Author)
    private readonly authors: Repository<Author>,
  ) {}

  load(request: object, id: number): Promise<AuthorModel | null> {
    let loader = this.loaders.get(request);
    if (!loader) {
      loader = new DataLoader((ids: readonly number[]) => this.batch(ids));
      this.loaders.set(request, loader);
    }
    return loader.load(id);
  }

  private async batch(
    ids: readonly number[],
  ): Promise<Array<AuthorModel | null>> {
    const rows = await this.authors.findBy({ id: In([...ids]) });
    const byId = new Map(rows.map((row) => [row.id, row]));
    return ids.map((id) => {
      const row = byId.get(id);
      return row
        ? { id: row.id, firstName: row.firstName, lastName: row.lastName }
        : null;
    });
  }
}
