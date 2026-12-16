import {
  Args,
  Context,
  Int,
  Parent,
  Query,
  ResolveField,
  Resolver,
} from '@nestjs/graphql';
import { InjectRepository } from '@nestjs/typeorm';
import { BadRequestException } from '@nestjs/common';
import { Brackets, Repository, SelectQueryBuilder } from 'typeorm';
import { Book } from '../book/entities/book.entity';
import { AuthorLoader } from './author.loader';
import { BookFilter } from './book-filter.input';
import { toPage } from './connection';
import { decodeCursor } from './cursor';
import { AuthorModel, BookConnection, BookModel } from './models';
import { PaginationArgs } from './pagination.args';

@Resolver(() => BookModel)
export class BookResolver {
  constructor(
    @InjectRepository(Book)
    private readonly bookRepository: Repository<Book>,
    private readonly authorLoader: AuthorLoader,
  ) {}

  @Query(() => BookConnection, {
    description:
      'Books ordered by id, a page at a time; `filter` narrows them and ' +
      '`totalCount` counts the matches.',
  })
  async books(
    @Args() { first, after }: PaginationArgs,
    @Args('filter', { type: () => BookFilter, nullable: true })
    filter?: BookFilter | null,
  ): Promise<BookConnection> {
    const matching = () => applyFilter(this.bookRepository, filter);
    const query = matching().orderBy('book.id', 'ASC');
    if (after) {
      query.andWhere('book.id > :afterId', {
        afterId: decodeCursor('book', after),
      });
    }
    // One extra row tells whether another page follows.
    const [rows, totalCount] = await Promise.all([
      toModels(query.limit(first + 1)),
      matching().getCount(),
    ]);
    return { ...toPage('book', rows, first), totalCount };
  }

  @Query(() => BookModel, { nullable: true })
  async book(
    @Args('id', { type: () => Int }) id: number,
  ): Promise<BookModel | null> {
    const [book] = await toModels(
      this.bookRepository
        .createQueryBuilder('book')
        .where('book.id = :id', { id }),
    );
    return book ?? null;
  }

  @ResolveField(() => AuthorModel, { nullable: true })
  author(
    @Parent() book: BookModel,
    @Context('req') request: object,
  ): Promise<AuthorModel | null> | null {
    return book.authorId == null
      ? null
      : this.authorLoader.load(request, book.authorId);
  }
}

/** Escapes LIKE wildcards so a search for "50%" means those characters. */
const likeContains = (text: string) =>
  `%${text.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;

/**
 * Books matching `filter`. Each word of `query` must appear in the title
 * or the author's first or last name; MySQL's default collation compares
 * them ignoring case and accents.
 */
function applyFilter(
  repository: Repository<Book>,
  filter: BookFilter | null | undefined,
): SelectQueryBuilder<Book> {
  // A join without select keeps one raw row per book (many-to-one).
  const query = repository
    .createQueryBuilder('book')
    .leftJoin('book.author', 'author')
    .where('1 = 1');
  if (!filter) return query;
  const { releasedFrom, releasedTo, authorId } = filter;
  if (releasedFrom != null && releasedTo != null && releasedFrom > releasedTo) {
    throw new BadRequestException(
      'releasedFrom must not be later than releasedTo',
    );
  }
  const words = (filter.query ?? '').split(/\s+/).filter(Boolean).slice(0, 8);
  words.forEach((word, i) => {
    query.andWhere(
      new Brackets((match) => {
        const param = { [`word${i}`]: likeContains(word) };
        match
          .where(`book.title LIKE :word${i}`, param)
          .orWhere(`author.firstName LIKE :word${i}`, param)
          .orWhere(`author.lastName LIKE :word${i}`, param);
      }),
    );
  });
  if (authorId != null) {
    query.andWhere('book.authorId = :authorId', { authorId });
  }
  if (releasedFrom != null) {
    query.andWhere('book.releaseDate >= :from', {
      from: `${String(releasedFrom).padStart(4, '0')}-01-01`,
    });
  }
  if (releasedTo != null) {
    query.andWhere('book.releaseDate <= :to', {
      to: `${String(releasedTo).padStart(4, '0')}-12-31`,
    });
  }
  return query;
}

/**
 * Runs a book query and keeps the author foreign key, which TypeORM
 * selects as the raw `book_authorId` column but does not map onto the
 * entity. Joins are many-to-one only, so raw rows and entities line up.
 */
async function toModels(query: SelectQueryBuilder<Book>): Promise<BookModel[]> {
  const { entities, raw } = await query.getRawAndEntities();
  return entities.map((book, i) => ({
    id: book.id,
    title: book.title,
    pageCount: book.pageCount,
    releaseDate: book.releaseDate,
    authorId: raw[i].book_authorId ?? null,
  }));
}
