import {
  Controller,
  Get,
  Post,
  Body,
  Patch,
  Param,
  Delete,
  ParseIntPipe,
  Query,
  Headers,
  Res,
} from '@nestjs/common';
import { Response } from 'express';
import { BookService } from './book.service';
import { CreateBookDto } from './dto/create-book.dto';
import { UpdateBookDto } from './dto/update-book.dto';
import { coverEtag, renderCoverSvg } from './cover/cover-svg';

@Controller('book')
export class BookController {
  constructor(private readonly bookService: BookService) {}

  @Post()
  create(@Body() createBookDto: CreateBookDto) {
    return this.bookService.create(createBookDto);
  }

  @Get()
  findAll(@Query('page') page: number, @Query('limit') limit: number) {
    // Set default values if not provided
    page = page > 0 ? page : 1;
    limit = limit > 0 ? limit : 10;
    return this.bookService.findAll(page, limit);
  }

  @Get(':id')
  findOne(@Param('id', ParseIntPipe) id: number) {
    return this.bookService.findOne(id);
  }

  /**
   * A cover drawn from the book's title and author. The ETag is a hash of
   * the bytes, so browsers revalidate (no-cache) and get a 304 until the
   * title or author changes. The CSP and nosniff headers keep the SVG
   * inert if it is ever opened directly.
   */
  @Get(':id/cover.svg')
  async cover(
    @Param('id', ParseIntPipe) id: number,
    @Headers('if-none-match') ifNoneMatch: string | undefined,
    @Res() res: Response,
  ) {
    const book = await this.bookService.findOne(id);
    const svg = renderCoverSvg(book);
    const etag = coverEtag(svg);
    res.set({
      ETag: etag,
      'Cache-Control': 'no-cache',
      'X-Content-Type-Options': 'nosniff',
      'Content-Security-Policy':
        "default-src 'none'; style-src 'unsafe-inline'",
    });
    if (ifNoneMatch === etag) {
      res.status(304).end();
      return;
    }
    res.type('image/svg+xml; charset=utf-8').send(svg);
  }

  @Patch(':id')
  update(
    @Param('id', ParseIntPipe) id: number,
    @Body() updateBookDto: UpdateBookDto,
  ) {
    return this.bookService.update(id, updateBookDto);
  }

  @Delete(':id')
  remove(@Param('id', ParseIntPipe) id: number) {
    return this.bookService.remove(id);
  }
}
