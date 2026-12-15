#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/../.."
COSMETIC_DB_PASSWORD=$(cat "${COSMETIC_PG_SERVICE_PASSWORD_FILE:-$HOME/.config/cosmetic-onprem/postgres-service-password}")
: "${COSMETIC_DB_PASSWORD:?}"
export COSMETIC_DB_PASSWORD
compose=(docker --context desktop-linux compose)
"${compose[@]}" build backend
"${compose[@]}" run --rm --no-deps -T backend node -e '
  const postgres = require("postgres");
  const sql = postgres({host:"postgres", database:"cosmetic", username:"cosmetic_svc",
    password:require("fs").readFileSync(process.env.PGPASSWORD_FILE,"utf8").trim(),connect_timeout:3});
  sql`SELECT 1`.then(() => sql.end()).catch(() => process.exit(1));
'
"${compose[@]}" up -d --no-deps --wait backend
curl -fsS --retry 6 --retry-all-errors --retry-delay 2 --max-time 10 http://127.0.0.1:8080/api/ready
curl -fsS --retry 6 --retry-all-errors --retry-delay 3 --max-time 10 https://cosmetic-onprem.meonjaldan.workers.dev/api/ready
