import { expect, Page, test } from '@playwright/test';
import { expectAccessible } from './accessible';
import { createAuthor, createBook, resetData } from './api';

const password = 'a long synthetic passphrase';

async function signUp(page: Page, name: string) {
  await page.goto('/signup');
  await page
    .getByLabel('Email')
    .fill(
      `${name}-${Date.now()}-${Math.random()
        .toString(36)
        .slice(2, 8)}@example.test`
    );
  await page.getByLabel('Display name').fill(name);
  await page.getByLabel('Password').fill(password);
  await page.getByRole('button', { name: 'Create account' }).click();
  await expect(page).toHaveURL(/\/library$/);
}

async function addTo(page: Page, bookId: number, target: string) {
  await page.goto(`/book/${bookId}`);
  await page
    .getByLabel('Shelf or list', { exact: true })
    .selectOption({ label: target });
  await page.getByRole('button', { name: 'Add to list' }).click();
  await expect(page.getByRole('status').filter({ hasText: '“' })).toBeVisible();
}

const titlesOn = (page: Page) =>
  page.getByRole('list', { name: 'Books on this list' }).getByRole('link');

const books: [string, string][] = [
  ['The Quiet Grove', '2023-04-18'],
  ['The Cedar Letters', '2022-09-06'],
  ['Harbour Lights', '2019-03-03'],
];

test.beforeEach(async ({ request }) => {
  await resetData(request);
});

