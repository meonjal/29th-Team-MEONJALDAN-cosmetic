#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/../../.."
umask 077
source tools/scripts/deploy/backend-env.sh
SERVICE=${1:-user-api}
case "$SERVICE" in
  user-api) port=8081 ;;
  admin-api) port=8082 ;;
  *) exit 64 ;;
esac
config=${2:-$HOME/.config/cosmetic-onprem/$SERVICE.env}
app_env=$(mktemp)
trap 'rm -f "$app_env"' EXIT
if [[ -f "$config" ]]; then
  prepare_backend_env "$config" "$app_env" || { echo 'Invalid backend env file' >&2; exit 1; }
else
  [[ $# -lt 2 ]] || exit 1
  COSMETIC_DB_PASSWORD=$(cat "${COSMETIC_PG_SERVICE_PASSWORD_FILE:-$HOME/.config/cosmetic-onprem/postgres-service-password}")
  : "${COSMETIC_DB_PASSWORD:?}"
  export COSMETIC_DB_PASSWORD
fi
compose=(docker --context desktop-linux compose -f infra/compose.yaml)
revision=$(git rev-parse HEAD)
"${compose[@]}" build --build-arg "BUILD_REVISION=$revision" "$SERVICE"
image=$("${compose[@]}" config --images "$SERVICE")
migrate_backend "$image" "${COSMETIC_PG_PASSWORD_FILE:-$HOME/.config/cosmetic-onprem/postgres-password}" docker --context desktop-linux
"${compose[@]}" up -d --force-recreate --no-deps --wait "$SERVICE"
curl -fsS --retry 6 --retry-all-errors --retry-delay 2 --max-time 10 "http://127.0.0.1:$port/health/readiness" |
  jq -e '.status == "ok"'
[[ $("${compose[@]}" exec -T "$SERVICE" printenv BUILD_REVISION) == "$revision" ]]
