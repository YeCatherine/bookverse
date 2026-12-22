import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { readAppConfig } from './config/app-config';
import { configureApp } from './configure-app';
import { setupSwagger } from './swagger';

async function bootstrap() {
  const config = readAppConfig();
  const app = configureApp(await NestFactory.create(AppModule), config);
  setupSwagger(app);

  await app.listen(config.port);
}
bootstrap();
