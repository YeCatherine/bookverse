/**
 * npm run seed         - load the sample catalog (idempotent)
 * npm run seed:reset   - empty every table, then load it
 */
import 'reflect-metadata';
import { config } from 'dotenv';
import { DataSource } from 'typeorm';
import { dataSourceOptions } from '../data-source-options';
import { seedCatalog } from './seed';

config({ path: '.env' });

async function main() {
  const reset = process.argv.includes('--reset');
  const dataSource = await new DataSource({
    ...dataSourceOptions(process.env),
    migrationsRun: true,
  }).initialize();
  try {
    const result = await seedCatalog(dataSource, { reset });
    console.log(`Seeded sample catalog${reset ? ' after reset' : ''}:`, result);
  } finally {
    await dataSource.destroy();
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
