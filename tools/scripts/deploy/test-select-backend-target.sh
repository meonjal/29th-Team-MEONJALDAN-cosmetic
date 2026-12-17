#!/usr/bin/env bash
set -euo pipefail
export GITHUB_OUTPUT
GITHUB_OUTPUT=$(mktemp)
trap 'rm -f "$GITHUB_OUTPUT"' EXIT

check() {
  : > "$GITHUB_OUTPUT"
  USER_API=$1 ADMIN_API=$2 bash tools/scripts/deploy/select-backend-target.sh
  [[ $(cat "$GITHUB_OUTPUT") == "target=$3" ]]
}
check true false user-api
check false true admin-api
check true true all
: > "$GITHUB_OUTPUT"
if USER_API=false ADMIN_API=false bash tools/scripts/deploy/select-backend-target.sh 2>/dev/null; then
  exit 1
fi
[[ ! -s "$GITHUB_OUTPUT" ]]
