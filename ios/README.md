# Rakkeb for iPhone

SwiftUI app (iOS 26+, iPhone, Swift 6). The free guide works fully offline: the native catalogue opens the same
3D guide as the web build, bundled locally in a web view.

## Build
```sh
cd ios
xcodegen generate            # Rakkeb.xcodeproj is generated from project.yml (git-ignored)
open Rakkeb.xcodeproj        # or:
xcodebuild test -project Rakkeb.xcodeproj -scheme Rakkeb \
  -destination 'platform=iOS Simulator,name=iPhone 17' CODE_SIGNING_ALLOWED=NO
```
A pre-build step runs `demo/build.sh` with `IOS=1`, which writes `Rakkeb/Web/` (git-ignored): `guide.html`, the
vendored three.js, GSAP and Geist (`demo/vendor/`, checked against `SHA256SUMS`) and `products.json`.

Thumbnails (`Rakkeb/Resources/Thumbs/`) are rendered from the web catalogue with `demo/tools/thumbs.sh`; rerun it
when a product is added or its look changes.

## Layout
- `Rakkeb/Catalogue/`: products, search by name or article number, room filter, resume card.
- `Rakkeb/Guide/`: the guide web view. Bundled files only; https links open in Safari.
- `Rakkeb/Progress/`: progress saved on the phone (Application Support), passed to the guide at document start and
  received back through the `progress` message handler, validated before it is stored.
- `Rakkeb/Design/Theme.swift`: the web design tokens (`demo/src/head.html`) in Swift.

Debug builds accept `-openProduct <id>` as a launch argument to open a guide directly.
