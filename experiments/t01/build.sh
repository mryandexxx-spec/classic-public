#!/usr/bin/env bash
# SPDX-License-Identifier: GPL-2.0-or-later
# Full engine, no copyrighted game data; output is not a distributable release.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")" && pwd)"
test "$#" = 1 || { echo "provide an empty output directory" >&2; exit 1; }
OUT="$1"
mkdir -p "$OUT"
OUT="$(cd "$OUT" && pwd)"
test -z "$(ls -A "$OUT")" || { echo "output must be empty" >&2; exit 1; }
ENGINE=6f4b60c4d62652a826e78d003e1b69fdf55e2f4a
ENGINE_TREE=f18842e5b620ed3e3e064b513c96676f7d0d9143
SDK=d223ae73c6998296e3ab27cf81dc2c2c9fd383de
SDK_VERSION=6.0.0
SDK_RELEASE=772bb4648be4a897ca062d6adc65bc70223d2703
SDL_HASH=001738b610b42a8f8badfd6af3402f0a1a8601034adef0b8c702dd2b1951dc1b71b733a6779d97499b6f7314d226ec0c8dcffeb753f35a5c51e995ca20bdd459
WORK="$(mktemp -d "$OUT/.work.XXXXXX")"
trap 'rm -rf "$WORK"' EXIT
export GIT_TERMINAL_PROMPT=0
fetch_pin(){
  git init -q "$1"
  git -C "$1" -c credential.helper= fetch -q --depth=1 "$2" "$3"
  test "$(git -C "$1" rev-parse FETCH_HEAD)" = "$3"
}
fetch_pin "$WORK/engine-git" https://github.com/soltune/opentyrian-web.git "$ENGINE"
test "$(git -C "$WORK/engine-git" rev-parse 'FETCH_HEAD^{tree}')" = "$ENGINE_TREE"
git -C "$WORK/engine-git" ls-tree -r --name-only FETCH_HEAD src > "$WORK/src-list"
test "$(wc -l < "$WORK/src-list" | tr -d ' ')" = 102
if grep -Ev '^src/[^/]+\.[ch]$' "$WORK/src-list"; then
  echo "unexpected engine source inventory" >&2; exit 1
fi
mkdir "$WORK/engine"
git -C "$WORK/engine-git" archive FETCH_HEAD src COPYING | tar -xf - -C "$WORK/engine"
test ! -e "$WORK/engine/data"
python3 "$ROOT/patch-engine.py" "$WORK/engine"
fetch_pin "$WORK/emsdk" https://github.com/emscripten-core/emsdk.git "$SDK"
git -C "$WORK/emsdk" checkout -q --detach FETCH_HEAD
python3 - "$WORK/emsdk/emscripten-releases-tags.json" "$SDK_VERSION" "$SDK_RELEASE" <<'PY'
import json,sys
assert json.load(open(sys.argv[1]))['releases'][sys.argv[2]] == sys.argv[3]
PY
(
  cd "$WORK/emsdk"
  ./emsdk install "$SDK_VERSION"
  ./emsdk activate "$SDK_VERSION"
)
set +u
source "$WORK/emsdk/emsdk_env.sh"
set -u
emcc --version
emcc --version | head -1 | grep -F "$SDK_VERSION"
# AUTHORS is metadata at the exact Emscripten source commit, not necessarily
# shipped by the SDK binary distribution. Retrieve and verify only that text.
SDK_SRC="$WORK/emsdk/upstream/emscripten"
if ! test -f "$SDK_SRC/AUTHORS"; then
  curl --fail --location --proto '=https' --proto-redir '=https' --max-redirs 2 --max-time 25 --max-filesize 100000 \
    -o "$SDK_SRC/AUTHORS" https://raw.githubusercontent.com/emscripten-core/emscripten/afa15e0c56d1292e073c2c91bafc1d5e0cdf0dd3/AUTHORS
fi
test "$(git hash-object "$SDK_SRC/AUTHORS")" = aa0e91eebc7ef73a4f56ea8ee59fdd32199d46b1
PORT="$SDK_SRC/tools/ports/sdl2.py"
grep -F "VERSION = '2.32.10'" "$PORT"
grep -F "$SDL_HASH" "$PORT"
mkdir "$OUT/site"
cp "$ROOT/index.html" "$ROOT/probe.mjs" "$ROOT/play.html" "$ROOT/play.mjs" "$ROOT/import.mjs" "$ROOT/save.mjs" "$ROOT/input.mjs" "$ROOT/offline.mjs" "$ROOT/game.webmanifest" "$ROOT/game-icon.svg" "$ROOT/sources.html" "$ROOT/mobile-ui.mjs" "$ROOT/mobile.css" "$OUT/site/"
cp "$WORK/engine/COPYING" "$OUT/site/COPYING"
cp "$ROOT/NOTICES.md" "$ROOT/licenses/LGPL-2.1.txt" "$OUT/site/"
echo "engine=$ENGINE tree=$ENGINE_TREE sdk=$SDK release=$SDK_RELEASE"
export EM_PORTS="$WORK/ports"
bash "$ROOT/compile.sh" "$WORK/engine" "$ROOT" "$OUT/site"
test -s "$OUT/site/engine.js"
test -s "$OUT/site/engine.wasm"
test ! -e "$OUT/site/engine.data"
python3 - "$OUT/site" <<'PY'
import hashlib, pathlib, sys
for name in ['engine.js','engine.wasm']:
    b=(pathlib.Path(sys.argv[1])/name).read_bytes()
    print(name,len(b),hashlib.sha256(b).hexdigest())
PY
python3 "$ROOT/source-kit.py" "$WORK/engine" "$ROOT" "$WORK/emsdk/upstream/emscripten" "$EM_PORTS" "$OUT"
python3 "$ROOT/package.py" "$OUT"
# Demonstrate relink using the actual extracted source bundle, not the
# original checkout. Only a separate test copy of OPL is changed.
mkdir "$WORK/relink"
tar -xzf "$OUT/engine-source.tar.gz" -C "$WORK/relink"
tar -xzf "$OUT/runtime-source.tar.gz" -C "$WORK/relink"
printf '\nint classic_relink_marker(void) { return 2402; }\n' >> "$WORK/relink/source-kit/engine/src/opl.c"
CLASSIC_RELINK_TEST=1 bash "$WORK/relink/source-kit/rebuild.sh" "$OUT/relinked" "$WORK/relink/runtime-source"
node --input-type=module - "$OUT/site/engine.wasm" "$OUT/relinked/site/engine.wasm" <<'JS'
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
const [a,b]=process.argv.slice(2).map(p=>readFileSync(p));
if(createHash('sha256').update(a).digest('hex')===createHash('sha256').update(b).digest('hex'))throw Error('relink did not change binary');
if(!WebAssembly.validate(b))throw Error('relinked wasm invalid');
console.log('T01C modified OPL source-kit relink PASS',b.length);
JS
echo "T01A ENGINE BUILD PASS (data-free, not published)"
