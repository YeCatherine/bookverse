/** Returns a copy of `items` with the entry at `from` moved to `to`. */
export function moveItem<T>(
  items: readonly T[],
  from: number,
  to: number,
): T[] {
  const next = [...items];
  if (
    from === to ||
    from < 0 ||
    to < 0 ||
    from >= items.length ||
    to >= items.length
  ) {
    return next;
  }
  const [moved] = next.splice(from, 1);
  next.splice(to, 0, moved);
  return next;
}

/** "Moved “Title” to position 2 of 5." for the live region. */
export const movedMessage = (title: string, index: number, total: number) =>
  `Moved “${title}” to position ${index + 1} of ${total}.`;
