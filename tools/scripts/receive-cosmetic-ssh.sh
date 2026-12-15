#!/bin/bash
# Installed locally with a fixed Compose definition. Never evaluate remote input.
set -euo pipefail
umask 077
export PATH=/usr/bin:/bin:/usr/sbin:/sbin:/opt/homebrew/bin:/usr/local/bin
case "${SSH_ORIGINAL_COMMAND:-}" in
  cosmetic-check-v1) echo cosmetic-receiver-v1; exit 0 ;;
  cosmetic-deploy-v1) ;;
  *) echo 'This key permits Cosmetic deployment only.' >&2; exit 64 ;;
esac

root=$(cd "$(dirname "$0")/../.." && pwd)
IFS= read -r IMAGE
IFS= read -r GITHUB_ACTOR
IFS= read -r GHCR_TOKEN
IFS= read -r encoded
[[ "$IMAGE" =~ ^ghcr\.io/meonjal/29th-team-meonjaldan-cosmetic-backend@sha256:[a-f0-9]{64}$ ]] || exit 65
[[ "$GITHUB_ACTOR" =~ ^[a-zA-Z0-9_-]+$ && -n "$GHCR_TOKEN" ]] || exit 65
[[ "$encoded" =~ ^[A-Za-z0-9+/]+={0,2}$ ]] || exit 65
exec </dev/null
GITHUB_WORKSPACE=$(mktemp -d)
trap 'rm -rf -- "$GITHUB_WORKSPACE"' EXIT
cd "$GITHUB_WORKSPACE"
mkdir infra
cp "$root/compose.yaml" .
cp "$root/infra/compose.deploy.yaml" infra/
if [[ "$(uname)" == Darwin ]]; then
  printf '%s' "$encoded" | /usr/bin/base64 -D > backend.env
else
  printf '%s' "$encoded" | /usr/bin/base64 --decode > backend.env
fi
unset encoded
COSMETIC_DEPLOY_DIR=$GITHUB_WORKSPACE
COSMETIC_PUBLIC_URL=https://cosmetic-onprem.meonjaldan.workers.dev
SERVICE=backend
source "$root/tools/scripts/backend-env.sh"
( source "$root/tools/scripts/deploy-onprem.sh" )
