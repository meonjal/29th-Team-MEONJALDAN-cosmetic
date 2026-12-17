#!/usr/bin/env bash
# Validate the build and deployment plans without contacting the Docker daemon.
set -euo pipefail
unset USER_API_ENV_FILE ADMIN_API_ENV_FILE
compose=(docker compose -f infra/compose.yaml)
root=$(pwd -P)
plan=$("${compose[@]}" --profile '*' config --no-env-resolution --format json)
jq -e '.name == "cosmetic-onprem" and (.services | has("quick-tunnel") and has("managed-tunnel"))' <<< "$plan" >/dev/null
for service in user-api admin-api; do
  context=$(jq -er --arg s "$service" '.services[$s].build.context' <<< "$plan")
  [[ "$context" -ef "$root" ]]
  jq -e --arg s "$service" '
    .services[$s] |
    .build.dockerfile == "apps/backend/Dockerfile" and
    .build.target == "backend" and .build.args.API_TARGET == $s and
    .env_file[0].path == (.build.context + "/.env." + $s)
  ' <<< "$plan" >/dev/null
done
[[ -f apps/backend/Dockerfile && -f .dockerignore ]]
USER_API_IMAGE=test-user:local ADMIN_API_IMAGE=test-admin:local \
  "${compose[@]}" -f infra/compose.deploy.yaml config --no-env-resolution --format json |
  jq -e '.services | .["user-api"].image == "test-user:local" and
    .["admin-api"].image == "test-admin:local" and
    (.["user-api"].build == null and .["admin-api"].build == null)' >/dev/null
echo 'Compose source builds, environment paths and deployment overrides verified.'
