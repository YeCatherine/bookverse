import {
  Controller,
  Get,
  Header,
  Param,
  ParseIntPipe,
  UseGuards,
} from '@nestjs/common';
import { SessionGuard } from '../auth/session.guard';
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

/**
 * A whole book for offline reading, for a signed-in reader (else 401), when
 * its rights allow it (else 403).
 */
@Controller('book/:bookId/download')
@UseGuards(SessionGuard)
export class BookDownloadController {
  constructor(private readonly chapterService: ChapterService) {}

  @Get()
  @Header('Cache-Control', 'no-store')
  download(@Param('bookId', ParseIntPipe) bookId: number) {
    return this.chapterService.download(bookId);
  }
}
