/**
 * Keeping the reader's place when text reflows. The place is the block
 * that crosses the reference line (just under the reader's toolbar) and
 * how far through that block the line falls, as a fraction of its
 * height, so it survives any change of font, size, spacing or width.
 */
export type ReadingAnchor = { index: number; fraction: number };

export type BlockBox = { top: number; height: number };

/**
 * Where the reader is. Null above the first block: nothing to keep then.
 * Boxes are viewport-relative (getBoundingClientRect) and in order.
 */
export function anchorAt(
  boxes: readonly BlockBox[],
  line: number,
): ReadingAnchor | null {
  if (boxes.length === 0 || line < boxes[0].top) return null;
  for (let index = 0; index < boxes.length; index++) {
    const { top, height } = boxes[index];
    const next = boxes[index + 1];
    // The gap after a block counts as its end.
    const bottom = next ? next.top : top + height;
    if (line < bottom) {
      const fraction = height > 0 ? Math.min(1, (line - top) / height) : 0;
      return { index, fraction };
    }
  }
  return { index: boxes.length - 1, fraction: 1 };
}

/** How far to scroll so the anchor sits on the reference line again. */
export function scrollDeltaFor(
  boxes: readonly BlockBox[],
  anchor: ReadingAnchor,
  line: number,
): number {
  const box = boxes[Math.min(anchor.index, boxes.length - 1)];
  if (!box) return 0;
  return box.top + anchor.fraction * box.height - line;
}
