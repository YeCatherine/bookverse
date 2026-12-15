import { INestApplication } from '@nestjs/common';
import { AppConfig } from './config/app-config';

/**
 * Applies the HTTP-level setup shared by `main.ts` and the e2e tests, so
 * the tests exercise the same pipeline the server runs.
 */
export function configureApp(app: INestApplication, config: AppConfig) {
  app.enableCors({ origin: config.corsOrigins });
  return app;
}
