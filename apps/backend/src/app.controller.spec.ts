import { Test, TestingModule } from '@nestjs/testing';
import { AppController } from './app.controller';
import { AppService } from './app.service';

describe('AppController', () => {
  let appController: AppController;

  beforeEach(async () => {
    const app: TestingModule = await Test.createTestingModule({
      controllers: [AppController],
      providers: [AppService],
    }).compile();

    appController = app.get<AppController>(AppController);
  });

  describe('root', () => {
    it('names the service and links nowhere', () => {
      const greeting = appController.getHello();
      expect(greeting).toBe('BookVerse API');
      expect(greeting).not.toMatch(/https?:|localhost|swagger/i);
    });
  });
});
