import { expect, test } from '@playwright/test';
import { API_BASE_URL } from '../../env';
import { mockApi } from './api-mock';

test.describe('API base URL', () => {
  test('author detail covers load from NEXT_PUBLIC_API_BASE_URL', async ({
    page,
  }) => {
    // The profile itself is rendered on the server (see author-detail);
    // the browser fetches the covers from the API.
    const requests = await mockApi(page, { signedInAs: 'editor' });
    await page.goto('/author/1');
    await expect(
      page.getByRole('heading', { level: 1, name: 'Elise Rowan' })
    ).toBeVisible();
    await expect
      .poll(() => requests.map((r) => r.url()))
      .toContain(`${API_BASE_URL}/book/1/cover.svg`);
  });

  test('author edit loads and saves through the API base URL', async ({
    page,
  }) => {
    const requests = await mockApi(page, { signedInAs: 'editor' });
    await page.goto('/author/1/edit');
    await expect(page.getByLabel('First Name:')).toHaveValue('Elise');
    await page.getByLabel('First Name:').fill('Eliza');
    await page.getByRole('button', { name: 'Submit' }).click();
    await expect(page).toHaveURL(/\/author$/);
    const patch = requests.find((r) => r.method() === 'PATCH');
    expect(patch?.url()).toBe(`${API_BASE_URL}/author/1`);
    expect(patch?.postDataJSON()).toEqual({
      firstName: 'Eliza',
      lastName: 'Rowan',
    });
  });

  test('author create posts to the API base URL', async ({ page }) => {
    const requests = await mockApi(page, { signedInAs: 'editor' });
    await page.goto('/author/create');
    await page.getByLabel('First Name:').fill('Lena');
    await page.getByLabel('Last Name:').fill('Voss');
    await page.getByRole('button', { name: 'Submit' }).click();
    await expect(page).toHaveURL(/\/author$/);
    const post = requests.find((r) => r.method() === 'POST');
    expect(post?.url()).toBe(`${API_BASE_URL}/author`);
    expect(post?.postDataJSON()).toEqual({
      firstName: 'Lena',
      lastName: 'Voss',
    });
  });

  test('author delete calls the API base URL', async ({ page }) => {
    const requests = await mockApi(page, { signedInAs: 'editor' });
    await page.goto('/author/1/delete');
    await page.getByRole('button', { name: 'Yes, Delete' }).click();
    await expect(page).toHaveURL(/\/author$/);
    const del = requests.find((r) => r.method() === 'DELETE');
    expect(del?.url()).toBe(`${API_BASE_URL}/author/1`);
  });

  test('author list loads from the API base URL', async ({ page }) => {
    const requests = await mockApi(page, { signedInAs: 'editor' });
    await page.goto('/author');
    await expect(
      page.getByRole('link', { name: 'Elise Rowan', exact: true })
    ).toBeVisible();
    expect(requests[0]?.url()).toBe(`${API_BASE_URL}/author?page=1&limit=10`);
  });
});
