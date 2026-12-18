#!/usr/bin/env bash
set -euo pipefail
umask 077
root=$(cd "$(dirname "$0")/../../.." && pwd)
compose=(docker --context "${COSMETIC_DOCKER_CONTEXT:-desktop-linux}" compose -f "$root/infra/compose.postgres.yaml")
docker --context "${COSMETIC_DOCKER_CONTEXT:-desktop-linux}" info --format '{{.ServerVersion}}' >/dev/null
export COSMETIC_PG_PASSWORD_FILE="${COSMETIC_PG_PASSWORD_FILE:-$HOME/.config/cosmetic-onprem/postgres-password}"
export COSMETIC_PG_SERVICE_PASSWORD_FILE="${COSMETIC_PG_SERVICE_PASSWORD_FILE:-$HOME/.config/cosmetic-onprem/postgres-service-password}"
for file in "$COSMETIC_PG_PASSWORD_FILE" "$COSMETIC_PG_SERVICE_PASSWORD_FILE"; do
  mkdir -p "$(dirname "$file")"
  if [[ ! -e "$file" ]]; then
    tmp=$(mktemp "$(dirname "$file")/password.XXXXXX")
    trap 'rm -f "$tmp"' EXIT
    openssl rand -hex 32 > "$tmp"
    ln "$tmp" "$file" || test -s "$file"
    rm -f "$tmp"
    trap - EXIT
  fi
  test -s "$file"
done
"${compose[@]}" up -d --wait postgres
sql() {
  "${compose[@]}" exec -T postgres sh -ec '
    file="$POSTGRES_PASSWORD_FILE"
    if [ "$1" = cosmetic_svc ]; then file=/run/secrets/postgres_service_password; fi
    if [ "$1" = cosmetic_adm ]; then export SERVICE_PASSWORD="$(cat /run/secrets/postgres_service_password)"; fi
    export PGPASSWORD="$(cat "$file")"
    exec psql -X -v ON_ERROR_STOP=1 -h 127.0.0.1 -U "$1" -d cosmetic -At
  ' sh "$1"
}
# Existing volumes retain the original bootstrap role and password.
if ! sql cosmetic_adm </dev/null 2>/dev/null; then
  sql cosmetic <<'SQL'
BEGIN;
CREATE ROLE cosmetic_adm LOGIN SUPERUSER;
DO $migration$
DECLARE verifier text;
BEGIN
  SELECT rolpassword INTO STRICT verifier FROM pg_authid WHERE rolname = current_user;
  EXECUTE format('ALTER ROLE cosmetic_adm PASSWORD %L', verifier);
END
$migration$;
COMMIT;
SQL
fi
sql cosmetic_adm <<'SQL'
BEGIN;
SELECT pg_advisory_xact_lock(471301);
DO $roles$
BEGIN
  IF EXISTS (SELECT FROM pg_roles WHERE rolname = 'cosmetic' AND rolcanlogin AND rolsuper) THEN
    ALTER DATABASE cosmetic OWNER TO cosmetic_adm;
    ALTER ROLE cosmetic NOLOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS;
  END IF;
  IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'cosmetic_svc') THEN
    CREATE ROLE cosmetic_svc LOGIN;
  END IF;
END
$roles$;
\getenv service_password SERVICE_PASSWORD
ALTER ROLE cosmetic_svc PASSWORD :'service_password';
REVOKE CREATE ON SCHEMA public FROM PUBLIC;
GRANT CONNECT ON DATABASE cosmetic TO cosmetic_svc;
GRANT USAGE ON SCHEMA public TO cosmetic_svc;
-- Do not reinstate parent DELETE or key UPDATE grants restricted by 0016.
DO $bootstrap$
BEGIN
  IF to_regclass('public.notification_settings') IS NULL OR EXISTS (
    SELECT FROM pg_constraint WHERE contype='f' AND conname='notification_settings_user_id_users_id_fk'
  ) THEN
    GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO cosmetic_svc;
  END IF;
END
$bootstrap$;
GRANT USAGE ON ALL SEQUENCES IN SCHEMA public TO cosmetic_svc;
ALTER DEFAULT PRIVILEGES FOR ROLE cosmetic_adm IN SCHEMA public
  GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO cosmetic_svc;
ALTER DEFAULT PRIVILEGES FOR ROLE cosmetic_adm IN SCHEMA public
  GRANT USAGE ON SEQUENCES TO cosmetic_svc;
COMMIT;
SQL
probe="cosmetic_probe_$(openssl rand -hex 12)"
printf 'CREATE TABLE public.%s (value integer);\n' "$probe" | sql cosmetic_adm
cleanup_probe() {
  printf 'DROP TABLE IF EXISTS public.%s;\n' "$probe" | sql cosmetic_adm >/dev/null
}
trap cleanup_probe EXIT
printf 'INSERT INTO public.%s VALUES (42);\n' "$probe" | sql cosmetic_svc
[[ "$(printf 'SELECT value FROM public.%s;\n' "$probe" | sql cosmetic_svc)" == 42 ]]
[[ "$(echo "SELECT has_schema_privilege(current_user,'public','CREATE')" | sql cosmetic_svc)" == f ]]
"${compose[@]}" restart postgres
"${compose[@]}" up -d --wait postgres
[[ "$(printf 'SELECT value FROM public.%s;\n' "$probe" | sql cosmetic_svc)" == 42 ]]
echo 'PostgreSQL OK: admin DDL, service DML and restart persistence verified.'
