import { INestApplication } from '@nestjs/common';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';

/**
 * Serves the OpenAPI documentation at /api (and /api-json), except in
 * production, where the API does not describe itself. Returns whether it
 * was set up.
 */
export function setupSwagger(
  app: INestApplication,
  nodeEnv: string | undefined = process.env.NODE_ENV,
): boolean {
  if (nodeEnv === 'production') return false;
  const config = new DocumentBuilder()
    .setTitle('BookVerse API')
    .setDescription('The BookVerse catalogue, reading and library API')
    .setVersion('1.0')
    .build();
  SwaggerModule.setup('api', app, SwaggerModule.createDocument(app, config));
  return true;
}
