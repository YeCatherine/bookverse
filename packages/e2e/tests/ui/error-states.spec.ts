import { expect, test } from '@playwright/test';
import { mockApi } from './api-mock';

for (const [entity, label] of [
  ['author', 'Author'],
  ['book', 'Book'],
] as const) {
  test(`${entity} detail explains a missing record`, async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));
    await mockApi(page);

    await page.goto(`/${entity}/4242`);

    await expect(
      page.getByRole('alert').filter({ hasText: `${label} not found.` })
    ).toBeVisible();
    await expect(
      page.getByRole('link', { name: `Back to ${entity} list` })
    ).toBeVisible();
    expect(errors).toEqual([]);
  });
}

test('a failed save keeps the form and shows the API message', async ({
  page,
}) => {
  await mockApi(page);
  await page.route('**/author', (route) =>
    route.request().method() === 'POST'
      ? route.fulfill({
          status: 400,
          json: {
            message: ['lastName should not be empty'],
            error: 'Bad Request',
            statusCode: 400,
          },
        })
      : route.fallback()
  );

  await page.goto('/author/create');
  await page.getByLabel('First Name:').fill('Elise');
  await page.getByRole('button', { name: 'Submit' }).click();

  await expect(
    page.getByRole('alert').filter({ hasText: 'lastName should not be empty' })
  ).toBeVisible();
  await expect(page).toHaveURL(/\/author\/create$/);
  await expect(page.getByLabel('First Name:')).toHaveValue('Elise');
});
