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
import { Repository } from 'typeorm';
import { Author } from '../author/entities/author.entity';
import { BooksByAuthorLoader } from './books-by-author.loader';
import { toPage } from './connection';
import { decodeCursor } from './cursor';
import { AuthorConnection, AuthorModel, BookConnection } from './models';
import { PaginationArgs } from './pagination.args';

const toModel = ({ id, firstName, lastName }: Author): AuthorModel => ({
  id,
  firstName,
  lastName,
});

@Resolver(() => AuthorModel)
export class AuthorResolver {
  constructor(
    @InjectRepository(Author)
    private readonly authorRepository: Repository<Author>,
    private readonly booksByAuthor: BooksByAuthorLoader,
  ) {}

  @Query(() => AuthorConnection, {
    description: 'Authors ordered by id, a page at a time.',
  })
  async authors(
    @Args() { first, after }: PaginationArgs,
  ): Promise<AuthorConnection> {
    const query = this.authorRepository
      .createQueryBuilder('author')
      .orderBy('author.id', 'ASC')
      .limit(first + 1);
    if (after) {
      query.where('author.id > :afterId', {
        afterId: decodeCursor('author', after),
      });
    }
    const [rows, totalCount] = await Promise.all([
      query.getMany(),
      this.authorRepository.count(),
    ]);
    return { ...toPage('author', rows.map(toModel), first), totalCount };
  }

  @Query(() => AuthorModel, { nullable: true })
  async author(
    @Args('id', { type: () => Int }) id: number,
  ): Promise<AuthorModel | null> {
    const author = await this.authorRepository.findOneBy({ id });
    return author ? toModel(author) : null;
  }

  @ResolveField(() => BookConnection, {
    description:
      "The author's books ordered by id, a page at a time; `totalCount` " +
      'counts all of them.',
  })
  books(
    @Parent() author: AuthorModel,
    @Args() { first, after }: PaginationArgs,
    @Context('req') request: object,
  ): Promise<BookConnection> {
    return this.booksByAuthor.load(request, {
      authorId: author.id,
      first,
      afterId: after ? decodeCursor('book', after) : 0,
    });
  }
}
