/**
 * Mask raster -> simplified outline polygons.
 *
 * The phone draws polygons, not bitmaps (plan section 4, memory), so each SAM mask
 * becomes at most a few closed outlines with a capped vertex count.
 */

export type Point = readonly [number, number];
export type Polygon = readonly Point[];

export interface Raster {
  readonly data: Uint8Array;
  readonly width: number;
  readonly height: number;
}

export interface Component {
  /** Pixel indexes (row * width + col) of one 4-connected region. */
  readonly pixels: Int32Array;
}

/** Labels 4-connected regions of 1-pixels; returns them largest first. */
export function connectedComponents(raster: Raster): Component[] {
  const { data, width, height } = raster;
  const seen = new Uint8Array(data.length);
  const stack = new Int32Array(data.length);
  const components: Component[] = [];
  for (let start = 0; start < data.length; start += 1) {
    if (data[start] !== 1 || seen[start] === 1) continue;
    let top = 0;
    let count = 0;
    const pixels: number[] = [];
    stack[top++] = start;
    seen[start] = 1;
    while (top > 0) {
      const index = stack[--top] as number;
      pixels.push(index);
      count += 1;
      const row = Math.floor(index / width);
      const col = index - row * width;
      const neighbours = [
        col > 0 ? index - 1 : -1,
        col < width - 1 ? index + 1 : -1,
        row > 0 ? index - width : -1,
        row < height - 1 ? index + width : -1,
      ];
      for (const next of neighbours) {
        if (next < 0 || data[next] !== 1 || seen[next] === 1) continue;
        seen[next] = 1;
        stack[top++] = next;
      }
    }
    if (count > 0) components.push({ pixels: Int32Array.from(pixels) });
  }
  return components.sort((a, b) => b.pixels.length - a.pixels.length);
}

/**
 * Traces the outer boundary of one component along pixel corners.
 * Each boundary pixel side becomes a directed edge (clockwise in image space); edges
 * are chained into loops and the loop with the largest area is the outer outline.
 */
export function traceOuterBoundary(component: Component, width: number): Polygon {
  const inside = new Set<number>();
  for (const p of component.pixels) inside.add(p);
  const has = (row: number, col: number): boolean => col >= 0 && col < width && row >= 0 && inside.has(row * width + col);

  // Corner (x, y) keyed as y * (width + 1) + x; value: list of edge end corners.
  const stride = width + 1;
  const edges = new Map<number, number[]>();
  const addEdge = (x1: number, y1: number, x2: number, y2: number): void => {
    const key = y1 * stride + x1;
    const list = edges.get(key);
    const end = y2 * stride + x2;
    if (list === undefined) edges.set(key, [end]);
    else list.push(end);
  };
  for (const p of component.pixels) {
    const row = Math.floor(p / width);
    const col = p - row * width;
    if (!has(row - 1, col)) addEdge(col, row, col + 1, row); // top, left to right
    if (!has(row, col + 1)) addEdge(col + 1, row, col + 1, row + 1); // right, downwards
    if (!has(row + 1, col)) addEdge(col + 1, row + 1, col, row + 1); // bottom, right to left
    if (!has(row, col - 1)) addEdge(col, row + 1, col, row); // left, upwards
  }

  let best: Point[] = [];
  let bestArea = 0;
  for (const startKey of [...edges.keys()]) {
    while ((edges.get(startKey)?.length ?? 0) > 0) {
      const loop: Point[] = [];
      let key = startKey;
      for (let guard = 0; guard < component.pixels.length * 4 + 4; guard += 1) {
        const list = edges.get(key);
        const next = list?.pop();
        if (next === undefined) break;
        loop.push([key % stride, Math.floor(key / stride)]);
        key = next;
        if (key === startKey) break;
      }
      const area = Math.abs(shoelace(loop));
      if (area > bestArea) {
        bestArea = area;
        best = loop;
      }
    }
  }
  return removeCollinear(best);
}

function shoelace(points: Polygon): number {
  let sum = 0;
  for (let i = 0; i < points.length; i += 1) {
    const [x1, y1] = points[i] as Point;
    const [x2, y2] = points[(i + 1) % points.length] as Point;
    sum += x1 * y2 - x2 * y1;
  }
  return sum / 2;
}

function removeCollinear(points: Polygon): Point[] {
  if (points.length < 4) return [...points];
  const out: Point[] = [];
  for (let i = 0; i < points.length; i += 1) {
    const prev = points[(i - 1 + points.length) % points.length] as Point;
    const cur = points[i] as Point;
    const next = points[(i + 1) % points.length] as Point;
    const cross = (cur[0] - prev[0]) * (next[1] - cur[1]) - (cur[1] - prev[1]) * (next[0] - cur[0]);
    if (cross !== 0) out.push(cur);
  }
  return out;
}

