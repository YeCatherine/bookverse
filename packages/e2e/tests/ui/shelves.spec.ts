import { expect, test, type Page } from '@playwright/test';
import { mockApi } from './api-mock';

// 3D without a graphics card is slow, so these run one by one, with more time.
test.describe.configure({ mode: 'default', timeout: 120_000 });

const bookcase = (page: Page) => page.getByTestId('bookcase');

/** Test machines draw 3D without a graphics card, so the first picture is slow. */
const drawn = (page: Page) =>
  expect(bookcase(page)).toHaveAttribute('data-state', 'ready', {
    timeout: 60_000,
  });

/** Clicks across the case until a book comes out. */
async function pickABook(page: Page) {
  const canvas = bookcase(page).locator('canvas');
  await canvas.scrollIntoViewIfNeeded();
  const area = (await canvas.boundingBox())!;
  const open = page.getByRole('link', { name: 'Open the book' });
  for (const y of [0.3, 0.22, 0.38]) {
    for (const x of [0.14, 0.18, 0.1, 0.22]) {
      await canvas.click({
        position: { x: area.width * x, y: area.height * y },
      });
      if (await open.isVisible()) return open;
    }
  }
  throw new Error('no book answered a click');
}

for (const width of [390, 1280]) {
  test(`the bookcase shows and a book can be picked and opened (${width}px)`, async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));
    await page.setViewportSize({ width, height: 900 });
    await mockApi(page);
    await page.goto('/shelves');
    await drawn(page);
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth)
    ).toBeLessThanOrEqual(width);

    const open = await pickABook(page);
    await page.keyboard.press('Escape');
    await expect(open).toBeHidden();

    await pickABook(page);
    await open.click();
    await expect(page).toHaveURL(/\/book\/\d+$/);
    expect(errors).toEqual([]);
  });
}

test('every book on the shelves is a link that needs no pointer', async ({
  page,
}) => {
  await mockApi(page);
  await page.goto('/shelves');
  const link = page
    .getByRole('main')
    .getByRole('link', { name: /The Cedar Letters/ });
  await expect(link).toContainText('Marin Ellery');
  await link.focus();
  await page.keyboard.press('Enter');
  // The 3D picture may still be starting, slowly without a graphics card.
  await expect(page).toHaveURL(/\/book\/2$/, { timeout: 60_000 });
});

test('without WebGL the shelves show covers', async ({ page }) => {
  await page.addInitScript(() => {
    const original = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (
      this: HTMLCanvasElement,
      type: string,
      ...rest: unknown[]
    ) {
      if (type.startsWith('webgl')) return null;
      return Reflect.apply(original, this, [type, ...rest]);
    } as typeof original;
  });
  await mockApi(page);
  await page.goto('/shelves');
  await expect(
    page.getByRole('img', { name: 'Cover of The Quiet Grove' })
  ).toBeVisible();
  await expect(bookcase(page)).toHaveCount(0);
});

test('only the shelves page loads three.js', async ({ page }) => {
  const scripts: Promise<string>[] = [];
  page.on('response', (response) => {
    if (response.request().resourceType() === 'script')
      scripts.push(response.text().catch(() => ''));
  });
  const loaded = async () =>
    (await Promise.all(scripts)).some((text) => text.includes('WebGLRenderer'));
  await mockApi(page);
  await page.goto('/', { waitUntil: 'networkidle' });
  expect(await loaded()).toBe(false);
  await page.goto('/shelves');
  await drawn(page);
  expect(await loaded()).toBe(true);
});
