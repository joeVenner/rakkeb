#!/bin/sh
# Assemble the single-file artifact from src/ parts (order matters: copy → catalogue → state → kit → app).
set -eu
cd "$(dirname "$0")"
# DEV=1 adds the geometry audit (src/audit.js) and writes rakkeb-dev.html instead.
DEV=${DEV:-0}
if [ "$DEV" = 1 ]; then OUT=${OUT:-rakkeb-dev.html}; EXTRA=src/audit.js; else OUT=${OUT:-rakkeb-lack.html}; EXTRA=; fi
# OUT=name.html overrides the output (parallel agents each build their own dev page)
# IOS=1 writes the offline guide for the app into ../ios/Rakkeb/Web/ (generated, git-ignored): no network at all,
# so three, gsap and the fonts come from vendor/ (see vendor/SOURCES.txt), and the page hides the web chrome.
IOS=${IOS:-0}
IOSJS=; [ "$IOS" = 1 ] && IOSJS=src/ios.js # build mode, before app.js (see its header)
if [ "$IOS" = 1 ]; then
  [ "$DEV" = 1 ] && { echo "IOS=1 and DEV=1 are exclusive" >&2; exit 1; }
  WEB=../ios/Rakkeb/Web; mkdir -p "$WEB/fonts"; OUT=$WEB/guide.html
  (cd vendor && shasum -a 256 -c --quiet SHA256SUMS) || { echo "vendor/ files do not match SHA256SUMS" >&2; exit 1; }
  cp vendor/three.min.js vendor/gsap.min.js "$WEB/"; cp vendor/fonts/*.ttf vendor/fonts/OFL.txt "$WEB/fonts/"
fi
{
  if [ "$IOS" = 1 ]; then
    # the claude.ai publish adds the viewport meta to the web build; the app has to carry its own
    echo '<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">'
    # second layer under esc(): the bundled page may load only its own files and talk to nothing
    echo "<meta http-equiv=\"Content-Security-Policy\" content=\"default-src 'none'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self'; connect-src 'none'\">"
    grep -v 'fonts.googleapis.com' src/head.html; cat src/extra.css src/ios.css
  else
    cat src/head.html src/extra.css
  fi
  echo "</style>"
  cat src/markup.html
  if [ "$IOS" = 1 ]; then cat src/ios.html; fi
  if [ "$IOS" = 1 ]; then
    echo '<script>document.documentElement.classList.add("ios");</script>'
    echo '<script src="three.min.js"></script>'
    echo '<script src="gsap.min.js"></script>'
  else
    echo '<script src="https://cdnjs.cloudflare.com/ajax/libs/three.js/r128/three.min.js"></script>'
    echo '<script src="https://cdnjs.cloudflare.com/ajax/libs/gsap/3.12.5/gsap.min.js"></script>'
  fi
  echo '<script>'
  echo '(() => {'
  cat src/copy.js
  # after copy.js, whose first line is the "use strict" directive
  if [ "$IOS" = 1 ]; then echo '  const IOS = true;'; else echo '  const IOS = false;'; fi
  cat src/catalogue.js src/en.js src/catalogue2.js src/catalogue3.js src/catalogue4.js src/catalogue5.js src/catalogue6.js src/catalogue7.js src/catalogue8.js src/catalogue9.js src/catalogue10.js src/catalogue11.js src/catalogue12.js src/catalogue13.js src/catalogue14.js src/catalogue15.js src/catalogue16.js src/catalogue17.js src/catalogue18.js src/state.js src/kit.js src/kit2.js src/kit3.js src/kit4.js src/kit5.js src/kit6.js src/kit7.js src/kit8.js src/kit9.js src/kit10.js src/kit11.js src/kit12.js src/kit13.js src/kit14.js src/kit15.js src/kit16.js src/kit17.js src/kit18.js $IOSJS src/app.js $EXTRA
  echo '})();'
  echo '</script>'
} > "$OUT"
CHECKDIR=$(mktemp -d "${TMPDIR:-/tmp}/rakkeb-check.XXXXXX"); CHECK="$CHECKDIR/check.js"
trap 'rm -rf "$CHECKDIR"' EXIT
awk '/^<script>$/{f=1;next}/^<\/script>/{f=0}f' "$OUT" > "$CHECK"
node --check "$CHECK"
# r11: warn (never fail) on a `//` comment followed by a label on the same line: everything after `//` is comment, so
# the label is gone (KALLAX step 1 lost one this way)
if grep -nE '//.*\{ *html:' src/*.js >&2; then echo "warning: a // comment hides a label on the line printed above" >&2; fi
echo "built $OUT ($(wc -c < "$OUT") bytes)"
if [ "$IOS" = 1 ]; then
  # offline means offline: nothing in the page may load from the network (links in data are fine)
  if grep -nE '<(script|link)[^>]*(src|href)="https?:' "$OUT" >&2; then echo "IOS build loads from the network (above)" >&2; exit 1; fi
  node tools/export-catalogue.mjs "$WEB/products.json"
fi
