import { expect, test } from '@playwright/test';
import { expectAccessible } from './accessible';
import { createAuthor, createBook, resetData } from './api';

/** The Ctrl+K search palette, against the real API and catalog. */
test('search palette finds books by keyboard and opens them', async ({
  page,
  request,
}) => {
  await resetData(request);
  const author = await createAuthor(request, 'Ada', 'Quill');
  const roads = await createBook(request, {
    title: 'Salt Roads',
    authorId: author.id,
    pageCount: 120,
    releaseDate: '2020-05-01',
  });
  const marsh = await createBook(request, {
    title: 'Salt Marsh Letters',
    authorId: author.id,
    pageCount: 90,
    releaseDate: '2018-03-02',
  });
  await createBook(request, {
    title: 'River Lamps',
    authorId: author.id,
    pageCount: 200,
    releaseDate: '2015-07-09',
  });

  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await page.keyboard.press('Control+k');
  const dialog = page.getByRole('dialog', { name: 'Search books' });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole('combobox')).toBeFocused();

  await page.keyboard.type('salt');
  const options = dialog.getByRole('option');
  await expect(options.filter({ hasText: 'Salt Roads' })).toBeVisible();
  await expect(options.filter({ hasText: 'Salt Marsh Letters' })).toBeVisible();
  await expect(options.filter({ hasText: 'River Lamps' })).toHaveCount(0);
  await expect(dialog.getByRole('status')).toHaveText('2 books found.');
  await expectAccessible(page);

  // Arrow keys move through the results; Enter opens the book.
  const titles = await options.allTextContents();
  // createBook only types the id; the title is the one created above.
  const second = titles[1].includes('Salt Roads')
    ? { id: roads.id, title: 'Salt Roads' }
    : { id: marsh.id, title: 'Salt Marsh Letters' };
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(new RegExp(`/book/${second.id}$`));
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(
    second.title
  );

  // Escape closes it and puts focus back on the button.
  const button = page.getByRole('button', { name: /Search books/ });
  await button.click();
  await expect(dialog).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await expect(button).toBeFocused();

  // The last option opens the full results page for the same words.
  await button.click();
  await page.keyboard.type('river');
  await dialog.getByRole('option', { name: /All results for “river”/ }).click();
  await expect(page).toHaveURL(/\/search\?q=river$/);
  await expect(page.getByText('River Lamps').first()).toBeVisible();
});

/**
 * The dialog's code loads on first use. Words typed before it arrives (a
 * slow connection) must not be lost.
 */
test('search palette keeps what is typed while its code loads', async ({
  page,
  request,
}) => {
  await resetData(request);
  const author = await createAuthor(request, 'Ada', 'Quill');
  await createBook(request, {
    title: 'Salt Roads',
    authorId: author.id,
    pageCount: 120,
    releaseDate: '2020-05-01',
  });

  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  // From here on, hold back every new script chunk until released.
  let release!: () => void;
  const held = new Promise<void>((resolve) => (release = resolve));
  await page.route('**/_next/static/chunks/**', async (route) => {
    await held;
    await route.continue();
  });

  await page.keyboard.press('Control+k');
  const early = page.getByRole('textbox', { name: 'Search books' });
  await expect(early).toBeFocused();
  await page.keyboard.type('salt');
  await expect(early).toHaveValue('salt');

  release();
  const dialog = page.getByRole('dialog', { name: 'Search books' });
  await expect(dialog.getByRole('combobox')).toHaveValue('salt');
  await expect(
    dialog.getByRole('option').filter({ hasText: 'Salt Roads' })
  ).toBeVisible();
});
