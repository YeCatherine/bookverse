// Architecture rules for the Nx project graph. Run: npm run test:workspace
// (part of `npm test`). Every project carries a type:* tag (app, service,
// lib) and a platform:* tag; these tests read the graph Nx builds from
// imports, package.json and project.json, so a new import or dependency
// that breaks a rule fails here. Nx does not record a relative import that
// leaves a project.json project (mobile/ is outside the npm workspaces), so
// the mobile rule is also checked on the source files themselves.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readdirSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));

function projectGraph() {
  const out = join(mkdtempSync(join(tmpdir(), 'nx-graph-')), 'graph.json');
  execFileSync(join(ROOT, 'node_modules/.bin/nx'), ['graph', `--file=${out}`], {
    cwd: ROOT,
    stdio: 'ignore',
    env: { ...process.env, NX_DAEMON: 'false', NX_NO_CLOUD: 'true' },
  });
  return JSON.parse(readFileSync(out, 'utf8')).graph;
}

const graph = projectGraph();
const tags = (name) => graph.nodes[name].data.tags;
const tag = (name, prefix) =>
  tags(name)
    .find((t) => t.startsWith(prefix + ':'))
    ?.slice(prefix.length + 1);
const edges = Object.entries(graph.dependencies).flatMap(([source, deps]) =>
  deps
    .filter((d) => graph.nodes[d.target])
    .map((d) => ({ source, target: d.target }))
);
const deps = (name) =>
  edges.filter((e) => e.source === name).map((e) => e.target);

const WEB = 'book-author-frontend';
const MOBILE = 'bookverse-mobile';
const SHARED = '@bookverse/annotations';

test('every app, service and library is one Nx project', () => {
  assert.deepEqual(Object.keys(graph.nodes).sort(), [
    SHARED,
    'backend',
    WEB,
    MOBILE,
    'e2e',
  ]);
});

test('every project is tagged with its kind and platform', () => {
  for (const name of Object.keys(graph.nodes)) {
    assert.match(
      tag(name, 'type') ?? '',
      /^(app|service|lib)$/,
      `${name} has a type:* tag`
    );
    assert.ok(tag(name, 'platform'), `${name} has a platform:* tag`);
  }
});

test('libraries depend only on libraries', () => {
  for (const { source, target } of edges) {
    if (tag(source, 'type') === 'lib')
      assert.equal(tag(target, 'type'), 'lib', `${source} -> ${target}`);
  }
});

test('services never depend on apps', () => {
  for (const { source, target } of edges) {
    if (tag(source, 'type') === 'service')
      assert.notEqual(tag(target, 'type'), 'app', `${source} -> ${target}`);
  }
});

test('apps are peers: only the e2e suite reaches into another app (the web app it drives)', () => {
  for (const { source, target } of edges) {
    if (tag(source, 'type') !== 'app' || tag(target, 'type') !== 'app')
      continue;
    assert.ok(tags(source).includes('role:e2e'), `${source} -> ${target}`);
    assert.equal(tag(target, 'platform'), 'web', `${source} -> ${target}`);
  }
});

test('web and mobile share the reader rules only through @bookverse/annotations', () => {
  assert.ok(deps(WEB).includes(SHARED), `${WEB} -> ${SHARED}`);
  assert.ok(deps(MOBILE).includes(SHARED), `${MOBILE} -> ${SHARED}`);
  assert.ok(!deps(MOBILE).includes(WEB), 'mobile does not import web sources');
  for (const target of deps(MOBILE))
    assert.equal(tag(target, 'type'), 'lib', `${MOBILE} -> ${target}`);
});

const MOBILE_ROOT = join(ROOT, 'mobile');
const sources = (dir) =>
  readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory())
      return ['node_modules', 'vendor', '.expo', 'dist'].includes(entry.name)
        ? []
        : sources(path);
    return /\.(m?[jt]sx?|cjs)$/.test(entry.name) ? [path] : [];
  });
const SPECIFIER =
  /(?:\bfrom\s*|\bimport\s*\(?\s*|\brequire\s*\(\s*)['"](\.[^'"]*)['"]/g;

test('mobile sources import nothing outside mobile/ except through packages', () => {
  const escapes = sources(MOBILE_ROOT).flatMap((file) =>
    [...readFileSync(file, 'utf8').matchAll(SPECIFIER)]
      .map((match) => resolve(dirname(file), match[1]))
      .filter((target) => relative(MOBILE_ROOT, target).startsWith('..'))
      .map((target) => `${relative(ROOT, file)} -> ${relative(ROOT, target)}`)
  );
  assert.deepEqual(escapes, []);
});

test('Metro watches only shared packages, never an app folder', () => {
  const metro = readFileSync(join(MOBILE_ROOT, 'metro.config.js'), 'utf8');
  assert.doesNotMatch(metro, /['"`/]apps\//, 'metro.config.js names apps/');
  assert.match(metro, /packages\/annotations/);
});

test('docker-compose pins the MySQL that knows its options and listens on this machine only', () => {
  const compose = readFileSync(join(ROOT, 'docker-compose.yml'), 'utf8');
  // MySQL 8.4 removed --default-authentication-plugin and exits on it.
  assert.match(compose, /^\s*image: mysql:8\.0$/m);
  const ports = [...compose.matchAll(/^\s*- ['"]?(\S*:\d+)['"]?$/gm)].map(
    (match) => match[1]
  );
  assert.deepEqual(ports, ['127.0.0.1:3306:3306', '127.0.0.1:8081:8080']);
});
