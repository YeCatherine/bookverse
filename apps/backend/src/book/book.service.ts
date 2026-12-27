import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DeepPartial, QueryFailedError, Repository } from 'typeorm';
import { Book } from './entities/book.entity';
import { CreateBookDto } from './dto/create-book.dto';
import { UpdateBookDto } from './dto/update-book.dto';

@Injectable()
export class BookService {
  constructor(
    @InjectRepository(Book)
    private bookRepository: Repository<Book>,
  ) {}

  async create(createBookDto: CreateBookDto): Promise<Book> {
    const book = this.bookRepository.create(toBookFields(createBookDto));
    return this.saveWithAuthorCheck(book);
  }

  async findAll(
    page = 1,
    limit = 10,
  ): Promise<{
    data: Book[];
    count: number;
    currentPage: number;
    totalPages: number;
  }> {
    // Validate page and limit
    page = page > 0 ? page : 1;
    limit = limit > 0 ? limit : 10;

    const [data, count] = await this.bookRepository.findAndCount({
      order: { id: 'ASC' },
      skip: (page - 1) * limit,
      take: limit,
    });

    // Calculate the total number of pages
    const totalPages = Math.ceil(count / limit);

    // Return the data along with pagination details
    return { data, count, currentPage: page, totalPages };
  }

  async findOne(id: number): Promise<Book> {
    const book = await this.bookRepository.findOne({
      where: { id },
      relations: { author: true },
    });
    if (!book) {
      throw new NotFoundException(`Book #${id} not found`);
    }
    return book;
  }

  async update(id: number, updateBookDto: UpdateBookDto): Promise<Book> {
    const book = await this.bookRepository.preload({
      id: id,
      ...toBookFields(updateBookDto),
    });

    if (!book) {
      throw new NotFoundException(`Book #${id} not found`);
    }

    return this.saveWithAuthorCheck(book);
  }

  async remove(id: number): Promise<void> {
    const { affected } = await this.bookRepository.delete(id);
    if (!affected) {
      throw new NotFoundException(`Book #${id} not found`);
    }
  }

  /** Saves a book, reporting an unknown author as a client error. */
  private async saveWithAuthorCheck(book: Book): Promise<Book> {
    try {
      return await this.bookRepository.save(book);
    } catch (error) {
      if (
        error instanceof QueryFailedError &&
        (error.driverError as { code?: string })?.code ===
          'ER_NO_REFERENCED_ROW_2'
      ) {
        throw new BadRequestException(
          `Author #${book.author?.id} does not exist`,
        );
      }
      throw error;
    }
  }
}

/**
 * The API takes `authorId`, but the entity only knows the `author`
 * relation; TypeORM silently drops unknown properties, so map it here.
 */
function toBookFields(dto: CreateBookDto | UpdateBookDto): DeepPartial<Book> {
  const { authorId, ...fields } = dto;
  return authorId === undefined
    ? fields
    : { ...fields, author: { id: authorId } };
}
