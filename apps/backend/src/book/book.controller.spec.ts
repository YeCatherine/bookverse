import { Test, TestingModule } from '@nestjs/testing';
import { BookController } from './book.controller';
import { BookService } from './book.service';
import { CsrfGuard } from '../auth/csrf.guard';
import { EditorGuard } from '../auth/editor.guard';
import { SessionGuard } from '../auth/session.guard';

describe('BookController', () => {
  let controller: BookController;

  // Mocking the BookService
  const mockBookService = {
    create: jest.fn((dto) => {
      return {
        id: Date.now(),
        ...dto,
      };
    }),
    findAll: jest.fn().mockReturnValue([]),
    findOne: jest.fn().mockImplementation((id) => {
      return { id, title: 'Test Book', pageCount: 100, author: {} };
    }),
    update: jest.fn().mockImplementation((id, dto) => ({ id, ...dto })),
    remove: jest.fn().mockImplementation((id) => ({ id })),
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [BookController],
      providers: [
        {
          provide: BookService,
          useValue: mockBookService,
        },
      ],
    })
      // Access rules are covered by test/editorial.e2e-spec.ts; here the
      // guards are stubbed so the controller can be built on its own.
      .overrideGuard(CsrfGuard)
      .useValue({ canActivate: () => true })
      .overrideGuard(SessionGuard)
      .useValue({ canActivate: () => true })
      .overrideGuard(EditorGuard)
      .useValue({ canActivate: () => true })
      .compile();

    controller = module.get<BookController>(BookController);
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });

  describe('findAll()', () => {
    it('should return an array of books', async () => {
      expect(await controller.findAll(1, 10)).toEqual([]);
      expect(mockBookService.findAll).toHaveBeenCalled();
    });

    it('caps the page size at 100, as the GraphQL catalogue does', async () => {
      mockBookService.findAll.mockClear();
      await controller.findAll(2, 1000);
      expect(mockBookService.findAll).toHaveBeenLastCalledWith(2, 100);
      await controller.findAll(1, 100);
      expect(mockBookService.findAll).toHaveBeenLastCalledWith(1, 100);
      await controller.findAll(1, 25);
      expect(mockBookService.findAll).toHaveBeenLastCalledWith(1, 25);
      await controller.findAll(0, 0);
      expect(mockBookService.findAll).toHaveBeenLastCalledWith(1, 10);
    });
  });

  describe('findOne()', () => {
    it('should get a single book', async () => {
      const id = 1;
      expect(await controller.findOne(id)).toEqual({
        id,
        title: 'Test Book',
        pageCount: 100,
        author: {},
      });
      expect(mockBookService.findOne).toHaveBeenCalledWith(id);
    });
  });

  describe('update()', () => {
    it('should update a book', async () => {
      const id = 1;

      const updateBookDto = {
        title: 'Updated Book',
        authorId: 1,
        pageCount: 200,
        releaseDate: '2023-04-18',
      };
      expect(await controller.update(id, updateBookDto)).toEqual({
        id,
        ...updateBookDto,
      });
      expect(mockBookService.update).toHaveBeenCalledWith(id, updateBookDto);
    });
  });

  describe('remove()', () => {
    it('should delete a book', async () => {
      const id = 1;
      expect(await controller.remove(id)).toEqual({ id });
      expect(mockBookService.remove).toHaveBeenCalledWith(id);
    });
  });
});
