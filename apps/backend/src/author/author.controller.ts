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
  UseGuards,
} from '@nestjs/common';
import { AuthorService } from './author.service';
import { CreateAuthorDto } from './dto/create-author.dto';
import { UpdateAuthorDto } from './dto/update-author.dto';
import { CsrfGuard } from '../auth/csrf.guard';
import { EditorGuard } from '../auth/editor.guard';
import { SessionGuard } from '../auth/session.guard';

/** Catalog writes: editors only, with the session cookie and CSRF header. */
const EditorsOnly = () => UseGuards(CsrfGuard, SessionGuard, EditorGuard);

@Controller('author')
export class AuthorController {
  constructor(private readonly authorService: AuthorService) {}

  @Post()
  @EditorsOnly()
  create(@Body() createAuthorDto: CreateAuthorDto) {
    return this.authorService.create(createAuthorDto);
  }

  @Get()
  findAll(@Query('page') page: number, @Query('limit') limit: number) {
    // Ensure the page and limit are positive numbers; set defaults if not provided
    page = page > 0 ? page : 1;
    limit = limit > 0 ? limit : 10;
    return this.authorService.findAll(page, limit);
  }

  @Get(':id')
  findOne(@Param('id', ParseIntPipe) id: number) {
    return this.authorService.findOne(id);
  }

  @Patch(':id')
  @EditorsOnly()
  update(
    @Param('id', ParseIntPipe) id: number,
    @Body() updateAuthorDto: UpdateAuthorDto,
  ) {
    return this.authorService.update(id, updateAuthorDto);
  }

  @Delete(':id')
  @EditorsOnly()
  remove(@Param('id', ParseIntPipe) id: number) {
    return this.authorService.remove(id);
  }
}
