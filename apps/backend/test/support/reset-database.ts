import { INestApplication } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { truncateAllTables } from '../../src/database/truncate';
import { createEditorSession } from './accounts';

/**
 * Empties every table of the fixture database between tests, then signs in
 * a synthetic editor whose headers `asEditor()` returns, so tests can
 * write to the catalog.
 */
export async function resetDatabase(
  app: INestApplication,
  { editor = true }: { editor?: boolean } = {},
): Promise<void> {
  const dataSource = app.get(DataSource);
  await truncateAllTables(dataSource);
  if (editor) await createEditorSession(dataSource);
}

export const resetDatabaseOf = truncateAllTables;
