import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { SwaggerModule, DocumentBuilder } from '@nestjs/swagger';
import { readAppConfig } from './config/app-config';
import { configureApp } from './configure-app';

async function bootstrap() {
  const config = readAppConfig();
  const app = configureApp(await NestFactory.create(AppModule), config);
  const swaggerConfig = new DocumentBuilder()
    .setTitle('Example API')
    .setDescription('The example API description')
    .setVersion('1.0')
    .build();
  const document = SwaggerModule.createDocument(app, swaggerConfig);
  SwaggerModule.setup('api', app, document);

  await app.listen(config.port);
}
bootstrap();
