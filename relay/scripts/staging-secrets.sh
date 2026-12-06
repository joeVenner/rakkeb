#!/usr/bin/env bash
# Sets the staging Worker's secrets from this shell's environment (load them from your own secret
# store). Values go through a pipe into `wrangler secret put` only: nothing is printed, logged or
# written to disk.
# Usage: bash scripts/staging-secrets.sh keys|session-secret|allowlist|pause|resume
#   keys            META_API_KEY, DEEPGRAM_API_KEY from the environment
#   session-secret  a fresh 256-bit SESSION_SECRET (rotating it signs everyone out)
#   allowlist       STAGING_ALLOWED_SUBS from the environment (comma-separated Apple ids)
#   pause | resume  the DISABLED kill switch
set -euo pipefail
cd "$(dirname "$0")/.."

# put NAME VALUE: the value reaches wrangler on stdin, never as an argument.
put() {
  if [[ -z "$2" ]]; then echo "Refusing to set $1 to an empty value." >&2; exit 1; fi
  # wrangler gets PATH, HOME, TMPDIR and Cloudflare's own settings only, not the other keys in this shell
  printf '%s' "$2" | (
    for name in $(compgen -e); do
      case "$name" in PATH|HOME|TMPDIR|CLOUDFLARE_*|WRANGLER_*) ;; *) unset "$name" 2>/dev/null || true ;; esac
    done
    exec npx wrangler secret put "$1" --env staging
  ) >/dev/null
  echo "Set $1."
}

from_env() {
  if [[ -z "${!1:-}" ]]; then echo "Set $1." >&2; exit 1; fi
  put "$1" "${!1}"
}

case "${1:-}" in
  keys)
    from_env META_API_KEY
    from_env DEEPGRAM_API_KEY
    ;;
  session-secret) put SESSION_SECRET "$(openssl rand -base64 32 | tr -d '\n')" ;;
  allowlist) from_env STAGING_ALLOWED_SUBS ;;
  pause) put DISABLED true ;;
  resume) put DISABLED false ;;
  *) echo "Usage: $0 keys|session-secret|allowlist|pause|resume" >&2; exit 2 ;;
esac
