import { expect, test } from '@playwright/test';
import { API_BASE_URL } from '../../env';
import { mockApi } from './api-mock';

test('deleting a book deletes the book, not the author with that id', async ({
  page,
}) => {
  const requests = await mockApi(page, { signedInAs: 'editor' });
  await page.goto('/book/1/delete');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(
    'Delete book'
  );

  await page.getByRole('button', { name: 'Yes, Delete' }).click();

  await expect(page).toHaveURL(/\/book$/);
  const deletes = requests.filter((r) => r.method() === 'DELETE');
  expect(deletes.map((r) => r.url())).toEqual([`${API_BASE_URL}/book/1`]);
});

test('cancelling a book delete returns to the book list', async ({ page }) => {
  const requests = await mockApi(page, { signedInAs: 'editor' });
  await page.goto('/book/1/delete');
  await page.getByRole('button', { name: 'No, Cancel' }).click();
  await expect(page).toHaveURL(/\/book$/);
  expect(requests.filter((r) => r.method() === 'DELETE')).toEqual([]);
});
