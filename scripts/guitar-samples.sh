#!/usr/bin/env bash
# Makes public/samples/guitar from real acoustic guitar recordings (tonejs-instruments,
# CC BY 3.0). One note every 3 semitones, the start's silence cut, 3.5 s long with a
# fade, mono: small enough for the app. Run once: bash scripts/guitar-samples.sh
set -euo pipefail
cd "$(dirname "$0")/.."
tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT
(cd "$tmp" && npm pack -q tonejs-instrument-guitar-acoustic-mp3@1.1.2 >/dev/null && tar xzf ./*.tgz)
out=public/samples/guitar
rm -rf "$out" && mkdir -p "$out"
for n in E2 G2 As2 Cs3 E3 G3 As3 Cs4 E4 G4 As4 Cs5; do
  ffmpeg -v error -i "$tmp/package/$n.mp3" -ac 1 \
    -af "silenceremove=start_periods=1:start_threshold=-50dB,atrim=0:3.5,afade=t=out:st=2.5:d=1" \
    -c:a libmp3lame -q:a 6 "$out/$n.mp3"
done
du -sh "$out"
