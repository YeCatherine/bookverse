import { defineConfig, devices } from '@playwright/test';
import base from './playwright.config';

/**
 * The main journeys in Chromium, WebKit and Firefox at phone, large phone,
 * tablet and desktop widths, against the same mocked API as the UI suite.
 * Set MATRIX_SHOTS=<dir> to keep a screenshot of each step.
 *
 *   npx playwright install chromium webkit firefox
 *   npx playwright test -c playwright.matrix.config.ts
 */
const widths = [360, 390, 768, 1440];
const browsers = [
  { name: 'chromium', device: devices['Desktop Chrome'] },
  { name: 'webkit', device: devices['Desktop Safari'] },
  { name: 'firefox', device: devices['Desktop Firefox'] },
];

export default defineConfig({
  ...base,
  testDir: './tests/matrix',
  outputDir: './test-results-matrix',
  workers: 4,
  projects: browsers.flatMap(({ name, device }) =>
    widths.map((width) => ({
      name: `${name}-${width}`,
      use: { ...device, viewport: { width, height: 900 } },
    }))
  ),
});
