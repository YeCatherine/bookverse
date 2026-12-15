import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { QueryFailedError, Repository } from 'typeorm';
import { CreateAuthorDto } from './dto/create-author.dto';
import { UpdateAuthorDto } from './dto/update-author.dto';
import { Author } from './entities/author.entity';

@Injectable()
export class AuthorService {
  constructor(
    @InjectRepository(Author)
    private authorRepository: Repository<Author>,
  ) {}

  create(createAuthorDto: CreateAuthorDto) {
    const author = this.authorRepository.create(createAuthorDto);
    return this.authorRepository.save(author);
  }

  async findAll(page: number, limit: number) {
    const [data, count] = await this.authorRepository.findAndCount({
      skip: (page - 1) * limit,
      take: limit,
    });

    const totalPages = Math.ceil(count / limit);
    return { data, count, currentPage: page, totalPages };
  }

  async findOne(id: number): Promise<Author> {
    const author = await this.authorRepository.findOne({ where: { id } });
    if (!author) {
      throw new NotFoundException(`Author #${id} not found`);
    }
    return author;
  }

  async update(id: number, updateAuthorDto: UpdateAuthorDto): Promise<Author> {
    const author = await this.authorRepository.preload({
      id: id,
      ...updateAuthorDto,
    });

    if (!author) {
      throw new NotFoundException(`Author #${id} not found`);
    }

    return this.authorRepository.save(author);
  }

  async remove(id: number): Promise<void> {
    let affected: number | null | undefined;
    try {
      ({ affected } = await this.authorRepository.delete(id));
    } catch (error) {
      if (
        error instanceof QueryFailedError &&
        (error.driverError as { code?: string })?.code ===
          'ER_ROW_IS_REFERENCED_2'
      ) {
        throw new ConflictException(
          `Author #${id} still has books; delete or reassign them first`,
        );
      }
      throw error;
    }
    if (!affected) {
      throw new NotFoundException(`Author #${id} not found`);
    }
  }
}
