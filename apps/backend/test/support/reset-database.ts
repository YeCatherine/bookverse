import { INestApplication } from '@nestjs/common';
import { DataSource } from 'typeorm';

/** Empties every table of the fixture database between tests. */
export async function resetDatabase(app: INestApplication): Promise<void> {
  const dataSource = app.get(DataSource);
  await dataSource.query('SET FOREIGN_KEY_CHECKS = 0');
  try {
    for (const entity of dataSource.entityMetadatas) {
      await dataSource.query(`TRUNCATE TABLE \`${entity.tableName}\``);
    }
  } finally {
    await dataSource.query('SET FOREIGN_KEY_CHECKS = 1');
  }
}
