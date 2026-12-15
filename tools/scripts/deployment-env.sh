#!/usr/bin/env bash
# Read literal dotenv entries only. Never evaluate a secret as shell code.
deployment_env() {
  case "$SERVICE" in
    admin-api)
      [[ "${ADMIN_API_KEY:-}" =~ ^[a-f0-9]{64}$ ]] || { echo 'Invalid ADMIN_API_KEY' >&2; return 1; }
      printf '%s' "$BACKEND_ENV" | base64 -d | awk '
        /^(PGHOST|PGPORT|PGDATABASE|PGUSER|PGPASSWORD|WEB_ORIGINS)=/ { print }
      '
      # Keep supporting the original PRODUCT_* entries when no separate secret is set.
      if [[ -n "${PRODUCT_STORAGE_ENV:-}" ]]; then
        printf '%s\n' "$PRODUCT_STORAGE_ENV"
      else
        printf '%s' "$BACKEND_ENV" | base64 -d
      fi | awk '
        /^PRODUCT_(STORAGE_PROVIDER|R2_ACCOUNT_ID|R2_BUCKET|R2_ACCESS_KEY_ID|R2_SECRET_ACCESS_KEY|AWS_REGION|AWS_ACCESS_KEY_ID|AWS_SECRET_ACCESS_KEY|AWS_SESSION_TOKEN|S3_BUCKET)=/ {
          sub(/^PRODUCT_/, ""); sub(/\r$/, ""); print
        }
      '
      printf 'ADMIN_API_KEY=%s\n' "$ADMIN_API_KEY"
      ;;
    user-api)
      printf '%s' "$BACKEND_ENV" | base64 -d | grep -Ev '^(ADMIN_API_KEY=|PRODUCT_)'
      ;;
    *) return 64 ;;
  esac
}
