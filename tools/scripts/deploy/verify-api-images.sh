#!/usr/bin/env bash
set -euo pipefail
source tools/scripts/deploy/backend-env.sh
case "$TARGET" in
  all) services=(admin-api user-api) ;;
  user-api|admin-api) services=("$TARGET") ;;
  *) exit 64 ;;
esac
COSMETIC_DB_PASSWORD=$(cat "$RUNNER_TEMP/service-password")
export COSMETIC_DB_PASSWORD
# The unprivileged node user must be able to read the copied bundle.
umask 022
export ADMIN_API_ENV_FILE="$RUNNER_TEMP/admin-ci.env"
: > "$ADMIN_API_ENV_FILE"
mkdir -p verified-dist
for service in "${services[@]}"; do
  (cd apps && pnpm nx run "backend:build-$service")
  cp -R "apps/backend/dist/$service" verified-dist/
  image=$(docker compose -f infra/compose.yaml config --images "$service")
  docker buildx build --file apps/backend/Dockerfile --load --target backend --tag "$image" \
    --build-context "backend-dist=./verified-dist/$service" \
    --build-arg "API_TARGET=$service" --build-arg "BUILD_REVISION=$GITHUB_SHA" .
  if [[ "$service" == user-api ]]; then
    docker run --rm "$image" ffmpeg -version >/dev/null
    docker run --rm "$image" ffprobe -version >/dev/null
  fi
  docker run --rm "$image" node -e "
    require('node:fs').accessSync('apps/backend/dist/main.js', require('node:fs').constants.R_OK)
    const packages = require('node:fs').readdirSync('node_modules/.pnpm')
    const unexpected = packages.filter(name => /^(nx|expo|next|react-native|@playwright\+test)@/.test(name))
    if (unexpected.length) throw Error('Unexpected runtime packages: ' + unexpected)
  "
  migrate_backend "$image" "$RUNNER_TEMP/migration-password" docker
  migrate_backend "$image" "$RUNNER_TEMP/migration-password" docker | grep -Fx 'Database migrations applied: 0'
  docker compose -f infra/compose.yaml up -d --no-build --no-deps --wait "$service"
  port=8081
  if [[ "$service" == admin-api ]]; then port=8082; fi
  url="http://127.0.0.1:$port/api"
  curl -fsS --max-time 10 -D "$RUNNER_TEMP/headers" "http://127.0.0.1:$port/health/readiness" |
    jq -e '.status == "ok"'
  [[ $(docker compose -f infra/compose.yaml exec -T "$service" printenv BUILD_REVISION) == "$GITHUB_SHA" ]]
  grep -Ei "^X-Cosmetic-Revision: $GITHUB_SHA[[:space:]]*$" "$RUNNER_TEMP/headers"
  grep -i "^X-Cosmetic-Service: $service" "$RUNNER_TEMP/headers"
  if [[ "$service" == admin-api ]]; then
    [[ $(curl -sS -o /dev/null -w '%{http_code}' "$url/brands") == 404 ]]
    # Keep session data private without changing the build output permissions.
    cookie=$(mktemp "$RUNNER_TEMP/admin.cookies.XXXXXXXX")
    # curl accepts Secure cookies over HTTP on localhost for loopback tests.
    url="http://localhost:$port/api"
    trap 'rm -f "$cookie"' EXIT
    csrf='X-CSRF-Protection: 1'
    temporary=$(docker compose -f infra/compose.yaml exec -T admin-api node apps/backend/dist/main.js admin:create ci_operator CI)
    password=$(openssl rand -hex 24)
    login() {
      printf '{"loginId":"ci_operator","password":"%s"}' "$1" |
        curl -fsS --max-time 10 -c "$cookie" -H "$csrf" --json @- "$url/auth/login" >/dev/null
    }
    login "$temporary"
    printf '{"currentPassword":"%s","newPassword":"%s"}' "$temporary" "$password" |
      curl -fsS --max-time 10 -X PATCH -b "$cookie" -H "$csrf" --json @- "$url/auth/password"
    login "$password"
    unset temporary password
    id=$(curl -fsS --max-time 10 -b "$cookie" -H "$csrf" \
      --json '{"name":"CI Brand"}' "$url/brands" | jq -er '.data.id')
  else
    [[ $(curl -sS -o /dev/null -w '%{http_code}' --json '{}' "$url/brands") == 404 ]]
    curl -fsS --max-time 10 "$url/brands?query=CI%20Brand" |
      jq -e --arg id "${id:-}" '(.data | type == "array") and ($id == "" or any(.data[]; .id == $id and .name == "CI Brand"))'
  fi
done
