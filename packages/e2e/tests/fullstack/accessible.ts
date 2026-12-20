import AxeBuilder from '@axe-core/playwright';
import { expect, Page } from '@playwright/test';

/**
 * Page structure screen-reader users navigate by, which the WCAG tags do
 * not check (Lighthouse does): one main landmark, an h1, no skipped
 * heading levels.
 */
const STRUCTURE = [
  'landmark-one-main',
  'landmark-no-duplicate-main',
  'page-has-heading-one',
  'heading-order',
];

/** axe WCAG 2.1 A/AA (contrast included) in both colour schemes, plus page structure. */
export async function expectAccessible(page: Page) {
  const structure = await new AxeBuilder({ page })
    .withRules(STRUCTURE)
    .analyze();
  expect(
    structure.violations.map(
      (v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`
    ),
    'structure'
  ).toEqual([]);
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
