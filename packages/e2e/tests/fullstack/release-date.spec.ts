import { expect, test } from '@playwright/test';
import { createAuthor, getJson, resetData, signInAsEditor } from './api';

test.beforeEach(async ({ request, context }) => {
  await resetData(request);
  // The forms are for editors: sign the browser in as one.
  await signInAsEditor(context);
});

// Days next to a year and month boundary move first when a date is
// converted through the wrong time zone.
for (const day of ['2024-01-01', '2023-12-31']) {
  test(`release date ${day} stays the same day in the browser and the API`, async ({
    page,
    request,
  }) => {
    if (process.env.E2E_TIMEZONE) {
      await page.goto('/');
      expect(
        await page.evaluate(
          () => Intl.DateTimeFormat().resolvedOptions().timeZone
        )
      ).toBe(process.env.E2E_TIMEZONE);
    }
    await createAuthor(request, 'Elise', 'Rowan');

    await page.goto('/book/create');
    await page.getByLabel('Title:').fill('The Quiet Grove');
    await page.getByLabel('Author:').selectOption({ label: 'Elise Rowan' });
    await page.getByLabel('Page Count:').fill('312');
    await page.getByLabel('Release Date:').fill(day);
    await page.getByRole('button', { name: 'Submit' }).click();
    await expect(page).toHaveURL(/\/book$/);

    await page
      .getByRole('link', { name: 'The Quiet Grove', exact: true })
      .click();
    await expect(page.getByText(`Release date: ${day}`)).toBeVisible();
    const id = Number(new URL(page.url()).pathname.split('/').pop());
    expect(
      (await getJson<{ releaseDate: string }>(request, `/book/${id}`)).body
        .releaseDate
    ).toBe(day);

    await page.goto(`/book/${id}/edit`);
    await expect(page.getByLabel('Release Date:')).toHaveValue(day);
  });
}
