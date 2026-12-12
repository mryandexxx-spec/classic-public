#!/usr/bin/env bash
# SPDX-License-Identifier: GPL-2.0-or-later
# Run from the extracted engine-source kit with a qualified Emscripten SDK.
# Modify engine/src/opl.c (or any other source) before invoking.
set -euo pipefail
test "$#" = 2 || { echo "usage: bash rebuild.sh /path/to/empty/output /path/to/runtime-source" >&2; exit 1; }
KIT="$(cd "$(dirname "$0")" && pwd)"
mkdir -p "$1"
OUT="$(cd "$1" && pwd)"
test -z "$(ls -A "$OUT")"
mkdir "$OUT/site"
RUNTIME="$(cd "$2" && pwd)"
SDK_SRC="$(dirname "$(command -v emcc)")"
python3 - "$RUNTIME" "$SDK_SRC" <<'PY'
import hashlib,json,sys
from pathlib import Path
runtime,sdk=map(Path,sys.argv[1:]);m=json.loads((runtime/"runtime-inventory.json").read_text())
for n,h in m.items():
    assert hashlib.sha256((runtime/n).read_bytes()).hexdigest()==h,n
    if n=="emscripten/AUTHORS":
        data=(runtime/n).read_bytes()
        assert hashlib.sha1(("blob "+str(len(data))+"\0").encode()+data).hexdigest()=="aa0e91eebc7ef73a4f56ea8ee59fdd32199d46b1"
    elif n.startswith("emscripten/"):
        assert hashlib.sha256((sdk/n.removeprefix("emscripten/")).read_bytes()).hexdigest()==h,n
print("R3 exact bundled runtime/SDK source match",len(m))
PY
export EMCC_LOCAL_PORTS="sdl2=$RUNTIME/SDL2"
export EM_PORTS="$OUT/ports"
# The port is built from the included SDL2 source in a fresh port directory.
for f in play.html play.mjs import.mjs input.mjs save.mjs offline.mjs game.webmanifest game-icon.svg sources.html mobile-ui.mjs mobile.css THIRD-PARTY-NOTICES.txt index.html probe.mjs; do
  cp "$KIT/shell/$f" "$OUT/site/"
done
cp "$KIT/engine/COPYING" "$OUT/site/COPYING"
cp "$KIT/shell/NOTICES.md" "$KIT/shell/licenses/LGPL-2.1.txt" "$OUT/site/"
bash "$KIT/shell/compile.sh" "$KIT/engine" "$KIT/shell" "$OUT/site"
python3 "$KIT/shell/package.py" "$OUT"
