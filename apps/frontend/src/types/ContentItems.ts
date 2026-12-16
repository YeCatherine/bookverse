/**
 * This file contains the types for the Author and Books content items,
 * as returned by the REST API (dates arrive as ISO strings).
 */
export type Author = {
  id: number;
  firstName: string;
  lastName: string;
  createdAt: string;
  updatedAt: string;
  books?: Book[];
};

export type Book = {
  id: number;
  title: string;
  author?: Author | null;
  pageCount: number;
  createdAt: string;
  updatedAt: string;
  /** Calendar day, "YYYY-MM-DD". */
  releaseDate: string;
  /** The rights allow downloads for offline reading. */
  offlineAllowed?: boolean;
};

/** A chapter as listed under its book (no text). */
export type ChapterSummary = {
  id: number;
  position: number;
  title: string;
};

/** A chapter to read, with the chapters before and after it. */
export type Chapter = ChapterSummary & {
  /** Plain text; paragraphs are separated by a blank line. */
  body: string;
  previous: Pick<ChapterSummary, 'position' | 'title'> | null;
  next: Pick<ChapterSummary, 'position' | 'title'> | null;
};
