import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, QueryFailedError, Repository } from 'typeorm';
import { Book } from '../book/entities/book.entity';
import { Chapter } from '../chapter/entities/chapter.entity';
import { CreateAnnotationDto } from './dto/annotation.dto';
import { ProgressDto } from './dto/progress.dto';
import { Annotation } from './entities/annotation.entity';
import { ReadingProgress } from './entities/reading-progress.entity';
import { paragraphsOf } from './paragraphs';

export const MAX_ANNOTATIONS_PER_BOOK = 1000;

export interface ProgressView {
  chapter: number;
  paragraph: number;
  offset: number;
  updatedAt: Date;
}

export interface AnnotationView {
  id: number;
  clientId: string;
  chapter: number;
  paragraph: number;
  start: number;
  end: number;
  quote: string;
  note: string | null;
  version: number;
  createdAt: Date;
  updatedAt: Date;
}

type Place = Pick<ProgressView, 'chapter' | 'paragraph' | 'offset'>;

/** Compares two places in a book: negative when `a` comes first. */
export const comparePlaces = (a: Place, b: Place): number =>
  a.chapter - b.chapter || a.paragraph - b.paragraph || a.offset - b.offset;

const isDuplicate = (err: unknown) =>
  err instanceof QueryFailedError &&
  (err as QueryFailedError & { code?: string }).code === 'ER_DUP_ENTRY';

const isDeadlock = (err: unknown) =>
  err instanceof QueryFailedError &&
  (err as QueryFailedError & { code?: string }).code === 'ER_LOCK_DEADLOCK';

/**
 * InnoDB may still pick a transaction as a deadlock victim under load; it
 * rolled back, so running it again is safe. A few attempts, then the error.
 */
async function withDeadlockRetry<T>(work: () => Promise<T>): Promise<T> {
  for (let attempt = 1; ; attempt++) {
    try {
      return await work();
    } catch (err) {
      if (!isDeadlock(err) || attempt >= 3) throw err;
    }
  }
}

const progressView = (row: ReadingProgress): ProgressView => ({
  chapter: row.chapter,
  paragraph: row.paragraph,
  offset: row.offset,
  updatedAt: row.updatedAt,
});

const annotationView = (row: Annotation): AnnotationView => ({
  id: row.id,
  clientId: row.clientId,
  chapter: row.chapter,
  paragraph: row.paragraph,
  start: row.start,
  end: row.end,
  quote: row.quote,
  note: row.note,
  version: row.version,
  createdAt: row.createdAt,
  updatedAt: row.updatedAt,
});

/** A reader's place in each book, and their highlights and notes. */
@Injectable()
export class ReadingService {
  constructor(
    @InjectRepository(ReadingProgress)
    private readonly progressRows: Repository<ReadingProgress>,
    @InjectRepository(Annotation)
    private readonly annotations: Repository<Annotation>,
    @InjectRepository(Book)
    private readonly books: Repository<Book>,
    @InjectRepository(Chapter)
    private readonly chapters: Repository<Chapter>,
    private readonly dataSource: DataSource,
  ) {}

  async progress(
    accountId: number,
    bookId: number,
  ): Promise<{ progress: ProgressView | null }> {
    await this.requireBook(bookId);
    const row = await this.progressRows.findOneBy({
      account: { id: accountId },
      book: { id: bookId },
    });
    return { progress: row ? progressView(row) : null };
  }

  /**
   * Moves the reader's place. Forward always; backward only when the
   * reader asked (`backward: true`). Otherwise the stored place stays and
   * `moved: false` tells the client the reader is further on elsewhere.
   * The row is locked while compared, so racing devices cannot interleave.
   */
  async saveProgress(
    accountId: number,
    bookId: number,
    dto: ProgressDto,
  ): Promise<{ progress: ProgressView; moved: boolean }> {
    const paragraphs = await this.chapterParagraphs(bookId, dto.chapter);
    if (dto.paragraph >= paragraphs.length) {
      throw new BadRequestException(
        `Chapter ${dto.chapter} has ${paragraphs.length} paragraphs`,
      );
    }
    const place = {
      chapter: dto.chapter,
      paragraph: dto.paragraph,
      offset: dto.offset,
    };
    const where = { account: { id: accountId }, book: { id: bookId } };
    // The first save inserts. Doing it outside the transaction means the
    // locked read below always finds a row: locking a missing row takes a
    // gap lock, and racing first saves would deadlock on it.
    if (!(await this.progressRows.countBy(where))) {
      try {
        const created = await this.progressRows.save(
          this.progressRows.create({ ...place, ...where }),
        );
        return { progress: progressView(created), moved: true };
      } catch (err) {
        if (!isDuplicate(err)) throw err;
        // Another first save won; compare against it below.
      }
    }
    return withDeadlockRetry(() =>
      this.dataSource.transaction(async (manager) => {
        const repo = manager.getRepository(ReadingProgress);
        // Locks this one row by its own columns. Locking through joins
        // (as findOne with relations does) also locks the account and book
        // rows, which racing first saves lock for their foreign keys: that
        // deadlocked.
        const current = await repo
          .createQueryBuilder('progress')
          .where('progress.accountId = :accountId', { accountId })
          .andWhere('progress.bookId = :bookId', { bookId })
          .setLock('pessimistic_write')
          .getOneOrFail();
        const order = comparePlaces(place, current);
        if (order === 0 || (order < 0 && !dto.backward)) {
          return { progress: progressView(current), moved: false };
        }
        await repo.update({ id: current.id }, place);
        const saved = await repo.findOneByOrFail({ id: current.id });
        return { progress: progressView(saved), moved: true };
      }),
    );
  }

