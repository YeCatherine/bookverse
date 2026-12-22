import { defineConfig } from 'vitest/config';

/**
 * The offline-sync measurement (scripts/measure-offline-sync.test.ts). It
 * starts the real API on a throw-away database, so it is not part of
 * `npm test`; run it with `npm run measure:sync`.
 */
export default defineConfig({
  test: {
    include: ['scripts/measure-*.test.ts'],
    testTimeout: 300_000,
    hookTimeout: 240_000,
  },
});
