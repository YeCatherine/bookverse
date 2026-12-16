import { NestFactory } from '@nestjs/core';
import {
  GraphQLSchemaBuilderModule,
  GraphQLSchemaFactory,
} from '@nestjs/graphql';
import { lexicographicSortSchema, printSchema } from 'graphql';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { AuthorResolver } from './author.resolver';
import { BookResolver } from './book.resolver';

export const SCHEMA_FILE = join(__dirname, '../../schema.graphql');

/** The catalog's GraphQL schema as SDL, sorted like the served one. */
export async function printCatalogSchema(): Promise<string> {
  const app = await NestFactory.create(GraphQLSchemaBuilderModule, {
    logger: false,
  });
  try {
    await app.init();
    const schema = await app
      .get(GraphQLSchemaFactory)
      .create([BookResolver, AuthorResolver]);
    return `${printSchema(lexicographicSortSchema(schema))}\n`;
  } finally {
    await app.close();
  }
}

// `npm run graphql:schema` regenerates apps/backend/schema.graphql.
if (require.main === module) {
  printCatalogSchema().then((sdl) => writeFileSync(SCHEMA_FILE, sdl));
}
