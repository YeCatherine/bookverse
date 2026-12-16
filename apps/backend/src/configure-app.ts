import { INestApplication, ValidationPipe } from '@nestjs/common';
import { AppConfig } from './config/app-config';

/**
 * Applies the HTTP-level setup shared by `main.ts` and the e2e tests, so
 * the tests exercise the same pipeline the server runs.
 */
export function configureApp(app: INestApplication, config: AppConfig) {
  // Credentials: the frontend sends the httpOnly session cookie with its
  // API calls. Only the listed origins get the CORS headers that allow it.
  app.enableCors({ origin: config.corsOrigins, credentials: true });
  // Enforce the class-validator rules declared on the DTOs. `whitelist`
  // drops fields a DTO does not declare (e.g. a client-sent `id`), and
  // `transform` turns JSON strings into the declared types (dates, numbers).
  app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
  return app;
}
