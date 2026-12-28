#!/usr/bin/env bash
set -euo pipefail
export COMPOSE_PROJECT_NAME=flowc-p-$(date +%s)-$$
echo "$COMPOSE_PROJECT_NAME" >&2
work=$(mktemp -d)
export CONFIG=$work/ory/kratos
cleanup() {
  docker compose down -v --remove-orphans
  rm -rf "$work"
  label=com.docker.compose.project=$COMPOSE_PROJECT_NAME
  test -z "$(docker ps -aq --filter label=$label)"
  test -z "$(docker volume ls -q --filter label=$label)"
  test -z "$(docker network ls -q --filter label=$label)"
  echo 'cleanup: no project containers, volumes or networks' >&2
}
trap cleanup EXIT
git -C "$1" archive 43bb2e478c53d1eee3a7fd95df6d4612dfcf171b ory/kratos/{kratos.yml,identity.schema.json,registration-hook.jsonnet,registration-hook-passkey.jsonnet,courier.jsonnet} | tar -x -C "$work"
sed -i -E 's@127.0.0.1:808[12]@probe:8080@g' "$CONFIG/kratos.yml"
docker compose up -d kratos courier
docker compose run --rm -T --use-aliases probe
