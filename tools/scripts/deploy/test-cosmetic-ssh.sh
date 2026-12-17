#!/usr/bin/env bash
set -euo pipefail
receiver=tools/scripts/deploy/receive-cosmetic-ssh.sh
[[ "$(SSH_ORIGINAL_COMMAND=cosmetic-check-v1 bash "$receiver")" == cosmetic-receiver-v1 ]]
for cmd in '' 'bash -s' 'couple-deploy-v1' 'cosmetic-deploy-v1; id'; do
  result=0
  SSH_ORIGINAL_COMMAND="$cmd" bash "$receiver" </dev/null || result=$?
  [[ "$result" == 64 ]]
done
scratch=$(mktemp -d)
trap 'rm -rf -- "$scratch"' EXIT
mkdir -p "$scratch/tools/scripts/deploy" "$scratch/infra"
cp "$receiver" tools/scripts/deploy/backend-env.sh "$scratch/tools/scripts/deploy/"
cp infra/compose.yaml "$scratch/infra/"
cp infra/compose.deploy.yaml "$scratch/infra/"
cat > "$scratch/tools/scripts/deploy/deploy-onprem.sh" <<'MOCK'
[[ "$IMAGE" == *"cosmetic-$SERVICE@"* && "$GHCR_TOKEN" == example && "$GITHUB_ACTOR" == ci ]]
[[ "$(cat backend.env)" == PGUSER=cosmetic_svc ]]
[[ -s infra/compose.deploy.yaml && -s infra/compose.yaml ]]
echo received
MOCK
request() {
  printf '%s\n' "$1" ci example "$(printf PGUSER=cosmetic_svc | base64)" |
    SSH_ORIGINAL_COMMAND=cosmetic-deploy-v1 bash "$scratch/$receiver"
}
image="ghcr.io/meonjal/29th-team-meonjaldan-cosmetic-user-api@sha256:$(printf '%064d' 1)"
[[ "$(request "$image")" == received ]]
[[ "$(request "${image/user-api/admin-api}")" == received ]]
for invalid in "${image/user-api/backend}" "${image/cosmetic/couple}" "${image%@*}:latest" "$image; id"; do
  result=0
  request "$invalid" || result=$?
  [[ "$result" == 65 ]]
done
echo 'Cosmetic receiver accepted the pinned image and rejected other commands and projects.'
