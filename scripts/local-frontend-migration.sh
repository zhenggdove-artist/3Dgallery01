#!/usr/bin/env bash
# Local WSL/Linux validation only. Never deploy or use remote Wrangler storage.
set -euo pipefail
cd "$(git rev-parse --show-toplevel)"
if [[ -n "$(git status --porcelain)" ]]; then echo "Use a clean dedicated worktree." >&2; exit 1; fi
for port in 8000 8787; do
  if (echo >/dev/tcp/127.0.0.1/"$port") 2>/dev/null; then echo "Port $port already in use" >&2; exit 1; fi
done
if [[ "$(node -p 'process.versions.node.split(".")[0]')" != 22 ]]; then echo "Node.js 22 required" >&2; exit 1; fi
echo "Testing commit $(git rev-parse HEAD)"
state="$(mktemp -d)"
pids=()
cleanup() {
  local result=$?
  trap - EXIT
  for pid in "${pids[@]}"; do kill -- "-$pid" 2>/dev/null || true; done
  for pid in "${pids[@]}"; do wait "$pid" 2>/dev/null || true; done
  if (( result != 0 )); then
    echo "Local regression failed; logs in $state" >&2
    for log in "$state"/*.log; do [[ ! -f "$log" ]] || tail -n 60 "$log"; done
  else
    rm -rf "$state"
  fi
  exit "$result"
}
trap cleanup EXIT
trap 'exit 130' INT
trap 'exit 143' TERM
unset CLOUDFLARE_API_TOKEN CLOUDFLARE_API_KEY CLOUDFLARE_EMAIL CLOUDFLARE_ACCOUNT_ID
export WRANGLER_SEND_METRICS=false
npm ci
npm run check
npm test
node frontend-migration/test-large.mjs
node frontend-migration/build.mjs
node frontend-migration/transfer-large.mjs --local ggtemple-client-staging "$state/pages"
npm run build:cloud
setsid node node_modules/wrangler/bin/wrangler.js pages dev frontend-migration/.build/pages --port 8000 --r2 GGTEMPLE_LARGE_ASSETS=ggtemple-client-staging --persist-to "$state/pages" --compatibility-date 2026-10-13 --config frontend-migration/wrangler.jsonc >"$state/pages.log" 2>&1 &
pids+=("$!")
setsid node node_modules/wrangler/bin/wrangler.js dev --local --port 8787 --persist-to "$state/backend" >"$state/backend.log" 2>&1 &
pids+=("$!")
ready=0
for i in $(seq 1 60); do
  if curl -fsS http://127.0.0.1:8000/ >/dev/null && curl -fsS http://127.0.0.1:8787/health >/dev/null; then ready=1; break; fi
  sleep 1
done
(( ready == 1 )) || { echo "Local servers did not start" >&2; exit 1; }
PAGES_TEST_URL=http://127.0.0.1:8000 node frontend-migration/test-delivery.mjs
# Install Playwright browsers/dependencies separately once: npx playwright install --with-deps chromium webkit
node tests/temple-safari-startup.mjs
node tests/temple-ui-smoke.mjs
node tests/temple-mobile-controls.mjs
echo "Migration smoke tests passed for $(git rev-parse HEAD); full regressions and device validation remain required."