function perpendicularDistance(p: Point, a: Point, b: Point): number {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const length = Math.hypot(dx, dy);
  if (length === 0) return Math.hypot(p[0] - a[0], p[1] - a[1]);
  return Math.abs(dy * p[0] - dx * p[1] + b[0] * a[1] - b[1] * a[0]) / length;
}

/** Ramer-Douglas-Peucker on an open polyline. */
function simplifyOpen(points: readonly Point[], epsilon: number): Point[] {
  if (points.length < 3) return [...points];
  const first = points[0] as Point;
  const last = points[points.length - 1] as Point;
  let maxDistance = 0;
  let split = 0;
  for (let i = 1; i < points.length - 1; i += 1) {
    const d = perpendicularDistance(points[i] as Point, first, last);
    if (d > maxDistance) {
      maxDistance = d;
      split = i;
    }
  }
  if (maxDistance <= epsilon) return [first, last];
  const left = simplifyOpen(points.slice(0, split + 1), epsilon);
  const right = simplifyOpen(points.slice(split), epsilon);
  return [...left.slice(0, -1), ...right];
}

/**
 * Simplifies a closed polygon: split at the vertex farthest from the first, run RDP
 * on both halves, and raise epsilon until at most `maxPoints` vertices remain.
 */
export function simplifyClosed(polygon: Polygon, epsilon: number, maxPoints: number): Point[] {
  if (polygon.length <= 3) return [...polygon];
  const origin = polygon[0] as Point;
  let far = 0;
  let farDistance = -1;
  polygon.forEach((p, i) => {
    const d = Math.hypot(p[0] - origin[0], p[1] - origin[1]);
    if (d > farDistance) {
      farDistance = d;
      far = i;
    }
  });
  let eps = epsilon;
  for (let attempt = 0; attempt < 12; attempt += 1) {
    const a = simplifyOpen(polygon.slice(0, far + 1), eps);
    const b = simplifyOpen([...polygon.slice(far), origin], eps);
    const result = [...a.slice(0, -1), ...b.slice(0, -1)];
    if (result.length <= maxPoints) return result;
    eps *= 1.6;
  }
  return [...polygon].slice(0, maxPoints);
}

export interface Placement {
  /** Source-pixel box the raster covers (half-open). */
  readonly left: number;
  readonly top: number;
  readonly right: number;
  readonly bottom: number;
  /** Factor from the API's frame size (`w`, `h` on the wire) to the JPEG the phone sent. */
  readonly scaleX: number;
  readonly scaleY: number;
}

/** Maps raster-corner coordinates into source pixels, rounded to 0.1 px. */
export function placePolygon(polygon: Polygon, raster: Raster, placement: Placement): Point[] {
  const sx = ((placement.right - placement.left) / raster.width) * placement.scaleX;
  const sy = ((placement.bottom - placement.top) / raster.height) * placement.scaleY;
  const round = (v: number): number => Math.round(v * 10) / 10;
  return polygon.map(([x, y]) => [round(placement.left * placement.scaleX + x * sx), round(placement.top * placement.scaleY + y * sy)] as const);
}

export interface OutlineOptions {
  /** Max outlines per mask (largest regions first). */
  readonly maxRegions: number;
  /** Regions smaller than this share of the largest are dropped (specks). */
  readonly minRegionShare: number;
  readonly maxPoints: number;
  /** RDP tolerance in raster pixels. */
  readonly epsilon: number;
}

export const DEFAULT_OUTLINE: OutlineOptions = { maxRegions: 3, minRegionShare: 0.15, maxPoints: 64, epsilon: 1.2 };

/** Raster -> up to `maxRegions` simplified outlines in source pixels. */
export function rasterToPolygons(raster: Raster, placement: Placement, options: OutlineOptions = DEFAULT_OUTLINE): Point[][] {
  const components = connectedComponents(raster);
  const largest = components[0]?.pixels.length ?? 0;
  return components
    .filter((c) => c.pixels.length >= largest * options.minRegionShare)
    .slice(0, options.maxRegions)
    .map((c) => simplifyClosed(traceOuterBoundary(c, raster.width), options.epsilon, options.maxPoints))
    .filter((p) => p.length >= 3)
    .map((p) => placePolygon(p, raster, placement));
}
