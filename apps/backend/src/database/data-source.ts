import 'reflect-metadata';
import { config } from 'dotenv';
import { DataSource } from 'typeorm';
import { dataSourceOptions } from './data-source-options';

// Used by the TypeORM CLI (npm run migration:*). Reads apps/backend/.env
// like the app does; real environment variables take precedence.
config({ path: '.env' });

export default new DataSource(dataSourceOptions(process.env));
