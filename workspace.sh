#!/bin/sh
# Prepare an isolated workspace with the existing Guardians source and two new realms.
set -eu
base=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
tools_dir="$base/.tools"
if [ -n "${TAVERN_CANDIDATE_DIR:-}" ]; then
  tools_dir="$tools_dir/onyx"
fi
export GNOROOT="$tools_dir/gno"
export GNOHOME="$tools_dir/home"
[ -x "$tools_dir/bin/gno" ] || { echo "Run npm run setup:gno first." >&2; exit 1; }
work=$(mktemp -d "${TMPDIR:-/tmp}/tavern-offers.XXXXXX")
mkdir -p "$work/gno.land/r"
# Use the libraries from the same pinned revision as the compiler and local node.
cp -R "$GNOROOT/examples/gno.land/p" "$work/gno.land/p"
if [ -z "${TAVERN_CANDIDATE_DIR:-}" ]; then
  cp -R "$base/realms/offerbook" "$work/gno.land/r/tavern_offers"
fi
chain_id=tavern-dev
if [ -n "${TAVERN_CANDIDATE_DIR:-}" ]; then
  chain_id=tavern-v2-local
  cp -R "$TAVERN_CANDIDATE_DIR/gno.land/r/." "$work/gno.land/r/"
  mkdir -p "$work/$TAVERN_PILOT_GUARDIANS"
  cp "$base/releases/onyx-v1/$TAVERN_PILOT_GUARDIANS/"* "$work/$TAVERN_PILOT_GUARDIANS/"
elif [ "${TAVERN_GUARDIANS_LOCAL:-0}" = 1 ]; then
  chain_id=tavern-guardians-local
  guardian_path=$(sed -n 's/^module = "\(.*\)"/\1/p' "$base/releases/guardians-mainnet/gnomod.toml")
  mkdir -p "$work/$guardian_path"
  cp "$base/releases/guardians-mainnet/"* "$work/$guardian_path/"
  if [ -n "${TAVERN_STORE_MERCHANT:-}" ]; then
    store_path="${guardian_path}_store_v1"
    mkdir -p "$work/$store_path"
    sed "s|^module = .*$|module = \"$store_path\"|" "$work/$guardian_path/gnomod.toml" > "$work/$store_path/gnomod.toml"
    sed "s/g1a72vne647vcw9uv0gy7wn8sw8ffc66agl4jdr3/$TAVERN_STORE_MERCHANT/g" "$base/integrations/store/store.gno" > "$work/$store_path/store.gno"
    sed "s/LOCAL_MERCHANT/$TAVERN_STORE_MERCHANT/" "$base/integrations/store/fixture.gno.in" > "$work/$guardian_path/local_fixture.gno"
  fi
  cp "$base/integrations/guardians/collections.gno" "$work/gno.land/r/tavern_offers/collections.gno"
else
  cp -R "$base/realms/guardians" "$work/gno.land/r/guardians"
  cp -R "$base/realms/stamps" "$work/gno.land/r/tavern_stamps"
fi
if [ "${TAVERN_PARTNER_LOCAL:-0}" = 1 ]; then
  chain_id=tavern-partners-local
  partner=gno.land/r/demo/foo721
  mkdir -p "$work/$partner"
  cp "$GNOROOT/examples/quarantined/$partner/foo721.gno" "$GNOROOT/examples/quarantined/$partner/gnomod.toml" "$work/$partner/"
  eventix=gno.land/r/jjoptimist/eventix
  mkdir -p "$work/$eventix"
  cp "$GNOROOT/examples/quarantined/$eventix/eventix.gno" "$GNOROOT/examples/quarantined/$eventix/gnomod.toml" "$work/$eventix/"
  cp "$base/integrations/partners/eventix/resale.gno" "$work/$eventix/"
  cp "$base/integrations/partners/collections.gno" "$work/gno.land/r/tavern_offers/"
  printf '%s\n' "${TAVERN_REVIEWER:-}" | grep -Eq '^g1[023456789acdefghjklmnpqrstuvwxyz]{38}$'
  sed "s/LOCAL_REVIEWER/$TAVERN_REVIEWER/g" "$base/integrations/partners/applications.gno" > "$work/gno.land/r/tavern_offers/applications.gno"
fi
touch "$work/gnowork.toml"
cd "$work"
case "${1:-check}" in
check)
  trap 'rm -rf "$work"' EXIT
  "$tools_dir/bin/gno" lint ./gno.land/r/tavern_stamps ./gno.land/r/tavern_offers
  "$tools_dir/bin/gno" test ./gno.land/r/tavern_stamps ./gno.land/r/tavern_offers
  ;;
node)
  shift
  exec "$tools_dir/bin/gnodev" local -home "$work" -chain-id "$chain_id" -node-rpc-listener "127.0.0.1:${TAVERN_NODE_PORT:-27657}" -no-web -no-watch -unsafe-api=false "$@"
  ;;
*) exit 2 ;;
esac
