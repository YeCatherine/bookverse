import { Field, Int, ObjectType } from '@nestjs/graphql';

/**
 * GraphQL types of the catalog. They are separate from the TypeORM
 * entities so that GraphQL-only data (the author foreign key used for
 * batching) never leaks into the REST JSON.
 */
@ObjectType('Author')
export class AuthorModel {
  @Field(() => Int)
  id: number;

  @Field()
  firstName: string;

  @Field()
  lastName: string;
}

@ObjectType('Book')
export class BookModel {
  @Field(() => Int)
  id: number;

  @Field()
  title: string;

  @Field(() => Int)
  pageCount: number;

  @Field({ description: 'Calendar day, "YYYY-MM-DD".' })
  releaseDate: string;

  /** Resolved through the batched author loader; not a schema field. */
  authorId: number | null;
}

@ObjectType()
export class PageInfo {
  @Field()
  hasNextPage: boolean;

  @Field(() => String, { nullable: true })
  endCursor: string | null;
}

@ObjectType()
export class BookEdge {
  @Field()
  cursor: string;

  @Field(() => BookModel)
  node: BookModel;
}

@ObjectType()
export class BookConnection {
  @Field(() => [BookEdge])
  edges: BookEdge[];

  @Field(() => PageInfo)
  pageInfo: PageInfo;

  @Field(() => Int, {
    description: 'Books in the list being paged, on every page.',
  })
  totalCount: number;
}

@ObjectType()
export class AuthorEdge {
  @Field()
  cursor: string;

  @Field(() => AuthorModel)
  node: AuthorModel;
}

@ObjectType()
export class AuthorConnection {
  @Field(() => [AuthorEdge])
  edges: AuthorEdge[];

  @Field(() => PageInfo)
  pageInfo: PageInfo;

  @Field(() => Int, { description: 'Authors in the whole catalog.' })
  totalCount: number;
}
