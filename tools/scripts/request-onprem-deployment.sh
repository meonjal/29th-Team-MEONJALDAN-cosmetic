#!/usr/bin/env bash
set -euo pipefail

[[ "$GITHUB_REF" == refs/heads/main ]]
[[ "$COSMETIC_PUBLIC_URL" == https://* ]]
log_url="$GITHUB_SERVER_URL/$GITHUB_REPOSITORY/actions/runs/$GITHUB_RUN_ID"
endpoint="repos/$GITHUB_REPOSITORY/deployments"

request=$(jq -cn --arg ref "$GITHUB_SHA" --argjson run "$GITHUB_RUN_ID" \
  --argjson attempt "$GITHUB_RUN_ATTEMPT" --argjson images "$IMAGES" '
    {ref: $ref, environment: "cosmetic-onprem", task: "deploy:cosmetic-onprem",
     auto_merge: false, required_contexts: [], production_environment: true,
     payload: {version: 1, run: $run, attempt: $attempt, images: $images}}
  ')
id=$(gh api --method POST "$endpoint" --input - --jq '.id' <<< "$request")
[[ "$id" =~ ^[0-9]+$ ]]

report_status() {
  gh api --method POST "$endpoint/$id/statuses" \
    -f state="$1" -f description="$2" -f log_url="$log_url" \
    -f environment_url="$COSMETIC_PUBLIC_URL" -F auto_inactive=false > /dev/null
}

report_status queued 'Waiting for Docker Desktop on the Mac'
printf 'Deployment `%s` queued for the Mac.\n' "$id" >> "$GITHUB_STEP_SUMMARY"

oidc_response=$(curl --fail --silent --show-error --max-time 15 \
  -H "Authorization: Bearer $ACTIONS_ID_TOKEN_REQUEST_TOKEN" \
  "${ACTIONS_ID_TOKEN_REQUEST_URL}&audience=cosmetic-onprem-deployment")
oidc_token=$(jq -er '.value' <<< "$oidc_response")
printf '::add-mask::%s\n' "$oidc_token"
unset oidc_response

if ! curl --fail --silent --show-error --output /dev/null --max-time 10 \
  --retry 5 --retry-all-errors --retry-delay 3 --retry-max-time 60 \
  --request POST -H "Authorization: Bearer $oidc_token" \
  "${COSMETIC_PUBLIC_URL%/}/_onprem/deployments/$id"; then
  state=$(gh api "$endpoint/$id/statuses?per_page=1" --jq '.[0].state')
  if [[ "$state" == queued ]]; then
    report_status error 'The Cloudflare Tunnel could not deliver the request to the Mac'
    exit 1
  fi
fi
unset oidc_token

for ((attempt = 0; attempt < 108; attempt++)); do
  state=$(gh api "$endpoint/$id/statuses?per_page=1" --jq '.[0].state')
  case "$state" in
    success)
      printf 'Deployment `%s` completed and passed its health checks.\n' "$id" >> "$GITHUB_STEP_SUMMARY"
      exit 0
      ;;
    error|failure|inactive) exit 1 ;;
  esac
  sleep 10
done

if [[ "$state" == queued ]]; then
  report_status error 'The Mac did not take the deployment before the timeout'
fi
printf '::error::Mac deployment %s did not report success before the timeout.\n' "$id"
exit 1
