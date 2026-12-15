#!/usr/bin/env bash
set -euo pipefail
source tools/scripts/backend-env.sh
case "$TARGET" in
  all) services=(admin-api user-api) ;;
  user-api|admin-api) services=("$TARGET") ;;
  *) exit 64 ;;
esac
COSMETIC_DB_PASSWORD=$(cat "$RUNNER_TEMP/service-password")
export COSMETIC_DB_PASSWORD
admin_key=$(openssl rand -hex 32)
export ADMIN_API_ENV_FILE="$RUNNER_TEMP/admin-ci.env"
printf 'ADMIN_API_KEY=%s\n' "$admin_key" > "$ADMIN_API_ENV_FILE"
mkdir -p verified-dist
for service in "${services[@]}"; do
  pnpm nx run "backend:build-$service"
  cp -R "apps/backend/dist/$service" verified-dist/
  image=$(docker compose config --images "$service")
  docker buildx build --load --target backend --tag "$image" \
    --build-context "backend-dist=./verified-dist/$service" \
    --build-arg "BUILD_REVISION=$GITHUB_SHA" .
  docker run --rm "$image" node -e "
    const packages = require('node:fs').readdirSync('node_modules/.pnpm')
    const unexpected = packages.filter(name => /^(nx|expo|next|react-native|@playwright\+test)@/.test(name))
    if (unexpected.length) throw Error('Unexpected runtime packages: ' + unexpected)
  "
  migrate_backend "$image" "$RUNNER_TEMP/migration-password" docker
  migrate_backend "$image" "$RUNNER_TEMP/migration-password" docker | grep -Fx 'Database migrations applied: 0'
  docker compose up -d --no-build --no-deps --wait "$service"
  port=8081
  if [[ "$service" == admin-api ]]; then port=8082; fi
  url="http://127.0.0.1:$port/api"
  curl -fsS --max-time 10 -D "$RUNNER_TEMP/headers" "$url/test" |
    jq -e --arg revision "$GITHUB_SHA" 'select(.status == "ok" and .revision == $revision)'
  grep -i "^X-Cosmetic-Service: $service" "$RUNNER_TEMP/headers"
  if [[ "$service" == admin-api ]]; then
    [[ $(curl -sS -o /dev/null -w '%{http_code}' "$url/brands") == 404 ]]
    id=$(curl -fsS --max-time 10 -H "X-Admin-Api-Key: $admin_key" \
      --json '{"name":"CI Brand"}' "$url/admin/brands" | jq -er '.data.id')
  else
    [[ $(curl -sS -o /dev/null -w '%{http_code}' --json '{}' "$url/admin/brands") == 404 ]]
    curl -fsS --max-time 10 "$url/brands?query=CI%20Brand" |
      jq -e --arg id "${id:-}" '(.data | type == "array") and ($id == "" or any(.data[]; .id == $id and .name == "CI Brand"))'
  fi
done
