#!/usr/bin/env bash
# Read literal dotenv entries only. Never evaluate a secret as shell code.
deployment_env() {
  case "$SERVICE" in
    admin-api)
      [[ "${ADMIN_API_KEY:-}" =~ ^[a-f0-9]{64}$ ]] || { echo 'Invalid ADMIN_API_KEY' >&2; return 1; }
      ;;
    user-api) ;;
    *) return 64 ;;
  esac

  printf '%s' "$BACKEND_ENV" | base64 -d | awk -v service="$SERVICE" -v override="${R2_ENV:+yes}" '
    /^(ADMIN_API_KEY=|PRODUCT_)/ { next }
    /^(STORAGE_PROVIDER|R2_ACCOUNT_ID|R2_BUCKET|R2_ACCESS_KEY_ID|R2_SECRET_ACCESS_KEY)=/ {
      if (!override) print
      next
    }
    service == "user-api" || /^(PGHOST|PGPORT|PGDATABASE|PGUSER|PGPASSWORD|WEB_ORIGINS)=/ { print }
  ' || return 1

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
  if [[ "$SERVICE" == admin-api ]]; then
    printf 'ADMIN_API_KEY=%s\n' "$ADMIN_API_KEY"
  fi
}
