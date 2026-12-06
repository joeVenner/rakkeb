  // =====================================================================
  // Product builds, batch 2: GLADOM tray table, LACK wall shelf.
  // Same contract as the first four builds (see the comment above buildLack).
  // =====================================================================

  const pencilCross = (K) => K.pencilMark(1.6);

  function buildGladom(K) {
    const { THREE, M, PI } = K;
    const mat = K.woodMat(PRODUCTS.gladom.finishes[0]);
    // legs stand at the tray's rim and rise to its top edge, so the tray sits between the 4 leg tops (cover, manual 4)
    // r10: the frames' bars cross at ONE height (p4-5). At the top crossing frame A has a round node that B's bar runs
    // through (p4); at the bottom a block cups B's bar (p5 inset). They were stacked 1.4 cm apart.
    // TOP is set so the tray keeps its height (rim top 52.45, legs 52.3): the ring rests in the bar-end notches
    const R = 23.4, LEG_H = 52.3, TR = 0.7, TOP = 47.85, BOT = 9;
    // the node and the block: tops 0.25 over the bars, so the tray clears them
    const BOSS_R = 1.15, CUP_X = 1.2, NODE_TOP = TOP + 0.95, CUP_TOP = BOT + 0.95;
    // the ring: radius 21.2 (as before), resting in a notch near each bar end (p4: a scoop just in from each leg); on frame
    // A the notch takes the ring's flattened tab (p6 inset: the hole is in the tab, on the wire's line), on frame B the wire
    const RR = 21.2, WIRE_R = 0.55, WIRE_Y = TOP + 0.45, TAB_H = 0.5, RING_Y = WIRE_Y, TRAY_Y = WIRE_Y + WIRE_R;
    const root = new THREE.Group(), table = new THREE.Group(); root.add(table);
    const tube = (len) => K.plain(new THREE.CylinderGeometry(TR, TR, len, 14), mat);
    /** The lower part of a bar under a notch: a round bar cut flat at `floor` (from the axis), `w` long along x. */
    const notchFill = (w, floor) => {
      const c = Math.sqrt(TR * TR - floor * floor), a0 = Math.atan2(floor, -c), a1 = Math.atan2(floor, c);
      const sh = new THREE.Shape(); sh.moveTo(c, floor); sh.absarc(0, 0, TR, a1, a0, true); sh.lineTo(c, floor); // under the bar, right to left
      return K.withEdges(new THREE.ExtrudeGeometry(sh, { depth: w, bevelEnabled: false, curveSegments: 12 }).translate(0, 0, -w / 2).rotateY(PI / 2), mat, 40);
    };
    // r13: the channel B's bars sit in (a hair wider than the bar, so the faces don't fight)
    const CH = TR + 0.01, CUP_D = 1.9;
    /** Frame A's top node: a ball of radius `r` with a channel (radius CH, axis `a` over the centre, along z) open below. */
    function saddleBall(r, a) {
      const yb = -Math.sqrt(r * r - CH * CH), wall = a - yb, arc = PI * CH, total = 2 * wall + arc;
      const inner = (s) => {
        let d = s * total;
        if (d < wall) return [-CH, yb + d];
        d -= wall;
        if (d < arc) { const t = PI - d / CH; return [CH * Math.cos(t), a + CH * Math.sin(t)]; }
        return [CH, a - (d - arc)];
      };
      const t0 = Math.atan2(yb, -CH) + 2 * PI, t1 = Math.atan2(yb, CH);
      const outer = (s) => { const t = t0 + (t1 - t0) * s; return [r * Math.cos(t), r * Math.sin(t)]; };
      const zOf = (x, y) => Math.sqrt(Math.max(0, r * r - x * x - y * y));
      const pos = [], idx = [], NS = 56, NV = 8, NW = 6;
      /** A (NS+1) x (n+1) grid of points; each triangle wound so its normal agrees with `out(centroid)`. */
      const grid = (n, at, out) => {
        const base = pos.length / 3;
        for (let i = 0; i <= NS; i++) for (let j = 0; j <= n; j++) pos.push(...at(i / NS, j / n));
        const P = (k) => new THREE.Vector3(pos[3 * k], pos[3 * k + 1], pos[3 * k + 2]);
        const tri = (u, v, w) => {
          const A = P(u), B = P(v), C = P(w), nrm = B.clone().sub(A).cross(C.clone().sub(A));
          if (nrm.lengthSq() < 1e-12) return;
          const c = A.add(B).add(C).multiplyScalar(1 / 3);
          idx.push(...(nrm.dot(out(c)) >= 0 ? [u, v, w] : [u, w, v]));
        };
        for (let i = 0; i < NS; i++) for (let j = 0; j < n; j++) {
          const k = base + i * (n + 1) + j;
          tri(k, k + n + 1, k + 1); tri(k + 1, k + n + 1, k + n + 2);
        }
      };
      [1, -1].forEach((sz) => grid(NV, (s, v) => {
        const [xi, yi] = inner(s), [xo, yo] = outer(s), e = Math.sin((v * PI) / 2), x = xi + (xo - xi) * e, y = yi + (yo - yi) * e;
        return [x, y, sz * zOf(x, y)];
      }, (c) => c));
      // the channel's walls and roof face the bar
      grid(NW, (s, w) => { const [x, y] = inner(s); return [x, y, (2 * w - 1) * zOf(x, y)]; },
        (c) => new THREE.Vector3(-c.x, Math.min(c.y, a) - c.y, 0));
      const geo = new THREE.BufferGeometry();
      geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); geo.setIndex(idx); geo.computeVertexNormals();
      return geo;
    }
    /** Frame A's bottom block, `cx` either side and `d` deep, from y0 to y1, with the channel at height `axis` open below. */
    function saddleBlock(cx, y0, y1, d, axis) {
      const sh = new THREE.Shape();
      sh.moveTo(-cx, y0); sh.lineTo(-CH, y0); sh.lineTo(-CH, axis); sh.absarc(0, axis, CH, PI, 0, true);
      sh.lineTo(CH, y0); sh.lineTo(cx, y0); sh.lineTo(cx, y1); sh.lineTo(-cx, y1); sh.lineTo(-cx, y0);
      return new THREE.ExtrudeGeometry(sh, { depth: d, bevelEnabled: false, curveSegments: 16 }).translate(0, 0, -d / 2);
    }
    function frame(isA) {
      const g = new THREE.Group();
      [-R, R].forEach((x) => {
        const l = tube(LEG_H); l.position.set(x, LEG_H / 2, 0); g.add(l);
        const cap = K.plain(new THREE.CylinderGeometry(TR * 1.08, TR * 1.08, 0.6, 14), M.plastic); cap.position.set(x, 0.3, 0); g.add(cap);
      });
      const seg = (x0, x1, y) => { const b = tube(x1 - x0); b.rotation.z = PI / 2; b.position.set((x0 + x1) / 2, y, 0); g.add(b); };
      // top bar: a notch at each end (A's wider, for the tab), A's halves end in the node
      const w = isA ? 1.8 : 1.3, floor = isA ? WIRE_Y - TAB_H / 2 - TOP : WIRE_Y - WIRE_R - TOP, mid = isA ? 0.8 : 0; // inside the node
      [-1, 1].forEach((sx) => {
        seg(...[sx * R, sx * (RR + w / 2)].sort((m, n) => m - n), TOP);
        const n = notchFill(w, floor); n.position.set(sx * RR, TOP, 0); g.add(n);
        if (isA) seg(...[sx * (RR - w / 2), sx * mid].sort((m, n) => m - n), TOP);
      });
      if (!isA) seg(-(RR - w / 2), RR - w / 2, TOP);
      if (isA) {
        [-1, 1].forEach((sx) => seg(...[sx * R, sx * (CUP_X - 0.05)].sort((m, n) => m - n), BOT));
        // p4 draws the top crossing as a round node with B's bar running through it: a ball, its top NODE_TOP. It also
        // takes the long screw's tip (the shaft runs 2 cm, past the bar's 1.4)
        // r13 (decision 5): both have a saddle channel under B's bar, so A comes down over the bar instead of through solid
        // metal. Both screw tips end in B's bar, so the node keeps only its top over the channel
        const node = K.withEdges(saddleBall(BOSS_R, BOSS_R - (NODE_TOP - TOP)), mat, 40); node.position.y = NODE_TOP - BOSS_R; g.add(node);
        g.add(K.withEdges(K.worldUVs(saddleBlock(CUP_X, BOT - 0.15, CUP_TOP, CUP_D, BOT)), mat, 40));
      } else seg(-R, R, BOT);
      return g;
    }
    const fA = frame(true), fB = frame(false); table.add(fA, fB);
    const LIE = Math.max(CUP_D / 2, Math.sqrt(BOSS_R * BOSS_R - CH * CH));
    const ringG = new THREE.Group(); table.add(ringG);
    // the wire in 2 arcs, ending inside the tabs (a full torus ran through the screw holes), each end capped
    const GAP = 1.1 / RR;
    [0, PI].forEach((a0) => {
      const arc = K.plain(new THREE.TorusGeometry(RR, WIRE_R, 10, 40, PI - 2 * GAP), mat); arc.rotation.set(PI / 2, 0, 0); // turns +y into +z: the arc runs through +z
      const holder = new THREE.Group(); holder.rotation.y = -(a0 + GAP); holder.position.y = WIRE_Y; holder.add(arc); ringG.add(holder);
      [GAP, PI - GAP].forEach((t) => { const e = K.plain(new THREE.SphereGeometry(WIRE_R, 12, 8), mat); e.position.set(Math.cos(a0 + t) * RR, WIRE_Y, Math.sin(a0 + t) * RR); ringG.add(e); });
    });
    // the tabs: the wire flattened round the screw hole, countersunk side up (p6 do/don't)
    const TAB_X = [-RR, RR];
    TAB_X.forEach((x) => { const t = K.withEdges(new THREE.CylinderGeometry(0.8, 0.8, TAB_H, 24).scale(1, 1, 1.6), mat, 40); t.position.set(x, WIRE_Y, 0); ringG.add(t); });
    const trayG = new THREE.Group(); table.add(trayG);
    trayG.add(K.withEdges(new THREE.CylinderGeometry(22.5, 22.5, 0.5, 64).translate(0, TRAY_Y + 0.25, 0), mat, 40));
    // the rim as a 0.3 cm wall (a lathed rectangle): an open cylinder is one-sided, so its far half didn't render and the
    // tray read as a flat disc with only an edge line at the back (r7 demo)
    const rimProfile = [[22.2, 0], [22.5, 0], [22.5, 3.6], [22.2, 3.6], [22.2, 0]].map(([x, y]) => new THREE.Vector2(x, y));
    trayG.add(K.withEdges(new THREE.LatheGeometry(rimProfile, 64).translate(0, TRAY_Y, 0), mat, 40));
    // r10: the long screw runs from the node's top through B's bar into the node's lower half; a short one from the
    // block into B's bar, and from a tab into A's bar under the notch (its tip 0.2 cm under the bar: the drawn length). r9, parts page 4: both are countersunk hex heads of the same size, and 123451 is drawn 1.24 times
    // as long as 122202 overall (16.6 and 13.4 mm on the page). It was 1.7 times, with a wider head
    // r9 merge, the p4 drawing (A4, 1:1): both heads 6.3 mm across and the thread's crest about 3.3 mm (r 0.1). r 0.24
    // drew an 11.5 mm head on an 8 mm thread; the head is now set by headR
    const GL = { headR: 0.315, drawn: { headD: 0.63, src: "p4" } };
    const vLong = K.screw(1.58, 0.1, "hex", GL), vBot = K.screw(1.2, 0.1, "hex", GL);
    const vRing = TAB_X.map(() => K.screw(1.2, 0.1, "hex", GL));
    [vLong, vBot, ...vRing].forEach((s) => table.add(s));
    // the same key 100006 that turns the screws, steel as driverFor draws it. r9 merge: p4 draws it lying at a slant
    // (about 0.85 of its length); KNARREVIK's p6 draws it upright, 4.8 and 1.9 cm, 3 mm across flats: one size (keySize)
    const KEY = [4.8, 1.9, 0.17];
    const key = K.allenKey(1, M.steel, false, { size: KEY });
    const LONG_P = [0, NODE_TOP, 0], BOT_P = [0, CUP_TOP, 0];
    const ringP = TAB_X.map((x) => [x, WIRE_Y + TAB_H / 2, 0]);
    const place = (s, p) => { s.visible = true; s.position.set(...p); s.rotation.set(0, 0, 0); };

    function reset() {
      [vLong, vBot, ...vRing].forEach((s) => table.add(s)); // final(true) lends them to the frame and the ring for the demo
      table.position.set(0, 0, 0); table.rotation.set(0, 0, 0);
      fA.position.set(0, 0, 0); fA.rotation.set(0, 0, 0); fB.position.set(0, 0, 0); fB.rotation.set(0, PI / 2, 0);
      ringG.position.set(0, 0, 0); ringG.rotation.set(0, 0, 0); ringG.visible = true;
      trayG.position.set(0, 0, 0); trayG.rotation.set(0, 0, 0); trayG.visible = true;
      final(); [vLong, vBot, ...vRing].forEach((s) => { s.visible = false; s.scale.set(1, 1, 1); }); // seated pose, hidden (v112)
      if (key.parent) key.parent.remove(key);
    }
    // `demo`: the screws ride in with the part they fix (the crossing screws with frame A, the tab screws with the ring), so
    // the demo plays the manual's order: frames, ring, tray. Flying alone from above, the bottom screw fell through the top
    // crossing (r7)
    function final(demo) {
      place(vLong, LONG_P); place(vBot, BOT_P); vRing.forEach((s, i) => place(s, ringP[i]));
      if (!demo) return;
      table.updateMatrixWorld(true); fA.attach(vLong); fA.attach(vBot); vRing.forEach((s) => ringG.attach(s));
    }
    /** `delay`: when the drive loop starts (K.driveIn keeps the screw hidden until it comes in). */
    // r13 (decision 2): the ring and the tray wait on the floor where step 1 laid them, and are carried up, over the leg
    // tops and down into place when their step comes (they used to vanish in steps 2-4)
    const RING_AT = [56, -RING_Y + 0.6, -4], TRAY_AT = [-66, -TRAY_Y, 36]; // r14: the tray 14 cm nearer the camera (it was at z 22), so step 5 opens with it clear of the step number on a phone. r17 merge (audit: waiting parts cut by the step view): x -66, not -58, so step 4's wide view leaves it wholly out
    const aside = () => { ringG.position.set(...RING_AT); trayG.position.set(...TRAY_AT); };
    const RING_WIDE = [[28, 26, -2], 0.8]; // step 4: the ring on the floor and the frames in one view (x 34 put the left tab under the step number on a phone)
    /** Carries `part` from `from` straight up to `y`, across over its home, and down into it; returns the end time. */
    function liftOver(tl, part, from, y, at) {
      const home = part.position.toArray(), legs = [[from[0], y, from[2]], [home[0], y, home[2]], home];
      // K.carry runs from its start pose to the part's pose at call time, so the legs are built back to front
      let t = at + 1.0 + 1.0 + 0.8;
      [[from, 1.0], [legs[0], 1.0], [legs[1], 0.8]].reverse().forEach(([p0, d], i, arr) => {
        const to = i === 0 ? home : arr[i - 1][0];
        part.position.set(...to); t -= d; K.carry(tl, part, { p: p0 }, { at: t, duration: d, ease: "power1.inOut" });
      });
      return at + 2.8;
    }
    function driveScrew(s, p, lift = 7, delay = 0.5) {
      // K.driveIn: the step's tool, floor-safe strokes, the audit's turn checks
      place(s, p); s.userData.home = s.position.toArray(); s.userData.out = [0, lift, 0];
      K.driveIn(K.tl({ repeat: -1, repeatDelay: 0.6, delay }), [s], 0.2, 2.0);
    }
    const steps = [
      () => {
        ringG.position.set(...RING_AT); // 3 cm clear of the leg frames: closer, it grazed a leg as it dropped in
        trayG.position.set(...TRAY_AT);
        // lying flat, frame B on frame A: A rests on its node (BOSS_R proud of the frame's plane), B's bars on A's bars
        // r13: the channel takes the node's lowest point, so A rests on its block's face (CUP_D / 2)
        fA.rotation.set(-PI / 2, 0, 0); fA.position.set(-2, LIE, 24);
        fB.rotation.set(-PI / 2, 0, 0); fB.position.set(6, LIE + 2 * TR, 30);
        [vLong, vBot, ...vRing].forEach((s, i) => { s.visible = true; s.rotation.set(0, 0, PI / 2); s.position.set(-16 + i * 3, 0.3, 40); });
        // r16 merge (audit: box group under a tag): 8 cm nearer than the screws (it was at x 0, z 42, under the short screws'
        // tag set below their row)
        table.add(key); key.position.set(-6, 0.3, 50); key.rotation.set(PI / 2, 0, 0.4);
        K.dropIn([fA, fB, ringG, trayG, vLong, vBot, ...vRing, key], { lift: 40, gap: 0.06 });
        K.setShadow(150, 110, 0, 10);
        // r10 audit: each label on its parts (the frames' and ring's tags hung in the middle of them, the screws' 10 cm off).
        // r17 merge (audit: tag beside its own group): the short screws' tag right of their row; below it, on a phone it
        // sat by the key and the key's tag by the screws
        K.setLabels([{ html: "2x", at: [-2, 5, 24] }, { html: "1x", at: [56, 4, 19] }, { html: "1x", at: [TRAY_AT[0], 8, TRAY_AT[2]] }, { html: "1x<small>123451</small>", at: [-18, 0.3, 40], side: "left" }, { html: "3x<small>122202</small>", at: [-10, 0.3, 41.5], side: "right" },
          { html: "1x<small>100006</small>", on: key, side: "right" }]); // r15 (audit: tools in the box): the key had no tag. r16: the 3 hardware tags beside their parts (centred, they hid the screws and key)
        K.camTo([0, 6, 8], 0.58); // r17 merge: 0.58, not 0.62, so the tray at x -66 (TRAY_AT) stays in frame on a phone
      },
      ({ lang }) => {
        aside();
        const t = K.tl({ repeat: 0, delay: 0.2 });
        // r10: the bars cross at one height, so frame A is lowered onto B, its node and block over B's bars (it used to
        // swing B in under A's bars, a level below)
        t.from(fA.position, { y: 6, duration: 1.2, ease: "power2.out" });
        driveScrew(vLong, LONG_P, 8, 0.2 + 1.2); // r10 review: once frame A has landed (it came in at 0.7, mid-way down)
        K.spinArrow([0, NODE_TOP + 8, 0], 0.55);
        K.setShadow(70, 70);
        K.setLabels([{ html: "1x<small>123451</small>", at: [8, NODE_TOP - 4, 0] }]); // r14 (audit A4): under the node, below the key's turning arm
        K.camTo([0, TOP - 2, 0], 2.1);
      },
      () => {
        place(vLong, LONG_P); aside();
        // r11: manual 2 draws the block in a close-up inset, from above. Each loop opens on the bottom crossing, then the
        // camera closes on the block for the screw (it was the 2.1 overview only, the block a few pixels across)
        place(vBot, BOT_P); vBot.userData.home = vBot.position.toArray(); vBot.userData.out = [0, 7, 0];
        // r17 merge (audit: waiting parts cut by the step view): 2.5, not 2.1, so the ring waiting at RING_AT is wholly out
        // of the close view, not cut by its edge
        const OV = [[0, BOT + 2, 0], 2.5];
        K.driveFollow(K.tl({ repeat: -1, repeatDelay: 0.6, delay: 0.5 }), [vBot], { overview: OV, zoom: 4.5, up: 1.6 });
        K.spinArrow([0, CUP_TOP + 7, 0], 0.55);
        K.setShadow(70, 70);
        // on frame A's bar, the side away from the key's long arm (it ran out over the old spot, 7 cm to +x)
        K.setLabels([{ html: "1x<small>122202</small>", at: [-5, BOT + TR, 0] }]);
        K.camTo(...OV);
      },
      ({ st }) => {
        place(vLong, LONG_P); place(vBot, BOT_P); trayG.position.set(...TRAY_AT);
        const done = st.tasks[3];
        done.forEach((d, i) => d && place(vRing[i], ringP[i]));
        // the ring comes up off the floor before the first screw (its carry starts the step, so step 3's end pose matches)
        const first = !done.some(Boolean), up = first ? K.tl({ delay: 0.2 }) : null, carried = first ? liftOver(up, ringG, RING_AT, 12, 0) + 0.2 : 0;
        const a = nextIndex(done);
        K.tasks(ringP, done, a, 2.4, first ? { after: [up, carried - 0.2] } : undefined); K.setShadow(70, 70);
        // r15: on the first visit the tag waits with the rings for the ring to land (it named screws over an empty frame)
        K.setLabels([{ html: "2x<small>122202</small>", at: [0, TOP + 7, 0], ...(first ? { after: [up, carried - 0.2] } : {}) }]);
        // r17 merge (audit: waiting parts cut by the step view): 2.2, not 1.9: the tray waiting at TRAY_AT was cut by the
        // edge of the close view on the -x tabs
        const close = a >= 0 ? [[ringP[a][0] * 0.55, TOP, 0], 2.2] : [[0, TOP - 4, 0], 1.4];
        if (a >= 0) driveScrew(vRing[a], ringP[a], 7, carried + 0.3);
        // r17: on the first visit, open wide on the ring lying on the floor and the frames, then close on the tab as the
        // ring comes down (the close view alone had the ring lifted off screen for its first 1.2 s)
        if (first) { K.camTo(...RING_WIDE); K.follow(up, 1.9, ...close); } else K.camTo(...close);
      },
      () => {
        final();
        const t = K.tl({ delay: 0.3 });
        liftOver(t, trayG, TRAY_AT, 8, 0); // set down, not bounced (no overshooting eases on parts)
        K.setShadow(70, 70);
        // r14: open wide enough that the tray waiting on the floor shows whole (it sat cut off under the step number, on a
        // phone too), then close on the table as the tray comes across
        K.follow(t, 1.8, [0, 30, 0], 1.0);
        K.camTo([-24, 24, 10], 0.74);
      },
    ];
    return {
      root, spot: [125, 0, -55], view: 110, mat, reset, final, steps, decor: [], keySize: KEY,
      // frame A comes down onto B: its node and block cup B's bars
      pieces: () => [fB, [fA, [0, 1, 0], 0], ringG, trayG], center: [0, 26, 0], explode: 34, // the screws ride in final(true)
      boxParts: [[fA, fB], [ringG], [trayG], [vLong], [vBot, ...vRing], [key]], // the key leaves with reset(); r15: its row maps the step 1 model
      closeShot: [0, 28, 0, 1.0], badgeAt: [0, 66, 0], demoShadow: null,
    };
  }

  function buildLackShelf(K) {
    const { THREE, M, PI } = K;
    const mat = K.woodMat(PRODUCTS.lackshelf.finishes[0]);
    // Local origin: wall face (z = 0) at the shelf's underside (y = 0); the shelf sticks out towards +z.
    // Rail 139394 (manual p6-7): a 4.6 cm plate with two rows of holes, hidden in the shelf's back, rods at its mid-height
    // about 9 cm in from each end. The 5 wall screws: near each end and just inboard of each rod in the top row, the middle
    // one in the bottom row. The rods' holes for the locking screws are about 4 cm out from the plate.
    // r9, read off page 6 against the rail's length: in each row an oval 3 cm from the end, a 7.8 cm long slot beside the
    // rod, 2 ovals 13.6 and 17 cm from the end, then ovals at ±17 and 0 (9 ovals and 2 slots a row; it had 7 ovals). The
    // wall screws sit in the end ovals and the 17 cm ones (manual 2). The rods are about 1.8 cm across (page 6 against the
    // 4.6 cm rail, page 8 against the 5 cm shelf), with a collar at the plate; they were 1.1 cm
    // r9: manual 1-4 all look from the front-left (the shelf's left end nearest): the mirror of the default front-right view
    const LEFT = -1.3;
    const W = 110, T = 5, D = 26, ROD_X = 40, ROD_Y = 2.5, ROW = 1.3, RAIL_Z = 0.3, ROD_R = 0.9;
    const OVALS = [-46, -35.4, -32, -17, 0, 17, 32, 35.4, 46], SLOT_X = 40.5, SLOT_L = 7.8, LOCK_Z = RAIL_Z + 3.85;
    const HOLES = [[-46, ROD_Y + ROW], [-32, ROD_Y + ROW], [0, ROD_Y - ROW], [32, ROD_Y + ROW], [46, ROD_Y + ROW]];
    const root = new THREE.Group();
    const railG = new THREE.Group(); root.add(railG);
    const plate = K.block(98, 4.6, RAIL_Z, M.metal); plate.position.set(0, ROD_Y - 2.3, RAIL_Z / 2); railG.add(plate);
    [ROD_Y + ROW, ROD_Y - ROW].forEach((y) => {
      OVALS.forEach((x) => { const s = K.plain(new THREE.PlaneGeometry(1.2, 0.7), M.hole); s.position.set(x, y, RAIL_Z + 0.02); railG.add(s); });
      [-SLOT_X, SLOT_X].forEach((x) => { const s = K.plain(new THREE.PlaneGeometry(SLOT_L, 0.6), M.hole); s.position.set(x, y, RAIL_Z + 0.02); railG.add(s); });
    });
    [-ROD_X, ROD_X].forEach((x) => {
      const r = K.withEdges(new THREE.CylinderGeometry(ROD_R, ROD_R, 22, 18).translate(0, 11, 0), M.metal, 50); r.rotation.x = PI / 2; r.position.set(x, ROD_Y, RAIL_Z); railG.add(r);
      const c = K.withEdges(new THREE.CylinderGeometry(ROD_R + 0.3, ROD_R + 0.3, 0.4, 18).translate(0, 0.2, 0), M.metal, 50); c.rotation.x = PI / 2; c.position.set(x, ROD_Y, RAIL_Z); railG.add(c);
      // the cross hole the locking screw goes through (page 6), seen on the rod's top and underside
      [1, -1].forEach((sy) => { const h = K.plain(new THREE.CircleGeometry(0.3, 12), M.hole); h.rotation.x = -sy * PI / 2; h.position.set(x, ROD_Y + sy * (ROD_R + 0.01), LOCK_Z); railG.add(h); });
    });
    // pencil marks left from step 2, drilled in step 3
    const marks = HOLES.map(([x, y]) => { const m = pencilCross(K); m.position.set(x, y, RAIL_Z + 0.05); root.add(m); return m; });
    // r9: pan heads, as manual 2 draws them (the countersunk head is crossed out); they were countersunk cones
    const wallScrews = HOLES.map(() => { const s = K.screw(2.4, 0.2, "cross", { head: "pan" }); s.rotation.x = PI / 2; root.add(s); return s; });
    const shelf = K.block(W, T, D, mat); root.add(shelf);
    // the 2 bores in the shelf's back edge that take the rods (manual 3); a rod hides its bore once the shelf is on
    [-ROD_X, ROD_X].forEach((x) => { const h = K.plain(new THREE.CircleGeometry(ROD_R + 0.1, 16), M.hole); h.rotation.y = PI; h.position.set(x, ROD_Y, -D / 2 - 0.03); shelf.add(h); });
    const LOCK = [[-ROD_X, LOCK_Z], [ROD_X, LOCK_Z]];
    // r9: 109053 as page 6 draws it (24 mm long, a 7 mm countersunk head; it was 34 and 9 mm): it ends 0.8 cm into the rod
    const locks = LOCK.map(() => { const s = K.screw(2.0, 0.15); s.rotation.x = PI; root.add(s); return s; });
    // no styling props: the stage shows the object only
    const decor = [];
    const shelfHome = () => shelf.position.set(0, 0, D / 2);
    // r13 (decision 2): the shelf waits on the floor where step 1 laid it while the rail goes up (it was hidden in steps 2-3)
    const SHELF_FLOOR = [0, -40, 14], shelfDown = () => shelf.position.set(...SHELF_FLOOR);
    const placeWall = (i) => { const s = wallScrews[i]; s.visible = true; s.position.set(HOLES[i][0], HOLES[i][1], RAIL_Z + 0.04); s.rotation.set(PI / 2, 0, 0); }; // pan head standing on the rail (manual 2), 0.04 off it so the faces don't z-fight
    // wall contact points for K.wallFix, on the rail's face so the marks and holes read through its holes
    const wallPts = HOLES.map(([x, y]) => [x, y, RAIL_Z]);
    // the rail inside the shelf: its shadow showed through the shelf's underside as dark stripes
    const railShadow = (on) => railG.traverse((o) => { if (o.isMesh && !o.material.isMeshBasicMaterial) o.castShadow = on; });
    const placeLock = (i) => { const s = locks[i]; s.visible = true; s.position.set(LOCK[i][0], 0, LOCK[i][1]); s.rotation.set(PI, 0, 0); };

    function reset() {
      locks.forEach((s, i) => { root.add(s); placeLock(i); }); // final(true) lends them to the shelf for the demo; seated, then hidden below
      railG.position.set(0, 0, 0); railG.rotation.set(0, 0, 0); railG.visible = true; railShadow(true);
      shelfHome(); shelf.rotation.set(0, 0, 0); shelf.visible = true;
      [...marks, ...wallScrews, ...locks].forEach((o) => (o.visible = false));
      HOLES.forEach((_, i) => placeWall(i)); wallScrews.forEach((s) => (s.visible = false)); // home pose, hidden (v112)
      marks.forEach((m, i) => m.position.set(HOLES[i][0], HOLES[i][1], RAIL_Z + 0.05));
    }
    // wall screws stay out of the assembled shot: with no wall drawn their shafts stuck out of the shelf's back (BEKVÄM lesson)
    // `demo`: the locking screws ride in with the shelf. Flying alone, they came from above and passed down through it
    // to their seats on its underside (r7)
    function final(demo) {
      LOCK.forEach((_, i) => placeLock(i)); railShadow(false);
      if (!demo) return;
      root.updateMatrixWorld(true); locks.forEach((s) => shelf.attach(s));
    }
    const steps = [
      () => {
        shelfDown();
        // r13: the shelf lies right under the rail's spot, so the later steps keep it in frame on a phone; the rail lies in
        // front of it, flat on the floor (it hung 5 cm up, level with the shelf's top)
        railG.rotation.set(-PI / 2, 0, 0); railG.position.set(0, -40, 40);
        locks.forEach((s, i) => { s.visible = true; s.rotation.set(0, 0, PI / 2); s.position.set(-8 + i * 4, -40 + 0.3, 56); });
        K.dropIn([shelf, railG, ...locks], { lift: 30, gap: 0.08 });
        K.setShadow(150, 90, 0, 32, -40);
        K.setLabels([{ html: "1x", at: [0, -35, 14] }, { html: "1x<small>139394</small>", at: [-46, -36, 38] }, { html: "2x<small>109053</small>", at: [-6, -34, 60] }]);
        K.camTo([0, -34, 30], 0.95);
      },
      ({ lang }) => {
        // manual 1: the rail held on the wall, the level on it, a pencil mark through each of the 5 holes
        shelfDown();
        K.wallFix(K.tl({ repeat: -1, repeatDelay: 1.2, delay: 0.4 }), wallPts, { normal: [0, 0, 1], at: 0.3, drill: false, levelOffset: 1.55 }); // the level lies on the rail's top edge (manual 1)
        K.setLabels([{ html: ({ en: "↔ level", fr: "↔ de niveau", ar: "مستوي ↔" })[lang], at: [0, ROD_Y + 10, 2], dir: UI[lang].dir }]);
        K.camTo([0, ROD_Y, 6], 1.05, { up: 0.3, yaw: LEFT }); // nearly level: from above, the level hid the top row of holes
      },
      ({ st, lang }) => {
        // manual 2: the 5 marks drilled with the rail off the wall (first task), then the rail screwed on, one screw per task
        shelfDown();
        const done = st.tasks[2];
        done.forEach((d, i) => d && placeWall(i));
        const a = nextIndex(done);
        K.tasks(HOLES.map(([x, y]) => [x, y, 0.6]), done, a, 2.2);
        K.setLabels([{ html: ({ en: "Wall screws not included", fr: "Vis murales non fournies", ar: "الفيسات ديال الحيط ما جاوش معاها" })[lang], cls: "warn", at: a > 0 ? [HOLES[a][0], ROD_Y + 8, 4] : [0, SHELF_FLOOR[1] + T / 2 + 1, SHELF_FLOOR[2]], dir: UI[lang].dir }]); // r14 (audit A4): above the hole in the close-ups, as the driver hangs down from it; while the drill goes along the rail, on the shelf lying below (on the phone's narrow stage the wide tag covered the drill)
        if (a < 0) { K.camTo([0, ROD_Y, 6], 1.05, { yaw: LEFT }); return; }
        const s = wallScrews[a]; placeWall(a);
        s.userData.home = s.position.toArray(); s.userData.out = [0, 0, 6];
        const t = K.tl({ repeat: -1, repeatDelay: 0.8, delay: 0.4 });
        const close = [HOLES[a][0] * 0.9, HOLES[a][1], 2]; // the joint, not the 98 cm rail (v106)
        if (a === 0) {
          // the rail comes off the wall (step 2 ends with it held there) and waits below, out of the drill's way, while the
          // marks are drilled. It used to start the step already down there: a jump the manual doesn't draw (r7)
          const AWAY = { y: -14, z: 6 }, OFF = 1.2;
          t.fromTo(railG.position, { y: 0, z: 0 }, { ...AWAY, duration: 0.9, ease: "power2.inOut", immediateRender: false }, 0.2);
          // screws ticked out of order wait until the rail is back on the wall, or they float where it will be
          const early = wallScrews.filter((w, i) => done[i]); early.forEach((w) => (w.visible = false));
          marks.forEach((m) => { m.visible = true; m.position.z = 0.05; t.set(m, { visible: true }, 0); });
          // each pencil cross gives way to its hole as the drill bores it (review v122)
          const end = K.wallFix(t, HOLES.map(([x, y]) => [x, y, 0]), { normal: [0, 0, 1], at: OFF + 0.1, mark: false, marks });
          t.fromTo(railG.position, AWAY, { y: 0, z: 0, duration: 1.1, ease: "power2.out", immediateRender: false }, end);
          early.forEach((w) => t.set(w, { visible: false }, 0).set(w, { visible: true }, end + 1.1));
          const OV = [0, ROD_Y - 6, 6];
          // r16: each pass opens back on the overview; on a loop wrap the camera stayed on the screw's close-up and the
          // drill bored 4 of the 5 marks off screen
          K.follow(t, 0.62, OV, 0.98, { yaw: LEFT });
          K.follow(t, end + 1.3, close, 2.2);
          K.driveIn(t, [s], end + 1.9, 2.0);
          K.camTo(OV, 0.98, { yaw: LEFT }); // r13: the shelf waiting on the floor in frame too
        } else {
          K.driveIn(t, [s], 0.2, 2.0);
          K.camTo(close, 2.2, { yaw: LEFT });
        }
      },
      () => {
        HOLES.forEach((_, i) => placeWall(i));
        // r13: lifted off the floor to the rods' height (the carry sets its floor pose at once, so the start delay shows it there)
        const t = K.tl({ repeat: -1, repeatDelay: 1.4, delay: 0.3 });
        shelf.position.set(0, 0, D / 2 + 27); // far enough out that the lift clears the rod tips
        const up = K.carry(t, shelf, { p: SHELF_FLOOR }, { at: 0, duration: 1.2 });
        t.call(() => railShadow(true), null, 0.05).to(shelf.position, { z: D / 2, duration: 1.6, ease: "expo.inOut" }, up + 0.2).call(() => railShadow(false));
        K.setShadow(130, 40, 0, 20, -60);
        K.camTo([0, -12, 22], 0.85, { yaw: LEFT }); // r13: wide enough for the lift off the floor
      },
      ({ st }) => {
        HOLES.forEach((_, i) => placeWall(i)); railShadow(false);
        const done = st.tasks[4];
        done.forEach((d, i) => d && placeLock(i));
        const a = nextIndex(done);
        const pts = LOCK.map(([x, z]) => [x, -0.2, z]);
        K.tasks(pts, done, a, 2.4);
        if (a >= 0) {
          const s = locks[a]; placeLock(a);
          s.userData.home = s.position.toArray(); s.userData.out = [0, -6, 0];
          K.driveIn(K.tl({ repeat: -1, repeatDelay: 0.6, delay: 0.5 }), [s], 0.2, 2.0);
          K.camTo([LOCK[a][0] * 0.8, -3, 9], 1.8, { up: -0.5, yaw: LEFT }); // the screws go in from below: look at the underside
        } else K.camTo([0, 10, 14], 1.0, { yaw: LEFT });
        K.setLabels(LOCK.map(([x, z], i) => ({ html: String(i + 1), at: [x + 6, -1.5, z + 3] }))); // beside the ring, clear of the screwdriver below
      },
    ];
    return {
      root, spot: [75, 120, -150], view: 130, mat, reset, final, steps, decor,
      pieces: () => [railG, shelf], center: [0, 2, 13], explode: 24, // the locking screws ride in final(true)
      boxParts: [[shelf], [railG], locks],
      closeShot: [0, 6, 13, 1.0], badgeAt: [0, 34, 13], demoShadow: null,
    };
  }
  PRODUCTS.gladom.build = buildGladom; PRODUCTS.lackshelf.build = buildLackShelf;
