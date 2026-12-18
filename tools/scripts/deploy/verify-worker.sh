#!/usr/bin/env bash
# Probe production before a Vercel build or after automatic Mac deployment.
set -euo pipefail
project=${1:?Choose user or admin}
origin=${2:?Supply an HTTPS API origin}
[[ "$origin" =~ ^https://[a-z0-9-]+(\.[a-z0-9-]+)+$ ]] || exit 64
revision=${3:-}
if (( $# >= 3 )); then
  [[ "$revision" =~ ^[a-f0-9]{40}$ ]] || exit 64
fi
case "$project" in
  user) allowed=/api/brands; expected=200; denied=/api/auth/me ;;
  admin) allowed=/api/auth/me; expected=401; denied=/api/brands ;;
  *) exit 64 ;;
esac
headers=$(mktemp)
trap 'rm -f "$headers"' EXIT
probe() {
  local code
  code=$(curl -sS --max-time 15 --retry 2 -D "$headers" -o /dev/null -w '%{http_code}' "$origin$1")
  printf '%s %s %s\n' "$project" "$1" "$code"
  [[ "$code" == "$2" ]]
}
routes=(/health/liveness /health/readiness "$allowed")
if [[ -n "$revision" ]]; then
  routes+=(/docs /docs/ /docs/swagger-ui.css /docs/swagger-ui-init.js
    /docs/swagger-ui-bundle.js /docs/swagger-ui-standalone-preset.js /docs-json /docs-yaml)
elif [[ "$project" == admin ]]; then
  routes+=(/docs /docs/swagger-ui.css /docs/swagger-ui-init.js /docs-json)
fi
for route in "${routes[@]}"; do
  status=200
  if [[ "$route" == "$allowed" ]]; then status=$expected; fi
  probe "$route" "$status"
  grep -Eiq "^x-cosmetic-service: $project-api[[:space:]]*$" "$headers"
  if [[ -n "$revision" && "$route" == /health/readiness ]]; then
    grep -Ei "^x-cosmetic-revision: $revision[[:space:]]*$" "$headers"
  fi
done
probe "$denied" 404
if grep -qi '^x-cosmetic-service:' "$headers"; then
  echo 'Cross-service request reached an origin' >&2
  exit 1
fi

if [[ -n "$revision" ]]; then
  node tools/scripts/deploy/verify-swagger.mjs "$project" "$origin"
fi
