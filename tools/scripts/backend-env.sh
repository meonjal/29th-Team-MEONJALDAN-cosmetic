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
      PGHOST) host=$value ;;
      PGPORT) port=$value ;;
      PGDATABASE) database=$value ;;
      PGUSER) username=$value ;;
      PGPASSWORD) COSMETIC_DB_PASSWORD=$value; continue ;;
      BUILD_REVISION|PGPASSWORD_FILE|POSTGRES_PASSWORD|POSTGRES_PASSWORD_FILE|NODE_OPTIONS|LD_PRELOAD) return 1 ;;
    esac
    printf '%s\n' "$line" >> "$output"
  done < "$input"
  [[ -n "$host" && -n "$database" && "$username" == cosmetic_svc && -n "$COSMETIC_DB_PASSWORD" ]] || return 1
  [[ "$port" =~ ^[1-9][0-9]{0,4}$ ]] && ((port <= 65535)) || return 1
  export COSMETIC_DB_PASSWORD
  export BACKEND_ENV_FILE="$output"
}
