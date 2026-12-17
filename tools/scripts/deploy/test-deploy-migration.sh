#!/usr/bin/env bash
# Simulate a failed migration without touching Docker or a real database.
set -euo pipefail
source tools/scripts/deploy/backend-env.sh
scratch=$(mktemp -d)
trap 'rm -rf "$scratch"' EXIT
export HOME="$scratch" RUNNER_TEMP="$scratch" GITHUB_WORKSPACE="$scratch"
export COSMETIC_DEPLOY_DIR="$scratch" COSMETIC_PUBLIC_URL=https://example.invalid
export GHCR_TOKEN=test GITHUB_ACTOR=test SERVICE=user-api IMAGE=test-image
state="$HOME/.config/cosmetic-onprem"
mkdir -p "$state"
echo old > "$state/user-api.env"
echo fake-admin-password > "$state/postgres-password"
printf '%s\n' PGHOST=postgres PGPORT=5432 PGDATABASE=cosmetic PGUSER=cosmetic_svc PGPASSWORD=fake-app-password > "$scratch/backend.env"

docker() {
  case " $* " in
    *" ps "*) echo previous-container ;;
    *" context inspect "*) echo unix:///test ;;
    *"Config.Healthcheck.Test"*) echo "${old_probe:-/api/health}" ;;
    *" up "*) echo "$COSMETIC_LIVENESS_PATH" >> "$scratch/probes" ;;
    *" exec "*) printf '%040d\n' 1 ;;
    *" inspect "*) echo previous-image ;;
    *" image tag "*|*" pull "*) return 0 ;;
    *" login "*) cat >/dev/null ;;
    *" run "*)
      [[ "$*" == *"test-image node tools/scripts/migrate-backend.mjs" ]] || return 2
      [[ "$(cat)" == fake-admin-password ]] || return 2
      touch "$scratch/migration-attempt"
      return 1 ;;
    *) touch "$scratch/unexpected-operation"; return 2 ;;
  esac
}

set +e
( source tools/scripts/deploy/deploy-onprem.sh )
result=$?
set -e
[[ $result == 1 && -f "$scratch/migration-attempt" && ! -e "$scratch/unexpected-operation" ]]
[[ "$(cat "$state/user-api.env")" == old ]]
echo 'Migration failure preserved the active backend and environment.'

# A failed readiness check must restore both legacy and Terminus images.
migrate_backend() { return 0; }
curl() {
  echo "${!#}" >> "$scratch/requests"
  [[ "$USER_API_IMAGE" == cosmetic-onprem-user-api-rollback:previous ]] || return 1
  echo "X-Cosmetic-Service: $SERVICE" > "$scratch/headers"
  echo '{"status":"ok"}'
}

cp "$scratch/backend.env" "$state/user-api.env"
for old_probe in /api/health /health/liveness; do
  old_ready=/health/readiness
  if [[ "$old_probe" == /api/health ]]; then old_ready=/api/ready; fi
  : > "$scratch/probes"
  : > "$scratch/requests"
  set +e
  ( source tools/scripts/deploy/deploy-onprem.sh ) > "$scratch/log" 2>&1
  result=$?
  set -e
  [[ $result == 1 && ! -e "$scratch/unexpected-operation" ]]
  grep -q 'Previous image restored' "$scratch/log"
  diff -u <(printf '%s\n' /health/liveness "$old_probe") "$scratch/probes"
  diff -u <(printf 'http://127.0.0.1:8081%s\n' /health/readiness "$old_ready") "$scratch/requests"
  echo "Rollback verified with $old_probe and $old_ready."
done
