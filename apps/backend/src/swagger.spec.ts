import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import * as request from 'supertest';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { setupSwagger } from './swagger';

describe('setupSwagger', () => {
  let app: INestApplication;

  const start = async (nodeEnv: string | undefined) => {
    const module = await Test.createTestingModule({
      controllers: [AppController],
      providers: [AppService],
    }).compile();
    app = module.createNestApplication();
    const served = setupSwagger(app, nodeEnv);
    await app.init();
    return served;
  };

  afterEach(async () => {
    await app.close();
  });

  it('serves the API documentation, titled BookVerse API, outside production', async () => {
    expect(await start('development')).toBe(true);
    await request(app.getHttpServer()).get('/api').expect(200);
    const { body } = await request(app.getHttpServer())
      .get('/api-json')
      .expect(200);
    expect(body.info.title).toBe('BookVerse API');
  });

  it('serves it when NODE_ENV is not set', async () => {
    expect(await start(undefined)).toBe(true);
    await request(app.getHttpServer()).get('/api-json').expect(200);
  });

  it('does not serve it in production', async () => {
    expect(await start('production')).toBe(false);
    await request(app.getHttpServer()).get('/api').expect(404);
    await request(app.getHttpServer()).get('/api-json').expect(404);
  });
});
