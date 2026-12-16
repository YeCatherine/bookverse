import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuthModule } from '../auth/auth.module';
import { Book } from '../book/entities/book.entity';
import { Chapter } from '../chapter/entities/chapter.entity';
import { Annotation } from './entities/annotation.entity';
import { ReadingProgress } from './entities/reading-progress.entity';
import { ReadingController } from './reading.controller';
import { ReadingService } from './reading.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([ReadingProgress, Annotation, Book, Chapter]),
    AuthModule,
  ],
  controllers: [ReadingController],
  providers: [ReadingService],
})
export class ReadingModule {}
