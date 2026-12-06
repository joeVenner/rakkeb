#!/usr/bin/env bash
# Local `wrangler dev` for the relay spike. NOT a deploy script.
# Keys come from this shell's environment (load them from your own secret store); nothing is
# written to disk and nothing is printed. Wrangler passes them to the Worker via
# CLOUDFLARE_INCLUDE_PROCESS_ENV; the rest of the shell's environment is dropped first.
# Usage: META_API_KEY=... [DEEPGRAM_API_KEY=...] DEV_TOKEN=<16+ chars> bash scripts/dev.sh [port]
set -euo pipefail
cd "$(dirname "$0")/.."

META_API_KEY="${META_API_KEY:-}"
DEEPGRAM_API_KEY="${DEEPGRAM_API_KEY:-}"
if [[ -z "$META_API_KEY" ]]; then echo "Set META_API_KEY." >&2; exit 1; fi
if [[ -z "$DEEPGRAM_API_KEY" ]]; then echo "No DEEPGRAM_API_KEY: /v1/tts will answer 503." >&2; fi
if [[ -z "${DEV_TOKEN:-}" || ${#DEV_TOKEN} -lt 16 ]]; then echo "Set DEV_TOKEN (16+ chars); the probe sends the same value." >&2; exit 1; fi

# Drop every other exported variable so the Worker sees only these (wrangler forwards the whole process
# environment). Unsetting instead of `env -i KEY=value` keeps the keys off every command line.
export META_API_KEY DEEPGRAM_API_KEY DEV_TOKEN AUTH_MODE=dev CLOUDFLARE_INCLUDE_PROCESS_ENV=true WRANGLER_SEND_METRICS=false
export TMPDIR="${TMPDIR:-/tmp}"
for name in $(compgen -e); do
  case "$name" in
    PATH|HOME|TMPDIR|META_API_KEY|DEEPGRAM_API_KEY|DEV_TOKEN|AUTH_MODE|CLOUDFLARE_INCLUDE_PROCESS_ENV|WRANGLER_SEND_METRICS) ;;
    *) unset "$name" 2>/dev/null || true ;;
  esac
done
exec npx wrangler dev --local --ip 127.0.0.1 --port "${1:-8787}"
