#!/usr/bin/env bash
set -euo pipefail

: "${IMAGE:?Set the published image reference}"
: "${PORT:?Set the service port}"
: "${SERVICE:?Set the service name}"

route=/
if [[ "$SERVICE" == backend ]]; then
  route=/api/health
fi

container=$(docker run -d --platform linux/arm64 -p "127.0.0.1::$PORT" "$IMAGE")
cleanup() {
  local status=$?
  if ((status != 0)); then
    docker inspect --format '{{json .State}}' "$container" >&2 || true
    docker logs "$container" >&2 || true
  fi
  docker rm -f "$container" > /dev/null || true
}
trap cleanup EXIT

address=$(docker port "$container" "$PORT/tcp")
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

if [[ "$SERVICE" == backend ]]; then
  jq -e '.status == "ok"' <<< "$body" > /dev/null
fi
printf 'Published %s container responded successfully on %s.\n' "$SERVICE" "$route"
