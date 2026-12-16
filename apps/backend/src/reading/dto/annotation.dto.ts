import {
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  Min,
  MinLength,
  ValidateIf,
} from 'class-validator';

export const MAX_NOTE_LENGTH = 2000;

/** POST /reading/books/:bookId/annotations */
export class CreateAnnotationDto {
  @IsUUID()
  clientId: string;

  @IsInt()
  @Min(1)
  chapter: number;

  @IsInt()
  @Min(0)
  paragraph: number;

  @IsInt()
  @Min(0)
  start: number;

  @IsInt()
  @Min(1)
  end: number;

  @IsString()
  @MinLength(1)
  quote: string;

  @IsOptional()
  @ValidateIf((_, value) => value !== null)
  @IsString()
  @MaxLength(MAX_NOTE_LENGTH)
  note?: string | null;
}

/** PATCH /reading/annotations/:id: the note, and the version it edits. */
export class UpdateAnnotationDto {
  @ValidateIf((_, value) => value !== null)
  @IsString()
  @MaxLength(MAX_NOTE_LENGTH)
  note: string | null;

  @IsInt()
  @Min(1)
  version: number;
}