test('every reader has three shelves, and a book sits on one at a time', async ({
  page,
  request,
}) => {
  const author = await createAuthor(request, 'Marin', 'Ellery');
  const grove = await createBook(request, {
    title: books[0][0],
    authorId: author.id,
    pageCount: 200,
    releaseDate: books[0][1],
  });
  await signUp(page, 'Dana');
  const shelves = page.getByRole('list', { name: 'Shelves' });
  await expect(shelves.getByRole('link')).toHaveText([
    'Want to read',
    'Reading',
    'Finished',
  ]);

  await addTo(page, grove.id, 'Shelf: Want to read');
  await expect(page.getByRole('status').filter({ hasText: '“' })).toHaveText(
    'Put “The Quiet Grove” on your Want to read shelf.'
  );
  await addTo(page, grove.id, 'Shelf: Reading');

  await page.goto('/library');
  await expect(shelves.getByRole('listitem')).toHaveText([
    /Want to read\s*0 books/,
    /Reading\s*1 book$/,
    /Finished\s*0 books/,
  ]);
  // A shelf has no rename or delete.
  await shelves.getByRole('link', { name: 'Reading' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Reading');
  await expect(page.getByLabel('List name')).toHaveCount(0);
  await expectAccessible(page);
  await expect(titlesOn(page)).toHaveText(['The Quiet Grove']);
});

test('a list can be reordered by keyboard or drag, and a failed save rolls back', async ({
  page,
  request,
}) => {
  const author = await createAuthor(request, 'Marin', 'Ellery');
  const ids: number[] = [];
  for (const [title, releaseDate] of books) {
    ids.push(
      (
        await createBook(request, {
          title,
          authorId: author.id,
          pageCount: 200,
          releaseDate,
        })
      ).id
    );
  }
  await signUp(page, 'Emil');
  await page.getByLabel('New reading list').fill('Holiday');
  await page.getByRole('button', { name: 'Create list' }).click();
  for (const id of ids) await addTo(page, id, 'Holiday');
  await page.goto('/library');
  await page
    .getByRole('list', { name: 'Reading lists' })
    .getByRole('link', { name: 'Holiday' })
    .click();
  await expect(titlesOn(page)).toHaveText(books.map(([t]) => t));

  // Keyboard only: focus Move down on the first book and press it twice.
  // Focus stays on the moved book, then hops to Move up at the bottom.
  const down = page.getByRole('button', { name: 'Move down: The Quiet Grove' });
  await down.focus();
  await page.keyboard.press('Enter');
  await expect(
    page.getByRole('status').filter({ hasText: 'Moved' })
  ).toHaveText('Moved “The Quiet Grove” to position 2 of 3.');
  await expect(down).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(titlesOn(page)).toHaveText([
    'The Cedar Letters',
    'Harbour Lights',
    'The Quiet Grove',
  ]);
  await expect(down).toBeDisabled();
  await expectAccessible(page);
  await expect(
    page.getByRole('button', { name: 'Move up: The Quiet Grove' })
  ).toBeFocused();
  // Saved: a reload shows the same order.
  await page.reload();
  await expect(titlesOn(page)).toHaveText([
    'The Cedar Letters',
    'Harbour Lights',
    'The Quiet Grove',
  ]);

  // Drag Harbour Lights onto the first row.
  await page
    .getByTestId(`drag-${ids[2]}`)
    .dragTo(page.locator(`li[data-book-id="${ids[1]}"]`));
  await expect(titlesOn(page)).toHaveText([
    'Harbour Lights',
    'The Cedar Letters',
    'The Quiet Grove',
  ]);
  await page.reload();
  await expect(titlesOn(page)).toHaveText([
    'Harbour Lights',
    'The Cedar Letters',
    'The Quiet Grove',
  ]);

  // The server refuses the next save: the move shows at once, then the
  // list returns to the saved order with an explanation.
  let release!: () => void;
  const held = new Promise<void>((resolve) => (release = resolve));
  await page.route('**/library/lists/*/order', async (route) => {
    await held;
    await route.fulfill({ status: 503, body: '' });
  });
  await page.getByRole('button', { name: 'Move up: The Quiet Grove' }).click();
  await expect(titlesOn(page)).toHaveText([
    'Harbour Lights',
    'The Quiet Grove',
    'The Cedar Letters',
  ]);
  release();
  await expect(page.getByRole('alert').filter({ hasText: 'order' })).toHaveText(
    'The new order could not be saved, so the list is back in its last saved order.'
  );
  await expect(titlesOn(page)).toHaveText([
    'Harbour Lights',
    'The Cedar Letters',
    'The Quiet Grove',
  ]);
  await page.unroute('**/library/lists/*/order');
  await page.reload();
  await expect(titlesOn(page)).toHaveText([
    'Harbour Lights',
    'The Cedar Letters',
    'The Quiet Grove',
  ]);
});

test('an order made stale elsewhere is replaced by the current one', async ({
  page,
  request,
}) => {
  const author = await createAuthor(request, 'Marin', 'Ellery');
  const ids: number[] = [];
  for (const [title, releaseDate] of books.slice(0, 2)) {
    ids.push(
      (
        await createBook(request, {
          title,
          authorId: author.id,
          pageCount: 200,
          releaseDate,
        })
      ).id
    );
  }
  await signUp(page, 'Fern');
  await page.getByLabel('New reading list').fill('Book club');
  await page.getByRole('button', { name: 'Create list' }).click();
  for (const id of ids) await addTo(page, id, 'Book club');
  await page.goto('/library');
  await page.getByRole('link', { name: 'Book club' }).click();
  await expect(titlesOn(page)).toHaveText([
    'The Quiet Grove',
    'The Cedar Letters',
  ]);

  // Another tab removes a book; this tab still shows it and moves it.
  const listId = Number(new URL(page.url()).pathname.split('/').pop());
  const other = await page.context().newPage();
  await other.goto(`/library/${listId}`);
  await other
    .getByRole('button', { name: 'Remove The Quiet Grove from this list' })
    .click();
  await expect(other.getByRole('status')).toHaveText(
    'Removed “The Quiet Grove”.'
  );
  await other.close();

  await page
    .getByRole('button', { name: 'Move down: The Quiet Grove' })
    .click();
  await expect(
    page.getByRole('alert').filter({ hasText: 'changed' })
  ).toHaveText(
    'This list changed somewhere else, so it now shows its current order.'
  );
  await expect(titlesOn(page)).toHaveText(['The Cedar Letters']);
});
