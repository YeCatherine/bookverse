import AxeBuilder from '@axe-core/playwright';
import { expect, Page } from '@playwright/test';

/** axe WCAG 2.1 A/AA (contrast included) in both colour schemes. */
export async function expectAccessible(page: Page) {
  for (const colorScheme of ['light', 'dark'] as const) {
    // Reduced motion zeroes Forma's transitions, so axe never measures a
    // colour halfway through the switch between schemes.
    await page.emulateMedia({ colorScheme, reducedMotion: 'reduce' });
    const { violations } = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
      .analyze();
    expect(
      violations.map(
        (v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`
      ),
      colorScheme
    ).toEqual([]);
  }
}
