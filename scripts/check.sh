#!/bin/bash
# The checks that have to pass before a PR. Mirrors the `policy` job in
# .github/workflows/ci.yml and adds the offline RPC suite. Left to CI: the
# registry check (it fails whenever Pi releases), the GitHub mirror and
# unsupported-peer checks, and the exact Pi boundary matrix.
cd "$(dirname "${BASH_SOURCE[0]}")/.." || exit 1

export NODE_OPTIONS="--unhandled-rejections=strict"
export E2E_TELEMETRY_DISABLED=1

# Install only in a fresh clone or after the lockfile changed.
if [ ! -f node_modules/.package-lock.json ] || [ package-lock.json -nt node_modules/.package-lock.json ]; then
  npm ci --strict-peer-deps --no-audit --no-fund || { echo "FAILED: npm ci"; exit 1; }
fi

# Only failing checks print their output, so the cause stays visible in the
# short log tail that the Stop hook shows.
failed=()
check() {
  local name="$1" output
  shift
  if output="$("$@" 2>&1)"; then
    echo "ok: $name"
  else
    echo "FAILED: $name"
    printf '%s\n' "$output"
    failed+=("$name")
  fi
}

check "compatibility policy" node scripts/verify-compatibility.js policy
check "typecheck" npm run --silent typecheck
check "unit tests and coverage" npm run --silent test:coverage
check "extension loader" npm run --silent test:loader
check "Pi CLI" npm run --silent test:cli
check "offline RPC tests" npm run --silent test:e2e
check "package contents" node scripts/verify-compatibility.js pack

if [ "${#failed[@]}" -gt 0 ]; then
  echo
  echo "Failed checks:"
  printf -- '- %s\n' "${failed[@]}"
  exit 1
fi
echo
echo "All checks passed."
