#!/usr/bin/env bash
set -euo pipefail
umask 077
export PATH="/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin:$PATH"

[[ "$(uname -s)" == Darwin ]]
project_dir=$(cd -- "$(dirname -- "$0")/../.." && pwd -P)
repo=meonjal/29th-Team-MEONJALDAN-cosmetic
public_url=https://cosmetic-onprem.meonjaldan.workers.dev
state_dir="$HOME/Library/Application Support/CosmeticDeploy"
label=com.cosmetic.onprem-deploy
domain="gui/$(id -u)"
plist="$HOME/Library/LaunchAgents/$label.plist"

docker --context desktop-linux info --format '{{.ServerVersion}}' > /dev/null
node_path=$(command -v node)
if [[ -s "$state_dir/ghcr-username" && -s "$state_dir/ghcr-token" ]]; then
  ghcr_username=$(cat "$state_dir/ghcr-username")
  ghcr_token=$(cat "$state_dir/ghcr-token")
else
  read -r -p 'GitHub username with GHCR read access: ' ghcr_username
  read -r -s -p 'GHCR classic token (read:packages): ' ghcr_token
  printf '\n'
fi
if [[ -s "$state_dir/repository" && -s "$state_dir/deployments-token" && "$(cat "$state_dir/repository")" == "$repo" ]]; then
  deployments_token=$(cat "$state_dir/deployments-token")
else
  read -r -s -p "Repository token for $repo (Actions read, Deployments write): " deployments_token
  printf '\n'
fi
[[ -n "$ghcr_username" && -n "$deployments_token" && -n "$ghcr_token" ]]
GH_TOKEN="$deployments_token" gh api "repos/$repo/deployments?per_page=1" > /dev/null

mkdir -p "$state_dir" "$HOME/Library/LaunchAgents"
chmod 700 "$state_dir"
if launchctl print "$domain/$label" > /dev/null 2>&1; then
  launchctl bootout "$domain/$label"
fi

printf '%s\n' "$repo" > "$state_dir/repository"
printf '%s\n' "$project_dir" > "$state_dir/project-directory"
printf '%s\n' "$public_url" > "$state_dir/public-url"
printf '%s\n' "$ghcr_username" > "$state_dir/ghcr-username"
printf '%s\n' "$deployments_token" > "$state_dir/deployments-token"
printf '%s\n' "$ghcr_token" > "$state_dir/ghcr-token"
chmod 600 "$state_dir/deployments-token" "$state_dir/ghcr-token"
unset deployments_token ghcr_token

cp "$project_dir/tools/scripts/receive-onprem-deployment.mjs" \
  "$project_dir/tools/scripts/authorize-onprem-deployment.mjs" \
  "$project_dir/tools/scripts/run-onprem-deployment.sh" \
  "$project_dir/tools/scripts/deploy-onprem.sh" "$state_dir/"

jq -n --arg label "$label" --arg path "$state_dir" --arg node "$node_path" '
  {Label: $label, RunAtLoad: true, KeepAlive: true,
   ProgramArguments: [$node, ($path + "/receive-onprem-deployment.mjs")],
   StandardOutPath: ($path + "/agent.log"), StandardErrorPath: ($path + "/agent.log")}
' > "$state_dir/agent.json"
plutil -convert xml1 -o "$plist" "$state_dir/agent.json"
launchctl bootstrap "$domain" "$plist"
printf 'Loaded %s. Agent log: %s/agent.log\n' "$label" "$state_dir"
