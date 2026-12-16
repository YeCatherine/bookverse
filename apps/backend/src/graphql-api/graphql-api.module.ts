import { ApolloDriver, ApolloDriverConfig } from '@nestjs/apollo';
import { Module } from '@nestjs/common';
import { GraphQLModule } from '@nestjs/graphql';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Author } from '../author/entities/author.entity';
import { Book } from '../book/entities/book.entity';
import { AuthorLoader } from './author.loader';
import { AuthorResolver } from './author.resolver';
import { BooksByAuthorLoader } from './books-by-author.loader';
import { BookResolver } from './book.resolver';
import { formatGraphqlError } from './format-error';
import { queryLimitsPlugin } from './query-limits';

/**
 * Read-only GraphQL catalog at /graphql, next to the REST API. The schema
 * is generated from the decorated model classes (code first).
 */
@Module({
  imports: [
    TypeOrmModule.forFeature([Book, Author]),
    GraphQLModule.forRoot<ApolloDriverConfig>({
      driver: ApolloDriver,
      autoSchemaFile: true,
      sortSchema: true,
      // No GraphiQL/landing page; Apollo's CSRF prevention stays on.
      playground: false,
      context: ({ req }: { req: object }) => ({ req }),
      // Apollo adds stack traces unless NODE_ENV=production, which nothing
      // in this repository sets; never send them.
      includeStacktraceInErrorResponses: false,
      formatError: formatGraphqlError,
      // Depth and cost are checked before any resolver runs.
      plugins: [queryLimitsPlugin()],
    }),
  ],
  providers: [BookResolver, AuthorResolver, AuthorLoader, BooksByAuthorLoader],
})
export class GraphqlApiModule {}