  async annotationsOf(
    accountId: number,
    bookId: number,
  ): Promise<AnnotationView[]> {
    await this.requireBook(bookId);
    const rows = await this.annotations.find({
      where: { account: { id: accountId }, book: { id: bookId } },
      order: { chapter: 'ASC', paragraph: 'ASC', start: 'ASC', id: 'ASC' },
    });
    return rows.map(annotationView);
  }

  /**
   * Adds a highlight. The span must quote the chapter exactly. Sending the
   * same clientId again returns the first one (200) instead of a copy.
   */
  async createAnnotation(
    accountId: number,
    bookId: number,
    dto: CreateAnnotationDto,
  ): Promise<{ annotation: AnnotationView; created: boolean }> {
    const existing = await this.findByClientId(accountId, dto.clientId);
    if (existing) return this.replayed(existing, bookId, dto);

    const paragraphs = await this.chapterParagraphs(bookId, dto.chapter);
    const text = paragraphs[dto.paragraph];
    if (
      text === undefined ||
      dto.end <= dto.start ||
      dto.end > text.length ||
      text.slice(dto.start, dto.end) !== dto.quote
    ) {
      throw new BadRequestException(
        'The highlight does not match the chapter text',
      );
    }
    const count = await this.annotations.countBy({
      account: { id: accountId },
      book: { id: bookId },
    });
    if (count >= MAX_ANNOTATIONS_PER_BOOK) {
      throw new ConflictException(
        `A book can hold at most ${MAX_ANNOTATIONS_PER_BOOK} highlights`,
      );
    }
    try {
      const row = await this.annotations.save(
        this.annotations.create({
          clientId: dto.clientId,
          chapter: dto.chapter,
          paragraph: dto.paragraph,
          start: dto.start,
          end: dto.end,
          quote: dto.quote,
          note: dto.note?.trim() || null,
          account: { id: accountId },
          book: { id: bookId },
        }),
      );
      return { annotation: annotationView(row), created: true };
    } catch (err) {
      if (!isDuplicate(err)) throw err;
      // The same create raced itself: answer with the one that won.
      const winner = await this.findByClientId(accountId, dto.clientId);
      if (!winner) throw err;
      return this.replayed(winner, bookId, dto);
    }
  }

  /**
   * Changes the note. `version` must be the one the client last saw; if
   * another device edited it since, 409 carries the current annotation so
   * the reader can choose, and nothing changes.
   */
  async updateAnnotation(
    accountId: number,
    id: number,
    note: string | null,
    version: number,
  ): Promise<AnnotationView> {
    const result = await this.annotations
      .createQueryBuilder()
      .update(Annotation)
      .set({ note: note?.trim() || null, version: () => 'version + 1' })
      .where('id = :id AND accountId = :accountId AND version = :version', {
        id,
        accountId,
        version,
      })
      .execute();
    const row = await this.ownedAnnotation(accountId, id);
    if (result.affected === 0) {
      throw new ConflictException({
        statusCode: 409,
        error: 'Conflict',
        message: 'This note was changed somewhere else',
        current: annotationView(row),
      });
    }
    return annotationView(row);
  }

  async deleteAnnotation(accountId: number, id: number): Promise<void> {
    const result = await this.annotations
      .createQueryBuilder()
      .delete()
      .from(Annotation)
      .where('id = :id AND accountId = :accountId', { id, accountId })
      .execute();
    if (result.affected === 0) {
      throw new NotFoundException(`Annotation #${id} not found`);
    }
  }

  private findByClientId(accountId: number, clientId: string) {
    return this.annotations.findOne({
      where: { account: { id: accountId }, clientId },
      relations: { book: true },
    });
  }

  /** A clientId reused for a different highlight is a client bug: 409. */
  private replayed(
    row: Annotation,
    bookId: number,
    dto: CreateAnnotationDto,
  ): { annotation: AnnotationView; created: boolean } {
    const same =
      row.book.id === bookId &&
      row.chapter === dto.chapter &&
      row.paragraph === dto.paragraph &&
      row.start === dto.start &&
      row.end === dto.end;
    if (!same) {
      throw new ConflictException(
        'clientId already names a different highlight',
      );
    }
    return { annotation: annotationView(row), created: false };
  }

  private async ownedAnnotation(accountId: number, id: number) {
    const row = await this.annotations.findOneBy({
      id,
      account: { id: accountId },
    });
    if (!row) throw new NotFoundException(`Annotation #${id} not found`);
    return row;
  }

  private async requireBook(bookId: number) {
    if (!(await this.books.countBy({ id: bookId }))) {
      throw new NotFoundException(`Book #${bookId} not found`);
    }
  }

  private async chapterParagraphs(bookId: number, position: number) {
    await this.requireBook(bookId);
    const chapter = await this.chapters.findOneBy({
      book: { id: bookId },
      position,
    });
    if (!chapter) {
      throw new NotFoundException(`Book #${bookId} has no chapter ${position}`);
    }
    return paragraphsOf(chapter.body);
  }
}
