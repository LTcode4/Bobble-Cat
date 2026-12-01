#!/usr/bin/env bash
# Subset the GenSenRounded2TW fonts to only the characters used in the game, as WOFF2.
# The full .otf files are 15MB each (60MB total) — far too big for mobile/4G.
#
# Requires: pip install fonttools brotli
# Re-run this whenever new Chinese UI text is added, then commit the .woff2 files.
# Characters not in the subset (e.g. unusual letters in player names) fall back to the
# next font in the CSS stack ('Noto Sans TC', sans-serif).
set -euo pipefail
cd "$(dirname "$0")/.."

FONT_DIR=src/css/fonts
CHARS_FILE=$(mktemp)

# Every non-ASCII character that appears in the source, plus printable ASCII and common
# full-width punctuation.
{
  cat index.html
  find src -type f \( -name '*.vue' -o -name '*.ts' -o -name '*.scss' -o -name '*.css' \) -print0 \
    | xargs -0 cat
  printf '%s' ' !"#$%&'"'"'()*+,-./0123456789:;<=>?@ABCDEFGHIJKLMNOPQRSTUVWXYZ[\]^_`abcdefghijklmnopqrstuvwxyz{|}~'
  printf '%s' '，。！？：；、「」『』（）《》〈〉【】…—～·．＋－×÷＝％＃＆＊＠０１２３４５６７８９'
} > "$CHARS_FILE"

for weight in R M B H; do
  pyftsubset "$FONT_DIR/GenSenRounded2TW-$weight.otf" \
    --text-file="$CHARS_FILE" \
    --flavor=woff2 \
    --layout-features='*' \
    --output-file="$FONT_DIR/GenSenRounded2TW-$weight.woff2"
  ls -lh "$FONT_DIR/GenSenRounded2TW-$weight.woff2"
done
rm -f "$CHARS_FILE"
