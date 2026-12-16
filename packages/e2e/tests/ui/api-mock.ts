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

export interface Chapter {
  id: number;
  bookId: number;
  position: number;
  title: string;
  body: string;
}

export const chapters: Chapter[] = [
  {
    id: 11,
    bookId: 1,
    position: 1,
    title: 'Arrival',
    body: 'The bus left Nell at the end of the road.\n\nShe had come anyway.',
  },
  {
    id: 12,
    bookId: 1,
    position: 2,
    title: 'The Pear Ledger',
    body: 'Each page was a year.\n\nEach line was a tree.',
  },
  {
    id: 13,
    bookId: 1,
    position: 3,
    title: 'Frost Before Morning',
    body: 'The radio promised frost.',
  },
];

function chapterRoute(bookId: number, position?: number) {
  const notFound = (message: string) => ({
    status: 404,
    json: { message, error: 'Not Found', statusCode: 404 },
  });
  if (!books.some((b) => b.id === bookId)) {
    return notFound(`Book #${bookId} not found`);
  }
  const list = chapters
    .filter((c) => c.bookId === bookId)
    .sort((a, b) => a.position - b.position);
  if (position === undefined) {
    return {
      json: list.map(({ id, position, title }) => ({ id, position, title })),
    };
  }
  const chapter = list.find((c) => c.position === position);
  if (!chapter) {
    return notFound(`Book #${bookId} has no chapter ${position}`);
  }
  const near = (at: number) => {
    const c = list.find((x) => x.position === at);
    return c ? { position: c.position, title: c.title } : null;
  };
  return {
    json: {
      id: chapter.id,
      position: chapter.position,
      title: chapter.title,
      body: chapter.body,
      previous: near(position - 1),
      next: near(position + 1),
    },
  };
}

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
    const [, entity, id, sub, position] = url.pathname.split('/');
    if (entity === 'auth' || entity === 'library') {
      // Nobody is signed in against the mock API.
      return route.fulfill({
        status: 401,
        json: {
          message: 'Sign in to continue',
          error: 'Unauthorized',
          statusCode: 401,
        },
      });
    }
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
    if (method === 'GET' && entity === 'book' && sub === 'chapters') {
      return route.fulfill(
        chapterRoute(Number(id), position ? Number(position) : undefined)
      );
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
