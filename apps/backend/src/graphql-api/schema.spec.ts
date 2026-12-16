import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { printCatalogSchema } from './print-schema';

describe('GraphQL catalog schema', () => {
  it('matches the committed schema.graphql (run `npm run graphql:schema`)', async () => {
    const committed = readFileSync(
      join(__dirname, '../../schema.graphql'),
      'utf8',
    );
    expect(await printCatalogSchema()).toBe(committed);
  });
});
