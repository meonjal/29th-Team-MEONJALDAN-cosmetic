#!/usr/bin/env bash
set -euo pipefail
source tools/scripts/deploy/deployment-env.sh
BACKEND_ENV=$(printf '%s\n' PGUSER=cosmetic_svc R2_BUCKET=old PRODUCT_R2_BUCKET=legacy ADMIN_API_KEY=unexpected USER_ONLY=value | base64 | tr -d '\n')
shared=$'R2_ACCOUNT_ID=test\nR2_BUCKET=cosmetic\nR2_ACCESS_KEY_ID=test\nR2_SECRET_ACCESS_KEY=literal=value'
R2_ENV="$shared"$'\r\n'
[[ $(SERVICE=admin-api deployment_env) == $'PGUSER=cosmetic_svc\n'"$shared"$'\nSTORAGE_PROVIDER=r2' ]]
[[ $(SERVICE=user-api deployment_env) == $'PGUSER=cosmetic_svc\nUSER_ONLY=value\n'"$shared"$'\nSTORAGE_PROVIDER=r2' ]]
[[ $(SERVICE=admin-api R2_ENV='' deployment_env) == $'PGUSER=cosmetic_svc\nR2_BUCKET=old' ]]
for invalid in 'R2_BUCKET=only' "$shared"$'\nNODE_OPTIONS=wrong' "$shared"$'\nR2_BUCKET=duplicate'; do
  if SERVICE=user-api R2_ENV="$invalid" deployment_env >/dev/null 2>&1; then exit 1; fi
done
echo 'Shared R2 and legacy key removal verified.'

for target in admin-api user-api; do
  result=$(SERVICE="$target" SLACK_NOTIFICATION_BOT_TOKEN=xoxb-test SLACK_ALERT_CHANNEL_ID=C123 deployment_env)
  grep -qx 'SLACK_NOTIFICATION_BOT_TOKEN=xoxb-test' <<< "$result"
  grep -qx 'SLACK_ALERT_CHANNEL_ID=C123' <<< "$result"
  grep -qx "SERVICE_NAME=$target" <<< "$result"
done
if SERVICE=user-api SLACK_NOTIFICATION_BOT_TOKEN=xoxb-test SLACK_ALERT_CHANNEL_ID='' deployment_env >/dev/null 2>&1; then exit 1; fi
if SERVICE=admin-api SLACK_NOTIFICATION_BOT_TOKEN=xoxb-test SLACK_ALERT_CHANNEL_ID=$'C123\nUNEXPECTED=1' deployment_env >/dev/null 2>&1; then exit 1; fi
echo 'Slack delivery configuration verified.'

for target in admin-api user-api; do
  result=$(SERVICE="$target" LOG_INGEST_AUTH=cosmetic-backend:test deployment_env)
  grep -qx 'LOG_INGEST_URL=https://logs.meonjal.app/api/v1/ingest' <<< "$result"
  grep -qx 'LOG_INGEST_AUTH=cosmetic-backend:test' <<< "$result"
  result=$(SERVICE="$target" LOG_INGEST_AUTH=cosmetic-backend:test SLACK_NOTIFICATION_BOT_TOKEN=xoxb-test SLACK_ALERT_CHANNEL_ID=C123 deployment_env)
  [[ $(grep -cx "SERVICE_NAME=$target" <<< "$result") == 1 ]]
done
for invalid in missing-password $'cosmetic-backend:test\nUNEXPECTED=1'; do
  if SERVICE=user-api LOG_INGEST_AUTH="$invalid" deployment_env >/dev/null 2>&1; then exit 1; fi
done
echo 'Log ingest configuration verified.'

for target in admin-api user-api; do
  result=$(SERVICE="$target" SENTRY_DSN=https://0a1b@errors.meonjal.app/1 deployment_env)
  grep -qx 'SENTRY_DSN=https://0a1b@errors.meonjal.app/1' <<< "$result"
  grep -qx "SERVICE_NAME=$target" <<< "$result"
done
for invalid in https://0a1b@example.com/1 $'https://0a1b@errors.meonjal.app/1\nUNEXPECTED=1'; do
  if SERVICE=user-api SENTRY_DSN="$invalid" deployment_env >/dev/null 2>&1; then exit 1; fi
done
echo 'Error reporting configuration verified.'
