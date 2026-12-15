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
  await app.init();
  return app;
}
