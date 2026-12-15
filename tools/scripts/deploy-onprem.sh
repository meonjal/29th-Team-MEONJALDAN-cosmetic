#!/usr/bin/env bash
set -euo pipefail

export PATH="$PATH:/opt/homebrew/bin:/usr/local/bin"

: "${COSMETIC_DEPLOY_DIR:?Set the existing Compose project directory}"
: "${GHCR_TOKEN:?GHCR authentication is required}"
: "${IMAGE:?An image digest is required}"

case "$SERVICE" in
  user-api) port=8081 ;;
  admin-api) port=8082 ;;
  *) exit 64 ;;
esac

[[ "$COSMETIC_DEPLOY_DIR" == /* ]]


state_dir="$HOME/.config/cosmetic-onprem"
mkdir -p "$state_dir"
active_env="$state_dir/$SERVICE.env"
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
  previous_image=cosmetic-onprem-$SERVICE-rollback:previous
  "${docker_desktop[@]}" image tag "$previous_id" "$previous_image"
else
  previous_image=''
fi

docker_host=$("${docker_desktop[@]}" context inspect desktop-linux --format '{{.Endpoints.docker.Host}}')
auth_directory=$(mktemp -d "${RUNNER_TEMP:-/tmp}/cosmetic-ghcr.XXXXXX")
pending=$(mktemp "$state_dir/$SERVICE.env.XXXXXX")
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
  case "$SERVICE" in
    user-api) export USER_API_IMAGE="$1" ;;
    admin-api) export ADMIN_API_IMAGE="$1" ;;
  esac
  "${compose[@]}" up -d --force-recreate --no-deps --no-build \
    --pull never --wait --wait-timeout 90 "$SERVICE"
}

verify_deployment() {
  local base_url="http://127.0.0.1:$port/api"
  local headers="$GITHUB_WORKSPACE/headers"
  curl -fsS --max-time 10 --retry 5 --retry-all-errors --retry-delay 3 \
    -D "$headers" "$base_url/ready" | jq -e '.status == "ok"' >/dev/null || return 1
  grep -iq "^X-Cosmetic-Service: $SERVICE" "$headers" || return 1
  curl -fsS --max-time 10 "$base_url/test" | jq -e '{status, revision} | select(.status == "ok")'
}

if start_image "$IMAGE" && verify_deployment && mv -f "$pending" "$active_env"; then
  printf -v summary 'Deployed `%s` as `%s` and verified the local API health check.' "$SERVICE" "$IMAGE"
  if [[ -n "${GITHUB_STEP_SUMMARY:-}" ]]; then
    printf '%s\n' "$summary" >> "$GITHUB_STEP_SUMMARY"
  else
    printf '%s\n' "$summary"
  fi
  exit 0
fi

if [[ -z "$previous_image" ]]; then
  "${compose[@]}" rm -sf "$SERVICE"
  exit 1
fi
printf 'Database changes remain applied. Restoring %s.\n' "$previous_image" >&2
prepare_backend_env "$active_env" "$GITHUB_WORKSPACE/app.env"
if start_image "$previous_image" && verify_deployment; then
  printf 'Previous image restored and routes verified.\n' >&2
else
  printf 'Could not verify the previous image after rollback. Check Docker Desktop.\n' >&2
fi
exit 1
