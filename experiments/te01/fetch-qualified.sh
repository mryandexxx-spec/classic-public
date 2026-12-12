#!/usr/bin/env bash
# SPDX-License-Identifier: GPL-2.0-or-later
set -euo pipefail
test "$#" = 2
kind="$1"; output="$2"
root="$(cd "$(dirname "$0")" && pwd)"
policy="$root/delivery-policy.json"
repo="$(jq -er .repository "$policy")"
test "$GITHUB_REPOSITORY" = "$repo"
case "$kind" in r3|classic|enhanced|previous) ;; *) exit 1 ;; esac
id="$(jq -r --arg k "$kind" '.[$k].id' "$policy")"
tag="$(jq -er --arg k "$kind" '.[$k].tag' "$policy")"
asset="$(jq -er --arg k "$kind" '.[$k].asset' "$policy")"
tmp="$(mktemp)"; trap 'rm -f "$tmp"' EXIT
# Read exact CI artifact while retained, otherwise durable public release.
# Never accept a rebuilt or "latest" package.
if [[ "$id" =~ ^[0-9]+$ ]] && timeout 45s gh api "repos/$repo/actions/artifacts/$id/zip" > "$tmp"; then
  :
else
  curl --fail --location --proto '=https' --proto-redir '=https' --max-time 60 --max-filesize 25000000 -o "$tmp" "https://github.com/$repo/releases/download/$tag/$asset"
fi
python3 "$root/delivery.py" check-input "$kind" "$tmp"
test ! -e "$output"
mv "$tmp" "$output"
