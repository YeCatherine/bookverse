import { IsBoolean, IsInt, IsOptional, Max, Min } from 'class-validator';

/** PUT /reading/books/:bookId/progress */
export class ProgressDto {
  @IsInt()
  @Min(1)
  chapter: number;

  @IsInt()
  @Min(0)
  paragraph: number;

  /** How far into the paragraph, in thousandths. */
  @IsInt()
  @Min(0)
  @Max(1000)
  offset: number;

  /**
   * Set when the reader chose to move their place back (start over, or
   * "make this my place"). Without it, progress only moves forward, so a
   * device left open on an earlier page cannot undo reading done elsewhere.
   */
  @IsOptional()
  @IsBoolean()
  backward?: boolean;
}
