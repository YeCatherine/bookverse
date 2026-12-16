import { expect, test, type Page } from '@playwright/test';
import { mockApi } from './api-mock';

/**
 * Scripted versions of the manual WCAG 2.2 AA checks: keyboard only
 * (2.1.1, 2.4.1, 2.4.3, 2.4.7, 2.4.11), reflow at 320 CSS px, which is what
 * 400 % zoom of a 1280 px window gives (1.4.10; 200 % zoom too), and
 * reduced motion (2.3.3). Screen-reader checks need a person and are
 * recorded as not run.
 */
const focusInfo = (page: Page) =>
  page.evaluate(() => {
    const el = document.activeElement as HTMLElement | null;
    if (!el || el === document.body) return null;
    const rect = el.getBoundingClientRect();
    const ring = (node: Element | null) =>
      node !== null &&
      [getComputedStyle(node), getComputedStyle(node, '::after')].some(
        (style) =>
          (style.outlineStyle !== 'none' &&
            parseFloat(style.outlineWidth) > 0) ||
          style.boxShadow !== 'none'
      );
    return {
      label: `${(el.getAttribute('aria-label') || el.textContent || el.tagName)
        .trim()
        .slice(0, 40)} (${el.tagName.toLowerCase()}[${
        el.getAttribute('type') ?? ''
      }].${el.className.toString().split(' ').slice(0, 3).join('.')}; outline ${
        getComputedStyle(el).outlineStyle
      } ${getComputedStyle(el).outlineWidth})`,
      devTool: el.tagName === 'NEXTJS-PORTAL',
      visibleRing: ring(el) || ring(el.parentElement),
      onScreen:
        rect.width > 0 && rect.height > 0 && rect.bottom > 0 && rect.right > 0,
    };
  });

test('the first Tab reaches the skip link, which moves focus to the main content', async ({
  page,
}) => {
  await mockApi(page);
  await page.goto('/book');
  await expect(page.getByText('The Quiet Grove')).toBeVisible();
  await page.keyboard.press('Tab');
  await expect(
    page.getByRole('link', { name: 'Skip to content' })
  ).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.locator('main')).toBeFocused();
});

for (const path of ['/', '/book', '/search?q=ellery', '/book/create']) {
  test(`every control on ${path} is reachable by keyboard with a visible focus ring`, async ({
    page,
  }) => {
    await mockApi(page, { signedInAs: 'editor' });
    await page.goto(path);
    await page.waitForLoadState('load');
    const seen = new Set<string>();
    for (let i = 0; i < 20; i += 1) {
      await page.keyboard.press('Tab');
      const info = await focusInfo(page);
      // Past the last control focus leaves the page for the browser.
      if (info === null && seen.size > 3) break;
      expect(info, `focus lost after ${i + 1} Tab presses`).not.toBeNull();
      // The Next.js dev overlay is not part of the app (absent in production).
      if (info?.devTool) continue;
      expect(info?.visibleRing, `no visible focus on "${info?.label}"`).toBe(
        true
      );
      expect(info?.onScreen, `"${info?.label}" focused off screen`).toBe(true);
      seen.add(info!.label);
    }
    expect(seen.size).toBeGreaterThan(3);
  });
}

test('a book opens from the keyboard and Back returns to the list', async ({
  page,
}) => {
  await mockApi(page);
  await page.goto('/book');
  await page
    .getByRole('link', { name: /The Quiet Grove/ })
    .first()
    .focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('heading', { level: 1 })).toContainText(
    'The Quiet Grove'
  );
  await page.goBack();
  await expect(page.getByText('The Quiet Grove').first()).toBeVisible();
});

for (const width of [320, 640]) {
  test(`content reflows without horizontal scrolling at ${width} CSS px (${
    width === 320 ? '400' : '200'
  } % zoom)`, async ({ page }) => {
    await mockApi(page, { signedInAs: 'editor' });
    await page.setViewportSize({ width, height: 640 });
    for (const path of [
      '/',
      '/book',
      '/book/1',
      '/book/1/chapter/1',
      '/author/1',
      '/search?q=ellery',
      '/book/create',
      '/signin',
    ]) {
      await page.goto(path);
      await page.waitForLoadState('load');
      await page.waitForTimeout(300);
      const { overflow, wide } = await page.evaluate(() => {
        const limit = document.documentElement.clientWidth;
        return {
          overflow: document.documentElement.scrollWidth - limit,
          wide: [...document.querySelectorAll<HTMLElement>('body *')]
            .filter((el) => el.getBoundingClientRect().right > limit + 1)
            .slice(0, 4)
            .map(
              (el) =>
                `${el.tagName.toLowerCase()}.${el.className
                  .toString()
                  .slice(0, 50)}`
            ),
        };
      });
      expect(
        overflow,
        `${path} scrolls sideways by ${overflow}px: ${wide.join(' | ')}`
      ).toBeLessThanOrEqual(1);
    }
  });
}

test('with reduced motion requested, nothing animates for longer than a frame', async ({
  page,
}) => {
  await mockApi(page);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  for (const path of ['/', '/book', '/book/1', '/book/1/chapter/1']) {
    await page.goto(path);
    await page.waitForLoadState('load');
    const moving = await page.evaluate(() =>
      [...document.querySelectorAll<HTMLElement>('body *')]
        .map((el) => {
          const s = getComputedStyle(el);
          const longest = (list: string) =>
            Math.max(
              ...list
                .split(',')
                .map((v) =>
                  v.trim().endsWith('ms') ? parseFloat(v) : parseFloat(v) * 1000
                )
            );
          const anim =
            s.animationName !== 'none'
              ? longest(s.animationDuration) *
                (s.animationIterationCount === 'infinite' ? 1000 : 1)
              : 0;
          return {
            el: el.className.toString().slice(0, 40),
            anim,
            transition: longest(s.transitionDuration),
          };
        })
        .filter((x) => x.anim > 20 || x.transition > 20)
    );
    expect(moving, `${path}: ${JSON.stringify(moving.slice(0, 5))}`).toEqual(
      []
    );
  }
});
