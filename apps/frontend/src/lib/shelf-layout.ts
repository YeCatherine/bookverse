/** Books in one bookcase; more go to the next page. */
export const CASE_SIZE = 12;

/** Sizes in scene units: a cover is 1 wide and 1.5 high. */
export const BOOK = { width: 1, height: 1.5 } as const;
export const COLUMN = 1.46;
export const ROW = 2.12;

/** Columns that keep covers readable at a given width in CSS pixels. */
export function columnsFor(width: number): number {
  if (width < 640) return 3;
  return width < 1024 ? 4 : 6;
}

/** Thickness of a book: more pages, thicker, within what a shelf can hold. */
export function thicknessFor(pageCount: number): number {
  const pages = Number.isFinite(pageCount) ? pageCount : 0;
  return Math.min(0.34, Math.max(0.12, 0.08 + pages / 2000));
}

/** Where book `index` stands: x from the middle, y of its shelf. */
export function slotFor(index: number, columns: number) {
  const rows = CASE_SIZE / columns;
  const column = index % columns;
  const row = Math.floor(index / columns);
  return {
    x: (column - (columns - 1) / 2) * COLUMN,
    y: ((rows - 1) / 2 - row) * ROW,
  };
}

/** Outer size of the bookcase for a number of columns. */
export function caseSize(columns: number) {
  return {
    width: columns * COLUMN + 0.3,
    height: (CASE_SIZE / columns) * ROW + 0.2,
  };
}
