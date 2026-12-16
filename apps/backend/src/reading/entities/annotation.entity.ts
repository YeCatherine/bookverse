import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  ManyToOne,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
  VersionColumn,
} from 'typeorm';
import { Account } from '../../account/entities/account.entity';
import { Book } from '../../book/entities/book.entity';

/**
 * A highlight, with an optional note, on a span of one paragraph. The
 * anchor is chapter + paragraph + character offsets, plus the quoted text
 * so the span can be found again if the chapter is later edited.
 * `clientId` is chosen by the device that made it, so a retried or
 * replayed create never makes a second copy; `version` rises on every
 * edit, so a stale edit is refused instead of silently winning.
 */
@Entity()
@Index(['account', 'clientId'], { unique: true })
@Index(['account', 'book', 'chapter'])
export class Annotation {
  @PrimaryGeneratedColumn()
  id: number;

  @ManyToOne(() => Account, { nullable: false, onDelete: 'CASCADE' })
  account: Account;

  @ManyToOne(() => Book, { nullable: false, onDelete: 'CASCADE' })
  book: Book;

  @Column({ type: 'char', length: 36 })
  clientId: string;

  @Column()
  chapter: number;

  @Column()
  paragraph: number;

  @Column()
  start: number;

  @Column()
  end: number;

  @Column({ type: 'text' })
  quote: string;

  @Column({ type: 'text', nullable: true })
  note: string | null;

  @VersionColumn()
  version: number;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}
