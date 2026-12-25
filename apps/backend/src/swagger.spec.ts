import { INestApplication } from '@nestjs/common';
// Loaded while Jest collects this file, not inside the first test. Nest's
// testing module requires the Express adapter lazily in compile(): about 270
// modules through Jest's module registry. On a busy machine that one-off load
// alone took the first test past Jest's 5 s limit, and only the first test
// paid it.
import '@nestjs/platform-express';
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
    // Listen on IPv4 loopback, as test/support/create-test-app.ts does. Left
    // unbound, supertest listens on port 0 of `::` and then calls
    // 127.0.0.1:<port>; another process can still bind 127.0.0.1 on that
    // port and answer instead (seen as a 404 for /api-json in a parallel run).
    await app.listen(0, '127.0.0.1');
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
