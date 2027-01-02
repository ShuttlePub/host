#!/usr/bin/env bash
set -euo pipefail
root=$(cd "$(dirname "$0")" && pwd -P)
project=flowc-s0b-$(date +%s)-$$
echo "$project" >&2
dc() {
  docker compose -p "$project" -f "$root/compose.yml" "$@"
}
empty() {
  local label=com.docker.compose.project=$project ids
  ids=$(docker ps -aq --filter "label=$label")
  test -z "$ids"
  ids=$(docker volume ls -q --filter "label=$label")
  test -z "$ids"
  ids=$(docker network ls -q --filter "label=$label")
  test -z "$ids"
}
cleanup() {
  dc down -v
  empty
  echo 'cleanup: no project containers, volumes or networks' >&2
}
empty
trap cleanup EXIT
node "$root/prepare.mjs" "$1" | dc run --rm -T prepare
dc up -d kratos courier
# Optional second argument "reissue" runs only the re-issue checks (observed-reissue.txt).
dc run --rm -T --use-aliases probe ${2:+python -u /config/probe.py "$2"}
