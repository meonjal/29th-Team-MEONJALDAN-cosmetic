#!/usr/bin/env bash
set -euo pipefail
umask 077
export PATH="$PATH:/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin"

state_dir=$(cd -- "$(dirname -- "$0")" && pwd -P)
repo=$(cat "$state_dir/repository")
COSMETIC_DEPLOY_DIR=$(cat "$state_dir/project-directory")
COSMETIC_PUBLIC_URL=$(cat "$state_dir/public-url")
GITHUB_ACTOR=$(cat "$state_dir/ghcr-username")
GH_TOKEN=$(cat "$state_dir/deployments-token")
export COSMETIC_DEPLOY_DIR COSMETIC_PUBLIC_URL GITHUB_ACTOR GH_TOKEN
export GITHUB_WORKSPACE="$COSMETIC_DEPLOY_DIR"
export GH_PROMPT_DISABLED=1

namespace="ghcr.io/$(printf '%s' "$repo" | tr '[:upper:]' '[:lower:]')-"
endpoint="repos/$repo/deployments"
pending=$(gh api "$endpoint?environment=cosmetic-onprem&task=deploy%3Acosmetic-onprem&per_page=10" | jq -c '
  reverse[] | select(.creator.login == "github-actions[bot]" and (.payload | type) == "object")
  | select(.payload.version == 1)
  | select((.created_at | fromdateiso8601) > (now - 1800))
')

validate_deployment() {
  local record=$1 run workflow workflow_id sha attempt
  run=$(jq -er '.payload.run | select(type == "number")' <<< "$record") || return 1
  attempt=$(jq -er '.payload.attempt | select(type == "number")' <<< "$record") || return 1
  sha=$(jq -er '.sha' <<< "$record") || return 1

  local services
  services=$(jq -ec '[.payload.images[].service]' <<< "$record") || return 1
  case "$services" in
    '["user"]'|'["admin"]'|'["user","admin"]') workflow=frontend-cd.yml ;;
    '["backend"]') workflow=backend-cd.yml ;;
    *) return 1 ;;
  esac

  jq -e --arg namespace "$namespace" '
    all(.payload.images[]; .service as $service
      | (.image | split("@sha256:")) as $parts
      | ($parts | length) == 2 and $parts[0] == ($namespace + $service)
        and ($parts[1] | test("^[0-9a-f]{64}$")))
  ' <<< "$record" > /dev/null || return 1

  workflow_id=$(gh api "repos/$repo/actions/workflows/$workflow" --jq '.id') || return 1
  gh api "repos/$repo/actions/runs/$run" | jq -e \
    --arg repo "$repo" --arg sha "$sha" --argjson attempt "$attempt" --argjson workflow "$workflow_id" '
      .head_repository.full_name == $repo and .head_branch == "main" and .head_sha == $sha
      and .event == "workflow_dispatch" and .status == "in_progress"
      and .run_attempt == $attempt and .workflow_id == $workflow
    ' > /dev/null
}

report_status() {
  gh api --method POST "$endpoint/$id/statuses" \
    -f state="$1" -f description="$2" -f log_url="$log_url" \
    -f environment_url="$COSMETIC_PUBLIC_URL" -F auto_inactive=false > /dev/null
}

while IFS= read -r record; do
  [[ -n "$record" ]] || continue
  id=$(jq -er '.id | select(type == "number")' <<< "$record")
  state=$(gh api "$endpoint/$id/statuses?per_page=1" --jq '.[0].state')
  [[ "$state" == queued ]] || continue
  if ! validate_deployment "$record"; then
    printf 'Skipping unverified or inactive request %s\n' "$id" >&2
    continue
  fi

  docker --context desktop-linux info --format '{{.ServerVersion}}' > /dev/null
  export GITHUB_STEP_SUMMARY="$state_dir/deployments.log"
  GHCR_TOKEN=$(cat "$state_dir/ghcr-token")
  export GHCR_TOKEN
  run_id=$(jq -er '.payload.run' <<< "$record")
  log_url="https://github.com/$repo/actions/runs/$run_id"
  report_status in_progress 'Docker Desktop on the Mac is deploying the selected images'

  deployed=true
  release=$(jq -er '.payload.images[] | [.service, .image] | @tsv' <<< "$record")
  while IFS=$'\t' read -r service image; do
    if ! SERVICE="$service" IMAGE="$image" bash "$state_dir/deploy-onprem.sh"; then
      deployed=false
      break
    fi
  done <<< "$release"

  if [[ "$deployed" == true ]]; then
    report_status success 'Selected services are running and health checks passed'
  else
    report_status failure 'Docker deployment or health verification failed on the Mac'
  fi
  break
done <<< "$pending"
