#!/usr/bin/env bash
set -euo pipefail

[[ "$CI_RUN_ID" =~ ^[0-9]+$ ]]
workflow=backend-ci.yml

workflow_id=$(gh api "repos/$GITHUB_REPOSITORY/actions/workflows/$workflow" --jq '.id')
run=$(gh api "repos/$GITHUB_REPOSITORY/actions/runs/$CI_RUN_ID")
jq -e --arg repo "$GITHUB_REPOSITORY" --argjson workflow_id "$workflow_id" '
  .workflow_id == $workflow_id and
  .head_repository.full_name == $repo and
  .head_branch == "main" and
  (.event == "push" or .event == "workflow_dispatch") and
  .conclusion == "success"
' <<< "$run" > /dev/null

if [[ "${AUTOMATIC_DEPLOY:-false}" == true ]]; then
  [[ "$(jq -er '.event' <<< "$run")" == push ]] || exit 65
  latest_sha=$(gh api "repos/$GITHUB_REPOSITORY/commits/main" --jq '.sha')
  if [[ "$(jq -er '.head_sha' <<< "$run")" != "$latest_sha" ]]; then
    echo 'Skipping an older CI run; main has advanced.' >&2
    echo 'images=[]' >> "$GITHUB_OUTPUT"
    exit 0
  fi
fi

attempt=$(jq -er '.run_attempt' <<< "$run")
sha=$(jq -er '.head_sha' <<< "$run")
release_dir=$(mktemp -d "${RUNNER_TEMP:-/tmp}/cosmetic-release.XXXXXX")
trap 'rm -rf -- "$release_dir"' EXIT
case "$TARGET" in
  all) services=(admin-api user-api) ;;
  user-api|admin-api) services=("$TARGET") ;;
  *) exit 64 ;;
esac
images='[]'
for service in "${services[@]}"; do
  gh run download "$CI_RUN_ID" --repo "$GITHUB_REPOSITORY" \
    --name "deployment-image-$service-$attempt" --dir "$release_dir/$service"
  image=$(jq -er --arg service "$service" --arg sha "$sha" \
    'select(.sha == $sha) | .images[$service]' "$release_dir/$service/images.json")
  prefix="ghcr.io/${GITHUB_REPOSITORY,,}-$service@sha256:"
  [[ "$image" == "$prefix"* && "${image#"$prefix"}" =~ ^[a-f0-9]{64}$ ]]
  images=$(jq -c --arg service "$service" --arg image "$image" '. + [{service: $service, image: $image}]' <<< "$images")
done
printf 'images=%s\n' "$images" >> "$GITHUB_OUTPUT"
