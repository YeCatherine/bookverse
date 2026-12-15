import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { AppModule } from '../../src/app.module';
import { readAppConfig } from '../../src/config/app-config';
import { configureApp } from '../../src/configure-app';

/**
 * Boots the real AppModule against the fixture database with the same
 * HTTP pipeline as `main.ts`. `env` overrides the HTTP settings only.
 */
export async function createTestApp(
  env: NodeJS.ProcessEnv = {},
): Promise<INestApplication> {
  const moduleFixture = await Test.createTestingModule({
    imports: [AppModule],
  }).compile();
  const app = moduleFixture.createNestApplication();
  configureApp(app, readAppConfig(env));
  // Listen on IPv4 loopback explicitly. Left unbound, supertest listens on
  // port 0 of `::` and then calls 127.0.0.1:<port>; on macOS that port can
  // still belong to another process bound to 127.0.0.1 only, which then
  // answers the request (seen as a random 404).
  await app.listen(0, '127.0.0.1');
  return app;
}
