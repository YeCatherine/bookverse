import {
  Column,
  CreateDateColumn,
  Entity,
  ManyToOne,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { Account } from '../../account/entities/account.entity';

/**
 * A signed-in browser. The cookie carries a random token; only its
 * SHA-256 is stored, so a copy of this table cannot be replayed.
 */
@Entity()
export class Session {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ type: 'char', length: 64, unique: true })
  tokenHash: string;

  @ManyToOne(() => Account, { nullable: false, onDelete: 'CASCADE' })
  account: Account;

  @Column({ type: 'datetime', precision: 6 })
  expiresAt: Date;

  @CreateDateColumn()
  createdAt: Date;
}
