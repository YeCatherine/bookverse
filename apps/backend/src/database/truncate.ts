import { DataSource } from 'typeorm';

/**
 * Empties every entity table (not the migrations table).
 *
 * FOREIGN_KEY_CHECKS is a session variable, so all statements run on one
 * dedicated connection; otherwise a pooled connection could be returned
 * with the checks still disabled and hide foreign-key violations.
 */
export async function truncateAllTables(dataSource: DataSource) {
  const runner = dataSource.createQueryRunner();
  await runner.connect();
  try {
    await runner.query('SET FOREIGN_KEY_CHECKS = 0');
    for (const entity of dataSource.entityMetadatas) {
      await runner.query(`TRUNCATE TABLE \`${entity.tableName}\``);
    }
  } finally {
    await runner.query('SET FOREIGN_KEY_CHECKS = 1');
    await runner.release();
  }
}
