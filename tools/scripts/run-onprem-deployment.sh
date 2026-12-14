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
id=${1:?Deployment ID required}
run_id=${2:?Workflow run ID required}
attempt_id=${3:?Workflow attempt required}
workflow_file=${4:?Workflow file required}
workflow_sha=${5:?Workflow SHA required}
[[ "$id" =~ ^[0-9]+$ && "$run_id" =~ ^[0-9]+$ && "$attempt_id" =~ ^[0-9]+$ ]]
[[ "$workflow_sha" =~ ^[a-f0-9]{40}$ ]]
log_url="https://github.com/$repo/actions/runs/$run_id"

validate_deployment() {
  local record=$1 run workflow workflow_id sha attempt
  run=$(jq -er '.payload.run | select(type == "number")' <<< "$record") || return 1
  attempt=$(jq -er '.payload.attempt | select(type == "number")' <<< "$record") || return 1
  sha=$(jq -er '.sha' <<< "$record") || return 1

  [[ "$run" == "$run_id" && "$attempt" == "$attempt_id" && "$sha" == "$workflow_sha" ]] || return 1

  local services
  services=$(jq -ec '[.payload.images[].service]' <<< "$record") || return 1
  case "$services" in
    '["user"]'|'["admin"]'|'["user","admin"]') workflow=frontend-cd.yml ;;
    '["backend"]') workflow=backend-cd.yml ;;
    *) return 1 ;;
  esac

  [[ "$workflow" == "$workflow_file" ]] || return 1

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

record=$(gh api "$endpoint/$id")
jq -e --arg sha "$workflow_sha" '
  .creator.login == "github-actions[bot]" and .environment == "cosmetic-onprem"
  and .task == "deploy:cosmetic-onprem" and .sha == $sha and .payload.version == 1
  and ((.created_at | fromdateiso8601) > (now - 1800))
' <<< "$record" > /dev/null
state=$(gh api "$endpoint/$id/statuses?per_page=1" --jq '.[0].state')
[[ "$state" == queued ]] || exit 0
validate_deployment "$record"
report_status in_progress 'Docker Desktop on the Mac is deploying the selected images'

export GITHUB_STEP_SUMMARY="$state_dir/deployments.log"
GHCR_TOKEN=$(cat "$state_dir/ghcr-token")
export GHCR_TOKEN
release=$(jq -er '.payload.images[] | [.service, .image] | @tsv' <<< "$record")

while IFS=$'\t' read -r service image; do
  if ! SERVICE="$service" IMAGE="$image" bash "$state_dir/deploy-onprem.sh"; then
    report_status failure 'Docker deployment or health verification failed on the Mac'
    exit 1
  fi
done <<< "$release"

report_status success 'Selected services are running and health checks passed'
