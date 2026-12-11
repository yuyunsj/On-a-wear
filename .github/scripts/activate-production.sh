#!/usr/bin/env bash
set -euo pipefail

release=$1
root=$(dirname "$release")
current="$root/current"
previous=$(readlink "$current" || true)
have_previous=false
if [[ -n $previous && $(dirname "$previous") == "$root" &&
      $(basename "$previous") == release.* && -d $previous ]]; then
  have_previous=true
fi

compose() {
  local directory=$1
  shift
  docker compose --project-name onawear-production --env-file "$directory/.env" \
    --file "$directory/compose.production.yaml" "$@"
}

start() {
  compose "$1" up --detach --no-build --wait --wait-timeout 120
}

compose "$release" config --quiet
compose "$release" build backend

if ! start "$release" || ! ln -sfnT "$release" "$current"; then
  if [[ $have_previous == true ]]; then
    start "$previous" || printf 'Previous release could not be restored. Check the server.\n' >&2
  else
    compose "$release" down || printf 'Failed release could not be stopped. Check the server.\n' >&2
  fi
  exit 1
fi

if [[ $have_previous == true && $previous != "$release" ]]; then
  rm -rf -- "$previous" || printf 'Could not clean up the previous release directory.\n' >&2
fi
