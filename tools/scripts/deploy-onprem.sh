#!/usr/bin/env bash
set -euo pipefail

export PATH="$PATH:/opt/homebrew/bin:/usr/local/bin"

: "${COSMETIC_DEPLOY_DIR:?Set the existing Compose project directory}"
: "${COSMETIC_PUBLIC_URL:?Set the public HTTPS URL}"
: "${GHCR_TOKEN:?GHCR authentication is required}"
: "${IMAGE:?An image digest is required}"

case "$SERVICE" in
  user) image_variable=COSMETIC_USER_IMAGE ;;
  backend) image_variable=COSMETIC_BACKEND_IMAGE ;;
  *) printf 'Unsupported service: %s\n' "$SERVICE" >&2; exit 1 ;;
esac

[[ "$COSMETIC_DEPLOY_DIR" == /* ]]
[[ "$COSMETIC_PUBLIC_URL" == https://* ]]

unset DOCKER_HOST DOCKER_CONTEXT
docker_desktop=(docker --context desktop-linux)
compose=("${docker_desktop[@]}" compose
  --project-directory "$COSMETIC_DEPLOY_DIR"
  --file "$COSMETIC_DEPLOY_DIR/compose.yaml"
  --file "$GITHUB_WORKSPACE/infra/compose.deploy.yaml")

previous_container=$("${compose[@]}" ps --quiet "$SERVICE")
if [[ -z "$previous_container" ]]; then
  printf 'Start the existing Compose service before deploying: %s\n' "$SERVICE" >&2
  exit 1
fi
previous_image=$("${docker_desktop[@]}" inspect --format '{{.Config.Image}}' "$previous_container")
"${docker_desktop[@]}" image inspect "$previous_image" > /dev/null

docker_host=$("${docker_desktop[@]}" context inspect desktop-linux --format '{{.Endpoints.docker.Host}}')
auth_directory=$(mktemp -d "${RUNNER_TEMP:-/tmp}/cosmetic-ghcr.XXXXXX")
trap 'rm -rf -- "$auth_directory"' EXIT
printf '{"auths":{"ghcr.io":{}}}\n' > "$auth_directory/config.json"
pull_docker=(docker --config "$auth_directory" --host "$docker_host")
printf '%s' "$GHCR_TOKEN" | "${pull_docker[@]}" login ghcr.io --username "$GITHUB_ACTOR" --password-stdin
unset GHCR_TOKEN
"${pull_docker[@]}" pull "$IMAGE"

start_image() {
  env "$image_variable=$1" "${compose[@]}" up -d --no-deps --no-build \
    --pull never --wait --wait-timeout 90 "$SERVICE"
}

verify_public_routes() {
  local base_url=${COSMETIC_PUBLIC_URL%/}
  local request=(curl --fail --silent --show-error --max-time 10
    --retry 5 --retry-all-errors --retry-delay 3)
  local health

  "${request[@]}" --output /dev/null "$base_url/" || return 1
  health=$("${request[@]}" "$base_url/api/health") || return 1
  jq -e '.status == "ok"' <<< "$health" > /dev/null
}

if start_image "$IMAGE" && verify_public_routes; then
  printf 'Deployed `%s` as `%s` and verified `/` and `/api/health`.\n' "$SERVICE" "$IMAGE" \
    >> "$GITHUB_STEP_SUMMARY"
  exit 0
fi

printf 'Deployment failed verification. Restoring %s.\n' "$previous_image" >&2
if start_image "$previous_image" && verify_public_routes; then
  printf 'Previous image restored and public routes verified.\n' >&2
else
  printf 'Could not verify the previous image after rollback. Check Docker Desktop.\n' >&2
fi
exit 1
