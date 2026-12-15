#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/../.."
umask 077
source tools/scripts/backend-env.sh
config=${1:-$HOME/.config/cosmetic-onprem/backend.env}
app_env=$(mktemp)
trap 'rm -f "$app_env"' EXIT
if [[ -f "$config" ]]; then
  prepare_backend_env "$config" "$app_env" || { echo 'Invalid backend env file' >&2; exit 1; }
else
  [[ $# == 0 ]] || exit 1
  COSMETIC_DB_PASSWORD=$(cat "${COSMETIC_PG_SERVICE_PASSWORD_FILE:-$HOME/.config/cosmetic-onprem/postgres-service-password}")
  : "${COSMETIC_DB_PASSWORD:?}"
  export COSMETIC_DB_PASSWORD BACKEND_ENV_FILE="$app_env"
fi
compose=(docker --context desktop-linux compose)
revision=$(git rev-parse HEAD)
"${compose[@]}" build --build-arg "BUILD_REVISION=$revision" backend
image=$("${compose[@]}" config --images backend)
migrate_backend "$image" "${COSMETIC_PG_PASSWORD_FILE:-$HOME/.config/cosmetic-onprem/postgres-password}" docker --context desktop-linux
"${compose[@]}" up -d --force-recreate --no-deps --wait backend
curl -fsS --retry 6 --retry-all-errors --retry-delay 2 --max-time 10 http://127.0.0.1:8080/api/ready
curl -fsS --retry 6 --retry-all-errors --retry-delay 3 --max-time 10 https://cosmetic-onprem.meonjaldan.workers.dev/api/test |
  jq -e --arg revision "$revision" 'select(.status == "ok" and .revision == $revision)'
