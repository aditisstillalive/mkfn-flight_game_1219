#!/usr/bin/env bash
# Regenerate screenshots/ from the game's own staged scenes (shots.json): render each ?shot= path in
# Chromium under a virtual display (WebGL needs one), then save it as a JPEG under the gate's 256 KiB.
# usage: tools/shoot.sh   (needs xvfb-run, ffmpeg and the make.fun judge-check tool)
set -euo pipefail
cd "$(dirname "$0")/.."
tmp=$(mktemp -d)
mapfile -t names < <(node -e 'for (const s of require("./shots.json")) console.log(s.name)')
mapfile -t paths < <(node -e 'for (const s of require("./shots.json")) console.log("/" + s.query)')
xvfb-run -a -s "-screen 0 1280x800x24" node ~/.makefun/tools/judge-check-xvfb.mjs game "${paths[@]}" --shots "$tmp" --wait 7000
rm -f screenshots/*
for i in "${!names[@]}"; do
  src=$(printf '%s/%02d.png' "$tmp" $((i + 1)))
  q=3
  while :; do
    ffmpeg -loglevel error -y -i "$src" -q:v $q "screenshots/${names[$i]}"
    [ "$(stat -c %s "screenshots/${names[$i]}")" -le 250000 ] && break
    q=$((q + 1))
  done
  echo "${names[$i]}: $(stat -c %s "screenshots/${names[$i]}") bytes (q $q)"
done
rm -rf "$tmp"
