import AxeBuilder from '@axe-core/playwright';
import { Browser, expect, Page, test } from '@playwright/test';
import { API_BASE_URL } from '../../env';
import { createAuthor, createBook, resetData } from './api';

/**
 * Two synthetic readers in separate browser contexts (separate cookie
 * jars), against the real API: the session cookie must travel from the
 * frontend origin to the API, and neither reader may reach the other's
 * lists.
 */
const password = 'a long synthetic passphrase';

/** axe WCAG 2.1 A/AA (contrast included) in both colour schemes. */
async function expectAccessible(page: Page) {
  for (const colorScheme of ['light', 'dark'] as const) {
    // Reduced motion zeroes Forma's transitions, so axe never measures a
    // colour halfway through the switch between schemes.
    await page.emulateMedia({ colorScheme, reducedMotion: 'reduce' });
    const { violations } = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
      .analyze();
    expect(
      violations.map(
        (v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`
      ),
      colorScheme
    ).toEqual([]);
  }
}
const uniqueEmail = (name: string) =>
  `${name}-${Date.now()}-${Math.random()
    .toString(36)
    .slice(2, 8)}@example.test`;

async function signUp(browser: Browser, name: string): Promise<Page> {
  const context = await browser.newContext();
  const page = await context.newPage();
  await page.goto('/signup');
  await page.getByLabel('Email').fill(uniqueEmail(name.toLowerCase()));
  await page.getByLabel('Display name').fill(name);
  await page.getByLabel('Password').fill(password);
  await page.getByRole('button', { name: 'Create account' }).click();
  await expect(page).toHaveURL(/\/library$/);
  await expect(
    page.getByRole('heading', { level: 1, name: 'Your library' })
  ).toBeVisible();
  return page;
}

test.beforeEach(async ({ request }) => {
  await resetData(request);
});

test('a reader saves a book to their own list, which another reader cannot open', async ({
  browser,
  request,
}) => {
  const author = await createAuthor(request, 'Elise', 'Rowan');
  const book = await createBook(request, {
    title: 'The Quiet Grove',
    authorId: author.id,
    pageCount: 312,
    releaseDate: '2023-04-18',
  });

  const alice = await signUp(browser, 'Alice');
  // The session cookie is httpOnly: page scripts cannot read it.
  expect(await alice.evaluate(() => document.cookie)).not.toContain(
    'bookverse_session'
  );
  const cookies = await alice.context().cookies(API_BASE_URL);
  expect(cookies.find((c) => c.name === 'bookverse_session')).toMatchObject({
    httpOnly: true,
    sameSite: 'Lax',
  });

  await alice.getByLabel('New reading list').fill('Autumn reading');
  await alice.getByRole('button', { name: 'Create list' }).click();
  const lists = alice.getByRole('list', { name: 'Reading lists' });
  await expect(
    lists.getByRole('link', { name: 'Autumn reading', exact: true })
  ).toBeVisible();
  await expect(lists.getByText('0 books')).toBeVisible();
  await expectAccessible(alice);

  await alice.goto(`/book/${book.id}`);
  await expect(alice.getByLabel('Reading list', { exact: true })).toHaveValue(
    /\d+/
  );
  await alice.getByRole('button', { name: 'Add to list' }).click();
  await expect(
    alice.getByRole('status').filter({ hasText: 'Added' })
  ).toHaveText('Added “The Quiet Grove” to Autumn reading.');
  await expectAccessible(alice);

  await alice.goto('/library');
  await alice
    .getByRole('link', { name: 'Autumn reading', exact: true })
    .click();
  await expect(alice).toHaveURL(/\/library\/\d+$/);
  const listUrl = alice.url();
  await expect(
    alice
      .getByRole('list', { name: 'Books on this list' })
      .getByRole('link', { name: 'The Quiet Grove', exact: true })
  ).toBeVisible();
  await expectAccessible(alice);

  // Bruno, signed in elsewhere, gets "not found" for Alice's list and
  // sees an empty library of his own.
  const bruno = await signUp(browser, 'Bruno');
  await expect(
    bruno.getByText('No reading lists yet', { exact: false })
  ).toBeVisible();
  await bruno.goto(new URL(listUrl).pathname);
  await expect(
    bruno.getByRole('alert').filter({ hasText: 'Reading list not found.' })
  ).toBeVisible();
  await expect(bruno.getByText('The Quiet Grove')).toHaveCount(0);

  // Alice removes the book, then signs out; the list page then asks her
  // to sign in instead of showing the list.
  await alice.reload();
  await alice
    .getByRole('button', { name: 'Remove The Quiet Grove from this list' })
    .click();
  await expect(alice.getByText('No books on this list yet.')).toBeVisible();
  await alice.getByRole('button', { name: /^Sign out/ }).click();
  await expect(alice).toHaveURL(/\/$/);
  await alice.goto(new URL(listUrl).pathname);
  await expect(
    alice.getByRole('link', { name: 'Sign in to see your reading lists' })
  ).toBeVisible();

  await alice.context().close();
  await bruno.context().close();
});

test('signing in returns to the page that asked, and never to another site', async ({
  browser,
}) => {
  const first = await signUp(browser, 'Carla');
  const email = await first.evaluate(async (api) => {
    const res = await fetch(`${api}/auth/me`, { credentials: 'include' });
    return (await res.json()).email as string;
  }, API_BASE_URL);
  await first.context().close();

  const context = await browser.newContext();
  const page = await context.newPage();
  await page.goto('/library');
  await page
    .getByRole('link', { name: 'Sign in to see your reading lists' })
    .click();
  await expect(page).toHaveURL(/\/signin\?next=%2Flibrary$/);
  await page.getByLabel('Password').fill('not the passphrase');
  await page.getByLabel('Email').fill(email);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(
    page.getByRole('alert').filter({ hasText: 'incorrect' })
  ).toHaveText('Email or password is incorrect');
  await page.getByLabel('Password').fill(password);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page).toHaveURL(/\/library$/);

  // A crafted next= pointing off-site lands in the library instead.
  await page.getByRole('button', { name: /^Sign out/ }).click();
  await expect(page).toHaveURL(/\/$/);
  await page.goto('/signin?next=//evil.example/steal');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password').fill(password);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page).toHaveURL(/^http:\/\/localhost:\d+\/library$/);
  await context.close();
});
