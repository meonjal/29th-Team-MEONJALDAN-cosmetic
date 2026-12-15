#!/usr/bin/env bash
set -euo pipefail

: "${IMAGE:?Set the published image reference}"
port=3000
route=/api/health

container=$(docker run -d --platform linux/arm64 -p "127.0.0.1::$port" "$IMAGE")
cleanup() {
  local status=$?
  if ((status != 0)); then
    docker inspect --format '{{json .State}}' "$container" >&2 || true
    docker logs "$container" >&2 || true
  fi
  docker rm -f "$container" > /dev/null || true
}
trap cleanup EXIT

address=$(docker port "$container" "$port/tcp")
[[ "$address" =~ ^127\.0\.0\.1:[0-9]+$ ]]
deadline=$((SECONDS + 90))
while true; do
  probe_status=0
  body=$(curl --fail --silent --show-error --connect-timeout 2 --max-time 5 \
    "http://$address$route") || probe_status=$?

  case "$probe_status" in
    0) break ;;
    7|28|52|56)
      # Docker can publish the port before the application accepts HTTP.
      if ((SECONDS >= deadline)) ||
        [[ "$(docker inspect --format '{{.State.Running}}' "$container")" != true ]]; then
        exit "$probe_status"
      fi
      sleep 2
      ;;
    *) exit "$probe_status" ;;
  esac
done

jq -e '(.data.status // .status) == "ok"' <<< "$body" > /dev/null
curl -fsS -D - -o /dev/null "http://$address$route" | grep -i "^X-Cosmetic-Service: $SERVICE"
printf 'Published backend container responded successfully on %s.\n' "$route"
