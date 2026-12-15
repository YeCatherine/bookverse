import { INestApplication } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { truncateAllTables } from '../../src/database/truncate';

/** Empties every table of the fixture database between tests. */
export async function resetDatabase(app: INestApplication): Promise<void> {
  await truncateAllTables(app.get(DataSource));
}

export const resetDatabaseOf = truncateAllTables;
