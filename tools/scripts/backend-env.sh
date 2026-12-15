# Parse literal KEY=value lines. Never evaluate the input as shell code.
prepare_backend_env() {
  local input=$1 output=$2 line key value
  local host='' port='' database='' username='' seen=' '
  COSMETIC_DB_PASSWORD=''
  : > "$output"
  while IFS= read -r line || [[ -n "$line" ]]; do
    line=${line%$'\r'}
    [[ -z "$line" || "$line" == '#'* ]] && continue
    [[ "$line" =~ ^[A-Za-z_][A-Za-z0-9_]*= ]] || return 1
    key=${line%%=*}
    value=${line#*=}
    [[ "$seen" != *" $key "* ]] || return 1
    seen+="$key "
    case "$key" in
      ADMIN_API_KEY) [[ "$SERVICE" == admin-api ]] || continue ;;
      PGHOST) host=$value ;;
      PGPORT) port=$value ;;
      PGDATABASE) database=$value ;;
      PGUSER) username=$value ;;
      PGPASSWORD) COSMETIC_DB_PASSWORD=$value; continue ;;
      DATABASE_URL|MIGRATION_DATABASE_URL) [[ -z "$value" ]] || return 1; continue ;;
      BUILD_REVISION|PGPASSWORD_FILE|POSTGRES_PASSWORD|POSTGRES_PASSWORD_FILE|NODE_OPTIONS|LD_PRELOAD) return 1 ;;
    esac
    printf '%s\n' "$line" >> "$output"
  done < "$input"
  [[ "$host" == postgres && "$database" == cosmetic && "$username" == cosmetic_svc && -n "$COSMETIC_DB_PASSWORD" ]] || return 1
  [[ "$port" == 5432 ]] || return 1
  export COSMETIC_DB_PASSWORD
  case "$SERVICE" in
    user-api) export USER_API_ENV_FILE="$output" ;;
    admin-api) export ADMIN_API_ENV_FILE="$output" ;;
    *) return 1 ;;
  esac
}

# The image and SQL come from the same verified release. Do not inherit the WAS env.
migrate_backend() {
  local image=$1 password_file=$2
  shift 2
  [[ -s "$password_file" ]] || { echo 'Missing PostgreSQL migration password.' >&2; return 1; }
  "$@" run --rm --pull never -i --network cosmetic-onprem_default \
    "$image" node tools/scripts/migrate-backend.mjs < "$password_file"
}
