import type { FixtureDB } from './global-setup';

export default async function globalTeardown(): Promise<void> {
  const db = (globalThis as { __FIXTURE_DB__?: FixtureDB }).__FIXTURE_DB__;
  await db?.stop();
}
