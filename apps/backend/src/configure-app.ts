import { INestApplication, ValidationPipe } from '@nestjs/common';
import { AppConfig } from './config/app-config';

/**
 * Applies the HTTP-level setup shared by `main.ts` and the e2e tests, so
 * the tests exercise the same pipeline the server runs.
 */
export function configureApp(app: INestApplication, config: AppConfig) {
  app.enableCors({ origin: config.corsOrigins });
  // Enforce the class-validator rules declared on the DTOs. `whitelist`
  // drops fields a DTO does not declare (e.g. a client-sent `id`), and
  // `transform` turns JSON strings into the declared types (dates, numbers).
  app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
  return app;
}
