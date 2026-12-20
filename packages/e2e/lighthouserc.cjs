/**
 * Lighthouse CI for BookVerse: the production Next.js build against the
 * real API on a throw-away MySQL with the sample catalog
 * (scripts/serve-lighthouse.sh), three runs per page, mobile emulation
 * with simulated throttling. Budgets sit just above what this build
 * measured. A heavier page, a layout shift or an accessibility regression
 * fails `npm run perf`; score and LCP only warn because simulated timings
 * vary with machine load.
 *
 *   npm -w packages/e2e run perf
 *
 * Chrome: CHROME_PATH, or Playwright's Chromium (npx playwright install chromium).
 */
const port = process.env.LH_WEB_PORT || '5311';
const base = `http://localhost:${port}`;

module.exports = {
  ci: {
    collect: {
      startServerCommand: 'bash ../../scripts/serve-lighthouse.sh',
      startServerReadyPattern: 'LIGHTHOUSE-READY',
      startServerReadyTimeout: 420000,
      url: [
        `${base}/`,
        `${base}/book/1`,
        `${base}/search?q=sea`,
        `${base}/signin`,
      ],
      numberOfRuns: 3,
      settings: { chromeFlags: '--headless=new --no-sandbox' },
    },
    assert: {
      assertions: {
        // Hard budgets: these do not depend on how busy the machine is.
        'categories:accessibility': ['error', { minScore: 1 }],
        'categories:best-practices': ['error', { minScore: 1 }],
        'cumulative-layout-shift': ['error', { maxNumericValue: 0.1 }],
        // Measured 166-171 KB of script and 211-235 KB in total (transfer).
        'resource-summary:script:size': [
          'error',
          { maxNumericValue: 185 * 1024 },
        ],
        'total-byte-weight': ['error', { maxNumericValue: 255 * 1024 }],
        // Timing-based: simulated throttling still varies with machine load,
        // so these warn instead of failing. Measured 1.00 and 0.61-1.67 s.
        'categories:performance': ['warn', { minScore: 0.9 }],
        'largest-contentful-paint': ['warn', { maxNumericValue: 2500 }],
      },
    },
    upload: { target: 'filesystem', outputDir: '.lighthouseci/reports' },
  },
};
