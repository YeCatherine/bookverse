// Run with `npm test -w e2e` (node:test). Proves the Playwright suites never
// test whatever already listens on FRONTEND_PORT unless asked to.
const assert = require('node:assert/strict');
const http = require('node:http');
const path = require('node:path');
const { spawn } = require('node:child_process');
const { after, before, test } = require('node:test');

const e2eDir = path.resolve(__dirname, '../..');
// 0 lets the OS pick a free port; set E2E_PROBE_PORT to pin one.
const probePort = Number(process.env.E2E_PROBE_PORT ?? 0);

let server;
let port;
let requests = 0;

before(async () => {
  // Stands in for an unrelated server (another checkout, another app).
  server = http.createServer((request, response) => {
    requests += 1;
    response.end('not the BookVerse frontend');
  });
  await new Promise((resolve) =>
    server.listen(probePort, '127.0.0.1', resolve)
  );
  port = server.address().port;
});

after(() => new Promise((resolve) => server.close(resolve)));

/**
 * Runs Playwright with no matching tests, so only its webServer step runs:
 * either it refuses the occupied port or it reuses the server there.
 */
function runPlaywright(env) {
  const childEnv = { ...process.env, FRONTEND_PORT: String(port), ...env };
  for (const [key, value] of Object.entries(env)) {
    if (value === undefined) delete childEnv[key];
  }
  const started = Date.now();
  return new Promise((resolve) => {
    const child = spawn(
      'npx',
      [
        'playwright',
        'test',
        '--grep',
        '@no-test-has-this-tag',
        '--pass-with-no-tests',
      ],
      { cwd: e2eDir, env: childEnv }
    );
    let output = '';
    child.stdout.on('data', (chunk) => (output += chunk));
    child.stderr.on('data', (chunk) => (output += chunk));
    child.on('exit', (code) =>
      resolve({ code, output, seconds: (Date.now() - started) / 1000 })
    );
  });
}

const refuses = (result) => {
  assert.notEqual(result.code, 0, result.output);
  assert.match(result.output, /is already used/);
  // Fails fast: nothing was built or started.
  assert.ok(result.seconds < 60, `took ${result.seconds}s`);
};

const unset = { CI: undefined, E2E_FRONTEND: undefined };

test('dev mode refuses an occupied frontend port by default', async () => {
  refuses(await runPlaywright({ ...unset, E2E_REUSE_FRONTEND: undefined }));
});

test('dev mode refuses an occupied frontend port on CI', async () => {
  refuses(
    await runPlaywright({ ...unset, CI: 'true', E2E_REUSE_FRONTEND: undefined })
  );
});

test('E2E_REUSE_FRONTEND=true reuses a running dev server', async () => {
  const probesBefore = requests;
  const result = await runPlaywright({ ...unset, E2E_REUSE_FRONTEND: 'true' });
  assert.equal(result.code, 0, result.output);
  assert.ok(requests > probesBefore, 'the running server was not probed');
});

test('a production run never reuses, even when asked to', async () => {
  refuses(
    await runPlaywright({
      ...unset,
      E2E_FRONTEND: 'production',
      E2E_REUSE_FRONTEND: 'true',
    })
  );
});
