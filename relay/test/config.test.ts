/**
 * Plan section 11: static-token dev auth must never ship. Parses wrangler.jsonc and
 * fails if any environment would deploy it, or if staging loses its fail-closed pieces.
 */
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

/** Strips // and /* comments outside strings, then trailing commas. */
function parseJsonc(text: string): Record<string, unknown> {
  let out = "";
  let inString = false;
  for (let i = 0; i < text.length; i += 1) {
    const c = text[i];
    const next = text[i + 1];
    if (inString) {
      out += c;
      if (c === "\\") out += text[++i] ?? "";
      else if (c === '"') inString = false;
    } else if (c === '"') {
      inString = true;
      out += c;
    } else if (c === "/" && next === "/") {
      while (i < text.length && text[i] !== "\n") i += 1;
      out += "\n";
    } else if (c === "/" && next === "*") {
      i = text.indexOf("*/", i + 2) + 1;
    } else {
      out += c;
    }
  }
  return JSON.parse(out.replace(/,(\s*[}\]])/g, "$1")) as Record<string, unknown>;
}

const config = parseJsonc(readFileSync(join(dirname(fileURLToPath(import.meta.url)), "..", "wrangler.jsonc"), "utf8"));
type Section = { vars?: Record<string, unknown>; ratelimits?: { name: string; simple: { limit: number; period: number } }[]; workers_dev?: boolean; preview_urls?: boolean; observability?: { enabled?: boolean } };
const envs = (config.env ?? {}) as Record<string, Section>;
const sections: [string, Section][] = [["(top level)", config as Section], ...Object.entries(envs)];

describe("wrangler.jsonc", () => {
  for (const [name, section] of sections) {
    it(`${name} never deploys dev auth`, () => {
      expect(section.vars?.AUTH_MODE).not.toBe("dev");
      expect(section.vars ?? {}).not.toHaveProperty("DEV_TOKEN");
      // Secrets and the kill switch live in `wrangler secret`, never in vars.
      for (const secret of ["META_API_KEY", "DEEPGRAM_API_KEY", "SESSION_SECRET", "STAGING_ALLOWED_SUBS", "DISABLED"]) {
        expect(section.vars ?? {}).not.toHaveProperty(secret);
      }
    });
  }

  it("keeps the top level closed and private", () => {
    expect((config as Section).vars?.AUTH_MODE).toBeUndefined();
    expect(config.workers_dev).toBe(false);
    expect(config.preview_urls).toBe(false);
  });

  it("gives staging its auth mode, audience, limiters and no logs", () => {
    const staging = envs.staging;
    expect(staging?.vars?.AUTH_MODE).toBe("staging");
    expect(staging?.vars?.APPLE_AUDIENCE).toBe("com.joevenner.rakkeb");
    expect(staging?.ratelimits?.map((r) => r.name).sort()).toEqual(["RATE_LIMITER", "SESSION_LIMITER"]);
    // Cloudflare accepts only 10 or 60 second windows.
    for (const r of staging?.ratelimits ?? []) expect([10, 60]).toContain(r.simple.period);
    expect(staging?.preview_urls).toBe(false);
    expect(staging?.observability?.enabled).toBe(false);
  });
});
