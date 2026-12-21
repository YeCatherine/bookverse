#!/usr/bin/env bash
# Every check, from a fresh checkout. Used by .github/workflows/ci.yml and
# runnable locally:  bash scripts/ci.sh
#
# Needs Node from .nvmrc and network access for the first install. The
# databases are throw-away MySQL instances the suites start themselves
# (mysql-memory-server), so no Docker or local MySQL is required.
# Ports: 5301 web, 5302 API, 5304 fixture control, 5308/5309 MySQL.
set -euo pipefail
cd "$(dirname "$0")/.."

step() { printf '\n=== %s ===\n' "$1"; }

step "install (lockfiles only: the npm workspaces, then the Expo app)"
npm ci --no-audit --no-fund
(cd mobile && npm ci --no-audit --no-fund)

# Nx runs each project's own tools (nx.json, mobile/project.json); the
# Next.js build runs once here and is reused from the local cache.
export NEXT_TELEMETRY_DISABLED=1

step "lint and formatting (every project through Nx, then the whole tree)"
npm run lint
npm run eslint
npm run prettier

step "types (tsc in every project, Expo app included)"
npm run typecheck

step "unit tests (backend unit + GraphQL schema contract, frontend, anchor rules, e2e helpers, Expo app) and the project graph rules"
npm test

step "builds (backend dist/, frontend production build)"
npm run build

step "backend: API, migrations and fixture reset (two time zones)"
# Includes migrations.e2e-spec (run, revert, refusing to drop rows) and
# seed.e2e-spec (seed, idempotent re-seed, guarded reset).
(cd apps/backend && TEST_MYSQL_PORT=5308 npm run test:e2e:timezones)

step "browser suites (mocked API, then real API + fixture database)"
(
  cd packages/e2e
  # On CI (Linux) also install the system libraries Chromium needs.
  npx playwright install ${CI:+--with-deps} chromium
  npx playwright test
  npm run e2e:ui:prod
  npm run e2e:fullstack:prod
  npm run e2e:fullstack:timezones
)

step "all checks passed"
