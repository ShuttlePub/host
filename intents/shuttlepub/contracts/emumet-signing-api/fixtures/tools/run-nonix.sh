#!/bin/sh
# Verification without nix: every tool must already be on PATH. A missing tool is an error (exit 2);
# nothing is skipped silently.
#   run-nonix.sh [--standalone] [--mutations] [--only group,group]
# Environment: FIXTURE_BUILD_CACHE=<dir> keeps the aws-lc-check build output between runs (optional).
set -eu
here=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
unit=$(CDPATH= cd -- "$here/../.." && pwd)

standalone=0; mutations=0; only=""
while [ $# -gt 0 ]; do
  case "$1" in
    --standalone) standalone=1 ;;
    --mutations) mutations=1 ;;
    --only) shift; only="$1" ;;
    *) echo "unknown argument: $1" >&2; exit 2 ;;
  esac
  shift
done

missing=0
need() { command -v "$1" >/dev/null 2>&1 || { echo "MISSING: $1 ($2)"; missing=1; }; }
need openssl "OpenSSL 3.x CLI"
need check-jsonschema "check-jsonschema 0.3x"
need node "Node.js 22 or newer"
need cargo "cargo"
need rustc "rustc"
need gcc "C compiler for aws-lc-sys"
[ "$missing" = 0 ] || exit 2

openssl version
check-jsonschema --version
echo "node $(node --version)"
cargo --version
rustc --version
gcc --version | head -n 1
node -e 'const m=+process.versions.node.split(".")[0]; if(m<22){console.error("MISSING: Node.js 22 or newer");process.exit(2)}'

lock="$here/aws-lc-check/Cargo.lock"
awsver=$(awk '/name = "aws-lc-rs"/{getline; gsub(/[^0-9.]/,"",$0); print; exit}' "$lock")
echo "aws-lc-rs (Cargo.lock) $awsver"
node -e '
const [a,b,c]=process.argv[1].split(".").map(Number);
if (a<1 || (a===1 && (b<18 || (b===18 && c<1)))) { console.error("aws-lc-rs must be 1.18.1 or newer"); process.exit(2); }' "$awsver"

work=$(mktemp -d "${TMPDIR:-/tmp}/signing-fixtures.XXXXXX")
cleanup() { rm -rf "$work"; }
trap cleanup EXIT INT TERM HUP

# The helper is built in a temporary copy: no target/ directory appears in the repository.
cp -R "$here/aws-lc-check" "$work/aws-lc-check"
rm -rf "$work/aws-lc-check/target"
tdir="${FIXTURE_BUILD_CACHE:-$work/target}"
( cd "$work/aws-lc-check" && cargo build --locked --release --quiet --target-dir "$tdir" )
bin="$tdir/release/aws-lc-check"
[ -x "$bin" ] || { echo "aws-lc-check was not built" >&2; exit 1; }

hostarg=""
if [ "$standalone" = 0 ] && [ -f "$unit/README.md" ]; then
  root=$(CDPATH= cd -- "$unit/../../../.." && pwd)
  if [ -f "$root/intents/emumet/interviews/signing-api.json" ]; then hostarg="--host-root $root"; fi
fi

set -- --unit "$unit" --aws-lc-check "$bin"
[ -z "$hostarg" ] || set -- "$@" $hostarg
[ -z "$only" ] || set -- "$@" --only "$only"
node "$here/verify.mjs" "$@"
if [ "$mutations" = 1 ]; then
  node "$here/mutation-check.mjs" --unit "$unit" --aws-lc-check "$bin"
fi
