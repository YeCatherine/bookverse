import { INestApplication } from '@nestjs/common';
import * as request from 'supertest';
import { createTestApp } from './support/create-test-app';
import { resetDatabase } from './support/reset-database';
import { asEditor } from './support/accounts';

interface GqlResponse<T> {
  data?: T;
  errors?: Array<{ message: string; extensions?: { code?: string } }>;
}

type SearchPage = {
  books: {
    totalCount: number;
    pageInfo: { hasNextPage: boolean; endCursor: string | null };
    edges: Array<{ node: { title: string } }>;
  };
};

const SEARCH = `
  query Search($filter: BookFilter, $first: Int, $after: String) {
    books(filter: $filter, first: $first, after: $after) {
      totalCount
      pageInfo { hasNextPage endCursor }
      edges { node { title } }
    }
  }`;

describe('GraphQL book search (e2e)', () => {
  let app: INestApplication;
  let rowan: number;
  let ellery: number;

  const http = () => request(app.getHttpServer());
  const search = async (
    filter: Record<string, unknown> | null,
    page: { first?: number; after?: string } = {},
  ): Promise<GqlResponse<SearchPage>> =>
    (
      await http()
        .post('/graphql')
        .send({ query: SEARCH, variables: { filter, ...page } })
    ).body;
  const titles = async (filter: Record<string, unknown> | null) => {
    const res = await search(filter, { first: 100 });
    expect(res.errors).toBeUndefined();
    return res.data!.books.edges.map((e) => e.node.title);
  };

  beforeAll(async () => {
    app = await createTestApp();
    await resetDatabase(app);
    const author = async (firstName: string, lastName: string) =>
      (
        await http()
          .post('/author')
          .set(asEditor())
          .send({ firstName, lastName })
          .expect(201)
      ).body.id as number;
    rowan = await author('Elise', 'Rowan');
    ellery = await author('Marin', 'Ellery');
    const zoë = await author('Zoë', 'Brandt');
    for (const [title, authorId, releaseDate] of [
      ['The Quiet Grove', rowan, '2023-04-18'],
      ['Grove Letters', ellery, '2019-12-31'],
      ['The Cedar Letters', ellery, '2020-01-01'],
      ['100% Rain_Forest', zoë, '2021-06-01'],
      ['Harbour Lights', zoë, '2018-03-03'],
    ] as const) {
      await http()
        .post('/book')
        .set(asEditor())
        .send({ title, authorId, pageCount: 200, releaseDate })
        .expect(201);
    }
  });

  afterAll(async () => {
    await app.close();
  });

  it('without a filter lists every book', async () => {
    expect(await titles(null)).toHaveLength(5);
    expect(await titles({})).toHaveLength(5);
  });

  it('matches title words in any case', async () => {
    expect(await titles({ query: 'grove' })).toEqual([
      'The Quiet Grove',
      'Grove Letters',
    ]);
  });

  it('matches author names, ignoring accents', async () => {
    expect(await titles({ query: 'ellery' })).toEqual([
      'Grove Letters',
      'The Cedar Letters',
    ]);
    expect(await titles({ query: 'zoe' })).toEqual([
      '100% Rain_Forest',
      'Harbour Lights',
    ]);
  });

  it('needs every word, each in the title or the author name', async () => {
    expect(await titles({ query: '  letters   marin ' })).toEqual([
      'Grove Letters',
      'The Cedar Letters',
    ]);
    expect(await titles({ query: 'grove ellery' })).toEqual(['Grove Letters']);
    expect(await titles({ query: 'grove harbour' })).toEqual([]);
  });

  it('treats % and _ as plain characters', async () => {
    expect(await titles({ query: '100%' })).toEqual(['100% Rain_Forest']);
    expect(await titles({ query: '%' })).toEqual(['100% Rain_Forest']);
    expect(await titles({ query: 'n_f' })).toEqual(['100% Rain_Forest']);
    expect(await titles({ query: '_' })).toEqual(['100% Rain_Forest']);
  });

  it('filters by author and by inclusive release years', async () => {
    expect(await titles({ authorId: ellery })).toEqual([
      'Grove Letters',
      'The Cedar Letters',
    ]);
    expect(await titles({ releasedFrom: 2020, releasedTo: 2021 })).toEqual([
      'The Cedar Letters',
      '100% Rain_Forest',
    ]);
    expect(await titles({ releasedTo: 2019 })).toEqual([
      'Grove Letters',
      'Harbour Lights',
    ]);
    expect(
      await titles({ query: 'letters', authorId: ellery, releasedFrom: 2020 }),
    ).toEqual(['The Cedar Letters']);
    expect(await titles({ authorId: rowan, query: 'cedar' })).toEqual([]);
  });

  it('counts and pages through the matches only', async () => {
    const first = await search({ query: 'letters' }, { first: 1 });
    expect(first.data!.books.totalCount).toBe(2);
    expect(first.data!.books.pageInfo.hasNextPage).toBe(true);
    const second = await search(
      { query: 'letters' },
      { first: 1, after: first.data!.books.pageInfo.endCursor! },
    );
    expect(second.data!.books.edges.map((e) => e.node.title)).toEqual([
      'The Cedar Letters',
    ]);
    expect(second.data!.books.pageInfo.hasNextPage).toBe(false);
    expect(second.data!.books.totalCount).toBe(2);
  });

  it('rejects impossible filters as BAD_USER_INPUT', async () => {
    for (const filter of [
      { releasedFrom: 2022, releasedTo: 2020 },
      { releasedFrom: 0 },
      { authorId: 0 },
      { query: 'x'.repeat(101) },
    ]) {
      const res = await search(filter);
      expect(res.errors?.[0].extensions?.code).toBe('BAD_USER_INPUT');
    }
  });
});
