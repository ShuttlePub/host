#!/bin/sh
# One-command verification of the emumet-signing-api contract fixtures.
#   run.sh [--standalone] [--mutations] [--only group,group]
# Uses `nix shell` with the pinned nixpkgs revision when nix exists, otherwise run-nonix.sh checks the PATH.
# The first run needs network access (Nix packages, crates.io); later runs only need what is cached.
set -eu
here=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
NIXPKGS="github:NixOS/nixpkgs/619c39f6eac5d1ed6b8f073a9414baf7034b2356"
if [ -z "${EMUMET_SIGNING_FIXTURES_IN_NIX:-}" ] && command -v nix >/dev/null 2>&1; then
  EMUMET_SIGNING_FIXTURES_IN_NIX=1
  export EMUMET_SIGNING_FIXTURES_IN_NIX
  exec nix shell \
    "$NIXPKGS#openssl" "$NIXPKGS#check-jsonschema" "$NIXPKGS#nodejs_24" \
    "$NIXPKGS#cargo" "$NIXPKGS#rustc" "$NIXPKGS#gcc" \
    --command "$here/run-nonix.sh" "$@"
fi
exec "$here/run-nonix.sh" "$@"
