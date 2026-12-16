import { Field, InputType, Int } from '@nestjs/graphql';
import { Transform } from 'class-transformer';
import {
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

/**
 * Narrows `books`. Every field is optional and they combine with AND.
 * The class-validator decorators also keep the fields through the global
 * ValidationPipe's whitelist.
 */
@InputType()
export class BookFilter {
  @Field(() => String, {
    nullable: true,
    description:
      'Words found in the title or the author’s name (any case or accent).',
  })
  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @MaxLength(100)
  query?: string | null;

  @Field(() => Int, { nullable: true })
  @IsOptional()
  @IsInt()
  @Min(1)
  authorId?: number | null;

  @Field(() => Int, {
    nullable: true,
    description: 'Earliest release year, inclusive.',
  })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(9999)
  releasedFrom?: number | null;

  @Field(() => Int, {
    nullable: true,
    description: 'Latest release year, inclusive.',
  })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(9999)
  releasedTo?: number | null;
}
