import { expect, test } from '@playwright/test';
import { mockApi } from './api-mock';

const burgundy = 'rgb(116, 21, 41)'; // Forma bookverse light accentText #741529

for (const width of [390, 1440]) {
  test(`the header brands the site and marks the current section (${width}px)`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.emulateMedia({ colorScheme: 'light' });
    await mockApi(page);
    await page.goto('/book');

    const banner = page.getByRole('banner');
    await expect(
      banner.getByRole('link', { name: 'BookVerse' })
    ).toHaveAttribute('href', '/');
    const nav = banner.getByRole('navigation', { name: 'Main' });
    const links = nav.getByRole('link');
    await expect(links).toHaveText([
      'Discover',
      'Books',
      'Authors',
      'Search',
      'Downloads',
    ]);

    const current = nav.getByRole('link', { name: 'Books' });
    await expect(current).toHaveAttribute('aria-current', 'page');
    await expect(nav.locator('[aria-current]')).toHaveCount(1);
    await expect(current).toHaveCSS('color', burgundy);
    await expect(current).toHaveCSS('border-bottom-width', '2px');

    // Touch targets: at least 44px tall.
    for (const link of await links.all()) {
      const box = await link.boundingBox();
      expect(box?.height ?? 0).toBeGreaterThanOrEqual(44);
    }
    // Nothing scrolls sideways on a phone.
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth
      )
    ).toBe(true);

    await nav.getByRole('link', { name: 'Authors' }).click();
    await expect(page).toHaveURL(/\/author$/);
    await expect(nav.getByRole('link', { name: 'Authors' })).toHaveAttribute(
      'aria-current',
      'page'
    );
  });
}

test('the home page leads to the catalog in the same tab', async ({ page }) => {
  await mockApi(page);
  await page.goto('/');

  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  const main = page.getByRole('main');
  for (const [name, href] of [
    [/Books/, '/book'],
    [/Authors/, '/author'],
  ] as const) {
    const link = main.getByRole('link', { name });
    await expect(link).toHaveAttribute('href', href);
    await expect(link).not.toHaveAttribute('target', /.*/);
  }
});

for (const width of [360, 390]) {
  test(`the header takes two rows on a phone, not three (${width}px)`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 800 });
    await mockApi(page);
    await page.goto('/');
    const header = page.getByRole('banner');
    await expect(header.getByRole('link', { name: 'Sign in' })).toBeVisible();
    // Two rows of 44px targets, the padding around them and the border.
    const box = await header.boundingBox();
    expect(box?.height).toBeLessThanOrEqual(120);
    const links = header.getByRole('navigation', { name: 'Main' });
    for (const link of await links.getByRole('link').all()) {
      const target = await link.boundingBox();
      expect(target?.height).toBeGreaterThanOrEqual(44);
      expect(target?.width).toBeGreaterThanOrEqual(24);
    }
    const search = header.getByRole('button', { name: /Search books/ });
    expect((await search.boundingBox())?.width).toBeGreaterThanOrEqual(44);
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth)
    ).toBeLessThanOrEqual(width);
  });
}
