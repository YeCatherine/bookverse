// @ts-check
/**
 * The fixture-backed fake of the BookVerse API, shared by the browser-level
 * mock (`mockApi` in tests/ui/api-mock.ts) and the HTTP mock server that
 * answers the frontend's server-side requests (mock-api/server.js), so a
 * server-rendered page and the browser see the same records.
 *
 * Fictional records shaped like the NestJS REST responses.
 */
const fixtures = require('./fixtures.json');

const { authors, books, chapters } = fixtures;

/** Book ids that make the fake API fail, for error-state tests. */
const FAILING_BOOK_ID = 500;

/**
 * @typedef {{ status?: number, json?: unknown, body?: string, contentType?: string }} MockResponse
 */

/** @param {string} message */
const notFound = (message) => ({
  status: 404,
  json: { message, error: 'Not Found', statusCode: 404 },
});

/**
 * @param {number} bookId
 * @param {number} [position]
 * @returns {MockResponse}
 */
function chapterRoute(bookId, position) {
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
  /** @param {number} at */
  const near = (at) => {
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

/** Lower case without accents, as MySQL's default collation compares. */
/** @param {string} text */
const fold = (text) =>
  text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();

/** @param {{ id: number, firstName: string, lastName: string }} author */
const authorNode = ({ id, firstName, lastName }) => ({
  id,
  firstName,
  lastName,
});

/**
 * @typedef {{ query?: string, authorId?: number, releasedFrom?: number, releasedTo?: number }} BookFilter
 * @param {BookFilter | null | undefined} filter
 */
function matchingBooks(filter) {
  if (!filter) return books;
  const words = fold(filter.query ?? '')
    .split(/\s+/)
    .filter(Boolean);
  return books.filter((book) => {
    const haystack = fold(
      `${book.title} ${book.author?.firstName ?? ''} ${
        book.author?.lastName ?? ''
      }`
    );
    const year = Number(book.releaseDate.slice(0, 4));
    return (
      words.every((word) => haystack.includes(word)) &&
      (filter.authorId == null || book.author?.id === filter.authorId) &&
      (filter.releasedFrom == null || year >= filter.releasedFrom) &&
      (filter.releasedTo == null || year <= filter.releasedTo)
    );
  });
}

/**
 * Author.books, a connection like the API's: the first page by id.
 *
 * @param {number} authorId
 * @param {number} first
 */
function authorBooks(authorId, first) {
  const all = books
    .filter((b) => b.author?.id === authorId)
    .sort((a, b) => a.id - b.id);
  const page = all.slice(0, first);
  return {
    totalCount: all.length,
    pageInfo: {
      hasNextPage: all.length > first,
      endCursor: page.length ? `fixture:${page.at(-1).id}` : null,
    },
    edges: page.map(({ id, title, releaseDate }) => ({
      cursor: `fixture:${id}`,
      node: { id, title, releaseDate },
    })),
  };
}

/**
 * The GraphQL operations the frontend sends, by operation name. The
 * fixtures are few, so every match fits on one page.
 *
 * @param {{ operationName?: string, variables?: Record<string, any> }} body
 * @returns {MockResponse}
 */
function graphqlRoute(body) {
  const variables = body.variables ?? {};
  switch (body.operationName) {
    case 'Discover':
    case 'Shelf':
    case 'Search': {
      const filter = variables.filter;
      if (
        filter?.releasedFrom != null &&
        filter?.releasedTo != null &&
        filter.releasedFrom > filter.releasedTo
      ) {
        return {
          json: {
            data: null,
            errors: [
              {
                message: 'releasedFrom must not be later than releasedTo',
                extensions: { code: 'BAD_USER_INPUT' },
              },
            ],
          },
        };
      }
      const found = matchingBooks(filter).slice(0, variables.first ?? 10);
      return {
        json: {
          data: {
            books: {
              totalCount: matchingBooks(filter).length,
              pageInfo: { hasNextPage: false, endCursor: null },
              edges: found.map((book) => ({
                cursor: `fixture:${book.id}`,
                node: {
                  id: book.id,
                  title: book.title,
                  pageCount: book.pageCount,
                  releaseDate: book.releaseDate,
                  author: book.author ? authorNode(book.author) : null,
                },
              })),
            },
          },
        },
      };
    }
    case 'AuthorOptions':
      return {
        json: {
          data: {
            authors: {
              edges: authors.map((author) => ({ node: authorNode(author) })),
            },
          },
        },
      };
    case 'AuthorProfile': {
      const author = authors.find((a) => a.id === variables.id);
      return {
        json: {
          data: {
            author: author
              ? {
                  ...authorNode(author),
                  books: authorBooks(author.id, variables.first ?? 10),
                }
              : null,
          },
        },
      };
    }
    default:
      return {
        status: 400,
        json: {
          errors: [{ message: `Unknown operation ${body.operationName}` }],
        },
      };
  }
}

/**
 * Answers one request the way the API would.
 *
 * @param {string} method
 * @param {URL} url
 * @param {() => unknown} readJson the request body, parsed
 * @returns {MockResponse}
 */
function respond(method, url, readJson) {
  const [, entity, id, sub, position] = url.pathname.split('/');
  if (entity === 'auth' || entity === 'library') {
    // Nobody is signed in against the mock API.
    return {
      status: 401,
      json: {
        message: 'Sign in to continue',
        error: 'Unauthorized',
        statusCode: 401,
      },
    };
  }
  if (entity === 'graphql' && method === 'POST') {
    return graphqlRoute(/** @type {any} */ (readJson()));
  }
  if (entity === '' || entity === undefined) {
    return { body: 'Hello World!', contentType: 'text/html' };
  }
  const rows =
    entity === 'author' ? authors : entity === 'book' ? books : undefined;
  if (!rows) {
    return { status: 404, json: {} };
  }
  if (entity === 'book' && Number(id) === FAILING_BOOK_ID) {
    return {
      status: 500,
      json: { message: 'Internal server error', statusCode: 500 },
    };
  }
  if (method === 'GET' && url.pathname.endsWith('/cover.svg')) {
    return {
      contentType: 'image/svg+xml',
      body: '<svg xmlns="http://www.w3.org/2000/svg" width="400" height="600"/>',
    };
  }
  if (method === 'GET' && entity === 'book' && sub === 'chapters') {
    return chapterRoute(Number(id), position ? Number(position) : undefined);
  }
  if (method === 'GET' && id) {
    const row = rows.find((r) => r.id === Number(id));
    return row ? { json: row } : notFound(`${entity} #${id} not found`);
  }
  if (method === 'GET') {
    const page = Number(url.searchParams.get('page')) || 1;
    const limit = Number(url.searchParams.get('limit')) || 10;
    return {
      json: {
        data: rows.slice((page - 1) * limit, page * limit),
        count: rows.length,
        currentPage: page,
        totalPages: Math.ceil(rows.length / limit),
      },
    };
  }
  if (method === 'POST') {
    return {
      status: 201,
      json: { id: 99, .../** @type {object} */ (readJson()) },
    };
  }
  if (method === 'PATCH') {
    return { json: { id: Number(id), .../** @type {object} */ (readJson()) } };
  }
  if (method === 'DELETE') {
    return { status: 200, body: '' };
  }
  return { status: 405, body: '' };
}

module.exports = { fixtures, respond, FAILING_BOOK_ID };
