import {
  Column,
  CreateDateColumn,
  Entity,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

/** What an account may do beyond its own library. */
export const ACCOUNT_ROLES = ['reader', 'editor'] as const;
export type AccountRole = (typeof ACCOUNT_ROLES)[number];

/**
 * A reader's account. Only the Argon2id hash of the password is stored;
 * `email` is kept trimmed and lower-cased so it is unique per person.
 */
@Entity()
export class Account {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ length: 254, unique: true })
  email: string;

  @Column({ length: 80 })
  displayName: string;

  @Column({ select: false })
  passwordHash: string;

  @Column({ type: 'varchar', length: 16, default: 'reader' })
  role: AccountRole;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}
