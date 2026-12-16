#!/usr/bin/env bash
set -euo pipefail
source tools/scripts/deployment-env.sh
ADMIN_API_KEY=$(printf '%064d' 1)
BACKEND_ENV=$(printf '%s\n' PGUSER=cosmetic_svc R2_BUCKET=old PRODUCT_R2_BUCKET=legacy ADMIN_API_KEY=unexpected USER_ONLY=value | base64 | tr -d '\n')
shared=$'R2_ACCOUNT_ID=test\nR2_BUCKET=cosmetic\nR2_ACCESS_KEY_ID=test\nR2_SECRET_ACCESS_KEY=literal=value'
R2_ENV="$shared"$'\r\n'
[[ $(SERVICE=admin-api deployment_env) == $'PGUSER=cosmetic_svc\n'"$shared"$'\nSTORAGE_PROVIDER=r2\nADMIN_API_KEY='"$ADMIN_API_KEY" ]]
[[ $(SERVICE=user-api deployment_env) == $'PGUSER=cosmetic_svc\nUSER_ONLY=value\n'"$shared"$'\nSTORAGE_PROVIDER=r2' ]]
[[ $(SERVICE=admin-api R2_ENV='' deployment_env) == $'PGUSER=cosmetic_svc\nR2_BUCKET=old\nADMIN_API_KEY='"$ADMIN_API_KEY" ]]
for invalid in 'R2_BUCKET=only' "$shared"$'\nNODE_OPTIONS=wrong' "$shared"$'\nR2_BUCKET=duplicate'; do
  if SERVICE=user-api R2_ENV="$invalid" deployment_env >/dev/null 2>&1; then exit 1; fi
done
echo 'Shared R2 and admin credential isolation verified.'
