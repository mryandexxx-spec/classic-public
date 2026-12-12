#!/usr/bin/env bash
# SPDX-License-Identifier: GPL-2.0-or-later
# One compiler recipe, used both by the normal build and source-kit relink.
set -euo pipefail
test "$#" = 3
ENGINE="$(cd "$1" && pwd)"
SHELLROOT="$(cd "$2" && pwd)"
mkdir -p "$3"
SITE="$(cd "$3" && pwd)"
test ! -e "$ENGINE/data"
emcc --version | head -1 | grep -F '6.0.0 (afa15e0c56d1292e073c2c91bafc1d5e0cdf0dd3)'
EXPORTS=_main,_t01_render,_t01_frame,_t01_rng,_t01_input,_t01_episode_mask,_vpad_set_key,_t01_save_valid,_t01_menu_tap,_t01_action_scancode
if test -n "${CLASSIC_RELINK_TEST:-}"; then EXPORTS="$EXPORTS,_classic_relink_marker"; fi
cd "$ENGINE"
emcc src/*.c "$SHELLROOT/probe.c" -I src \
  -DTARGET_UNIX -DNDEBUG -DTYRIAN_DIR='"/data"' \
  -std=gnu11 -Wno-implicit-function-declaration -O2 \
  -sUSE_SDL=2 -sASYNCIFY=1 -sASYNCIFY_STACK_SIZE=262144 \
  -sINITIAL_MEMORY=67108864 -sALLOW_MEMORY_GROWTH=1 -sMAXIMUM_MEMORY=268435456 \
  -sSTACK_SIZE=1048576 -sFORCE_FILESYSTEM=1 -lidbfs.js \
  -sEXIT_RUNTIME=0 -sMODULARIZE=1 -sEXPORT_NAME=createT01Engine \
  -sENVIRONMENT=web -sINVOKE_RUN=0 -sEMIT_EMSCRIPTEN_LICENSE=1 \
  -sEXPORTED_RUNTIME_METHODS=FS,HEAPU8,callMain,ccall \
  -sEXPORTED_FUNCTIONS="$EXPORTS" \
  -Wl,-Map="$SITE/../link.map" -o "$SITE/engine.js"
test -s "$SITE/engine.js" && test -s "$SITE/engine.wasm" && test -s "$SITE/../link.map"
test ! -e "$SITE/engine.data"
