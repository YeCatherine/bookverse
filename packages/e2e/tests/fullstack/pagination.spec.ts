import { expect, test } from '@playwright/test';
import { createAuthor, resetData } from './api';

test.beforeEach(async ({ request }) => {
  await resetData(request);
});

test('the author list pages through the real API', async ({
  page,
  request,
}) => {
  for (let i = 1; i <= 12; i++) {
    await createAuthor(
      request,
      `Fixture${String(i).padStart(2, '0')}`,
      'Author'
    );
  }
  const rows = page.locator('a[href^="/author/"][href$="/edit"]');

  await page.goto('/author');
  await expect(page.getByText('Page 1 of 2')).toBeVisible();
  await expect(rows).toHaveCount(10);
  await expect(
    page.getByRole('button', { name: 'Previous', exact: true })
  ).toBeDisabled();

  await page.getByRole('button', { name: 'Next', exact: true }).click();
  await expect(page.getByText('Page 2 of 2')).toBeVisible();
  await expect(rows).toHaveCount(2);
  await expect(
    page.getByRole('link', { name: 'Fixture12 Author', exact: true })
  ).toBeVisible();
  await expect(
    page.getByRole('button', { name: 'Next', exact: true })
  ).toBeDisabled();
});
