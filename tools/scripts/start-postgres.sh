#!/usr/bin/env bash
set -euo pipefail
umask 077
root=$(cd "$(dirname "$0")/../.." && pwd)
compose=(docker --context desktop-linux compose -f "$root/infra/compose.postgres.yaml")
docker --context desktop-linux info --format '{{.ServerVersion}}' >/dev/null
export COSMETIC_PG_PASSWORD_FILE="${COSMETIC_PG_PASSWORD_FILE:-$HOME/.config/cosmetic-onprem/postgres-password}"
mkdir -p "$(dirname "$COSMETIC_PG_PASSWORD_FILE")"
if [[ ! -e "$COSMETIC_PG_PASSWORD_FILE" ]]; then
  password_tmp=$(mktemp "$(dirname "$COSMETIC_PG_PASSWORD_FILE")/password.XXXXXX")
  trap 'rm -f "$password_tmp"' EXIT
  openssl rand -hex 32 > "$password_tmp"
  ln "$password_tmp" "$COSMETIC_PG_PASSWORD_FILE" || test -s "$COSMETIC_PG_PASSWORD_FILE"
fi
test -s "$COSMETIC_PG_PASSWORD_FILE"
"${compose[@]}" up -d --wait postgres
sql() {
  "${compose[@]}" exec -T postgres sh -ec 'export PGPASSWORD="$(cat "$POSTGRES_PASSWORD_FILE")"; exec psql -X -v ON_ERROR_STOP=1 -h 127.0.0.1 -U cosmetic -d cosmetic -At'
}
probe="cosmetic_probe_$(openssl rand -hex 12)"
printf 'CREATE TABLE public.%s (value integer); INSERT INTO public.%s VALUES (42);\n' "$probe" "$probe" | sql
cleanup_probe() {
  printf 'DROP TABLE IF EXISTS public.%s;\n' "$probe" | sql >/dev/null
  if [[ -n "${password_tmp:-}" ]]; then rm -f "$password_tmp"; fi
}
trap cleanup_probe EXIT
[[ "$(printf 'SELECT value FROM public.%s;\n' "$probe" | sql)" == 42 ]]
"${compose[@]}" restart postgres
"${compose[@]}" up -d --wait postgres
[[ "$(printf 'SELECT value FROM public.%s;\n' "$probe" | sql)" == 42 ]]
echo 'PostgreSQL OK: authenticated SQL write/read and restart persistence verified.'
