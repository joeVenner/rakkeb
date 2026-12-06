<div align="center">

# Rakkeb

**Every part, in the right order.**

Unofficial 3D assembly guides for flat-pack furniture: watch the piece come together in 3D, then build it step by
step with a live assistant that sees your parts through the camera.

[![License: MIT](https://img.shields.io/badge/license-MIT-c4532c.svg)](LICENSE)
![Web](https://img.shields.io/badge/web-three.js%20r128-1f1f1f.svg)
![iOS](https://img.shields.io/badge/iOS-26%2B%20%C2%B7%20Swift%206-1f1f1f.svg)
![Relay](https://img.shields.io/badge/relay-Cloudflare%20Workers-1f1f1f.svg)
![Guides](https://img.shields.io/badge/guides-22-1f1f1f.svg)

[Demo](#demo) · [Features](#features) · [Architecture](#architecture) · [Getting started](#getting-started) · [Status](#status)

</div>

---

## Demo

https://github.com/user-attachments/assets/f6f83160-0221-4fb8-a024-6de76fb2756a

<details>
<summary><b>The web guide</b>: catalogue, article lookup and a 3D guide, recorded locally</summary>

https://github.com/user-attachments/assets/1a9528f7-3753-44b1-be39-64ee98ae35ad

</details>

## Why

Paper manuals are drawings without words. The hard part is rarely the screw: it is knowing which way a panel faces,
which of three similar screws goes where, and whether a step was right before the next one hides it. Rakkeb turns
each manual into an animated, inspectable 3D build and pairs it with an assistant that can look at your actual parts.

## Features

**Guides (free, works offline)**
- **22 products, 675 mapped parts.** Each guide is drawn and animated in code from the official assembly manual:
  panels, dowels, cam locks, screws and the tools for every step.
- **Find by article number.** Type the 8-digit number from the box label, or a product name.
- **Demo and guided build.** Watch the whole assembly, then go step by step with parts, quantities, part numbers,
  tools, task rings and progress that survives a reload.
- **Faithful details.** Screws turn the right way, parts wait on the floor until they are used, holes are marked on
  the part that hosts them, and every guide links to the official PDF.

**Rakkeb Pro (iPhone, subscription)**
- **Live call.** Point the camera at your parts and talk. The assistant answers by voice, points to parts on screen
  and can be interrupted mid-sentence.
- **Check my step.** It compares the camera view with the current step before you move on.
- **Live borders.** Recognised parts stay outlined as the camera moves.
- **Private by design.** Speech is recognised on the device. Camera frames go to the relay only for the turn being
  answered and are not stored.

## Architecture

```mermaid
flowchart LR
  subgraph Phone["iPhone app (SwiftUI)"]
    Cat[Native catalogue] --> Guide[3D guide in a web view<br/>bundled, offline]
    Pro[Pro live call<br/>camera and on-device speech]
    Store[StoreKit 2]
  end
  subgraph Web["Web guide (demo/)"]
    Page[Single HTML page<br/>three.js and GSAP]
  end
  Pro -- "session token" --> Auth
  Store -- "transaction id" --> Sub
  subgraph Relay["Relay (Cloudflare Worker)"]
    Auth[Sign in with Apple<br/>sessions and rate limits]
    Sub[App Store Server API<br/>entitlements]
    Meter[(D1 usage meter)]
    Calls[Model, segmentation<br/>and voice calls]
  end
  Auth --> Sub --> Meter --> Calls
  Calls --> Muse[Meta Muse Spark]
  Calls --> SAM[Meta SAM]
  Calls --> Aura[Deepgram Aura]
```

| Folder | What it is |
| --- | --- |
| [`demo/`](demo) | The guide. Plain JavaScript in `demo/src`, concatenated by `build.sh` into one HTML file. A product is data (`catalogueN.js`) plus a `build<Name>(K)` function (`kitN.js`) on a shared three.js stage (`kit.js`). |
| [`ios/`](ios) | SwiftUI app generated with XcodeGen. Bundles the guide for offline use and adds the native catalogue, progress, the Pro live call and the paywall. See [`ios/README.md`](ios/README.md). |
| [`relay/`](relay) | TypeScript Worker behind Pro: `/v1/session`, `/v1/subscription`, `/v1/turn`, `/v1/check-step`, `/v1/parts-check`, `/v1/segment`, `/v1/tts`. Every check fails closed, covered by 142 Vitest tests. |

## Getting started

**Requirements:** a POSIX shell and Python 3 for the web guide, a current Node LTS for the relay, and Xcode 26 with
[XcodeGen](https://github.com/yonaskolb/XcodeGen) for the app.

### Web guide

```sh
cd demo
./build.sh                      # writes rakkeb-lack.html and syntax-checks it
python3 -m http.server 8765
open "http://localhost:8765/rakkeb-lack.html#lack"
```

No package manager is needed. The web build loads three.js and GSAP from cdnjs; the app uses the vendored copies in
`demo/vendor`.

### iPhone app

```sh
cd ios
xcodegen generate
xcodebuild test -project Rakkeb.xcodeproj -scheme Rakkeb \
  -destination 'platform=iOS Simulator,name=iPhone 17' CODE_SIGNING_ALLOWED=NO
```

Release builds leave the relay URL empty, so Pro stays hidden and the app is a free, offline guide.

### Relay

```sh
cd relay
npm ci
npm test && npm run typecheck
META_API_KEY=... DEV_TOKEN=<16+ characters> npm run dev    # local only, dev auth
```

Keys are read from the environment and never written to disk. Production also needs `SESSION_SECRET`,
`ACCOUNT_TOKEN_SECRET`, an App Store Server API key and a D1 database (`relay/schema/d1.sql`); see the comments in
[`relay/wrangler.jsonc`](relay/wrangler.jsonc).

## Adding a product

1. Start from the official assembly PDF and the product page (dimensions, article number, price).
2. Add `demo/src/catalogueN.js` (steps, parts, tools) and `demo/src/kitN.js` (the `build<Name>(K)` function), then
   register both in `demo/build.sh`.
3. Follow the build contract in `kit.js`: `reset()` must restore every transform a step or the demo changes.
4. Check the demo and every step in a browser, then rerun `demo/tools/thumbs.sh` for the app thumbnail.

## Status

| Area | State |
| --- | --- |
| Web guide, 22 products | Working |
| iPhone app, offline guide | Working |
| Pro live call (staging relay) | Working, invite only |
| Subscriptions, weekly and monthly | Built and tested; production relay not deployed yet |
| Account deletion, App Store server notifications | Planned |

## Contributing

Issues and pull requests are welcome. Keep changes small, run the relay tests and `demo/build.sh` before opening a
pull request, and use [Conventional Commits](https://www.conventionalcommits.org/). Never commit keys; use environment
variables.

## Licence and disclaimer

Rakkeb's code is released under the [MIT licence](LICENSE). Vendored libraries keep their own licences, listed in
[`THIRD_PARTY_NOTICES.md`](THIRD_PARTY_NOTICES.md).

Rakkeb is an independent project and is not affiliated with, endorsed by or sponsored by IKEA. Product names are
trademarks of Inter IKEA Systems B.V. and are used only to identify the products a guide covers.
