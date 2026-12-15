import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Book } from '../book/entities/book.entity';
import { Chapter } from './entities/chapter.entity';

export type ChapterSummary = Pick<Chapter, 'id' | 'position' | 'title'>;
type Neighbour = Pick<Chapter, 'position' | 'title'> | null;
export type ChapterDetail = Pick<
  Chapter,
  'id' | 'position' | 'title' | 'body'
> & { previous: Neighbour; next: Neighbour };

@Injectable()
export class ChapterService {
  constructor(
    @InjectRepository(Chapter)
    private readonly chapters: Repository<Chapter>,
    @InjectRepository(Book)
    private readonly books: Repository<Book>,
  ) {}

  /** The book's chapters in reading order, without their text. */
  async list(bookId: number): Promise<ChapterSummary[]> {
    await this.assertBookExists(bookId);
    return this.chapters.find({
      select: { id: true, position: true, title: true },
      where: { book: { id: bookId } },
      order: { position: 'ASC' },
    });
  }

  /** One chapter with the titles of the chapters around it. */
  async read(bookId: number, position: number): Promise<ChapterDetail> {
    await this.assertBookExists(bookId);
    const chapter = await this.chapters.findOne({
      select: { id: true, position: true, title: true, body: true },
      where: { book: { id: bookId }, position },
    });
    if (!chapter) {
      throw new NotFoundException(`Book #${bookId} has no chapter ${position}`);
    }
    const neighbour = async (at: number): Promise<Neighbour> => {
      // TypeORM needs the primary key to build an entity from a join.
      const found = await this.chapters.findOne({
        select: { id: true, position: true, title: true },
        where: { book: { id: bookId }, position: at },
      });
      return found ? { position: found.position, title: found.title } : null;
    };
    const [previous, next] = await Promise.all([
      neighbour(position - 1),
      neighbour(position + 1),
    ]);
    return { ...chapter, previous, next };
  }

  private async assertBookExists(bookId: number) {
    if (!(await this.books.exist({ where: { id: bookId } }))) {
      throw new NotFoundException(`Book #${bookId} not found`);
    }
  }
}
