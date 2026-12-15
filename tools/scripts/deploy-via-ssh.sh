#!/usr/bin/env bash
set -euo pipefail
umask 077
[[ "$DEPLOY_HOST" =~ ^[a-zA-Z0-9_][a-zA-Z0-9._-]*@[a-zA-Z0-9][a-zA-Z0-9.-]*$ ]]
: "${SSH_KEY:?}" "${KNOWN_HOSTS:?}" "${GHCR_TOKEN:?}"
[[ "${BACKEND_ENV:-}" =~ ^[A-Za-z0-9+/]+={0,2}$ ]] || { echo 'Invalid or missing BACKEND_ENV' >&2; exit 1; }
source "$(dirname "$0")/deployment-env.sh"
BACKEND_ENV=$(deployment_env | base64 -w0)
unset PRODUCT_STORAGE_ENV ADMIN_API_KEY
scratch=$(mktemp -d)
trap 'rm -rf -- "$scratch"' EXIT
printf '%s\n' "$SSH_KEY" > "$scratch/key"
printf '%s\n' "$KNOWN_HOSTS" > "$scratch/known_hosts"
unset SSH_KEY
options=(-i "$scratch/key" -o IdentitiesOnly=yes -o BatchMode=yes -o ConnectTimeout=15 -o StrictHostKeyChecking=yes -o "UserKnownHostsFile=$scratch/known_hosts")
# Fail closed if the key still opens a regular shell or belongs to another project.
[[ "$(ssh -n "${options[@]}" "$DEPLOY_HOST" cosmetic-check-v1)" == cosmetic-receiver-v1 ]] || {
  echo 'Cosmetic SSH receiver unavailable.' >&2
  exit 1
}
printf '%s\n' "$IMAGE" "$GITHUB_ACTOR" "$GHCR_TOKEN" "$BACKEND_ENV" |
  ssh -T "${options[@]}" "$DEPLOY_HOST" cosmetic-deploy-v1
