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
};
