# Rakkeb

Unofficial 3D assembly guides for flat-pack furniture. Look up a product by name or article number, watch a 3D demo
of the build, then follow it step by step, with the parts, screws and tools for each step drawn in place.

Not affiliated with IKEA. See `THIRD_PARTY_NOTICES.md`.

## What is here

| Folder | What it is |
| --- | --- |
| `demo/` | The guide: one HTML page built from `demo/src` (vanilla JS, three.js, GSAP). Each product is a catalogue entry plus a `build<Name>(K)` function that draws and animates it. |
| `ios/` | SwiftUI iPhone app. It bundles the guide for offline use; Pro adds a live camera assistant through the relay. See `ios/README.md`. |
| `relay/` | Cloudflare Worker behind Pro: Sign in with Apple sessions, App Store subscription checks, metered live time, and the model and voice calls. |

## Run it

```sh
# web guide
cd demo && ./build.sh && python3 -m http.server 8765
# open http://localhost:8765/rakkeb-lack.html#lack

# relay tests
cd relay && npm ci && npm test && npm run typecheck

# local relay (needs your own keys in the environment)
cd relay && META_API_KEY=... DEV_TOKEN=<16+ chars> npm run dev
```

## Status

The guide and the iPhone app work today. Pro is in progress: the production relay is not deployed yet.

## Licence

MIT, see `LICENSE`. Vendored libraries keep their own licences (`THIRD_PARTY_NOTICES.md`).
