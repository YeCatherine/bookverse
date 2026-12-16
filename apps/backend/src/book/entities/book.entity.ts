import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  ManyToOne,
  OneToMany,
  CreateDateColumn,
  UpdateDateColumn,
} from 'typeorm';

import { Author } from '../../author/entities/author.entity';
import { Chapter } from '../../chapter/entities/chapter.entity';

@Entity()
export class Book {
  @PrimaryGeneratedColumn()
  id: number;

  @Column()
  title: string;

  @ManyToOne(() => Author, (author) => author.books)
  author: Author;

  @OneToMany(() => Chapter, (chapter) => chapter.book)
  chapters: Chapter[];

  @Column()
  pageCount: number;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;

  /** Calendar day, "YYYY-MM-DD". */
  @Column({ type: 'date' })
  releaseDate: string;

  /**
   * Whether readers may keep a copy on their device (the rights holder
   * allows offline reading). Off unless an editor turns it on.
   */
  @Column({ default: false })
  offlineAllowed: boolean;
}
