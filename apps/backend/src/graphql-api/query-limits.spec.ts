import { buildSchema, type OperationDefinitionNode, parse } from 'graphql';
import { type QueryLimits, queryLimitsPlugin } from './query-limits';

const schema = buildSchema(`
  type Query {
    books(first: Int = 10): BookConnection!
    authors(first: Int = 10): AuthorConnection!
  }
  type BookConnection { totalCount: Int! edges: [BookEdge!]! }
  type BookEdge { node: Book! }
  type Book { title: String! author: Author }
  type AuthorConnection { edges: [AuthorEdge!]! }
  type AuthorEdge { node: Author! }
  type Author { firstName: String! books(first: Int = 10): BookConnection! }
`);

/** Why the plugin refuses `query`, or null when it lets it run. */
async function refusal(
  query: string,
  limits?: QueryLimits,
): Promise<string | null> {
  const document = parse(query);
  const hooks = await queryLimitsPlugin(limits).requestDidStart!({} as never);
  try {
    await (
      hooks as { didResolveOperation(context: object): Promise<void> }
    ).didResolveOperation({
      document,
      operation: document.definitions[0] as OperationDefinitionNode,
      schema,
      request: {},
    });
    return null;
  } catch (error) {
    return (error as Error).message;
  }
}

const costOf = async (query: string) =>
  Number(
    /about (\S+) objects/.exec(
      (await refusal(query, { maxDepth: 1000, maxCost: 0 })) ?? '',
    )?.[1],
  );

/** `levels` fragments that each spread the next one twice, then `leaf`. */
const doubling = (levels: number, leaf: string) =>
  [
    'query { ...f0 }',
    ...Array.from(
      { length: levels },
      (_, i) => `fragment f${i} on Query { ...f${i + 1} ...f${i + 1} }`,
    ),
    `fragment f${levels} on Query { ${leaf} }`,
  ].join('\n');

describe('queryLimitsPlugin', () => {
  // 24 levels stand for 16 million spreads. Expanding them blocks the event
  // loop for tens of seconds; measuring each fragment once takes a few
  // milliseconds, so the bound has room for a slow machine.
  it('measures fragments that spread each other without expanding them', async () => {
    const started = performance.now();
    expect(await refusal(doubling(24, '__typename'))).toBeNull();
    expect(performance.now() - started).toBeLessThan(5000);
  }, 180_000);

  it('still counts every spread of a fragment', async () => {
    // books, edges and node of a page of one: 3 objects, spread 2^4 times.
    const leaf = 'books(first: 1) { edges { node { title } } }';
    expect(await costOf(doubling(4, leaf))).toBe(48);
    expect(await refusal(doubling(10, leaf))).toMatch(/about 3072 objects/);
  });

  it('costs one fragment by the page size of each place that spreads it', async () => {
    const shared =
      'fragment page on BookConnection { edges { node { title } } }';
    expect(
      await costOf(
        `{ a: books(first: 5) { ...page } b: books(first: 20) { ...page } } ${shared}`,
      ),
    ).toBe(1 + 2 * 5 + (1 + 2 * 20));
  });

  it('gives the same cost and depth with fragments as written out', async () => {
    const inline = `{ authors(first: 3) { edges { node { books(first: 4) { edges { node { title author { firstName } } } } } } } }`;
    const split = `{ authors(first: 3) { ...a } }
      fragment a on AuthorConnection { edges { node { ... { ...b } } } }
      fragment b on Author { books(first: 4) { edges { node { ...c } } } }
      fragment c on Book { title author { firstName } }`;
    expect(await costOf(inline)).toBe(46);
    expect(await costOf(split)).toBe(46);
    const tooDeep = { maxDepth: 1, maxCost: 1000 };
    expect(await refusal(inline, tooDeep)).toMatch(/^Query is 8 fields deep/);
    expect(await refusal(split, tooDeep)).toMatch(/^Query is 8 fields deep/);
  });
});
