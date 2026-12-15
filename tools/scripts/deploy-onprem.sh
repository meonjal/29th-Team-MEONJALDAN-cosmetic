#!/usr/bin/env bash
set -euo pipefail

export PATH="$PATH:/opt/homebrew/bin:/usr/local/bin"

: "${COSMETIC_DEPLOY_DIR:?Set the existing Compose project directory}"
: "${COSMETIC_PUBLIC_URL:?Set the public HTTPS URL}"
: "${GHCR_TOKEN:?GHCR authentication is required}"
: "${IMAGE:?An image digest is required}"

[[ "$SERVICE" == backend ]]

[[ "$COSMETIC_DEPLOY_DIR" == /* ]]
[[ "$COSMETIC_PUBLIC_URL" == https://* ]]

state_dir="$HOME/.config/cosmetic-onprem"
mkdir -p "$state_dir"
active_env="$state_dir/backend.env"
candidate="$GITHUB_WORKSPACE/backend.env"
prepare_backend_env "$candidate" "$GITHUB_WORKSPACE/app.env" || {
  echo 'Invalid BACKEND_ENV. Check the PostgreSQL settings.' >&2
  exit 1
}
unset DOCKER_HOST DOCKER_CONTEXT
docker_desktop=(docker --context desktop-linux)
compose=("${docker_desktop[@]}" compose
  --project-directory "$COSMETIC_DEPLOY_DIR"
  --file "$GITHUB_WORKSPACE/compose.yaml"
  --file "$GITHUB_WORKSPACE/infra/compose.deploy.yaml")

previous_container=$("${compose[@]}" ps --all --quiet "$SERVICE")
if [[ -n "$previous_container" ]]; then
  previous_id=$("${docker_desktop[@]}" inspect --format '{{.Image}}' "$previous_container")
  previous_image=cosmetic-onprem-backend-rollback:previous
  "${docker_desktop[@]}" image tag "$previous_id" "$previous_image"
else
  printf 'Start the existing Compose service before deploying: %s\n' "$SERVICE" >&2
  exit 1
fi

docker_host=$("${docker_desktop[@]}" context inspect desktop-linux --format '{{.Endpoints.docker.Host}}')
auth_directory=$(mktemp -d "${RUNNER_TEMP:-/tmp}/cosmetic-ghcr.XXXXXX")
pending=$(mktemp "$state_dir/backend.env.XXXXXX")
trap 'rm -rf -- "$auth_directory" "$pending"' EXIT
cp "$candidate" "$pending"
chmod 600 "$pending"
printf '{"auths":{"ghcr.io":{}}}\n' > "$auth_directory/config.json"
pull_docker=(docker --config "$auth_directory" --host "$docker_host")
printf '%s' "$GHCR_TOKEN" | "${pull_docker[@]}" login ghcr.io --username "$GITHUB_ACTOR" --password-stdin
unset GHCR_TOKEN
"${pull_docker[@]}" pull "$IMAGE"

if ! migrate_backend "$IMAGE" "$state_dir/postgres-password" "${docker_desktop[@]}"; then
  echo 'Database migration failed. Existing backend was not replaced.' >&2
  exit 1
fi

start_image() {
  COSMETIC_BACKEND_IMAGE="$1" "${compose[@]}" up -d --force-recreate --no-deps --no-build \
    --pull never --wait --wait-timeout 90 "$SERVICE"
}

verify_deployment() {
  local base_url=${COSMETIC_PUBLIC_URL%/}
  local request=(curl --fail --silent --show-error --max-time 10
    --retry 5 --retry-all-errors --retry-delay 3)
  local health

  health=$("${request[@]}" "$base_url/api/$1") || return 1
  jq -e '.status == "ok"' <<< "$health" > /dev/null
}

if start_image "$IMAGE" && verify_deployment ready && mv -f "$pending" "$active_env"; then
  printf -v summary 'Deployed `%s` as `%s` and verified the public API health check.' "$SERVICE" "$IMAGE"
  if [[ -n "${GITHUB_STEP_SUMMARY:-}" ]]; then
    printf '%s\n' "$summary" >> "$GITHUB_STEP_SUMMARY"
  else
    printf '%s\n' "$summary"
  fi
  exit 0
fi

printf 'Database changes remain applied. Deployment failed verification. Restoring %s.\n' "$previous_image" >&2
if [[ -s "$active_env" ]]; then
  prepare_backend_env "$active_env" "$GITHUB_WORKSPACE/app.env"
else
  # First migration from the local-password deployment.
  COSMETIC_DB_PASSWORD=$(cat "$state_dir/postgres-service-password")
  : > "$BACKEND_ENV_FILE"
fi
if start_image "$previous_image" && verify_deployment ready; then
  printf 'Previous image restored and routes verified.\n' >&2
else
  printf 'Could not verify the previous image after rollback. Check Docker Desktop.\n' >&2
fi
exit 1
