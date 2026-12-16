import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Book } from '../book/entities/book.entity';
import {
  BookDownloadController,
  ChapterController,
} from './chapter.controller';
import { ChapterService } from './chapter.service';
import { Chapter } from './entities/chapter.entity';

@Module({
  imports: [TypeOrmModule.forFeature([Chapter, Book])],
  controllers: [ChapterController, BookDownloadController],
  providers: [ChapterService],
})
export class ChapterModule {}
