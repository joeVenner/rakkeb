  // =====================================================================
  // Dev-only geometry audit (DEV=1 ./build.sh; never in the published file).
  // Plays every step of every product to the end of its animation and reports:
  //  - reversed screws: the shaft points out of the part while the head side is buried in it
  //  - parts cropped by the viewer at the step's final camera (needs the product page open)
  //  - parts more than 1 cm below the floor (floor products only; splayed legs dip ~0.8 by design)
  //  - parts that dip below the floor partway through a step's animation
  //  - steps whose part list names a screw, dowel, cam lock or plug but show no model of it; screws with no hole
  // Run in the console of rakkeb-dev.html: rakkebAudit()  → array of findings.
  // =====================================================================
  // [kind, part-label pattern, model test, what to use]. "Cam bolt" is a screw; LACK's double-ended dowel screw counts as both.
  const FITTING_KINDS = [
    ["screw", /screw|bolt|\bvis\b|boulon/i, (o) => o.userData.fastener || o.userData.screwLike, "K.placedScrew"],
    ["dowel", /dowel|tourillon/i, (o) => o.userData.fitting === "dowel" || o.userData.screwLike, "K.woodDowel"],
    ["cam lock", /cam lock|excentrique/i, (o) => o.userData.fitting === "cam", "K.camLock"],
    ["plug or pin", /\bplug\b|\bpin\b|click fastener|\bclip\b/i, (o) => o.userData.fitting === "plug", "a model with userData.fitting = 'plug'"],
  ];
  const TURNING = new Set(["allen", "phillips", "flat", "wrench"]); // tools that turn a screw or nut; drill, pencil, level and hammer don't
  // a step's tool list name -> the userData.tool kind its model carries ("allenD" is the Allen key that comes in box D)
  const toolKind = (name) => (/^allen/.test(name) ? "allen" : name);
  const MODELLED_KINDS = new Set(["allen", "phillips", "flat", "wrench", "drill", "pencil", "level", "hammer", "mallet", "awl"]);
  // r15 (A2): box rows that are tools, by name (the article numbers vary per product): a step 1 must lay each one out
  // ("Allen screw" is a fastener, so the key itself; box rows are read in English only)
  const TOOL_ROW = /\b(allen|hex) key\b|key extension|\bjig\b|spanner|wrench|screwdriver|hammer\b|mallet/i;
  const BIG_WAIT = 0.15; // A9 (r12): a big part's wait in mid-air, as a share of the step
  const BIG_WAIT_S = 1; // and at least 1 s: a part held in its start pose through the loop's start delay is not waiting
  const WAIT_FRACTION = 0.15; // 15 % of a step: a screw poised over its hole just before it goes in is fine
  const RING_REACH = 1.5; // a task ring may sit at most this many times its radius from its task's work (round 7)
  const MOTION_CAP = 120; // most motion samples per step (round 6: one every 0.25 s, 20 at least)
  /**
   * Phone stage (phone pass): the UI drawn over the canvas, as [name, [x, y, w, h]] in canvas pixels, or null on a wide
   * stage. On a 348 px stage the mode toggle, step number and playback controls cover a quarter of the view, and a
   * screw seated under the toggle (HYLLIS step 6) can't be seen. The toggle and controls are read off the page; the step
   * number and task bar follow head.html (.bignum top 56, left 16, 52 tall; .ov.tr 12 from the top right, 34 tall).
   */
  const PHONE_STAGE = 560; // the head.html breakpoint where the stage goes full width
  const uiRects = (id, where) => {
    const box = document.getElementById("canvas-box");
    if (!box || !box.clientWidth || box.clientWidth >= PHONE_STAGE) return null;
    const W = box.clientWidth, H = box.clientHeight, cb = box.getBoundingClientRect();
    const rel = (e) => { const r = e && e.getBoundingClientRect(); return r && r.width ? [r.x - cb.x, r.y - cb.y, r.width, r.height] : null; };
    const s = Number((/step (\d+)/.exec(where) || [0, 1])[1]) - 1, step = PRODUCTS[id].steps[s];
    const rects = [["mode toggle", rel(document.querySelector(".stage .ov.tl"))], ["playback controls", rel(document.querySelector(".stage .ov.bl"))]];
    if (/^step/.test(where)) rects.push(["step number", [16, 56, String(s + 1).length * 24 + 24, 52]]);
    if (step && step.tasks) rects.push(["task bar", [W - 112, 12, 100, 34]]);
    return { W, H, rects: rects.filter(([, r]) => r) };
  };
  /** The UI rect a point (NDC, as Vector3.project leaves it) falls under, by name, or null. */
  const underUI = (ui, p) => {
    if (!ui) return null;
    const x = (p.x + 1) / 2 * ui.W, y = (1 - p.y) / 2 * ui.H;
    const hit = ui.rects.find(([, r]) => x >= r[0] && x <= r[0] + r[2] && y >= r[1] && y <= r[1] + r[3]);
    return hit ? hit[0] : null;
  };
  window.rakkebK = K; // dev only: inspect the stage from the console
  window.rakkebProducts = PRODUCTS; // dev only: negative tests edit a step's tool list
  /**
   * Dev (r11, E5): shows step `step` (0-based) of product `id` with its tasks ticked as `done` (an array of booleans, or
   * a count ticked in order), paused at `t` s on every looping timeline, seeked with callbacks (tl.seek(t) alone
   * suppresses onUpdate, so K.turnOver turns never rendered), the view on the step's last K.follow landed by `t`. The
   * saved tasks, subs and step are never touched (opening the product page still saves `last`, as route() does); the side
   * panel keeps showing the saved step. Returns { timelines, tweens, followed }.
   */
  window.rakkebK.devTask = (id, step, done = [], t = 0) => {
    if (!PRODUCTS[id] || !PRODUCTS[id].steps[step]) return { error: `no step ${step} in ${id}` };
    if (view.route !== "product" || view.product !== id) { location.hash = id; route(); }
    if (view.mode !== "guide") { view.mode = "guide"; renderProduct(); }
    K.mount($("canvas-box")); const b = K.use(id); K.resize();
    K.showStep(step); // the app's clearStage, then rebuilt below with this task state
    gsap.globalTimeline.clear(); K.parkTools(); b.reset(); K.setLabels([]);
    (b.root.parent || b.root).traverse((o) => { if (o.isMesh && (o.material === K.M.ring || o.material === K.M.ringOk)) o.visible = false; });
    K.stepTools = PRODUCTS[id].steps[step].tools || [];
    const st = fresh(id), n = PRODUCTS[id].steps[step].tasks || 0;
    if (n) st.tasks[step] = Array.isArray(done) ? Array.from({ length: n }, (_, i) => !!done[i]) : Array.from({ length: n }, (_, i) => i < done);
    b.steps[step]({ st, lang: "en" }); K.fitStepSun();
    K.devCamera();
    // loose tweens too (a K.dropIn layout), each at t from its start
    const tls = gsap.globalTimeline.getChildren(false, false, true), loose = gsap.globalTimeline.getChildren(false, true, false);
    loose.forEach((tw) => { tw.pause(); tw.seek(Math.min(tw.duration(), Math.max(0, t - tw.delay())), false); });
    let followed = false; tls.forEach((tl) => { if (window.rakkebK.devAt(tl, t).followed) followed = true; });
    return { timelines: tls.length, tweens: loose.length, followed };
  };
  /**
   * Dev (r13, D1): plays timeline `tl` from its start to `t` s (its total time: past one pass it runs on into the next)
   * in 0.05 s frames with callbacks firing, as the page plays it, then pauses it there, with the view on the camera its
   * last K.follow landed on by then. A paused seek skips callbacks (tools attach, fingertips, turnOver's onUpdate poses)
   * and showed frames the page never draws. Returns { t, followed }.
   */
  window.rakkebK.devAt = (tl, t) => {
    tl.pause(); tl.totalTime(0, true);
    for (let x = 0.05; x < t; x += 0.05) tl.totalTime(x, false);
    tl.totalTime(t, false);
    const followed = K.devFollow(tl, tl.time());
    if (document.hidden && K.drawFrame) K.drawFrame(); // r14 (E4): a background tab draws no frames of its own
    return { t: tl.time(), followed };
  };
  /**
   * r14 (E4): the next frame. A background tab runs no requestAnimationFrame, so a wait on one never ended (the audit
   * hung until the tab was shown): hidden, or no frame within 100 ms, gsap's ticker and one frame are driven by hand.
   */
  const nextFrame = () => new Promise((done) => {
    let over = false; const end = () => { if (!over) { over = true; done(); } };
    if (!document.hidden) requestAnimationFrame(end);
    setTimeout(() => { if (over) return; gsap.ticker.tick(); if (K.drawFrame) K.drawFrame(); end(); }, document.hidden ? 16 : 100);
  });
  /**
   * A4 (r13): a run started right after navigation, before the fonts and the first drawn frame, flagged step 1's
   * K.dropIn as a start snap. Until both are in, rakkebAudit returns a Promise of the findings instead (await it; at most
   * 5 s of waiting), then runs as usual.
   */
  window.rakkebAudit = function rakkebAudit(only) {
    const fontsIn = !document.fonts || document.fonts.status === "loaded";
    if (K.ok && (K.frames < 2 || !fontsIn)) return (async () => {
      if (document.fonts) await Promise.race([document.fonts.ready, new Promise((r) => setTimeout(r, 5000))]);
      const until = performance.now() + 5000;
      while (K.frames < 2 && performance.now() < until) await nextFrame();
      await nextFrame();
      return auditNow(only);
    })();
    return auditNow(only);
  };
  function auditNow(only) {
    if (!K.ok) return ["three.js stage not available"];
    const { THREE } = K, out = [];
    const shown = (o) => { for (let p = o; p; p = p.parent) if (!p.visible) return false; return true; };
    // shared mesh-overlap tools (hoisted from demoPass for the step 1 layout check, r10)
    // a mesh whose box is mostly air (a splayed leg modelled slanted in its own frame, DALFRED's foot ring) can't be judged
    // by its box: its volume (signed tetrahedra) must fill at least 35% of the box, or its vertices are tested instead
    const fill = new Map(), v0 = new THREE.Vector3(), v1 = new THREE.Vector3(), v2 = new THREE.Vector3();
    const filled = (g) => {
      if (fill.has(g)) return fill.get(g);
      const pos = g.attributes.position, idx = g.index, n = idx ? idx.count : pos.count; let vol = 0;
      for (let k = 0; k + 2 < n; k += 3) {
        const [a, c, d] = idx ? [idx.getX(k), idx.getX(k + 1), idx.getX(k + 2)] : [k, k + 1, k + 2];
        v0.fromBufferAttribute(pos, a); v1.fromBufferAttribute(pos, c); v2.fromBufferAttribute(pos, d); vol += v0.dot(v1.cross(v2)) / 6;
      }
      const sz = g.boundingBox.getSize(v0), ok = Math.abs(vol) >= 0.35 * sz.x * sz.y * sz.z; fill.set(g, ok); return ok;
    };
    const obb = (m) => {
      const bb = m.geometry.boundingBox, e = m.matrixWorld.elements, c = bb.getCenter(new THREE.Vector3()).applyMatrix4(m.matrixWorld), h = bb.getSize(new THREE.Vector3()).multiplyScalar(0.5);
      const ax = [0, 4, 8].map((k) => new THREE.Vector3(e[k], e[k + 1], e[k + 2])), half = ax.map((v, k) => v.length() * [h.x, h.y, h.z][k]);
      ax.forEach((v) => v.normalize()); return { c, ax, half };
    };
    /** Penetration depth of two oriented boxes: the smallest overlap over the 15 separating axes (≤ 0: apart). */
    const depth = (A, B) => {
      const T = B.c.clone().sub(A.c), axes = [...A.ax, ...B.ax]; let best = Infinity;
      A.ax.forEach((a) => B.ax.forEach((b) => { const x = a.clone().cross(b); if (x.lengthSq() > 1e-6) axes.push(x.normalize()); }));
      for (const L of axes) {
        const rA = A.ax.reduce((s, v, k) => s + Math.abs(v.dot(L)) * A.half[k], 0), rB = B.ax.reduce((s, v, k) => s + Math.abs(v.dot(L)) * B.half[k], 0);
        best = Math.min(best, rA + rB - Math.abs(T.dot(L))); if (best <= 0) return best;
      }
      return best;
    };
    /** How deep the low-fill mesh `thin`'s vertices (up to ~240) reach inside `box`'s oriented box (≤ 0: none inside). */
    const vtx = new THREE.Vector3(), rel = new THREE.Vector3();
    const reach = (thin, B) => {
      const pos = thin.geometry.attributes.position, step = Math.max(1, Math.floor(pos.count / 240)); let best = 0;
      for (let k = 0; k < pos.count; k += step) {
        rel.copy(vtx.fromBufferAttribute(pos, k).applyMatrix4(thin.matrixWorld)).sub(B.c);
        let inner = Infinity; for (let a = 0; a < 3 && inner > 0; a++) inner = Math.min(inner, B.half[a] - Math.abs(rel.dot(B.ax[a])));
        best = Math.max(best, inner);
      }
      return best;
    };
    // r14 (A1): the swept pass-through check's shapes, cached per geometry. A host part is judged by its own shape where
    // the geometry still matches its parameters (a TubeGeometry by its path and radius, a LatheGeometry by its profile,
    // a closed CylinderGeometry by its radii), else by its box when that box is mostly solid; open, partial and mostly
    // air shapes are not hosts. Every box is shrunk per axis by min(0.25, size / 4), so parts that touch don't count
    const sweepHost = new Map(), sweepMover = new Map(), V3 = THREE.Vector3;
    const moved = (m1, m2) => { const x = m1.elements, y = m2.elements; for (let k = 0; k < 16; k++) if (Math.abs(x[k] - y[k]) > 1e-3) return true; return false; };
    const hostInfo = (g) => {
      if (sweepHost.has(g)) return sweepHost.get(g);
      if (!g.boundingBox) g.computeBoundingBox();
      const bb = g.boundingBox, sz = bb.getSize(new V3()), p = g.parameters || {}, full = (x) => x === undefined || x >= 2 * Math.PI - 1e-3;
      const sh = new V3(Math.min(0.25, sz.x / 4), Math.min(0.25, sz.y / 4), Math.min(0.25, sz.z / 4));
      const inner = bb.clone(); inner.min.add(sh); inner.max.sub(sh);
      const near = (x, y) => Math.abs(x - y) < 0.05 + 0.01 * Math.abs(y);
      let info = null;
      if (g.type === "TubeGeometry" && p.path && p.radius) {
        const n = Math.max(16, Math.min(160, (p.tubularSegments || 64))), pts = Array.from({ length: n + 1 }, (_, i) => p.path.getPoint(i / n));
        const pb = new THREE.Box3().setFromPoints(pts).expandByScalar(p.radius);
        // a translated or rotated tube (its path no longer where its vertices are) falls back to nothing: no guess
        if (["x", "y", "z"].every((k) => near(pb.min[k], bb.min[k]) && near(pb.max[k], bb.max[k]))) info = { kind: "tube", pts, r: p.radius - Math.min(0.25, p.radius / 4), inner };
      } else if (g.type === "LatheGeometry" && p.points && p.points.length > 2 && full(p.phiLength)) {
        const P = p.points.map((v) => [v.x, v.y]), A = P[0], Z = P[P.length - 1], R = Math.max(...P.map(([x]) => Math.abs(x)));
        const ys = P.map(([, y]) => y), oy = bb.min.y - Math.min(...ys), ox = (bb.min.x + bb.max.x) / 2, oz = (bb.min.z + bb.max.z) / 2;
        const shut = Math.hypot(A[0] - Z[0], A[1] - Z[1]) < 1e-3 || (Math.abs(A[0]) < 1e-3 && Math.abs(Z[0]) < 1e-3);
        if (shut && near(sz.x, 2 * R) && near(sz.z, 2 * R) && near(sz.y, Math.max(...ys) - Math.min(...ys))) info = { kind: "lathe", P, ox, oy, oz, s: Math.min(0.25, R / 4), inner };
      } else if (g.type === "CylinderGeometry" && !p.openEnded && full(p.thetaLength)) {
        const R = Math.max(p.radiusTop, p.radiusBottom);
        if (near(sz.y, p.height) && near(sz.x, 2 * R) && near(sz.z, 2 * R)) info = { kind: "cyl", rt: p.radiusTop, rb: p.radiusBottom, h: p.height, c: bb.getCenter(new V3()), inner };
      } else if (!/^(Tube|Lathe|Cylinder|Torus|Ring|Plane|Circle|Shape)Geometry$/.test(g.type) && !p.openEnded && filled(g)) info = { kind: "box", inner };
      sweepHost.set(g, info); return info;
    };
    /** How deep local point `q` lies inside the host (> 0: inside, after the shrink). */
    const pointDepth = (info, q) => {
      if (!info) return -1;
      if (info.kind === "box") { const i = info.inner; return Math.min(i.max.x - q.x, q.x - i.min.x, i.max.y - q.y, q.y - i.min.y, i.max.z - q.z, q.z - i.min.z); }
      // far outside (more than 1 cm off the box): -1, as the callers only tell inside (> 0) and touching (> -0.3) apart
      if (info.inner.distanceToPoint(q) > 1) return -1;
      if (info.kind === "tube") {
        let best = Infinity; const P = info.pts;
        for (let i = 0; i + 1 < P.length; i++) {
          const A = P[i], B = P[i + 1], abx = B.x - A.x, aby = B.y - A.y, abz = B.z - A.z, L = abx * abx + aby * aby + abz * abz;
          let t = L ? ((q.x - A.x) * abx + (q.y - A.y) * aby + (q.z - A.z) * abz) / L : 0; t = Math.max(0, Math.min(1, t));
          const dx = q.x - A.x - t * abx, dy = q.y - A.y - t * aby, dz = q.z - A.z - t * abz; best = Math.min(best, dx * dx + dy * dy + dz * dz);
        }
        return info.r - Math.sqrt(best);
      }
      if (info.kind === "cyl") {
        const y = q.y - info.c.y, r = Math.hypot(q.x - info.c.x, q.z - info.c.z), R = info.rb + (info.rt - info.rb) * (y / info.h + 0.5);
        return Math.min(info.h / 2 - Math.abs(y), R - r) - Math.min(0.25, R / 4);
      }
      // lathe: (radius, height) inside the profile, closed along the axis or on itself
      const r = Math.hypot(q.x - info.ox, q.z - info.oz), y = q.y - info.oy, P = info.P;
      let inside = false, best = Infinity;
      for (let i = 0, j = P.length - 1; i < P.length; j = i++) {
        const [xi, yi] = P[i], [xj, yj] = P[j];
        if ((yi > y) !== (yj > y) && r < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
        const ex = xj - xi, ey = yj - yi, L = ex * ex + ey * ey; let t = L ? ((r - xi) * ex + (y - yi) * ey) / L : 0; t = Math.max(0, Math.min(1, t));
        best = Math.min(best, Math.hypot(r - xi - t * ex, y - yi - t * ey));
      }
      return inside ? best - info.s : -best - info.s;
    };
    /**
     * The deepest point of segment a→c inside the host: a box by its clipped stretch's middle, other shapes sampled every
     * 0.25 cm (40 at most). r14 review: 6 samples every 0.5 cm let a fast point skip over a thin tube or lathe wall.
     */
    const segP = new V3();
    const segDepth = (info, a, c) => {
      if (info.kind === "box") {
        let t0 = 0, t1 = 1; const i = info.inner;
        for (const k of ["x", "y", "z"]) {
          const d = c[k] - a[k];
          if (Math.abs(d) < 1e-9) { if (a[k] < i.min[k] || a[k] > i.max[k]) return -1; continue; }
          let u = (i.min[k] - a[k]) / d, v = (i.max[k] - a[k]) / d; if (u > v) [u, v] = [v, u];
          t0 = Math.max(t0, u); t1 = Math.min(t1, v); if (t0 > t1) return -1;
        }
        return pointDepth(info, segP.copy(a).lerp(c, (t0 + t1) / 2));
      }
      const n = Math.min(40, Math.ceil(a.distanceTo(c) / 0.25)); let best = -1;
      for (let k = 0; k <= n; k++) best = Math.max(best, pointDepth(info, segP.copy(a).lerp(c, n ? k / n : 0)));
      return best;
    };
    /** Sample points on a mover: a 7×7×3 grid in its box (3 across its thinnest side) when the box is solid, else its vertices (200 at most). */
    const moverPoints = (g) => {
      if (sweepMover.has(g)) return sweepMover.get(g);
      if (!g.boundingBox) g.computeBoundingBox();
      let pts = [];
      if (!/^(Tube|Lathe|Cylinder|Sphere|Torus|Ring)Geometry$/.test(g.type) && filled(g)) {
        const bb = g.boundingBox, sz = bb.getSize(new V3()), thin = sz.x <= sz.y && sz.x <= sz.z ? "x" : sz.y <= sz.z ? "y" : "z";
        const n = { x: 7, y: 7, z: 7 }; n[thin] = 3;
        for (let i = 0; i < n.x; i++) for (let j = 0; j < n.y; j++) for (let k = 0; k < n.z; k++) pts.push(new V3(bb.min.x + sz.x * i / (n.x - 1), bb.min.y + sz.y * j / (n.y - 1), bb.min.z + sz.z * k / (n.z - 1)));
      } else {
        const pos = g.attributes.position, st = Math.max(1, Math.floor(pos.count / 200));
        for (let k = 0; k < pos.count; k += st) pts.push(new V3().fromBufferAttribute(pos, k));
      }
      sweepMover.set(g, pts); return pts;
    };
    const ids = only ? [only] : ORDER;
    window.rakkebSlides = []; // dev: the parts slideCheck flags, with their tween vars
    window.rakkebRings = []; window.rakkebClash = []; window.rakkebDemoHits = []; window.rakkebDemoMs = {}; window.rakkebRimJudged = []; window.rakkebFrames = {}; window.rakkebLayout = []; // dev tables, fresh each run
    window.rakkebHole = []; window.rakkebPass = []; window.rakkebSwept = []; window.rakkebTumble = []; window.rakkebLoneRing = []; window.rakkebSweepMs = {}; window.rakkebWrapAll = []; window.rakkebAir = []; window.rakkebFit = []; window.rakkebWrap = []; // r12 review: fresh each run too
    K.noFollow = true; // K.follow cameras: judge each step's overview, whichever follow call fired last
    try {
    ids.forEach((id) => {
      const b = K.use(id), floorY = b.spot[1] <= 1 ? b.spot[1] : null, floorY0 = floorY;
      // the step minutes add up to the product's total (review v124: GLADOM, LACK shelf, TERTIAL, MULIG were 1-2 short)
      const noMin = PRODUCTS[id].steps.findIndex((st) => !Number.isInteger(st.min));
      if (noMin >= 0) out.push(`${id} step ${noMin + 1}: no minutes (min)`);
      const minSum = PRODUCTS[id].steps.reduce((a, st) => a + (st.min || 0), 0);
      if (noMin < 0 && minSum !== PRODUCTS[id].minutes) out.push(`${id}: step minutes add up to ${minSum}, the total says ${PRODUCTS[id].minutes}`);
      // tube bow (r8, A4): a TubeGeometry along a CatmullRomCurve3 whose y overshoots between two control points of equal
      // height by more than 0.5 cm (MARIUS's frame top bowed 1.3 cm up through 2 corner points). Add points to hold it
      {
        const bowed = [];
        b.root.traverse((m) => {
          const path = m.isMesh && m.geometry.type === "TubeGeometry" && m.geometry.parameters.path;
          if (!path || !path.isCatmullRomCurve3 || path.closed) return;
          const P = path.points, N = P.length - 1;
          for (let i = 0; i < N; i++) {
            if (Math.abs(P[i].y - P[i + 1].y) > 1e-3) continue;
            let worst = 0;
            for (let k = 1; k < 16; k++) worst = Math.max(worst, Math.abs(path.getPoint((i + k / 16) / N).y - P[i].y));
            if (worst > 0.5) { bowed.push(worst); break; }
          }
        });
        if (bowed.length) out.push(`${id}: ${bowed.length} tubes bow up to ${Math.max(...bowed).toFixed(1)} cm between control points of equal height (add points to hold the spline level)`);
      }
      // the product's own parts (pieces(), boxParts, decor) and everything under them: what the room check may not flag
      const partSet = new Set();
      [...K.demoPieces(b).map(([o]) => o), ...(b.boxParts || []).flat(3), ...(b.decor || [])].forEach((p) => p && p.traverse && p.traverse((x) => partSet.add(x)));
      // one-sided open geometry (round 7): an open-ended cylinder or an open lathe shows its inside only with DoubleSide.
      // FrontSide drops the far wall's inner face, so a rim seen from above vanishes (GLADOM's tray rim). Decor is exempt
      {
        const decorSet = new Set(); (b.decor || []).forEach((d) => d.traverse((x) => decorSet.add(x)));
        const open = (g) => {
          const p = g.parameters || {};
          if (g.type === "CylinderGeometry") return !!p.openEnded || (p.thetaLength !== undefined && p.thetaLength < 2 * Math.PI - 1e-3);
          if (g.type !== "LatheGeometry") return false;
          const pts = p.points || [];
          // closed when it goes all the way round and its profile is a loop (a ring's section) or both ends meet the axis
          if (p.phiLength !== undefined && p.phiLength < 2 * Math.PI - 1e-3) return true;
          if (!pts.length) return false;
          const a = pts[0], z = pts[pts.length - 1];
          return Math.hypot(a.x - z.x, a.y - z.y) > 1e-3 && (Math.abs(a.x) > 1e-3 || Math.abs(z.x) > 1e-3);
        };
        let oneSided = 0; const kinds = new Set();
        b.root.traverse((m) => {
          if (!m.isMesh || decorSet.has(m) || !open(m.geometry)) return;
          for (let p = m; p; p = p.parent) if (p.userData.decor) return;
          if ([].concat(m.material).some((mt) => mt.side !== THREE.DoubleSide && !mt.isShadowMaterial)) { oneSided++; kinds.add(m.geometry.type); }
        });
        if (oneSided) out.push(`${id}: ${oneSided} open ${[...kinds].join("/")} meshes are one-sided (give them a DoubleSide material, or the inside vanishes)`);
      }
      /**
       * Seeks every top-level timeline to fraction q of ONE shared clock, delays included, so a loop that waits for an
       * intro (KALLAX 4: dt.delay(introEnd)) plays after it, as on screen. Each one seeked to q of its own length
       * played them all at once. Every sample starts from the scene as the step built it (`stepSnap`, the screen while
       * timelines wait out their delays: rewinding one to 0 instead applies its time-0 sets and showed screws K.driveIn
       * still hides in mid-air), then seeks only the timelines that have started. Callbacks on.
       */
      let stepSnap = null;
      // the Euler, not the quaternion: one-axis tweens (rotation.y from PI) need the step's own triple back, and a
      // quaternion decomposes Ry(PI) into (PI, 0, PI) (review v88)
      // r14: and the parent of each wallFix mark and drilled hole (userData.mark): K.parkTools() takes them off the root, so
      // after the first restore every later check saw a wall step without its drilled holes (LACK shelf 3's ring "alone")
      const snapshot = () => { const m = new Map(); b.root.traverse((o) => m.set(o, [o.position.clone(), o.rotation.clone(), o.scale.clone(), o.visible, o.userData.mark ? o.parent : null])); return m; };
      const restore = (m) => { K.parkTools(); m.forEach(([p, e, sc, v, par], o) => { if (par && o.parent !== par) par.add(o); o.position.copy(p); o.rotation.copy(e); o.scale.copy(sc); o.visible = v; }); };
      const clockSpan = (all) => Math.max(1e-6, ...all.map((t) => t.delay() + t.duration()));
      const seekAll = (all, q, span) => {
        if (stepSnap) restore(stepSnap);
        all.forEach((t) => { const local = q * span - t.delay(); if (local > 0) { t.progress(0, true); t.time(Math.min(t.duration(), local), false); } });
      };
      const check = (where, { full = false } = {}) => {
        // the step's focus: objects its tweens move (position, rotation, scale), read before seeking drops finished tweens
        const moved = new Set();
        gsap.globalTimeline.getChildren(true, true, false).forEach((t) => (t.targets() || []).forEach((x) => moved.add(x)));
        const focus = new Set();
        b.root.traverse((o) => { if (moved.has(o.position) || moved.has(o.rotation) || moved.has(o.scale) || moved.has(o)) focus.add(o); });
        const topLevel = gsap.globalTimeline.getChildren(false, true, true); // before the silent seek drops finished ones
        gsap.globalTimeline.getChildren(true, true, true).forEach((t) => t.progress(1, true));
        // then replay each top-level timeline to its end with callbacks ON: poses set in onUpdate (K.turnOver,
        // KNARREVIK's turn) are never applied by a silent seek, which left KVISTBRO's lid on an upside-down basket
        topLevel.forEach((t) => { t.progress(0, true); t.progress(1, false); });
        b.root.updateMatrixWorld(true);
        const fasteners = [], boxes = [];
        b.root.traverse((o) => { if (o.userData.fastener && shown(o)) fasteners.push(o); });
        const inFastener = (o) => { for (let p = o; p; p = p.parent) if (p.userData.fastener) return true; return false; };
        const tmp = new THREE.Vector3();
        b.root.traverse((o) => {
          if (!o.isMesh || !shown(o) || inFastener(o)) return;
          if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
          // open tubes, rings and rims are hollow: their boxes aren't solid material
          const g = o.geometry, hollow = g.type === "TubeGeometry" || g.type === "TorusGeometry" || (g.parameters && g.parameters.openEnded);
          if (!hollow) boxes.push(o);
          if (floorY === null) return;
          // lowest real vertex, not the axis-aligned box, so tilted legs don't read as sinking
          const pos = o.geometry.attributes.position; let low = Infinity;
          for (let k = 0; k < pos.count; k++) low = Math.min(low, tmp.fromBufferAttribute(pos, k).applyMatrix4(o.matrixWorld).y);
          if (low < floorY - 1) out.push(`${id} ${where}: ${o.parent && o.parent.name || o.geometry.type} below floor by ${(floorY - low).toFixed(1)}`);
        });
        // inside = within a mesh's own (oriented) geometry box, so hollow assemblies of panels don't count as solid
        // wall products: the wall isn't rendered, so the plane behind root z = 0 counts as solid
        const inside = (p) => (floorY === null && b.root.worldToLocal(tmp.copy(p)).z < 0) || boxes.some((m) => m.geometry.boundingBox.containsPoint(m.worldToLocal(tmp.copy(p))));
        // framing. A step that moves parts: each moved part must have its centre in view at the step's final camera
        // (a close-up may crop the static rest, or the far end of a long part that swings in; it must not leave a part
        // it works on off screen). A step that moves nothing: every visible mesh must be fully in view.
        const camera = K.devCamera(), corner = new THREE.Vector3(), c = new THREE.Vector3(), mb = new THREE.Box3();
        // a tool on a screw is the step's action, not a part to frame; a group holding most of the product (a flip, a
        // re-pose) has its centre in view by construction, so it switches the full rule on instead
        const meshCount = (o) => { let k = 0; o.traverse((m) => { if (m.isMesh && shown(m)) k++; }); return k; };
        const inTool = (o) => { for (let p = o; p && p !== b.root; p = p.parent) if (p.userData.tool) return true; return false; };
        const total = meshCount(b.root);
        let fullRule = full, n = 0, outOf = 0;
        focus.forEach((f) => {
          if (!shown(f) || inTool(f)) return;
          if (meshCount(f) > total * 0.6) { fullRule = true; return; }
          const box = new THREE.Box3();
          f.traverse((m) => {
            if (!m.isMesh || !shown(m) || m.material.isMeshBasicMaterial || inTool(m)) return; // a spanner on a nut is not the nut
            if (!m.geometry.boundingBox) m.geometry.computeBoundingBox();
            box.union(mb.copy(m.geometry.boundingBox).applyMatrix4(m.matrixWorld));
          });
          if (box.isEmpty()) return;
          n++; box.getCenter(c).project(camera);
          if (Math.max(Math.abs(c.x), Math.abs(c.y)) > 1) outOf++;
        });
        if (outOf) out.push(`${id} ${where}: framing, ${outOf} of ${n} moving parts are out of view`);
        // the current task's ring must be in view too: a part that stretches or turns in place isn't a moving part
        // above, and TERTIAL's spring ring sat off the top of the frame (v105)
        let ringsOut = 0;
        b.root.parent?.traverse((o) => {
          if (!o.isMesh || !o.visible || o.material !== K.M.ring) return;
          // rings live in the scene, not under the product root: refresh their matrix, or a ring not yet rendered at its
          // new spot reads as the origin (every later task's ring did, v111)
          o.updateWorldMatrix(true, false);
          c.setFromMatrixPosition(o.matrixWorld).project(camera);
          if (Math.max(Math.abs(c.x), Math.abs(c.y)) > 0.95) ringsOut++;
        });
        if (ringsOut) out.push(`${id} ${where}: framing, the current task's ring is out of view`);
        // phone stage: the current ring under the UI drawn over the canvas
        {
          const ui = uiRects(id, where), under = new Set();
          if (ui) b.root.parent?.traverse((o) => {
            if (!o.isMesh || !o.visible || o.material !== K.M.ring) return;
            o.updateWorldMatrix(true, false);
            const name = underUI(ui, c.setFromMatrixPosition(o.matrixWorld).project(camera));
            if (name) under.add(name);
          });
          if (under.size) out.push(`${id} ${where}: on a phone stage the current task's ring is under the ${[...under].join(" and ")}`);
        }
        // ring distance (round 7): the current task's ring sits at its work, within RING_REACH of its radius from some
        // fitting the task drives or part it moves (TERTIAL's rings floated 8 cm off the studs). Measured at the task's
        // end, to the nearest point of each mesh's own (oriented) box
        {
          // the task's work: the fittings this state drives (driven is cleared per state, so they are the current task's), the
          // parts they pass into, and the parts its tweens move, minus a group holding most of the product (a turn or a
          // re-pose, as the framing rule above): with it in, every ring sat near some mesh of the product (round 7 review).
          // A part moved while fittings go in stays work: KALLAX 6's plates, NISSAFORS 2's rims, RAST 6's drawers
          const work = [];
          b.root.traverse((o) => { if (shown(o) && !inTool(o) && (o.userData.driven || (focus.has(o) && meshCount(o) <= total * 0.6))) work.push(o); });
          // and the parts each driven fitting passes into, with the small part group each belongs to (a ring on the shelf
          // that two end screws join is at its work: HYLLIS), and the middle of the task's seats (a ring between the 2
          // angles a task fits: KALLAX 6)
          const solidsNow = []; b.root.traverse((m) => { if (m.isMesh && shown(m) && !m.material.isMeshBasicMaterial && !inTool(m) && !inFastener(m)) { if (!m.geometry.boundingBox) m.geometry.computeBoundingBox(); solidsNow.push(m); } });
          const seats = [], sp = new THREE.Vector3(), sd = new THREE.Vector3(), sl = new THREE.Vector3();
          b.root.traverse((f) => {
            if (!f.userData.driven || !shown(f) || inTool(f)) return;
            seats.push(f.getWorldPosition(new THREE.Vector3()));
            // points along the fitting's own axis (local y, its box from head to tip, or a dowel's two ends)
            const fInv = new THREE.Matrix4().copy(f.matrixWorld).invert(), fb = new THREE.Box3(), mb = new THREE.Box3();
            f.traverse((m) => { if (m.isMesh && !inTool(m)) { if (!m.geometry.boundingBox) m.geometry.computeBoundingBox(); fb.union(mb.copy(m.geometry.boundingBox).applyMatrix4(fInv.clone().multiply(m.matrixWorld))); } });
            if (fb.isEmpty()) return;
            const fc = fb.getCenter(new THREE.Vector3());
            // every 10 %: a pan head (r8) stands above y = 0, and 5 samples stepped over a 0.25 cm flange the shank crosses
            [0.05, 0.15, 0.25, 0.35, 0.45, 0.55, 0.65, 0.75, 0.85, 0.95].forEach((q) => solidsNow.forEach((m) => {
              sp.set(fc.x, fb.min.y + q * (fb.max.y - fb.min.y), fc.z).applyMatrix4(f.matrixWorld);
              if (!m.geometry.boundingBox.containsPoint(m.worldToLocal(sl.copy(sp)))) return;
              let k = 0; if (m.parent !== b.root) m.parent.traverse((x) => { if (x.isMesh && x.material !== K.M.hole) k++; });
              work.push(m.parent !== b.root && k <= 12 ? m.parent : m);
            }));
          });
          const mid = seats.length > 1 ? seats.reduce((v, p) => v.add(p), new THREE.Vector3()).divideScalar(seats.length) : null;
          const meshes = []; work.forEach((w) => w.traverse((m) => { if (m.isMesh && shown(m) && !m.material.isMeshBasicMaterial && !inTool(m)) meshes.push(m); }));
          const lp = new THREE.Vector3(), cp = new THREE.Vector3();
          b.root.parent?.traverse((o) => {
            if (!o.isMesh || !o.visible || o.material !== K.M.ring) return;
            if (!meshes.length && !mid) { out.push(`${id} ${where}: the current task's ring marks no work (the task drives and moves nothing)`); return; }
            o.updateWorldMatrix(true, false);
            const rp = new THREE.Vector3().setFromMatrixPosition(o.matrixWorld), r = o.userData.radius || 1;
            let best = Infinity;
            meshes.forEach((m) => {
              if (!m.geometry.boundingBox) m.geometry.computeBoundingBox();
              m.worldToLocal(lp.copy(rp)); m.geometry.boundingBox.clampPoint(lp, cp); m.localToWorld(cp);
              best = Math.min(best, cp.distanceTo(rp));
            });
            if (mid) best = Math.min(best, mid.distanceTo(rp));
            window.rakkebRings.push({ id, where, d: +best.toFixed(2), r, rp: rp.toArray().map((v) => +v.toFixed(1)) }); // dev table: ring to work, cm
            if (best > RING_REACH * r) out.push(`${id} ${where}: the current task's ring is ${best.toFixed(1)} cm from the work it marks (${r} radius; put it on the fitting or part)`);
          });
        }
        // rings on top of each other: two tasks at one point read as one (KALLAX 4 put both corner screws on one ring, v125)
        // the ring's set size, not its live pulse (1 to 1.35): the holder's scale times the task radius (review v125)
        const rp = []; b.root.parent?.traverse((o) => { if (o.isMesh && shown(o) && (o.material === K.M.ring || o.material === K.M.ringOk)) rp.push([o.getWorldPosition(new THREE.Vector3()), (o.parent ? o.parent.scale.x : 1) * (o.userData.radius || o.scale.x) * 0.42]); });
        let stacked = 0; for (let i = 0; i < rp.length; i++) for (let j = i + 1; j < rp.length; j++) if (rp[i][0].distanceTo(rp[j][0]) < Math.min(rp[i][1], rp[j][1])) stacked++;
        if (stacked) out.push(`${id} ${where}: ${stacked} pairs of task rings sit on top of each other (one ring per task, at its own work)`);
        stand(where);
        if (fullRule || !n) {
          let off = 0;
          boxes.forEach((m) => {
            const bb = m.geometry.boundingBox;
            for (let k = 0; k < 8; k++) {
              corner.set(k & 1 ? bb.max.x : bb.min.x, k & 2 ? bb.max.y : bb.min.y, k & 4 ? bb.max.z : bb.min.z).applyMatrix4(m.matrixWorld).project(camera);
              off = Math.max(off, Math.abs(corner.x), Math.abs(corner.y));
            }
          });
          if (off > 1.02) out.push(`${id} ${where}: framing, parts reach ${(off * 100).toFixed(0)}% of the half-view (cropped)`);
        }
        if (where !== "step 1") fasteners.forEach((f, i) => { // step 1 is the loose parts layout
          const head = new THREE.Vector3().setFromMatrixPosition(f.matrixWorld);
          const dir = new THREE.Vector3(0, -1, 0).transformDirection(f.matrixWorld);
          // sample just under the head (head disc is 0.45 thick) and just above it: a seated screw has
          // material under its head and none above; a reversed one is the other way round
          const tipIn = inside(head.clone().addScaledVector(dir, Math.min(1, f.userData.fastener))), backIn = inside(head.clone().addScaledVector(dir, -0.6));
          if (!tipIn && backIn) out.push(`${id} ${where}: screw #${i} reversed (head at ${head.toArray().map((v) => v.toFixed(1)).join(",")})`);
        });
        // tips: in the finished object every screw ends inside material. A point 0.3 cm short of the shaft's end in no
        // part means the screw is too long for the part (pokes out the far side) or ends in a gap.
        // Exempt: a tip inside a tube's cavity (MARIUS, MULIG), and screws through sheet metal only (every part crossed
        // under 1 cm thick: HYLLIS, KNARREVIK), where a tip past the last sheet is how they're built.
        if (where === "assembled") {
          // every placed fitting leaves a hole (addHoles): screws, dowels with a seated spot, cam locks
          if (b.holes) {
            const holed = new Set(b.holes.map((x) => x.f)), bare = { screw: 0, dowel: 0, cam: 0 }, all = { screw: 0, dowel: 0, cam: 0 };
            b.root.traverse((o) => {
              const k = o.userData.wall ? null : o.userData.fastener ? "screw" : o.userData.fitting === "dowel" && o.userData.home && o.userData.len ? "dowel" : o.userData.fitting === "cam" && o.userData.home ? "cam" : null;
              if (!k) return; all[k]++; if (!holed.has(o)) bare[k]++;
            });
            Object.keys(bare).forEach((k) => { if (bare[k]) out.push(`${id} assembled: ${bare[k]} of ${all[k]} ${k}s have no hole`); });
          }
          const poke = [], all = [];
          b.root.traverse((m) => { if (m.isMesh && shown(m) && !inFastener(m) && !m.material.isMeshBasicMaterial) { if (!m.geometry.boundingBox) m.geometry.computeBoundingBox(); all.push(m); } });
          const anyBox = (p) => all.some((m) => m.geometry.boundingBox.containsPoint(m.worldToLocal(tmp.copy(p))));
          fasteners.forEach((f, i) => {
            const head = new THREE.Vector3().setFromMatrixPosition(f.matrixWorld);
            const dir = new THREE.Vector3(0, -1, 0).transformDirection(f.matrixWorld), L = f.userData.fastener;
            { const tipP = head.clone().addScaledVector(dir, L - 0.3); if (inside(tipP) || anyBox(tipP)) return; } // inside() also counts the wall
            // thickest run of solid material along the shaft
            let run = 0, best = 0;
            for (let d = 0; d <= L; d += 0.1) { if (inside(head.clone().addScaledVector(dir, d))) best = Math.max(best, run += 0.1); else run = 0; }
            if (best >= 1) poke.push(i);
          });
          if (poke.length) out.push(`${id} assembled: ${poke.length} of ${fasteners.length} screw tips end outside any part (#${poke.slice(0, 6).join(", #")})`);
          // square entry: a screw goes in straight, along the face normal where it enters (a tilted screw reads as a modelling slip)
          const ray = new THREE.Raycaster(), nrm = new THREE.Vector3(), skew = [];
          fasteners.forEach((f, i) => {
            const head = new THREE.Vector3().setFromMatrixPosition(f.matrixWorld), dir = new THREE.Vector3(0, -1, 0).transformDirection(f.matrixWorld);
            ray.set(head.clone().addScaledVector(dir, -0.5), dir); ray.far = 1.5;
            const hit = ray.intersectObjects(all, false).find((h) => h.face && !h.object.geometry.type.startsWith("Cylinder") && !h.object.geometry.type.startsWith("Tube") && !h.object.geometry.type.startsWith("Lathe"));
            if (!hit) return;
            nrm.copy(hit.face.normal).transformDirection(hit.object.matrixWorld);
            if (Math.abs(nrm.dot(dir)) < 0.94) skew.push(`${i} (${(Math.acos(Math.abs(nrm.dot(dir))) * 180 / Math.PI).toFixed(0)}°)`);
          });
          if (skew.length) out.push(`${id} assembled: ${skew.length} screws enter their part at an angle (#${skew.slice(0, 6).join(", #")})`);
          // mid-air bolts and nuts (r8, A3): a hand-made bolt (`userData.bolt`, or a headed screwLike with no `len`) or a
          // K.nut whose head or face (its origin) sits more than 0.3 cm off the part it bears on. A ray from 2 cm back
          // along `out` (the side it comes from) towards the part: the first part face it meets is where the head belongs.
          // The MARIUS bowed frame left the bolt head buried in frame A and the nut 1.4 cm under frame B
          {
            const solidsA = []; b.root.traverse((m) => { if (m.isMesh && shown(m) && !m.material.isMeshBasicMaterial && !inTool(m)) { let fit = false; for (let p = m; p && p !== b.root; p = p.parent) if (p.userData.fastener || p.userData.fitting || p.userData.nut || p.userData.screwLike || p.userData.bolt) fit = true; if (!fit) solidsA.push(m); } });
            const rcA = new THREE.Raycaster(), oA = new THREE.Vector3(), dA = new THREE.Vector3(), off = [];
            b.root.traverse((f) => {
              const isBolt = f.userData.bolt || (f.userData.screwLike && !f.userData.len);
              if (!(isBolt || f.userData.nut) || !shown(f) || !f.userData.out) return;
              dA.fromArray(f.userData.out).normalize().transformDirection(f.parent.matrixWorld);
              f.getWorldPosition(oA).addScaledVector(dA, 2);
              rcA.set(oA, dA.clone().negate()); rcA.far = 6;
              const hit = rcA.intersectObjects(solidsA, false)[0], gap = hit ? hit.distance - 2 : Infinity;
              if (Math.abs(gap) > 0.3) off.push(`${f.userData.nut ? "nut" : "bolt"} ${isFinite(gap) ? (gap > 0 ? `${gap.toFixed(1)} cm off` : `${(-gap).toFixed(1)} cm into it`) : "with no part under it"}`);
            });
            if (off.length) out.push(`${id} assembled: ${off.length} bolts or nuts sit off the part they bear on (${off.slice(0, 3).join("; ")})`);
          }
          // head size (r9, A2): a K.screw whose head is more than 25% off its drawn size. With `userData.drawn = { headD,
          // len, src }` the head diameter is compared with headD, or, when the kit gives the drawn length under the head
          // too (a screw the model scales, DALFRED), the head-to-length ratios. Without it, a pan head must be 0.25-0.8 of
          // its length under the head across (cap heads too). Wall screws are exempt: not in the box, the manual gives no size, so the ratio has nothing to test: the r8-r9 pan heads ran 0.4 to 1.4 times the drawn size (KNARREVIK, LACK
          // coffee, RAST), tied to the shank radius
          {
            const bad = [];
            b.root.traverse((f) => {
              const R = f.userData.headR, L = f.userData.fastener; if (!R || !L) return;
              const dr = f.userData.drawn, D = 2 * R;
              if (dr && dr.headD) {
                const want = dr.len ? (dr.headD / dr.len) * L : dr.headD;
                if (Math.abs(D - want) > 0.25 * want) bad.push(`${D.toFixed(2)} cm head, drawn ${want.toFixed(2)}${dr.src ? ` (${dr.src})` : ""}`);
              } else if ((f.userData.head === "pan" || f.userData.head === "cap") && !f.userData.wall && (D < 0.25 * L || D > 0.8 * L)) bad.push(`pan head ${D.toFixed(2)} cm on ${L.toFixed(2)} cm, no drawn size`);
            });
            if (bad.length) out.push(`${id} assembled: ${bad.length} screw heads are off their drawn size (${[...new Set(bad)].slice(0, 3).join("; ")}; set K.screw headR, and userData.drawn from the parts page)`);
          }
        }
      };
      /**
       * At a step's end pose (round 2):
       *  - room geometry: a large, thin, lit mesh that is none of the product's parts (pieces(), boxParts, decor), such as a
       *    wall or a floor slab. The rule is "the object only". Over 80 in two dimensions and under 5 in the third.
       *  - unsupported parts: groups of touching visible meshes (world boxes, 0.3 tolerance) that reach neither the floor
       *    (floor products) nor, for wall products, the wall plane at root z = 0, nor a tool or the fingertip that holds
       *    them. Fittings count as connectors; a group of fittings only is the waiting check's business (DALFRED's hub
       *    floated with one leg on in round 1). Step 1 is the loose parts layout.
       *  - lifted (v124, floor products): a group resting 0.15–1.5 cm above the floor with nothing under it lost its feet.
       *  - fitsToo (v124, tasks ticked out of order): groups of fittings only that touch no part are reported too.
       */
      /**
       * A2 (r13): a wall product's bench. Its parts are laid out and put together on an undrawn bench or worktop, so
       * there is no floor to rest on: step 1's floor is its lowest shown part (tools left out), and a build's
       * `benchFloor: { y, steps }` (root y, 1-based steps) names it for other bench steps. Null for floor products and
       * other steps. LACK shelf's rail floated 5.3 cm over the step 1 layout and passed
       */
      const benchY = (where) => {
        if (floorY !== null) return null;
        const s = +((/^step (\d+)/.exec(where) || [])[1] || 0); if (!s) return null;
        const bf = b.benchFloor;
        if (bf && (bf.steps || []).includes(s)) { b.root.updateMatrixWorld(true); return b.root.localToWorld(new THREE.Vector3(0, bf.y, 0)).y; }
        if (s !== 1) return null;
        b.root.updateMatrixWorld(true); let low = Infinity; const v = new THREE.Vector3();
        b.root.traverse((m) => {
          if (!m.isMesh || !shown(m) || m.material.isMeshBasicMaterial || m.material.isShadowMaterial || m.material === K.M.hole) return;
          for (let p = m; p && p !== b.root; p = p.parent) if (p.userData.tool) return;
          const pos = m.geometry.attributes.position; for (let k = 0; k < pos.count; k++) low = Math.min(low, v.fromBufferAttribute(pos, k).applyMatrix4(m.matrixWorld).y);
        });
        return low === Infinity ? null : low;
      };
      const stand = (where, { fitsToo = false } = {}) => {
        const scene = b.root.parent || b.root, sz = new THREE.Vector3(), solids = [], tools = [];
        // r13 (A2): on a wall product's bench, parts rest on the bench as on a floor; step 1 is judged then too
        const bench = benchY(where), fy = floorY ?? bench, layout = /^step 1( |$)/.test(where) && bench === null;
        const toolTree = (o) => { for (let p = o; p; p = p.parent) if (p.userData.tool) return true; return false; };
        const fitOf = (o) => { let f = null; for (let p = o; p && p !== b.root; p = p.parent) if (p.userData.fastener || p.userData.fitting || p.userData.nut) f = p; return f; };
        let room = 0, roomSize = "";
        scene.traverse((m) => {
          if (!m.isMesh || !shown(m) || m.material.isMeshBasicMaterial || m.material.isShadowMaterial) return;
          if (toolTree(m)) { tools.push(new THREE.Box3().setFromObject(m).expandByScalar(2)); return; }
          const box = new THREE.Box3().setFromObject(m); box.getSize(sz);
          const d = [sz.x, sz.y, sz.z].sort((p, q) => p - q);
          if (d[1] > 80 && d[0] < 5 && !partSet.has(m)) { room++; roomSize = `${Math.round(d[2])}×${Math.round(d[1])}`; }
          let under = false; for (let p = m; p; p = p.parent) if (p === b.root) under = true;
          if (under && !layout) solids.push({ m, box: box.expandByScalar(0.3), fit: fitOf(m) });
        });
        if (room) out.push(`${id} ${where}: ${room} large flat meshes (${roomSize}) are not product parts (no walls or floors: show the object only)`);
        if (layout || !solids.length) return; // step 1 and its tasks: the loose parts layout (on a floor product)
        // union-find over touching meshes
        const up = solids.map((_, i) => i), find = (i) => (up[i] === i ? i : (up[i] = find(up[i])));
        for (let i = 0; i < solids.length; i++) for (let j = i + 1; j < solids.length; j++) if (solids[i].box.intersectsBox(solids[j].box)) up[find(i)] = find(j);
        const groups = new Map();
        solids.forEach((s, i) => { const r = find(i); if (!groups.has(r)) groups.set(r, []); groups.get(r).push(s); });
        const wallLocal = new THREE.Vector3(), corner = new THREE.Vector3();
        const grounded = (s) => {
          if (fy !== null && s.box.min.y <= fy + 0.8) return true; // box already grown by 0.3: within 0.5 of the floor or bench
          if (floorY !== null) return false;
          // wall products: the box's corners in root space reach the wall (z = 0) or the undrawn worktop they are put
          // together on (y = 0, BEKVÄM)
          for (let k = 0; k < 8; k++) { corner.set(k & 1 ? s.box.max.x : s.box.min.x, k & 2 ? s.box.max.y : s.box.min.y, k & 4 ? s.box.max.z : s.box.min.z); b.root.worldToLocal(wallLocal.copy(corner)); if (wallLocal.z <= 0.5 || wallLocal.y <= 0.5) return true; }
          return false;
        };
        const loose = [], lifted = [], lone = [];
        const held = (g) => g.some((s) => tools.some((t) => t.intersectsBox(s.box)));
        groups.forEach((g) => {
          // fitsToo (tasks ticked out of order): fittings touching no part show a later task's fitting with nothing it
          // fixes to (KALLAX 6: plates and caps with no angle or wall screw behind them)
          // r18: a part with `userData.wallMount` (K.wallMount: BILLY's brackets, screwed to the wall before the unit comes
          // back) hangs on the undrawn wall: it and what touches it are held
          const onWall = (g2) => g2.some((s) => { for (let q = s.m; q && q !== b.root; q = q.parent) if (q.userData.wall || q.userData.wallMount) return true; return false; });
          if (g.every((s) => s.fit)) { if (fitsToo && !g.some(grounded) && !held(g) && !onWall(g)) lone.push(g.length); return; } // wall screws are held by the undrawn wall (KALLAX 6)
          // r18 review: only the wall mount itself is held; the parts touching it are still judged (a bookcase hovering after
          // the push-back, a floating shelf)
          const mounted = (s) => { for (let q = s.m; q && q !== b.root; q = q.parent) if (q.userData.wallMount) return true; return false; };
          g = g.filter((s) => !mounted(s)); if (!g.length) return;
          // floor products: a group resting just above the floor (grounded below allows 1.1) has lost its feet (KALLAX
          // after step 5: felt pads hidden, the unit 0.4 cm up). Boxes are grown by 0.3
          if (floorY !== null && !held(g)) {
            const gap = Math.min(...g.map((s) => s.box.min.y + 0.3)) - floorY;
            if (gap >= 0.15 && gap <= 1.5) { lifted.push(gap); return; }
          }
          if (g.some(grounded)) return;
          if (g.some((s) => tools.some((t) => t.intersectsBox(s.box)))) return; // held by a tool or the hand
          if (bench !== null && /^step 1( |$)/.test(where) && g.every((s) => s.fit)) return; // fittings in the layout: the waiting check's
          const big = g.filter((s) => !s.fit).map((s) => s.m.geometry.boundingBox || (s.m.geometry.computeBoundingBox(), s.m.geometry.boundingBox)).map((bb) => bb.getSize(new THREE.Vector3()).toArray().map((v) => Math.round(v)).join("×"));
          loose.push(big[0]);
        });
        // A2 (r13): on the bench, a part more than 0.5 cm above it needs a part under it, not just beside it (LACK shelf's
        // rail, 5 cm up, touched the shelf's edge side by side)
        // Judged per part (a demo piece, else the root's child): a part's upper meshes rest on its own lower ones
        // (TERTIAL's lamp head and arm are many meshes)
        if (bench !== null) {
          const pieceRoots = new Set(K.demoPieces(b).map(([o]) => o));
          const partOf = (m) => { let top = m; for (let p = m; p && p !== b.root; p = p.parent) { if (pieceRoots.has(p)) return p; top = p; } return top; };
          const parts = new Map();
          solids.forEach((s) => { if (s.fit || tools.some((t) => t.intersectsBox(s.box))) return; const k = partOf(s.m); if (!parts.has(k)) parts.set(k, { box: new THREE.Box3(), mine: [] }); const e = parts.get(k); e.box.union(s.box); e.mine.push(s); });
          parts.forEach((e) => {
            const s = e.box; if (s.min.y + 0.3 <= bench + 0.5) return;
            const under = solids.some((o) => !e.mine.includes(o) && o.box.max.y - 0.3 <= s.min.y + 0.3 + 0.5 && o.box.max.y >= s.min.y && o.box.min.x < s.max.x - 0.6 && o.box.max.x > s.min.x + 0.6 && o.box.min.z < s.max.z - 0.6 && o.box.max.z > s.min.z + 0.6);
            if (!under) loose.push(s.getSize(new THREE.Vector3()).subScalar(0.6).toArray().map((v) => Math.round(v)).join("×") + ` ${(s.min.y + 0.3 - bench).toFixed(1)} cm up`);
          });
        }
        if (loose.length) out.push(`${id} ${where}: ${loose.length} parts touch neither the ${bench !== null ? "bench (its lowest part)" : "floor"}${floorY === null ? " nor the wall" : ""} nor another part (${loose.slice(0, 4).join(", ")})`);
        if (lifted.length) out.push(`${id} ${where}: ${lifted.length} parts rest ${Math.max(...lifted).toFixed(1)} cm above the floor with nothing under them (lost feet or pads?)`);
        if (lone.length) out.push(`${id} ${where}: ${lone.reduce((a, c) => a + c, 0)} fittings touch no part (shown before what they fix to)`);
      };
      /**
       * Fittings on another part's axis (round 2), in the assembled pose:
       *  - a fitting's seat (screw head, plug cap or cam face at its origin; a dowel's centre) within the larger shank radius of
       *    another fitting's axis segment (head to tip; a dowel's two ends): two fittings in one hole. Cam lock + cam bolt
       *    (the cam grips the bolt's head), a pin in its plug (`inPlug`) and wall screws are intended pairs.
       *  - a fitting's seat on the axis of a bored part (`userData.bore`) that another part passes through, within that
       *    part's run along the axis: DALFRED's plate screw sat where the spindle goes. A fitting that is itself the thing
       *    through the bore (TERTIAL's clamp screw) has no other passer and isn't flagged; fittings riding on the passer
       *    (the spindle's own end plug) are its parts.
       */
      const onAxis = () => {
        b.root.updateMatrixWorld(true);
        const fits = [];
        b.root.traverse((o) => {
          if (!shown(o) || o.userData.wall) return;
          const kind = o.userData.fastener ? "screw" : o.userData.fitting;
          if (!kind || !o.userData.r && !o.userData.fastener) return;
          for (let p = o.parent; p && p !== b.root; p = p.parent) if (p.userData.fastener || p.userData.fitting) return; // a screw inside a fitting group
          const seat = o.getWorldPosition(new THREE.Vector3()), ax = new THREE.Vector3(0, 1, 0).transformDirection(o.matrixWorld);
          const r = o.userData.r || 0.2;
          // the axis segment: screw head to tip along -y; dowel centred, ±len/2; plug and cam body about 1.2 down
          const a = kind === "dowel" ? seat.clone().addScaledVector(ax, (o.userData.len || 3) / 2) : seat.clone();
          const z = kind === "dowel" ? seat.clone().addScaledVector(ax, -(o.userData.len || 3) / 2) : seat.clone().addScaledVector(ax, -(o.userData.fastener || 1.2));
          fits.push({ o, kind, seat, a, z, r });
        });
        const seg = new THREE.Line3(), cp = new THREE.Vector3();
        let pairs = 0; const what = [];
        fits.forEach((f, i) => fits.forEach((g, j) => {
          if (i === j) return;
          const kinds = [f.kind, g.kind].sort().join("+");
          if (kinds === "cam+screw" || f.o.userData.inPlug || g.o.userData.inPlug) return;
          // r18: a fitting stacked on another on one axis by design (`userData.through`: TEODORES's screw through its spacer)
          if (f.o.userData.through === g.o || g.o.userData.through === f.o) return;
          if (j < i && (seg.set(f.a, f.z), seg.closestPointToPoint(g.seat, true, cp).distanceTo(g.seat) < Math.max(f.r, g.r))) return; // that pair is already counted
          seg.set(g.a, g.z);
          if (seg.closestPointToPoint(f.seat, true, cp).distanceTo(f.seat) >= Math.max(f.r, g.r)) return;
          pairs++; what.push(`${f.kind} at ${f.seat.toArray().map((v) => v.toFixed(1)).join(",")} on a ${g.kind}`);
        }));
        if (pairs) out.push(`${id} assembled: ${pairs} fittings sit on another fitting's axis (${what.slice(0, 3).join("; ")})`);
        // bored parts and what passes through them
        const meshes = []; b.root.traverse((m) => { if (m.isMesh && shown(m) && !m.material.isMeshBasicMaterial) meshes.push(m); });
        const fitAnc = (m) => { for (let p = m; p && p !== b.root; p = p.parent) if (p.userData.fastener || p.userData.fitting) return true; return false; };
        const v = new THREE.Vector3(), line = new THREE.Line3();
        const inBore = new Set(); const where = [];
        meshes.filter((m) => m.userData.bore).forEach((part) => {
          const bo = part.userData.bore, r = typeof bo === "number" ? bo : bo.r;
          if (!part.geometry.boundingBox) part.geometry.computeBoundingBox();
          const c = typeof bo === "number" ? part.geometry.boundingBox.getCenter(new THREE.Vector3()) : new THREE.Vector3(bo.x, 0, bo.z);
          const p0 = part.localToWorld(c.clone().setY(0)), p1 = part.localToWorld(c.clone().setY(1));
          line.set(p0, p1); const dir = p1.clone().sub(p0).normalize();
          const perp = (p) => line.closestPointToPoint(p, false, cp).distanceTo(p), along = (p) => v.copy(p).sub(p0).dot(dir);
          // a passer: a solid that isn't a fitting or bored itself, every vertex within the bore (a spindle, a sleeve)
          const passers = meshes.filter((m) => {
            if (m === part || m.userData.bore || fitAnc(m) || m.geometry.type.startsWith("Torus")) return false;
            const pos = m.geometry.attributes.position; if (!pos || pos.count > 4000) return false;
            for (let k = 0; k < pos.count; k++) if (perp(v.fromBufferAttribute(pos, k).applyMatrix4(m.matrixWorld)) > r + 0.1) return false;
            return true;
          });
          passers.forEach((ps) => {
            let lo = Infinity, hi = -Infinity; const pos = ps.geometry.attributes.position;
            for (let k = 0; k < pos.count; k++) { const s = along(v.fromBufferAttribute(pos, k).applyMatrix4(ps.matrixWorld)); lo = Math.min(lo, s); hi = Math.max(hi, s); }
            fits.forEach((f) => {
              let own = false; for (let p = f.o.parent; p && p !== b.root; p = p.parent) if (p === ps.parent) own = true; // rides on the passer (its end plug)
              if (own || perp(f.seat) >= r) return;
              const s = along(f.seat); if (s < lo - 1 || s > hi + 1) return;
              if (inBore.has(f)) return; inBore.add(f); where.push(`${f.kind} at ${f.seat.toArray().map((x) => x.toFixed(1)).join(",")}`);
            });
          });
        });
        if (inBore.size) out.push(`${id} assembled: ${inBore.size} fittings sit in a bore another part runs through (${where.slice(0, 3).join("; ")})`);
      };
      // hidden: screws and fittings this step drives in (driveIn / lockCams) that the step camera can't see as they seat,
      // because another visible part lies between the camera and the fitting. Flags a step when most are hidden.
      const ray = new THREE.Raycaster();
      // r16: calibrated on round 16: LACK coffee's double screws at the whole-table view were 3.5% (unreadable), the
      // smallest hand-turned fitting the products frame on purpose is MARIUS's nut at 4.5%
      const HAND_MIN = 0.04;
      const HAND_FIT_CM = 12; // r16: a hand-turned part up to this diagonal is a fitting (a double screw, a nut), not a leg
      const hidden = (where) => {
        const camera = K.devCamera(), driven = [], solids = [], tappers = [];
        b.root.traverse((o) => { if (o.userData.driven && shown(o)) driven.push(o); if (o.userData.taps) tappers.push(o); });
        if (!driven.length && !tappers.length) return;
        const eye = camera.getWorldPosition(new THREE.Vector3());
        const within = (o, f) => { for (let p = o; p; p = p.parent) if (p === f) return true; return false; };
        let n = 0, blocker = "", seen = 0, judged = 0, handSmall = Infinity, handN = 0;
        const ui = uiRects(id, where), underUi = new Map(); // phone stage: fittings seated under the UI, by UI part
        // per batch too (v121): RAST's 4 glides were all hidden on the far face, but the step's 8 plugs and pins outvoted them.
        // A batch is the fittings of one kind and size driven into one parent (review v121: RAST's plugs and pins share the back).
        // Not split by side: pairs of dowels and cams hidden inside their joints by design then flood the report
        const batches = new Map(), batchOf = (f) => `${f.parent.uuid}:${f.userData.fitting || "screw"}:${f.userData.r ?? ""}${window.rakkebStrict ? ":" + Math.sign(Math.round(f.userData.home[0])) : ""}`; // strict (dev opt-in): per side too // judged: fittings shown at their seat (the hidden ratio's base, review v113)
        const fb = new THREE.Box3(), fc = new THREE.Vector3();
        driven.forEach((f) => {
          // seek its timeline to the moment it seats: by the step's end, dowels and cam bolts are inside the joint by design
          // callbacks on: some steps pose parts only through onUpdate (KNARREVIK's turn-over)
          const { tl, t } = f.userData.driven; tl.time(t, false); b.root.updateMatrixWorld(true);
          // judged through the follow camera framing it at its seat, when the step has one (v113), else the step camera
          const view = K.devFollowCamera(tl, t) || camera, from = view === camera ? eye : view.getWorldPosition(new THREE.Vector3());
          // tools and the fingertip hold the fitting: they never hide it (TERTIAL's pinched spring, v125)
          solids.length = 0; b.root.traverse((o) => { if (o.isMesh && shown(o) && !o.material.isMeshBasicMaterial && !(() => { for (let q = o; q; q = q.parent) if (q.userData.tool) return true; return false; })()) solids.push(o); });
          // a point 0.5 cm out from the seat, on the side it is driven in from (`out`): the head, the dowel's free end, the cam's face
          const h = new THREE.Vector3().fromArray(f.userData.home), o = new THREE.Vector3().fromArray(f.userData.out).normalize();
          const p = f.parent.localToWorld(h.addScaledVector(o, f.userData.fitting === "dowel" ? 1 : 0.5));
          // a fitting seated inside the driven part (LACK's double screw inside its leg) is not a blocker
          const fbox = new THREE.Box3().setFromObject(f).expandByScalar(0.3), cb = new THREE.Box3(), cc = new THREE.Vector3();
          const insideF = (o) => { for (let q = o; q && q !== b.root; q = q.parent) if (q.userData.fitting || q.userData.fastener || q.userData.screwLike || q.userData.home) { cb.setFromObject(q); return fbox.containsBox(cb) || (fbox.containsPoint(cb.getCenter(cc)) && cb.getSize(cc).length() < 12); } return false; };
          const blockAt = (pt) => { const d = pt.clone().sub(from), dist = d.length(); ray.set(from, d.normalize()); ray.far = dist - 0.05; return ray.intersectObjects(solids, false).find((h) => !within(h.object, f) && !insideF(h.object)); };
          let block = blockAt(p);
          // r9 (A1): a fitting threaded on a rod (TERTIAL's nut) puts that point on the rod's axis, inside the rod. When
          // the point lies inside a solid's own box, judge the fitting by points on its outer surface instead: its rim at
          // mid-height, 0.05 out, in 8 directions round its axis; seen when the one nearest the eye is clear
          const geoBox = (m) => { if (!m.geometry.boundingBox) m.geometry.computeBoundingBox(); return m.geometry.boundingBox; };
          // only when the mesh that blocks the ray holds the point (the rod through the fitting's own bore): a bent frame's
          // or a lathe's box covers most of a product, and must not loosen the check elsewhere (review)
          // and only when the hit is at the point itself (within 0.6 cm of it), not a part in front of the fitting (review)
          if (block && block.distance >= from.distanceTo(p) - 0.6 && geoBox(block.object).containsPoint(block.object.worldToLocal(p.clone()))) {
            (window.rakkebRimJudged ||= []).push(`${id} ${where}`); // dev table: fittings judged by their rim
            const inv = new THREE.Matrix4().copy(f.matrixWorld).invert(), lb = new THREE.Box3(), mb2 = new THREE.Box3();
            f.traverse((m) => { if (!m.isMesh || !shown(m)) return; for (let q = m; q && q !== f; q = q.parent) if (q.userData.tool) return; if (!m.geometry.boundingBox) m.geometry.computeBoundingBox(); lb.union(mb2.copy(m.geometry.boundingBox).applyMatrix4(inv.clone().multiply(m.matrixWorld))); });
            if (!lb.isEmpty()) {
              const rad = Math.max(-lb.min.x, lb.max.x, -lb.min.z, lb.max.z) + 0.05, my = (lb.min.y + lb.max.y) / 2;
              const rim = Array.from({ length: 8 }, (_, k) => new THREE.Vector3(rad * Math.cos((k * Math.PI) / 4), my, rad * Math.sin((k * Math.PI) / 4)).applyMatrix4(f.matrixWorld));
              rim.sort((u, v) => u.distanceTo(from) - v.distanceTo(from));
              block = blockAt(rim[0]);
            }
          }
          // its size on screen at the seat, as a share of the view height (NDC spans 2)
          fb.makeEmpty(); f.traverse((m) => { if (!m.isMesh || !shown(m)) return; for (let q = m; q && q !== f; q = q.parent) if (q.userData.tool) return; fb.expandByObject(m); }); if (fb.isEmpty()) return; judged++;
          const bt = batches.get(batchOf(f)) || { n: 0, of: 0, kind: f.userData.fitting || "screw" }; bt.of++; if (block) bt.n++; batches.set(batchOf(f), bt); let lo = Infinity, hi = -Infinity, lx = Infinity, hx = -Infinity;
          for (let k = 0; k < 8; k++) { fc.set(k & 1 ? fb.max.x : fb.min.x, k & 2 ? fb.max.y : fb.min.y, k & 4 ? fb.max.z : fb.min.z).project(view); lo = Math.min(lo, fc.y); hi = Math.max(hi, fc.y); lx = Math.min(lx, fc.x); hx = Math.max(hx, fc.x); }
          seen = Math.max(seen, Math.max(hi - lo, hx - lx) / 2);
          // r16: a fitting threaded on by hand (K.handTurn; not a leg or a foot) is judged on its own: the step's largest
          // fitting let LACK coffee's double screws turn at a few pixels while its legs filled the view
          { const hd = f.userData.handDriven; if (hd && hd === f.userData.driven && hd.turn && fb.getSize(fc).length() <= HAND_FIT_CM) { handSmall = Math.min(handSmall, Math.max(hi - lo, hx - lx) / 2); handN++; } }
          { const name = underUI(ui, fb.getCenter(fc).project(view)); if (name) underUi.set(name, (underUi.get(name) || 0) + 1); } // phone stage: seated under the UI
          if (block) { n++; const g = block.object.geometry; if (!g.boundingBox) g.computeBoundingBox(); blocker = g.boundingBox.getSize(new THREE.Vector3()).toArray().map((v) => Math.round(v)).join("×"); }
        });
        // K.tap blows: the struck point, 0.5 cm back along the tool, seen at the moment of the blow
        let blows = 0, blind = 0;
        tappers.forEach((tool) => tool.userData.taps.forEach(({ tl, t, p, back }) => {
          tl.time(t, false); b.root.updateMatrixWorld(true); // callbacks on, as the step plays
          if (!shown(tool)) return;
          blows++;
          solids.length = 0; b.root.traverse((o) => { if (o.isMesh && shown(o) && !o.material.isMeshBasicMaterial && !(() => { for (let k = o; k; k = k.parent) if (k.userData.tool) return true; return false; })()) solids.push(o); }); // tools never blind a blow (review v125)
          const q = tool.parent.localToWorld(new THREE.Vector3().fromArray(p).addScaledVector(new THREE.Vector3().fromArray(back), 0.5));
          const dir = q.clone().sub(eye), dist = dir.length();
          ray.set(eye, dir.normalize()); ray.far = dist - 0.05;
          if (ray.intersectObjects(solids, false).some((h) => !within(h.object, tool))) blind++;
        }));
        // back to the step's end state, for the checks that follow
        gsap.globalTimeline.getChildren(true, true, true).forEach((t) => t.progress(1, true)); b.root.updateMatrixWorld(true);
        // the largest fitting the step drives must be at least 1% of the view height when it seats: NISSAFORS's click
        // fasteners (0.9%) and LACK coffee's shelf screws (0.8%) were specks on a whole-product view (v106)
        if (driven.length) (window.rakkebSizes = window.rakkebSizes || {})[`${id} ${where}`] = +(seen * 100).toFixed(1); // dev table: largest driven fitting, % of view
        underUi.forEach((k, name) => out.push(`${id} ${where}: on a phone stage ${k} of ${judged} fittings it drives seat under the ${name}`));
        if (driven.length && seen < 0.01) out.push(`${id} ${where}: the fittings it drives are ${(seen * 100).toFixed(1)}% of the view (frame the joint, not the product)`);
        if (handN) (window.rakkebHandSizes ||= {})[`${id} ${where}`] = +(handSmall * 100).toFixed(2); // dev table: smallest hand-turned fitting, % of view
        if (!(driven.length && seen < 0.01) && handN && handSmall < HAND_MIN) out.push(`${id} ${where}: a fitting it turns by hand is ${(handSmall * 100).toFixed(1)}% of the view, under ${HAND_MIN * 100}% (K.follow the joint while the hand turns it)`);
        if (n > judged / 2) out.push(`${id} ${where}: ${n} of ${judged} fittings it drives are hidden from the step camera (behind a ${blocker} part)`);
        else batches.forEach((bt) => { if (bt.of > 1 && bt.n > bt.of / 2) out.push(`${id} ${where}: ${bt.n} of ${bt.of} ${bt.kind}s driven into one part are hidden from the camera`); });
        if (blind > blows / 2) out.push(`${id} ${where}: ${blind} of ${blows} tool blows are hidden from the step camera`);
      };
      // A1 (r10): the tool stays in frame. Through each K.driveIn / K.tighten / lockCams stroke (3 samples), the turning
      // tool's tip, projected through the camera framing it (the K.follow close-up when one has landed, else the step
      // camera), must lie inside the canvas, and on a phone stage outside the UI drawn over it. HYLLIS step 6's driver
      // worked off the edge of a close-up
      const inFrame = (where) => {
        const camera = K.devCamera(), ui = uiRects(id, where), v = new THREE.Vector3();
        let strokes = 0, off = 0, under = 0, offWhat = "", underWhat = "";
        b.root.traverse((o) => {
          if (!o.userData.fastener && o.userData.fitting !== "cam") return;
          const es = [o.userData.driven, o.userData.tightened].filter((e, i, all) => e && e.mid !== undefined && e.by && e.by !== "hand" && all.indexOf(e) === i);
          es.forEach((e) => {
            const end = e.t, t0 = 2 * e.mid - end; let seen = false, isOff = false, isUnder = null;
            [0.2, 0.5, 0.8].forEach((q) => {
              const at = t0 + q * (end - t0);
              e.tl.time(0, false); e.tl.time(at, false); b.root.updateMatrixWorld(true);
              const tool = o.children.find((c) => c.userData.tool && shown(c));
              if (!tool) return;
              seen = true;
              const view = K.devFollowCamera(e.tl, at) || camera;
              tool.getWorldPosition(v).project(view);
              if (Math.abs(v.x) > 1 || Math.abs(v.y) > 1) isOff = true;
              else { const name = underUI(ui, v); if (name) isUnder = name; }
            });
            if (!seen) return;
            strokes++;
            if (isOff) { off++; offWhat = e.by; } else if (isUnder) { under++; underWhat = `${e.by} under the ${isUnder}`; }
          });
        });
        gsap.globalTimeline.getChildren(true, true, true).forEach((t) => t.progress(1, true)); b.root.updateMatrixWorld(true); K.parkTools();
        // dev table: strokes judged per step, so a product whose strokes the check never samples shows up (review)
        (window.rakkebFrames ||= {})[`${id} ${where}`] = strokes;
        if (off) out.push(`${id} ${where}: the ${offWhat} tip leaves the frame in ${off} of ${strokes} tool strokes (frame the joint, or K.follow it)`);
        if (under) out.push(`${id} ${where}: on a phone stage the tool tip works under the UI in ${under} of ${strokes} strokes (${underWhat})`);
      };
      // A2 (r10): face-down layout parts. In step 1, a laid-out piece of hardware (a plate, angle or bracket at most
      // HARDWARE_CM across, none of it in the product's finish) whose hole decals (M.hole discs and squares) facing up or down all face the floor shows its
      // plain face: the KALLAX plates lay face down while page 10 draws them face up. Panels are left out: they lie in
      // the pose their first step builds them in (a table top right way up, its leg holes underneath). A part the manual
      // lays face down carries `userData.faceDown` (its page)
      const HARDWARE_CM = 12;
      const faceDown = (where) => {
        const flat = new Set(["CircleGeometry", "PlaneGeometry", "RingGeometry"]), n = new THREE.Vector3(), bad = [];
        const fit = (o) => { for (let q = o; q && q !== b.root; q = q.parent) if (q.userData.fastener || q.userData.fitting || q.userData.screwLike || q.userData.tool) return true; return false; };
        b.root.updateMatrixWorld(true);
        const sz = new THREE.Vector3();
        new Set([...K.demoPieces(b).map(([o]) => o), ...(b.boxParts || []).flat(3)]).forEach((pc) => {
          if (!pc || !pc.isObject3D || !shown(pc) || fit(pc) || pc.userData.faceDown) return;
          if (new THREE.Box3().setFromObject(pc).getSize(sz).x > HARDWARE_CM || sz.y > HARDWARE_CM || sz.z > HARDWARE_CM) return;
          let finish = false; pc.traverse((m) => { if (m.isMesh && b.mat && m.material === b.mat) finish = true; }); if (finish) return; // a small panel (BEKVÄM's sides)
          let up = 0, down = 0;
          pc.traverse((m) => {
            if (!m.isMesh || m.material !== K.M.hole || !flat.has(m.geometry.type) || fit(m)) return;
            n.set(0, 0, 1).transformDirection(m.matrixWorld);
            if (n.y > 0.7) up++; else if (n.y < -0.7) down++;
          });
          if (down && !up) bad.push(`${pc.name || pc.uuid.slice(0, 4)} (${down} holes)`);
        });
        if (bad.length) out.push(`${id} ${where}: ${bad.length} laid-out parts lie with all their holes to the floor: ${bad.slice(0, 4).join(", ")} (K.holesUp, or userData.faceDown with the page)`);
      };
      // A3 (r10): diagonal turns. A K.turnOver of more than 60 degrees about an axis (world) more than 15 degrees off every
      // world axis is a tumble no one makes: the KALLAX stand-up was one 120 degree turn about (-1, 1, -1)/√3, where manual
      // 15 stands it on its end, then turns it. Chain the turns (K.turnChain), or pass `diagonal: "<page>"`
      const turnsSeen = new WeakSet();
      const diagonalTurns = (where) => {
        const pq = new THREE.Quaternion(), rel = new THREE.Quaternion(), ax = new THREE.Vector3();
        gsap.globalTimeline.getChildren(true, true, false).forEach((t) => {
          // turnsSeen spans the whole product run: a stale earlier timeline is reported once, not again per step (review)
          const d = t.data; if (!d || !d.turnOver || !d.q0 || d.diagonal || turnsSeen.has(t)) return; turnsSeen.add(t);
          const g = d.turnOver; if (g.parent) g.parent.getWorldQuaternion(pq); else pq.identity();
          rel.copy(d.q1).multiply(d.q0.clone().invert()).premultiply(pq).multiply(pq.clone().invert()).normalize();
          const ang = 2 * Math.acos(Math.min(1, Math.abs(rel.w))) * 180 / Math.PI;
          if (ang <= 60) return;
          ax.set(rel.x, rel.y, rel.z).normalize();
          const off = Math.acos(Math.min(1, Math.max(Math.abs(ax.x), Math.abs(ax.y), Math.abs(ax.z)))) * 180 / Math.PI;
          if (off > 15) out.push(`${id} ${where}: a ${Math.round(ang)} degree turn about a diagonal axis (${ax.toArray().map((x) => x.toFixed(2)).join(", ")}, ${Math.round(off)} degrees off the nearest world axis): chain it with K.turnChain as the manual turns it`);
        });
      };
      // dips: a part that passes under the floor while the step animates (a slide-in along a tilted pose's axis, a drop
      // that overshoots), not only at its end. Waiting: a screw or fitting that stands still in mid-air, entering no
      // part and not lying on the floor (it should stay hidden until its turn). Samples every running tween.
      const dips = (where, all) => {
        const floorY = benchY(where) ?? floorY0; // r13 (A2): a wall product's bench counts as its floor here too
        // `all`: the top-level tweens and timelines, snapshotted before check() seeks them to the end (gsap then drops
        // finished one-off tweens, such as entrance drops). Top-level only: a timeline seeks its own children
        // coherently; seeking nested tweens one by one builds poses the real playback never shows.
        const worst = new Map(), tmp = new THREE.Vector3(), last = new Map(), waiting = new Map();
        const isFit = (o) => o.userData.fastener || o.userData.fitting;
        // a mesh whose world axes line up with the scene's (a tilted part's box would overstate its overlap)
        const squareOn = (o) => { const e = o.matrixWorld.elements; return [0, 4, 8].every((c) => { const v = [e[c], e[c + 1], e[c + 2]].map(Math.abs), l = Math.hypot(...v); return Math.max(...v) > 0.999 * l; }); };
        /** Penetration of two world boxes: the smallest overlap over the 3 axes (≤ 0: apart or touching). */
        /** r12 (A4): penetration of two meshes' oriented boxes; a mostly-air mesh (low fill) by its vertices instead. */
        const pairDepth = (a, c) => {
          const fa = filled(a.geometry), fc = filled(c.geometry);
          if (fa && fc) return depth(obb(a), obb(c));
          if (!fa && !fc) return Math.min(reach(a, obb(c)), reach(c, obb(a)));
          return fa ? reach(c, obb(a)) : reach(a, obb(c));
        };
        const depthOf = (a, c) => { wa.copy(a.geometry.boundingBox).applyMatrix4(a.matrixWorld); wb.copy(c.geometry.boundingBox).applyMatrix4(c.matrixWorld); return Math.min(...["x", "y", "z"].map((k) => Math.min(wa.max[k], wb.max[k]) - Math.max(wa.min[k], wb.min[k]))); };
        /**
         * c fits inside a's vertical bore: its world footprint lies within the hole. userData.bore = radius (a hole
         * through the part's centre, DALFRED discs) or { r, x, z } with the hole's centre in a's local frame (TERTIAL's
         * clamp foot, threaded off centre).
         */
        const throughBore = (a, c) => {
          const bo = a.userData.bore; if (!bo) return false;
          const r = typeof bo === "number" ? bo : bo.r;
          wb.copy(c.geometry.boundingBox).applyMatrix4(c.matrixWorld);
          const ca = typeof bo === "number" ? wa.copy(a.geometry.boundingBox).applyMatrix4(a.matrixWorld).getCenter(new THREE.Vector3()) : a.localToWorld(new THREE.Vector3(bo.x, 0, bo.z));
          return ["x", "z"].every((k) => wb.min[k] >= ca[k] - r - 0.05 && wb.max[k] <= ca[k] + r + 0.05);
        };
        const within = (o, test) => { for (let p = o; p && p !== b.root; p = p.parent) if (test(p)) return true; return false; };
        const fb = new THREE.Box3(), tb = new THREE.Box3(), dir = new THREE.Vector3();
        // dowel crossings: a part moving across a standing dowel (not along it) cuts through it (KALLAX shelves, v68)
        const HOLLOW = new Set(["TubeGeometry", "TorusGeometry", "LatheGeometry", "RingGeometry"]);
        const passT = new Map(); // dev: when each pair's deepest overlap was sampled
        const firstM = new Map(); // A5 (parts): each solid's pose when it first shows in the step, or ends its last carry
        // r13 (A3): K.carry's tweens, by the part they carry. A part's approach starts where its last carry ends: judged
        // from its first pose, the lamp's path off the desk read as one straight line into TERTIAL's pin block
        const carries = new Map(); gsap.globalTimeline.getChildren(true, true, false).forEach((t) => { if (t.data && t.data.carry) { const c = t.data.carry; if (!carries.has(c)) carries.set(c, []); carries.get(c).push(t); } });
        const carrying = (o) => { for (let p = o; p && p !== b.root; p = p.parent) { const ts = carries.get(p); if (ts && ts.some((t) => t.progress() > 0)) return ts; } return null; };
        const carryDone = new Map(); // mesh -> how many of its carries had ended at the last sample
        const bigWait = new Map(); // A9: per big part, its still samples in mid-air and the longest wait before it moved
        const rootInv = new THREE.Matrix4();
        let hasWall = false; b.root.traverse((o) => { if (o.userData.wall) hasWall = true; });
        const noShadow = new Set(), prevC = new Map(), prevD = new Map(), prevDM = new Map(), crossed = new Set(), passes = new Map(), prevM = new Map(), wa = new THREE.Box3(), wb = new THREE.Box3(), loc = new THREE.Vector3(), ax = new THREE.Vector3(), mv = new THREE.Vector3();
        // at least every 0.25 s of the step's clock (round 6): 20 samples over a long step fell 0.9 s apart, flagged
        // sideways dowel crossings that weren't there and missed short floor dips. Capped so the full audit stays quick
        // r12 (A4): every 0.1 s (a part crossing another between two 0.25 s samples was missed), 240 at most
        const span = clockSpan(all), n = Math.min(240, Math.max(20, Math.ceil(span / 0.1)));
        const waitSamples = Math.ceil(WAIT_FRACTION * n);
        Array.from({ length: n }, (_, k) => k / n).forEach((q) => {
          // callbacks on, as the step plays: tools attach to screws in callbacks, and a key's arm can sweep the floor
          seekAll(all, q, span); b.root.updateWorldMatrix(true, true); // from the stage down: parents above the root can move
          const solids = [], fits = [];
          b.root.traverse((o) => {
            if (isFit(o) && shown(o)) fits.push(o);
            if (!o.isMesh || !shown(o) || o.material.isMeshBasicMaterial) return;
            if (!o.castShadow && o.material !== K.M.hole) { for (let p = o; p && p !== b.root; p = p.parent) if (p.userData.tool) { noShadow.add(p.userData.tool); break; } }
            if (!within(o, isFit) && !within(o, (p) => p.userData.tool)) { if (!o.geometry.boundingBox) o.geometry.computeBoundingBox(); solids.push(o); }
            if (floorY === null) return;
            const pos = o.geometry.attributes.position; let low = Infinity;
            for (let k = 0; k < pos.count; k++) low = Math.min(low, tmp.fromBufferAttribute(pos, k).applyMatrix4(o.matrixWorld).y);
            let toolOf = null; for (let p = o; p && p !== b.root; p = p.parent) if (p.userData.tool) { toolOf = p.userData.tool; break; }
            const name = toolOf ? `the ${toolOf} tool` : o.parent && o.parent.name || o.geometry.type;
            if (low < floorY - 1 && low < (worst.get(name) ?? Infinity)) worst.set(name, low);
          });
          fits.filter((f) => f.userData.fitting === "dowel" && f.userData.len).forEach((d) => {
            ax.set(0, 1, 0).transformDirection(d.matrixWorld);
            const c = d.getWorldPosition(new THREE.Vector3()), pd = prevD.get(d), pdm = prevDM.get(d); prevD.set(d, c.clone()); prevDM.set(d, d.matrixWorld.clone());
            if (!pd) return; // just shown: no motion to compare yet
            const dm = c.clone().sub(pd), dInv = d.matrixWorld.clone().invert(), pdInv = pdm.clone().invert();
            [1, -1].forEach((sgn) => {
              const tip = c.clone().addScaledVector(ax, sgn * (d.userData.len / 2 - 0.1));
              solids.forEach((o) => {
                const cw = o.getWorldPosition(new THREE.Vector3()), pc = prevC.get(o);
                if (!pc) return;
                // the part and the dowel turning rigidly together (K.turnOver carrying a frame with its dowels, round 7):
                // the part's pose in the dowel's frame hasn't changed, so it can't cut through it
                const rNow = dInv.clone().multiply(o.matrixWorld).elements, rThen = pdInv.clone().multiply(prevM.get(o)).elements;
                if (rNow.every((v, k) => Math.abs(v - rThen[k]) < 1e-3)) return;
                mv.subVectors(cw, pc).sub(dm); // motion relative to the dowel: a dowel riding in its own part never crosses it
                if (mv.length() < 0.05) return;
                loc.copy(tip); o.worldToLocal(loc);
                if (!o.geometry.boundingBox.clone().expandByScalar(-0.05).containsPoint(loc)) return;
                mv.normalize();
                if (Math.abs(mv.dot(ax)) < 0.5) crossed.add(o.parent && o.parent.name || o.geometry.type);
              });
            });
          });
          // parts passing through each other (r12, A4: every part, not only big square-on ones): a part moving relative to
          // another, their oriented boxes (a low-fill mesh by its vertices) overlapping deeper than they end up. World
          // boxes first; only pairs where one of them moved since the last sample
          const wbox = new Map(); solids.forEach((o) => wbox.set(o, new THREE.Box3().copy(o.geometry.boundingBox).applyMatrix4(o.matrixWorld)));
          const movedNow = solids.filter((o) => { const pm = prevM.get(o); return pm && !pm.equals(o.matrixWorld) && pm.elements.some((v, k) => Math.abs(v - o.matrixWorld.elements[k]) > 1e-3); });
          const movedSet = new Set(movedNow);
          movedNow.forEach((o) => solids.forEach((o2) => {
            if (o2 === o || (movedSet.has(o2) && o2.id < o.id)) return; // each moving pair once
            // hollow shapes (a tube frame, a lathed hub or ring, a thread's rings) aren't solid inside their boxes or hulls:
            // a spindle through a hub or a nut over its thread is the joint itself
            if (HOLLOW.has(o.geometry.type) || HOLLOW.has(o2.geometry.type) || o.geometry.parameters?.openEnded || o2.geometry.parameters?.openEnded) return;
            if (!wbox.get(o).intersectsBox(wbox.get(o2))) return;
            const p1 = prevC.get(o), m2 = prevM.get(o2); if (!p1 || !m2) return;
            // o's centre in o2's frame, then and now: parts turning together in one group don't move relative to each other
            const now = o2.worldToLocal(o.getWorldPosition(new THREE.Vector3())), then = p1.clone().applyMatrix4(m2.clone().invert());
            if (now.distanceTo(then) < 0.05) return; // real motion, not float jitter
            if (throughBore(o, o2) || throughBore(o2, o)) return; // a spindle through a bored disc (DALFRED hub)
            // a spring button pressed into its own spigot (userData.retracts, MULIG): the joint's designed motion
            if ((o.userData.retracts && o.parent === o2.parent) || (o2.userData.retracts && o2.parent === o.parent)) return;
            const d = pairDepth(o, o2); if (d > 0.3 && d > (passes.get(o)?.get(o2) ?? 0)) { if (!passes.has(o)) passes.set(o, new Map()); passes.get(o).set(o2, d); passT.set(o2.uuid + o.uuid, q * span); }
          }));
          // big parts waiting in mid-air (r12, A9): a part over 8 cm, shown and still, held up by no chain of parts within
          // 1 cm of each other down to the floor (or the wall a product hangs on), for a while before it moves (RAST's drawer
          // bottom and back hung at 43 cm for 3-4 s, each within 1 cm of the other only)
          if (floorY !== null || hasWall) {
            const grounded = (o) => (floorY !== null && wbox.get(o).min.y < floorY + 1) ||
              (hasWall && tb.copy(o.geometry.boundingBox).applyMatrix4(rootInv.copy(b.root.matrixWorld).invert().multiply(o.matrixWorld)).min.z < 1);
            const held = new Map(); // per sample: each part searched, and whether its chain reaches the floor or wall
            const isHeld = (o) => {
              if (held.has(o)) return held.get(o);
              const seen = new Set([o]), stack = [o]; let ok = false;
              while (stack.length && !ok) {
                const g = stack.pop();
                if (held.get(g) || grounded(g)) { ok = true; break; }
                const near = fb.copy(wbox.get(g)).expandByScalar(1);
                solids.forEach((o2) => { if (!seen.has(o2) && near.intersectsBox(wbox.get(o2))) { seen.add(o2); stack.push(o2); } });
              }
              seen.forEach((g) => { if (!held.has(g) || ok) held.set(g, ok); });
              return ok;
            };
            solids.forEach((o) => {
              const size = wbox.get(o).getSize(tmp);
              if (Math.max(size.x, size.y, size.z) <= 8) return;
              const key = o.matrixWorld.elements.map((v) => v.toFixed(2)).join();
              const st = bigWait.get(o) || { key: null, still: 0, waited: 0 }; bigWait.set(o, st);
              if (st.key !== key) { st.waited = Math.max(st.waited, st.still); st.still = 0; st.key = key; return; }
              if (!isHeld(o)) st.still++;
            });
          }
          solids.forEach((o) => {
            const ts = carrying(o);
            if (ts) { const ended = ts.filter((t) => t.progress() >= 1).length, running = ts.some((t) => t.progress() > 0 && t.progress() < 1); if (running || ended !== carryDone.get(o)) { firstM.set(o, o.matrixWorld.clone()); carryDone.set(o, ended); } return; }
            if (!firstM.has(o)) firstM.set(o, o.matrixWorld.clone());
          });
          solids.forEach((o) => { prevC.set(o, o.getWorldPosition(new THREE.Vector3())); prevM.set(o, o.matrixWorld.clone()); });
          fits.forEach((f) => {
            // probe: 1 cm down a screw's shaft (seated: inside the part); a fitting's own centre
            const p = f.getWorldPosition(new THREE.Vector3());
            if (f.userData.fastener) p.addScaledVector(dir.set(0, -1, 0).transformDirection(f.matrixWorld), Math.min(1, f.userData.fastener));
            // motion in its parent's frame: a seated screw riding on a part that turns (a RAST drawer standing up) isn't waiting
            // r12: its axis, not its whole rotation: a seated screw the tool turns about its own axis (E4) has not moved
            const key = [...f.position.toArray(), ...ax.set(0, 1, 0).applyQuaternion(f.quaternion).toArray()].map((v) => (Math.abs(v) < 5e-4 ? 0 : v).toFixed(3)).join(); // no "-0.000"
            const prev = last.get(f); last.set(f, key);
            const st = waiting.get(f) || { still: 0, waited: 0 }; waiting.set(f, st);
            // moving after standing in the air: those samples were a wait for its turn (seated ones never move again)
            if (!prev || prev !== key) { st.waited = Math.max(st.waited, st.still); st.still = 0; return; } // the longest single wait
            // lying on the floor (parts layout); its own meshes only, not a tool attached to it
            if (floorY !== null) {
              fb.makeEmpty();
              f.traverse((m) => { if (m.isMesh && !within(m, (p) => p.userData.tool)) { if (!m.geometry.boundingBox) m.geometry.computeBoundingBox(); fb.union(tb.copy(m.geometry.boundingBox).applyMatrix4(m.matrixWorld)); } });
              if (fb.min.y < floorY + 1.5) return;
            }
            const inPart = (floorY === null && b.root.worldToLocal(tmp.copy(p)).z < 0) || solids.some((m) => m.geometry.boundingBox.containsPoint(m.worldToLocal(tmp.copy(p))));
            if (!inPart) st.still++;
          });
        });
        all.forEach((t) => t.progress(1, true)); gsap.globalTimeline.getChildren(true, true, true).forEach((t) => t.progress(1, true)); b.root.updateMatrixWorld(true);
        const sizeOf = (o) => o.geometry.boundingBox.getSize(new THREE.Vector3()).toArray().map((v) => Math.round(v)).join("×");
        const ROD_TYPES = new Set(["CylinderGeometry", "TubeGeometry"]);
        // A5 for parts (r12): a part that slides into another and ends inside it goes in through a hole: a shown hole decal
        // near where its leading point first meets the other part's face, or a bored part (the TERTIAL clamp's arm went into
        // the plate's solid end). The leading point is the mover's farthest vertex along its travel, at its first pose
        {
          const ends = [], ray = new THREE.Raycaster(), holeMs = [];
          // hole decals hidden by syncHoles under the part now seated in them count: the hole is there
          b.root.traverse((m) => { if (m.isMesh && m.material === K.M.hole && (shown(m) || shown(m.parent))) holeMs.push(m); });
          b.root.traverse((o) => { if (o.isMesh && shown(o) && !o.material.isMeshBasicMaterial && !within(o, (p) => isFit(p) || p.userData.screwLike || p.userData.bolt || p.userData.nut) && !within(o, (p) => p.userData.tool)) { if (!o.geometry.boundingBox) o.geometry.computeBoundingBox(); ends.push(o); } });
          const endBox = new Map(); ends.forEach((o) => endBox.set(o, new THREE.Box3().copy(o.geometry.boundingBox).applyMatrix4(o.matrixWorld)));
          const p0 = new THREE.Vector3(), p1 = new THREE.Vector3(), v = new THREE.Vector3(), lead = new THREE.Vector3();
          ends.forEach((o) => {
            if (!ROD_TYPES.has(o.geometry.type)) return; // rods, pins and tubes: boxes and extrusions overlap by design (slots, rebates)
            const m0 = firstM.get(o); if (!m0) return;
            p0.setFromMatrixPosition(m0); p1.setFromMatrixPosition(o.matrixWorld);
            const travel = p1.distanceTo(p0); if (travel < 1) return;
            const d = p1.clone().sub(p0).normalize();
            ends.forEach((o2) => {
              if (o2 === o || HOLLOW.has(o2.geometry.type) || o2.geometry.parameters?.openEnded || within(o2, (p) => p === o) || within(o, (p) => p === o2)) return;
              if (!endBox.get(o).intersectsBox(endBox.get(o2)) || pairDepth(o, o2) <= 0.3) return;
              // the part moved relative to o2: o2 riding along (a group carried together) is not a join
              // and o2 stood still: when both move (a sleeve pushed along a stay that unfolds) the mover is not o
              const m20 = firstM.get(o2); if (!m20 || new THREE.Vector3().setFromMatrixPosition(m20).distanceTo(new THREE.Vector3().setFromMatrixPosition(o2.matrixWorld)) > 0.5) return;
              if (within(o2, (p) => p.userData.bore)) return;
              const pos = o.geometry.attributes.position; let best = -Infinity;
              for (let k = 0; k < pos.count; k++) { v.fromBufferAttribute(pos, k).applyMatrix4(m0); const t = v.dot(d); if (t > best) { best = t; lead.copy(v); } }
              ray.set(lead.clone().addScaledVector(d, -0.05), d); ray.far = travel + 0.5;
              const hit = ray.intersectObject(o2, false)[0]; if (!hit) return;
              if (holeMs.some((h) => h.getWorldPosition(v).distanceTo(hit.point) < 1)) return; // within 1 cm of the entry
              out.push(`${id} ${where}: a ${sizeOf(o)} part goes into a ${sizeOf(o2)} part where no hole shows (a hole decal or userData.bore)`);
              (window.rakkebHole ||= []).push({ id, where, o, o2, hit });
            });
          });
        }
        passes.forEach((m, o) => m.forEach((d, o2) => { if (d > Math.max(0, pairDepth(o, o2)) + 0.3) { out.push(`${id} ${where}: a ${sizeOf(o)} part and a ${sizeOf(o2)} part pass ${d.toFixed(1)} cm into each other while moving`); (window.rakkebPass ||= []).push({ id, where, o, o2, d, t: passT.get(o2.uuid + o.uuid) }); } }));
        if (noShadow.size) out.push(`${id} ${where}: the ${[...noShadow].join(", ")} tool casts no shadow (castsShadow it when it is made)`);
        if (crossed.size) out.push(`${id} ${where}: a part moves sideways through a standing dowel (bring it in along the dowel)`);
        worst.forEach((low, name) => out.push(`${id} ${where}: ${name} dips below the floor by ${(floorY - low).toFixed(1)} while animating`));
        if (where === "step 1") return; // the parts layout shows loose fittings on purpose
        const long = [...waiting.values()].map((w) => w.waited).filter((k) => k >= waitSamples);
        if (long.length) out.push(`${id} ${where}: ${long.length} screws or fittings wait in mid-air for up to ${Math.round(Math.max(...long) * 100 / n)}% of the step (hide them until their turn)`);
        const bigLong = [...bigWait.entries()].filter(([, w]) => w.waited >= Math.ceil(BIG_WAIT * n) && w.waited * span / n >= BIG_WAIT_S);
        bigLong.forEach(([o, w]) => { out.push(`${id} ${where}: a ${sizeOf(o)} part waits in mid-air for ${Math.round(w.waited * 100 / n)}% of the step before it moves (hide it until its turn)`); (window.rakkebAir ||= []).push({ id, where, o, big: true }); });
      };
      /**
       * r8, sampled over a task state's timelines (every task, not only the first as `dips`), from `snap`:
       *  - tool clash (A1): a tool's volume inside a shown, closed product part (an Allen key's arm swept through a leg
       *    top, a screwdriver through a tray rim). Points within 0.1 of the tool's working plane (its tip end) are left out,
       *    and fittings, nuts and bolts aren't parts: the tool works on them.
       *  - sun box (A2): a shadow-casting part outside the sun's shadow camera (beyond NDC 1), so its shadow is cut off.
       */
      const clashGeo = new Map(), rcIn = new THREE.Raycaster(), PARITY = [new THREE.Vector3(1, 0, 0), new THREE.Vector3(0.13, 1, 0.07).normalize()];
      const OPEN = (g) => /^(Tube|Plane|Circle|Ring|Shape)Geometry$/.test(g.type) || (g.parameters && (g.parameters.openEnded || (g.parameters.thetaLength !== undefined && g.parameters.thetaLength < 2 * Math.PI - 1e-3) || (g.parameters.phiLength !== undefined && g.parameters.phiLength < 2 * Math.PI - 1e-3)));
      const insideMesh = (p, mesh) => {
        let odd = 0;
        for (const d of PARITY) { rcIn.set(p, d); rcIn.far = 1e4; if (rcIn.intersectObject(mesh, false).length % 2) odd++; }
        return odd === PARITY.length;
      };
      /** Points inside a tool mesh's geometry (its own frame): a 6×6×6 grid in its box, kept where parity says inside. Cached. */
      const toolPoints = (geo) => {
        if (clashGeo.has(geo)) return clashGeo.get(geo);
        const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide })); m.updateMatrixWorld(true);
        if (!geo.boundingBox) geo.computeBoundingBox();
        const bb = geo.boundingBox, pts = [], N = 6;
        for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) for (let k = 0; k < N; k++) {
          const p = new THREE.Vector3(bb.min.x + (bb.max.x - bb.min.x) * (i + 0.5) / N, bb.min.y + (bb.max.y - bb.min.y) * (j + 0.5) / N, bb.min.z + (bb.max.z - bb.min.z) * (k + 0.5) / N);
          if (insideMesh(p, m)) pts.push(p);
        }
        m.material.dispose(); clashGeo.set(geo, pts); return pts;
      };
      const motionCheck = (where, all, snap) => {
        if (!all.length) return;
        const span = clockSpan(all), n = Math.min(60, Math.max(16, Math.ceil(span / 0.25)));
        const sun = K.sun, sc = sun.shadow.camera, v = new THREE.Vector3(), wb = new THREE.Box3(), tb = new THREE.Box3(), mb = new THREE.Box3();
        const notPart = (o) => { for (let p = o; p && p !== b.root; p = p.parent) if (p.userData.tool || p.userData.fastener || p.userData.fitting || p.userData.nut || p.userData.screwLike || p.userData.bolt) return true; return false; };
        let sunOut = 0, sunWhat = ""; const clash = new Map(); // tool kind -> { n samples, part }
        const sides = new Map();
        try {
          for (let k = 0; k < n; k++) {
            restore(snap);
            // short of each one's end: a one-off tween that completes drops off the global timeline, and check() after
            // this no longer plays it (KALLAX 2's bottom panel stayed at its slide-in start)
            all.forEach((t) => { const local = (k / n) * span - t.delay(); if (local > 0) { t.progress(0, true); t.time(Math.min(t.duration() - 1e-4, local), false); } });
            b.root.updateWorldMatrix(true, true);
            // A2
            sun.updateMatrixWorld(); sun.target.updateMatrixWorld(); sun.shadow.updateMatrices(sun);
            const parts = [], tools = [];
            b.root.traverse((m) => {
              if (m.userData.tool && shown(m)) tools.push(m);
              if (!m.isMesh || !shown(m) || m.material.isMeshBasicMaterial) return;
              if (!m.geometry.boundingBox) m.geometry.computeBoundingBox();
              if (m.castShadow) {
                const bb = m.geometry.boundingBox;
                for (let c = 0; c < 8; c++) {
                  v.set(c & 1 ? bb.max.x : bb.min.x, c & 2 ? bb.max.y : bb.min.y, c & 4 ? bb.max.z : bb.min.z).applyMatrix4(m.matrixWorld).project(sc);
                  const e = Math.max(Math.abs(v.x), Math.abs(v.y), Math.abs(v.z)) - 1;
                  if (e > sunOut + 1e-4) { sunOut = e; sunWhat = (m.parent && m.parent.name) || m.geometry.type; }
                }
              }
              if (!notPart(m) && !OPEN(m.geometry)) parts.push(m);
            });
            // A1
            tools.forEach((tool) => {
              tb.makeEmpty(); tool.traverse((m) => { if (m.isMesh && shown(m)) { if (!m.geometry.boundingBox) m.geometry.computeBoundingBox(); tb.union(mb.copy(m.geometry.boundingBox).applyMatrix4(m.matrixWorld)); } });
              // the part a hand turns (K.handTurn's `userData.on`) is the one it grips: touching it is the work
              const host = tool.userData.on || null, onHost = (p) => { for (let q = p; q && q !== b.root; q = q.parent) if (q === host) return true; return false; };
              const near = parts.filter((p) => !(host && onHost(p)) && tb.intersectsBox(wb.copy(p.geometry.boundingBox).applyMatrix4(p.matrixWorld)));
              if (!near.length) return;
              const kind = tool.userData.tool, axis = kind === "drill" ? "z" : "y", toolInv = new THREE.Matrix4().copy(tool.matrixWorld).invert();
              let hit = null;
              tool.traverse((m) => {
                if (hit || !m.isMesh || !shown(m) || m.material.isMeshBasicMaterial || !m.geometry.attributes.position) return;
                for (const p0 of toolPoints(m.geometry)) {
                  v.copy(p0).applyMatrix4(m.matrixWorld);
                  const loc = v.clone().applyMatrix4(toolInv);
                  // at the working tip: in the head, the socket, the mark. The fingertip's round pad presses flat on what it
                  // pushes, so its contact band is wider (0.3: DALFRED's and VITTSJÖ's hand turns grazed the rim at 0.13)
                  if ((axis === "z" ? loc.z : loc.y) < (kind === "hand" ? 0.3 : 0.1)) continue;
                  for (const p of near) {
                    if (!wb.copy(p.geometry.boundingBox).applyMatrix4(p.matrixWorld).containsPoint(v)) continue;
                    if (!sides.has(p)) { sides.set(p, p.material.side); p.material.side = THREE.DoubleSide; }
                    if (insideMesh(v, p)) { hit = p; (window.rakkebClash ||= []).push({ id, where, tool: kind, t: +((k / n) * span).toFixed(2), at: v.toArray().map((x) => +x.toFixed(1)), tipLocal: loc.toArray().map((x) => +x.toFixed(2)), part: p, on: tool.parent }); break; }
                  }
                  if (hit) break;
                }
              });
              if (hit) { const c = clash.get(kind) || { n: 0, part: hit }; c.n++; clash.set(kind, c); }
            });
          }
        } finally {
          sides.forEach((side, p) => (p.material.side = side));
          restore(snap);
        }
        if (sunOut > 0) out.push(`${id} ${where}: a ${sunWhat} part leaves the sun's shadow box by ${(sunOut * 100).toFixed(0)}% (its shadow is cut off; K.fitStepSun)`);
        const NAME = { allen: "Allen key", phillips: "screwdriver", flat: "flat screwdriver", wrench: "spanner", hand: "fingertip" };
        clash.forEach((c, kind) => {
          const sz = c.part.geometry.boundingBox.getSize(new THREE.Vector3()).toArray().map((x) => Math.round(x)).join("×");
          out.push(`${id} ${where}: the ${NAME[kind] || kind} passes through a ${sz} part in ${c.n} of ${n} samples`);
        });
      };
      // tools: while a screw turns, a tool of the kind the step lists (Allen key or screwdriver) sits at its head; a step
      // done by hand shows none. Seeks each screw turn's timeline to mid-turn with callbacks on, so turnTool attaches.
      // a tool the step lists must appear at some point in the step, as the manual draws it in the hand at that step
      const listedTools = (where, s, all) => {
        const want = new Set((PRODUCTS[id].steps[s].tools || []).map(toolKind).filter((k) => MODELLED_KINDS.has(k)));
        if (!want.size || s === 0) return; // step 1 lays the parts out: its tools are "have it ready"
        const seen = new Set();
        const sample = (tls) => {
          Array.from({ length: 21 }, (_, k) => k / 20).forEach((q) => {
            // callbacks on: turnTool attaches the tool from a timeline callback
            tls.forEach((t) => { t.progress(0, true); t.progress(q, false); }); b.root.updateMatrixWorld(true);
            b.root.traverse((x) => { if (x.userData.tool && shown(x)) seen.add(x.userData.tool); });
          });
          // r12 (A11): and at every blow K.tap recorded (a short tap between two of the 21 samples was missed)
          const taps = []; b.root.traverse((x) => (x.userData.taps || []).forEach((e) => taps.push(e)));
          taps.forEach((e) => {
            let node = e.tl, tt = e.t; while (node.parent && node.parent !== gsap.globalTimeline) { tt += node.startTime(); node = node.parent; }
            if (!tls.includes(node)) return;
            node.progress(0, true); node.time(tt, false); b.root.updateMatrixWorld(true);
            b.root.traverse((x) => { if (x.userData.tool && shown(x)) seen.add(x.userData.tool); });
          });
          tls.forEach((t) => t.progress(1, true)); b.root.updateMatrixWorld(true);
        };
        sample(all);
        // a task step plays one task at a time and the audit shows its first: a tool only a later task uses (RAST step 3
        // taps the dowels by hand, then drives the screws, v110) is shown there. Plays each later task, then task 1 again
        const nTasks = PRODUCTS[id].steps[s].tasks || 0;
        const rerun = (k) => playTask(s, k);
        if (nTasks > 1 && [...want].some((k) => !seen.has(k))) {
          for (let k = 1; k < nTasks; k++) sample(rerun(k));
          rerun(0).forEach((t) => t.progress(1, true)); b.root.updateMatrixWorld(true);
        }
        const missing = [...want].filter((k) => !seen.has(k));
        if (missing.length) out.push(`${id} ${where}: lists ${missing.join(", ")} but never shows it`);
      };
      // fittings K.driveIn pushes by hand (plugs, clips, dowels): mid-way in, a visible tool or the fingertip rides on each (v119).
      // Played forward from 0: tl.call (which attaches the fingertip) does not fire on a backward seek.
      const pressCheck = (where) => {
        const bare = []; b.root.traverse((o) => { const d = o.userData.handDriven || o.userData.driven; if (d && d.mid !== undefined && (!o.userData.fastener || d.by === "hand") && o.userData.fitting !== "cam" && shown(o)) bare.push(o); }); // screws too when K.handTurn threads them in
        let alone = 0;
        bare.forEach((o) => {
          const { tl, mid } = o.userData.handDriven || o.userData.driven; tl.time(0, false); tl.time(mid, false);
          // the fingertip rides inside the fitting (driveIn), or beside it in its parent with `on` naming it (K.handTurn, v123)
          let held = false; o.traverse((x) => { if (x !== o && x.userData.tool && x.visible) held = true; });
          if (!held && o.parent) held = o.parent.children.some((x) => x.userData.tool && x.visible && x.userData.on === o);
          if (!held) alone++;
        });
        bare.forEach((o) => (o.userData.handDriven || o.userData.driven).tl.progress(1, true)); b.root.updateMatrixWorld(true); // as toolCheck leaves them
        if (alone) out.push(`${id} ${where}: ${alone} fittings pushed in with no hand or tool on them (overlapping K.driveIn by hand?)`);
      };
      /**
       * Small parts slid into place with nothing on them (round 2; pressCheck only covers K.driveIn). Any position tween
       * longer than 0.2 s on a part under 10 cm that ends at the part's step-end pose after moving more than 1 cm: mid-way,
       * a visible tool or the fingertip must touch it (boxes, 2 cm slack). Not checked: K.driveIn / driveFollow / tighten /
       * tap fittings (`driven`), K.dropIn layouts, step 1, tools, decor and pencil marks, big parts the user's hands move off
       * screen, and screws the hand-slid check above already reports. KVISTBRO pads and VITTSJÖ bumpers slid in alone.
       */
      const slideCheck = (where, tweens) => {
        if (!tweens.length) return;
        const posOf = new Map(); b.root.traverse((o) => posOf.set(o.position, o));
        const skip = new Set(); (b.decor || []).forEach((d) => d.traverse((x) => skip.add(x)));
        const toolTree = (o) => { for (let p = o; p; p = p.parent) if (p.userData.tool) return true; return false; };
        const boxOf = (o) => { const bx = new THREE.Box3(); o.traverse((m) => { if (m.isMesh && shown(m) && !m.material.isMeshBasicMaterial && !toolTree(m)) bx.expandByObject(m); }); return bx; };
        const toEnd = () => { gsap.globalTimeline.getChildren(true, true, true).forEach((t) => t.progress(1, true)); b.root.updateMatrixWorld(true); };
        /** Plays the tween's top-level timeline forward from 0 to the tween's local time (callbacks on: the fingertip attaches in one). */
        const seekTo = (tw, local) => {
          let node = tw, time = local;
          while (node.parent && node.parent !== gsap.globalTimeline) { time += node.startTime(); node = node.parent; }
          node.time(0, true); node.time(time, false); b.root.updateMatrixWorld(true); return node;
        };
        toEnd();
        const cands = [];
        tweens.forEach((tw) => (tw.targets() || []).forEach((x) => {
          const o = posOf.get(x);
          if (!o || o === b.root || skip.has(o) || o.userData.mark || o.userData.driven || toolTree(o)) return;
          if (o.userData.fastener && handSlidNow.has(o)) return;
          const box = boxOf(o); if (box.isEmpty()) return;
          const sz = box.getSize(new THREE.Vector3()); if (Math.max(sz.x, sz.y, sz.z) >= 10) return;
          cands.push({ tw, o, end: o.getWorldPosition(new THREE.Vector3()) });
        }));
        let alone = 0; const what = new Set(), nodes = new Set();
        cands.forEach(({ tw, o, end }) => {
          const d = tw.duration(); K.parkTools(); // no tool left where an earlier check's progress(1) stopped it (review v123)
          nodes.add(seekTo(tw, d - 1e-4)); const atEnd = o.getWorldPosition(new THREE.Vector3());
          if (atEnd.distanceTo(end) > 0.3) return; // moves it away (a lift, a parking move), not into place
          seekTo(tw, 1e-3); if (o.getWorldPosition(new THREE.Vector3()).distanceTo(atEnd) < 1) return;
          seekTo(tw, d / 2);
          if (!shown(o)) return;
          const box = boxOf(o).expandByScalar(2); if (box.isEmpty()) return;
          let held = false;
          (b.root.parent || b.root).traverse((x) => { if (!held && x.userData.tool && shown(x) && new THREE.Box3().setFromObject(x).intersectsBox(box)) held = true; });
          if (held) return;
          alone++; (window.rakkebSlides = window.rakkebSlides || []).push({ id, where, o, vars: tw.vars }); /* dev: inspect them */ const s = boxOf(o).getSize(new THREE.Vector3()); what.add(`${o.name || ""}${s.toArray().map((v) => v.toFixed(1)).join("×")}`);
        });
        nodes.forEach((n) => n.progress(1, true)); toEnd();
        if (alone) out.push(`${id} ${where}: ${alone} small parts slide into place with no hand or tool on them (${[...what].slice(0, 3).join(", ")})`);
      };
      /**
       * Hand-made threading (v124): a part (fasteners have the hand-turned check) whose rotation tween turns it about the
       * axis its position tween moves it along, with no hand or tool on it mid-way. LACK coffee's leg spun onto its stud
       * and DALFRED's seat on its spindle turned themselves. Axis and travel are measured in the parent frame over a short
       * slice of the overlap, so a castor rolling across the floor (spin axis across the travel) isn't one.
       */
      const threadCheck = (where, tweens) => {
        const own = new Map(); b.root.traverse((o) => { own.set(o.position, ["p", o]); own.set(o.rotation, ["r", o]); });
        const skip = new Set(); (b.decor || []).forEach((d) => d.traverse((x) => skip.add(x)));
        const toolTree = (o) => { for (let p = o; p; p = p.parent) if (p.userData.tool) return true; return false; };
        /** The tween's top-level timeline and its start in that timeline's time. */
        const topOf = (tw) => { let node = tw, time = 0; while (node.parent && node.parent !== gsap.globalTimeline) { time += node.startTime(); node = node.parent; } return [node, time]; };
        const seek = (node, time) => { node.time(0, true); node.time(time, false); b.root.updateMatrixWorld(true); };
        const rots = [], moves = [];
        tweens.forEach((tw) => (tw.targets() || []).forEach((x) => {
          const hit = own.get(x); if (!hit) return; const o = hit[1];
          if (o === b.root || skip.has(o) || o.userData.fastener || o.userData.mark || toolTree(o)) return;
          const [node, t0] = topOf(tw); (hit[0] === "r" ? rots : moves).push({ o, node, a: t0, z: t0 + tw.duration() });
        }));
        const flagged = new Set(), nodes = new Set(), q1 = new THREE.Quaternion(), p1 = new THREE.Vector3(), dq = new THREE.Quaternion(), ax = new THREE.Vector3();
        rots.forEach((r) => moves.forEach((m) => {
          if (m.o !== r.o || m.node !== r.node || flagged.has(r.o)) return;
          const a = Math.max(r.a, m.a), z = Math.min(r.z, m.z); if (z - a < 0.2) return;
          const mid = (a + z) / 2, dt = Math.min(0.05, (z - a) / 4); nodes.add(r.node);
          seek(r.node, mid); q1.copy(r.o.quaternion); p1.copy(r.o.position);
          seek(r.node, mid + dt); dq.copy(r.o.quaternion).multiply(q1.invert());
          const turn = 2 * Math.acos(Math.min(1, Math.abs(dq.w))), step = p1.sub(r.o.position).negate();
          if (turn < 0.02 || step.length() < 0.01) return;
          ax.set(dq.x, dq.y, dq.z).normalize();
          if (Math.abs(ax.dot(step.normalize())) < 0.9) return; // turning across its travel (rolling), not threading
          // at least a full turn over the overlap: K.levelFeet's half turn of a foot (VITTSJÖ, LINNMON) adjusts, it doesn't thread on
          let swing = 0; seek(r.node, a); q1.copy(r.o.quaternion);
          for (let k = 1; k <= 16; k++) { seek(r.node, a + (z - a) * k / 16); dq.copy(r.o.quaternion).multiply(q1.invert()); swing += 2 * Math.acos(Math.min(1, Math.abs(dq.w))); q1.copy(r.o.quaternion); }
          if (swing < 1.8 * Math.PI) return;
          seek(r.node, mid); if (!shown(r.o)) return;
          const box = new THREE.Box3(); r.o.traverse((x) => { if (x.isMesh && shown(x) && !toolTree(x)) box.expandByObject(x); }); box.expandByScalar(1);
          // the shared fingertip counts only on this part (a parked or unrelated finger nearby is no hand on it, review v124)
          let held = false; (b.root.parent || b.root).traverse((x) => { if (!held && x.userData.tool && shown(x) && (x.userData.tool !== "hand" || x.userData.on === r.o || x.parent === r.o) && new THREE.Box3().setFromObject(x).intersectsBox(box)) held = true; });
          if (!held) flagged.add(r.o);
        }));
        nodes.forEach((n) => n.progress(1, true)); gsap.globalTimeline.getChildren(true, true, true).forEach((t) => t.progress(1, true)); b.root.updateMatrixWorld(true);
        if (flagged.size) out.push(`${id} ${where}: ${flagged.size} parts thread themselves on (turn and advance along one axis with no hand: use K.handTurn)`);
      };
      let handSlidNow = new Set(); // the hand-slid screws of the step being checked (reported there)
      const toolCheck = (where, s, turns) => {
        const kinds = PRODUCTS[id].steps[s].tools || [], has = (p) => kinds.some((k) => k.startsWith(p));
        const screwWant = has("allen") ? "allen" : has("phillips") ? "phillips" : has("flat") ? "flat" : null;
        // two or more drivers listed (round 2; flat in round 6): each screw takes the one its head fits, a hex socket the
        // Allen key, a cross the Phillips, a slot the flat blade; a hammered head ("none") takes neither. Before, every
        // screw wanted the Allen key (RAST moved a task)
        const both = ["allen", "phillips", "flat"].filter(has).length > 1;
        const HEAD_TOOL = { hex: "allen", cross: "phillips", slot: "flat" }, TOOL_HEAD = { allen: "hex", phillips: "cross", flat: "slot" };
        const HEAD_NAME = { hex: "hex socket", cross: "Phillips cross", slot: "straight slot" };
        const byHead = (o) => (o.userData.drive === "none" ? null : HEAD_TOOL[o.userData.drive] || screwWant);
        const NAME = { allen: "Allen key", phillips: "screwdriver", flat: "flat screwdriver", wrench: "spanner" };
        const tally = new Map(); // "screw|allen" -> { n, bare, wrong, extra }: a step can turn screws and a nut
        const head = new THREE.Vector3(), tip = new THREE.Vector3();
        // each turn is sampled twice: mid-way and just before it ends (a shared tool that moves on early leaves the end bare)
        turns.forEach(({ t, o, at, frac = 0.5 }) => {
          const what = o.userData.nut ? "nut" : o.userData.fitting === "cam" ? "cam lock" : "screw";
          // r11 (A3): a cam lock takes the tool its K.lockCams recorded (driven.by) when the step lists it, not the step's
          // first driver: RAST step 5 lists the Phillips (cam bolts, knob) and turns the cams with the flat blade (manual 17)
          const camBy = what === "cam lock" && o.userData.driven && o.userData.driven.by;
          const want = what === "nut" ? (has("wrench") ? "wrench" : null) : what === "screw" && both ? byHead(o) : camBy && camBy !== "hand" && has(camBy) ? camBy : screwWant; // a nut takes the spanner
          const key = `${what}|${want}`;
          if (!tally.has(key)) tally.set(key, { what, want, n: 0, bare: 0, wrong: 0, extra: 0, head: new Set(), heads: new Set() });
          const c = tally.get(key); c.n++;
          // the head must take the tool: an Allen key in a Phillips cross, a Phillips in a slot (or any reverse) is wrong on sight
          if (what === "screw" && HEAD_TOOL[o.userData.drive] && want && HEAD_TOOL[o.userData.drive] !== want) { c.head.add(o); c.heads.add(o.userData.drive); }
          let node = t, time = at ?? t.duration() * frac;
          while (node.parent && node.parent !== gsap.globalTimeline) { time += node.startTime(); node = node.parent; }
          node.time(0, true); node.time(time + 1e-4, false); b.root.updateMatrixWorld(true); // a hair past 0: a tool attached at 0 fires
          if (!shown(o)) return;
          o.getWorldPosition(head);
          const near = [];
          b.root.traverse((x) => { if (TURNING.has(x.userData.tool) && shown(x) && x.getWorldPosition(tip).distanceTo(head) < 2.5) near.push(x.userData.tool); });
          if (!want) { if (near.length) c.extra++; return; }
          if (!near.length) c.bare++; else if (!near.includes(want)) c.wrong++;
        });
        gsap.globalTimeline.getChildren(true, true, true).forEach((t) => t.progress(1, true)); b.root.updateMatrixWorld(true);
        tally.forEach(({ what, want, n, bare, wrong, extra, head, heads }) => {
          const name = NAME[want] || "tool";
          if (head.size) out.push(`${id} ${where}: ${head.size} screws turned with the ${name} have a ${[...heads].map((h) => HEAD_NAME[h]).join(" or ")} head (K.screw(len, r, "${TOOL_HEAD[want]}"))`);
          if (bare) out.push(`${id} ${where}: ${bare} of ${n} ${what} turns show no ${name} at the ${what === "nut" ? "nut" : "head"}`);
          if (wrong) out.push(`${id} ${where}: ${wrong} of ${n} ${what} turns use the wrong tool (${both && what === "screw" ? "the head takes" : "step lists"} the ${name})`);
          if (extra) out.push(`${id} ${where}: ${extra} of ${n} ${what} turns show a tool, but the step is done by hand`);
        });
      };
      /**
       * r12: each fitting's own drive, sampled on its own timeline from its K.driveIn / handTurn / lockCams / tighten
       * record (`userData.drivenAll`, its `start`, seat `t`, spin `from` and tool `hide` times):
       *  - A1 axis: a placed fitting's `out` more than 5 degrees off its own axis (local y, in the parent frame), and over
       *    the last 30 % of its travel any step more than 10 degrees off that axis
       *  - A2 turn direction: the head (or a hand-turned fitting, or a nut's own rotation tween) turns the tightening
       *    way, clockwise seen from the side it goes in from (negative about `out`)
       *  - A5 hole before joining: where its leading end first meets a part, a shown hole decal (or a bored part)
       *  - A6 spin in air: no more than a quarter turn of the tool while the screw's tip is outside every part
       *  - A7 tool exit: when the tool is hidden it has backed off the head (more than 0.3 cm)
       *  - A8 start outside: a fitting pushed in by hand first shows with its leading end outside every part
       */
      const fitDrive = (where) => {
        // a one-off timeline gsap dropped from its parent on finishing still seeks on its own (KALLAX 4's first visit); the
        // records are cleared at each step and task, so none is stale
        const recs = [];
        b.root.traverse((o) => { if (!shown(o)) return; (o.userData.drivenAll || [o.userData.driven]).forEach((e) => { if (e && e.tl && e.start !== undefined && e.t !== undefined) recs.push([o, e]); }); });
        if (!recs.length) return;
        const notPart = (m) => { for (let p = m; p && p !== b.root; p = p.parent) if (p.userData.tool || p.userData.fastener || p.userData.fitting || p.userData.nut || p.userData.screwLike || p.userData.bolt) return true; return false; };
        const solids = [], holes = [];
        b.root.traverse((m) => {
          if (!m.isMesh) return;
          if (m.material === K.M.hole) { holes.push(m); return; }
          if (m.material.isMeshBasicMaterial || notPart(m)) return;
          if (!m.geometry.boundingBox) m.geometry.computeBoundingBox(); solids.push(m);
        });
        const lp = new THREE.Vector3(), wp = new THREE.Vector3(), hp = new THREE.Vector3(), qa = new THREE.Quaternion(), qb = new THREE.Quaternion();
        const inSolid = (p, margin = 0.05) => (floorY === null && b.root.worldToLocal(lp.copy(p)).z < -margin) || solids.some((m) => shown(m) && m.geometry.boundingBox.clone().expandByScalar(-margin).containsPoint(m.worldToLocal(lp.copy(p))));
        const seekRec = (e, time) => { let node = e.tl, tt = time; while (node.parent && node.parent !== gsap.globalTimeline) { tt += node.startTime(); node = node.parent; } node.time(0, true); node.time(Math.max(0, tt), false); b.root.updateMatrixWorld(true); };
        const twist = (q, axis) => 2 * Math.atan2(q.x * axis.x + q.y * axis.y + q.z * axis.z, q.w);
        const easeOf = (name) => gsap.parseEase(name || "sine.inOut");
        const axisSeen = new Set(); // A1 static: once per fitting, however many records it has
        const bad = { axis: 0, path: 0, dir: 0, still: 0, air: 0, never: 0, exit: 0, inside: 0, hole: 0 }, worst = { axis: 0, path: 0, air: 0 };
        recs.forEach(([o, e]) => {
          const rot = o.userData.rot, out = o.userData.out;
          const outP = out ? new THREE.Vector3().fromArray(out).normalize() : null; // the side it goes in from, parent frame
          const axisP = rot ? new THREE.Vector3(0, 1, 0).applyEuler(new THREE.Euler(...rot)) : null;
          const tool = e.by && e.by !== "hand" && e.by !== "hammer", moves = !e.tighten && !!out && Math.hypot(...out) > 0.05;
          // fittings only (and bored parts): pads stuck on a face and plates slid along it go in by driveIn too
          const isFit = !!(o.userData.fitting || o.userData.fastener || o.userData.screwLike || o.userData.bolt || o.userData.nut || o.userData.bore);
          if (!isFit) return;
          // A1 static (once per fitting)
          if (outP && axisP && moves && !o.userData.offAxis && !axisSeen.has(o)) { axisSeen.add(o); const a = Math.acos(Math.min(1, Math.abs(outP.dot(axisP)))) * 180 / Math.PI; if (a > 5) { bad.axis++; worst.axis = Math.max(worst.axis, a); (window.rakkebFit ||= []).push({ id, where, k: "axis", o, a }); } }
          // the sweep from start to seat: positions (parent frame), the tip in a part
          const N = moves ? 8 : 0, pos = [], tipIn = [], times = [];
          const len = o.userData.fastener || 0;
          for (let k = 0; k <= N; k++) {
            const at = e.start + 1e-3 + (k / Math.max(1, N)) * (e.t - e.start - 1e-3); seekRec(e, at);
            if (!shown(o)) continue;
            times.push(at); pos.push(o.position.clone());
            // a wall screw on a floor product (r12 review): in once its tip is `wallGap` past its home head, into the undrawn wall
            const wallIn = len && o.userData.wallGap !== undefined && outP && o.userData.home && o.position.clone().sub(lp.fromArray(o.userData.home)).dot(outP) < len - o.userData.wallGap;
            if (len) { o.localToWorld(wp.set(0, -len + 0.03, 0)); tipIn.push(wallIn || inSolid(wp, 0)); } else tipIn.push(true); // the tip itself: 0.1 up the shaft is a whole turn of a fine thread
            if (pos.length === 1 && e.by === "hand" && !e.turn && outP) {
              // A8 and A5: the leading end along the push (its world box's support point), at the first sample it shows in
              // (a fitting hidden until its turn shows just after its drive starts)
              const dirW = outP.clone().negate().transformDirection(o.parent.matrixWorld);
              let best = -Infinity; const lead = new THREE.Vector3(); const bb = new THREE.Box3(), c = new THREE.Vector3();
              o.traverse((m) => { if (!m.isMesh || m.material === K.M.hole) return; for (let p = m; p && p !== o; p = p.parent) if (p.userData.tool) return; if (!m.geometry.boundingBox) m.geometry.computeBoundingBox(); bb.copy(m.geometry.boundingBox);
                for (let j = 0; j < 8; j++) { c.set(j & 1 ? bb.max.x : bb.min.x, j & 2 ? bb.max.y : bb.min.y, j & 4 ? bb.max.z : bb.min.z).applyMatrix4(m.matrixWorld); const d = c.dot(dirW); if (d > best) { best = d; lead.copy(c); } } });
              // on the fitting's axis through its origin, not a box corner a wheel or a cap's rim stands out to
              const ow = o.getWorldPosition(new THREE.Vector3()); if (best > -Infinity) lead.copy(ow).addScaledVector(dirW, best - ow.dot(dirW));
              if (best > -Infinity) {
                if (inSolid(lead, 0.1)) { bad.inside++; (window.rakkebFit ||= []).push({ id, where, k: "inside", o, lead: lead.clone() }); }
                else if (!o.userData.inPlug && !o.userData.bores) { // a 2-peg glide's holes are at its pegs, from the same data
                  const rc = new THREE.Raycaster(lead.clone().addScaledVector(dirW, -0.05), dirW, 0, Math.hypot(...out) + 1);
                  const hit = rc.intersectObjects(solids.filter((m) => shown(m)), false)[0];
                  if (hit) {
                    K.syncHoles();
                    let bored = false; for (let p = hit.object; p && p !== b.root; p = p.parent) if (p.userData.bore) bored = true;
                    const r = Math.max(0.6, (o.userData.r || 0.3) * 1.6);
                    if (!bored && !holes.some((h) => shown(h) && h.getWorldPosition(hp).distanceTo(hit.point) < r)) { bad.hole++; (window.rakkebFit ||= []).push({ id, where, k: "hole", o, hit }); }
                  }
                }
              }
            }
          }
          // A1 dynamic: the last 30 % of the path
          if (axisP && pos.length > 2 && !o.userData.offAxis) {
            const seg = []; let L = 0; for (let k = 1; k < pos.length; k++) { const d = pos[k].clone().sub(pos[k - 1]); seg.push(d); L += d.length(); }
            let acc = 0, w = 0;
            for (let k = seg.length - 1; k >= 0 && acc < 0.3 * L; k--) { const l = seg[k].length(); acc += l; if (l < 0.02) continue; w = Math.max(w, Math.acos(Math.min(1, Math.abs(seg[k].normalize().dot(axisP)))) * 180 / Math.PI); }
            if (w > 10) { bad.path++; worst.path = Math.max(worst.path, w); }
          }
          // A6: turns while the tip is outside every part (from the drive's own turns and ease)
          if (tool && e.turns && e.from !== undefined && len) {
            // only before the tip first meets a part: a thin sheet the tip has passed through (KNARREVIK's flanges) is not air
            // r12 review: a tip that never meets a part is the worst case, not a pass (its host hidden, or not there yet)
            const ease = easeOf(e.ease), first = tipIn.indexOf(true), nAir = first < 0 ? times.length : first; let air = 0;
            if (first !== 0) times.slice(0, nAir).forEach((at) => { if (at > e.from) air = Math.max(air, e.turns * ease(Math.min(1, (at - e.from) / Math.max(1e-6, e.t - e.from)))); });
            if (first < 0 && times.length && e.turns > 0.25) { bad.never++; (window.rakkebAir ||= []).push({ id, where, o, e, never: true }); }
            if (air > 0.25) { bad.air++; worst.air = Math.max(worst.air, air); (window.rakkebAir ||= []).push({ id, where, o, e, tipIn: tipIn.slice(), times: times.slice(), air }); } // dev table
          }
          // A2: the head (E4) or the hand-turned fitting, 0.01 s apart in the middle of the turn
          // r12 review: 7 pairs across the turn, so a key stroking near the floor (the head turns on its tightening half
          // only) is judged too: any loosening pair is a fault, and a head the tool never turns (E4) is one as well
          if (outP && (e.turn || (tool && rot && o.userData.fastener))) {
            const a0 = e.from !== undefined ? e.from : e.start, a1 = e.t;
            let loose = false, moved = false;
            for (let k = 1; k <= 7; k++) {
              const at = a0 + (k / 8) * (a1 - a0);
              seekRec(e, at); qa.copy(o.quaternion); seekRec(e, at + 0.01); qb.copy(o.quaternion).multiply(qa.invert());
              const tw = twist(qb, outP);
              if (tw > 1e-3) loose = true; else if (tw < -1e-3) moved = true;
            }
            if (loose) bad.dir++;
            else if (!moved && tool && !o.userData.spin && e.turns !== 0) bad.still++; // a drive with nothing left to turn (turns 0) is still on purpose
          }
          // A7
          if (tool && e.hide !== undefined) {
            seekRec(e, e.hide - 0.005);
            const tl0 = o.children.find((c) => c.userData.tool && shown(c));
            if (tl0 && tl0.getWorldPosition(wp).distanceTo(o.localToWorld(hp.set(0, o.userData.headLift || 0, 0))) < 0.3) bad.exit++;
          }
        });
        // A2 for nuts turned by their own rotation tween (MARIUS): sampled 0.01 s apart in the tween's middle
        gsap.globalTimeline.getChildren(true, true, false).forEach((t) => (t.targets() || []).forEach((x) => {
          let o = null; b.root.traverse((n) => { if (n.userData.nut && n.rotation === x) o = n; });
          if (!o || !o.userData.out || t.duration() < 0.2) return;
          let node = t, tt = t.duration() * 0.5; while (node.parent && node.parent !== gsap.globalTimeline) { tt += node.startTime(); node = node.parent; }
          node.time(0, true); node.time(tt, false); qa.copy(o.quaternion); node.time(tt + 0.01, false); qb.copy(o.quaternion).multiply(qa.invert());
          if (twist(qb, new THREE.Vector3().fromArray(o.userData.out).normalize()) > 1e-3) bad.dir++;
        }));
        gsap.globalTimeline.getChildren(true, true, true).forEach((t) => t.progress(1, true)); b.root.updateMatrixWorld(true); K.parkTools();
        if (bad.axis) out.push(`${id} ${where}: ${bad.axis} fittings come in along an \`out\` up to ${Math.round(worst.axis)} degrees off their own axis (set out along local y, or userData.offAxis)`);
        if (bad.path) out.push(`${id} ${where}: ${bad.path} fittings end their travel up to ${Math.round(worst.path)} degrees off their own axis`);
        if (bad.dir) out.push(`${id} ${where}: ${bad.dir} fittings turn the loosening way (anticlockwise seen from the side they go in from)`);
        if (bad.still) out.push(`${id} ${where}: ${bad.still} screw heads stand still while the tool turns them`);
        if (bad.never) out.push(`${id} ${where}: ${bad.never} screws are turned in with the tip never in a shown part (is the part it goes into hidden or missing?)`);
        if (bad.air) out.push(`${id} ${where}: ${bad.air} screws turn up to ${worst.air.toFixed(1)} turns with the tip in the air (turn only once it is in)`);
        if (bad.exit) out.push(`${id} ${where}: ${bad.exit} tools vanish on the head (back them off along the screw first)`);
        if (bad.inside) out.push(`${id} ${where}: ${bad.inside} fittings pushed by hand first show with their end already inside a part (start outside the face)`);
        if (bad.hole) out.push(`${id} ${where}: ${bad.hole} fittings go into a part where no hole shows (a hole decal or userData.bore)`);
      };
      /**
       * A3 (r12): a looping timeline's wrap. Played to its end, then on across the wrap into the next pass (as gsap renders
       * it, events off on the way back), each part's world pose must match a fresh seek to the same time: a pose set only
       * in onUpdate (K.carry before r12) stayed at its end until its own tween played again. Fittings and tools left out.
       */
      const loopWrap = (where, all, snap) => {
        const parts = []; b.root.traverse((m) => { if (!m.isMesh || m.material.isMeshBasicMaterial) return; for (let p = m; p && p !== b.root; p = p.parent) if (p.userData.tool || p.userData.fastener || p.userData.fitting || p.userData.nut || p.userData.screwLike || p.userData.bolt) return; parts.push(m); });
        // r12 review: the box centre and the orientation as well as the origin (a part turned in place about its origin
        // moved nothing), and whether it shows: a part shown on one side of the wrap only kept a visibility no tl.set restored
        const at = 0.05, bx = new THREE.Box3(), read = () => { b.root.updateMatrixWorld(true); return parts.map((m) => {
          if (!shown(m)) return null;
          if (!m.geometry.boundingBox) m.geometry.computeBoundingBox();
          return { c: bx.copy(m.geometry.boundingBox).applyMatrix4(m.matrixWorld).getCenter(new THREE.Vector3()), q: m.getWorldQuaternion(new THREE.Quaternion()) };
        }); };
        let worst = 0, worstA = 0, seen = 0;
        try {
          all.filter((t) => t.repeat && t.repeat() !== 0 && t.duration() > at * 2).forEach((t) => {
            // played forward in 0.1 s frames, as the page plays it (a jump straight across a pass rendered states the
            // page never shows): the first pass at `at`, then on through the wrap to `at` in the second pass
            restore(snap); t.totalTime(0, true); t.totalTime(at, false);
            const fresh0 = read(), end = t.duration() + t.repeatDelay() + at;
            for (let x = 0.1; x < end; x += 0.1) t.totalTime(x, false);
            t.totalTime(end, false);
            const wrapped = read();
            wrapped.forEach((p, i) => {
              const f = fresh0[i];
              if (!p !== !f) { seen++; (window.rakkebWrap ||= []).push({ id, where, part: parts[i], k: "shown", wrapped: !!p, fresh: !!f }); return; }
              if (!p) return;
              const d = p.c.distanceTo(f.c), a = p.q.angleTo(f.q) * 180 / Math.PI;
              if (d > 0.2 || a > 5) (window.rakkebWrap ||= []).push({ id, where, part: parts[i], k: "pose", d, a }); // dev: the parts flagged
              worst = Math.max(worst, d); worstA = Math.max(worstA, a);
            });
          });
        } finally { all.filter((t) => t.repeat && t.repeat() !== 0).forEach((t) => t.totalTime(0, true)); restore(snap); b.root.updateMatrixWorld(true); } // only the loops: a one-off tween played to its end drops off the global timeline before check() reads it
        if (worst > 0.2) out.push(`${id} ${where}: after the loop wraps a part sits ${worst.toFixed(1)} cm from where the step starts (a pose set only in onUpdate? tl.set its start)`);
        if (worstA > 5) out.push(`${id} ${where}: after the loop wraps a part is turned ${Math.round(worstA)} degrees from how the step starts (tl.set its start rotation)`);
        if (seen) out.push(`${id} ${where}: after the loop wraps ${seen} parts show or hide unlike the step's start (tl.set their visibility at 0)`);
      };
      /**
       * r14: a step or task state played forward once on the shared clock, delays included, in 0.05 s frames with
       * callbacks on (as the page plays it; tools attach in callbacks), from `snap`. Judged on the way:
       *  - A1 swept pass-through: every shown part of 8 cm or more that moves (carried, turned, slid) against every other
       *    shown part, moving or not, in their relative pose. Sample points on the mover (a 7×7×3 grid in its box, or its
       *    vertices when the box is mostly air: a coil, a tube frame) are swept as segments from the last frame's relative
       *    pose to this one's, into the other part's own box shrunk per axis by min(0.25, size / 4); a TubeGeometry by the
       *    distance to its path against its radius, a LatheGeometry by its profile, a closed cylinder by its radius. More
       *    than 1 point in, or one deeper than 0.3 cm, in a frame is a part carried through another (round 14: RAST rails
       *    and drawers, TERTIAL's spring through the arm rods, HYLLIS uprights; the box check skipped every hollow shape).
       *    Exempt: a point no deeper than it ends inside that part (+ 0.3 cm: its own target), up to 1.5 cm in the last
       *    3 cm of a pair that ends touching (an unmodelled groove), the pair while a `userData.retracts` button is pressed
       *    (off its start or under the fingertip), points in a `userData.bore` hole (the host's or the mover's own), and
       *    fittings and tools. A chord hit is checked again along the frame's turn (r14 review).
       *  - A2 tumbling carries: a K.carry / carryPath chain whose part lies flat at its start and end but tips its length
       *    more than 20° from level on the way, or a single carry that lifts its box centre more than lift + its
       *    thickness + 5 cm above the higher of its ends (HYLLIS's uprights cartwheeled 113 cm up).
       *  - A4 labels over the moving tool: a shown label's box over a tool's projected points in 2 or more frames while the
       *    tool moves (DALFRED step 5).
       *  - A5 rings before their parts: a task ring shown with no part, fitting, hole decal or mark (wall work: the mark on
       *    the undrawn wall) within its radius + 1 cm, for 2 or more frames (RAST step 3 task 2).
       *  - A6 orphan labels (r15): a part label ("4x 105298") showing while its anchor is more than ORPHAN_REACH cm from
       *    every shown part, fitting, mark or hole decal (labelFar's measure: the tag may stand LABEL_LIFT cm over its
       *    part) for more than ORPHAN_S s running. labelFar judged the step's end only: DALFRED's screw tag hung where the
       *    hub would be while the base turned over, and its plug tag over the empty seat for 6 s; GLADOM's over an empty
       *    frame while the ring was carried in. Measured against the tag's own parts, read at the loop's end: the parts
       *    the loop moves or brings in whose box the tag stands over (fittings left out: they wait hidden by design), else
       *    the meshes nearest it; a tag with none (a numbered spot, a K.labelAnchor tag, one far from all at the end)
       *    against any part, within labelFar's LABEL_REACH as at the step's end. `loose` tags and step 1 (K.dropIn drops
       *    the parts in under their tags) are exempt.
       *  - A7 lifted feet (r15, floor products): a foot (`userData.foot`, tagged by K.levelFeet) that was on the floor and
       *    then rises 0.05-1.5 cm off it for 4 or more frames while its parent stands still: a levelling foot screwed up
       *    into its leg, its pad in the air (LINNMON step 4, VITTSJÖ step 5 lifted 3 mm for 0.8 s). The end-pose
       *    support check can't see it: the foot still touches its leg.
       */
      // r16: A10 empty close-up time (s)
      const EMPTY_S = 0.3, LABEL_LIFT_S = 12;
      // r17 (A11): a point tag names the part or fitting face under it within TAG_NEAR cm (labelGap's lift); flagged when hidden over TAG_HID of at least TAG_MIN_N frames
      // shown (0.2 s); a measure ("63–74 cm") names no part
      // r17 (A12): a waiting part's projected box may be WAIT_OFF off the step view; a one-shot carry's part over CARRY_BOX_OFF
      // off the live camera for more than CARRY_OFF of its carry is flagged
      const WAIT_OFF = 0.15, WAIT_GONE = 0.98, CARRY_BOX_OFF = 0.5, CARRY_OFF = 0.3;
      const boxOffFrac = (bx, cam) => {
        let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
        for (let q = 0; q < 8; q++) {
          ofR.set(q & 1 ? bx.max.x : bx.min.x, q & 2 ? bx.max.y : bx.min.y, q & 4 ? bx.max.z : bx.min.z).project(cam);
          if (ofR.x < x0) x0 = ofR.x; if (ofR.x > x1) x1 = ofR.x; if (ofR.y < y0) y0 = ofR.y; if (ofR.y > y1) y1 = ofR.y;
        }
        const area = (x1 - x0) * (y1 - y0), inX = Math.max(0, Math.min(1, x1) - Math.max(-1, x0)), inY = Math.max(0, Math.min(1, y1) - Math.max(-1, y0));
        return area < 1e-9 ? (inX > 0 && inY > 0 ? 0 : 1) : 1 - (inX * inY) / area;
      };
      // r17 (A13): a ring buried in its host: its centre this far inside a still part along its normal, or this share of its
      // circle hidden from the live camera, held RING_BURY_S
      const RING_IN = 0.3, RING_HID = 0.7, RING_BURY_S = 0.5, RING_IN_S = 0.2;
      const TAG_NEAR = LABEL_LIFT_S, TAG_HID = 0.5, TAG_MIN_N = 4, MEASURE = /\d\s*(cm|mm)\b/;
      // r17: the restart window's least length (the engine's RESTART_LAND), and how much of a part's projected box may be off
      // the stage while it moves in that window
      const WRAP_LAND = 0.62, WRAP_BOX_OFF = 0.5, WRAP_BOX_S = 0.075;
      const ofR = new THREE.Vector3();
      /** The share of mesh m's projected box (its geometry box's 8 corners through `cam`) outside the stage, 0 to 1. */
      const offFrac = (m, cam) => {
        const gb = m.geometry.boundingBox; let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
        for (let q = 0; q < 8; q++) {
          ofR.set(q & 1 ? gb.max.x : gb.min.x, q & 2 ? gb.max.y : gb.min.y, q & 4 ? gb.max.z : gb.min.z).applyMatrix4(m.matrixWorld).project(cam);
          if (ofR.x < x0) x0 = ofR.x; if (ofR.x > x1) x1 = ofR.x; if (ofR.y < y0) y0 = ofR.y; if (ofR.y > y1) y1 = ofR.y;
        }
        const area = (x1 - x0) * (y1 - y0), inX = Math.max(0, Math.min(1, x1) - Math.max(-1, x0)), inY = Math.max(0, Math.min(1, y1) - Math.max(-1, y0));
        if (area < 1e-9) return inX > 0 || inY > 0 ? 0 : 1;
        return 1 - (inX * inY) / area;
      };
      const SWEEP_DT = 0.05, MOVER_MIN = 8, notPartS = (o) => { for (let p = o; p && p !== b.root; p = p.parent) if (p.userData.tool || p.userData.fastener || p.userData.fitting || p.userData.nut || p.userData.screwLike || p.userData.bolt) return true; return false; };
      const sweep = (where, all, snap) => {
        if (!all.length) return;
        const t0 = performance.now(), span = clockSpan(all), decor = new Set(); (b.decor || []).forEach((d) => d.traverse((x) => decor.add(x)));
        const flag = (o, key) => { for (let p = o; p && p !== b.root; p = p.parent) if (p.userData[key]) return true; return false; };
        /** Whether point `q` (in mesh h's frame) lies in the hole of `bo` (h or a parent of it with userData.bore), as dips' throughBore reads it. */
        const bq = new THREE.Vector3();
        const inBore = (bo, h, q, eps = 0) => {
          const r = typeof bo.userData.bore === "number" ? bo.userData.bore : bo.userData.bore.r;
          bq.copy(q).applyMatrix4(h.matrixWorld); bo.worldToLocal(bq);
          let cx = 0, cz = 0;
          if (typeof bo.userData.bore === "number") { const bb = bo.isMesh ? bo.geometry.boundingBox : null; if (bb) { cx = (bb.min.x + bb.max.x) / 2; cz = (bb.min.z + bb.max.z) / 2; } } else { cx = bo.userData.bore.x; cz = bo.userData.bore.z; }
          return Math.hypot(bq.x - cx, bq.z - cz) < r + eps;
        };
        const ownerWith = (o, key) => { for (let p = o; p && p !== b.root; p = p.parent) if (p.userData[key]) return p; return null; };
        // r14 review: a `retracts` button is let through only while it is pressed: away from where the step starts it, or
        // with the fingertip on its part. MULIG's finger lifts 0.4 s before the button clicks out, so the finger alone is too short
        const retractRest = new Map();
        const pressedNow = (r) => {
          if (!retractRest.has(r) || r.position.distanceTo(retractRest.get(r)) > 0.01) return true;
          const f = K.fingertip ? K.fingertip() : null;
          if (!f || !f.userData.on || !shown(f)) return false;
          for (let p = r; p; p = p.parent) if (p === f.userData.on) return true;
          return false;
        };
        const parts = [], rings = [], tools = [];
        b.root.traverse((m) => {
          if (m.userData.tool) tools.push(m);
          if (!m.isMesh || decor.has(m) || m.material.isMeshBasicMaterial || m.material.isShadowMaterial || m.material === K.M.hole || m.userData.mark || notPartS(m)) return;
          if (!m.geometry.boundingBox) m.geometry.computeBoundingBox();
          parts.push(m);
        });
        const partSetS = new Set(parts);
        b.root.parent?.traverse((m) => { if (m.isMesh && (m.material === K.M.ring || m.material === K.M.ringOk)) rings.push(m); if (m.userData.tool && !tools.includes(m)) tools.push(m); });
        const prevM = new Map(), hits = new Map(); // A1: mover -> host -> [{ t, pts: [[k, local, d]] }]
        // A1: a mover's size is its moving part's: the nearest object above the mesh that a tween moves (a K.carry part, a
        // turnOver group, a tween's target). TERTIAL's spring is 33 small rings carried as one 10 cm group
        const movedBy = new Set(), ownerOf = new Map(), unitSize = new Map();
        b.root.traverse((o) => { ownerOf.set(o.position, o); ownerOf.set(o.quaternion, o); ownerOf.set(o.rotation, o); ownerOf.set(o.scale, o); ownerOf.set(o, o); });
        all.forEach((top) => (top.getChildren ? top.getChildren(true, true, false) : [top]).forEach((tw) => {
          if (tw.data && tw.data.carry) movedBy.add(tw.data.carry);
          if (tw.data && tw.data.turnOver) movedBy.add(tw.data.turnOver);
          (tw.targets() || []).forEach((x) => { const o = ownerOf.get(x); if (o) movedBy.add(o); });
        }));
        const unitOf = (m) => { for (let p = m; p && p !== b.root; p = p.parent) if (movedBy.has(p)) return p; return m; };
        // the largest size the unit has shown so far in the run, measured once a frame: a child shown late (a part carried in
        // with its fittings added on the way) counts from then on
        const unitFrame = new Map(); let frameNo = -1;
        const sizeOfUnit = (m) => {
          const u = unitOf(m); if (unitFrame.get(u) === frameNo) return unitSize.get(u);
          const bx = u.isMesh ? new THREE.Box3().copy(u.geometry.boundingBox).applyMatrix4(u.matrixWorld) : K.shownBox(u), sz = bx.isEmpty() ? 0 : Math.max(...bx.getSize(new THREE.Vector3()).toArray());
          unitFrame.set(u, frameNo); unitSize.set(u, Math.max(sz, unitSize.get(u) || 0)); return unitSize.get(u);
        };
        // the relative pose between two frames as a turn and a slide (not a chord): position and scale lerped, rotation slerped
        const poseP = new THREE.Vector3(), poseN = new THREE.Vector3(), sclP = new THREE.Vector3(), sclN = new THREE.Vector3(), quatP = new THREE.Quaternion(), quatN = new THREE.Quaternion();
        const poseT = new THREE.Vector3(), sclT = new THREE.Vector3(), quatT = new THREE.Quaternion(), mT = new THREE.Matrix4(), pT = new THREE.Vector3();
        const turnDepth = (info, p, len) => {
          const n = Math.max(1, Math.min(40, Math.ceil(len / 0.25))); let best = -1;
          for (let k = 0; k <= n; k++) {
            const u = k / n; poseT.lerpVectors(poseP, poseN, u); sclT.lerpVectors(sclP, sclN, u); quatT.copy(quatP).slerp(quatN, u);
            best = Math.max(best, pointDepth(info, pT.copy(p).applyMatrix4(mT.compose(poseT, quatT, sclT))));
          }
          return best;
        };
        const inv = new THREE.Matrix4(), rNow = new THREE.Matrix4(), rPrev = new THREE.Matrix4(), a = new THREE.Vector3(), c = new THREE.Vector3(), lb = new THREE.Box3(), wbM = new THREE.Box3(), wbH = new THREE.Box3();
        // A2: carry chains per part (the K.carry tweens on one timeline, end to end)
        const chains = [];
        all.forEach((top) => {
          if (!top.getChildren) return;
          const per = new Map();
          top.getChildren(true, true, false).forEach((tw) => { if (tw.data && tw.data.carry) { const p = tw.data.carry; if (!per.has(p)) per.set(p, []); per.get(p).push(tw); } });
          per.forEach((tws, part) => {
            tws.sort((x, y) => x.startTime() - y.startTime());
            let cur = null;
            tws.forEach((tw) => {
              const s0 = top.delay() + tw.startTime(), s1 = s0 + tw.duration();
              if (!cur || s0 > cur.end + 0.06) { cur = { part, start: s0, end: s1, legs: [], once: !(top.repeat && top.repeat() === -1), n: 0, off: 0, at: -1 }; chains.push(cur); }
              cur.end = Math.max(cur.end, s1); cur.legs.push({ s0, s1, lift: tw.data.lift || 0, ys: [] });
            });
          });
        });
        chains.forEach((ch) => { const bx = K.shownBox(ch.part); ch.box = bx; const inv0 = new THREE.Matrix4().copy(ch.part.matrixWorld).invert(); const own = new THREE.Box3(); ch.part.updateWorldMatrix(true, true); ch.part.traverse((m) => { if (m.isMesh && !m.material.isMeshBasicMaterial && m.material !== K.M.hole) { if (!m.geometry.boundingBox) m.geometry.computeBoundingBox(); own.union(m.geometry.boundingBox.clone().applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv0, m.matrixWorld))); } }); ch.own = own; ch.tilts = []; });
        // A4: label sizes and stacking offsets, once (a layout per frame would cost a DOM layout each)
        const cv = document.getElementById("canvas-box"), W = cv ? cv.clientWidth : 0, H = cv ? cv.clientHeight : 0;
        let labs = [];
        // step 1 lays the tools out with the parts, each labelled where it drops in: the label is on the tool by design
        if (W && H && where !== "step 1") {
          const cam0 = K.devCamera(); K.labelLayout(); b.root.updateMatrixWorld(true);
          const els = [...document.querySelectorAll("#labels .tag")];
          labs = K.labelAnchors().map((l, i) => {
            const el = els[i]; if (!el) return null;
            const p = l.at.clone().project(cam0), x0 = (p.x + 1) / 2 * W, y0 = (1 - p.y) / 2 * H;
            const html = l.html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
            // r14 review: a tag hidden at the snapshot (its point off the side of the overview: display none) reads 0 wide, and
            // was dropped although a follow close-up shows it: measured shown, then hidden again; about 8 px a character if
            // it still reads 0
            const wasHidden = el.hidden; if (wasHidden) el.hidden = false;
            const ow = el.offsetWidth, oh = el.offsetHeight; if (wasHidden) el.hidden = true;
            return { el, html, hw: (ow || 8 * html.length + 16) / 2, hh: (oh || 22) / 2, dx: parseFloat(el.style.left) - x0, dy: parseFloat(el.style.top) - y0, i };
          }).filter((l) => l && l.hw);
        }
        const toolPrev = new Map(), labHit = new Map(), toolPts = new Map();
        const ringMiss = new Map(); // A5: ring -> { run, worst }
        const orphan = new Map(); // A6: label index -> { run, worst, from, t, gap }
        const feet = [], footSt = new Map(), fv = new THREE.Vector3(), footLow = new Map(); // A7
        if (floorY !== null) b.root.traverse((o) => { if (o.userData.foot) feet.push(o); });
        // a count tag ("4x 105298", "16x") or a numbered spot ("2"); a measure ("63–74 cm") names no part. Step 1 drops its
        // parts in under their tags by design (K.dropIn), and labelFar and boxGroups judge its end
        const partLab = (l) => l.on && !l.loose && /^(\d+x(\s.*)?|\d+)$/.test(l.html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim()) && !/^step 1( |$)/.test(where);
        // A6: each tag's own parts: the meshes nearest it at the loop's end (within 2 cm of the nearest, and of
        // ORPHAN_REACH). Any part would let a tag over the frame pass while the ring it names is carried in (GLADOM 4)
        const boxGap = (at, bx) => { let best = Infinity; for (let k = 0; k <= LABEL_LIFT && best > 0.01; k += 2) { const q = at.clone(); q.y -= k; best = Math.min(best, bx.distanceToPoint(q)); } return best; };
        const labRefs = new Map(), gapTo = (at, m) => { let best = Infinity; for (let k = 0; k <= LABEL_LIFT && best > 0.01; k += 2) { const q = at.clone(); q.y -= k; best = Math.min(best, meshGap(q, m)); } return best; };
        const labMesh = (m) => {
          if (!m.isMesh || decor.has(m) || m.material.isShadowMaterial || m.material === K.M.ring || m.material === K.M.ringOk || flag(m, "tool")) return false;
          const decal = m.material === K.M.hole && m.parent && shown(m.parent), mark = flag(m, "mark") && shown(m);
          if (!decal && !mark && (!shown(m) || m.material.isMeshBasicMaterial || m.material === K.M.hole)) return false;
          if (!m.geometry.boundingBox) m.geometry.computeBoundingBox();
          return true;
        };
        const labMeshes = () => { const ms = []; b.root.traverse((m) => { if (labMesh(m)) ms.push([m, new THREE.Box3().setFromObject(m)]); }); return ms; };
        // a work part's box only where the part fills it: a tag inside an empty tube frame's box stands over no part
        const partGap = (at, m, bx) => (filled(m.geometry) ? boxGap(at, bx) : gapTo(at, m));
        // A5 and A6 read the frame's meshes from one walk
        const ringMesh = (m) => (shown(m) || (m.material === K.M.hole && m.parent && shown(m.parent))) && !flag(m, "tool") && (partSetS.has(m) || (notPartS(m) && !m.material.isMeshBasicMaterial) || m.material === K.M.hole || flag(m, "mark"));
        const followTl = all.filter((t) => t.getChildren), s1 = /^step 1( |$)/.test(where);
        const started = new Set();
        // r16 (A8, A9, A10): the camera as the page moves it. Each follow (and, on a later pass, the engine's restart to the
        // step view) is a move from wherever the camera is, power2.inOut over its `dur`, as K.follow's camTo plays it
        const ovState = K.devStepView();
        // a looping step with follows but no camTo of its own would skip A8–A10 silently (review r16)
        if (!ovState && followTl.some((t) => t.repeat && t.repeat() === -1 && K.devMoves(t).length)) out.push(`${id} ${where}: a looping timeline follows the work but the step has no camTo view, so the restart checks (A8–A10) can't run (add the step's camTo)`);
        const camTls = ovState ? followTl.map((t) => ({ t, moves: K.devMoves(t), wrap: t.repeat && t.repeat() === -1 ? K.devMoves(t, { wrap: true }) : null, S0: null, end: 0 })).filter((x) => x.moves.length) : [];
        const CAMK = ["tx", "ty", "tz", "zoom", "yaw", "up"], easeIO = (u) => (u < 0.5 ? 2 * u * u : 1 - (2 - 2 * u) * (2 - 2 * u) / 2);
        const lerpCam = (from, m, t, out) => {
          const tg = m.state(m.tg || (m.tg = {})), u = easeIO(Math.min(1, Math.max(0, (t - m.s) / m.dur)));
          for (let q = 0; q < CAMK.length; q++) { const k = CAMK[q]; out[k] = from[k] + (tg[k] - from[k]) * u; }
          return out;
        };
        /** Cam params at local time t on `moves` from `from` (the view before the first move); out.held: a close-up landed and held. */
        const camAt = (moves, t, from, out) => {
          let pf = from, pm = null;
          for (let q = 0; q < moves.length && moves[q].s <= t; q++) { const m = moves[q]; if (pm) pf = lerpCam(pf, pm, m.s, m.from || (m.from = {})); pm = m; }
          if (pm) lerpCam(pf, pm, t, out); else for (let q = 0; q < CAMK.length; q++) out[CAMK[q]] = from[CAMK[q]];
          out.held = !!pm && pm.close && t >= pm.s + pm.dur; out.moved = !!pm; out.last = pm ? pm.s : -1;
          return out;
        };
        // when the first move settles (lands with no later move starting before): the restart window's end
        const settles = (moves) => { for (let q = 0; q < moves.length; q++) { const e = moves[q].s + moves[q].dur; if (q + 1 >= moves.length || moves[q + 1].s >= e) return e; } return 0; };
        // r17: the window runs to the restart glide's landing at least (0.62 s): DALFRED step 2's leg slid in from 0 while the
        // camera was still gliding back from the last close-up, and the kit's own opening follow settled the window early
        camTls.forEach((x) => { if (x.wrap) x.end = Math.max(settles(x.wrap), WRAP_LAND); });
        const frameCam = new THREE.OrthographicCamera(), wrapCam = new THREE.OrthographicCamera(), ovCam = K.devCamera().clone();
        const camSt = {}, wrapSt = {}, frustum = new THREE.Frustum(), fm4 = new THREE.Matrix4(), ctr = new THREE.Vector3();
        /** The camera the page shows at shared-clock time T on its first pass (the overview until a follow moves it), into frameCam. */
        const frameCamera = (T) => {
          let best = null, bestS = -Infinity;
          for (const x of camTls) { const lt = T - x.t.delay(); if (lt <= 0) continue; camAt(x.moves, lt, ovState, x.st || (x.st = {})); if (x.st.moved && x.st.last > bestS) { bestS = x.st.last; best = x.st; } }
          if (!best) { camSt.held = false; return ovCam; }
          Object.assign(camSt, best); return K.devCamBuild(best, frameCam);
        };
        // A9: the turns a step plays (K.driveIn, K.tighten, K.lockCams with a tool; K.handTurn; hand-made tweens on a nut or
        // screw's rotation), as local windows on their own timelines
        const turnRecs = [], topOf = (tw) => { let p = tw; while (p.parent && p.parent !== gsap.globalTimeline) p = p.parent; return p; };
        const recSeen = new Set();
        b.root.traverse((o) => {
          (o.userData.drivenAll || [o.userData.driven, o.userData.tightened]).forEach((e) => {
            if (!e || recSeen.has(e) || e.mid === undefined || !all.includes(e.tl)) return; recSeen.add(e);
            if (e.by === "hand" && !e.turn) return; // a push by hand turns nothing
            turnRecs.push({ o, tl: e.tl, s: e.from ?? e.start ?? 2 * e.mid - e.t, e: e.t, n: 0, hid: 0 });
          });
        });
        all.forEach((top) => (top.getChildren ? top.getChildren(true, true, false) : []).forEach((tw) => {
          if (!tw.targets || tw.duration() <= 0.2) return;
          (tw.targets() || []).forEach((x) => {
            const o = ownerOf.get(x); if (!o || x !== o.rotation || !(o.userData.nut || o.userData.fastener)) return;
            let st = tw.startTime(); for (let p = tw.parent; p && p !== top; p = p.parent) st += p.startTime();
            turnRecs.push({ o, tl: top, s: st, e: st + tw.duration(), n: 0, hid: 0 });
          });
        }));
        const occRay = new THREE.Raycaster(), fwd = new THREE.Vector3(), rayO = new THREE.Vector3(), sp = new THREE.Vector3(), ownBoxes = new Map(), lbx = new THREE.Box3(), lbm = new THREE.Box3(), lm4 = new THREE.Matrix4(), lin = new THREE.Matrix4();
        /** o's box in its own frame (its tools left out), once. */
        const ownBoxOf = (o) => {
          let bx = ownBoxes.get(o); if (bx) return bx;
          bx = new THREE.Box3(); o.updateWorldMatrix(true, true); lin.copy(o.matrixWorld).invert();
          o.traverse((m) => { if (!m.isMesh || m.material === K.M.hole || m.material.isMeshBasicMaterial) return; for (let q = m; q && q !== o; q = q.parent) if (q.userData.tool) return; if (!m.geometry.boundingBox) m.geometry.computeBoundingBox(); bx.union(lbm.copy(m.geometry.boundingBox).applyMatrix4(lm4.multiplyMatrices(lin, m.matrixWorld))); });
          ownBoxes.set(o, bx); return bx;
        };
        const within = (m, o) => { for (let q = m; q; q = q.parent) if (q === o) return true; return false; };
        /** Whether any of o's centre and 6 face centres (its own box, 5% in) shows through `view` past the shown parts `ms`. */
        const seenThrough = (o, view, ms) => {
          const bx = ownBoxOf(o); if (bx.isEmpty()) return true;
          fwd.set(0, 0, -1).applyQuaternion(view.quaternion);
          for (let q = 0; q < 7; q++) {
            bx.getCenter(sp); const ax = q ? "xyz"[(q - 1) >> 1] : null;
            if (ax) sp[ax] = (q & 1 ? bx.max[ax] : bx.min[ax]) * 0.95 + sp[ax] * 0.05;
            sp.applyMatrix4(o.matrixWorld);
            const d = rayO.copy(sp).sub(view.position).dot(fwd); rayO.copy(sp).addScaledVector(fwd, -d);
            occRay.set(rayO, fwd); occRay.far = Math.max(0, d - 0.3);
            const hits = occRay.intersectObjects(ms, false); let clear = true;
            for (let h = 0; h < hits.length && clear; h++) if (!within(hits[h].object, o)) clear = false;
            if (clear) return true;
          }
          return false;
        };
        const fingerOn = (o) => { const f = K.fingertip ? K.fingertip() : null; return f && f.userData.on === o && shown(f) ? f : null; };
        const toolOn = (o) => { let t = null; o.traverse((c) => { if (!t && c !== o && c.userData.tool && shown(c)) t = c; }); return t || fingerOn(o); };
        /** A11 (r17): whether world point p (just off a part's face) shows through `view` past the shown parts `ms`. */
        const pointSeen = (p, view, ms) => {
          fwd.set(0, 0, -1).applyQuaternion(view.quaternion);
          const d = rayO.copy(p).sub(view.position).dot(fwd); rayO.copy(p).addScaledVector(fwd, -d);
          occRay.set(rayO, fwd); occRay.far = Math.max(0, d - 0.3);
          return occRay.intersectObjects(ms, false).length === 0;
        };
        // A11: per tag index, its frames shown on stage and those its part was hidden; its text read once. tagMs: the
        // shown parts and fittings this frame (a point tag may name a bolt)
        let tagNear = null, shownPartsNow = null; const tagSeen = new Map(), tagTxt = new Map(), tagP = new THREE.Vector3(), tagQ = new THREE.Vector3(), tagBest = new THREE.Vector3(), tagMs = [];
        /**
         * A point tag names the part it lies on, or else what it stands over (labelGap's convention: up to LABEL_LIFT cm over
         * its part). On a part (within 1 cm of a part or fitting's own box, the nearest): that part, as an `on:` tag's; over one: the first face
         * straight below it within `reach` (0.2 cm out). 0 when neither, 1 when that point shows through `view`, -1 when it is
         * hidden (tagNear, tagBest: what was judged). The nearest face in any direction named the far side of an open cube's
         * top (KALLAX 6); the face below alone, a step's underside for a tag on its edge (step stool 2)
         */
        const tagDown = new THREE.Vector3(0, -1, 0), tagRay = new THREE.Raycaster();
        const nearSeen = (p, ms, reach, view) => {
          let on = null, onD = 1;
          for (let q = 0; q < ms.length; q++) {
            const m = ms[q]; m.worldToLocal(tagQ.copy(p)); m.geometry.boundingBox.clampPoint(tagQ, tagQ); m.localToWorld(tagQ);
            const d = tagQ.distanceTo(p); if (d <= onD) { onD = d; on = m; }
          }
          if (on) { tagNear = on; tagBest.copy(p); return seenThrough(on, view, shownPartsNow) ? 1 : -1; }
          tagRay.set(tagQ.copy(p).setY(p.y + 0.3), tagDown); tagRay.far = reach + 0.3;
          const hit = tagRay.intersectObjects(ms, false)[0]; if (!hit) return 0;
          tagNear = hit.object; tagBest.copy(hit.point).setY(hit.point.y + 0.2);
          return pointSeen(tagBest, view, shownPartsNow) ? 1 : -1;
        };
        // A8: each mesh's matrix last frame, for "moving" in the restart window (one Matrix4 per mesh, reused)
        const prevAny = new Map(), wrapMoved = new Set(), toolMsNow = [], extraNow = [];
        let wrapBad = 0, wrapWhat = "", wrapAt = -1, emptyRun = 0, emptyWorst = 0, emptyAt = -1, emptyFrom = 0;
        // A12 (r17): the world box of o's shown meshes into `out` (scratch boxes: called every frame for carried parts)
        const wbx = new THREE.Box3();
        const shownBoxInto = (o, out) => {
          out.makeEmpty();
          o.traverse((m) => { if (!m.isMesh || m.material === K.M.hole || m.material.isMeshBasicMaterial || !shown(m)) return; if (!m.geometry.boundingBox) m.geometry.computeBoundingBox(); out.union(wbx.copy(m.geometry.boundingBox).applyMatrix4(m.matrixWorld)); });
          return out;
        };
        /**
         * A12 (r17): parts waiting beside the work, in the step view (its camTo). A waiting part is a piece (pieces(), 8 cm
         * or more) resting on the floor and touching none of the work (the pieces the step moves, turns or drives into, the
         * piece the step view aims at, and what touches them; else the largest piece), or a part a K.carry chain moves later in the step,
         * before its carry. KVISTBRO's lid on the floor at x 49 was a third off the right edge (only moving parts' centres
         * were checked). Cut means partly in: a part wholly out of the view isn't seen at all. Floor products; step 1 is
         * step1View's
         */
        // the work: pieces a tween moves or turns (not a carried part: it waits until its carry), or a turned fitting is in
        const posed = new Set(), carried = new Set(chains.map((ch) => ch.part));
        all.forEach((top) => (top.getChildren ? top.getChildren(true, true, false) : [top]).forEach((tw) => {
          if (tw.duration() <= 0) return;
          if (tw.data && tw.data.turnOver) posed.add(tw.data.turnOver);
          (tw.targets() || []).forEach((x) => { const o = ownerOf.get(x); if (o && o !== x && !carried.has(o)) posed.add(o); });
        }));
        turnRecs.forEach((r) => posed.add(r.o));
        const workSeed = (p) => { for (const o of posed) { for (let q = o; q; q = q.parent) if (q === p) return true; } return false; };
        const waitOff = new Map(), pieceObjs = s1 ? [] : K.demoPieces(b).map(([o]) => o);
        const waiting = (T) => {
          const cam = ovCam, units = [];
          pieceObjs.forEach((o) => { if (!shown(o)) return; const bx = shownBoxInto(o, new THREE.Box3()); if (bx.isEmpty() || Math.max(bx.max.x - bx.min.x, bx.max.y - bx.min.y, bx.max.z - bx.min.z) < MOVER_MIN) return; units.push({ o, bx, g: -1 }); });
          const judge = (o, bx, why) => { const fr = offShare(o, cam); if (fr > WAIT_OFF && fr < WAIT_GONE && (!waitOff.has(o) || waitOff.get(o).fr < fr)) waitOff.set(o, { fr, T, why }); };
          if (floorY !== null && units.length > 1) {
            let g = 0; const grow = (u) => { units.forEach((v) => { if (v.g < 0 && v.bx.clone().expandByScalar(0.5).intersectsBox(u.bx)) { v.g = u.g; grow(v); } }); };
            units.forEach((u) => { if (u.g < 0) { u.g = g++; grow(u); } });
            const vol = (bx) => (bx.max.x - bx.min.x) * (bx.max.y - bx.min.y) * (bx.max.z - bx.min.z);
            const work = new Set(units.filter((u) => workSeed(u.o)).map((u) => u.g));
            // and the group the step view aims at (GLADOM 3's frames: the screw it drives lives on the table, not in them)
            if (ovState) { ctr.set(ovState.tx, ovState.ty, ovState.tz); work.add(units.reduce((a, u) => (u.bx.distanceToPoint(ctr) < a.bx.distanceToPoint(ctr) ? u : a), units[0]).g); }
            if (!work.size) work.add(units.reduce((a, u) => (vol(u.bx) > vol(a.bx) ? u : a), units[0]).g);
            units.forEach((u) => { if (!work.has(u.g) && u.bx.min.y <= floorY + 1) judge(u.o, u.bx, "waits on the floor"); });
          }
          chains.forEach((ch) => { if (T < ch.start - 1e-6 && shown(ch.part)) judge(ch.part, shownBoxInto(ch.part, new THREE.Box3()), "waits for its carry"); });
        };
        const chBox = new THREE.Box3(), vfP = new THREE.Vector3();
        // A13 (r17): per ring, frames buried or hidden in a row and the worst run; scratch points
        const arrives = (m) => { for (let q = m; q && q !== b.root; q = q.parent) if (posed.has(q) || carried.has(q)) return true; return false; };
        const ringBury = new Map(), rbC = new THREE.Vector3(), rbN = new THREE.Vector3(), rbP = new THREE.Vector3(), rbE = new THREE.Vector3(), rbQ = new THREE.Vector3(), ringOcc = [];
        // A13: inside a still part (box containment for filled meshes, parity otherwise), over the frame's shown parts
        let rbParts = [], rbBoxes = null;
        const stillIn = (pt) => { for (let h = 0; h < rbParts.length; h++) { const m = rbParts[h]; if (rbBoxes.get(m).containsPoint(pt) && !arrives(m) && (filled(m.geometry) ? m.geometry.boundingBox.containsPoint(m.worldToLocal(rbE.copy(pt))) : insideMesh(pt, m))) return true; } return false; };
        /**
         * The share of o's shown solid outside the stage through `cam`: a 4 × 4 × 4 grid in each mesh's own geometry box (its
         * vertices, 200 at most, for a mesh whose box is mostly air: a tube frame), weighted by the box's volume. A long post
         * lying across the view filled a world box mostly off the stage while most of it showed
         */
        const offShare = (o, cam) => {
          let all = 0, off = 0;
          o.traverse((m) => {
            if (!m.isMesh || m.material === K.M.hole || m.material.isMeshBasicMaterial || !shown(m)) return;
            const gb = m.geometry.boundingBox; if (!gb) return;
            const w = Math.max(1e-6, (gb.max.x - gb.min.x) * (gb.max.y - gb.min.y) * (gb.max.z - gb.min.z));
            let n = 0, k = 0;
            if (filled(m.geometry)) {
              for (let q = 0; q < 64; q++) {
                vfP.set(gb.min.x + ((q & 3) + 0.5) / 4 * (gb.max.x - gb.min.x), gb.min.y + (((q >> 2) & 3) + 0.5) / 4 * (gb.max.y - gb.min.y), gb.min.z + ((q >> 4) + 0.5) / 4 * (gb.max.z - gb.min.z));
                vfP.applyMatrix4(m.matrixWorld).project(cam); n++; if (Math.abs(vfP.x) > 1 || Math.abs(vfP.y) > 1) k++;
              }
            } else {
              const pos = m.geometry.attributes.position, st = Math.max(1, Math.floor(pos.count / 200));
              for (let q = 0; q < pos.count; q += st) { vfP.fromBufferAttribute(pos, q).applyMatrix4(m.matrixWorld).project(cam); n++; if (Math.abs(vfP.x) > 1 || Math.abs(vfP.y) > 1) k++; }
            }
            if (n) { all += w; off += w * k / n; }
          });
          return all ? off / all : 0;
        };
        try {
          restore(snap);
          b.root.traverse((o) => { if (o.userData.retracts) retractRest.set(o, o.position.clone()); });
          // A6: the end of the loop first, for each tag's own parts; then back to the start
          if (K.labelAnchors().some((l) => !/^step 1( |$)/.test(where) && !l.loose)) {
            b.root.updateWorldMatrix(true, true);
            const start = new Map(labMeshes().map(([m]) => [m, m.matrixWorld.clone()]));
            all.forEach((t) => { const local = span - t.delay(); if (local <= 0) return; t.progress(0, true); t.time(Math.min(t.duration() - 1e-4, local), false); });
            b.root.updateWorldMatrix(true, true); K.syncHoles();
            const ms = labMeshes();
            K.labelAnchors().forEach((l, i) => {
              // a numbered spot ("2") marks a place, not a part; a K.labelAnchor tag moves with the work on purpose: both
              // are judged against any part
              if (!partLab(l) || l.anchored || /^\d+$/.test(l.html.replace(/<[^>]+>/g, "").trim())) return;
              // the work first: parts the loop brings in or moves that the tag stands over (GLADOM's tag over the
              // ring's middle, the frame's node under it); else the meshes nearest it
              // fittings left out: a screw waits hidden until its turn by design, and the part it goes into is the tag's
              const work = ms.filter(([m, bx]) => !notPartS(m) && (!start.has(m) || moved(start.get(m), m.matrixWorld)) && partGap(l.at, m, bx) <= ORPHAN_REACH).map(([m]) => m);
              if (work.length) { labRefs.set(i, { box: true, ms: work }); return; }
              const near = ms.filter(([m, bx]) => !notPartS(m) && bx.distanceToPoint(l.at) <= ORPHAN_REACH + LABEL_LIFT).map(([m]) => [m, gapTo(l.at, m)]);
              const best = Math.min(Infinity, ...near.map(([, d]) => d));
              if (best <= ORPHAN_REACH) labRefs.set(i, { box: false, ms: near.filter(([, d]) => d <= Math.min(best + 2, ORPHAN_REACH)).map(([m]) => m) });
            });
            all.forEach((t) => t.totalTime(0, true)); restore(snap); b.root.updateWorldMatrix(true, true);
          }
          // A8: the camera each repeating loop ends its pass on, read at its end (follow aims read the parts where they are)
          if (camTls.some((x) => x.wrap)) {
            all.forEach((t) => { const local = span - t.delay(); if (local <= 0) return; t.progress(0, true); t.time(Math.min(t.duration() - 1e-4, local), false); });
            b.root.updateWorldMatrix(true, true);
            camTls.forEach((x) => { if (x.wrap) x.S0 = Object.assign({}, camAt(x.moves, x.t.duration(), ovState, {})); });
            all.forEach((t) => t.totalTime(0, true)); restore(snap); b.root.updateWorldMatrix(true, true);
          }
          const steps = Math.max(1, Math.ceil(span / SWEEP_DT));
          for (let k = 0; k <= steps; k++) {
            const T = Math.min(span, k * SWEEP_DT); frameNo = k;
            all.forEach((t) => {
              const local = T - t.delay(); if (local <= 0) return;
              if (!started.has(t)) { started.add(t); t.progress(0, true); }
              t.time(Math.min(t.duration() - 1e-4, local), false);
            });
            b.root.updateWorldMatrix(true, true); b.root.parent?.updateMatrixWorld(true);
            K.syncHoles(); // as each drawn frame does: a hole decal shows or hides by its fitting (LACK shelf's drilled wall holes)
            // A1
            const shownParts = parts.filter((m) => shown(m)), boxes = new Map();
            shownParts.forEach((m) => boxes.set(m, new THREE.Box3().copy(m.geometry.boundingBox).applyMatrix4(m.matrixWorld)));
            // walked each frame: a hole decal or mark a wallFix makes in a callback isn't there when the sweep starts
            // a hole decal counts while its part shows, as A5 for parts reads it: syncHoles hides one under a fitting seated in it
            const ringsOn = rings.some((r) => shown(r)), labsNow = K.labelAnchors(), labsOn = labsNow.some(partLab);
            const nearAll = [], labMs = [];
            // r16: the camera this frame (A9, A10), and whether a loop is in its restart window (A8)
            // held: once a follow has moved the camera, landed or on its way (a close-up followed by a move to empty space
            // shows nothing for both)
            const view = camTls.length ? frameCamera(T) : ovCam, held = camTls.length && camSt.moved;
            let inWrap = false; for (const x of camTls) { const lt = T - x.t.delay(); if (x.wrap && x.S0 && lt > -1.5 * SWEEP_DT && lt <= x.end + SWEEP_DT) inWrap = true; }
            let turnsNow = false; for (const r of turnRecs) { const lt = T - r.tl.delay(); if (lt >= r.s && lt <= r.e) turnsNow = true; }
            toolMsNow.length = 0; extraNow.length = 0;
            const more = inWrap || held, tagsOn = !s1 && labsNow.some((l) => l.on && !l.loose);
            tagMs.length = 0; if (tagsOn) for (let q = 0; q < shownParts.length; q++) tagMs.push(shownParts[q]);
            if (ringsOn || labsOn || more || tagsOn) b.root.traverse((m) => {
              if (!m.isMesh) return;
              if (tagsOn && !partSetS.has(m) && notPartS(m) && !flag(m, "tool") && !m.material.isMeshBasicMaterial && m.material !== K.M.hole && shown(m)) { if (!m.geometry.boundingBox) m.geometry.computeBoundingBox(); tagMs.push(m); }
              if (ringsOn && ringMesh(m)) { if (!m.geometry.boundingBox) m.geometry.computeBoundingBox(); nearAll.push(m); }
              if (labsOn && labMesh(m)) labMs.push([m, new THREE.Box3().setFromObject(m)]);
              // A8, A10: tools, fittings, marks and hole decals shown now (the parts are shownParts)
              if (more && !partSetS.has(m) && !decor.has(m) && !m.material.isShadowMaterial && m.material !== K.M.ring && m.material !== K.M.ringOk) {
                if (!shown(m)) return; // a wall hole decal waits hidden until it is drilled
                if (!m.geometry.boundingBox) m.geometry.computeBoundingBox();
                if (flag(m, "tool")) toolMsNow.push(m); else if (m.material === K.M.hole || flag(m, "mark") || (notPartS(m) && !m.material.isMeshBasicMaterial)) extraNow.push(m);
              }
            });
            shownParts.forEach((m) => {
              const pm = prevM.get(m);
              if (!pm || !moved(pm, m.matrixWorld)) return;
              const bm = boxes.get(m); if (sizeOfUnit(m) < MOVER_MIN) return;
              wbM.copy(m.geometry.boundingBox).applyMatrix4(pm).union(bm);
              shownParts.forEach((h) => {
                if (h === m || !wbM.intersectsBox(boxes.get(h))) return;
                const ph = prevM.get(h) || h.matrixWorld;
                const info = hostInfo(h.geometry); if (!info) return;
                rNow.multiplyMatrices(inv.copy(h.matrixWorld).invert(), m.matrixWorld);
                rPrev.multiplyMatrices(inv.copy(ph).invert(), pm);
                if (!moved(rNow, rPrev)) return; // turning together
                // a spring button while it is pressed in: the joint's designed motion
                const rm = ownerWith(m, "retracts"), rh = ownerWith(h, "retracts");
                if ((rm && pressedNow(rm)) || (rh && pressedNow(rh))) return;
                // a bored host lets through the points inside its hole, and a bored mover (a hub let down a spindle) the
                // points of its own hole's space (below): its walls still count
                const boreOf = ownerWith(h, "bore"), boreM = ownerWith(m, "bore");
                // swept box in the host's frame first
                const gb = m.geometry.boundingBox; lb.makeEmpty();
                for (let q = 0; q < 8; q++) { a.set(q & 1 ? gb.max.x : gb.min.x, q & 2 ? gb.max.y : gb.min.y, q & 4 ? gb.max.z : gb.min.z); lb.expandByPoint(c.copy(a).applyMatrix4(rNow)); lb.expandByPoint(c.copy(a).applyMatrix4(rPrev)); }
                if (!lb.intersectsBox(info.inner)) return;
                const pts = moverPoints(m.geometry), found = []; let split = false;
                for (let q = 0; q < pts.length; q++) {
                  a.copy(pts[q]).applyMatrix4(rPrev); c.copy(pts[q]).applyMatrix4(rNow);
                  let d = segDepth(info, a, c); if (d <= 0) continue;
                  // r14 review: a straight chord between two frames cuts the corner of a part turning fast (RAST's drawer bottom
                  // tipping off its pile past a side, 0.1 cm into a side it never touches): checked again along the turn
                  if (!split) { split = true; rPrev.decompose(poseP, quatP, sclP); rNow.decompose(poseN, quatN, sclN); }
                  d = turnDepth(info, pts[q], a.distanceTo(c)); if (d <= 0) continue;
                  if (boreOf && inBore(boreOf, h, c)) continue; // along the bored part's hole (DALFRED's sleeve down the hub)
                  // in the mover's own hole (0.05 cm over: the grid's points on the bore wall)
                  if (boreM && inBore(boreM, h, c, 0.05)) continue;
                  found.push([q, c.clone(), d]);
                }
                if (!found.length) return;
                if (!hits.has(m)) hits.set(m, new Map());
                const hm = hits.get(m); if (!hm.has(h)) hm.set(h, []); hm.get(h).push({ t: T, pts: found, rel: rNow.clone() });
              });
            });
            shownParts.forEach((m) => prevM.set(m, m.matrixWorld.clone()));
            // a part hidden this frame starts afresh when it shows again: its last pose isn't a path it travelled
            const shownSet = new Set(shownParts); prevM.forEach((_, m) => { if (!shownSet.has(m)) prevM.delete(m); });
            // A2
            chains.forEach((ch) => {
              if (T < ch.start - 1e-6 || T > ch.end + SWEEP_DT) return;
              const p = ch.part; if (!shown(p)) return;
              const own = ch.own; if (own.isEmpty()) return;
              const sz = own.getSize(c), ax = sz.x >= sz.y && sz.x >= sz.z ? 0 : sz.y >= sz.z ? 1 : 2, thin = sz.x <= sz.y && sz.x <= sz.z ? 0 : sz.y <= sz.z ? 1 : 2;
              const e = p.matrixWorld.elements, L = new THREE.Vector3(e[ax * 4], e[ax * 4 + 1], e[ax * 4 + 2]).normalize(), N = new THREE.Vector3(e[thin * 4], e[thin * 4 + 1], e[thin * 4 + 2]).normalize();
              const cy = own.getCenter(a).applyMatrix4(p.matrixWorld).y;
              ch.tilts.push({ T, tilt: Math.asin(Math.min(1, Math.abs(L.y))) * 180 / Math.PI, up: Math.abs(N.y), cy, th: [sz.x, sz.y, sz.z][thin] });
              ch.legs.forEach((lg) => { if (T >= lg.s0 - 1e-6 && T <= lg.s1 + SWEEP_DT) lg.ys.push(cy); });
            });
            // A12 (r17): waiting parts at the step's start and end; one-shot carries through the camera of this moment. GLADOM
            // step 4's ring went up off the top of the close-up for its first 1.2 s
            if (!s1 && (k === 0 || k === steps)) waiting(T);
            if (!s1) chains.forEach((ch) => {
              if (!ch.once || T < ch.start - 1e-6 || T > ch.end + 1e-6 || !shown(ch.part)) return;
              const bx = shownBoxInto(ch.part, chBox); if (bx.isEmpty()) return;
              ch.n++; if (offShare(ch.part, view) > CARRY_BOX_OFF) { ch.off++; if (ch.at < 0) ch.at = T; }
            });
            // A4
            // the tools in the scene now: K.driveIn attaches the shared screwdriver and key in callbacks, parked between
            const toolsNow = []; if (labs.length) (b.root.parent || b.root).traverse((o) => { if (o.userData.tool && shown(o)) toolsNow.push(o); });
            if (labs.length) toolPrev.forEach((_, tool) => { if (!toolsNow.includes(tool)) toolPrev.delete(tool); });
            if (labs.length) toolsNow.forEach((tool) => {
              const pm = toolPrev.get(tool), now = tool.matrixWorld.clone(); toolPrev.set(tool, now);
              if (!pm || !moved(pm, now)) return;
              let cam = null; for (const tl of followTl) { cam = K.devFollowCamera(tl, T - tl.delay()); if (cam) break; }
              if (!cam) cam = K.devCamera();
              const on = K.labelAnchors();
              const sp = []; tool.traverse((mm) => { if (!mm.isMesh || !shown(mm)) return; const pos = mm.geometry.attributes.position, st = Math.max(1, Math.floor(pos.count / 40)); for (let q = 0; q < pos.count; q += st) { a.fromBufferAttribute(pos, q).applyMatrix4(mm.matrixWorld).project(cam); sp.push([(a.x + 1) / 2 * W, (1 - a.y) / 2 * H]); } });
              labs.forEach((l) => {
                const an = on[l.i]; if (!an || !an.on) return;
                const p = an.at.clone().project(cam), x = Math.min(W - l.hw - 4, Math.max(l.hw + 4, (p.x + 1) / 2 * W + l.dx)), y = Math.min(H - 64, Math.max(66, (1 - p.y) / 2 * H + l.dy));
                if (p.x < -1 || p.x > 1) return;
                if (sp.some(([u, v]) => Math.abs(u - x) < l.hw - 2 && Math.abs(v - y) < l.hh - 2)) { const key = `${l.html} / ${tool.userData.tool}`, r = labHit.get(key) || { n: 0, t: T }; r.n++; labHit.set(key, r); }
              });
            });
            // A5
            rings.forEach((r) => {
              if (!shown(r)) { ringMiss.delete(r); return; }
              const ctr = r.getWorldPosition(c), reach = 0.42 * (r.userData.radius || 1) + 1;
              let gap = Infinity, nearest = null;
              nearAll.forEach((m) => { a.copy(ctr).applyMatrix4(inv.copy(m.matrixWorld).invert()); m.geometry.boundingBox.clampPoint(a, a); const d = a.applyMatrix4(m.matrixWorld).distanceTo(ctr); if (d < gap) { gap = d; nearest = m; } });
              const near = gap <= reach;
              const st = ringMiss.get(r) || { run: 0, worst: 0, t: T }; ringMiss.set(r, st);
              if (near) st.run = 0; else { st.run++; if (st.run === 1) { st.from = T; st.at = b.root.worldToLocal(ctr.clone()).toArray().map((v) => +v.toFixed(1)); st.gap = +gap.toFixed(1); st.reach = +reach.toFixed(1); st.nearest = nearest; } if (st.run > st.worst) { st.worst = st.run; st.t = st.from; st.where0 = { at: st.at, gap: st.gap, reach: st.reach, nearest: st.nearest }; } }
            });
            // A6: walked each frame, as A5's: a mark or hole decal a callback makes counts from then on
            if (labsOn) {
              const ms = labMs, msBox = new Map(ms);
              labsNow.forEach((l, i) => {
                if (!partLab(l)) { orphan.delete(i); return; }
                // its own parts while they show (a hole decal while its part shows); a tag with none at the end: any part
                const refs = labRefs.get(i);
                const gap = refs ? Math.min(Infinity, ...refs.ms.filter((m) => msBox.has(m)).map((m) => (refs.box ? partGap(l.at, m, msBox.get(m)) : gapTo(l.at, m)))) : labelGap(l.at, ms, LABEL_REACH), st = orphan.get(i) || { run: 0, worst: 0 }; orphan.set(i, st);
                // its own parts within ORPHAN_REACH; any part within labelFar's reach, as at the step's end
                if (gap <= (refs ? ORPHAN_REACH : LABEL_REACH)) { st.run = 0; return; }
                st.run++; if (st.run === 1) { st.from = T; st.gap = gap; } else st.gap = Math.max(st.gap, gap);
                if (st.run > st.worst) { st.worst = st.run; st.t = st.from; st.far = st.gap; st.refs = refs ? `${refs.box ? "work" : "nearest"}: ${refs.ms.slice(0, 4).map((m) => { let n = ""; for (let p = m; p && p !== b.root && !n; p = p.parent) n = p.name; return n || m.geometry.type; }).join(", ")}` : "any part"; st.html = l.html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim(); }
              });
            } else orphan.forEach((st) => (st.run = 0));
            // A8 (r16): the loop restart. On a later pass the camera starts where the last pass left it (its last close-up) and
            // moves as the engine and the kit move it; a moving part or tool over half out of that frame (r17: its box) plays off
            // screen (LACK shelf 3, DALFRED 3 and 5, KALLAX 6, MARIUS 2: the opening work half out of frame)
            if (inWrap) {
              // whether each mesh moved since last frame, read once a frame (two looping timelines share it). r17: parts are
              // recorded from the frame before the loop starts, so one moving in its first 0.05 s counts; fittings, tools and
              // marks from its first frame, as their start poses come from time-0 sets and attach calls
              let pre = true; for (const x of camTls) { const lt = T - x.t.delay(); if (x.wrap && x.S0 && lt > 0 && lt <= x.end + SWEEP_DT) pre = false; }
              wrapMoved.clear();
              const note = (m) => {
                let pm = prevAny.get(m); if (pm && moved(pm, m.matrixWorld)) wrapMoved.add(m);
                if (!pm) { pm = new THREE.Matrix4(); prevAny.set(m, pm); } pm.copy(m.matrixWorld);
              };
              shownParts.forEach(note); if (!pre) { extraNow.forEach(note); toolMsNow.forEach(note); }
              const judge = (m) => wrapMoved.has(m);
              let bad = null;
              for (const x of camTls) {
                const lt = T - x.t.delay(); if (!x.wrap || !x.S0 || lt > x.end + SWEEP_DT) continue;
                if (lt <= 0) continue;
                const st2 = camAt(x.wrap, lt, x.S0, wrapSt), cam2 = K.devCamBuild(st2, wrapCam);
                // r17: the part's projected box against the live camera of this moment, from the first frame. The centre test let a
                // part off the frame now but inside the frame the camera glides to pass as "caught up with", so DALFRED step 2's leg
                // slid in from off screen under the glide back from the last close-up
                let mv = null; for (let q = 0; q < x.wrap.length && x.wrap[q].s <= lt; q++) mv = x.wrap[q];
                const test = (m) => {
                  if (!judge(m) || bad) return;
                  // and one the first pass frames at that moment: a restart judged against the pass the user saw first
                  const fw = offFrac(m, cam2);
                  if (fw > WRAP_BOX_OFF && offFrac(m, view) <= WRAP_BOX_OFF) { bad = m; m.geometry.boundingBox.getCenter(ctr).applyMatrix4(m.matrixWorld).project(cam2); (window.rakkebWrapOff ||= []).push({ id, where, T, lt, m, off: +fw.toFixed(2), now: ctr.toArray().map((v) => +v.toFixed(2)), mv: mv ? { s: mv.s, dur: mv.dur, restart: !!mv.restart } : null }); }
                };
                shownParts.forEach(test); extraNow.forEach((m) => { if (m.material !== K.M.hole && !flag(m, "mark")) test(m); }); toolMsNow.forEach(test);
              }
              if (bad) { wrapBad++; if (wrapAt < 0) wrapAt = T; if (!wrapWhat) { let n = ""; for (let q = bad; q && q !== b.root && !n; q = q.parent) n = q.name || (q.userData.tool ? String(q.userData.tool) : ""); wrapWhat = n || bad.geometry.type; } }
            } else if (prevAny.size) prevAny.clear();
            // A10 (r16): an empty stage. A follow close-up held while none of the build is in it (RAST step 6's chest pulled
            // out of the last screw's close-up: a second of empty stage). Marks, hole decals and tools count: wall work
            // shows the marks on the undrawn wall
            if (held) {
              frustum.setFromProjectionMatrix(fm4.multiplyMatrices(view.projectionMatrix, view.matrixWorldInverse));
              let any = false;
              for (let q = 0; q < shownParts.length && !any; q++) if (frustum.intersectsBox(boxes.get(shownParts[q]))) any = true;
              for (let q = 0; q < extraNow.length && !any; q++) if (frustum.intersectsBox(lbx.copy(extraNow[q].geometry.boundingBox).applyMatrix4(extraNow[q].matrixWorld))) any = true;
              for (let q = 0; q < toolMsNow.length && !any; q++) if (frustum.intersectsBox(lbx.copy(toolMsNow[q].geometry.boundingBox).applyMatrix4(toolMsNow[q].matrixWorld))) any = true;
              if (any) emptyRun = 0; else { if (!emptyRun) emptyFrom = T; emptyRun++; if (emptyRun > emptyWorst) { emptyWorst = emptyRun; emptyAt = emptyFrom; } }
            } else emptyRun = 0;
            // A9 (r16): a turn out of sight. A fitting being turned (and the tool or hand turning it) behind other parts for
            // most of its turn, through the camera of that moment (MARIUS step 2's nut under the hubs, seen from above)
            if (turnsNow) for (const r of turnRecs) {
              const lt = T - r.tl.delay(); if (lt < r.s || lt > r.e || !shown(r.o)) continue;
              r.n++;
              if (seenThrough(r.o, view, shownParts)) continue;
              const tool = toolOn(r.o);
              if (tool && seenThrough(tool, view, shownParts)) continue;
              r.hid++; if (r.at === undefined) r.at = T;
            }
            // A13 (r17): a ring buried in its host. NISSAFORS's castor rings sat 1 cm inside the posts, hidden by the rail and the
            // tray. Its centre 0.3 cm out along its normal (the side facing the step camera) still inside a part, or most of its
            // circle (8 points) behind parts through the camera of this moment. Inside: a filled part's own box (parity rays miss
            // a one-sided box's far faces from within), else parity. A part the step brings onto the ring (a leg slid
            // or screwed on over its mark) covers it by design
            // what may hide a ring: the still parts (a part the step brings onto it covers it by design)
            if (rings.length) { ringOcc.length = 0; for (let h = 0; h < shownParts.length; h++) if (!arrives(shownParts[h])) ringOcc.push(shownParts[h]); }
            rbParts = shownParts; rbBoxes = boxes;
            for (let q = 0; q < rings.length; q++) {
              const r = rings[q]; let st = ringBury.get(r);
              // the current task's ring: a done ring (ringOk) is under the part it marked once that part is on
              if (!shown(r) || r.material !== K.M.ring) { if (st) { st.inRun = 0; st.hidRun = 0; } continue; }
              if (!st) { st = { inRun: 0, inWorst: 0, hidRun: 0, hidWorst: 0, at: -1, hAt: -1 }; ringBury.set(r, st); }
              r.updateWorldMatrix(true, false); rbC.setFromMatrixPosition(r.matrixWorld);
              rbN.set(0, 0, 1).transformDirection(r.matrixWorld); if (rbE.copy(ovCam.position).sub(rbC).dot(rbN) < 0) rbN.negate();
              rbP.copy(rbC).addScaledVector(rbN, RING_IN);
              // in a still part: its centre, and half its circle too. A ring centred on a thin panel it crosses (KALLAX 6's
              // ring between the top cubes, across the divider) shows on both sides of it
              let inside = stillIn(rbP);
              if (inside) {
                let inN = 0;
                for (let k2 = 0; k2 < 8; k2++) { rbQ.set(0.37 * Math.cos(k2 * Math.PI / 4), 0.37 * Math.sin(k2 * Math.PI / 4), 0).applyMatrix4(r.matrixWorld).addScaledVector(rbN, RING_IN); if (stillIn(rbQ)) inN++; }
                inside = inN >= 4;
              }
              if (inside) { if (!st.inRun) st.inFrom = T; st.inRun++; if (st.inRun > st.inWorst) { st.inWorst = st.inRun; st.at = st.inFrom; } } else st.inRun = 0;
              let hidN = 0;
              for (let k2 = 0; k2 < 8; k2++) { rbE.set(0.37 * Math.cos(k2 * Math.PI / 4), 0.37 * Math.sin(k2 * Math.PI / 4), 0).applyMatrix4(r.matrixWorld); if (!pointSeen(rbE, view, ringOcc)) hidN++; }
              if (hidN / 8 > RING_HID) { if (!st.hidRun) st.hidFrom = T; st.hidRun++; if (st.hidRun > st.hidWorst) { st.hidWorst = st.hidRun; st.hAt = st.hidFrom; } } else st.hidRun = 0;
            }
            // A11 (r17): a tag naming what the camera can't see. MARIUS step 2's "Square neck in the square hole" stayed up while
            // the camera went under the hubs, the neck behind them. Through the camera of this moment: an `on:` tag's part (its
            // centre and face centres), or for a point tag the face of the part or fitting nearest it (within TAG_NEAR cm; a tag
            // stands a little over what it names). Loose tags, measures and numbered spots name no part; step 1 is step1View's
            if (tagsOn) for (let i = 0; i < labsNow.length; i++) {
              const l = labsNow[i]; if (!l.on || l.loose) continue;
              let txt = tagTxt.get(i); if (txt === undefined) { txt = l.html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim(); tagTxt.set(i, txt); }
              if (MEASURE.test(txt) || /^\d+$/.test(txt)) continue; // a numbered spot marks a place, as A6 reads it
              tagP.copy(l.at).project(view); if (Math.abs(tagP.x) > 1 || Math.abs(tagP.y) > 1) continue;
              let hid;
              if (l.part) { if (!shown(l.part)) continue; hid = !seenThrough(l.part, view, shownParts); }
              else {
                shownPartsNow = shownParts; const seen = nearSeen(l.at, tagMs, TAG_NEAR, view);
                if (!seen) continue;
                hid = seen < 0;
              }
              let st = tagSeen.get(i); if (!st) { st = { n: 0, hid: 0, at: -1, txt }; tagSeen.set(i, st); }
              st.n++; if (hid) { st.hid++; if (st.at < 0) { st.at = T; st.what = l.part || tagNear; st.pt = l.part ? null : tagBest.toArray().map((v) => +v.toFixed(1)); } }
            }
            // A7: the floor is root y = 0 (restOnFloor's)
            const floor0 = feet.length ? b.root.localToWorld(fv.set(0, 0, 0)).y : 0;
            feet.forEach((f) => {
              const st = footSt.get(f) || { run: 0, worst: 0, down: false, prev: null }; footSt.set(f, st);
              const still = st.prev && !moved(st.prev, f.parent.matrixWorld); st.prev = (st.prev || new THREE.Matrix4()).copy(f.parent.matrixWorld);
              if (!shown(f)) { st.run = 0; return; }
              let low = Infinity;
              f.traverse((m) => {
                if (!m.isMesh || !shown(m) || m.material === K.M.hole || m.material.isMeshBasicMaterial) return;
                // walked again only when the mesh moved: its lowest point is the same otherwise
                const c = footLow.get(m);
                if (c && !moved(c.at, m.matrixWorld)) { low = Math.min(low, c.low); return; }
                const pos = m.geometry.attributes.position; let ml = Infinity;
                for (let q = 0; q < pos.count; q++) ml = Math.min(ml, fv.fromBufferAttribute(pos, q).applyMatrix4(m.matrixWorld).y);
                footLow.set(m, { at: (c ? c.at : new THREE.Matrix4()).copy(m.matrixWorld), low: ml }); low = Math.min(low, ml);
              });
              const lift = low - floor0;
              if (lift <= 0.05) { st.down = true; st.run = 0; return; }
              if (!still || !st.down || lift >= 1.5) { st.run = 0; return; }
              st.run++; if (st.run === 1) { st.from = T; st.lift = 0; } st.lift = Math.max(st.lift, lift);
              if (st.run > st.worst) { st.worst = st.run; st.t = st.from; st.max = st.lift; }
            });
          }
          // A1: the final relative pose of each flagged pair; points that end inside the host are its target or a groove
          hits.forEach((hm, m) => hm.forEach((list, h) => {
            const info = hostInfo(h.geometry), rel = new THREE.Matrix4().multiplyMatrices(inv.copy(h.matrixWorld).invert(), m.matrixWorld), pts = moverPoints(m.geometry);
            const endD = shown(m) && shown(h) ? pts.map((p) => pointDepth(info, a.copy(p).applyMatrix4(rel))) : [];
            const endIn = endD.filter((d) => d > 0).length, touch = endD.some((d) => d > -1); // ends in it, or against it (within 1 cm: a groove's depth unmodelled, RAST's drawer bottoms)
            const ends = endIn > 0 || touch; // in contact at the end: also an unmodelled groove (RAST's drawer bottoms in their sides)
            // how far the mover still has to go (relative to the host) in a frame: its box corners' largest distance to the end pose
            const gb = m.geometry.boundingBox, left = (r) => { let d = 0; for (let q = 0; q < 8; q++) { a.set(q & 1 ? gb.max.x : gb.min.x, q & 2 ? gb.max.y : gb.min.y, q & 4 ? gb.max.z : gb.min.z); d = Math.max(d, c.copy(a).applyMatrix4(r).distanceTo(a.applyMatrix4(rel))); } return d; };
            // a peg or stud (3 cm at most) the mover ends on, within 1 cm: the fitting it goes onto (TERTIAL's spring eye over its peg)
            // (the moving part's, not this mesh's: the spring's eye ends on the peg its coil passes)
            if (Math.max(...h.geometry.boundingBox.getSize(new THREE.Vector3()).toArray()) <= 3 && shown(h)) {
              let on = false; const hInv = new THREE.Matrix4().copy(h.matrixWorld).invert();
              unitOf(m).traverse((u) => { if (on || !u.isMesh || !shown(u) || !partSetS.has(u)) return; const r2 = new THREE.Matrix4().multiplyMatrices(hInv, u.matrixWorld); on = moverPoints(u.geometry).some((p) => pointDepth(info, a.copy(p).applyMatrix4(r2)) > -1); });
              if (on) return;
            }
            let worst = null;
            list.forEach(({ t, pts: f, rel: r }) => {
              // r14 review: a point that ends inside the host may be in it on the way only as deep as it ends (+ 0.3 cm); a pair
              // that ends overlapping or touching (a groove, a rebate, a rail in a shelf's slot) may overlap up to 1.5 cm in the
              // last 3 cm of its way in. Both were whole-run exemptions, from any direction
              const near = ends && left(r) < 3;
              const real = f.filter(([q, , dd]) => !(endD[q] > 0 && dd <= endD[q] + 0.3) && !(near && dd <= 1.5));
              if (!real.length) return;
              const d = Math.max(...real.map(([, , dd]) => dd));
              if (real.length > 1 || d > 0.3) if (!worst || d > worst.d) worst = { t, d, n: real.length };
            });
            if (worst) (window.rakkebSwept ||= []).push({ id, where, m, h, ...worst, endIn, endMax: endD.length ? Math.max(...endD) : null }); // dev: how close the pair ends
          }));
        } finally {
          all.forEach((t) => t.totalTime(0, true)); restore(snap); b.root.updateMatrixWorld(true);
        }
        const nm = (o) => { let n = ""; for (let p = o; p && p !== b.root && !n; p = p.parent) n = p.name; return n || o.geometry.boundingBox.getSize(new THREE.Vector3()).toArray().map((v) => Math.round(v)).join("×"); };
        const mine = (window.rakkebSwept || []).filter((x) => x.id === id && x.where === where);
        const pairs = new Map(); mine.forEach((x) => { const key = `${nm(x.m)} through ${nm(x.h)}`; if (!pairs.has(key) || pairs.get(key).d < x.d) pairs.set(key, x); });
        if (pairs.size) out.push(`${id} ${where}: ${pairs.size === 1 ? "a moving part passes" : `${pairs.size} moving parts pass`} through another part (${[...pairs].slice(0, 3).map(([k, x]) => `${k} ${x.d.toFixed(1)} cm deep, ${x.n} points, at ${x.t.toFixed(2)} s`).join("; ")})`);
        chains.forEach((ch) => {
          const tl = ch.tilts; if (tl.length < 3) return;
          const flatAt = (x) => x.tilt < 10; // its length level (an angle profile has no flat side to read)
          if (!flatAt(tl[0]) || !flatAt(tl[tl.length - 1])) return;
          const worst = tl.reduce((w, x) => (x.tilt > w.tilt ? x : w), tl[0]);
          const th = tl[0].th;
          const rise = Math.max(0, ...ch.legs.map((lg) => (lg.ys.length ? Math.max(...lg.ys) - Math.max(lg.ys[0], lg.ys[lg.ys.length - 1]) - lg.lift - th - 5 : 0)));
          if (worst.tilt > 20 || rise > 0) { out.push(`${id} ${where}: a carried ${ch.part.name || ch.own.getSize(new THREE.Vector3()).toArray().map((v) => Math.round(v)).join("×")} part lies flat at both ends but ${worst.tilt > 20 ? `tips its length ${Math.round(worst.tilt)} degrees at ${worst.T.toFixed(2)} s` : `rises ${rise.toFixed(0)} cm more than its lift`} (tumbling: K.carry { flat: true } or carryPath waypoints)`); (window.rakkebTumble ||= []).push({ id, where, ch }); }
        });
        labHit.forEach((r, key) => { if (r.n >= 2) out.push(`${id} ${where}: the label ${key.split(" / ")[0] ? `"${key.split(" / ")[0]}"` : ""} covers the moving ${key.split(" / ")[1]} in ${r.n} frames from ${r.t.toFixed(2)} s (move the label off the tool's path)`); });
        const lone = [...ringMiss].filter(([, st]) => st.worst >= 2);
        if (lone.length) { out.push(`${id} ${where}: ${lone.length} task rings show with no part within their radius + 1 cm (${lone.slice(0, 3).map(([, st]) => `${(st.worst * SWEEP_DT).toFixed(2)} s from ${st.t.toFixed(2)} s`).join("; ")}; K.tasks { after } once the part is there)`); (window.rakkebLoneRing ||= []).push(...lone.map(([r, st]) => ({ id, where, r, ...st }))); }
        const lost = [...orphan.values()].filter((st) => (st.worst - 1) * SWEEP_DT > ORPHAN_S);
        if (lost.length) { out.push(`${id} ${where}: ${lost.length} labels show over no part (${lost.slice(0, 3).map((st) => `"${st.html}" ${((st.worst - 1) * SWEEP_DT).toFixed(2)} s from ${st.t.toFixed(2)} s, up to ${st.far.toFixed(0)} cm off`).join("; ")}; time the tag with after / until, or put it on: its part)`); (window.rakkebOrphan ||= []).push(...lost.map((st) => ({ id, where, ...st }))); }
        if (wrapBad * SWEEP_DT > WRAP_BOX_S) out.push(`${id} ${where}: as the loop restarts, moving parts play out of frame for ${(wrapBad * SWEEP_DT).toFixed(2)} s from ${wrapAt.toFixed(2)} s (${wrapWhat} over half off the stage while the camera glides back: start the loop's motion once the restart has landed, about 0.62 s)`);
        if (emptyWorst * SWEEP_DT > EMPTY_S) out.push(`${id} ${where}: a close-up holds on an empty stage for ${(emptyWorst * SWEEP_DT).toFixed(2)} s from ${emptyAt.toFixed(2)} s (no part in view: K.follow out to the work as it moves)`);
        const unseen = turnRecs.filter((r) => r.n >= 3 && r.hid > r.n / 2);
        (window.rakkebTurns ||= []).push(...turnRecs.map((r) => ({ id, where, ...r })));
        if (unseen.length) { out.push(`${id} ${where}: ${unseen.length} turns are out of sight for most of their time (${unseen.slice(0, 3).map((r) => `${r.o.name || (r.o.userData.nut ? "nut" : r.o.userData.fitting || (r.o.userData.fastener ? "screw" : "part"))} ${Math.round(100 * r.hid / r.n)}% hidden from ${r.at.toFixed(2)} s`).join("; ")}; K.follow from the side the work shows)`); (window.rakkebUnseen ||= []).push(...unseen.map((r) => ({ id, where, ...r }))); }
        const buried = [...ringBury.values()].filter((st) => st.inWorst * SWEEP_DT >= RING_IN_S || st.hidWorst * SWEEP_DT > RING_BURY_S);
        if (buried.length) { out.push(`${id} ${where}: ${buried.length} task rings are buried in their part (${buried.slice(0, 3).map((st) => (st.inWorst * SWEEP_DT >= RING_IN_S ? `inside a part for ${(st.inWorst * SWEEP_DT).toFixed(2)} s from ${st.at.toFixed(2)} s` : `${Math.round(100 * RING_HID)}%+ hidden from the camera for ${(st.hidWorst * SWEEP_DT).toFixed(2)} s from ${st.hAt.toFixed(2)} s`)).join("; ")}; put the ring on the face the camera sees)`); (window.rakkebRingBury ||= []).push(...buried.map((st) => ({ id, where, ...st }))); }
        const nmP = (o) => { let n = ""; for (let p = o; p && p !== b.root && !n; p = p.parent) n = p.name; return n || shownBoxInto(o, new THREE.Box3()).getSize(new THREE.Vector3()).toArray().map((v) => Math.round(v)).join("×"); };
        if (waitOff.size) (window.rakkebWaitOff ||= []).push(...[...waitOff].map(([o, w]) => ({ id, where, o, ...w, at: K.rootPoint(o, [0, 0, 0]).map((v) => +v.toFixed(1)) })));
        if (waitOff.size) out.push(`${id} ${where}: ${waitOff.size} waiting parts are cut by the step view's edge (${[...waitOff].slice(0, 3).map(([o, w]) => `${nmP(o)} ${w.why}, ${Math.round(100 * w.fr)}% off at ${w.T.toFixed(2)} s`).join("; ")}; aim the step view to take them in, or set them down nearer the work)`);
        const lostCarry = chains.filter((ch) => ch.once && ch.n >= 3 && ch.off > ch.n * CARRY_OFF);
        if (lostCarry.length) { out.push(`${id} ${where}: ${lostCarry.length} carries play out of view (${lostCarry.slice(0, 3).map((ch) => `${nmP(ch.part)} ${Math.round(100 * ch.off / ch.n)}% of its carry from ${ch.at.toFixed(2)} s`).join("; ")}; open wide on the part and K.follow in as it lands)`); (window.rakkebCarryOff ||= []).push(...lostCarry.map((ch) => ({ id, where, ...ch }))); }
        const unnamed = [...tagSeen.values()].filter((st) => st.n >= TAG_MIN_N && st.hid > st.n * TAG_HID);
        if (unnamed.length) { out.push(`${id} ${where}: ${unnamed.length} tags name what the camera can't see for most of the time they show (${unnamed.slice(0, 3).map((st) => `"${st.txt}" ${Math.round(100 * st.hid / st.n)}% hidden from ${st.at.toFixed(2)} s`).join("; ")}; hide it with away while the camera is elsewhere, or set it where the camera sees its part)`); (window.rakkebTagHid ||= []).push(...unnamed.map((st) => ({ id, where, ...st }))); }
        const upFeet = [...footSt.values()].filter((st) => st.worst >= 4);
        if (upFeet.length) out.push(`${id} ${where}: ${upFeet.length} feet lift off the floor while the product stands still (up to ${Math.max(...upFeet.map((st) => st.max)).toFixed(2)} cm for ${(Math.max(...upFeet.map((st) => st.worst)) * SWEEP_DT).toFixed(2)} s from ${upFeet[0].t.toFixed(2)} s; turn the foot in place, its pad on the floor)`);
        (window.rakkebSweepMs ||= {})[`${id} ${where}`] = Math.round(performance.now() - t0);
      };
      /**
       * r14 (A3): the loop wrap over everything that shows, in the whole scene: parts, fittings, tools, the fingertip,
       * task rings, the spin arrow, and the labels' anchors and visibility. Each looping timeline is played forward from
       * mark to mark with callbacks on, as the page plays it (tools attach in callbacks), through two passes; at N
       * in-pass times (skipping 0) each object's visibility and box centre in pass 2 must match pass 1. A difference in
       * 2 or more frames running (a jump over 1 cm, or showing in one pass only) is flagged: the A3 check above starts
       * pass 2 just after the wrap, so it missed TERTIAL's and MULIG's fingertip, back from the 2nd pass until its call.
       */
      const wrapAll = (where, all, snap) => {
        // read by walking the scene each time: a tool or the fingertip is in it only while attached
        const t0 = performance.now(), scene = b.root.parent || b.root, objs = [], idx = new Map(), bx = new THREE.Box3();
        const read = () => {
          scene.updateMatrixWorld(true); K.syncHoles(); scene.updateMatrixWorld(true);
          const m = [];
          scene.traverse((o) => {
            if (!o.isMesh || o.material.isShadowMaterial || !shown(o)) return;
            if (!idx.has(o)) { idx.set(o, objs.length); objs.push(o); }
            if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
            m[idx.get(o)] = bx.copy(o.geometry.boundingBox).applyMatrix4(o.matrixWorld).getCenter(new THREE.Vector3());
          });
          return { m, l: K.labelAnchors().map((l) => (l.on ? l.at : null)) };
        };
        const what = (m) => { for (let p = m; p; p = p.parent) { if (p.userData.tool) return p.userData.tool === "hand" ? "the fingertip" : `the ${p.userData.tool} tool`; if (p.material === K.M.ring || p.material === K.M.ringOk) return "a task ring"; } let n = ""; for (let p = m; p && p !== b.root && !n; p = p.parent) n = p.name; return n || `a ${m.geometry.boundingBox ? m.geometry.boundingBox.getSize(new THREE.Vector3()).toArray().map((v) => Math.round(v)).join("×") : m.geometry.type} ${m.parent === scene ? "scene object" : "part"}`; };
        const bad = new Map();
        try {
          all.filter((t) => t.repeat && t.repeat() !== 0 && t.duration() > 0.2).forEach((t) => {
            const dur = t.duration(), P = dur + t.repeatDelay(), N = Math.min(40, Math.max(8, Math.ceil(dur / 0.1)));
            const ins = Array.from({ length: N - 1 }, (_, k) => ((k + 1) * dur) / N), marks = new Map();
            ins.forEach((x, k) => { marks.set(+x.toFixed(4), [1, k]); marks.set(+(P + x).toFixed(4), [2, k]); });
            // only the marks: a jump fires every callback it crosses (suppressEvents false), so tools still attach (perf: the
            // 0.05 s frames in between took about half of the sweep's time)
            const times = new Set(marks.keys());
            const p1 = [], p2 = [];
            restore(snap); t.totalTime(0, true);
            [...times].sort((x, y) => x - y).forEach((x) => { t.totalTime(x, false); const mk = marks.get(x); if (mk) (mk[0] === 1 ? p1 : p2)[mk[1]] = read(); });
            const run = new Map();
            for (let k = 0; k < ins.length; k++) {
              const A = p1[k], Z = p2[k]; if (!A || !Z) continue;
              const diff = (key, i, x, y) => { const off = !x !== !y || (x && y && x.distanceTo(y) > 1); const r = (run.get(key) || 0); run.set(key, off ? r + 1 : 0); if (off && r + 1 >= 2 && !bad.has(key)) bad.set(key, { i, t: ins[k], kind: !x !== !y ? (x ? "hidden" : "shown") : `${x.distanceTo(y).toFixed(1)} cm off` }); };
              for (let i = 0; i < objs.length; i++) diff(`m${i}`, i, A.m[i] || null, Z.m[i] || null);
              A.l.forEach((x, i) => diff(`l${i}`, i, x, Z.l[i]));
            }
          });
        } finally { all.filter((t) => t.repeat && t.repeat() !== 0).forEach((t) => t.totalTime(0, true)); restore(snap); b.root.updateMatrixWorld(true); }
        if (bad.size) {
          const names = [...new Set([...bad].map(([key, x]) => `${key[0] === "l" ? `label ${x.i + 1}` : what(objs[x.i])} ${x.kind} at ${x.t.toFixed(2)} s`))];
          out.push(`${id} ${where}: on the loop's 2nd pass ${bad.size} things differ from the 1st (${names.slice(0, 3).join("; ")}; hide or set them at 0.001, as K.fingertip(tl))`);
          (window.rakkebWrapAll ||= []).push({ id, where, bad: [...bad].map(([key, x]) => ({ key, ...x, o: key[0] === "m" ? objs[x.i] : null })) });
        }
        (window.rakkebSweepMs ||= {})[`${id} ${where} wrap`] = Math.round(performance.now() - t0);
      };
      const st = fresh(id);
      /**
       * Shows task step s as the app does once tasks 1..k are ticked (or with `k` as the ticked array itself, for tasks
       * ticked out of order); returns its top-level timelines.
       */
      const playTask = (s, k) => {
        gsap.globalTimeline.clear(); K.parkTools(); b.reset(); K.setLabels([]); K.stepTools = PRODUCTS[id].steps[s].tools || [];
        b.root.traverse((o) => { delete o.userData.driven; delete o.userData.drivenAll; delete o.userData.handDriven; delete o.userData.tightened; delete o.userData.taps; delete o.userData.unseen; });
        const stK = fresh(id); stK.tasks[s] = Array.isArray(k) ? k.slice() : stK.tasks[s].map((_, i) => i < k);
        b.steps[s]({ st: stK, lang: "en" }); K.fitStepSun(); // as showStep (r8)
        return gsap.globalTimeline.getChildren(false, true, true);
      };
      // reset() must put back every transform a step changes: the home pose is the scene after the first reset, and any
      // part reset() leaves elsewhere after a step shows up there in the next one (v99: MARIUS's spacers kept step 1's
      // floor layout and floated beside the stool in step 5). Tools are parked by the engine, not by reset()
      gsap.globalTimeline.clear(); K.parkTools(); b.reset();
      /**
       * Root-space centres of the shown meshes (tools and the fingertip left out), keyed by mesh: the oriented box centre,
       * so a turned part reads where it is. `aside` marks a mesh under a part set down on purpose (`userData.aside`).
       */
      const centres = () => {
        b.root.updateMatrixWorld(true); const m = new Map(), inv = new THREE.Matrix4().copy(b.root.matrixWorld).invert();
        b.root.traverse((o) => {
          if (!o.isMesh || !shown(o) || o.material.isMeshBasicMaterial || o.material.isShadowMaterial || o.material === K.M.hole) return;
          let aside = false; for (let p = o; p && p !== b.root; p = p.parent) { if (p.userData.tool) return; if (p.userData.aside) aside = true; }
          if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
          const toRoot = new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld);
          m.set(o, { c: o.geometry.boundingBox.getCenter(new THREE.Vector3()).applyMatrix4(toRoot), box: o.geometry.boundingBox.clone().applyMatrix4(toRoot), aside });
        });
        return m;
      };
      /** Meshes that moved more than `tol` cm between two `centres()` maps (shown in both), minus `skip(mesh)`. */
      const movedBy = (a, z, tol, skip = () => false) => { const r = []; a.forEach((A, o) => { const Z = z.get(o); if (!Z || A.aside || Z.aside || skip(o)) return; const d = A.c.distanceTo(Z.c); if (d > tol) r.push([o, d]); }); return r; };
      const nameOf = (o) => { let n = ""; for (let p = o; p && p !== b.root && !n; p = p.parent) n = p.name; if (!o.geometry.boundingBox) o.geometry.computeBoundingBox(); return n || o.geometry.boundingBox.getSize(new THREE.Vector3()).toArray().map((v) => Math.round(v)).join("×"); };
      /**
       * Start-delay snap (round 7): the screen while a step's timelines wait out their delays must be the pose they start
       * from. A pose set only by `tl.set(..., 0)` shows reset()'s pose through the delay, then snaps (9 cases in round 7).
       * Each top-level timeline is put just past its own time 0 (callbacks on) and compared with the built scene. Parts a
       * `tl.set(visible: true)` brings in are hidden before, so they aren't compared. Restores the built scene.
       */
      const snapCheck = (where, snap) => {
        const pre = centres(), hit = new Map();
        gsap.globalTimeline.getChildren(false, true, true).forEach((t) => {
          restore(snap); t.progress(0, true); t.time(1e-4, false);
          movedBy(pre, centres(), 0.5).forEach(([o, d]) => hit.set(o, Math.max(hit.get(o) || 0, d)));
          t.progress(0, true);
        });
        restore(snap); b.root.updateMatrixWorld(true);
        if (hit.size) out.push(`${id} ${where}: ${hit.size} parts snap up to ${Math.max(...hit.values()).toFixed(1)} cm when the timeline starts (${[...new Set([...hit.keys()].map(nameOf))].slice(0, 3).join(", ")}; set the start pose at build, not only in tl.set)`);
      };
      // carry-over (v126): a fitting seated by the end of step s (all its tasks ticked) is still shown in step s + 1. A
      // screw that vanishes for a step reads as removed (KALLAX step 3 hid step 2's two corner screws, review v125).
      // Fittings only: big parts are posed and hidden by design (layouts, wall steps)
      try {
        const nS = PRODUCTS[id].steps.length, isFit = (o) => o.userData.fastener || o.userData.fitting || o.userData.nut;
        // dowels end up buried in the wood, so hiding them later is fine
        const seatedFits = () => { const set = new Set(); b.root.traverse((o) => { if (!isFit(o) || !shown(o) || !o.userData.home || o.userData.wall || o.userData.fitting === "dowel") return; const h = o.userData.home; if (Math.hypot(o.position.x - h[0], o.position.y - h[1], o.position.z - h[2]) < 0.2 + (o.userData.proud || 0)) set.add(o); }); return set; }; // a stopShort screw stands proud by design (round 6)
        /** Builds step s with k tasks ticked and plays it to its end (`built`: stop as built, before any time passes). */
        const endOf = (s, k, built = false) => {
          let tls;
          if (PRODUCTS[id].steps[s].tasks) tls = playTask(s, k);
          else { gsap.globalTimeline.clear(); K.parkTools(); b.reset(); K.setLabels([]); K.stepTools = PRODUCTS[id].steps[s].tools || []; b.steps[s]({ st: fresh(id), lang: "en" }); tls = gsap.globalTimeline.getChildren(false, true, true); }
          if (built) { b.root.updateMatrixWorld(true); return; }
          tls.forEach((t) => t.progress(1, false)); b.root.updateMatrixWorld(true);
        };
        for (let s = 1; s + 1 < nS; s++) {
          const nT = PRODUCTS[id].steps[s].tasks || 0;
          endOf(s, nT); const before = seatedFits();
          // a floor item left hovering: rotated parents once fooled restOnFloor and the MULIG feet floated 1.4 cm (round 5)
          if (b.spot[1] <= 1) {
            let low = Infinity, onWall = false; const v = new THREE.Vector3(), base = b.root.getWorldPosition(new THREE.Vector3()).y;
            b.root.traverse((m) => { if (m.userData.wall && shown(m)) onWall = true; });
            b.root.traverse((m) => {
              if (!m.isMesh || !shown(m)) return;
              for (let q = m; q && q !== b.root; q = q.parent) if (q.userData.tool) return;
              const pos = m.geometry.attributes.position;
              for (let k = 0; k < pos.count; k++) low = Math.min(low, v.fromBufferAttribute(pos, k).applyMatrix4(m.matrixWorld).y - base);
            });
            if (!onWall && low > 0.5 && low < Infinity) out.push(`${id} step ${s + 1}: the model hovers ${low.toFixed(1)} cm above the floor at the end of the step`);
          }
          // step transitions (round 7): step s + 1, as built and before any timeline time passes, starts where step s ended.
          // Exempt: parts set aside, groups the next step turns over (K.turnOver / turnChain carry data.turnOver), and step
          // 1 to 2 (the loop starts at s = 1): the parts layout hands off to the build
          const endPose = centres();
          endOf(s + 1, 0, true);
          {
            const turned = new Set(); gsap.globalTimeline.getChildren(true, true, false).forEach((t) => { if (t.data && t.data.turnOver) turned.add(t.data.turnOver); });
            const inTurned = (o) => { for (let p = o; p; p = p.parent) if (turned.has(p)) return true; return false; };
            const startPose = centres(), jumps = movedBy(endPose, startPose, 2, inTurned);
            // the turned groups themselves (round 7 review): the exemption above hid a turned group teleporting between the
            // steps. K.turnOver starts from the pose its caller sets, so that start must be where the last step left the
            // group: the x/z centre of the union box of its meshes shown in both poses may move at most 2 cm. Box centres
            // only, so a group spun in place between the steps is not seen
            turned.forEach((g) => {
              const e = new THREE.Box3(), z = new THREE.Box3();
              startPose.forEach((Z, o) => { const A = endPose.get(o); if (!A) return; for (let p = o; p; p = p.parent) if (p === g) { e.union(A.box); z.union(Z.box); return; } });
              if (e.isEmpty()) return;
              const ce = e.getCenter(new THREE.Vector3()), cz = z.getCenter(new THREE.Vector3()), d = Math.hypot(ce.x - cz.x, ce.z - cz.z);
              if (d > 2) out.push(`${id} step ${s + 1} to ${s + 2}: a part turned over in step ${s + 2} jumps ${d.toFixed(1)} cm across the floor between the steps (${g.name || nameOf([...startPose.keys()].find((o) => { for (let p = o; p; p = p.parent) if (p === g) return true; return false; }))}; start the turn where the last step left it)`);
            });
            // r13: part jumps are A1's business below (it also sees parts shown later by tl.set, and the tasks); this kept
            // the built-pose list only for the turned groups above
            void jumps;
          }
          gsap.globalTimeline.getChildren(false, true, true).forEach((t) => t.progress(1, false)); b.root.updateMatrixWorld(true);
          let gone = 0; const why = {}; before.forEach((o) => { if (shown(o)) return; for (let up = o; up; up = up.parent) if (up.userData.aside) return; gone++; let hid = o; while (hid && hid.visible) hid = hid.parent; const k = (o.userData.fitting || (o.userData.nut ? 'nut' : 'screw')) + (hid === o ? '' : '@' + (hid && (hid.name || hid.type))); why[k] = (why[k] || 0) + 1; }); if (window.rakkebCarryWhy && gone) console.log('carry', id, s + 2, JSON.stringify(why));
          if (gone) out.push(`${id} step ${s + 2}: ${gone} fittings seated in step ${s + 1} are not shown (each step keeps what earlier steps fitted)`);
        }
      } catch (err) { out.push(`${id}: carry-over check threw ${err.message}`); }
      /**
       * A1 (r13): continuity between steps and between tasks. The screens follow each other as step 1, step 2 (task 1,
       * then task 2 once task 1 is ticked, ..., then all ticked), step 3... For each pair, a part's pose at the end of the
       * first (its loop's pass played out) must be its first shown pose in the next: as built, or, for a part hidden then
       * and shown later by a tl.set, where it first shows (played forward in 0.1 s frames, callbacks on). Flags moves over
       * 2 cm or turns over 10 degrees (oriented box centre and orientation, root space), and a part shown at the end of one
       * screen, hidden at the start of the next and shown later ("waiting part pops": RAST's drawer kits, KNARREVIK's
       * legs). Step 1 to 2 jumps are waived (the parts layout cuts to step 2 as the manual's parts page does); its pops and returns count. Small
       * fittings (screws, dowels, cams, plugs, nuts, bolts) and tools are left out, and parts set aside; a part a step
       * keeps hidden on purpose names why in `userData.waitHidden` (TERTIAL step 2).
       */
      try {
        const P = PRODUCTS[id], nS = P.steps.length, states = [];
        for (let s = 0; s < nS; s++) { const n = P.steps[s].tasks || 0; if (!n) states.push([s, null]); else for (let k = 0; k <= n; k++) states.push([s, k]); }
        const nameS = ([s, k]) => (k === null ? `step ${s + 1}` : k === P.steps[s].tasks ? `step ${s + 1} done` : `step ${s + 1} task ${k + 1}`);
        const build = ([s, k]) => {
          if (k !== null) return playTask(s, k);
          gsap.globalTimeline.clear(); K.parkTools(); b.reset(); K.setLabels([]); K.stepTools = P.steps[s].tools || [];
          b.root.parent?.traverse((o) => { if (o.isMesh && (o.material === K.M.ring || o.material === K.M.ringOk)) o.visible = false; });
          b.steps[s]({ st: fresh(id), lang: "en" }); K.fitStepSun();
          return gsap.globalTimeline.getChildren(false, true, true);
        };
        const exempt = (m) => { for (let p = m; p && p !== b.root; p = p.parent) { const u = p.userData; if (u.tool || u.fastener || u.fitting || u.nut || u.screwLike || u.bolt || u.aside || u.waitHidden) return true; } return false; };
        const parts = []; b.root.traverse((m) => { if (m.isMesh && !m.material.isMeshBasicMaterial && !m.material.isShadowMaterial && m.material !== K.M.hole) parts.push(m); });
        const rq = new THREE.Quaternion(), bx = new THREE.Box3();
        /** Root-space oriented-box centre and orientation of each shown, judged mesh. */
        const read = () => {
          b.root.updateMatrixWorld(true); const m = new Map(), inv = new THREE.Matrix4().copy(b.root.matrixWorld).invert(); b.root.getWorldQuaternion(rq); const irq = rq.clone().invert();
          parts.forEach((o) => {
            if (!shown(o) || exempt(o)) return;
            if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
            m.set(o, { c: bx.copy(o.geometry.boundingBox).getCenter(new THREE.Vector3()).applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld)), q: irq.clone().multiply(o.getWorldQuaternion(new THREE.Quaternion())) });
          });
          return m;
        };
        /**
         * Degrees between two orientations of mesh o, minus a spin about an axis its box is symmetric about (a square or
         * round section: LACK coffee's leg threaded onto its stud looks the same at every half turn)
         */
        const spin = (o, qa, qb) => {
          const dq = qa.clone().invert().multiply(qb), ang = (2 * Math.acos(Math.min(1, Math.abs(dq.w))) * 180) / Math.PI;
          if (ang <= 10) return ang;
          const ax = new THREE.Vector3(dq.x, dq.y, dq.z).normalize(), sz = o.geometry.boundingBox.getSize(new THREE.Vector3()).toArray();
          for (let k = 0; k < 3; k++) {
            const e = [0, 0, 0]; e[k] = 1; if (Math.abs(ax.dot(new THREE.Vector3(...e))) < Math.cos((10 * Math.PI) / 180)) continue;
            const [u, v] = sz.filter((_, j) => j !== k); if (Math.abs(u - v) <= 0.1 * Math.max(u, v)) return 0;
          }
          return ang;
        };
        let prevEnd = null, prevSeen = null, prevWait = new Set(); const lastSeen = new Map();
        // parts the last screen set aside or kept hidden on purpose (`aside`, `waitHidden`), read as built: they may come back
        const waived = (o, wait) => { for (let p = o; p && p !== b.root; p = p.parent) if (wait.has(p)) return true; return false; }; // a part's pose at the end of the last screen that showed it
        states.forEach((S, i) => {
          const all = build(S), built = read(), first = new Map(built), when = new Map();
          const wait = new Set(); b.root.traverse((o) => { if (o.userData.aside || o.userData.waitHidden) wait.add(o); });
          // played forward on one shared clock, delays included, through each timeline's first pass
          const span = Math.min(40, Math.max(0, ...all.map((t) => t.delay() + t.duration())));
          for (let x = 0.1; x <= span + 0.05; x += 0.1) {
            all.forEach((t) => { const l = x - t.delay(); if (l > 0) t.totalTime(Math.min(l, t.duration()), false); });
            read().forEach((v, o) => { if (!first.has(o)) { first.set(o, v); when.set(o, x); } });
          }
          all.forEach((t) => t.totalTime(t.duration(), false)); // the pass played out: the screen the next one follows
          const end = read();
          if (prevEnd) {
            const jumps = [], pops = [];
            prevEnd.forEach((A, o) => {
              const Z = first.get(o); if (!Z) return;
              // fittings-sized parts (caps, feet, up to 5 cm) appear at the work as screws do, so they don't count as pops
              const small = () => Math.max(...o.geometry.boundingBox.getSize(new THREE.Vector3()).multiply(o.getWorldScale(new THREE.Vector3())).toArray()) <= 5;
              if (!built.has(o) && when.get(o) > 0.15 && !waived(o, wait) && !small()) pops.push(o);
              const d = A.c.distanceTo(Z.c), a = spin(o, A.q, Z.q);
              if (d > 2 || a > 10) jumps.push([o, d, a]);
            });
            // and a part away for a whole screen or more that comes back: it vanished in between (RAST step 3's rails)
            const away = []; first.forEach((Z, o) => { if (!prevSeen.has(o) && lastSeen.has(o) && !waived(o, prevWait)) away.push(o); });
            const names = (list) => [...new Set(list.map(nameOf))].slice(0, 3).join(", "), from = nameS(states[i - 1]), to = nameS(S);
            if (away.length) out.push(`${id} ${from} to ${to}: ${away.length} parts shown earlier come back after a screen without them (${names(away)}; let them wait in view, or name why in userData.waitHidden)`);
            // the parts layout (step 1) cuts to step 2 as the paper manual cuts from its parts page: its parts may
            // jump into place (carrying 20+ parts would bury step 2's first action); pops and returns still count
            if (jumps.length && states[i - 1][0] === 0 && S[0] === 1) jumps.length = 0;
            if (jumps.length) out.push(`${id} ${from} to ${to}: ${jumps.length} parts jump up to ${Math.max(...jumps.map(([, d]) => d)).toFixed(1)} cm / ${Math.round(Math.max(...jumps.map(([, , a]) => a)))} degrees (${names(jumps.map(([o]) => o))}; carry them, K.fromFloor)`);
            if (pops.length) out.push(`${id} ${from} to ${to}: ${pops.length} waiting parts vanish and show again later (${names(pops)}; leave them where they wait and carry them in)`);
            (window.rakkebJumps ||= []).push(...jumps.map(([o, d, a]) => ({ id, from, to, part: o, d: +d.toFixed(1), a: Math.round(a) })), ...pops.map((o) => ({ id, from, to, part: o, pop: true })));
          }
          prevWait = wait; prevEnd = end; prevSeen = new Set([...first.keys(), ...end.keys()]); if (S[0] > 0) { first.forEach((v, o) => lastSeen.set(o, v)); end.forEach((v, o) => lastSeen.set(o, v)); } // the parts layout's handoff is the jump rule's
        });
      } catch (err) { out.push(`${id}: continuity check threw ${err.message}`); }
      gsap.globalTimeline.clear(); K.parkTools(); b.reset(); K.setLabels([]); // label anchors home too, as a step starts (r11)
      const home = snapshot(), leaked = new Set();
      const inToolTree = (o) => { for (let p = o; p && p !== b.root; p = p.parent) if (p.userData.tool) return true; return false; };
      /** The screw, nut and cam turns the timelines now on the stage play, for toolCheck (read before any seek drops them). */
      const collectTurns = () => {
        const rot = new Map(), turns = [];
        // a screw turns itself, or through a wrapper group whose child is the K.screw (KVISTBRO)
        b.root.traverse((o) => { if (o.userData.fastener || o.userData.nut) { rot.set(o.rotation, o); if (o.parent && o.parent !== b.root && o.parent.children.length === 1) rot.set(o.parent.rotation, o); } });
        gsap.globalTimeline.getChildren(true, true, false).forEach((t) => (t.targets() || []).forEach((x) => { if (rot.has(x) && t.duration() > 0.2 && !(rot.get(x).userData.driven && rot.get(x).userData.driven.by === "hand")) turns.push({ t, o: rot.get(x) }, { t, o: rot.get(x), frac: 0.9 }); }));
        // K.driveIn slides screws in and turns only the tool: check them mid-way in
        // cam locks too (K.lockCams): the step's tool must be on each one as it turns
        // by hand (`by: "hand"`: driveIn with no tool, K.handTurn) takes no tool, so it isn't sampled here (pressCheck has it);
        // a K.tighten pass is (`tightened`), also when the same timeline drove the screw in with a tool first
        b.root.traverse((o) => {
          if (!o.userData.fastener && o.userData.fitting !== "cam") return;
          const es = [o.userData.driven, o.userData.tightened].filter((e, i, all) => e && e.mid !== undefined && e.by !== "hand" && all.indexOf(e) === i);
          es.forEach((e) => turns.push({ t: e.tl, o, at: e.mid }, { t: e.tl, o, at: e.t - 0.02 }));
        });
        return turns;
      };
      /** Position and rotation tweens now on the stage, for threadCheck (K.dropIn layouts and quick sets left out). */
      const collectMoves = () => gsap.globalTimeline.getChildren(true, true, false).filter((t) => t.data !== "dropIn" && t.duration() > 0.2);
      /** Position tweens now on the stage, for slideCheck (K.dropIn layouts and quick sets left out). */
      const collectSlides = () => gsap.globalTimeline.getChildren(true, true, false).filter((t) => t.data !== "dropIn" && t.duration() > 0.2 && (t.targets() || []).some((x) => x && x.isVector3));
      /** Screws a hand-made tween slides in, on a step that lists a turning tool (reported by the hand-slid check, not slideCheck). */
      const collectHandSlid = (s) => {
        const tgt = new Set(); gsap.globalTimeline.getChildren(true, true, false).forEach((t) => t.data !== "dropIn" && (t.targets() || []).forEach((x) => tgt.add(x)));
        const turnsTool = (PRODUCTS[id].steps[s].tools || []).some((k) => TURNING.has(toolKind(k)));
        const set = new Set(); if (turnsTool) b.root.traverse((o) => { if (o.userData.fastener && !o.userData.driven && !o.userData.unseen && tgt.has(o.position)) set.add(o); });
        return set;
      };
      /**
       * Layout overlap (r10, A1): in step 1's parts layout, two laid-out pieces must lie apart. Screws turned to lie on
       * their side were stepped along their own axis by less than their length, so each head sat in the shank before it
       * (DALFRED, MULIG, BEKVÄM step stool). A unit is a fitting (screw, dowel, nut...) or a demo piece / box part; one of
       * each pair is hardware (≤ 12 cm). A laid-out key or spanner is a unit too; seated fittings (at their home) are left
       * out. World boxes first, then
       * each mesh pair's oriented-box depth (a low-fill mesh by its vertices), flagged past 0.2 cm.
       */
      const layoutOverlap = (where) => {
        const pieceSet = new Set([...K.demoPieces(b).map(([o]) => o), ...(b.boxParts || []).flat(3)].filter((o) => o && o.isObject3D));
        const isFit = (o) => o.userData.fastener || o.userData.fitting || o.userData.screwLike || o.userData.nut;
        const unitOf = (m) => {
          let fit = null, piece = null, tool = null, top = m;
          for (let p = m; p && p !== b.root; p = p.parent) { if (p.userData.tool) tool = p; if (isFit(p)) fit = p; if (!piece && pieceSet.has(p)) piece = p; top = p; }
          return tool || fit || piece || top; // a laid-out key or spanner is a unit too (one riding on its nut is inside it: skipped)
        };
        const seated = (u) => { const h = u.userData.home; return isFit(u) && h && Math.hypot(u.position.x - h[0], u.position.y - h[1], u.position.z - h[2]) < 0.2; };
        const units = new Map();
        b.root.traverse((m) => {
          if (!m.isMesh || !shown(m) || m.material === K.M.hole || m.material.isMeshBasicMaterial || m.material.isShadowMaterial || m.userData.mark) return;
          const u = unitOf(m); if (!u || seated(u)) return;
          if (!m.geometry.boundingBox) m.geometry.computeBoundingBox();
          if (!units.has(u)) units.set(u, { ms: [], box: new THREE.Box3() });
          const e = units.get(u); e.ms.push(m); e.box.expandByObject(m);
        });
        const list = [...units].map(([u, e]) => ({ u, ...e, small: Math.max(...e.box.getSize(new THREE.Vector3()).toArray()) <= 12 }));
        const within = (o, a) => { for (let p = o; p; p = p.parent) if (p === a) return true; return false; };
        const hits = [];
        const pairD = (m, n) => { const fm = filled(m.geometry), fn = filled(n.geometry); if (fm && fn) return depth(obb(m), obb(n)); if (fm) return reach(n, obb(m)); if (fn) return reach(m, obb(n)); return 0; };
        for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) {
          const A = list[i], B = list[j];
          if (!(A.small || B.small) || !A.box.intersectsBox(B.box) || within(A.u, B.u) || within(B.u, A.u)) continue;
          let d = 0; A.ms.forEach((m) => B.ms.forEach((n) => { const wm = new THREE.Box3().setFromObject(m), wn = new THREE.Box3().setFromObject(n); if (wm.intersectsBox(wn)) d = Math.max(d, pairD(m, n)); }));
          if (d > 0.2) hits.push([A.u, B.u, d]);
        }
        window.rakkebLayout.push(...hits.map(([a, c, d]) => ({ id, a, b: c, d: +d.toFixed(2) })));
        if (!hits.length) return;
        const nm = (o) => o.name || (o.userData.tool ? String(o.userData.tool) + " tool" : null) || (isFit(o) ? (o.userData.fitting || (o.userData.nut ? "nut" : "screw")) : new THREE.Box3().setFromObject(o).getSize(new THREE.Vector3()).toArray().map((v) => Math.round(v)).join("×"));
        out.push(`${id} ${where}: ${hits.length} laid-out parts overlap, up to ${Math.max(...hits.map((h) => h[2])).toFixed(1)} cm (${[...new Set(hits.map(([a, c]) => `${nm(a)} in ${nm(c)}`))].slice(0, 3).join("; ")}; space them apart, across their axis)`);
      };
      /**
       * Label far from its parts (r10, A2): a showing label whose anchor is more than 6 cm (world) from every shown
       * mesh, allowing for the tag standing up to 12 cm over it. MARIUS step 1's labels named spots the parts had left. Distance per mesh in its own frame (the anchor
       * clamped to its geometry box): a world box of splayed frames lying flat is mostly air. A low-fill mesh (a tube
       * frame) by its nearest vertex. Rings, holes, shadows and decor don't count. Part labels only: a tag that starts with a
       * count or a number ("4x 109566", "2"); prose callouts ("Wall screws not included") are not about one part.
       * `{ loose: true }` exempts a part label set beside the work on purpose, clear of the tool's path (HYLLIS, RAST and
       * DALFRED working steps); a parts layout's labels stay on their parts.
       */
      /**
       * Every box group in step 1 (r11, A1): at the end of step 1, each non-null `boxParts` row has at least one shown mesh,
       * and the step names at least as many groups with count labels ("4x", "1x 100092") as there are non-null rows.
       * VITTSJÖ and HYLLIS hid all their fittings in step 1, and KALLAX's last label sat behind a mid-line `//` comment.
       * Labels are counted in the step's list, shown or not (`after` and `until` only time them).
       */
      const boxGroups = (where) => {
        const rows = (b.boxParts || []).filter((r) => r !== null && r !== undefined);
        const names = (PRODUCTS[id].box && PRODUCTS[id].box.en) || [];
        const missing = [];
        // a box list with no matching boxParts would pass with zero rows (r11 review)
        if (names.length && (b.boxParts || []).length !== names.length) out.push(`${id} ${where}: boxParts has ${(b.boxParts || []).length} rows for ${names.length} box groups (one row per group, null for none)`);
        (b.boxParts || []).forEach((r, i) => {
          if (r === null || r === undefined) return;
          let seen = false;
          [r].flat(3).forEach((o) => { if (seen || !o || !o.isObject3D) return; o.traverse((m) => { if (!seen && m.isMesh && shown(m) && m.material !== K.M.hole) seen = true; }); });
          if (!seen) missing.push(names[i] ? `${names[i][0]} ${names[i][1]}` : `row ${i + 1}`);
        });
        if (missing.length) out.push(`${id} ${where}: ${missing.length} box groups show no part: ${missing.slice(0, 5).join(", ")}${missing.length > 5 ? "…" : ""} (lay out every part the parts page draws)`);
        // r15 (A2): a null row was exempt, so a tool the box lists went undrawn (KNARREVIK's and RAST's Allen keys, RAST's
        // extension, LACK coffee's jig). A tool row maps its laid-out model, or names why it isn't drawn in `notDrawn`
        // r16 (A3): every row, parts as well as tools: a part row mapped to null left its parts unclickable and unchecked
        const undrawn = [], partsUndrawn = []; const nd = b.notDrawn || {};
        names.forEach((n, i) => {
          if ((b.boxParts || [])[i]) return;
          // a sentence, not a placeholder: the reason is what a reviewer reads instead of the model
          if (typeof nd[i] === "string" && nd[i].trim().length >= 12) return;
          (TOOL_ROW.test(n[1] || "") ? undrawn : partsUndrawn).push(`${n[0]} ${n[1]}${n[2] ? " " + n[2] : ""}`);
        });
        if (undrawn.length) out.push(`${id} ${where}: ${undrawn.length} tools in the box have no model: ${undrawn.join(", ")} (lay each out in step 1 and map its boxParts row, or give notDrawn { row: "reason" })`);
        if (partsUndrawn.length) out.push(`${id} ${where}: ${partsUndrawn.length} part rows in the box map no model: ${partsUndrawn.join(", ")} (map the step 1 model, step1Only if only step 1 shows it, or notDrawn { row: "reason" })`);
        const counted = K.labelAnchors().filter((l) => /^\d/.test(l.html.replace(/<[^>]+>/g, "").trim())).length;
        if (counted < rows.length) out.push(`${id} ${where}: ${counted} count labels for ${rows.length} box groups (label each group on a part)`);
      };
      /**
       * r16 (A2, A3): step 1 seen as the parts page. At step 1's end, through its camera:
       *  - every model a boxParts row maps is partly in view: its centre or one of its box corners (2% in: a board under
       *    another in a pile shows its edges) clear of the
       *    other shown parts (NISSAFORS's key lay behind the tray rim), and no corner of its meshes' boxes off the frame
       *    (TERTIAL's lamp head cut on the phone stage);
       *  - no box group mostly under the count tags: the share of its parts' screen boxes the shown tags cover, at most
       *    TAG_COVER (RAST's hardware rows, LACK coffee's 109041, MARIUS's nut and spanner, GLADOM's screws and key were
       *    hidden by their own tags). Set such a tag beside its part (`side`). Desktop and the 390 × 844 phone frame alike.
       */
      const TAG_COVER = 0.75, PAIR_FAR = 1.5, PAIR_SLACK = 2;
      const s1Ray = new THREE.Raycaster(), s1F = new THREE.Vector3(), s1O = new THREE.Vector3(), s1P = new THREE.Vector3(), s1B = new THREE.Box3(), s1M = new THREE.Box3(), s1I = new THREE.Matrix4(), s1R = new THREE.Matrix4();
      const step1View = (where) => {
        const cv = document.getElementById("canvas-box"), W = cv ? cv.clientWidth : 0, H = cv ? cv.clientHeight : 0;
        if (!W || !H) { out.push(`${id} ${where}: step 1 view check skipped (canvas has no size)`); return; }
        const view = K.devCamera(); b.root.updateMatrixWorld(true);
        const decorSet = new Set(); (b.decor || []).forEach((d) => d.traverse((x) => decorSet.add(x)));
        const solids = []; b.root.traverse((m) => { if (m.isMesh && shown(m) && !decorSet.has(m) && !m.material.isMeshBasicMaterial && !m.material.isShadowMaterial && m.material !== K.M.hole && m.material !== K.M.ring && m.material !== K.M.ringOk) solids.push(m); });
        const within = (m, o) => { for (let q = m; q; q = q.parent) if (q === o) return true; return false; };
        const meshesOf = (o) => { const ms = []; o.traverse((m) => { if (m.isMesh && shown(m) && m.material !== K.M.hole && !m.material.isMeshBasicMaterial && !m.material.isShadowMaterial) { if (!m.geometry.boundingBox) m.geometry.computeBoundingBox(); ms.push(m); } }); return ms; };
        s1F.set(0, 0, -1).applyQuaternion(view.quaternion);
        const clearAt = (o, p) => {
          const d = s1O.copy(p).sub(view.position).dot(s1F); s1O.copy(p).addScaledVector(s1F, -d);
          s1Ray.set(s1O, s1F); s1Ray.far = Math.max(0, d - 0.2);
          return !s1Ray.intersectObjects(solids, false).some((h) => !within(h.object, o));
        };
        const rows = b.boxParts || [], names = (PRODUCTS[id].box && PRODUCTS[id].box.en) || [];
        const rowName = (i) => (names[i] ? `${names[i][1]}${names[i][2] ? " " + names[i][2] : ""}` : `row ${i + 1}`);
        const behind = [], cut = [], rects = new Map(); // rects: row -> [[x0, y0, x1, y1], ...] per shown model
        // r17 (A14): row -> its parts' screen points (box grid for filled meshes, else vertices), and whether every model is small
        const rowPts = new Map(), rowSmall = new Map(), s1S = new THREE.Vector3(), s1W = new THREE.Vector3();
        rows.forEach((row, i) => {
          if (!row) return;
          [row].flat(3).filter((o) => o && o.isObject3D).forEach((o) => {
            const ms = meshesOf(o); if (!ms.length || !shown(o)) return;
            // its box in its own frame, for the sample points; its screen rect and crop from each mesh's own box corners
            s1B.makeEmpty(); s1I.copy(o.matrixWorld).invert();
            let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity, off = false;
            ms.forEach((m) => {
              s1B.union(s1M.copy(m.geometry.boundingBox).applyMatrix4(s1R.multiplyMatrices(s1I, m.matrixWorld)));
              // its vertices (300 at most), not its box: a bent tube frame's box corners lie in the air past the frame
              const pos = m.geometry.attributes.position, st = Math.max(1, Math.floor(pos.count / 300));
              for (let q = 0; q < pos.count; q += st) {
                s1P.fromBufferAttribute(pos, q).applyMatrix4(m.matrixWorld).project(view);
                if (Math.abs(s1P.x) > 1.001 || Math.abs(s1P.y) > 1.001) off = true;
                const sx = (s1P.x + 1) / 2 * W, sy = (1 - s1P.y) / 2 * H; x0 = Math.min(x0, sx); y0 = Math.min(y0, sy); x1 = Math.max(x1, sx); y1 = Math.max(y1, sy);
              }
            });
            if (!rects.has(i)) rects.set(i, []); rects.get(i).push([x0, y0, x1, y1]);
            if (!rowPts.has(i)) { rowPts.set(i, []); rowSmall.set(i, true); }
            const pts = rowPts.get(i);
            ms.forEach((m) => {
              const gb = m.geometry.boundingBox;
              if (filled(m.geometry)) for (let q = 0; q < 64; q++) { s1P.set(gb.min.x + ((q & 3) + 0.5) / 4 * (gb.max.x - gb.min.x), gb.min.y + (((q >> 2) & 3) + 0.5) / 4 * (gb.max.y - gb.min.y), gb.min.z + ((q >> 4) + 0.5) / 4 * (gb.max.z - gb.min.z)).applyMatrix4(m.matrixWorld).project(view); pts.push((s1P.x + 1) / 2 * W, (1 - s1P.y) / 2 * H); }
              else { const pos = m.geometry.attributes.position, st = Math.max(1, Math.floor(pos.count / 200)); for (let q = 0; q < pos.count; q += st) { s1P.fromBufferAttribute(pos, q).applyMatrix4(m.matrixWorld).project(view); pts.push((s1P.x + 1) / 2 * W, (1 - s1P.y) / 2 * H); } }
            });
            if (Math.max(...s1B.getSize(s1S).multiply(o.getWorldScale(s1W)).toArray()) >= 8) rowSmall.set(i, false);
            if (off) cut.push(rowName(i));
            const c = s1B.getCenter(new THREE.Vector3());
            let seen = clearAt(o, s1P.copy(c).applyMatrix4(o.matrixWorld));
            for (let q = 0; q < 8 && !seen; q++) { s1P.set(q & 1 ? s1B.max.x : s1B.min.x, q & 2 ? s1B.max.y : s1B.min.y, q & 4 ? s1B.max.z : s1B.min.z).lerp(c, 0.02).applyMatrix4(o.matrixWorld); seen = clearAt(o, s1P); }
            if (!seen) behind.push(`${rowName(i)}${o.name ? " (" + o.name + ")" : ""}`);
          });
        });
        if (behind.length) out.push(`${id} ${where}: ${behind.length} laid-out parts are hidden behind other parts (${[...new Set(behind)].slice(0, 4).join(", ")}; lay them out where the camera sees them)`);
        if (cut.length) out.push(`${id} ${where}: ${cut.length} laid-out parts are cut by the frame edge (${[...new Set(cut)].slice(0, 4).join(", ")})`);
        // tags: their screen boxes as the stacker lays them out (style left / top is the tag's centre)
        K.labelLayout();
        const els = [...document.querySelectorAll("#labels .tag")], tags = [];
        K.labelAnchors().forEach((l, k) => {
          const el = els[k]; if (!el || !l.on || el.hidden || !/^\d+x/.test(l.html.replace(/<[^>]+>/g, "").trim())) return;
          const x = parseFloat(el.style.left), y = parseFloat(el.style.top), hw = el.offsetWidth / 2, hh = el.offsetHeight / 2;
          if (hw) tags.push({ r: [x - hw, y - hh, x + hw, y + hh], html: l.html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim() });
        });
        const over = (a, t) => Math.max(0, Math.min(a[2], t[2]) - Math.max(a[0], t[0])) * Math.max(0, Math.min(a[3], t[3]) - Math.max(a[1], t[1]));
        const covered = [];
        rects.forEach((rs, i) => {
          let area = 0, hid = 0; const by = new Set();
          rs.forEach((r) => { const ar = Math.max(1, (r[2] - r[0]) * (r[3] - r[1])); let h = 0; tags.forEach((t) => { const o = over(r, t.r); if (o > 0) { h += o; by.add(t.html); } }); area += ar; hid += Math.min(ar, h); });
          if (hid / area > TAG_COVER) covered.push(`${rowName(i)} ${Math.round(100 * hid / area)}% under ${[...by].map((x) => `"${x}"`).join(", ")}`);
        });
        (window.rakkebTagCover ||= []).push({ id, where, W, covered });
        // r17 (A14): each count tag beside its own box group. LACK coffee's stacker pushed the 108530 tag beside the 109041
        // row and the 109041 tag onto the jig, so the two screws read swapped. A tag's group: the row holding its `on` part,
        // else the row whose article its <small> names, else the row nearest its own point. Flagged when its stacked rect is
        // nearer another group's parts, or its near edge more than PAIR_FAR tag heights from its own. On a phone the stacker
        // drops the article numbers, so a tag without one (a bare count over a big part) is skipped there
        {
          const gap = (a, r) => Math.hypot(Math.max(0, r[0] - a[2], a[0] - r[2]), Math.max(0, r[1] - a[3], a[1] - r[3]));
          // a tag rect's distance to a row's nearest part point
          const ptGap = (a, i) => { const p = rowPts.get(i) || []; let best = Infinity; for (let q = 0; q < p.length; q += 2) { const d = Math.hypot(Math.max(0, a[0] - p[q], p[q] - a[2]), Math.max(0, a[1] - p[q + 1], p[q + 1] - a[3])); if (d < best) best = d; } return best; };
          const rowOf = new Map(); rows.forEach((row, i) => { if (row) [row].flat(3).filter((o) => o && o.isObject3D).forEach((o) => rowOf.set(o, i)); });
          const rowOfPart = (p) => { for (let q = p; q; q = q.parent) if (rowOf.has(q)) return rowOf.get(q); let hit = -1; rowOf.forEach((i, o) => { if (hit < 0) o.traverse((x) => { if (x === p) hit = i; }); }); return hit; };
          const compact = W < 400, bad = [], pairs = [];
          K.labelAnchors().forEach((l, k) => {
            const el = els[k], txt = l.html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
            if (!el || !l.on || el.hidden || !/^\d+x/.test(txt)) return;
            const art = (/<small>([^<]+)<\/small>/.exec(l.html) || [])[1];
            if (compact && !art) return;
            const x = parseFloat(el.style.left), y = parseFloat(el.style.top), hw = el.offsetWidth / 2, hh = el.offsetHeight / 2; if (!hw) return;
            const tr = [x - hw, y - hh, x + hw, y + hh];
            let own = l.part ? rowOfPart(l.part) : -1;
            if (own < 0 && art) own = names.findIndex((n, i) => n && String(n[2] || "").trim() === art.trim() && rects.has(i));
            if (own < 0) { s1P.copy(l.at).project(view); const px = (s1P.x + 1) / 2 * W, py = (1 - s1P.y) / 2 * H, pt = [px, py, px, py]; let best = Infinity; rects.forEach((rs, i) => rs.forEach((r) => { const d = gap(pt, r); if (d < best) { best = d; own = i; } })); }
            if (own < 0 || !rects.has(own)) return;
            // what it reads on screen: a phone hides the article numbers, so its "4x" beside another "4x" row reads the same
            pairs.push({ txt, reads: el.innerText.replace(/\s+/g, " ").trim(), tr, own, hh });
          });
          const readsOf = new Map(); pairs.forEach((p) => { if (!readsOf.has(p.own)) readsOf.set(p.own, new Set()); readsOf.get(p.own).add(p.reads); });
          pairs.forEach(({ txt, reads, tr, own, hh }) => {
            // against the other small-part rows only: a count tag over a big part's corner is not beside the wrong row.
            // A big row by its screen rects: its 4x4x4 grid points lie up to a quarter panel apart, so a tag over a
            // panel's middle read as away from it
            const ownGap = rowSmall.get(own) ? ptGap(tr, own) : Math.min(...rects.get(own).map((r) => gap(tr, r)));
            let other = Infinity, otherRow = -1; rowPts.forEach((_, i) => { if (i === own || !rowSmall.get(i)) return; const d = ptGap(tr, i); if (d < other) { other = d; otherRow = i; } });
            // beside a row whose own tag reads the same, it can't be misread
            if (other + PAIR_SLACK < ownGap && !(readsOf.get(otherRow) || new Set()).has(reads)) bad.push(`"${txt}" nearer ${rowName(otherRow)} (${Math.round(other)} px) than its own ${rowName(own)} (${Math.round(ownGap)} px)`);
            else if (ownGap > PAIR_FAR * 2 * hh) bad.push(`"${txt}" ${Math.round(ownGap)} px from its ${rowName(own)}`);
          });
          (window.rakkebPair ||= []).push({ id, where, W, bad });
          if (bad.length) out.push(`${id} ${where}: ${bad.length} count tags sit away from their own box group (${bad.slice(0, 3).join("; ")}; space the rows so the stacker keeps each tag beside its own)`);
        }
        if (covered.length) out.push(`${id} ${where}: ${covered.length} box groups are mostly under their tags (${covered.slice(0, 4).join("; ")}; set the tag beside its part: setLabels side)`);
      };
      /**
       * Clamped labels (r11, A2): a showing label whose anchor projects off the top or bottom of the canvas (while across
       * it, so it isn't hidden) is clamped by updateLabels to the band under the mode toggle or over the controls, and
       * names nothing there (HYLLIS step 6's "32x" stuck to the top edge in the close-ups). Judged at the end of the
       * step through the step camera, and through each K.follow close-up as it lands (devFollowCamera).
       */
      const labelClamp = (where) => {
        const camera = K.devCamera(), v = new THREE.Vector3(), bad = new Map();
        // an unmounted or zero-size canvas skips the frustum update, and the check would judge a stale aspect (r11 review)
        const cv = document.getElementById("canvas-box");
        if (!cv || !cv.clientWidth || !cv.clientHeight) { out.push(`${id} ${where}: label clamp check skipped (canvas has no size)`); return; }
        const judge = (view, when) => {
          b.root.updateMatrixWorld(true);
          K.labelAnchors().forEach((l, i) => {
            if (!l.on) return;
            v.copy(l.at).project(view);
            if (Math.abs(v.x) > 1 || Math.abs(v.y) <= 1) return;
            const name = l.html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
            if (!bad.has(i)) bad.set(i, `"${name}" ${v.y > 0 ? "top" : "bottom"} ${when}`);
          });
        };
        judge(camera, "at the end");
        gsap.globalTimeline.getChildren(false, false, true).forEach((tl) => {
          const span = tl.duration(); if (!span) return;
          // sample the loop: a follow close-up shows from its landing to the next follow
          for (let k = 1; k <= 12; k++) {
            const at = (span * k) / 12, view = K.devFollowCamera(tl, at);
            if (!view) continue;
            tl.time(0, false); tl.time(at, false);
            judge(view, `at ${at.toFixed(1)} s`);
          }
          tl.time(0, false); tl.time(span, false); // back to the end with callbacks on, as check() leaves it
        });
        b.root.updateMatrixWorld(true);
        if (bad.size) out.push(`${id} ${where}: ${bad.size} labels point off screen and are clamped to the edge (${[...bad.values()].slice(0, 3).join("; ")})`);
      };
      /**
       * A12 (r12): open tube ends, judged on the parts layout (step 1), where every end is loose; assembled, most run into
       * another part, and the static pass judged whatever pose the product was left in
       */
      const tubeEnds = (where) => {
        const decorSet = new Set(); (b.decor || []).forEach((d) => d.traverse((x) => decorSet.add(x)));
        // A12 (r12): an open TubeGeometry end shows the background through the part unless it is DoubleSide, capped
        // (`userData.capped`) or has a hole disc (K.tubeEnd, an M.hole mesh) within 0.5 cm inside each end
        b.root.updateMatrixWorld(true);
        const discs = []; b.root.traverse((m) => { if (m.isMesh && m.material === K.M.hole) discs.push(m.getWorldPosition(new THREE.Vector3())); });
        let bare = 0;
        b.root.traverse((m) => {
          const g = m.isMesh && m.geometry.type === "TubeGeometry" ? m.geometry : null, P = g && g.parameters;
          if (!P || !P.path || P.closed || decorSet.has(m) || m.userData.capped) return;
          for (let p = m; p; p = p.parent) if (p.userData.decor || p.userData.tool || p.userData.fastener || p.userData.fitting || p.userData.screwLike || p.userData.bolt || p.userData.nut) return; // a screw's thread is a tube
          if ([].concat(m.material).every((mt) => mt.side === THREE.DoubleSide)) return;
          const r = P.radius || 0;
          // an end that runs into another part (a frame's tube into a node or a cap) is closed by it
          const others = []; b.root.traverse((x) => { if (x.isMesh && x !== m && x.material !== K.M.hole && !x.material.isMeshBasicMaterial && x.geometry.type !== "TubeGeometry") { if (!x.geometry.boundingBox) x.geometry.computeBoundingBox(); others.push(x); } });
          const lpt = new THREE.Vector3(), covered = (p) => others.some((x) => x.geometry.boundingBox.containsPoint(x.worldToLocal(lpt.copy(p))));
          [[0, 1], [1, -1]].forEach(([u, sgn]) => {
            const end = m.localToWorld(P.path.getPointAt(u).clone()), inward = P.path.getTangentAt(u).clone().multiplyScalar(sgn).transformDirection(m.matrixWorld);
            const ok = discs.some((d) => { const v = d.clone().sub(end), along = v.dot(inward); return along > -0.05 && along < 0.55 && v.addScaledVector(inward, -along).length() < Math.max(r, 0.2); });
            if (!ok && !covered(end)) bare++;
          });
        });
        if (bare) out.push(`${id} ${where}: ${bare} open tube ends show the background through the part (K.tubeEnd, DoubleSide, or userData.capped)`);
      };
      /**
       * Label drift (r12, A10): a tag the stacker pushed more than 40 px off its part's projection (through the step camera
       * at the end of the step) names a part it no longer sits on. Clamped labels are labelClamp's business.
       */
      const LABEL_DRIFT = 40;
      const labelDrift = (where) => {
        const cv = document.getElementById("canvas-box");
        if (!cv || !cv.clientWidth || !cv.clientHeight) return;
        K.devCamera();
        const drift = K.labelLayout(), anchors = K.labelAnchors();
        const far = anchors.map((l, i) => ({ l, d: drift[i] })).filter(({ l, d }) => l.on && d > LABEL_DRIFT);
        if (far.length) out.push(`${id} ${where}: ${far.length} labels stacked more than ${LABEL_DRIFT} px from their parts (${far.slice(0, 3).map(({ l, d }) => `"${l.html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim()}" ${Math.round(d)} px`).join("; ")}) at ${cv.clientWidth} px wide`);
      };
      const LABEL_REACH = 6, LABEL_LIFT = 12, ORPHAN_REACH = 5, ORPHAN_S = 0.5;
      const lgP = new THREE.Vector3(), lgV = new THREE.Vector3();
      /** A mesh's distance to world point p: its own geometry box (filled shapes) or its nearest vertex (a tube frame). */
      const meshGap = (p, m) => {
        if (filled(m.geometry)) { m.worldToLocal(lgP.copy(p)); m.geometry.boundingBox.clampPoint(lgP, lgP); return m.localToWorld(lgP).distanceTo(p); }
        const pos = m.geometry.attributes.position, step = Math.max(1, Math.floor(pos.count / 4000)); let best = Infinity;
        for (let k = 0; k < pos.count; k += step) best = Math.min(best, lgV.fromBufferAttribute(pos, k).applyMatrix4(m.matrixWorld).distanceTo(p));
        return best;
      };
      /**
       * How far a label's world anchor is from the nearest of `ms` ([mesh, world box]), the tag allowed to stand up to
       * LABEL_LIFT cm over its part (down the world vertical): within `reach` it stops early; past it, the plain distance.
       */
      const labelGap = (at, ms, reach) => {
        let best = Infinity;
        for (let k = 0; k <= LABEL_LIFT && best > reach; k += 2) {
          const q = at.clone(); q.y -= k;
          for (const [m, bx] of ms) { if (bx.distanceToPoint(q) > reach) continue; best = Math.min(best, meshGap(q, m)); if (best <= reach) break; }
        }
        if (best > reach) { best = Infinity; ms.forEach(([m, bx]) => { if (bx.distanceToPoint(at) < best) best = Math.min(best, meshGap(at, m)); }); }
        return best;
      };
      const labelFar = (where) => {
        const anchors = K.labelAnchors().filter((l) => l.on && !l.loose && /^\d/.test(l.html.replace(/<[^>]+>/g, "").trim()));
        if (!anchors.length) return;
        const decorSet = new Set(); (b.decor || []).forEach((d) => d.traverse((x) => decorSet.add(x)));
        const ms = [];
        b.root.traverse((m) => {
          if (!m.isMesh || !shown(m) || decorSet.has(m) || m.material === K.M.hole || m.material === K.M.ring || m.material === K.M.ringOk || m.material.isMeshBasicMaterial || m.material.isShadowMaterial || m.userData.mark) return;
          if (!m.geometry.boundingBox) m.geometry.computeBoundingBox();
          ms.push([m, new THREE.Box3().setFromObject(m)]);
        });
        const far = [];
        anchors.forEach((l) => { const d = labelGap(l.at, ms, LABEL_REACH); if (d > LABEL_REACH) far.push([l.html.replace(/<[^>]+>/g, " ").trim(), d]); });
        if (far.length) out.push(`${id} ${where}: ${far.length} labels sit more than ${LABEL_REACH} cm from any shown part (${far.slice(0, 3).map(([h, d]) => `"${h}" ${d.toFixed(0)} cm`).join("; ")})`);
      };
      b.steps.forEach((step, s) => {
        // as showStep does: shared tools off the last step's screws, this step's tool list for turnTool
        gsap.globalTimeline.clear(); K.parkTools(); b.reset(); K.setLabels([]);
        const off = new Map(); // parts reset() left off home, with that pose: a leak only shows if the step keeps it
        if (s > 0) home.forEach(([p, e, sc], o) => {
          if (inToolTree(o) || o.parent === null) return;
          const d = o.position.distanceTo(p) + Math.abs(o.rotation.x - e.x) + Math.abs(o.rotation.y - e.y) + Math.abs(o.rotation.z - e.z) + o.scale.distanceTo(sc);
          if (d > 1e-3) off.set(o, [o.position.clone(), o.rotation.clone()]);
        });
        K.stepTools = PRODUCTS[id].steps[s].tools || [];
        b.root.traverse((o) => { delete o.userData.driven; delete o.userData.drivenAll; delete o.userData.handDriven; delete o.userData.tightened; delete o.userData.taps; delete o.userData.unseen; });
        let stepTargets = new Set(), handTargets = new Set(); // handTargets: minus K.dropIn layouts, for the hand-slid check only
        try {
          // the app's clearStage hides the last step's task rings; do the same, or the ring check below counts them
          b.root.parent?.traverse((o) => { if (o.isMesh && (o.material === K.M.ring || o.material === K.M.ringOk)) o.visible = false; });
          step({ st, lang: "en" });
          // fitting the sun box must leave the built step exactly as it was: once it parked the tools and took every
          // wallFix mark and hole off the root, so wall steps lost them (round 8 review)
          const preSun = new Map(); b.root.traverse((o) => preSun.set(o, [o.parent, o.visible]));
          K.fitStepSun();
          let sunMoved = 0; preSun.forEach(([p, v], o) => { if (o.parent !== p || o.visible !== v) sunMoved++; });
          if (sunMoved) out.push(`${id} step ${s + 1}: fitting the sun box changed ${sunMoved} objects (parent or visibility) of the built step`);
          stepSnap = snapshot(); // the screen before any timeline starts; the sun box as showStep fits it (r8)
          {
            const kept = [...off].filter(([o, [p, e]]) => !leaked.has(o) && shown(o) && o.position.distanceTo(p) < 1e-3 && Math.abs(o.rotation.x - e.x) + Math.abs(o.rotation.y - e.y) + Math.abs(o.rotation.z - e.z) < 1e-3);
            kept.forEach(([o]) => leaked.add(o));
            if (kept.length) { window.rakkebLeaks = kept.map(([o]) => o); out.push(`${id} step ${s + 1}: ${kept.length} shown parts keep an earlier step's pose (reset() must restore them; window.rakkebLeaks)`); }
          }
          snapCheck(`step ${s + 1}`, stepSnap);
          const top = gsap.globalTimeline.getChildren(false, true, true), turns = [];
          // what the step animates, read now: the checks below seek to the end and gsap drops finished one-shot tweens
          stepTargets = new Set(); handTargets = new Set(); gsap.globalTimeline.getChildren(true, true, false).forEach((t) => (t.targets() || []).forEach((x) => { stepTargets.add(x); if (t.data !== "dropIn") handTargets.add(x); }));
          // position tweens kept for slideCheck: gsap drops finished one-off tweens once the checks below seek to the end
          const posTweens = collectSlides(), moveTweens = collectMoves();
          // parts grown out of nothing: a scale tween from ~0 on a real part (decor excluded). A part arrives by moving
          // (pressed, dropped, slid), as the manual draws it; KALLAX's felt pads popped out of the bottom until v91
          const decorSet = new Set(b.decor || []), grown = new Set(), scaleOf = new Map();
          (b.decor || []).forEach((d) => d.traverse((x) => decorSet.add(x)));
          b.root.traverse((x) => { if (!decorSet.has(x) && !x.userData.mark) scaleOf.set(x.scale, x); }); // K.pencilMark is drawn on
          gsap.globalTimeline.getChildren(true, true, false).forEach((t) => (t.targets() || []).forEach((x) => {
            if (!scaleOf.has(x)) return;
            const from = t.vars.runBackwards ? t.vars : t.vars.startAt || (t.duration() === 0 ? t.vars : null);
            if (from && ["x", "y", "z"].some((k) => typeof from[k] === "number" && from[k] >= 0 && from[k] < 0.05)) grown.add(scaleOf.get(x));
          }));
          if (grown.size) out.push(`${id} step ${s + 1}: ${grown.size} parts grow from scale 0 (move them in instead)`);
          // overshooting eases (back, elastic, bounce) on a part's position or rotation: it passes its seat and springs
          // back, through whatever it sits on. Real parts stop where they land (v98: GLADOM's tray bounced, a castor sank)
          const moveOf = new Map(); b.root.traverse((x) => { if (!decorSet.has(x) && !x.userData.mark) { moveOf.set(x.position, x); moveOf.set(x.rotation, x); } });
          const springy = new Set();
          gsap.globalTimeline.getChildren(true, true, false).forEach((t) => (t.targets() || []).forEach((x) => {
            if (moveOf.has(x) && /^(back|elastic|bounce)/.test(String(t.vars.ease || ""))) springy.add(moveOf.get(x));
          }));
          if (springy.size) out.push(`${id} step ${s + 1}: ${springy.size} parts move on an overshooting ease (back/elastic/bounce)`);
          // the whole product tipped by a hand-made x/z rotation tween: it swings about its origin, so it lifts into the
          // air or sinks into the floor. K.turnOver tweens a proxy and keeps it on the floor (v99: LACK, MARIUS, spice rack)
          const visMeshes = (o) => { let k = 0; o.traverse((m) => { if (m.isMesh && shown(m)) k++; }); return k; };
          const allMeshes = visMeshes(b.root), rotOf = new Map();
          b.root.traverse((x) => { if (!decorSet.has(x)) rotOf.set(x.rotation, x); });
          const tipped = new Set(), setTo = new Map(); // start poses placed by set() calls (inside a delayed timeline they haven't applied yet)
          gsap.globalTimeline.getChildren(true, true, false).forEach((t) => t.duration() === 0 && (t.targets() || []).forEach((x) => ["x", "z"].forEach((k) => {
            if (typeof t.vars[k] === "number") setTo.set(x, [...(setTo.get(x) || []), [k, t.vars[k]]]);
          })));
          gsap.globalTimeline.getChildren(true, true, false).forEach((t) => (t.targets() || []).forEach((x) => {
            const o = rotOf.get(x);
            if (!o || t.duration() === 0) return; // a set() only places the start pose
            // a real tip changes the angle by more than ~30°; a level check's 0.03 rad wobble (spice rack) is not one
            const swing = (k) => { const v = t.vars[k]; if (typeof v === "number") return Math.max(Math.abs(v - o.rotation[k]), ...(setTo.get(x) || []).filter(([j]) => j === k).map(([, w]) => Math.abs(v - w))); const m = /^[+-]=(-?[\d.]+)/.exec(String(v)); return m ? Math.abs(+m[1]) : 0; };
            if (!["x", "z"].some((k) => k in t.vars && swing(k) > 0.5)) return;
            if (visMeshes(o) >= allMeshes * 0.6) tipped.add(o);
          }));
          if (tipped.size) out.push(`${id} step ${s + 1}: the product is turned by a hand-made rotation tween (use K.turnOver)`);
          // task rings already showing while the step turns the product: they are placed for one pose and float or sink
          // in the other (v102). Pass K.tasks { after: [tl, turnEnd] } so they appear once the turn is over
          {
            // a ring counts when it sits on the turning part, at the start or the end of the turn (a RAST drawer
            // turning in front of the cabinet doesn't move the cabinet's rings)
            const turns = gsap.globalTimeline.getChildren(true, true, false).filter((t) => t.data && t.data.turnOver);
            const rings = []; b.root.parent?.traverse((o) => { if (o.isMesh && o.visible && (o.material === K.M.ring || o.material === K.M.ringOk)) rings.push(o.getWorldPosition(new THREE.Vector3())); });
            const shownBox = (g) => { const bx = new THREE.Box3(); g.updateMatrixWorld(true); g.traverse((m) => { if (m.isMesh && shown(m)) bx.expandByObject(m); }); return bx.expandByScalar(2); };
            let floating = 0;
            if (rings.length) turns.forEach((t) => {
              const g = t.data.turnOver, b0 = shownBox(g);
              t.progress(1); const b1 = shownBox(g); restore(stepSnap); t.progress(0, true); // rewound: the later checks seek it themselves
              floating = Math.max(floating, rings.filter((r) => b0.containsPoint(r) || b1.containsPoint(r)).length);
            });
            if (floating) out.push(`${id} step ${s + 1}: ${floating} task rings show on a part while it turns (K.tasks after)`);
          }
          turns.push(...collectTurns());
          // screws turned by a hand-made tween rather than K.driveIn / K.tighten (which set `driven`): no shared tool, no floor strokes
          const handTurned = new Set(turns.filter(({ o }) => o.userData.fastener && !o.userData.driven).map(({ o }) => o));
          if (handTurned.size) out.push(`${id} step ${s + 1}: ${handTurned.size} screws turned by a hand-made tween (use K.driveIn or K.tighten)`);
          // screws slid in by a hand-made tween that turns only a tool (DALFRED's old driveRadial): the screw's own
          // rotation never moves, so the check above can't see them. Each screw in its own group counts as one.
          // Only steps that list a turning tool: a parts layout drops screws in, which is fine.
          const turnsTool = (PRODUCTS[id].steps[s].tools || []).some((k) => TURNING.has(toolKind(k)));
          const handSlid = new Set(); if (turnsTool) b.root.traverse((o) => { if (o.userData.fastener && !o.userData.driven && !o.userData.unseen && handTargets.has(o.position)) handSlid.add(o); /* K.tighten unseen: set flush out of sight */ });
          handSlidNow = handSlid; if (handSlid.size) out.push(`${id} step ${s + 1}: ${handSlid.size} screws slid in by a hand-made tween (use K.driveIn)`);
          motionCheck(`step ${s + 1}`, top, stepSnap); loopWrap(`step ${s + 1}`, top, stepSnap); sweep(`step ${s + 1}`, top, stepSnap); wrapAll(`step ${s + 1}`, top, stepSnap);
          diagonalTurns(`step ${s + 1}`); check(`step ${s + 1}`); if (s === 0) { layoutOverlap(`step ${s + 1}`); boxGroups(`step ${s + 1}`); tubeEnds(`step ${s + 1}`); step1View(`step ${s + 1}`); } labelFar(`step ${s + 1}`); hidden(`step ${s + 1}`); inFrame(`step ${s + 1}`); if (s === 0) faceDown(`step ${s + 1}`); dips(`step ${s + 1}`, top); toolCheck(`step ${s + 1}`, s, turns); pressCheck(`step ${s + 1}`); fitDrive(`step ${s + 1}`); if (s > 0) slideCheck(`step ${s + 1}`, posTweens); threadCheck(`step ${s + 1}`, moveTweens); labelClamp(`step ${s + 1}`); labelDrift(`step ${s + 1}`); listedTools(`step ${s + 1}`, s, top); // last: it may replay later tasks
          // later tasks: the audit shows a task step in its first task, so framing, fitting size and hidden fittings were
          // never judged for the rest (RAST step 3's screws live in tasks 2 and 3, v111). Each one, then task 1 again
          const nT = PRODUCTS[id].steps[s].tasks || 0;
          for (let k = 1; k < nT; k++) {
            const topK = playTask(s, k), w = `step ${s + 1} task ${k + 1}`, snapK = snapshot();
            snapCheck(w, snapK); motionCheck(w, topK, snapK); loopWrap(w, topK, snapK); sweep(w, topK, snapK); wrapAll(w, topK, snapK);
            // read before check() seeks: gsap drops finished one-off tweens (round 2: the head-type tool check and the
            // slide check judged task 1 only, and RAST step 3's screws turn in tasks 2 and 3)
            const turnsK = collectTurns(), slidesK = collectSlides(), movesK = collectMoves(); handSlidNow = collectHandSlid(s);
            diagonalTurns(w); check(w); labelFar(w); hidden(w); inFrame(w); toolCheck(w, s, turnsK); pressCheck(w); fitDrive(w); if (s > 0) slideCheck(w, slidesK); threadCheck(w, movesK); labelClamp(w);
          }
          // tasks ticked out of order (v124): the app lets any task be ticked, and a later task's parts then show with what
          // they depend on missing (KALLAX 6: plates and caps with no angle or wall screw behind them). Each single task
          // ticked, and all but one, at the step's end; the in-order states above are skipped
          if (nT > 1) try {
            const seen = new Set();
            for (let i = 0; i < nT; i++) [Array.from({ length: nT }, (_, j) => j === i), Array.from({ length: nT }, (_, j) => j !== i)].forEach((d) => {
              const key = d.map((v) => (v ? "x" : "-")).join("");
              if (seen.has(key) || /^x*-+$/.test(key)) return; seen.add(key); // ticked in order: judged above
              playTask(s, d).forEach((t) => { t.progress(0, true); t.progress(1, false); }); b.root.updateMatrixWorld(true);
              stand(`step ${s + 1} ticked ${key}`, { fitsToo: true });
            });
          } finally { K.parkTools(); } // a throw mid-way must not leave the shared fingertip parented into the product
          if (nT > 1) { playTask(s, 0).forEach((t) => t.progress(1, true)); b.root.updateMatrixWorld(true); }
        } catch (err) { out.push(`${id} step ${s + 1}: threw ${err.message}`); }
        // missing fittings: the step's part list names a screw, dowel, cam lock or plug, but no model of that kind is on stage.
        // Weak by design: seated ones from earlier steps also count; it catches products that draw none at all.
        try {
          const P = PRODUCTS[id], names = P.partNames || {}, label = (k) => { const n = names[k] || {}; return n.en || n.fr || k; };
          FITTING_KINDS.forEach(([kind, re, is, model]) => {
            const named = (P.steps[s].parts || []).filter(([, k]) => re.test(label(k)));
            if (!named.length) return;
            let seen = false; b.root.traverse((o) => { if (is(o) && shown(o)) seen = true; });
            if (!seen) { out.push(`${id} step ${s + 1}: lists ${named.map(([n, k]) => `${n} ${label(k)}`).join(", ")} but shows no ${kind} (${model})`); return; }
            // count: a step that lists N of a kind should work on N of them (move, drive, turn or reveal each), as the manual
            // draws every one. Task steps animate one item per task, so they are left out.
            if (P.steps[s].tasks) return;
            // `sample: ["dowel"]`: the step shows a few of that kind with an "Nx" label for the rest (Yassir, 2026-11-05: KALLAX 3)
            if ((P.steps[s].sample || []).includes(kind)) return;
            const listed = named.reduce((sum, [n]) => sum + (parseInt(n, 10) || 0), 0);
            const targets = stepTargets;
            const touched = (o) => { let hit = false; o.traverse((x) => { if (targets.has(x) || targets.has(x.position) || targets.has(x.rotation) || targets.has(x.scale)) hit = true; }); return hit; };
            let worked = 0; b.root.traverse((o) => { if (is(o) && touched(o)) worked++; });
            if (worked && worked < listed) out.push(`${id} step ${s + 1}: lists ${listed} ${kind}s but works on ${worked}`);
          });
        } catch (err) { out.push(`${id} step ${s + 1}: fitting check threw ${err.message}`); }
      });
      /**
       * Demo pass-through (round 7): sampled every 0.04 s, each flying piece's meshes against the meshes of every piece
       * that has landed, as oriented boxes (separating axes). A pair overlapping more than 1 cm deeper than it does in the
       * final pose is a piece flying through another (LACK's legs through the top's corners, round 7). Pairs that touch
       * or interlock in the final pose keep that much. Hollow geometry (tubes, rings, open cylinders) is skipped: its box
       * is mostly air, and fittings are left out: they are made to go into the parts. Leaves the demo at its end.
       */
      const demoPass = () => {
        const top = gsap.globalTimeline.getChildren(false, true, true);
        const flights = []; top.forEach((t) => (t.getChildren ? t.getChildren(true, true, false) : []).forEach((tw) => { if (tw.data && tw.data.demoPiece) flights.push({ tw, o: tw.data.demoPiece, node: t }); }));
        if (!flights.length) return;
        const node = flights[0].node, span = Math.max(...flights.map(({ tw }) => tw.startTime() + tw.duration()));
        const meshesOf = new Map(), hollow = (g) => g.type === "TubeGeometry" || g.type === "TorusGeometry" || (g.parameters && g.parameters.openEnded);
        // fittings are made to go into the parts: screws, dowels, cams and plugs are neither tested nor hit
        const fitting = (m) => { for (let p = m; p && p !== b.root; p = p.parent) if (p.userData.fastener || p.userData.fitting || p.userData.screwLike || p.userData.nut) return true; return false; };
        // every mesh is tested; a low-fill one by its vertices instead of its box
        flights.forEach(({ o }) => { const ms = []; o.traverse((m) => { if (m.isMesh && !fitting(m) && m.material !== K.M.hole && !m.material.isMeshBasicMaterial && !hollow(m.geometry)) { if (!m.geometry.boundingBox) m.geometry.computeBoundingBox(); ms.push(m); } }); meshesOf.set(o, ms); });
        // oriented boxes cached per sample too, cleared with the world boxes
        const obbs = new Map(), obbOf = (m) => { let o = obbs.get(m); if (!o) { o = obb(m); obbs.set(m, o); } return o; };
        /** Pair depth: boxes when both fill them; else the thin one's vertices in the other's box; both thin: not judged. */
        const pairDepth = (m, n) => {
          const fm = filled(m.geometry), fn = filled(n.geometry);
          if (fm && fn) return depth(obbOf(m), obbOf(n));
          if (fm) return reach(n, obbOf(m));
          if (fn) return reach(m, obbOf(n));
          return 0;
        };
        // floor products: a flying piece never dips under the floor (its spun start and radial entries start low, round 7)
        const lowIn = new Map(), fv = new THREE.Vector3(); // piece -> its lowest point in flight
        const lowest = (m) => { const pos = m.geometry.attributes.position, step = Math.max(1, Math.floor(pos.count / 240)); let lo = Infinity; for (let k = 0; k < pos.count; k += step) lo = Math.min(lo, fv.fromBufferAttribute(pos, k).applyMatrix4(m.matrixWorld).y); return lo; };
        // world boxes cached per sample: a landed mesh was re-boxed for every flying mesh tested against it (round 7 review)
        const worst = new Map(), boxes = new Map(), lowSeen = new Set();
        const getBox = (m) => { let bx = boxes.get(m); if (!bx) { bx = new THREE.Box3().setFromObject(m); boxes.set(m, bx); } return bx; };
        for (let time = 0; time <= span + 1e-6; time += 0.04) { /* expo.out covers most of a flight in its first 0.1 s: a leg crossed a 5 cm top between two 0.1 s samples */
          node.time(time, false); b.root.updateMatrixWorld(true); boxes.clear(); obbs.clear();
          // a piece whose tween hasn't started waits in its start pose: it can't pass through anything yet (round 7 review: speed)
          const flying = flights.filter(({ tw }) => tw.progress() > 0 && tw.progress() < 1), landed = flights.filter(({ tw }) => tw.progress() >= 1);
          // its floor clearance is judged once, in that start pose, then in flight
          const waiting = flights.filter(({ tw, o }) => tw.progress() === 0 && !lowSeen.has(o)); waiting.forEach(({ o }) => lowSeen.add(o));
          if (floorY !== null) [...waiting, ...flying].forEach((f) => f.o.traverse((m) => { if (m.isMesh && shown(m) && m.material !== K.M.hole && !m.material.isMeshBasicMaterial) lowIn.set(f.o, Math.min(lowIn.get(f.o) ?? Infinity, lowest(m))); }));
          flying.forEach((f) => meshesOf.get(f.o).forEach((m) => {
            if (!shown(m)) return; const wa = getBox(m);
            landed.forEach((l) => meshesOf.get(l.o).forEach((n) => {
              if (!shown(n) || !wa.intersectsBox(getBox(n))) return;
              // through a bored part along its hole (DALFRED's sleeve and spindle down the hub discs), as the dips check allows
              if (n.userData.bore) {
                const bo = n.userData.bore, r = typeof bo === "number" ? bo : bo.r;
                const ca = typeof bo === "number" ? new THREE.Box3().copy(n.geometry.boundingBox).applyMatrix4(n.matrixWorld).getCenter(new THREE.Vector3()) : n.localToWorld(new THREE.Vector3(bo.x, 0, bo.z));
                if (["x", "z"].every((k) => wa.min[k] >= ca[k] - r - 0.05 && wa.max[k] <= ca[k] + r + 0.05)) return;
              }
              const d = pairDepth(m, n); if (d <= 1) return;
              const k = m.uuid + n.uuid; const w = worst.get(k); if (!w || w.d < d) worst.set(k, { m, n, d, of: f.o, into: l.o });
            }));
          }));
        }
        node.progress(1, false); b.root.updateMatrixWorld(true); obbs.clear();
        // judged against the piece's own final pose too: splayed legs end ~0.8 under by design
        let under = 0; lowIn.forEach((lo, o) => { let fin = Infinity; o.traverse((m) => { if (m.isMesh && shown(m) && m.material !== K.M.hole && !m.material.isMeshBasicMaterial) fin = Math.min(fin, lowest(m)); }); under = Math.max(under, Math.min(floorY, fin) - lo); });
        if (under > 0.5) out.push(`${id} demo: a flying piece dips ${under.toFixed(1)} cm below the floor (give it an entry from above or level)`);
        const hits = [...worst.values()].filter(({ m, n, d }) => d > Math.max(0, pairDepth(m, n)) + 1);
        if (!hits.length) return;
        const order = flights.map(({ o }) => o);
        window.rakkebDemoHits.push(...hits.map((h) => ({ id, piece: order.indexOf(h.of), into: order.indexOf(h.into), d: +h.d.toFixed(1) }))); // dev: pieces() indices
        const sz = (o) => { const bx = new THREE.Box3().setFromObject(o); return bx.getSize(new THREE.Vector3()).toArray().map((v) => Math.round(v)).join("×"); };
        const pairs = [...new Set(hits.map(({ of, into }) => `${of.name || sz(of)} through ${into.name || sz(into)}`))];
        out.push(`${id} demo: ${pairs.length} ${pairs.length === 1 ? "piece flies" : "pieces fly"} through a landed piece, up to ${Math.max(...hits.map((h) => h.d)).toFixed(1)} cm deep (${pairs.slice(0, 3).join("; ")}; reorder pieces() or give an entry)`);
      };
      // assembled: as the demo ends (its own camera), not under the last step's camera
      // the finished pose, as showDemo builds it (reset, final) before it sends the pieces out: the interrupted-demo check's reference
      const poseOf = () => { const m = new Map(); b.root.traverse((o) => m.set(o, [o.position.clone(), o.quaternion.clone()])); return m; };
      gsap.globalTimeline.clear(); K.parkTools(); b.reset(); b.final(true); const finalPose = poseOf();
      gsap.globalTimeline.clear(); K.setLabels([]); K.showDemo();
      {
        // demo fly-in (v124): showDemo explodes pieces() only, so a visible part in no piece (and not decor) hangs in place
        // while the panels fly in (KALLAX brackets and caps, DALFRED screws, RAST glides). Counted per fitting
        const flies = new Set(); [...K.demoPieces(b).map(([o]) => o), ...(b.decor || [])].forEach((p) => p && p.traverse && p.traverse((x) => flies.add(x)));
        const stray = new Set();
        b.root.traverse((m) => {
          if (!m.isMesh || !shown(m) || flies.has(m) || m.material === K.M.hole || m.material.isShadowMaterial || inToolTree(m)) return;
          let key = m; for (let p = m; p && p !== b.root; p = p.parent) if (p.userData.fastener || p.userData.fitting || p.userData.nut || p.userData.screwLike) key = p;
          stray.add(key);
        });
        if (stray.size) out.push(`${id} demo: ${stray.size} visible parts are in no piece (they hover in the demo)`);
        // box rows (v124): a row's parts all hidden in the demo (reset() + final()) light nothing when the row is clicked
        // (RAST brackets and wall screws). A row of tools is exempt: tools are never in the finished object
        const rows = (PRODUCTS[id].box && PRODUCTS[id].box.en) || [], dark = [];
        (b.boxParts || []).forEach((row, i) => {
          if (!row) return; const objs = [row].flat(3).filter(Boolean);
          // r15: or a row the box names as a tool (RAST's key extension, LACK coffee's jig are plain meshes, not tool models)
          if (!objs.length || objs.every((o) => o.userData.tool) || TOOL_ROW.test((rows[i] && rows[i][1]) || "")) return;
          // r16: a row the build marks `step1Only` maps a part laid out in step 1 only (the step stool's wall hook)
          if ((b.step1Only || []).includes(i)) return;
          let lit = 0; objs.forEach((o) => o.traverse((m) => { if (m.isMesh && shown(m) && m.material !== K.M.hole) lit++; }));
          if (!lit) dark.push((rows[i] && rows[i][1]) || `row ${i + 1}`);
        });
        if (dark.length) out.push(`${id} demo: ${dark.length} box rows light nothing, their parts are hidden (${dark.slice(0, 4).join(", ")})`);
        // read before demoPass: once it plays the demo to its end, gsap drops it from the global timeline
        const demoNode = gsap.globalTimeline.getChildren(false, true, true).find((t) => t.getChildren && t.getChildren(true, true, false).some((tw) => tw.data && tw.data.demoPiece));
        const t0 = performance.now(); demoPass(); window.rakkebDemoMs[id] = Math.round(performance.now() - t0); // dev: demoPass cost, ms
        // a demo cut short (round 7 review): leaving it 0.3 s in, with pieces mid-flight, reset() and final() (the path the
        // next showDemo or step takes) must put every flying piece back in its finished pose. K.clearStage's undo covers it
        // in the app; this finds a build whose own reset and final leave a demo pose behind. Quaternions: the demo writes them
        if (demoNode) {
          const pieces = new Set(demoNode.getChildren(true, true, false).filter((tw) => tw.data && tw.data.demoPiece).map((tw) => tw.data.demoPiece));
          demoNode.time(0.3, false);
          K.parkTools(); b.reset(); b.final(true);
          const left = new Set();
          pieces.forEach((pc) => pc.traverse((o) => { const f = finalPose.get(o); if (f && (o.position.distanceTo(f[0]) > 0.01 || o.quaternion.angleTo(f[1]) > 1e-3)) left.add(pc); }));
          if (left.size) out.push(`${id} demo: ${left.size} pieces keep a mid-flight pose after reset() and final() when the demo is cut short (${[...left].slice(0, 3).map((o) => o.name || o.type).join(", ")}; reset() must restore them)`);
          // back to the demo's end for the assembled check
          gsap.globalTimeline.clear(); K.setLabels([]); K.showDemo();
          gsap.globalTimeline.getChildren(false, true, true).forEach((t) => t.progress(1, false)); b.root.updateMatrixWorld(true);
        }
      }
      check("assembled", { full: true }); // the finished object must fit whole
      // floating: addHoles (kit.js) found no part along the shaft of these screws in the assembled pose
      const holed = new Set((b.holes || []).map((x) => x.f));
      b.final(true); b.root.updateMatrixWorld(true);
      let n = 0; b.root.traverse((o) => { if (o.userData.fastener) { if (!holed.has(o) && shown(o)) out.push(`${id}: screw #${n} enters no part (no hole; at ${o.getWorldPosition(new THREE.Vector3()).toArray().map((v) => v.toFixed(1)).join(",")})`); n++; } });
      // plugs and clips (v120): each sits in a hole of its own, or in a wider plug (a pin)
      let unholed = 0; b.root.traverse((o) => { if (o.userData.fitting === "plug" && o.userData.home && !holed.has(o) && !o.userData.inPlug && shown(o)) unholed++; });
      if (unholed) out.push(`${id}: ${unholed} plugs sit in no hole (nothing under the cap in the assembled pose)`);
      onAxis();
    });
    } finally { K.noFollow = false; }
    console.log(out.length ? out.join("\n") : "audit: clean");
    return out;
  }
