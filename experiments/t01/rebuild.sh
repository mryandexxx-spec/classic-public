#!/usr/bin/env bash
# SPDX-License-Identifier: GPL-2.0-or-later
# Run from the extracted engine-source kit with a qualified Emscripten SDK.
# Modify engine/src/opl.c (or any other source) before invoking.
set -euo pipefail
test "$#" = 1 || { echo "usage: bash rebuild.sh /path/to/empty/output" >&2; exit 1; }
KIT="$(cd "$(dirname "$0")" && pwd)"
mkdir -p "$1"
OUT="$(cd "$1" && pwd)"
test -z "$(ls -A "$OUT")"
mkdir "$OUT/site"
for f in play.html play.mjs import.mjs input.mjs save.mjs offline.mjs game.webmanifest game-icon.svg index.html probe.mjs; do
  cp "$KIT/shell/$f" "$OUT/site/"
done
cp "$KIT/engine/COPYING" "$OUT/site/COPYING"
cp "$KIT/shell/NOTICES.md" "$KIT/shell/licenses/LGPL-2.1.txt" "$OUT/site/"
bash "$KIT/shell/compile.sh" "$KIT/engine" "$KIT/shell" "$OUT/site"
python3 "$KIT/shell/package.py" "$OUT"
