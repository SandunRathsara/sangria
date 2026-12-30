#!/usr/bin/env bash
# Regenerate assets/icons/*.png from assets/icon.svg. Run after editing the SVG.
# Needs rsvg-convert (librsvg). The PNGs are committed, so builds do not.
# web/public/icon.svg is a separate, simplified drawing for small sizes.
set -euo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")/../assets"
mkdir -p icons

rsvg-convert -w 192 -h 192 icon.svg -o icons/icon-192.png
rsvg-convert -w 512 -h 512 icon.svg -o icons/icon-512.png

# Maskable: square tile, no edge light, artwork shrunk into the safe zone.
sed -e 's/<g id="tile"[^>]*>/<g>/' \
  -e 's/<g id="art">/<g transform="translate(512 512) scale(.9) translate(-512 -512)">/' \
  -e '/<rect id="edge"/d' icon.svg |
  rsvg-convert -w 512 -h 512 -o icons/icon-maskable-512.png
