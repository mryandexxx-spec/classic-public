#!/usr/bin/env bash
# SPDX-License-Identifier: GPL-2.0-or-later
# Only run in the main-only archive job, after exact admission.
set -euo pipefail
test "$#" = 4
root="$(cd "$(dirname "$0")" && pwd)"
repo="$(jq -er .repository "$root/delivery-policy.json")"
test "$GITHUB_REPOSITORY" = "$repo"
test "$GITHUB_REF" = refs/heads/main
test "$GITHUB_SHA" = "$(gh api "repos/$repo/git/ref/heads/main" --jq .object.sha)"
classic="$1"; enhanced="$2"; work="$3"; proof_hash="$4"
test "$(sha256sum "$work/proof.json" | cut -d' ' -f1)" = "$proof_hash"
python3 "$root/delivery.py" check-input classic "$classic"
python3 "$root/delivery.py" check-input enhanced "$enhanced"
r3="$work/site/tyrian/archive/t01c-r3.zip"
python3 "$root/delivery.py" check-input r3 "$r3"
store="$(mktemp -d)"; trap 'rm -rf "$store"' EXIT
publish(){
  local kind="$1"; shift
  local tag target metadata name url file expected
  tag="$(jq -er --arg k "$kind" '.[$k].tag' "$root/delivery-policy.json")"
  target="$(jq -er --arg k "$kind" '.[$k].merged' "$root/delivery-policy.json")"
  # Do not overwrite any existing release/tag or asset. An exact completed
  # release is idempotent, a partial/unexpected release fails closed.
  if ! gh release view "$tag" --repo "$repo" --json isDraft,assets,tagName > "$store/$kind.json"; then
    if gh api "repos/$repo/git/ref/tags/$tag" > /dev/null 2>&1; then
      echo "unexpected pre-existing tag $tag"; exit 1
    fi
    gh release create "$tag" "$@" --repo "$repo" --target "$target" --title "$tag" --notes "Exact data-free CLASSIC experimental binary and corresponding source archive(s). Original Tyrian resources not included. Preserve for rollback and source availability. No warranty." --draft --prerelease --latest=false
    gh release view "$tag" --repo "$repo" --json isDraft,assets,tagName > "$store/$kind.json"
  fi
  test "$(gh api "repos/$repo/git/ref/tags/$tag" --jq .object.sha)" = "$target" || {
    # GitHub may create the release tag only when publishing the draft.
    test "$(jq -r .isDraft "$store/$kind.json")" = true
    if gh api "repos/$repo/git/ref/tags/$tag" >/dev/null 2>&1; then exit 1; fi
  }
  test "$(jq '.assets | length' "$store/$kind.json")" = "$#"
  for file in "$@"; do
    name="$(basename "$file")"; expected="$(sha256sum "$file" | cut -d' ' -f1)"
    # Metadata from GitHub is not enough: download exact uploaded bytes.
    gh release download "$tag" --repo "$repo" --pattern "$name" --output "$store/check-$name"
    test "$(sha256sum "$store/check-$name" | cut -d' ' -f1)" = "$expected"
    rm "$store/check-$name"
  done
  if test "$(jq -r .isDraft "$store/$kind.json")" = true; then
    gh release edit "$tag" --repo "$repo" --draft=false --prerelease --latest=false
  fi
  test "$(gh api "repos/$repo/git/ref/tags/$tag" --jq .object.sha)" = "$target"
  for file in "$@"; do
    name="$(basename "$file")"; expected="$(sha256sum "$file" | cut -d' ' -f1)"
    url="https://github.com/$repo/releases/download/$tag/$name"
    curl --fail --location --proto '=https' --proto-redir '=https' --max-time 60 --max-filesize 25000000 -o "$store/public-$name" "$url"
    test "$(sha256sum "$store/public-$name" | cut -d' ' -f1)" = "$expected"
    echo "Durable public exact asset PASS $tag/$name $expected"
    rm "$store/public-$name"
  done
}
# The previous corresponding source is still publicly downloadable, not
# merely present in the paired rollback archive.
prev_tag="$(jq -er .previous.tag "$root/delivery-policy.json")"
prev_target="$(jq -er .previous.merged "$root/delivery-policy.json")"
prev_asset="$(jq -er .previous.sourceAsset "$root/delivery-policy.json")"
prev_sha="$(jq -er .previous.sourceSha256 "$root/delivery-policy.json")"
test "$(gh api "repos/$repo/git/ref/tags/$prev_tag" --jq .object.sha)" = "$prev_target"
curl --fail --location --proto '=https' --proto-redir '=https' --max-time 60 --max-filesize 25000000 -o "$store/previous-source" "https://github.com/$repo/releases/download/$prev_tag/$prev_asset"
test "$(sha256sum "$store/previous-source" | cut -d' ' -f1)" = "$prev_sha"
echo "Durable previous corresponding source PASS $prev_tag/$prev_asset $prev_sha"
cp "$r3" "$store/classic-r3-qualified.zip"
cp "$classic" "$store/classic-r4-qualified.zip"
cp "$enhanced" "$store/te01-e1.3-r1-u1-qualified.zip"
publish r3 "$store/classic-r3-qualified.zip"
publish classic "$store/classic-r4-qualified.zip"
publish enhanced "$store/te01-e1.3-r1-u1-qualified.zip" "$work/te01-e1.3-r1-u1-paired.tar.gz" "$work/te01-e1.3-r1-u1-engine-source.tar.xz" "$work/proof.json"
