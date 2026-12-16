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
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { Account } from '../account/entities/account.entity';
import { CsrfGuard } from '../auth/csrf.guard';
import { NoStoreInterceptor } from '../auth/no-store.interceptor';
import { CurrentAccount } from '../auth/request-account';
import { SessionGuard } from '../auth/session.guard';
import { ReadingListNameDto } from './dto/reading-list-name.dto';
import { ReorderDto } from './dto/reorder.dto';
import { LibraryService } from './library.service';

/** The signed-in reader's own reading lists. */
@Controller('library/lists')
@UseGuards(CsrfGuard, SessionGuard)
@UseInterceptors(NoStoreInterceptor)
export class LibraryController {
  constructor(private readonly library: LibraryService) {}

  @Get()
  findAll(@CurrentAccount() account: Account) {
    return this.library.listsOf(account.id);
  }

  @Post()
  create(@CurrentAccount() account: Account, @Body() dto: ReadingListNameDto) {
    return this.library.create(account.id, dto.name);
  }

  @Get(':id')
  findOne(
    @CurrentAccount() account: Account,
    @Param('id', ParseIntPipe) id: number,
  ) {
    return this.library.detail(account.id, id);
  }

  @Patch(':id')
  rename(
    @CurrentAccount() account: Account,
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: ReadingListNameDto,
  ) {
    return this.library.rename(account.id, id, dto.name);
  }

  @Delete(':id')
  @HttpCode(204)
  async remove(
    @CurrentAccount() account: Account,
    @Param('id', ParseIntPipe) id: number,
  ): Promise<void> {
    await this.library.remove(account.id, id);
  }

  @Put(':id/order')
  reorder(
    @CurrentAccount() account: Account,
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: ReorderDto,
  ) {
    return this.library.reorder(account.id, id, dto.bookIds);
  }

  @Put(':id/books/:bookId')
  addBook(
    @CurrentAccount() account: Account,
    @Param('id', ParseIntPipe) id: number,
    @Param('bookId', ParseIntPipe) bookId: number,
  ) {
    return this.library.addBook(account.id, id, bookId);
  }

  @Delete(':id/books/:bookId')
  removeBook(
    @CurrentAccount() account: Account,
    @Param('id', ParseIntPipe) id: number,
    @Param('bookId', ParseIntPipe) bookId: number,
  ) {
    return this.library.removeBook(account.id, id, bookId);
  }
}
