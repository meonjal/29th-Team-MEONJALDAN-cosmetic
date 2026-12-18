#!/usr/bin/env bash
# Run from the repository root, with a Wrangler login for the deployment account.
set -euo pipefail
case "${1:-}" in
  user|admin) project=$1 ;;
  *) echo "Usage: $0 user|admin" >&2; exit 64 ;;
esac
config="infra/cloudflare/$project-api/wrangler.jsonc"
node --test infra/cloudflare/worker.test.mjs
pnpm dlx wrangler@4.175.0 deploy --config "$config"
bash tools/scripts/deploy/verify-worker.sh "$project" "https://cosmetic-$project-api.meonjaldan.workers.dev"
