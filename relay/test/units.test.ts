import { describe, expect, it } from "vitest";
import { checkJpeg, readJpegSize } from "../src/lib/image";
import { rasterToPolygons, simplifyClosed, type Raster } from "../src/lib/polygon";
import { cleanPhrase, MAX_MARKERS, PointMarkerFilter, QuietGate } from "../src/marker";
import { assertStandardModel } from "../src/meta";
import { fallbackSummary, mapSettledLimited, partStatus, type PartCount } from "../src/routes/partsCheck";
import { parseVerdict } from "../src/routes/checkStep";
import { fixtureBase64 } from "./helpers";

function feed(deltas: readonly string[]): { text: string; markers: string[] } {
  const filter = new PointMarkerFilter();
  let text = "";
  const markers: string[] = [];
  for (const d of deltas) {
    const out = filter.push(d);
    text += out.text;
    markers.push(...out.markers);
  }
  text += filter.flush().text;
  return { text, markers };
}

describe("PointMarkerFilter", () => {
  it("extracts a leading marker split across deltas (real Muse split)", () => {
    const out = feed(["<point>L", "-shaped silver tool</point> It's at the top right of", " the photo."]);
    expect(out.markers).toEqual(["l-shaped silver tool"]);
    expect(out.text).toBe("It's at the top right of the photo.");
  });

  it("holds a partial open tag split at every character", () => {
    const source = "<point>cam lock</point>Turn it clockwise.";
    const out = feed([...source]);
    expect(out.markers).toEqual(["cam lock"]);
    expect(out.text).toBe("Turn it clockwise.");
  });

  it("passes text without markers, including a lone '<'", () => {
    expect(feed(["Use 2 < 3 screws", " here."])).toEqual({ text: "Use 2 < 3 screws here.", markers: [] });
  });

  it(`caps markers at ${MAX_MARKERS.toString()} and never speaks extra ones`, () => {
    const out = feed(["<point>a dowel</point><point>a screw</point><point>a panel</point>Here."]);
    expect(out.markers).toEqual(["a dowel", "a screw"]);
    expect(out.text).toBe("Here.");
  });

  it("drops an unfinished marker at the end", () => {
    expect(feed(["Look here <point>the hex k"])).toEqual({ text: "Look here ", markers: [] });
  });

  it("cleans phrases for SAM", () => {
    expect(cleanPhrase("  The **Allen** key! ")).toBe("the allen key");
    expect(cleanPhrase("***")).toBeNull();
  });
});

describe("QuietGate", () => {
  const run = (deltas: readonly string[]): { text: string; quiet: boolean } => {
    const gate = new QuietGate();
    const text = deltas.map((d) => gate.push(d)).join("") + gate.flush();
    return { text, quiet: gate.quiet };
  };

  it("swallows a quiet reply split across deltas", () => {
    expect(run([" <qu", "iet", "/>"])).toEqual({ text: "", quiet: true });
    expect(run(["<quiet/>", " sorry"])).toEqual({ text: "", quiet: true });
    expect(run(["<quiet ", "/>."])).toEqual({ text: "", quiet: true });
    expect(run(["<QUIET>"])).toEqual({ text: "", quiet: true });
  });

  it("passes an answer through unchanged, point markers included", () => {
    expect(run(["<point>allen key</point>", "Top right."])).toEqual({ text: "<point>allen key</point>Top right.", quiet: false });
    expect(run(["Next, ", "push the dowels in."])).toEqual({ text: "Next, push the dowels in.", quiet: false });
  });

  it("releases a held start that never became the marker", () => {
    expect(run(["<qui"])).toEqual({ text: "<qui", quiet: false });
    expect(run(["  "])).toEqual({ text: "  ", quiet: false });
  });
});

describe("JPEG checks", () => {
  it("reads the fixture size", () => {
    const check = checkJpeg(fixtureBase64("parts-a.jpg"));
    expect(check).toMatchObject({ ok: true, info: { width: 1024, height: 682 } });
  });

  it("rejects images over 1024 px", () => {
    const bytes = new Uint8Array(32);
    bytes.set([0xff, 0xd8, 0xff, 0xc0, 0x00, 0x11, 0x08, 0x07, 0xd0, 0x07, 0xd0]); // 2000 x 2000
    bytes.set([0xff, 0xd9], 30);
    expect(readJpegSize(bytes)).toEqual({ width: 2000, height: 2000 });
    const check = checkJpeg(btoa(String.fromCharCode(...bytes)));
    expect(check.ok).toBe(false);
  });

  it("rejects a JPEG header without an end marker (a faked size)", () => {
    const bytes = new Uint8Array(32);
    bytes.set([0xff, 0xd8, 0xff, 0xc0, 0x00, 0x11, 0x08, 0x00, 0x01, 0x00, 0x01]); // claims 1 x 1
    expect(checkJpeg(btoa(String.fromCharCode(...bytes)))).toMatchObject({ ok: false, reason: "image is not a complete JPEG" });
  });

  it("rejects non-JPEG and non-base64 input", () => {
    expect(checkJpeg(btoa("\x89PNG\r\n\x1a\n000000000000")).ok).toBe(false);
    expect(checkJpeg("%%%not base64%%%").ok).toBe(false);
  });
});

