import { DataSourceOptions } from 'typeorm';
import { Author } from '../author/entities/author.entity';
import { Book } from '../book/entities/book.entity';
import { BaselineSchema1706566648000 } from './migrations/1706566648000-BaselineSchema';
import { BookUpdatedAtOnUpdate1797361533000 } from './migrations/1797361533000-BookUpdatedAtOnUpdate';

export const entities = [Author, Book];

/** Ordered list of schema migrations; append new ones at the end. */
export const migrations = [
  BaselineSchema1706566648000,
  BookUpdatedAtOnUpdate1797361533000,
];

/**
 * Connection settings shared by the Nest app and the TypeORM CLI.
 *
 * The schema is owned by migrations: `synchronize` is off, and pending
 * migrations run when the app starts unless DB_MIGRATIONS_RUN=false.
 */
export function dataSourceOptions(
  env: NodeJS.ProcessEnv = process.env,
): DataSourceOptions {
  return {
    type: 'mysql',
    host: env.MYSQL_HOST,
    port: Number(env.MYSQL_PORT ?? 3306),
    username: env.MYSQL_USER,
    password: env.MYSQL_PASSWORD,
    database: env.MYSQL_DATABASE,
    entities,
    migrations,
    synchronize: false,
    migrationsRun: env.DB_MIGRATIONS_RUN !== 'false',
  };
}
