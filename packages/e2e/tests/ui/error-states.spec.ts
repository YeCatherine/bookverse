import { expect, test } from '@playwright/test';
import { API_BASE_URL } from '../../env';
import { mockApi } from './api-mock';

/** WCAG contrast ratio of two `rgb(r, g, b)` colours. */
function contrastRatio(foreground: string, background: string): number {
  const luminance = (color: string) => {
    const [r, g, b] = (color.match(/\d+(\.\d+)?/g) ?? []).map((channel) => {
      const c = Number(channel) / 255;
      return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const [light, dark] = [luminance(foreground), luminance(background)].sort(
    (a, b) => b - a
  );
  return (light + 0.05) / (dark + 0.05);
}

test('author detail explains a missing record', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await mockApi(page, { signedInAs: 'editor' });

  await page.goto('/author/4242');

  await expect(page.getByRole('heading', { level: 1 })).toHaveText(
    'Author not found.'
  );
  await expect(
    page.getByRole('link', { name: 'Browse all authors' })
  ).toBeVisible();
  expect(errors).toEqual([]);
});

// The server-rendered book page answers a missing book with its 404 page
// (see book-ssr.spec.ts for the status code).
test('book detail explains a missing record', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await mockApi(page, { signedInAs: 'editor' });

  await page.goto('/book/4242');

  await expect(page.getByRole('heading', { level: 1 })).toHaveText(
    'Book not found.'
  );
  await expect(
    page.getByRole('link', { name: 'Browse all books' })
  ).toBeVisible();
  expect(errors).toEqual([]);
});

test('a failed save keeps the form and shows the API message', async ({
  page,
}) => {
  await mockApi(page, { signedInAs: 'editor' });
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

// The API's own message is shown when it sends one; otherwise the list page
// uses its own wording, never the transport text ("Network Error", etc.).
for (const { name, entity, outage, expected } of [
  {
    name: 'an API error message',
    entity: 'book',
    outage: {
      status: 503,
      json: { message: 'Database unavailable', statusCode: 503 },
    },
    expected: 'Could not load the book list: Database unavailable',
  },
  {
    name: 'a gateway error without a message',
    entity: 'book',
    outage: {
      status: 502,
      contentType: 'text/html',
      body: '<html><body>Bad Gateway</body></html>',
    },
    expected: 'Could not load the book list. Please try again later.',
  },
  {
    name: 'a network failure',
    entity: 'author',
    outage: 'abort',
    expected: 'Could not load the author list. Please try again later.',
  },
] as const) {
  for (const colorScheme of ['light', 'dark'] as const) {
    test(`the ${entity} list announces ${name} (${colorScheme})`, async ({
      page,
    }) => {
      await page.emulateMedia({ colorScheme });
      const errors: string[] = [];
      page.on('pageerror', (error) => errors.push(error.message));
      await mockApi(page, { signedInAs: 'editor' });
      await page.route(`${API_BASE_URL}/${entity}?*`, (route) =>
        outage === 'abort' ? route.abort() : route.fulfill(outage)
      );

      await page.goto(`/${entity}`);

      // Next.js renders its own (empty) route announcer with role="alert".
      const alert = page
        .getByRole('alert')
        .filter({ hasText: `Could not load the ${entity} list` });
      await expect(alert).toHaveText(expected);
      await expect(page.getByText(/Network Error|status code/)).toHaveCount(0);
      // An outage is not an empty list.
      await expect(page.getByText('No content items available.')).toHaveCount(
        0
      );
      const [color, background] = await alert.evaluate((element) => {
        let node: Element | null = element;
        let bg = 'rgba(0, 0, 0, 0)';
        while (node && /rgba\(0, 0, 0, 0\)|transparent/.test(bg)) {
          bg = getComputedStyle(node).backgroundColor;
          node = node.parentElement;
        }
        if (/rgba\(0, 0, 0, 0\)|transparent/.test(bg))
          bg = 'rgb(255, 255, 255)';
        return [getComputedStyle(element).color, bg];
      });
      const ratio = contrastRatio(color, background);
      test.info().annotations.push({
        type: 'contrast',
        description: `${color} on ${background}: ${ratio.toFixed(2)}:1`,
      });
      expect(ratio).toBeGreaterThanOrEqual(4.5);
      expect(errors).toEqual([]);
    });
  }
}

test('"Try again" refetches a list after an outage', async ({ page }) => {
  await mockApi(page, { signedInAs: 'editor' });
  let apiDown = true;
  let requestsAfterRecovery = 0;
  await page.route(`${API_BASE_URL}/book?*`, (route) => {
    if (apiDown) return route.abort();
    requestsAfterRecovery += 1;
    return route.fallback();
  });

  await page.goto('/book');
  const alert = page
    .getByRole('alert')
    .filter({ hasText: 'Could not load the book list' });
  await expect(alert).toBeVisible();

  apiDown = false;
  await page.getByRole('button', { name: 'Try again' }).click();

  await expect(
    page.getByRole('link', { name: 'The Quiet Grove', exact: true })
  ).toBeVisible();
  await expect(alert).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Try again' })).toHaveCount(0);
  expect(requestsAfterRecovery).toBeGreaterThanOrEqual(1);
});

test('"Try again" shows it is busy and says so when the list is still down', async ({
  page,
}) => {
  await mockApi(page, { signedInAs: 'editor' });
  // Requests wait here until the test lets them fail.
  const held: Array<() => Promise<void>> = [];
  let hold = false;
  await page.route(`${API_BASE_URL}/book?*`, (route) => {
    if (!hold) return route.abort();
    held.push(() => route.abort());
  });

  await page.goto('/book');
  const alert = page
    .getByRole('alert')
    .filter({ hasText: 'Could not load the book list' });
  await expect(alert).toHaveText(
    'Could not load the book list. Please try again later.'
  );
  const firstAlert = await alert.elementHandle();
  const retry = page.getByRole('button', { name: 'Try again' });

  hold = true;
  await retry.click();
  // Busy while the attempt runs, and still the focused control.
  await expect(retry).toHaveAttribute('aria-busy', 'true');
  await expect(retry).toBeFocused();
  await expect.poll(() => held.length).toBe(1);
  await held.shift()!();

  // A new alert (so screen readers announce it again) that says it failed again.
  await expect(alert).toHaveText(
    'Could not load the book list. Please try again later. Still unavailable after 2 tries.'
  );
  expect(await firstAlert!.evaluate((node) => node.isConnected)).toBe(false);
  await expect(retry).not.toHaveAttribute('aria-busy', 'true');
  await expect(retry).toBeFocused();

  hold = false;
  await retry.click();
  await expect(alert).toHaveText(/Still unavailable after 3 tries\.$/);
});
