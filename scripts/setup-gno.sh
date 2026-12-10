#!/bin/sh
set -eu
root=$(CDPATH= cd -- "$(dirname -- "$0")/.." && pwd)
tools="$root/.tools"
revision=9c8eb132e483d6fd324d92c193e629ad65a98a37
case "${1:-}" in
  --onyx) tools="$tools/onyx"; revision=296f29ac3a70e2110bdc84c0975aa43625b31132 ;;
  "") ;;
  *) echo "Usage: setup-gno.sh [--onyx]" >&2; exit 2 ;;
esac
source_dir="$tools/gno"
command -v go >/dev/null || { echo "Install Go 1.25.9 or later, then retry." >&2; exit 1; }
mkdir -p "$source_dir" "$tools/bin"
if [ ! -d "$source_dir/.git" ]; then
  git -C "$source_dir" init -q
fi
if ! git -C "$source_dir" cat-file -e "$revision^{commit}" 2>/dev/null; then
  git -C "$source_dir" fetch --depth=1 "${GNO_GIT_SOURCE:-https://github.com/gnolang/gno.git}" "$revision"
fi
git -C "$source_dir" checkout --quiet --detach "$revision"
test "$(git -C "$source_dir" rev-parse HEAD)" = "$revision"
test -z "$(git -C "$source_dir" status --porcelain --untracked-files=no)" || { echo "The pinned Gno checkout has modified sources." >&2; exit 1; }
(cd "$source_dir" && go build -o "$tools/bin/gno" ./gnovm/cmd/gno && go build -o "$tools/bin/gnokey" ./gno.land/cmd/gnokey)
(cd "$source_dir/contribs/gnodev" && go build -o "$tools/bin/gnodev" .)
echo "Gno tools ready at $revision"
