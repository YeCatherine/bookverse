import { Controller, Get, Param, ParseIntPipe } from '@nestjs/common';
import { ChapterService } from './chapter.service';

/** Read-only: chapters are loaded by the seed or by migrations. */
@Controller('book/:bookId/chapters')
export class ChapterController {
  constructor(private readonly chapterService: ChapterService) {}

  @Get()
  list(@Param('bookId', ParseIntPipe) bookId: number) {
    return this.chapterService.list(bookId);
  }

  @Get(':position')
  read(
    @Param('bookId', ParseIntPipe) bookId: number,
    @Param('position', ParseIntPipe) position: number,
  ) {
    return this.chapterService.read(bookId, position);
  }
}
