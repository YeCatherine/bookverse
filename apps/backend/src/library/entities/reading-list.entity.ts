import {
  Column,
  CreateDateColumn,
  Entity,
  ManyToOne,
  OneToMany,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import { Account } from '../../account/entities/account.entity';
import { ReadingListItem } from './reading-list-item.entity';

/** A named list of books that belongs to exactly one account. */
@Entity()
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
}
