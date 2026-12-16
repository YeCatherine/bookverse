import { encodeCursor } from './cursor';
import { PageInfo } from './models';

/**
 * Edges and page info for rows fetched with LIMIT first + 1: the extra row
 * only says that another page follows.
 */
export function toPage<T extends { id: number }>(
  type: string,
  rows: T[],
  first: number,
): { edges: Array<{ cursor: string; node: T }>; pageInfo: PageInfo } {
  const edges = rows.slice(0, first).map((node) => ({
    cursor: encodeCursor(type, node.id),
    node,
  }));
  return {
    edges,
    pageInfo: {
      hasNextPage: rows.length > first,
      endCursor: edges.at(-1)?.cursor ?? null,
    },
  };
}
