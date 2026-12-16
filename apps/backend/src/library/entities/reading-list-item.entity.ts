import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  ManyToOne,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { Book } from '../../book/entities/book.entity';
import { ReadingList } from './reading-list.entity';

/**
 * A book on a reading list, at most once per list. `position` orders the
 * list from 1. Deleting the list or the book deletes the entry.
 */
@Entity()
@Index(['list', 'book'], { unique: true })
export class ReadingListItem {
  @PrimaryGeneratedColumn()
  id: number;

  @ManyToOne(() => ReadingList, (list) => list.items, {
    nullable: false,
    onDelete: 'CASCADE',
  })
  list: ReadingList;

  @ManyToOne(() => Book, { nullable: false, onDelete: 'CASCADE' })
  book: Book;

  @Column()
  position: number;

  @CreateDateColumn()
  createdAt: Date;
}
