#!/bin/sh
# Renders the catalogue thumbnails for the iOS app from the guide itself (same camera as the web catalogue), so a new
# product only needs a rerun. Run after ./build.sh, whenever a product's look changes:
#   ./tools/thumbs.sh
# Uses headless Chrome with software WebGL; the page loads three and gsap from cdnjs, so it needs the network.
# Writes ../ios/Rakkeb/Resources/Thumbs/<id>.jpg (480 px wide, JPEG).
set -eu
cd "$(dirname "$0")/.."
CHROME=${CHROME:-"/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"}
[ -x "$CHROME" ] || { echo "Chrome not found at $CHROME (set CHROME=...)" >&2; exit 1; }
OUTDIR=../ios/Rakkeb/Resources/Thumbs; mkdir -p "$OUTDIR"
WORK=$(mktemp -d "${TMPDIR:-/tmp}/rakkeb-thumbs.XXXXXX"); trap 'rm -rf "$WORK"' EXIT
"$CHROME" --headless=new --disable-gpu --use-angle=swiftshader --enable-unsafe-swiftshader --user-data-dir="$WORK/profile" \
  --window-size=1280,900 --virtual-time-budget=20000 --dump-dom "file://$PWD/rakkeb-lack.html" 2>/dev/null > "$WORK/dom.html"
python3 -I - "$WORK/dom.html" "$WORK" <<'PY'
import base64, re, sys
dom, work = sys.argv[1], sys.argv[2]
cards = re.findall(r'<a class="card[^"]*"[^>]*href="#([a-z0-9-]+)">\s*<div class="img"><img src="data:image/png;base64,([A-Za-z0-9+/=]+)"', open(dom).read())
if not cards: sys.exit("no thumbnails found in the page")
for pid, b64 in cards:
    open(f"{work}/{pid}.png", "wb").write(base64.b64decode(b64))
print(" ".join(pid for pid, _ in cards))
PY
for f in "$WORK"/*.png; do
  id=$(basename "$f" .png)
  sips -s format jpeg -s formatOptions 80 --resampleWidth 480 "$f" --out "$OUTDIR/$id.jpg" >/dev/null
done
# every product needs a real picture: a missing card or a blank WebGL frame (tiny JPEG) fails the run
node tools/export-catalogue.mjs "$WORK/products.json" >/dev/null
python3 -I - "$WORK/products.json" "$OUTDIR" <<'PY'
import json, os, sys
ids = [p["id"] for p in json.load(open(sys.argv[1]))["products"]]
bad = [i for i in ids if not os.path.exists(f"{sys.argv[2]}/{i}.jpg") or os.path.getsize(f"{sys.argv[2]}/{i}.jpg") < 4000]
if bad: sys.exit("missing or blank thumbnails: " + ", ".join(bad))
PY
echo "wrote $(ls "$OUTDIR" | wc -l | tr -d ' ') thumbnails to $OUTDIR"
