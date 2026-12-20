#!/usr/bin/env bash
# Serves the production frontend against the real API on a throw-away
# MySQL with the sample catalog, for Lighthouse (packages/e2e/lighthouserc.cjs).
# Prints LIGHTHOUSE-READY when both answer; stops both on exit.
# Ports: LH_WEB_PORT (5311), LH_API_PORT (5312), LH_MYSQL_PORT (5318).
set -euo pipefail
cd "$(dirname "$0")/.."
WEB=${LH_WEB_PORT:-5311}
API=${LH_API_PORT:-5312}
DB=${LH_MYSQL_PORT:-5318}

pids=()
cleanup() { for p in "${pids[@]}"; do kill "$p" 2>/dev/null || true; done; wait 2>/dev/null || true; }
trap cleanup EXIT INT TERM

(cd apps/backend && SEED_SAMPLE_CATALOG=true PORT=$API CORS_ORIGIN=http://localhost:$WEB \
  TEST_MYSQL_PORT=$DB npx ts-node test/support/serve-with-fixture-db.ts) &
pids+=($!)

(cd apps/frontend && NEXT_PUBLIC_API_BASE_URL=http://localhost:$API NEXT_TELEMETRY_DISABLED=1 \
  npx next build >/dev/null)

for _ in $(seq 1 180); do
  curl -sf "http://localhost:$API/" >/dev/null && break
  sleep 1
done

(cd apps/frontend && NEXT_TELEMETRY_DISABLED=1 npx next start -p "$WEB") &
pids+=($!)
for _ in $(seq 1 60); do
  curl -sf "http://localhost:$WEB/" >/dev/null && break
  sleep 1
done
echo LIGHTHOUSE-READY
wait
