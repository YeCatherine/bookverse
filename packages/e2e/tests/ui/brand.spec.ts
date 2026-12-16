import { expect, test } from '@playwright/test';
import { mockApi } from './api-mock';

/** Forma 0.1.1 bookverse tokens (dist/tokens.css). */
const canvas = {
  light: 'rgb(251, 247, 238)', // ivory #FBF7EE
  dark: 'rgb(26, 22, 15)', // #1A160F
} as const;
const accent = {
  light: 'rgb(116, 21, 41)', // burgundy #741529
  dark: 'rgb(219, 126, 145)', // #DB7E91
} as const;
const text = {
  light: 'rgb(26, 22, 15)',
  dark: 'rgb(251, 247, 238)',
} as const;

for (const colorScheme of ['light', 'dark'] as const) {
  test(`pages use the Forma bookverse theme (${colorScheme})`, async ({
    page,
  }) => {
    await page.emulateMedia({ colorScheme });
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));
    await mockApi(page, { signedInAs: 'editor' });

    for (const path of ['/', '/book', '/author/1']) {
      await page.goto(path);
      await expect(
        page.locator('[data-forma-brand="bookverse"]').first()
      ).toBeAttached();
      const body = await page.evaluate(() => {
        const style = getComputedStyle(document.body);
        const root = getComputedStyle(document.documentElement);
        return {
          background: style.backgroundColor,
          rootBackground: root.backgroundColor,
          color: style.color,
          font: style.fontFamily,
        };
      });
      expect(body.background, path).toBe(canvas[colorScheme]);
      // Overscroll and short pages show the same ivory, not white.
      expect(body.rootBackground, path).toBe(canvas[colorScheme]);
      expect(body.color, path).toBe(text[colorScheme]);
      expect(body.font, path).toMatch(/^"Source Serif 4", .*serif$/);
    }
    expect(errors).toEqual([]);
  });

  // Tailwind's preflight resets [type="submit"] backgrounds; it must load
  // before Forma's component styles or primary buttons lose their fill.
  test(`primary buttons keep the Forma accent fill (${colorScheme})`, async ({
    page,
  }) => {
    await page.emulateMedia({ colorScheme });
    await mockApi(page, { signedInAs: 'editor' });
    await page.goto('/author/create');
    await expect(page.getByRole('button', { name: 'Submit' })).toHaveCSS(
      'background-color',
      accent[colorScheme]
    );
  });
}
