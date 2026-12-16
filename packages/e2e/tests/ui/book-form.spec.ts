import { expect, test } from '@playwright/test';
import { API_BASE_URL } from '../../env';
import { mockApi } from './api-mock';

test('creating a book posts the chosen author and typed values', async ({
  page,
}) => {
  const requests = await mockApi(page, { signedInAs: 'editor' });
  await page.goto('/book/create');

  const author = page.getByLabel('Author:');
  await expect(
    author.locator('option', { hasText: 'Marin Ellery' })
  ).toHaveCount(1);
  await page.getByLabel('Title:').fill('The Cedar Letters');
  await author.selectOption({ label: 'Marin Ellery' });
  await page.getByLabel('Page Count:').fill('248');
  await page.getByLabel('Release Date:').fill('2022-09-06');
  await page.getByRole('button', { name: 'Submit' }).click();

  await expect(page).toHaveURL(/\/book$/);
  const post = requests.find((r) => r.method() === 'POST');
  expect(post?.url()).toBe(`${API_BASE_URL}/book`);
  expect(post?.postDataJSON()).toEqual({
    title: 'The Cedar Letters',
    authorId: 2,
    pageCount: 248,
    releaseDate: '2022-09-06',
  });
});

test('a book cannot be submitted without choosing an author', async ({
  page,
}) => {
  const requests = await mockApi(page, { signedInAs: 'editor' });
  await page.goto('/book/create');
  await page.getByLabel('Title:').fill('Untitled');
  await page.getByLabel('Page Count:').fill('10');
  await page.getByLabel('Release Date:').fill('2022-09-06');
  await page.getByRole('button', { name: 'Submit' }).click();

  await expect(page).toHaveURL(/\/book\/create$/);
  expect(requests.filter((r) => r.method() === 'POST')).toEqual([]);
});

test('editing a book prefills every field and patches only form fields', async ({
  page,
}) => {
  const requests = await mockApi(page, { signedInAs: 'editor' });
  await page.goto('/book/1/edit');

  await expect(page.getByLabel('Title:')).toHaveValue('The Quiet Grove');
  await expect(page.getByLabel('Author:')).toHaveValue('1');
  await expect(page.getByLabel('Page Count:')).toHaveValue('312');
  await expect(page.getByLabel('Release Date:')).toHaveValue('2023-04-18');

  await page.getByLabel('Page Count:').fill('320');
  await page.getByRole('button', { name: 'Submit' }).click();

  await expect(page).toHaveURL(/\/book$/);
  const patch = requests.find((r) => r.method() === 'PATCH');
  expect(patch?.url()).toBe(`${API_BASE_URL}/book/1`);
  expect(patch?.postDataJSON()).toEqual({
    title: 'The Quiet Grove',
    authorId: 1,
    pageCount: 320,
    releaseDate: '2023-04-18',
  });
});
