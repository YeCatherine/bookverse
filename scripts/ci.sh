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

step "install (lockfile only)"
npm ci --no-audit --no-fund

step "lint and formatting"
npm run eslint
npm run prettier

step "unit tests (backend unit + GraphQL schema contract, frontend, e2e helpers)"
npm test

step "mobile app: unit tests and type check (outside the npm workspaces)"
(cd mobile && npm test && npx tsc --noEmit)

step "backend: type check and build"
(cd apps/backend && npx tsc --noEmit && npm run build)

step "backend: API, migrations and fixture reset (two time zones)"
# Includes migrations.e2e-spec (run, revert, refusing to drop rows) and
# seed.e2e-spec (seed, idempotent re-seed, guarded reset).
(cd apps/backend && TEST_MYSQL_PORT=5308 npm run test:e2e:timezones)

step "frontend: type check, lint and production build"
(cd apps/frontend && npm run typecheck && npm run lint && NEXT_TELEMETRY_DISABLED=1 npm run build)

step "browser suites (mocked API, then real API + fixture database)"
(
  cd packages/e2e
  npx tsc --noEmit -p .
  # On CI (Linux) also install the system libraries Chromium needs.
  npx playwright install ${CI:+--with-deps} chromium
  npx playwright test
  npm run e2e:ui:prod
  npm run e2e:fullstack:prod
  npm run e2e:fullstack:timezones
)

step "all checks passed"
