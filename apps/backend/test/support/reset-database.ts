import { INestApplication } from '@nestjs/common';
import { DataSource } from 'typeorm';

/**
 * Empties every table of the fixture database between tests.
 *
 * FOREIGN_KEY_CHECKS is a session variable, so all statements run on one
 * dedicated connection; otherwise a pooled connection could be returned
 * with the checks still disabled and hide foreign-key violations.
 */
export async function resetDatabase(app: INestApplication): Promise<void> {
  const runner = app.get(DataSource).createQueryRunner();
  await runner.connect();
  try {
    await runner.query('SET FOREIGN_KEY_CHECKS = 0');
    for (const entity of runner.connection.entityMetadatas) {
      await runner.query(`TRUNCATE TABLE \`${entity.tableName}\``);
    }
  } finally {
    await runner.query('SET FOREIGN_KEY_CHECKS = 1');
    await runner.release();
  }
}
