#!/usr/bin/env bash
# Read literal dotenv entries only. Never evaluate a secret as shell code.
deployment_env() {
  case "$SERVICE" in
    admin-api|user-api) ;;
    *) return 64 ;;
  esac

  printf '%s' "$BACKEND_ENV" | base64 -d | awk -v service="$SERVICE" -v override="${R2_ENV:+yes}" '
    /^(SLACK_NOTIFICATION_BOT_TOKEN|SLACK_ALERT_CHANNEL_ID|SERVICE_NAME|LOG_INGEST_URL|LOG_INGEST_AUTH|SENTRY_DSN)=/ { next }
    /^(ADMIN_API_KEY=|PRODUCT_)/ { next }
    /^(STORAGE_PROVIDER|R2_ACCOUNT_ID|R2_BUCKET|R2_ACCESS_KEY_ID|R2_SECRET_ACCESS_KEY)=/ {
      if (!override) print
      next
    }
    service == "user-api" || /^(PGHOST|PGPORT|PGDATABASE|PGUSER|PGPASSWORD|WEB_ORIGINS)=/ { print }
  ' || return 1

  if [[ -n "${SLACK_NOTIFICATION_BOT_TOKEN:-}" || -n "${SLACK_ALERT_CHANNEL_ID:-}" ]]; then
    if [[ ! "${SLACK_NOTIFICATION_BOT_TOKEN:-}" =~ ^xoxb-[a-zA-Z0-9_-]+$ || ! "${SLACK_ALERT_CHANNEL_ID:-}" =~ ^[CG][A-Z0-9]+$ ]]; then
      echo 'Invalid Slack alert configuration' >&2
      return 1
    fi
    printf 'SLACK_NOTIFICATION_BOT_TOKEN=%s\nSLACK_ALERT_CHANNEL_ID=%s\n' \
      "$SLACK_NOTIFICATION_BOT_TOKEN" "$SLACK_ALERT_CHANNEL_ID"
  fi

  if [[ -n "${LOG_INGEST_AUTH:-}" ]]; then
    if [[ ! "$LOG_INGEST_AUTH" =~ ^[a-z0-9-]+:[A-Za-z0-9]+$ ]]; then
      echo 'Invalid log ingest configuration' >&2
      return 1
    fi
    printf 'LOG_INGEST_URL=https://logs.meonjal.app/api/v1/ingest\nLOG_INGEST_AUTH=%s\n' "$LOG_INGEST_AUTH"
  fi

  if [[ -n "${SENTRY_DSN:-}" ]]; then
    if [[ ! "$SENTRY_DSN" =~ ^https://[a-f0-9-]+@errors\.meonjal\.app/[0-9]+$ ]]; then
      echo 'Invalid error reporting configuration' >&2
      return 1
    fi
    printf 'SENTRY_DSN=%s\n' "$SENTRY_DSN"
  fi

  if [[ -n "${SLACK_NOTIFICATION_BOT_TOKEN:-}" || -n "${LOG_INGEST_AUTH:-}" || -n "${SENTRY_DSN:-}" ]]; then
    printf 'SERVICE_NAME=%s\n' "$SERVICE"
  fi

  if [[ -n "${R2_ENV:-}" ]]; then
    printf '%s\n' "$R2_ENV" | awk -F= '
      { sub(/\r$/, "") }
      /^$/ { next }
      /^(R2_ACCOUNT_ID|R2_BUCKET|R2_ACCESS_KEY_ID|R2_SECRET_ACCESS_KEY)=.+/ && !seen[$1]++ { print; count++; next }
      { exit 1 }
      END { if (count != 4) exit 1 }
    ' || { echo 'Invalid R2_ENV' >&2; return 1; }
    echo STORAGE_PROVIDER=r2
  fi
}
