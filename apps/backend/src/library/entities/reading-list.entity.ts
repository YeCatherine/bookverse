import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  ManyToOne,
  OneToMany,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import { Account } from '../../account/entities/account.entity';
import { ReadingListItem } from './reading-list-item.entity';

/**
 * Shelves every account has: a book sits on at most one of them, which
 * says where the reader is with it. They cannot be renamed or deleted.
 */
export const SHELVES = [
  { kind: 'want-to-read', name: 'Want to read' },
  { kind: 'reading', name: 'Reading' },
  { kind: 'finished', name: 'Finished' },
] as const;

export type ShelfKind = (typeof SHELVES)[number]['kind'];

/**
 * A named list of books that belongs to exactly one account: one of the
 * account's shelves, or a reading list of its own.
 */
// One shelf of each kind per account; lists (kind NULL) are unlimited.
@Entity()
@Index(['owner', 'kind'], { unique: true })
export class ReadingList {
  @PrimaryGeneratedColumn()
  id: number;

  @ManyToOne(() => Account, { nullable: false, onDelete: 'CASCADE' })
  owner: Account;

  @Column({ length: 120 })
  name: string;

  @OneToMany(() => ReadingListItem, (item) => item.list)
  items: ReadingListItem[];

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;

  /** The shelf this is, or null for one of the reader's own lists. */
  @Column({ type: 'varchar', length: 16, nullable: true })
  kind: ShelfKind | null;
}
