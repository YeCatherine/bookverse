import { expect, test } from '@playwright/test';
import { mockApi } from './api-mock';

for (const { width, stacked } of [
  { width: 390, stacked: true },
  { width: 1440, stacked: false },
]) {
  test(`the book cover keeps its 2:3 shape and card radius (${width}px)`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 900 });
    await mockApi(page);
    await page.goto('/book/1');

    const cover = page.getByRole('img', { name: 'Cover of The Quiet Grove' });
    await expect(cover).toBeVisible();
    await expect
      .poll(() => cover.evaluate((img: HTMLImageElement) => img.naturalWidth))
      .toBeGreaterThan(0);
    await expect(cover).toHaveCSS('border-radius', '16px');

    const box = await cover.boundingBox();
    const title = await page
      .getByRole('heading', { name: 'The Quiet Grove' })
      .boundingBox();
    if (!box || !title) throw new Error('cover or title not laid out');
    expect(box.height / box.width).toBeCloseTo(1.5, 1);
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(width);
    if (stacked) {
      // Phone: the title follows the cover.
      expect(title.y).toBeGreaterThanOrEqual(box.y + box.height);
    } else {
      // Desktop: the title sits beside the cover.
      expect(title.x).toBeGreaterThanOrEqual(box.x + box.width);
    }

    // Editorial typography: serif heading from the Forma heading token.
    await expect(
      page.getByRole('heading', { name: 'The Quiet Grove' })
    ).toHaveCSS('font-family', /^"Source Serif 4", .*serif$/);
  });
}
