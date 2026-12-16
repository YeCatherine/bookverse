import { expect, test } from '@playwright/test';
import { API_BASE_URL } from '../../env';
import { mockApi } from './api-mock';

/**
 * On phones the header wraps to two rows. The account link arrives after
 * the session check, so its place must be held from the first paint, or
 * the whole page jumps down when it appears (CLS).
 */
test('the header keeps its height while the session is checked (390px)', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await mockApi(page);
  let answer: () => void = () => {};
  const answered = new Promise<void>((resolve) => (answer = resolve));
  await page.route(`${API_BASE_URL}/auth/me`, async (route) => {
    await answered;
    await route.fulfill({
      status: 401,
      json: { message: 'Sign in to continue', statusCode: 401 },
    });
  });
  await page.goto('/book/1');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  const header = page.locator('header').first();
  const before = (await header.boundingBox())!.height;
  answer();
  await expect(
    page.getByRole('link', { name: 'Sign in', exact: true })
  ).toBeVisible();
  expect((await header.boundingBox())!.height).toBe(before);
});
