#!/usr/bin/env bash
set -euo pipefail
scratch=$(mktemp -d)
trap 'rm -rf -- "$scratch"' EXIT
export GITHUB_REPOSITORY=meonjal/29th-Team-MEONJALDAN-cosmetic
export CI_RUN_ID=123 GITHUB_OUTPUT="$scratch/output"
export PREFIX="ghcr.io/${GITHUB_REPOSITORY,,}"
export DIGEST
DIGEST=$(printf '%064d' 1)
gh() {
  case "$1 $2" in
    'api '*/workflows/backend-ci.yml) echo 42 ;;
    'api '*/commits/main) echo "${LATEST_SHA:-abc}" ;;
    'api '*/runs/123)
      local workflow_id=42
      jq -n --arg repo "${HEAD_REPO:-$GITHUB_REPOSITORY}" --arg branch "$BRANCH" \
        --arg event "${EVENT:-workflow_dispatch}" --arg conclusion "${CONCLUSION:-success}" \
        --argjson workflow_id "${WORKFLOW_ID:-$workflow_id}" \
        '{workflow_id:$workflow_id,head_repository:{full_name:$repo},head_branch:$branch,event:$event,conclusion:$conclusion,run_attempt:1,head_sha:"abc"}' ;;
    'run download')
      local service=${!#}
      service=${service##*/}
      [[ "$*" == *"--name deployment-image-$service-1 "* ]] || exit 1
      [[ "$service" != "${MISSING:-}" ]] || exit 1
      mkdir -p "${!#}"
      jq -n --arg service "$service" --arg image "$PREFIX-${OVERRIDE:-$service}@sha256:$DIGEST" \
        '{sha:"abc",images:{($service):$image}}' > "${!#}/images.json" ;;
    *) exit 1 ;;
  esac
}
export -f gh
resolve=tools/scripts/deploy/resolve-deployment-images.sh
for target in user-api admin-api all; do
  : > "$GITHUB_OUTPUT"
  BRANCH=main TARGET="$target" bash "$resolve"
  jq -e --arg target "$target" --arg prefix "$PREFIX" --arg digest "$DIGEST" '
    (map(.service) | sort) == (if $target == "all" then ["admin-api","user-api"] else [$target] end)
    and all(.[]; .image == ($prefix + "-" + .service + "@sha256:" + $digest))
  ' <<<"$(cut -d= -f2- "$GITHUB_OUTPUT")"
done
if BRANCH=feature TARGET=user-api bash "$resolve"; then exit 1; fi
if BRANCH=main TARGET=user-api OVERRIDE=admin-api bash "$resolve"; then exit 1; fi
if BRANCH=main TARGET=all MISSING=admin-api bash "$resolve"; then exit 1; fi

# Automatic main CI publishes both APIs in the same successful push run.
: > "$GITHUB_OUTPUT"
BRANCH=main EVENT=push AUTOMATIC_DEPLOY=true TARGET=all bash "$resolve"
jq -e 'length == 2' <<<"$(cut -d= -f2- "$GITHUB_OUTPUT")"
: > "$GITHUB_OUTPUT"
BRANCH=main EVENT=push AUTOMATIC_DEPLOY=true LATEST_SHA=newer TARGET=all bash "$resolve"
[[ "$(cat "$GITHUB_OUTPUT")" == 'images=[]' ]]
if BRANCH=main EVENT=push CONCLUSION=failure TARGET=all bash "$resolve"; then exit 1; fi
if BRANCH=main EVENT=push HEAD_REPO=someone/fork TARGET=all bash "$resolve"; then exit 1; fi
if BRANCH=main EVENT=pull_request TARGET=all bash "$resolve"; then exit 1; fi
if BRANCH=main EVENT=push WORKFLOW_ID=43 TARGET=all bash "$resolve"; then exit 1; fi
if BRANCH=main EVENT=workflow_dispatch WORKFLOW_ID=43 TARGET=all bash "$resolve"; then exit 1; fi
if BRANCH=main AUTOMATIC_DEPLOY=true TARGET=all bash "$resolve"; then exit 1; fi
echo 'Manual and automatic deployment provenance, failure, fork, event and stale-run checks passed.'
