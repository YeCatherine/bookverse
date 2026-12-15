import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  ManyToOne,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import { Book } from '../../book/entities/book.entity';

/** One chapter of a book; `position` orders them from 1. */
@Entity()
@Index(['book', 'position'], { unique: true })
export class Chapter {
  @PrimaryGeneratedColumn()
  id: number;

  // Chapters belong to their book: deleting the book deletes them.
  @ManyToOne(() => Book, (book) => book.chapters, {
    nullable: false,
    onDelete: 'CASCADE',
  })
  book: Book;

  @Column()
  position: number;

  @Column()
  title: string;

  @Column({ type: 'text' })
  body: string;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}