describe("polygons", () => {
  function disc(size: number): Raster {
    const data = new Uint8Array(size * size);
    const r = size / 2;
    for (let y = 0; y < size; y += 1) for (let x = 0; x < size; x += 1) data[y * size + x] = (x + 0.5 - r) ** 2 + (y + 0.5 - r) ** 2 <= r * r ? 1 : 0;
    return { data, width: size, height: size };
  }

  it("outlines a square as 4 corners in source pixels", () => {
    const data = new Uint8Array(100);
    for (let y = 2; y < 8; y += 1) for (let x = 3; x < 7; x += 1) data[y * 10 + x] = 1;
    const [polygon] = rasterToPolygons({ data, width: 10, height: 10 }, { left: 100, top: 50, right: 110, bottom: 60, scaleX: 1, scaleY: 1 });
    expect(polygon).toHaveLength(4);
    const xs = (polygon ?? []).map((p) => p[0]);
    const ys = (polygon ?? []).map((p) => p[1]);
    expect([Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)]).toEqual([103, 107, 52, 58]);
  });

  it("caps vertex count on a large disc", () => {
    const [polygon] = rasterToPolygons(disc(400), { left: 0, top: 0, right: 400, bottom: 400, scaleX: 1, scaleY: 1 }, { maxRegions: 1, minRegionShare: 0, maxPoints: 24, epsilon: 0.5 });
    expect(polygon?.length).toBeLessThanOrEqual(24);
    expect(polygon?.length).toBeGreaterThanOrEqual(8);
  });

  it("keeps separate regions and drops specks", () => {
    const data = new Uint8Array(400);
    for (let y = 0; y < 8; y += 1) for (let x = 0; x < 8; x += 1) data[y * 20 + x] = 1; // 64 px
    for (let y = 10; y < 16; y += 1) for (let x = 10; x < 16; x += 1) data[y * 20 + x] = 1; // 36 px
    data[19 * 20 + 19] = 1; // 1 px speck
    const polygons = rasterToPolygons({ data, width: 20, height: 20 }, { left: 0, top: 0, right: 20, bottom: 20, scaleX: 1, scaleY: 1 });
    expect(polygons).toHaveLength(2);
  });

  it("returns short polygons unchanged", () => {
    expect(simplifyClosed([[0, 0], [1, 0], [0, 1]], 1, 64)).toHaveLength(3);
  });

  it("returns nothing for an empty mask", () => {
    expect(rasterToPolygons({ data: new Uint8Array(16), width: 4, height: 4 }, { left: 0, top: 0, right: 4, bottom: 4, scaleX: 1, scaleY: 1 })).toEqual([]);
  });
});

describe("model allow-list", () => {
  it("allows only Standard-tier Muse 1.3 and SAM 3.1", () => {
    expect(() => assertStandardModel("muse-spark-1.3")).not.toThrow();
    expect(() => assertStandardModel("sam-3.1")).not.toThrow();
    expect(() => assertStandardModel("muse-spark-1.3-contributor")).toThrow();
    expect(() => assertStandardModel("muse-spark-1.2")).toThrow();
  });
});

describe("parts-check helpers", () => {
  it("maps counts to statuses", () => {
    expect(partStatus(4, 4)).toBe("ok");
    expect(partStatus(4, 3)).toBe("missing");
    expect(partStatus(4, 5)).toBe("extra");
    expect(partStatus(4, null)).toBe("unknown");
  });

  it("limits concurrency and keeps order", async () => {
    let inFlight = 0;
    let peak = 0;
    const settled = await mapSettledLimited([1, 2, 3, 4, 5, 6], 4, async (n) => {
      inFlight += 1;
      peak = Math.max(peak, inFlight);
      await new Promise((r) => setTimeout(r, 5));
      inFlight -= 1;
      if (n === 3) throw new Error("x");
      return n * 10;
    });
    expect(peak).toBe(4);
    expect(settled.map((s) => (s.status === "fulfilled" ? s.value : "err"))).toEqual([10, 20, "err", 40, 50, 60]);
  });

  it("writes a fallback summary", () => {
    const base = { id: "1", name: "dowel", prompt: "dowel", objects: [] };
    const ok: PartCount = { ...base, expected: 2, found: 2, status: "ok" };
    const missing: PartCount = { ...base, expected: 4, found: 1, status: "missing" };
    expect(fallbackSummary([ok])).toMatch(/Everything/);
    expect(fallbackSummary([missing])).toMatch(/missing 3 dowel/);
  });
});

describe("check-step verdict parsing", () => {
  it("accepts schema JSON, also fenced", () => {
    expect(parseVerdict('{"ok":true,"issues":[],"say":"Looks right."}').ok).toBe(true);
    expect(parseVerdict('```json\n{"ok":false,"issues":["Leg upside down"],"say":"Flip the leg."}\n```').issues).toHaveLength(1);
  });

  it("rejects prose and off-schema JSON with a 502", () => {
    expect(() => parseVerdict("Looks fine to me")).toThrow();
    expect(() => parseVerdict('{"ok":"yes"}')).toThrow();
  });
});
