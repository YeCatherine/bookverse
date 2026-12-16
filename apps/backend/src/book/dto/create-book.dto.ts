import {
  IsBoolean,
  IsOptional,
  IsString,
  IsInt,
  IsNotEmpty,
  IsDateString,
  Matches,
} from 'class-validator';
import { Type } from 'class-transformer';
import { ApiProperty } from '@nestjs/swagger';

export class CreateBookDto {
  @IsNotEmpty()
  @IsString()
  @ApiProperty({ example: 'Book Title', description: 'The title of the book' })
  readonly title: string;

  @ApiProperty({ example: '1', description: 'Id of Author' })
  @Type(() => Number)
  @IsInt()
  readonly authorId: number;

  @ApiProperty({ example: '100', description: 'Amound of pages' })
  @Type(() => Number)
  @IsInt()
  readonly pageCount: number;

  @ApiProperty({
    example: '2023-01-01',
    description: 'The release date, a calendar day in YYYY-MM-DD format',
  })
  @Matches(/^\d{4}-\d{2}-\d{2}$/, {
    message: 'releaseDate must be a calendar day in YYYY-MM-DD format',
  })
  @IsDateString(
    { strict: true },
    { message: 'releaseDate must be a real calendar day' },
  )
  readonly releaseDate: string;

  @ApiProperty({
    example: false,
    required: false,
    description: 'Readers may download the book for offline reading',
  })
  @IsOptional()
  @IsBoolean()
  readonly offlineAllowed?: boolean;
}
