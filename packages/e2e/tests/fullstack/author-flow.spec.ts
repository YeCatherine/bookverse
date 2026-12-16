import { expect, test } from '@playwright/test';
import { getJson, resetData, signInAsEditor } from './api';

test.beforeEach(async ({ request, context }) => {
  await resetData(request);
  // The forms are for editors: sign the browser in as one.
  await signInAsEditor(context);
});

test('an author can be created, viewed, renamed and deleted', async ({
  page,
  request,
}) => {
  await page.goto('/author/create');
  await page.getByLabel('First Name:').fill('Elise');
  await page.getByLabel('Last Name:').fill('Rowan');
  await page.getByRole('button', { name: 'Submit' }).click();

  await expect(page).toHaveURL(/\/author$/);
  await page.getByRole('link', { name: 'Elise Rowan', exact: true }).click();
  await expect(page).toHaveURL(/\/author\/\d+$/);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(
    'Elise Rowan'
  );
  await expect(page.getByText('0 books', { exact: true })).toBeVisible();
  const id = Number(new URL(page.url()).pathname.split('/').pop());

  await page.goto('/author');
  await page.locator(`a[href="/author/${id}/edit"]`).click();
  await expect(page.getByLabel('Last Name:')).toHaveValue('Rowan');
  await page.getByLabel('Last Name:').fill('Rowan-Hale');
  await page.getByRole('button', { name: 'Submit' }).click();
  await expect(page).toHaveURL(/\/author$/);
  await expect(
    page.getByRole('link', { name: 'Elise Rowan-Hale', exact: true })
  ).toBeVisible();

  await page.locator(`a[href="/author/${id}/delete"]`).click();
  await page.getByRole('button', { name: 'Yes, Delete' }).click();
  await expect(page).toHaveURL(/\/author$/);
  await expect(page.getByText('No content items available.')).toBeVisible();
  expect((await getJson(request, `/author/${id}`)).status).toBe(404);
});
