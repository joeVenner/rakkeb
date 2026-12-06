  // =====================================================================
  // Product build, batch 3: KALLAX shelving unit 77 × 147 (2 × 4 cubes).
  // Same contract as the other builds (see the comment above buildLack).
  // The unit is built upright inside `unit`; guided steps 0–3 lie it on its front
  // (front facing down, long axis along x, bottom towards +x) like the manual does.
  // =====================================================================
  function buildKallax(K) {
    const { THREE, M, PI } = K;
    const mat = K.woodMat(PRODUCTS.kallax.finishes[0]);
    const W = 77, H = 147, D = 39, T = 3.9, t = 1.5;
    const CW = (W - 2 * T - t) / 2, CH = (H - 2 * T - 3 * t) / 4;
    const colX = [-(t / 2 + CW / 2), t / 2 + CW / 2];
    const rowY = (j) => T + j * (CH + t); // floor of cube row j (0 = bottom)

    const root = new THREE.Group(), unit = new THREE.Group(); root.add(unit);
    const panel = (w, h, d, x, y) => { const m = K.block(w, h, d, mat); m.position.set(x, y, 0); unit.add(m); return m; };
    // manual 1 and 14 and the cover: the top and bottom run the full width and the long sides stand between them; the
    // screws go through the top and bottom into the ends of the sides
    const sideL = panel(T, H - 2 * T, D, -W / 2 + T / 2, T), sideR = panel(T, H - 2 * T, D, W / 2 - T / 2, T);
    const bottom = panel(W, T, D, 0, 0), top = panel(W, T, D, 0, H - T);
    // manual 2-11 and its parts overview (page 12): 3 shelves run the full inner width and the middle divider is 4 short
    // pieces, one per row of cubes, between the bottom, the shelves and the top (the shelf lines run unbroken at each cross)
    const shelves = [1, 2, 3].map((j) => panel(W - 2 * T, t, D, 0, rowY(j) - t));
    const mids = [0, 1, 2, 3].map((j) => panel(t, CH, D, 0, rowY(j)));

    // screws 104321 [side, end (0 bottom, 1 top), z]: 0–1 bottom → side R (manual 1), 2–7 the closing step (manual 14:
    // bottom → side L, top → both sides). Head on the end panel's outer face, the shaft through it into the side's end
    const SCREWS = [
      [1, 0, 10], [1, 0, -10],
      [-1, 0, 10], [-1, 0, -10], [-1, 1, 10], [-1, 1, -10], [1, 1, 10], [1, 1, -10],
    ];
    const SX = W / 2 - T / 2, headY = (end, out = 0) => (end ? H + 0.05 + out : -0.05 - out);
    // r9: page 10 is drawn 1:1 (the 100372 euro screw measures 13.7 mm): 104321 is 76 mm long (len 7.2: 7.6 head to
    // tip). r9 merge, measured on the page's vector drawing: the countersunk head 10.6 mm across, a smooth shank 5.3 mm
    // across from the head to about 20 mm down, then the thread, its crest the shank's width (r 0.165: crest 1.63 r).
    // It was r 0.27 with the head tied to it (13 mm) and an 8.8 mm thread
    const screws = SCREWS.map(([sx, end, z]) => { const s = K.screw(7.2, 0.165, "hex", { headR: 0.53, shankR: 0.265, thread: 0.73, drawn: { headD: 1.06, src: "p10" } }); unit.add(s); s.userData.home = [sx * SX, headY(end), z]; s.userData.out = [0, end ? 6 : -6, 0]; return s; }); // K.driveIn
    const placeScrew = (i, out = 0) => {
      const [sx, end, z] = SCREWS[i], s = screws[i];
      s.visible = true; s.position.set(sx * SX, headY(end, out), z); s.rotation.set(end ? 0 : PI, 0, 0); // shaft (-y) into the panel, head outside
    };
    // standing, the unit rests on its felt pads: PAD_H up (the pads' height), in final() and after step 5
    const PAD_H = 0.4;
    const pads = [[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([a, b]) => {
      const p = K.plain(new THREE.CylinderGeometry(1.6, 1.6, PAD_H, 6), M.linen); /* manual 15: hexagonal pads */ p.position.set(a * (W / 2 - 4), -PAD_H / 2, b * (D / 2 - 4)); unit.add(p);
      p.userData.home = [p.position.x, -PAD_H / 2, p.position.z]; p.userData.out = [0, -5, 0]; p.userData.rot = [0, 0, 0]; return p; // pressed on by hand (K.driveIn, null)
    });
    // r12: page 10 draws the pads as 2 sheets of 4 joined hexagons ("2x 10002300"; the box row says sheets too), and
    // manual 15 peels 4 off one sheet. Step 1 lays out the 2 sheets (the 4 loose pads it showed read as "4x"); the pads
    // pressed on in step 5 are the separate `pads` above. Hexes pointy along local z, 2 over 2 as drawn
    const HEX_A = Math.sqrt(3) * 1.6, HEX_C = [[0, 0], [HEX_A, 0], [HEX_A / 2, 2.4], [1.5 * HEX_A, 2.4]];
    const padSheets = [0, 1].map(() => {
      const g = new THREE.Group();
      HEX_C.forEach(([x, z]) => { const h = K.plain(new THREE.CylinderGeometry(1.6, 1.6, PAD_H, 6), M.linen); h.position.set(x - 0.75 * HEX_A, 0, z - 1.2); g.add(h); });
      g.visible = false; unit.add(g); return g;
    });
    // wall fixing, manual 16-19 and parts pages 10-11 (2026 print): in the back corner of each top cube, an angle 115753
    // (a 4-hole leaf screwed to the side panel's inner face with 2 small screws 100372, in the holes nearest the fold, and
    // a ribbed leaf with a big round hole, flush with the back edges). The wall screw goes through that hole, the flat
    // keyhole plate 103693 hooks over its head and the screw is tightened; an L cover cap is pressed on last.
    // Group origin: the side panel's inner face at the back edge, angle bottom
    const BR_H = 6, BR_Y = H - T - BR_H - 1.2, LEAF = 5, HOLE_IN = 2.7, HOLE_Y = BR_Y + BR_H / 2, HOLE_R = 1.0;
    const brackets = [1, -1].map((sx) => {
      const g = new THREE.Group();
      // moulded plastic (ribs and raised hole rims on page 11), so plain nylon, not the felt pads' linen (round 8)
      const side = K.block(0.25, BR_H, 4, M.nylon); side.position.set(-sx * 0.125, 0, 2); g.add(side);
      const wall = K.block(LEAF, BR_H, 0.2, M.nylon); wall.position.set(-sx * LEAF / 2, 0, 0.1); g.add(wall);
      // page 11 draws 4 holes in this leaf and manual 16 uses the 2 nearest the fold (addHoles drills those): the far
      // column stays empty, so it is drawn here (round 8)
      [1.0, BR_H - 1.0].forEach((y) => { const sp = K.plain(new THREE.CircleGeometry(0.23, 16), M.hole); sp.rotation.y = -sx * PI / 2; sp.position.set(-sx * 0.255, y, 2.9); g.add(sp); });
      const hole = K.plain(new THREE.CircleGeometry(HOLE_R, 24), M.hole); hole.position.set(-sx * HOLE_IN, BR_H / 2, 0.21); g.add(hole);
      // the ribs above and below the hole, as drawn on the leaf
      [0.6, 1.0, 1.4, BR_H - 1.4, BR_H - 1.0, BR_H - 0.6].forEach((y) => { const r = K.plain(new THREE.PlaneGeometry(LEAF - 1.2, 0.08), M.hole); r.position.set(-sx * (LEAF / 2 + 0.3), y, 0.205); g.add(r); });
      g.position.set(sx * (W / 2 - T), BR_Y, -D / 2); g.userData.home = g.position.toArray(); g.userData.out = [0, 0, 14]; g.userData.rot = [0, 0, 0]; g.userData.sx = sx; unit.add(g); return g;
    });
    // the wall points: the centre of each angle's big hole on the wall plane, in unit coords (the plates' homes)
    const WALL_PTS = brackets.map((b) => [b.userData.sx * (W / 2 - T - HOLE_IN), HOLE_Y, -D / 2]);
    // the same in root coords, the unit standing on its pads: the wall screws, the marks and the cameras
    const HOLE_YR = HOLE_Y + PAD_H, WALL_R = WALL_PTS.map(([x, y, z]) => [x, y + PAD_H, z]);
    // 4 small screws 100372 through the 4-hole leaf into the side panel, shaft (-y) towards the panel
    const smallScrews = brackets.flatMap((b) => [1.0, BR_H - 1.0].map((y) => {
      const sx = b.userData.sx, s = K.screw(1.0, 0.14); unit.add(s); // r9: 100372 on page 10 (1:1), 13.7 mm with a 6.6 mm head (it was 18 and 8 mm)
      s.userData.home = [sx * (W / 2 - T - 0.25), BR_Y + y, -D / 2 + 1.1]; s.userData.out = [-sx * 4, 0, 0]; s.userData.side = sx;
      s.userData.rot = [0, 0, sx * PI / 2]; return s;
    }));
    // keyhole plates 103693 (parts page 10): a flat plate, the keyhole's wide end low and its narrow slot up, a long slot
    // down each side. Seated against the ribbed leaf with the screw head in the narrow slot
    const PLATE_T = 0.12, PLATE_Z = -D / 2 + 0.2 + PLATE_T / 2, KEY_DROP = 1.5;
    const plates = WALL_PTS.map((p) => {
      const g = new THREE.Group(), f = PLATE_T / 2 + 0.005;
      g.add(K.block(3.0, 5, PLATE_T, M.metal)); g.children[0].position.y = -2.5;
      const wide = K.plain(new THREE.CircleGeometry(0.62, 20), M.hole); wide.position.set(0, -1.0, f); g.add(wide);
      const slot = K.plain(new THREE.PlaneGeometry(0.36, 1.9), M.hole); slot.position.set(0, -0.05, f); g.add(slot);
      [-1.2, 1.2].forEach((x) => { const sl = K.plain(new THREE.PlaneGeometry(0.22, 3.6), M.hole); sl.position.set(x, 0, f); g.add(sl); });
      // the head sits 0.5 up the narrow slot
      g.userData.home = [p[0], p[1] - 0.5, PLATE_Z]; unit.add(g); return g;
    });
    // wall screws (not included: chosen for the wall; manual 18 asks for a flat-backed head, not a countersunk one). In
    // root, not the unit: they stay in the wall while the unit is moved away. Head on the plate once tightened
    const wallScrews = WALL_R.map((p) => {
      // r8: a pan head (the copy's "pan-head wall screws"), standing 0.04 off the plate: flush faces z-fight
      const s = K.screw(4, 0.22, "slot", { head: "pan" }); s.userData.wall = true; /* into the wall: no hole in the product; slot heads, a flat screwdriver in manual 28-30 (round 6) */ root.add(s);
      s.userData.home = [p[0], p[1], p[2] + 0.2 + PLATE_T + 0.04]; s.userData.out = [0, 0, 5]; s.userData.rot = [PI / 2, 0, 0];
      s.userData.wallGap = 0.2 + PLATE_T + 0.04; // r12 review: head (home) to the undrawn wall at z -D/2, along the shaft (entryDepth, audit A6)
      return s;
    });
    // L cover caps (page 11, 115754 and colour variants), in the unit's finish: one leaf in front of the plate, one along
    // the 4-hole leaf. Pressed on by hand from the front
    const caps = brackets.map((b) => {
      // origin at the middle of the front leaf, so the cap is judged (and pushed) where it shows
      const sx = b.userData.sx, g = new THREE.Group(), cx = -sx * (0.3 + (LEAF + 0.4) / 2), cz = 1.9, by = -(BR_H + 0.8) / 2; // block origins sit at their bottom
      const front = K.block(LEAF + 0.4, BR_H + 0.8, 0.8, mat); front.position.set(0, by, 0); g.add(front); // clear of the wall screw head
      const along = K.block(0.85, BR_H + 0.8, 4.2, mat); along.position.set(-sx * 0.75 - cx, by, 2.4 - cz); g.add(along);
      g.userData.home = [b.position.x + cx, BR_Y + BR_H / 2, b.position.z + cz]; g.userData.out = [0, 0, 8]; g.userData.rot = [0, 0, 0]; unit.add(g); return g;
    });
    const seatSmall = () => {
      [...smallScrews, ...wallScrews].forEach((s) => { s.position.fromArray(s.userData.home); s.rotation.set(...s.userData.rot); });
      [...plates, ...caps].forEach((o) => { o.position.fromArray(o.userData.home); o.rotation.set(0, 0, 0); });
    };
    // wooden dowels 101339, 2 per joint near the front and back edges (manual 2-12). Seated half in each part (home on the
    // joint plane), `rot` along the joint's axis: 0-13 the 7 joints of manual 2-11 in build order (divider piece j onto
    // the face below it, shelf j onto side R), 14-21 manual 12 (the shelves' far ends into side L, the top divider piece
    // into the top panel)
    // r9: page 10 (1:1) draws 101339 50 mm long and 7 mm across (it was 30 by 8). Half in the 1.5 cm shelf's face, a
    // divider piece's dowel reaches 1 cm into the piece below: page 16 taps them into the shelf with that piece behind it
    const ZD = D / 2 - 5, ALONG_Y = [0, 0, 0], ALONG_X = [0, 0, PI / 2], DOWEL_L = 5;
    const JOINTS = [];
    [0, 1, 2, 3].forEach((j) => {
      JOINTS.push({ piece: mids[j], axis: "y", at: [0, rowY(j), 0] });
      if (j < 3) JOINTS.push({ piece: shelves[j], axis: "x", at: [W / 2 - T, rowY(j + 1) - t / 2, 0] });
    });
    const EDGE_J = [...shelves.map((s) => ({ piece: s, axis: "x", at: [-(W / 2 - T), s.position.y + t / 2, 0] })), { piece: mids[3], axis: "y", at: [0, H - T, 0] }];
    const dowels = [...JOINTS, ...EDGE_J].flatMap((jn) => [ZD, -ZD].map((z) => {
      const d = K.woodDowel(DOWEL_L, 0.38); unit.add(d);
      d.userData.home = [jn.at[0], jn.at[1], z]; d.userData.rot = jn.axis === "x" ? ALONG_X : ALONG_Y; d.userData.axis = jn.axis; d.userData.piece = jn.piece; return d;
    }));
    const hammer = K.hammer(0.8); unit.add(hammer); // manual 2-12: dowels tapped in
    const key = K.allenKey(0.8, M.charcoal, false, { crank: true }); // r8: the Z-shaped key 100001 (page 10). The step 1 layout only (manual page 10); reset() takes it off the stage
    // dowels stand along x out of a face, protruding towards -x: the hammer strikes +x, handle back towards -x
    const TAP_ROT = [0, 0, PI / 2], DOWEL_HALF = DOWEL_L / 2;
    // r12: a dowel's hand push starts with its near end 1.5 cm clear of the face (its centre sits on the joint plane at home)
    const DOWEL_PUSH = DOWEL_HALF + 1.5;

    // no decor: the stage shows the object only (ensureBuilt detached it anyway, round 7)

    // ---- poses ----
    const qUp = new THREE.Quaternion();
    // r10 viewpoint pass: manual 1-14 draw the lying unit with the bottom panel at the LEFT end and side R at the back. Lying on
    // its back with the bottom towards -x, the back-of-unit view had the bottom on the right (a mirror image). It lies on its
    // front now (the carcass has no back panel, so either face down reads the same), the bottom towards +x
    const qLie = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3(0, 0, 1), new THREE.Vector3(-1, 0, 0), new THREE.Vector3(0, -1, 0)));
    const LIE_POS = new THREE.Vector3(H / 2, D / 2, 0);
    const lie = () => { unit.quaternion.copy(qLie); unit.position.copy(LIE_POS); };
    const stand = () => { unit.quaternion.copy(qUp); unit.position.set(0, 0, 0); };
    /** Unit coords → root coords while lying (for labels, rings and the camera). */
    const L = ([x, y, z]) => [H / 2 - y, D / 2 - z, x];
    const panels = [sideL, sideR, bottom, top, ...mids, ...shelves];
    panels.forEach((m) => { m.userData.home = m.position.clone(); });
    const seatDowels = () => dowels.forEach((d) => { d.position.fromArray(d.userData.home); d.rotation.set(...d.userData.rot); });

    const wallParts = [...brackets, ...smallScrews, ...plates, ...caps];
    // the demo flies the hardware in with the panel it fixes to: each fitting rides in that panel while the demo plays
    // (final(true)), and reset() hands it back to the unit
    const sideOf = (sx) => (sx > 0 ? sideR : sideL);
    const carriers = [
      ...screws.map((s, i) => [s, sideOf(SCREWS[i][0])]), ...pads.map((p) => [p, bottom]), ...dowels.map((d) => [d, d.userData.piece]),
      ...brackets.map((b) => [b, sideOf(b.userData.sx)]), ...smallScrews.map((s) => [s, sideOf(s.userData.side)]),
      ...plates.map((p, i) => [p, sideOf(brackets[i].userData.sx)]), ...caps.map((c, i) => [c, sideOf(brackets[i].userData.sx)]),
    ];
    function reset() {
      carriers.forEach(([o]) => unit.add(o)); // local poses are set again below
      stand();
      panels.forEach((m) => { m.visible = true; m.position.copy(m.userData.home); m.rotation.set(0, 0, 0); });
      // screws back to their seat before hiding: a pose kept from step 4 read as a reset leak in step 5 (v112)
      SCREWS.forEach((_, i) => placeScrew(i));
      seatSmall();
      [...screws, ...pads, ...padSheets, ...wallParts, ...wallScrews, ...dowels, hammer].forEach((o) => (o.visible = false));
      seatDowels();
      brackets.forEach((b) => b.position.fromArray(b.userData.home)); pads.forEach((p) => p.position.fromArray(p.userData.home)); // step 6 / 5 tweens, killed mid-way
      brackets.forEach((b) => b.rotation.set(0, 0, 0)); pads.forEach((p) => p.rotation.set(0, 0, 0)); // the step 1 layout turns the pads flat
      if (key.parent) key.parent.remove(key);
    }
    // wall screws stay hidden: no wall, their shafts would stick out the back. The unit stands on its felt pads.
    // `demo` (showDemo, snapshots): the dowels show too (inside their joints, lit by the box row) and every fitting
    // rides in its panel for the fly-in
    function final(demo) {
      SCREWS.forEach((_, i) => placeScrew(i)); seatSmall(); seatDowels();
      brackets.forEach((b) => b.position.fromArray(b.userData.home)); pads.forEach((p) => { p.position.fromArray(p.userData.home); p.visible = true; });
      wallParts.forEach((b) => (b.visible = true)); wallScrews.forEach((s) => (s.visible = false));
      unit.position.y = PAD_H;
      if (!demo) return;
      dowels.forEach((d) => (d.visible = true));
      unit.updateMatrixWorld(true); carriers.forEach(([o, panel]) => panel.attach(o));
    }

    const steps = [
      () => {
        lie();
        // r11: page 9 (2 people, work on the carton) draws the boards lying flat in loose staggered piles; they stood on their
        // long edges, as the lying unit holds them. Each board is turned flat in the lying unit's frame (its thin side along
        // unit z, world up and down while it lies) and laid in a pile: [board, unit x, unit y, level in its pile]
        const flat = (a, b2, c) => new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(a, b2, c));
        const V = (x, y, z) => new THREE.Vector3(x, y, z);
        const FLAT_X = flat(V(0, 0, 1), V(0, 1, 0), V(-1, 0, 0)), FLAT_Y = flat(V(0, 1, 0), V(0, 0, 1), V(1, 0, 0)); // thin along x (sides, divider pieces) or y (top, bottom, shelves)
        const PILES = [[sideL, -72, 4.4, 0], [sideR, -66, 1.4, 1], [bottom, -20, 42, 0], [top, -16, 45, 1], [shelves[0], 30, 42, 0], [shelves[1], 34, 45, 1], [shelves[2], 38, 48, 2],
          [mids[0], -20, 100, 0], [mids[1], -16, 103, 1], [mids[2], 30, 100, 0], [mids[3], 34, 103, 1]];
        const thinX = (m) => m === sideL || m === sideR || mids.includes(m), thick = (m) => (m === sideL || m === sideR || m === bottom || m === top ? T : t);
        PILES.forEach(([m, x, y]) => { m.quaternion.copy(thinX(m) ? FLAT_X : FLAT_Y); m.position.set(x, y, 0); });
        // holes up (v132): K.holesUp turns each board about its own longest horizontal axis, in place (r11 merge: the local
        // workaround for its old world-x turn is gone)
        K.holesUp(panels);
        K.restOnFloor(...panels);
        PILES.forEach(([m, , , k]) => { m.position.z -= k * thick(m); }); // each on the board under it (unit -z is up while it lies)
        K.dropIn(panels, { z: "-=50", gap: 0.06 });
        dowels.slice(0, 6).forEach((d, i) => { d.visible = true; d.rotation.set(0, 0, PI / 2); d.position.set(W / 2 + 34, 40 + i * 4, D / 2 - 1); });
        screws.slice(0, 4).forEach((s, i) => { s.visible = true; s.rotation.set(0, 0, PI / 2); s.position.set(W / 2 + 40, 70 + i * 5, D / 2 - 1); });
        // manual pages 10-11 and the step body: the wall kit, the felt pads and the Allen key are in the box too (they
        // were missing from the layout, r6). Flat on the carton: the unit lies with its local -z up
        const X0 = W / 2 + 33, X1 = W / 2 + 45, kit = [];
        // r10: the unit lies front down now, so a part's +z face (the plates' slots, the angles' hole and ribs, the caps'
        // front) turns over to face up
        const FACE_UP = [PI, 0, 0];
        const lay = (o, x, y, rot = [0, 0, 0]) => { o.visible = true; o.rotation.set(...rot); o.position.set(x, y, D / 2 - 3); kit.push(o); };
        // r12 (audit A10): the rows 10-14 apart (they were 7-12): their 6 tags stacked up to 42 px off the parts
        // r13: still crowded on a phone (6 tags within 60 px). The wall kit is a 2 x 3 grid now, its second column 27 cm
        // nearer the camera (unit +x while it lies) and the rows 20 cm apart: [column A or B, row]
        // r17 merge (audit: tag beside its own group): rows 22 cm apart (20 set the small screws' tag on the keyhole plate)
        const XB = X0 + 27, RY = [104, 126, 148];
        brackets.forEach((b, i) => lay(b, [X0 + 2, X1 + 4][i], RY[0], FACE_UP));
        plates.forEach((p, i) => lay(p, [XB, XB + 12][i], RY[0], FACE_UP));
        caps.forEach((c, i) => lay(c, [X0 + 3, X1 + 3][i], RY[1], FACE_UP));
        smallScrews.forEach((s, i) => lay(s, XB - 2 + i * 4, RY[1], [0, 0, PI / 2]));
        padSheets.forEach((p, i) => lay(p, [X0 + 2, X1 + 3][i], RY[2], [PI / 2, 0, 0]));
        unit.add(key); lay(key, XB + 2, RY[2]);
        K.restOnFloor(...kit);
        K.dropIn(kit, { lift: 24, gap: 0.04 });
        K.setShadow(190, 160, 0, 0, 0.2);
        K.setLabels([
          // r11: on the top board of each pile (D / 2 is the floor while it lies)
          { html: "2x", at: L([-66, 72, D / 2 - 2 * T]) }, { html: "2x", at: L([-16, 45, D / 2 - 2 * T]) }, { html: "3x", at: L([38, 48, D / 2 - 3 * t]) }, { html: "4x", at: L([-16, 120, D / 2 - 2 * t]) },
          { html: "22x<small>101339</small>", at: L([W / 2 + 34, 52, D / 2 - 6]), side: "right" }, { html: "8x<small>104321</small>", at: L([W / 2 + 40, 84, D / 2 - 6]) },
          { html: "2x<small>115753</small>", at: L([X0 - 0.5, RY[0] - 3, D / 2 - 4]), side: "above" }, // r10 audit: on a piece (they sat in the gaps)
          // r11: the small screws' label sat behind a // comment and never showed; the plates, caps, pads and key had none
          // r16 (audit: tags over their parts): the small parts' tags beside them, not centred on them
          // the wall kit is a 160 x 70 px cluster on desktop: the far row's tags above it, the near row's and the key's below
          // it (on a phone the key's tag above it was stacked onto the key); the dowels' tag beside their row's end. r17 merge
          // (audit: tag beside its own group): the caps' tag right of them; above, the stacker set it over the pads' tag
          { html: "4x<small>100372</small>", at: L([XB + 4, RY[1], D / 2 - 1]), side: "below" }, { html: "2x<small>103693</small>", at: L([XB, RY[0] + 1, D / 2 - 1]), side: "below" },
          { html: "2x<small>115754</small>", at: L([X0 + 3, RY[1], D / 2 - 2]), side: "right" }, { html: "2x<small>10002300</small>", at: L([X0 + 2, RY[2], D / 2 - 1]), side: "above" }, { html: "1x<small>100001</small>", at: L([XB + 2, RY[2], D / 2 - 1]), side: "below" },
        ]);
        K.camTo([0, 4, 14], 0.76); // r11: the boards lie flat now: lower and a little closer
      },
      () => {
        lie(); [sideL, top, ...mids, ...shelves].forEach((o) => (o.visible = false));
        K.from(bottom.position, { z: -40, duration: 1, delay: 0.2, ease: "expo.out" }); // from above: unit -z is up while it lies
        // both screws, one after the other, once the bottom panel is in (the second used to sit there undriven)
        placeScrew(0); placeScrew(1);
        // the screws were 1.3% of the half-unit view (v112): each loop opens on it, then closes on the corner
        const tl = K.tl({ repeat: -1, repeatDelay: 0.8, delay: 0.4 }), ov = L([W / 4, 30, 0]);
        // r10: manual 1 has the bottom panel at the left end, as manual 2-14 do: from the open side, side R at the back
        const OV_YAW = { yaw: K.yawToward([-0.6, 0, -1]) };
        K.follow(tl, 0.62, ov, 0.85, OV_YAW);
        // the heads are on the bottom's outer face, which points to +x while the unit lies: look from that end
        K.follow(tl, 1.4, L([SX, 0, 0]), 1.9, { yaw: K.yawToward([1, 0, 0.45]) });
        K.driveIn(tl, [screws[0], screws[1]], 1.4, 1.1, "allen");
        K.setShadow(170, 100, 0, 20, 0.2);
        K.setLabels([{ html: "2x<small>104321</small>", at: L([SX - 22, -0.2, 0]) }]); // r11: on the bottom panel's outer face, level with the middle of the 2 screws and 24 cm from each, clear of the key's sweep
        K.camTo(ov, 0.85, OV_YAW);
      },
      () => {
        lie(); [sideL, top].forEach((o) => (o.visible = false));
        // the bottom-to-side-R joint made in step 2 keeps its 2 screws (reset() hides them; the carry-over audit)
        placeScrew(0); placeScrew(1);
        // manual 2-11: from the bottom up, a divider piece onto 2 dowels in the face below it, then a shelf onto 2 dowels
        // in side R, and so on (7 pieces). Each piece comes down clear of the dowel tips, then pushes on along them
        const tl = K.tl({ repeat: -1, repeatDelay: 1.6, delay: 0.3 });
        const PUSH = 30, BACK_END = K.yawToward([-0.6, 0, -1]);
        // manual 2-11 draw a "2x 101339" inset before every piece: per joint, the camera on the joint, its 2 dowels tapped
        // in (2 blows from 0.6 proud for the first 2 joints, then 1 blow from 0.8 proud), then the piece pushed on. Before,
        // the side R dowels for shelves 2-3 sat there from the start and the divider dowels popped into each shelf (r6)
        let at = 0.2;
        JOINTS.forEach((jn, k) => {
          const pair = dowels.slice(2 * k, 2 * k + 2), ax = jn.axis, sgn = ax === "x" ? -1 : 1, kk = ax === "x" ? 0 : 1; // free end towards -x (side R) or +y
          const [strikes, proud] = k < 2 ? [2, 0.6] : [1, 0.8];
          // both dowels of the joint (29 cm apart) in one close view, from the open end and behind, where nothing blocks
          K.follow(tl, at + 0.05, L(jn.at), 2.2, { yaw: ax === "x" ? BACK_END : K.yawToward([-1, 0, -0.6]) });
          // r12: each dowel is pushed into its hole by hand from outside the face (it used to appear already 3/4 in, as the
          // hammer came down), stopping `proud` short; then the blows drive it home
          pair.forEach((d) => {
            const o = [0, 0, 0]; o[kk] = sgn * DOWEL_PUSH;
            d.rotation.set(...d.userData.rot); d.position.fromArray(d.userData.home); d.userData.out = o;
          });
          K.driveIn(tl, pair, at, 0.45, null, { stopShort: proud });
          at += 0.9;
          pair.forEach((d) => {
            const h = d.userData.home;
            // the face meets the dowel's free end as it stands before each blow; the blow drives it to `left`
            const before = strikes === 2 ? [proud, proud / 2] : [proud], left = strikes === 2 ? [proud / 2, 0] : [0];
            const ends = before.map((o) => { const e = [...h]; e[kk] += sgn * (o + DOWEL_HALF); return e; });
            at = K.tap(tl, hammer, ends, { at, strikes, lift: 4, beat: 0.3, rot: ax === "x" ? TAP_ROT : [0, 0, 0], drive: [d.position, ax, left.map((o) => h[kk] + sgn * o)] }) + 0.05;
          });
          const o = jn.piece, st = at + 0.15, hx = o.userData.home.x, hy = o.userData.home.y;
          o.visible = false; tl.set(o, { visible: true }, st);
          // pushed straight along the dowels from the open end, as the arrows on manual 2-11 draw it: a shelf along its
          // length onto side R, a divider piece down the unit onto the face below. Parked from 0 (hidden), so it never
          // jumps across a dowel when it shows
          const along = ax === "x" ? "x" : "y", home = ax === "x" ? hx : hy, from = ax === "x" ? hx - PUSH : hy + PUSH;
          tl.set(o.position, { [along]: from, z: 0 }, 0).to(o.position, { [along]: home, duration: 1.0, ease: "power2.out" }, st);
          at = st + 1.0 + 0.6; // the next follow leaves once the piece is home
        });
        K.follow(tl, at, [0, 18, 6], 0.66, { yaw: BACK_END }); // back out on the 7 pieces
        K.setShadow(190, 100, 0, 20, 0.2);
        K.setLabels([{ html: "14x<small>101339</small>", at: L([W / 2 + 6, H * 0.62, -D / 2 - 2]) }]);
        // from behind and the bottom's end: side R's inner face and the bottom's face (where the blows land) both in view
        K.camTo([0, 18, 6], 0.66, { yaw: BACK_END }); // the old "↓" label went: the pieces now slide in level, not down
      },
      ({ st }) => {
        lie();
        const done = st.tasks[3];
        // manual 12: 8 edge dowels, half in: 6 out of the shelves' far ends towards the second side panel, 2 out of the top
        // divider piece towards the top panel
        const edge = dowels.slice(14);
        edge.forEach((d) => { d.visible = true; d.rotation.set(...d.userData.rot); d.position.fromArray(d.userData.home); });
        let introEnd = 0, introAfter = null;
        if (done.every((d) => !d)) {
          // first visit: each edge dowel pushed in by hand, then tapped home, then the second side and the top go on
          const tl = K.tl({ delay: 0.2 });
          let at = 0;
          // r12: watched from behind, where their free ends face (the step camera turns to the screws only at the end)
          K.follow(tl, 0.05, [0, 20, 6], 0.9, { yaw: PI });
          edge.forEach((d) => {
            const h = d.userData.home, ax = d.userData.axis, sgn = ax === "x" ? -1 : 1, k = ax === "x" ? 0 : 1;
            // r12: pushed in from outside the face, stopping 0.8 short (it appeared 0.8 proud as the hammer came down),
            // then 2 blows, as step 3 taps its first joints
            const o = [0, 0, 0]; o[k] = sgn * DOWEL_PUSH; d.userData.out = o;
            K.driveIn(tl, [d], at, 0.45, null, { stopShort: 0.8 }); at += 0.75; // the fingertip lifts off before the hammer comes
            const ends = [0.8, 0.4].map((p) => { const e = [...h]; e[k] += sgn * (p + DOWEL_HALF); return e; });
            at = K.tap(tl, hammer, ends, { at, strikes: 2, lift: 4, beat: 0.3, rot: ax === "x" ? TAP_ROT : [0, 0, 0], drive: [d.position, ax, [0.4, 0].map((p) => h[k] + sgn * p)] }) + 0.05;
          });
          // the panels wait off stage, hidden, until the dowels are in
          top.visible = false; sideL.visible = false;
          // manual 13-14: the second long side goes onto the edge dowels first, then the top panel closes the end
          tl.set(sideL, { visible: true }, at + 0.1).from(sideL.position, { x: -W / 2 - 40, duration: 1, ease: "expo.out" }, at + 0.1)
            .set(top, { visible: true }, at + 0.9)
            // the top comes down clear of the divider's 2 dowels, then pushes on along them (manual 14)
            .set(top.position, { y: H - T + DOWEL_HALF + 1.1, z: -50 }, 0).to(top.position, { z: 0, duration: 0.8, ease: "expo.out" }, at + 0.9)
            .to(top.position, { y: H - T, duration: 0.45, ease: "power2.out" }, at + 1.7);
          introEnd = 0.2 + tl.duration();
          // r14 (audit A4, A5): the screws' label once the hammer is put away, the rings once the top has landed
          introAfter = { label: [tl, at + 0.9], rings: [tl, at + 2.2] };
          // the edge dowels face away from the front view: watch them from behind, then face the side of the screw
          // being driven (screws 3-6 go into the far side once the unit lies flat: the old turn to the front hid them)
          tl.call(() => K.camTo([0, 20, 6], 0.9, { yaw: screwYaw() }), [], at + 0.9);
        }
        placeScrew(0); placeScrew(1);
        done.forEach((d, i) => d && placeScrew(i + 2));
        const a = nextIndex(done);
        // the heads are on the bottom's (+x while lying) and the top's (-x) outer faces: look from that end
        function screwYaw() { return a >= 0 ? K.yawToward([SCREWS[a + 2][1] ? -1 : 1, 0, 0.45]) : 0; } // hoisted: the intro's call above uses it
        // one ring per screw, at its head (the 2 of a corner used to share one point on the front edge)
        const pts = SCREWS.slice(2).map(([sx, end, z]) => L([sx * SX, headY(end, 1), z]));
        K.tasks(pts, done, a, 6, introAfter ? { after: introAfter.rings } : {});
        if (a >= 0) {
          // K.driveIn like step 2: the shared key, floor-safe strokes and the audit's turn checks
          const dt = K.tl({ repeat: -1, repeatDelay: 0.6, delay: 0.4 });
          // the whole unit on screen left the screw at 1.4% of the view (v112): open on it, then close on the screw
          const [sx, end, z] = SCREWS[a + 2], yaw = { yaw: screwYaw() };
          K.follow(dt, 0.62, [0, 20, 6], 0.9, yaw);
          K.follow(dt, 1.4, L([sx * SX, headY(end), z]), 1.9, yaw);
          placeScrew(a + 2); K.driveIn(dt, [screws[a + 2]], 1.4, 2.0, "allen");
          // not into the side panel before it is on: the screw and its key wait hidden until the intro ends
          if (introEnd) dt.delay(introEnd + 0.2); // K.driveIn keeps the screw hidden until its turn
        }
        K.camTo([0, 20, 6], 0.9, { yaw: introEnd ? PI : screwYaw() });
        K.setShadow(190, 100, 0, 0, 0.2);
        K.setLabels([{ html: "6x<small>104321</small>", at: L([0, H + 6, -D / 2 - 4]), ...(introAfter ? { after: introAfter.label } : {}) }]);
      },
      () => {
        final(); [...wallParts, ...wallScrews].forEach((o) => (o.visible = false));
        lie();
        // manual 15-16: the pads are pressed onto the bottom panel while the unit still lies on its front (local -y is the
        // bottom face), then it is stood up onto them. The engine keeps the lowest edge on the floor, and the unit ends
        // resting on the pads, 0.4 cm up, as a real one does
        const t = K.tl({ repeat: -1, repeatDelay: 1.6, delay: 0.5 });
        // the bottom face points to +x while it lies: look at it from that end, then back out for the stand-up
        K.follow(t, 0.05, [H / 2, 18, 0], 1.3, { yaw: K.yawToward([1, 0, 0.35]) });
        K.driveIn(t, pads, 0.6, 0.4, null); // pressed on by hand: the fingertip pushes each one
        K.follow(t, 2.4, [0, 60, 0], 0.62, { yaw: 0 });
        // r10 merge: manual 15 stands it in 2 turns, onto its bottom end (about the world z axis), then round to face the
        // viewer (about y). One slerp qLie -> qUp was a single 120 degree tumble about a diagonal axis
        const qEnd = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), -PI / 2).multiply(qLie);
        K.turnChain(t, unit, [qLie, qEnd, qUp], { at: 2.8, duration: 1.1, gap: 0.15, ends: [null, [0, 0]] });
        // the soft contact shade follows the footprint as it stands up: the engine's auto shade (r8; a hand-made tween before)
        K.setShadow("auto");
        // r8: the pad label marks the lying pose's bottom face, so it goes once the stand-up starts
        K.setLabels([{ html: "4x<small>10002300</small>", at: L([0, -6, -D / 2 - 4]), until: [t, 2.8] }]);
        K.camTo([0, 60, 0], 0.62);
      },
      ({ st, lang }) => {
        // manual 16-19 as 3 tasks: (16) the angles in, (17-18) mark through them, move the unit away and drive the wall
        // screws (the manual draws no drill, here or on its tools page: the screws go in at the marks), (19) push the unit back onto the screws, hook the keyhole plates on, tighten, press the caps on
        final(); [...wallParts, ...wallScrews].forEach((o) => (o.visible = false));
        const done = st.tasks[5], a = nextIndex(done);
        // a task's parts show once it and the tasks it needs are done (RAST's topIn / railsIn): ticked out of order, the
        // plates and caps would hang on nothing. The wall screws are in the wall once marked and driven, or once hooked on
        const anglesIn = done[0], screwsIn = done[1] || done[2], platesIn = done[0] && done[1] && done[2];
        if (anglesIn) [...brackets, ...smallScrews].forEach((o) => (o.visible = true));
        if (platesIn) [...plates, ...caps].forEach((o) => (o.visible = true));
        if (screwsIn) wallScrews.forEach((o) => (o.visible = true));
        const LOW = 0.05, FRONT = K.yawToward([0, 0, 1]), OV = [[0, H - 22 + PAD_H, 0], 2.0, { yaw: FRONT, up: 0.3 }];
        const OV_AWAY = [[-48, 95, 20], 0.6, { yaw: FRONT }]; // the unit aside and the wall points both in view
        const AWAY = { x: -95, z: 50 }; // aside and forward: not between the camera and the wall points
        // the angle's corner, seen from across its cube (the heads face into it) and low, under the top panel
        const side = (sx) => ({ yaw: K.yawToward([-sx * 0.6, 0, 1]), up: LOW });
        // each ring at the middle of its own work, between the 2 top cubes: (1) the angles, in the back corners; (2) the
        // marks and wall screws, on the wall plane behind the back edge; (3) the plates hanging from the heads, lower down.
        // Heights 2 and 4 apart with radius 3: each ring's click target is the front one where the ring is drawn. (3) sat 5 under,
        // 4.9 cm from its plates, screws and caps once the ring check stopped counting the whole unit as work (round 7 review)
        // wall work at a low pitch: the rings stand facing the camera (face) so they read as rings, not edges (v124)
        const rings = [[0, HOLE_YR + 2, -D / 2 + 2.5], [0, HOLE_YR, -D / 2 + 0.5], [0, HOLE_YR - 4, -D / 2 + 1.5]], RING_R = 3; // (2) between the wall screw heads, not 5 cm inside the wall (r7)
        K.setShadow(110, 60, 0, 0, 0.2);
        if (a < 0) {
          K.tasks(rings, done, a, RING_R, { face: [0, 0, 1] });
          // all done: the unit on the wall, from the front
          K.setLabels([{ html: ({ en: "Fixed to the wall", fr: "Fixée au mur", ar: "مثبتة فالحيط" })[lang], at: [0, H + 16, 0], dir: UI[lang].dir }]);
          K.camTo([0, 74, 0], 0.7);
          return;
        }
        const tl = K.tl({ repeat: -1, repeatDelay: 1.0, delay: 0.3 });
        K.setLabels([{ html: ({ en: "Fix to the wall: tip-over risk", fr: "Fixer au mur : risque de basculement", ar: "ثبتها فالحيط: تقدر تطيح" })[lang], cls: "warn", at: [0, H + 16, 0], dir: UI[lang].dir }]);
        if (a === 0) {
          // r17 merge (audit: ring hidden): shown from the first corner close-up; on the overview it lay under the top panel
          K.tasks(rings, done, a, RING_R, { face: [0, 0, 1], after: [tl, 1.6] });
          // manual 16: each angle pushed into the back corner of its top cube by hand, then 2 small screws 100372 into the
          // side panel through the holes nearest the fold, with the screwdriver
          // r16: each pass opens on the overview (on a loop wrap the camera stayed on the second angle's close-up while
          // the first was pushed in off screen)
          K.follow(tl, 0.62, OV[0], OV[1], OV[2]);
          K.driveIn(tl, brackets, 0.2, 0.5, null);
          let at = 1.6;
          [1, -1].forEach((sx) => {
            const g = smallScrews.filter((s) => s.userData.side === sx);
            K.follow(tl, at, [sx * (W / 2 - T - 0.3), HOLE_YR, -D / 2 + 1.5], 2.6, side(sx));
            K.driveIn(tl, g, at + 0.6, 0.6, "phillips");
            at += 0.6 + 0.6 + 0.75 + 0.6;
          });
          K.setLabels([{ html: "4x<small>100372</small>", at: [0, H - T - 3, -D / 2 + 4] }]);
          K.camTo(...OV);
          return;
        }
        if (a === 1) {
          // manual 17: the unit against the wall; per angle, the level held plumb on the outer side panel (`plumb`) while the
          // pencil marks the wall through the big hole
          let at = 0.7;
          brackets.forEach((b, i) => {
            K.follow(tl, at - 0.1, [WALL_R[i][0], HOLE_YR, -D / 2 + 2], 2.4, { yaw: FRONT, up: LOW });
            const sx = b.userData.sx;
            at = K.wallFix(tl, [WALL_R[i]], { normal: [0, 0, 1], at, drill: false, lean: -0.5, plumb: { at: [sx * W / 2, HOLE_YR - 12, -D / 2 + 8], face: [sx, 0, 0], len: 40 } }) + 0.2;
          });
          // manual 18: the unit moved away, the wall screws driven in at the 2 marks with their heads left out
          // r14 (audit A5): the rings go while the unit is away from the wall: they sit on its angles and back edge
          // r17 merge (audit: ring hidden): shown from the first close-up; on the overview it lay under the top panel
          K.tasks(rings, done, a, RING_R, { face: [0, 0, 1], after: [tl, 0.7], away: [tl, at + 0.1] });
          const unitAway = at;
          tl.fromTo(unit.position, { x: 0, z: 0 }, { x: AWAY.x, z: AWAY.z, duration: 1.2, ease: "power2.inOut", immediateRender: false }, at);
          at += 1.3;
          K.follow(tl, at, [0, HOLE_YR, -D / 2], 1.5, { yaw: FRONT });
          K.driveFollow(tl, wallScrews, { at: at + 0.4, tool: "flat", zoom: 2.4, yaw: FRONT });
          // r15 (audit A6): shown once both marks are on the wall; from 0 it hung on the undrawn wall over nothing
          K.setLabels([{ html: "2x", at: [WALL_R[1][0], HOLE_YR + 8, -D / 2], after: [tl, unitAway] }]); // r10 audit: over a wall screw (it hung mid-wall, 32 cm from both)
          K.camTo(...OV_AWAY);
          return;
        }
        // manual 19: the unit pushed back (aside first, then straight back so the heads pass through the big holes)
        unit.position.set(AWAY.x, PAD_H, AWAY.z); wallScrews.forEach((o) => (o.visible = true));
        tl.fromTo(unit.position, { x: AWAY.x }, { x: 0, duration: 1.0, ease: "power2.inOut", immediateRender: false }, 0.2)
          .fromTo(unit.position, { z: AWAY.z }, { z: 0, duration: 1.0, ease: "power2.out", immediateRender: false }, 1.2);
        const back = 2.3;
        // r16: each pass opens wide on the unit coming back (on a loop wrap it slid in under the last plate's close-up)
        K.follow(tl, 0.62, OV_AWAY[0], OV_AWAY[1], OV_AWAY[2]);
        K.tasks(rings, done, a, RING_R, { after: [tl, back], face: [0, 0, 1] });
        // the keyhole plate's wide end over the head, then down so the head sits in the narrow slot; the screw tightened
        // through it, then the cap pressed on
        let at = back + 0.3;
        plates.forEach((pl, i) => {
          const h = pl.userData.home, sx = brackets[i].userData.sx;
          K.follow(tl, at, [WALL_R[i][0], HOLE_YR, -D / 2 + 1], 2.6, side(sx));
          // by hand, in two pushes: on along -z with the wide end over the head, then down onto it
          pl.userData.home = [h[0], h[1] + KEY_DROP, h[2]]; pl.userData.out = [0, 0, 5];
          K.driveIn(tl, [pl], at + 0.5, 0.5, null);
          pl.userData.home = h; pl.userData.out = [0, KEY_DROP, 0];
          // r8: pushed down from the front: from above, the finger went through the top panel just over the plate
          pl.userData.pressDir = [0, 0.4, 1];
          K.driveIn(tl, [pl], at + 1.0, 0.5, null);
          delete pl.userData.pressDir;
          K.tighten(tl, [wallScrews[i]], at + 1.5, 0.6, "flat");
          K.driveIn(tl, [caps[i]], at + 2.3, 0.5, null);
          at += 3.3;
        });
        // r15 (audit A6): once the unit is back at the wall (it named the plates where the unit would be)
        K.setLabels([{ html: "2x<small>103693</small>", at: [0, H - T - 3, -D / 2 + 4], after: [tl, back] }]);
        K.camTo(...OV_AWAY);
      },
    ];
    return {
      root, spot: [-138, 0, 0], view: 190, mat, reset, final, steps, decor: [], demoSpin: 0.25, // big panels: a full spin swept them through each other
      workSurface: () => {},
      keyShape: "crank", // r8: the turning key is the Z-shaped 100001 page 10 draws
      // the demo flies them in the manual's order (1-14): the bottom and side R, the divider pieces and shelves from the
      // bottom up, then side L and the top. The sides came first, so every shelf flew in through side L (r7)
      pieces: () => [bottom, sideR, mids[0], shelves[0], mids[1], shelves[1], mids[2], shelves[2], mids[3], sideL, top], center: [0, H / 2, 0], explode: 46,
      boxParts: [[sideL, sideR], [top, bottom], shelves, mids, screws, dowels, smallScrews, brackets, plates, caps, [...padSheets, ...pads], [key]], // r15: the key maps its step 1 model
      closeShot: [0, 74, 0, 1.0], badgeAt: [0, H + 12, 0], demoShadow: null,
    };
  }
  PRODUCTS.kallax.build = buildKallax;
