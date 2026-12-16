import {
  Column,
  Entity,
  Index,
  ManyToOne,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import { Account } from '../../account/entities/account.entity';
import { Book } from '../../book/entities/book.entity';

/**
 * How far a reader has got in a book: chapter position, paragraph (from
 * 0) and how far into that paragraph, in thousandths. One row per reader
 * and book.
 */
@Entity()
@Index(['account', 'book'], { unique: true })
export class ReadingProgress {
  @PrimaryGeneratedColumn()
  id: number;

  @ManyToOne(() => Account, { nullable: false, onDelete: 'CASCADE' })
  account: Account;

  @ManyToOne(() => Book, { nullable: false, onDelete: 'CASCADE' })
  book: Book;

  @Column()
  chapter: number;

  @Column()
  paragraph: number;

  @Column({ type: 'smallint' })
  offset: number;

  @UpdateDateColumn()
  updatedAt: Date;
}
