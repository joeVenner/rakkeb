/**
 * Pointing markers in Muse's streamed answer.
 *
 * Design: when pointing helps, the model starts its reply with
 * `<point>short noun phrase</point>` and then the spoken answer. Leading (not
 * trailing) so the relay can start SAM after the first few tokens and run it in
 * parallel with the rest of the answer. Plain text instead of a tool call: at
 * `minimal` effort a tool call can end the turn and force a second round trip.
 *
 * The filter strips markers from the text stream (so they never reach captions or
 * TTS), holding back a partial `<poi…` that is split across deltas.
 */

const OPEN = "<point>";
const CLOSE = "</point>";
export const MAX_MARKERS = 2;
const MAX_PHRASE_CHARS = 60;

export interface FilterOutput {
  /** Text safe to show and speak. */
  readonly text: string;
  /** Noun phrases completed by this chunk (at most MAX_MARKERS per answer). */
  readonly markers: readonly string[];
}

/** Length of the longest suffix of `value` that is a proper prefix of `token`. */
function partialSuffix(value: string, token: string): number {
  const max = Math.min(value.length, token.length - 1);
  for (let n = max; n > 0; n -= 1) {
    if (token.startsWith(value.slice(value.length - n))) return n;
  }
  return 0;
}

/** Normalises a model-written phrase into a SAM concept prompt. */
export function cleanPhrase(raw: string): string | null {
  const phrase = raw
    .replace(/[^\p{L}\p{N}\s'-]/gu, " ")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
  if (phrase.length === 0 || phrase.length > MAX_PHRASE_CHARS) return null;
  return phrase;
}

export class PointMarkerFilter {
  #pending = "";
  #inMarker = false;
  #phrase = "";
  #count = 0;
  #emittedText = false;

  /** Feeds one delta; returns the text that can be released now and any finished markers. */
  push(delta: string): FilterOutput {
    this.#pending += delta;
    let text = "";
    const markers: string[] = [];
    for (;;) {
      if (this.#inMarker) {
        const end = this.#pending.indexOf(CLOSE);
        if (end === -1) {
          const keep = partialSuffix(this.#pending, CLOSE);
          this.#phrase += this.#pending.slice(0, this.#pending.length - keep);
          this.#pending = this.#pending.slice(this.#pending.length - keep);
          // A runaway marker (no close tag) is dropped rather than spoken.
          if (this.#phrase.length > MAX_PHRASE_CHARS * 2) this.#phrase = this.#phrase.slice(0, MAX_PHRASE_CHARS * 2);
          break;
        }
        this.#phrase += this.#pending.slice(0, end);
        this.#pending = this.#pending.slice(end + CLOSE.length);
        this.#inMarker = false;
        const phrase = cleanPhrase(this.#phrase);
        this.#phrase = "";
        if (phrase !== null && this.#count < MAX_MARKERS) {
          this.#count += 1;
          markers.push(phrase);
        }
        continue;
      }
      const start = this.#pending.indexOf(OPEN);
      if (start === -1) {
        const keep = partialSuffix(this.#pending, OPEN);
        text += this.#pending.slice(0, this.#pending.length - keep);
        this.#pending = this.#pending.slice(this.#pending.length - keep);
        break;
      }
      text += this.#pending.slice(0, start);
      this.#pending = this.#pending.slice(start + OPEN.length);
      this.#inMarker = true;
    }
    return { text: this.#tidy(text), markers };
  }

  /** Releases whatever is held at the end of the stream (an unfinished marker is dropped). */
  flush(): FilterOutput {
    const rest = this.#inMarker ? "" : this.#pending;
    this.#pending = "";
    this.#inMarker = false;
    this.#phrase = "";
    return { text: this.#tidy(rest), markers: [] };
  }

  /** Drops the space the model leaves after a leading marker, so captions start clean. */
  #tidy(text: string): string {
    if (this.#emittedText) return text;
    const trimmed = text.replace(/^\s+/, "");
    if (trimmed.length > 0) this.#emittedText = true;
    return trimmed;
  }
}

/** What the model replies, alone, when the words were not meant for it (see QUIET_INSTRUCTIONS). */
export const QUIET = "<quiet/>";
/** The marker as models actually write it: `<quiet/>`, `<quiet />`, `<QUIET>`. */
const QUIET_START = /^<quiet\s*\/?>/i;
/** A start that could still become the marker. */
const QUIET_PARTIAL = /^(?:<?|<q|<qu|<qui|<quie|<quiet\s*\/?)$/i;

/**
 * Holds the start of an answer until it is clear whether the model chose to stay quiet. Text passes through
 * unchanged once the start differs from `<quiet/>`; a quiet reply releases nothing at all.
 */
export class QuietGate {
  #held = "";
  #decision: "speak" | "quiet" | null = null;

  /** True once the answer began with the quiet marker. */
  get quiet(): boolean {
    return this.#decision === "quiet";
  }

  /** Feeds one delta; returns the text that can be passed on now. */
  push(delta: string): string {
    if (this.#decision === "speak") return delta;
    if (this.#decision === "quiet") return "";
    this.#held += delta;
    const lead = this.#held.trimStart();
    if (QUIET_START.test(lead)) {
      this.#decision = "quiet";
      this.#held = "";
      return "";
    }
    if (QUIET_PARTIAL.test(lead)) return ""; // still undecided (or only whitespace so far)
    this.#decision = "speak";
    const out = this.#held;
    this.#held = "";
    return out;
  }

  /** Releases a held start at the end of the stream (a bare `<qui` is spoken text, not the marker). */
  flush(): string {
    if (this.#decision !== null) return "";
    this.#decision = "speak";
    const out = this.#held;
    this.#held = "";
    return out;
  }
}
