/**
 * Where highlights go in a chapter whose text may have changed since they
 * were made. An anchor is a paragraph (counted from 0), a character span in
 * it, and the exact text it quoted then. The quote decides: offsets only
 * say where to look first.
 */
export type AnchorSpan = {
  paragraph: number;
  start: number;
  end: number;
  quote: string;
};

export type ResolvedAnchor =
  /** The span still quotes the same text. */
  | { kind: 'exact'; paragraph: number; start: number; end: number }
  /** The quote moved within its paragraph. */
  | { kind: 'paragraph'; paragraph: number; start: number; end: number }
  /** The quote is now in another paragraph of the chapter. */
  | { kind: 'chapter'; paragraph: number; start: number; end: number }
  /** The quoted text is no longer in the chapter. */
  | { kind: 'orphan' };

/** Every index where `quote` starts in `text`, overlapping ones included. */
function occurrences(text: string, quote: string): number[] {
  const found: number[] = [];
  for (let at = text.indexOf(quote); at !== -1; ) {
    found.push(at);
    at = text.indexOf(quote, at + 1);
  }
  return found;
}

/** The occurrence nearest `near`; the earlier one on a tie. */
function nearest(starts: number[], near: number): number {
  return starts.reduce((best, at) =>
    Math.abs(at - near) < Math.abs(best - near) ? at : best,
  );
}

/**
 * Finds an anchor in the chapter's paragraphs: exact span, else the quote
 * in the same paragraph (nearest the old offset), else the quote in the
 * nearest paragraph (earlier on a tie), else an orphan. Matching is exact
 * and case-sensitive, as the API checked it when the highlight was made.
 */
export function resolveAnchor(
  anchor: AnchorSpan,
  paragraphs: readonly string[],
): ResolvedAnchor {
  const { paragraph, start, end, quote } = anchor;
  if (!quote) return { kind: 'orphan' };

  const own = paragraphs[paragraph];
  if (own !== undefined) {
    if (own.slice(start, end) === quote) {
      return { kind: 'exact', paragraph, start, end };
    }
    const starts = occurrences(own, quote);
    if (starts.length > 0) {
      const at = nearest(starts, start);
      return {
        kind: 'paragraph',
        paragraph,
        start: at,
        end: at + quote.length,
      };
    }
  }

  // Other paragraphs, nearest first: p-1, p+1, p-2, p+2, …
  const order = paragraphs
    .map((_, index) => index)
    .filter((index) => index !== paragraph)
    .sort((a, b) => Math.abs(a - paragraph) - Math.abs(b - paragraph) || a - b);
  for (const index of order) {
    const starts = occurrences(paragraphs[index], quote);
    if (starts.length > 0) {
      const at = nearest(starts, start);
      return {
        kind: 'chapter',
        paragraph: index,
        start: at,
        end: at + quote.length,
      };
    }
  }
  return { kind: 'orphan' };
}

export type MarkSpan = { id: number; start: number; end: number };

/** A run of a paragraph's text and the highlights covering all of it. */
export type MarkSegment = { text: string; ids: number[] };

/**
 * Splits a paragraph into runs at every highlight boundary, so overlapping
 * highlights render as nested-looking adjacent <mark>s without losing
 * either one. Spans are clipped to the text; empty ones are ignored.
 */
export function markSegments(
  text: string,
  spans: readonly MarkSpan[],
): MarkSegment[] {
  const clipped = spans
    .map(({ id, start, end }) => ({
      id,
      start: Math.max(0, Math.min(start, text.length)),
      end: Math.max(0, Math.min(end, text.length)),
    }))
    .filter(({ start, end }) => end > start);
  const cuts = Array.from(
    new Set([0, text.length, ...clipped.flatMap((s) => [s.start, s.end])]),
  ).sort((a, b) => a - b);

  const segments: MarkSegment[] = [];
  for (let i = 0; i < cuts.length - 1; i++) {
    const [from, to] = [cuts[i], cuts[i + 1]];
    const ids = clipped
      .filter(({ start, end }) => start <= from && end >= to)
      .map(({ id }) => id);
    const last = segments.at(-1);
    if (last && last.ids.join() === ids.join()) {
      last.text += text.slice(from, to);
    } else {
      segments.push({ text: text.slice(from, to), ids });
    }
  }
  return segments.length > 0 ? segments : [{ text, ids: [] }];
}
