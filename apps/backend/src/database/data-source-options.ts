import { DataSourceOptions } from 'typeorm';
import { Account } from '../account/entities/account.entity';
import { Session } from '../auth/entities/session.entity';
import { Author } from '../author/entities/author.entity';
import { Book } from '../book/entities/book.entity';
import { Chapter } from '../chapter/entities/chapter.entity';
import { ReadingList } from '../library/entities/reading-list.entity';
import { ReadingListItem } from '../library/entities/reading-list-item.entity';
import { Annotation } from '../reading/entities/annotation.entity';
import { ReadingProgress } from '../reading/entities/reading-progress.entity';
import { BaselineSchema1706566648000 } from './migrations/1706566648000-BaselineSchema';
import { BookUpdatedAtOnUpdate1797361533000 } from './migrations/1797361533000-BookUpdatedAtOnUpdate';
import { BookReleaseDateAsDate1797373930000 } from './migrations/1797373930000-BookReleaseDateAsDate';
import { CreateChapter1797375965000 } from './migrations/1797375965000-CreateChapter';
import { CreateAccountsAndLibrary1797391699000 } from './migrations/1797391699000-CreateAccountsAndLibrary';
import { AddReadingListShelves1797397719000 } from './migrations/1797397719000-AddReadingListShelves';
import { CreateReadingProgressAndAnnotations1797404000000 } from './migrations/1797404000000-CreateReadingProgressAndAnnotations';
import { AddBookOfflineAllowed1797420000000 } from './migrations/1797420000000-AddBookOfflineAllowed';
import { AccountEmailExactMatch1798365600000 } from './migrations/1798365600000-AccountEmailExactMatch';

export const entities = [
  Author,
  Book,
  Chapter,
  Account,
  Session,
  ReadingList,
  ReadingListItem,
  ReadingProgress,
  Annotation,
];

/** Ordered list of schema migrations; append new ones at the end. */
export const migrations = [
  BaselineSchema1706566648000,
  BookUpdatedAtOnUpdate1797361533000,
  BookReleaseDateAsDate1797373930000,
  CreateChapter1797375965000,
  CreateAccountsAndLibrary1797391699000,
  AddReadingListShelves1797397719000,
  CreateReadingProgressAndAnnotations1797404000000,
  AddBookOfflineAllowed1797420000000,
  AccountEmailExactMatch1798365600000,
];

/**
 * Connection settings shared by the Nest app and the TypeORM CLI.
 *
 * The schema is owned by migrations: `synchronize` is off, and pending
 * migrations run when the app starts unless DB_MIGRATIONS_RUN=false.
 *
 * Time: DATETIME columns hold UTC (`timezone: 'Z'`), so MySQL must run
 * with time_zone '+00:00' (the official Docker image does). DATE columns
 * come back as plain "YYYY-MM-DD" strings (`dateStrings`), never as a
 * Date in the API server's local time zone.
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
    timezone: 'Z',
    dateStrings: ['DATE'],
    entities,
    migrations,
    synchronize: false,
    migrationsRun: env.DB_MIGRATIONS_RUN !== 'false',
  };
}
