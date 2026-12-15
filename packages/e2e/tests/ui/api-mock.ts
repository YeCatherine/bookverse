import { Page, Request } from '@playwright/test';
import { API_BASE_URL } from '../../env';

export interface Author {
  id: number;
  firstName: string;
  lastName: string;
  createdAt: string;
  updatedAt: string;
}

export interface Book {
  id: number;
  title: string;
  pageCount: number;
  releaseDate: string;
  createdAt: string;
  updatedAt: string;
  author?: Author | null;
}

/** Fictional fixture records shaped like the NestJS REST responses. */
export const authors: Author[] = [
  {
    id: 1,
    firstName: 'Elise',
    lastName: 'Rowan',
    createdAt: '2024-01-02T03:04:05.000Z',
    updatedAt: '2024-01-02T03:04:05.000Z',
  },
  {
    id: 2,
    firstName: 'Marin',
    lastName: 'Ellery',
    createdAt: '2024-01-03T03:04:05.000Z',
    updatedAt: '2024-01-03T03:04:05.000Z',
  },
];

export const books: Book[] = [
  {
    id: 1,
    title: 'The Quiet Grove',
    pageCount: 312,
    releaseDate: '2023-04-18',
    createdAt: '2024-01-04T03:04:05.000Z',
    updatedAt: '2024-01-04T03:04:05.000Z',
    author: authors[0],
  },
];

/**
 * Serves the REST API from fixtures and records every request that
 * reaches the configured API base URL.
 */
export async function mockApi(page: Page) {
  const requests: Request[] = [];
  await page.route(`${API_BASE_URL}/**`, async (route) => {
    const request = route.request();
    requests.push(request);
    const url = new URL(request.url());
    const [, entity, id] = url.pathname.split('/');
    const rows: Array<Author | Book> | undefined =
      entity === 'author' ? authors : entity === 'book' ? books : undefined;
    if (!rows) {
      return route.fulfill({ status: 404, json: {} });
    }
    const method = request.method();
    if (method === 'GET' && url.pathname.endsWith('/cover.svg')) {
      return route.fulfill({
        contentType: 'image/svg+xml',
        body: '<svg xmlns="http://www.w3.org/2000/svg" width="400" height="600"/>',
      });
    }
    if (method === 'GET' && id) {
      const row = rows.find((r) => r.id === Number(id));
      return route.fulfill(
        row
          ? { json: row }
          : {
              status: 404,
              json: {
                message: `${entity} #${id} not found`,
                error: 'Not Found',
                statusCode: 404,
              },
            }
      );
    }
    if (method === 'GET') {
      const page = Number(url.searchParams.get('page')) || 1;
      const limit = Number(url.searchParams.get('limit')) || 10;
      return route.fulfill({
        json: {
          data: rows.slice((page - 1) * limit, page * limit),
          count: rows.length,
          currentPage: page,
          totalPages: Math.ceil(rows.length / limit),
        },
      });
    }
    if (method === 'POST') {
      return route.fulfill({
        status: 201,
        json: { id: 99, ...request.postDataJSON() },
      });
    }
    if (method === 'PATCH') {
      return route.fulfill({
        json: { id: Number(id), ...request.postDataJSON() },
      });
    }
    if (method === 'DELETE') {
      return route.fulfill({ status: 200, body: '' });
    }
    return route.fulfill({ status: 405, body: '' });
  });
  return requests;
}
