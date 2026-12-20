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

export interface Chapter {
  id: number;
  bookId: number;
  position: number;
  title: string;
  body: string;
}

interface MockResponse {
  status?: number;
  json?: unknown;
  body?: string;
  contentType?: string;
}

// The same fake API answers the frontend's server-side requests
// (mock-api/server.js), so both sides see one set of fixtures.
// eslint-disable-next-line @typescript-eslint/no-var-requires
const mock = require('../../mock-api/routes') as {
  fixtures: { authors: Author[]; books: Book[]; chapters: Chapter[] };
  respond: (method: string, url: URL, readJson: () => unknown) => MockResponse;
  FAILING_BOOK_ID: number;
};

/** Fictional fixture records shaped like the NestJS REST responses. */
export const { authors, books, chapters } = mock.fixtures;
/** A book id the fake API answers with 500, for error states. */
export const FAILING_BOOK_ID = mock.FAILING_BOOK_ID;

/**
 * Serves the REST API from fixtures and records every request that
 * reaches the configured API base URL.
 */
export async function mockApi(
  page: Page,
  { signedInAs }: { signedInAs?: 'editor' | 'reader' } = {}
) {
  const requests: Request[] = [];
  await page.route(`${API_BASE_URL}/**`, async (route) => {
    const request = route.request();
    requests.push(request);
    const path = new URL(request.url()).pathname;
    const account = signedInAs && {
      id: 99,
      email: `${signedInAs}@example.test`,
      displayName: signedInAs === 'editor' ? 'Test Editor' : 'Test Reader',
      role: signedInAs,
    };
    if (path === '/auth/session') {
      return route.fulfill({ json: { account: account || null } });
    }
    if (account && path === '/auth/me') {
      return route.fulfill({ json: account });
    }
    const answer = mock.respond(request.method(), new URL(request.url()), () =>
      request.postDataJSON()
    );
    return route.fulfill({
      status: answer.status ?? 200,
      ...(answer.json !== undefined
        ? { json: answer.json }
        : { body: answer.body ?? '', contentType: answer.contentType }),
    });
  });
  return requests;
}
