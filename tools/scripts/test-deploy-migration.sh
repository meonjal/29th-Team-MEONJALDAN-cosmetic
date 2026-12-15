#!/usr/bin/env bash
# Simulate a failed migration without touching Docker or a real database.
set -euo pipefail
source tools/scripts/backend-env.sh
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
( source tools/scripts/deploy-onprem.sh )
result=$?
set -e
[[ $result == 1 && -f "$scratch/migration-attempt" && ! -e "$scratch/unexpected-operation" ]]
[[ "$(cat "$state/user-api.env")" == old ]]
echo 'Migration failure preserved the active backend and environment.'
