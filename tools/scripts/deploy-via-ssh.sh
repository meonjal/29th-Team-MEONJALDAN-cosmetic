#!/usr/bin/env bash
set -euo pipefail
umask 077
[[ "$DEPLOY_HOST" =~ ^[a-zA-Z0-9_][a-zA-Z0-9._-]*@[a-zA-Z0-9][a-zA-Z0-9.-]*$ ]]
: "${SSH_KEY:?}" "${KNOWN_HOSTS:?}" "${GHCR_TOKEN:?}"
[[ "${BACKEND_ENV:-}" =~ ^[A-Za-z0-9+/]+={0,2}$ ]] || { echo 'Invalid or missing BACKEND_ENV' >&2; exit 1; }
scratch=$(mktemp -d)
trap 'rm -rf -- "$scratch"' EXIT
printf '%s\n' "$SSH_KEY" > "$scratch/key"
printf '%s\n' "$KNOWN_HOSTS" > "$scratch/known_hosts"
unset SSH_KEY
options=(-i "$scratch/key" -o IdentitiesOnly=yes -o BatchMode=yes -o ConnectTimeout=15 -o StrictHostKeyChecking=yes -o "UserKnownHostsFile=$scratch/known_hosts")
# Run one noninteractive shell. All temporary files live only for this deployment.
{
  echo 'set -euo pipefail'
  echo 'umask 077'
  echo 'export GITHUB_WORKSPACE=$(mktemp -d)'
  echo 'trap '\''rm -rf -- "$GITHUB_WORKSPACE"'\'' EXIT'
  echo 'cd "$GITHUB_WORKSPACE"; mkdir infra'
  echo 'export COSMETIC_DEPLOY_DIR="$GITHUB_WORKSPACE" GITHUB_STEP_SUMMARY=/dev/stdout SERVICE=backend'
  for name in IMAGE COSMETIC_PUBLIC_URL GHCR_TOKEN GITHUB_ACTOR; do
    printf 'export %s=%q\n' "$name" "${!name}"
  done
  for file in compose.yaml infra/compose.deploy.yaml; do
    printf "cat > %s <<'COMPOSE_EOF'\n" "$file"
    cat "$file"
    echo COMPOSE_EOF
  done
  printf "printf '%%s' '%s' | /usr/bin/base64 -D > backend.env\n" "$BACKEND_ENV"
  cat tools/scripts/backend-env.sh
  echo '('
  cat tools/scripts/deploy-onprem.sh
  echo ')'
} | ssh "${options[@]}" "$DEPLOY_HOST" 'bash -s'
