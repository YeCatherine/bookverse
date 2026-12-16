import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Put,
  Res,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import type { Response } from 'express';
import { Account } from '../account/entities/account.entity';
import { CsrfGuard } from '../auth/csrf.guard';
import { NoStoreInterceptor } from '../auth/no-store.interceptor';
import { CurrentAccount } from '../auth/request-account';
import { SessionGuard } from '../auth/session.guard';
import { CreateAnnotationDto, UpdateAnnotationDto } from './dto/annotation.dto';
import { ProgressDto } from './dto/progress.dto';
import { ReadingService } from './reading.service';

/** The signed-in reader's place in each book, highlights and notes. */
@Controller('reading')
@UseGuards(CsrfGuard, SessionGuard)
@UseInterceptors(NoStoreInterceptor)
export class ReadingController {
  constructor(private readonly reading: ReadingService) {}

  @Get('books/:bookId/progress')
  progress(
    @CurrentAccount() account: Account,
    @Param('bookId', ParseIntPipe) bookId: number,
  ) {
    return this.reading.progress(account.id, bookId);
  }

  @Put('books/:bookId/progress')
  saveProgress(
    @CurrentAccount() account: Account,
    @Param('bookId', ParseIntPipe) bookId: number,
    @Body() dto: ProgressDto,
  ) {
    return this.reading.saveProgress(account.id, bookId, dto);
  }

  @Get('books/:bookId/annotations')
  annotations(
    @CurrentAccount() account: Account,
    @Param('bookId', ParseIntPipe) bookId: number,
  ) {
    return this.reading.annotationsOf(account.id, bookId);
  }

  @Post('books/:bookId/annotations')
  async create(
    @CurrentAccount() account: Account,
    @Param('bookId', ParseIntPipe) bookId: number,
    @Body() dto: CreateAnnotationDto,
    @Res({ passthrough: true }) res: Response,
  ) {
    const { annotation, created } = await this.reading.createAnnotation(
      account.id,
      bookId,
      dto,
    );
    res.status(created ? 201 : 200);
    return annotation;
  }

  @Patch('annotations/:id')
  update(
    @CurrentAccount() account: Account,
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateAnnotationDto,
  ) {
    return this.reading.updateAnnotation(account.id, id, dto.note, dto.version);
  }

  @Delete('annotations/:id')
  @HttpCode(204)
  remove(
    @CurrentAccount() account: Account,
    @Param('id', ParseIntPipe) id: number,
  ) {
    return this.reading.deleteAnnotation(account.id, id);
  }
}
