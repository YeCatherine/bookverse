import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, IsNull, Not, QueryFailedError, Repository } from 'typeorm';
import { Book } from '../book/entities/book.entity';
import {
  ReadingList,
  SHELVES,
  type ShelfKind,
} from './entities/reading-list.entity';
import { ReadingListItem } from './entities/reading-list-item.entity';

export const MAX_LISTS_PER_ACCOUNT = 100;
export const MAX_BOOKS_PER_LIST = 500;

export interface ReadingListSummary {
  id: number;
  name: string;
  /** The shelf it is, or null for the reader's own list. */
  kind: ShelfKind | null;
  bookCount: number;
  createdAt: Date;
  updatedAt: Date;
}

export interface ReadingListDetail {
  id: number;
  name: string;
  kind: ShelfKind | null;
  createdAt: Date;
  updatedAt: Date;
  items: {
    position: number;
    addedAt: Date;
    book: {
      id: number;
      title: string;
      author: { id: number; firstName: string; lastName: string } | null;
    };
  }[];
}

/**
 * Reading lists of one account. Every method takes the caller's account
 * id and only ever touches lists that account owns: another account's
 * list answers exactly like a list that does not exist (404), so ids of
 * other people's lists cannot be probed.
 */
@Injectable()
export class LibraryService {
  constructor(
    @InjectRepository(ReadingList)
    private readonly lists: Repository<ReadingList>,
    @InjectRepository(ReadingListItem)
    private readonly items: Repository<ReadingListItem>,
    @InjectRepository(Book)
    private readonly books: Repository<Book>,
    private readonly dataSource: DataSource,
  ) {}

  /**
   * The account's shelves first (in SHELVES order), then its own lists
   * oldest first. Shelves are created the first time they are asked for,
   * so accounts made before shelves existed get them too.
   */
  async listsOf(ownerId: number): Promise<ReadingListSummary[]> {
    await this.ensureShelves(ownerId);
    const lists = await this.lists
      .createQueryBuilder('list')
      .where('list.ownerId = :ownerId', { ownerId })
      .orderBy('list.createdAt', 'ASC')
      .addOrderBy('list.id', 'ASC')
      .getMany();
    const bookCounts = await this.bookCountsOf(lists.map((list) => list.id));
    const shelfOrder = (list: ReadingList) =>
      list.kind === null
        ? SHELVES.length
        : SHELVES.findIndex((shelf) => shelf.kind === list.kind);
    return lists
      .map((list, index) => ({ list, index }))
      .sort(
        (a, b) => shelfOrder(a.list) - shelfOrder(b.list) || a.index - b.index,
      )
      .map(({ list }) => ({
        id: list.id,
        name: list.name,
        kind: list.kind,
        bookCount: bookCounts.get(list.id) ?? 0,
        createdAt: list.createdAt,
        updatedAt: list.updatedAt,
      }));
  }

  /** Number of books on each of the given lists, in one query. */
  private async bookCountsOf(listIds: number[]): Promise<Map<number, number>> {
    if (listIds.length === 0) return new Map();
    const rows = await this.items
      .createQueryBuilder('item')
      .select('item.listId', 'listId')
      .addSelect('COUNT(*)', 'count')
      .where('item.listId IN (:...listIds)', { listIds })
      .groupBy('item.listId')
      .getRawMany<{ listId: number | string; count: number | string }>();
    return new Map(rows.map((row) => [Number(row.listId), Number(row.count)]));
  }

  /** Creates any missing shelf; the unique (owner, kind) index ignores races. */
  private async ensureShelves(ownerId: number): Promise<void> {
    await this.lists
      .createQueryBuilder()
      .insert()
      .into(ReadingList)
      .values(
        SHELVES.map(({ kind, name }) => ({
          kind,
          name,
          owner: { id: ownerId },
        })),
      )
      .orIgnore()
      // Ignored rows have no new id for TypeORM to read back.
      .updateEntity(false)
      .execute();
  }

  async create(ownerId: number, name: string): Promise<ReadingListDetail> {
    const count = await this.lists.countBy({
      owner: { id: ownerId },
      kind: IsNull(),
    });
    if (count >= MAX_LISTS_PER_ACCOUNT) {
      throw new ConflictException(
        `An account can have at most ${MAX_LISTS_PER_ACCOUNT} reading lists`,
      );
    }
    const list = await this.lists.save(
      this.lists.create({ name, owner: { id: ownerId } }),
    );
    return this.detail(ownerId, list.id);
  }

  async detail(ownerId: number, listId: number): Promise<ReadingListDetail> {
    const list = await this.ownedList(ownerId, listId);
    const items = await this.items.find({
      where: { list: { id: list.id } },
      relations: { book: { author: true } },
      order: { position: 'ASC', id: 'ASC' },
    });
    return {
      id: list.id,
      name: list.name,
      kind: list.kind,
      createdAt: list.createdAt,
      updatedAt: list.updatedAt,
      items: items.map(({ position, createdAt, book }) => ({
        position,
        addedAt: createdAt,
        book: {
          id: book.id,
          title: book.title,
          author: book.author
            ? {
                id: book.author.id,
                firstName: book.author.firstName,
                lastName: book.author.lastName,
              }
            : null,
        },
      })),
    };
  }

