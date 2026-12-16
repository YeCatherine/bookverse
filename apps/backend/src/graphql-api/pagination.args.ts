import { ArgsType, Field, Int } from '@nestjs/graphql';
import { IsInt, IsOptional, IsString, Max, Min } from 'class-validator';

export const MAX_PAGE_SIZE = 100;

/**
 * Forward cursor pagination. The class-validator decorators matter twice:
 * they validate, and the global ValidationPipe (whitelist) would strip any
 * argument without one.
 */
@ArgsType()
export class PaginationArgs {
  @Field(() => Int, { defaultValue: 10 })
  @IsInt()
  @Min(1)
  @Max(MAX_PAGE_SIZE)
  first = 10;

  @Field(() => String, { nullable: true })
  @IsOptional()
  @IsString()
  after?: string | null;
}
