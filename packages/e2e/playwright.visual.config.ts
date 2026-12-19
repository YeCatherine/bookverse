import { defineConfig, devices } from '@playwright/test';
import base from './playwright.config';

/**
 * Visual regression: key pages against the fixture-backed fake API,
 * compared with committed screenshots (tests/visual/__screenshots__).
 * Run on the production build (npm run e2e:visual) so no dev-only
 * overlay is captured. Update with --update-snapshots and review every
 * changed image before committing it.
 */
export default defineConfig({
  ...base,
  testDir: './tests/visual',
  snapshotPathTemplate: '{testDir}/__screenshots__/{arg}{ext}',
  expect: {
    toHaveScreenshot: { maxDiffPixelRatio: 0.01, animations: 'disabled' },
  },
  projects: [{ name: 'visual', use: { ...devices['Desktop Chrome'] } }],
});
