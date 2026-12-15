#!/usr/bin/env bash
set -euo pipefail
source tools/scripts/deployment-env.sh
ADMIN_API_KEY=$(printf '%064d' 1)
BACKEND_ENV=$(printf '%s\n' PGUSER=cosmetic_svc R2_BUCKET=profile PRODUCT_R2_BUCKET=legacy ADMIN_API_KEY=unexpected | base64 | tr -d '\n')
PRODUCT_STORAGE_ENV=$'PRODUCT_STORAGE_PROVIDER=r2\r\nPRODUCT_R2_BUCKET=catalog\nPRODUCT_R2_SECRET_ACCESS_KEY=literal=value\nPGUSER=wrong\nPRODUCT_NODE_OPTIONS=wrong'
actual=$(SERVICE=admin-api deployment_env)
[[ "$actual" == $'PGUSER=cosmetic_svc\nSTORAGE_PROVIDER=r2\nR2_BUCKET=catalog\nR2_SECRET_ACCESS_KEY=literal=value\nADMIN_API_KEY='"$ADMIN_API_KEY" ]]
[[ $(SERVICE=user-api deployment_env) == $'PGUSER=cosmetic_svc\nR2_BUCKET=profile' ]]
[[ $(SERVICE=admin-api PRODUCT_STORAGE_ENV='' deployment_env) == $'PGUSER=cosmetic_svc\nR2_BUCKET=legacy\nADMIN_API_KEY='"$ADMIN_API_KEY" ]]
echo 'Product and profile storage credentials isolated.'