  async rename(
    ownerId: number,
    listId: number,
    name: string,
  ): Promise<ReadingListDetail> {
    const list = await this.ownedList(ownerId, listId);
    if (list.kind) throw new ConflictException('Shelves cannot be renamed');
    await this.lists.update({ id: list.id }, { name });
    return this.detail(ownerId, list.id);
  }

  async remove(ownerId: number, listId: number): Promise<void> {
    const list = await this.ownedList(ownerId, listId);
    if (list.kind) throw new ConflictException('Shelves cannot be deleted');
    await this.lists.delete({ id: list.id });
  }

  /**
   * Puts a book at the end of the list; a book already there stays put.
   * On a shelf, the book also leaves the owner's other shelves: it is in
   * one reading state at a time.
   */
  async addBook(
    ownerId: number,
    listId: number,
    bookId: number,
  ): Promise<ReadingListDetail> {
    const list = await this.ownedList(ownerId, listId);
    if ((await this.books.countBy({ id: bookId })) === 0) {
      throw new NotFoundException(`Book #${bookId} not found`);
    }
    const onList =
      (await this.items.countBy({
        list: { id: list.id },
        book: { id: bookId },
      })) > 0;
    if (!onList) {
      const count = await this.items.countBy({ list: { id: list.id } });
      if (count >= MAX_BOOKS_PER_LIST) {
        throw new ConflictException(
          `A reading list can hold at most ${MAX_BOOKS_PER_LIST} books`,
        );
      }
      const { last } = await this.items
        .createQueryBuilder('item')
        .select('MAX(item.position)', 'last')
        .where('item.listId = :listId', { listId: list.id })
        .getRawOne();
      if (list.kind) {
        const otherShelves = await this.lists.find({
          select: { id: true },
          where: { owner: { id: ownerId }, kind: Not(IsNull()) },
        });
        await this.items
          .createQueryBuilder()
          .delete()
          .where('listId IN (:...shelves)', {
            shelves: otherShelves.map((shelf) => shelf.id),
          })
          .andWhere('bookId = :bookId', { bookId })
          .execute();
      }
      try {
        await this.items.insert({
          list: { id: list.id },
          book: { id: bookId },
          position: Number(last ?? 0) + 1,
        });
      } catch (error) {
        // Added by a concurrent request: the book is on the list either way.
        if (!isDuplicateEntry(error)) throw error;
      }
    }
    return this.detail(ownerId, list.id);
  }

  async removeBook(
    ownerId: number,
    listId: number,
    bookId: number,
  ): Promise<ReadingListDetail> {
    const list = await this.ownedList(ownerId, listId);
    const { affected } = await this.items.delete({
      list: { id: list.id },
      book: { id: bookId },
    });
    if (!affected) {
      throw new NotFoundException(`Book #${bookId} is not on this list`);
    }
    return this.detail(ownerId, list.id);
  }

  /**
   * Saves a new order. `bookIds` must name exactly the books on the list;
   * anything else means the client's copy is stale, and nothing changes.
   */
  async reorder(
    ownerId: number,
    listId: number,
    bookIds: number[],
  ): Promise<ReadingListDetail> {
    const list = await this.ownedList(ownerId, listId);
    await this.dataSource.transaction(async (manager) => {
      const items = await manager.find(ReadingListItem, {
        where: { list: { id: list.id } },
        relations: { book: true },
        lock: { mode: 'pessimistic_write' },
      });
      const current = items.map((item) => item.book.id).sort((a, b) => a - b);
      const wanted = [...bookIds].sort((a, b) => a - b);
      if (
        current.length !== wanted.length ||
        current.some((id, i) => id !== wanted[i])
      ) {
        throw new ConflictException(
          'The list has changed since it was loaded. Reload it and try again.',
        );
      }
      const position = new Map(bookIds.map((id, i) => [id, i + 1]));
      for (const item of items) {
        const next = position.get(item.book.id)!;
        if (item.position !== next) {
          await manager.update(
            ReadingListItem,
            { id: item.id },
            { position: next },
          );
        }
      }
    });
    return this.detail(ownerId, list.id);
  }

  private async ownedList(
    ownerId: number,
    listId: number,
  ): Promise<ReadingList> {
    const list = await this.lists.findOneBy({
      id: listId,
      owner: { id: ownerId },
    });
    if (!list) {
      throw new NotFoundException(`Reading list #${listId} not found`);
    }
    return list;
  }
}

const isDuplicateEntry = (error: unknown) =>
  error instanceof QueryFailedError &&
  (error.driverError as { code?: string } | undefined)?.code === 'ER_DUP_ENTRY';
