import { NotFoundException } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { BookService } from './book.service';
import { getRepositoryToken } from '@nestjs/typeorm';
import { Book } from './entities/book.entity';

describe('BookService', () => {
  let service: BookService;
  let mockRepository;

  beforeEach(async () => {
    mockRepository = {
      create: jest.fn().mockImplementation((dto) => dto),
      save: jest
        .fn()
        .mockImplementation((book) =>
          Promise.resolve({ id: Date.now(), ...book }),
        ),
      findAndCount: jest
        .fn()
        .mockImplementation(() => Promise.resolve([[new Book()], 1])),
      findOne: jest.fn().mockImplementation(() => Promise.resolve(new Book())),
      preload: jest
        .fn()
        .mockImplementation((update) => Promise.resolve(update)),
      delete: jest.fn().mockResolvedValue({ affected: 1 }),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        BookService,
        {
          provide: getRepositoryToken(Book),
          useValue: mockRepository,
        },
      ],
    }).compile();

    service = module.get<BookService>(BookService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('create()', () => {
    it('should successfully create a book', async () => {
      // Updated to include all required properties of CreateBookDto
      const bookDto = {
        title: 'New Book',
        pageCount: 100,
        authorId: 1,
        releaseDate: '2023-04-18',
      };
      const { authorId, ...fields } = bookDto;
      const expected = { ...fields, author: { id: authorId } };
      expect(await service.create(bookDto)).toEqual(
        expect.objectContaining(expected),
      );
      expect(mockRepository.create).toHaveBeenCalledWith(expected);
      expect(mockRepository.save).toHaveBeenCalledWith(expected);
    });
  });

  describe('findAll()', () => {
    it('should return a pagination object with books', async () => {
      const result = await service.findAll();
      expect(result).toHaveProperty('data');
      expect(result).toHaveProperty('count');
      expect(result).toHaveProperty('currentPage');
      expect(result).toHaveProperty('totalPages');
      expect(mockRepository.findAndCount).toHaveBeenCalled();
    });

    it('orders by id, so walking the pages misses and repeats nothing', async () => {
      await service.findAll(2, 100);
      expect(mockRepository.findAndCount).toHaveBeenCalledWith({
        order: { id: 'ASC' },
        skip: 100,
        take: 100,
      });
    });
  });

  describe('findOne()', () => {
    it('should return a single book', async () => {
      const id = 1;
      await service.findOne(id);
      expect(mockRepository.findOne).toHaveBeenCalledWith({
        where: { id },
        relations: { author: true },
      });
    });
  });

  describe('update()', () => {
    it('should update and return the book', async () => {
      const id = 1;
      const updateBookDto = {
        title: 'Updated Title',
        authorId: 1,
        pageCount: 200,
        releaseDate: '2023-04-18',
      };
      const { authorId, ...fields } = updateBookDto;
      const expected = { id, ...fields, author: { id: authorId } };
      const updatedBook = await service.update(id, updateBookDto);
      expect(updatedBook).toEqual(expect.objectContaining(expected));
      expect(mockRepository.preload).toHaveBeenCalledWith(expected);
    });

    it('leaves the author untouched when authorId is omitted', async () => {
      await service.update(1, { title: 'Only the title' });
      expect(mockRepository.preload).toHaveBeenCalledWith({
        id: 1,
        title: 'Only the title',
      });
    });

    it('should throw an error if the book does not exist', async () => {
      mockRepository.preload.mockReturnValue(undefined);
      const id = 1;
      const updateBookDto = {
        title: 'Updated Title',
        authorId: 1,
        pageCount: 200,
        releaseDate: '2023-04-18',
      };

      await expect(service.update(id, updateBookDto)).rejects.toThrow(Error);
    });
  });

  describe('remove()', () => {
    it('should remove the book', async () => {
      const id = 1;
      await service.remove(id);
      expect(mockRepository.delete).toHaveBeenCalledWith(id);
    });

    it('should report a missing book as not found', async () => {
      mockRepository.delete.mockResolvedValueOnce({ affected: 0 });
      await expect(service.remove(1)).rejects.toBeInstanceOf(NotFoundException);
    });
  });

  describe('findOne() for a missing book', () => {
    it('should throw NotFoundException', async () => {
      mockRepository.findOne.mockResolvedValueOnce(null);
      await expect(service.findOne(1)).rejects.toBeInstanceOf(
        NotFoundException,
      );
    });
  });
});
