#!/usr/bin/env bash
set -euo pipefail

case "$USER_API:$ADMIN_API" in
  true:false) target=user-api ;;
  false:true) target=admin-api ;;
  true:true) target=all ;;
  *) echo '::error::user-api와 admin-api 중 하나 이상을 선택하세요.' >&2; exit 1 ;;
esac
echo "target=$target" >> "$GITHUB_OUTPUT"
