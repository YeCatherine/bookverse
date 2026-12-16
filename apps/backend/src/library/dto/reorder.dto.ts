import { ArrayMaxSize, IsArray, IsInt, Min } from 'class-validator';
import { MAX_BOOKS_PER_LIST } from '../library.service';

/** Body of PUT /library/lists/:id/order: every book id, in the new order. */
export class ReorderDto {
  @IsArray()
  @ArrayMaxSize(MAX_BOOKS_PER_LIST)
  @IsInt({ each: true })
  @Min(1, { each: true })
  bookIds: number[];
}
