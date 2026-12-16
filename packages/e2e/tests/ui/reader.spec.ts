import AxeBuilder from '@axe-core/playwright';
import { expect, Page, test } from '@playwright/test';
import { mockApi } from './api-mock';

const CHAPTER = '/book/2/chapter/1';

/** Where the line under the toolbar falls in paragraph n, 0 = its top. */
const placeIn = (page: Page, n: number) =>
  page.evaluate((n) => {
    const bar = document.querySelector('[data-testid="reader"] > div')!;
    const p = document.getElementById(`p${n}`)!.getBoundingClientRect();
    return (bar.getBoundingClientRect().bottom - p.top) / p.height;
  }, n);

async function openChapter(page: Page) {
  await mockApi(page);
  await page.goto(CHAPTER);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(
    'Chapter 1: Forty Letters'
  );
}

async function openSettings(page: Page) {
  const toggle = page.getByRole('button', { name: 'Reading settings' });
  if ((await toggle.getAttribute('aria-expanded')) !== 'true') {
    await toggle.click();
  }
  return page.getByRole('region', { name: 'Reading settings' });
}

test('reading settings change the text and are kept on this device', async ({
  page,
}) => {
  await openChapter(page);
  const toggle = page.getByRole('button', { name: 'Reading settings' });
  await expect(toggle).toHaveAttribute('aria-expanded', 'false');
  await expect(
    page.getByRole('region', { name: 'Reading settings' })
  ).toBeHidden();

  const panel = await openSettings(page);
  await expect(toggle).toHaveAttribute('aria-expanded', 'true');
  await panel.getByLabel('Font').selectOption({ label: 'Sans-serif' });
  await panel.getByLabel('Text size').selectOption({ label: 'Extra large' });
  await panel.getByLabel('Line spacing').selectOption({ label: 'Loose' });
  await panel.getByLabel('Page width').selectOption({ label: 'Narrow' });

  const text = page.getByTestId('reader-text');
  const style = () =>
    text.evaluate((el) => {
      const s = getComputedStyle(el);
      const article = getComputedStyle(el.closest('article')!);
      return {
        fontSize: s.fontSize,
        lineHeight: s.lineHeight,
        font: s.fontFamily.split(',')[0],
        width: article.maxWidth,
      };
    });
  const expected = {
    fontSize: '28px',
    lineHeight: '61.6px',
    font: 'system-ui',
    width: `${34 * 16}px`,
  };
  await expect.poll(style).toEqual(expected);

  // Escape closes the panel and puts focus back on its button.
  await panel.getByLabel('Page width').focus();
  await page.keyboard.press('Escape');
  await expect(panel).toBeHidden();
  await expect(toggle).toBeFocused();

  await page.reload();
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await expect.poll(style).toEqual(expected);
  const reopened = await openSettings(page);
  await expect(reopened.getByLabel('Text size')).toHaveValue('xl');

  // Forged storage falls back to defaults instead of reaching the CSS.
  await page.evaluate(() =>
    localStorage.setItem(
      'bookverse.reader.v1',
      JSON.stringify({ size: '90px', width: 'calc(1px)' })
    )
  );
  await page.reload();
  await expect.poll(style).toEqual({
    fontSize: '18px',
    lineHeight: '29.7px',
    font: '"Source Serif 4"',
    width: `${42 * 16}px`,
  });
});

test('the reading place survives every reflow', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await openChapter(page);
  // Put the line 40% of the way into paragraph 20.
  // Twice: the toolbar only sticks to the top once the page has scrolled.
  await page.evaluate(() => {
    for (let i = 0; i < 2; i++) {
      const bar = document.querySelector('[data-testid="reader"] > div')!;
      const p = document.getElementById('p20')!.getBoundingClientRect();
      window.scrollBy({
        top: p.top + 0.4 * p.height - bar.getBoundingClientRect().bottom,
        behavior: 'instant',
      });
    }
  });
  await expect.poll(() => placeIn(page, 20)).toBeCloseTo(0.4, 1);

  const panel = await openSettings(page);
  for (const [label, option] of [
    ['Text size', 'Extra large'],
    ['Page width', 'Narrow'],
    ['Line spacing', 'Loose'],
    ['Font', 'Sans-serif'],
    ['Text size', 'Small'],
    ['Page width', 'Wide'],
  ]) {
    await panel.getByLabel(label).selectOption({ label: option });
    await expect
      .poll(() => placeIn(page, 20), `${label}: ${option}`)
      .toBeCloseTo(0.4, 1);
  }

  // A narrower window (or zoom) reflows too.
  await page.setViewportSize({ width: 390, height: 844 });
  await expect.poll(() => placeIn(page, 20)).toBeCloseTo(0.4, 1);
  await page.setViewportSize({ width: 1024, height: 768 });
  await expect.poll(() => placeIn(page, 20)).toBeCloseTo(0.4, 1);
});

test('the reader themes use Forma light and dark and stay accessible', async ({
  page,
}) => {
  await openChapter(page);
  await page.emulateMedia({ reducedMotion: 'reduce', colorScheme: 'light' });
  const reader = page.getByTestId('reader');
  const background = () =>
    reader.evaluate((el) => getComputedStyle(el).backgroundColor);
  const panel = await openSettings(page);

  const seen = new Set<string>();
  for (const [option, attr] of [
    ['Dark', 'dark'],
    ['Light', 'light'],
    ['Match device', null],
  ] as const) {
    await panel.getByLabel('Theme').selectOption({ label: option });
    if (attr) await expect(reader).toHaveAttribute('data-forma-theme', attr);
    else await expect(reader).not.toHaveAttribute('data-forma-theme', /.*/);
    seen.add(await background());
    const { violations } = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
      .analyze();
    expect(
      violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join()}`),
      option
    ).toEqual([]);
  }
  // Light and "match device" (light here) agree; dark differs.
  expect(seen.size).toBe(2);
  // A dark device with the Light theme still reads light.
  await page.emulateMedia({ colorScheme: 'dark' });
  await panel.getByLabel('Theme').selectOption({ label: 'Light' });
  const light = await background();
  await panel.getByLabel('Theme').selectOption({ label: 'Match device' });
  expect(await background()).not.toBe(light);
});
