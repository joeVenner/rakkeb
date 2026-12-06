  // =====================================================================
  // Product build, batch 12: VITTSJÖ laptop table. Same contract as the other builds (see above buildLack).
  // Local origin: floor, centre of the table, front +z. A C-shaped steel frame: the 4 uprights stand at the back,
  // the base and top frames run the full depth. Tubes are 2 cm square.
  // =====================================================================
  function buildVittsjo(K) {
    const { THREE, M, PI } = K;
    const mat = K.woodMat(PRODUCTS.vittsjo.finishes[0]);
    const W = 35, D = 55, T = 2, FOOT = 1, X = W / 2 - T / 2, ZE = D / 2 - T / 2;
    const BASE_Y = FOOT, TOP_Y = 62.3, UP_LEN = TOP_Y - (BASE_Y + T);
    // upright order matches the step subs: left back, left front, right back, right front
    // manual 2-3: about 10.5 cm between the 2 uprights of a side (measured on the rail against its 55 cm length)
    const UP = [[-1, -26.5], [-1, -16], [1, -26.5], [1, -16]];
    const root = new THREE.Group(), table = new THREE.Group(); root.add(table);
    const glassMat = M.glass.clone(); glassMat.opacity = 0.45; glassMat.depthWrite = false; glassMat.onBeforeCompile = M.glass.onBeforeCompile;

    /**
     * A stub as folded sheet (manual p5 inset): a 1.6 cm hollow square section, wall 1.2 mm, whose 2 edges meet in a
     * seam at the corner (cx, cz) (signs, frame space), 4.6 cm tall from y = 0, with a 4 mm collar that narrows to 75 %
     * (the drawn chamfer) on top. Returns a group: body and collar, each edged.
     */
    function stubSection(cx, cz) {
      const h = 0.8, t = 0.12, gap = 0.05, u = cx, v = -cz; // shape (u, v) -> frame (x, -z) after rotateX(-PI / 2)
      const P = [[h, h - gap], [h, -h], [-h, -h], [-h, h], [h - gap, h], [h - gap, h - t], [-h + t, h - t], [-h + t, -h + t], [h - t, -h + t], [h - t, h - gap]];
      const shape = new THREE.Shape(P.map(([a, b]) => new THREE.Vector2(a * u, b * v)));
      const g = new THREE.Group();
      const body = new THREE.ExtrudeGeometry(shape, { depth: 4.6, bevelEnabled: false }).rotateX(-PI / 2);
      const collar = new THREE.ExtrudeGeometry(shape, { depth: 0.4, bevelEnabled: false }).rotateX(-PI / 2);
      const pos = collar.attributes.position;
      for (let k = 0; k < pos.count; k++) { const f = 1 - 0.25 * (pos.getY(k) / 0.4); pos.setXYZ(k, pos.getX(k) * f, pos.getY(k), pos.getZ(k) * f); }
      collar.computeVertexNormals(); collar.translate(0, 4.6, 0);
      g.add(K.withEdges(K.worldUVs(body), mat, 40), K.withEdges(K.worldUVs(collar), mat, 40));
      return g;
    }
    /** A flat tube frame: 2 rails along z, crossbars along x at the given z, stubs at the upright points. */
    function frame(crossZ, stubDir) {
      const g = new THREE.Group();
      [-1, 1].forEach((s) => { const r = K.block(T, T, D, mat); r.position.x = s * X; g.add(r); });
      crossZ.forEach((z) => { const c = K.block(W - 2 * T, T, T, mat); c.position.z = z; g.add(c); });
      UP.forEach(([sx, z]) => {
        // manual p5 and p6 insets: each stub's free end is chamfered, so it leads into the upright. r10: the p5 inset (step
        // 2) draws the base stub as folded sheet: a hollow square section whose 2 edges meet in a seam down the corner
        // away from the screw face, at the outer back corner (the seam on the drawn far corner, the holes on the face
        // toward the other side). Built as that open section, body and hollow chamfered collar, not a solid block
        const st = stubSection(sx, stubDir > 0 ? -1 : 1); st.rotation.x = stubDir > 0 ? 0 : PI;
        st.position.set(sx * X, stubDir > 0 ? T : 0, z); g.add(st);
      });
      return g;
    }
    const base = frame([-26.5, -16], 1); table.add(base);
    const top = frame([-ZE, ZE], -1); table.add(top); // manual 3-4: a plain rectangle, no crossbar at the second stubs
    // feet: knurled disc under each tube end, threaded stud up into the tube (children of the base, so they flip with it)
    // manual 1 (p5) and 4 (p7) insets: each foot goes into a hole in the tube's underside, about one tube width (T) in
    // from its capped end (was 1 cm, at the very end)
    const ZF = D / 2 - T, FEET = [[-1, -ZF], [-1, ZF], [1, -ZF], [1, ZF]];
    // the holes the feet thread into, on the rails' underside (dark decals the seated foot's disc covers), and the plastic
    // caps on the 4 open rail ends (both insets draw them)
    FEET.forEach(([sx, z]) => { const h = K.plain(new THREE.CircleGeometry(0.35, 14).rotateX(PI / 2), M.hole); h.position.set(sx * X, -0.02, z); base.add(h); });
    [-1, 1].forEach((sx) => [-1, 1].forEach((sz) => { const c = K.block(T + 0.08, T + 0.08, 0.3, M.plastic); c.position.set(sx * X, -0.04, sz * (D / 2 + 0.15)); base.add(c); }));
    // foot 122158, read off the parts page (p4, drawn full size): a knurled disc about 20 mm across and a threaded stud
    // about 6 mm thick and 12.5 mm long (was 7 x 16 mm)
    const feet = FEET.map(([sx, z]) => {
      const f = new THREE.Group();
      f.add(K.withEdges(K.knurled(1.0, FOOT).translate(0, -FOOT / 2, 0), M.plastic, 50));
      f.add(K.plain(new THREE.CylinderGeometry(0.28, 0.28, 1.25, 10).translate(0, 0.625, 0), M.steel));
      f.position.set(sx * X, 0, z); base.add(f); return f;
    });
    // r13 (decision 5): each upright is an open 2 cm square tube, wall 1.2 mm like the stubs, so the 1.6 cm stubs slide into
    // a hollow end the camera can see (it was a solid bar the stubs went into). Origin at the bottom centre, as K.block
    const UP_SECTION = new THREE.Shape([[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => new THREE.Vector2(a * T / 2, b * T / 2)));
    UP_SECTION.holes.push(new THREE.Path([[-1, -1], [-1, 1], [1, 1], [1, -1]].map(([a, b]) => new THREE.Vector2(a * (T / 2 - 0.12), b * (T / 2 - 0.12)))));
    const uprights = UP.map(() => {
      const u = K.withEdges(K.worldUVs(new THREE.ExtrudeGeometry(UP_SECTION, { depth: UP_LEN, bevelEnabled: false }).rotateX(-PI / 2)), mat, 40);
      // bore: the square bore's half-width (the audit's bore tests take it as a radius about the upright's axis)
      u.userData.bore = T / 2 - 0.12; table.add(u); return u;
    });
    // screws 107616: through the INNER face of each upright, the face toward the other side (manual 2-3 draw every
    // pair between the two sides): head at sx * (X - T/2), shaft pointing out (+sx)
    // 107616 on the parts page (p4, drawn full size): a pan head with a cross, about 10.5 mm across, on an M5 machine
    // thread about 12 mm long (was a countersunk cone 7.5 mm across, 15 mm long). A pan head stands on the face.
    // r9 merge: a blunt machine-screw end (K.screw tip), the head's 10.5 mm by headR, and r 0.155 for the M5 crest
    const VS = { head: "pan", headR: 0.525, tip: "blunt", drawn: { headD: 1.05, src: "p4" } };
    const pair = (sx, z, y) => [y, y + 2].map((yy) => { const s = K.screw(0.8, 0.155, "cross", VS); s.rotation.set(0, 0, sx * PI / 2); s.position.set(sx * (X - T / 2), yy, z); table.add(s); return s; });
    const lowScrews = UP.map(([sx, z]) => pair(sx, z, BASE_Y + T + 1.2));
    const topScrews = UP.map(([sx, z]) => pair(sx, z, TOP_Y - 3.6));
    // manual 4 (p7 inset) and the cover: the glass lies inside the top frame, on 6 bumpers stuck on D-shaped tabs that
    // stick out from the rails' inner faces, its top just under the frame's top
    const GT = 0.5, TAB_Y = T - GT - 0.2 - 0.1; // tab top: glass and bumper below the frame top
    const TAB = new THREE.Shape();
    TAB.moveTo(-0.8, 0); TAB.lineTo(0.8, 0); TAB.lineTo(0.8, 0.8); TAB.absarc(0, 0.8, 0.8, 0, PI, false); TAB.lineTo(-0.8, 0);
    const BZ = [-ZE + 3, 0, ZE - 3];
    [-1, 1].forEach((sx) => BZ.forEach((z) => {
      const t = K.withEdges(new THREE.ExtrudeGeometry(TAB, { depth: 0.2, bevelEnabled: false, curveSegments: 10 }).rotateX(PI / 2), mat, 40);
      t.rotation.y = -sx * PI / 2; t.position.set(sx * (X - T / 2), TAB_Y, z); top.add(t);
    }));
    const bumpers = [-1, 1].flatMap((sx) => BZ.map((z) => {
      const b = K.withEdges(new THREE.CylinderGeometry(0.7, 0.7, 0.2, 14).translate(0, 0.1, 0), M.glass, 40);
      b.position.set(sx * (X - T / 2 - 0.75), TAB_Y, z); top.add(b); return b;
    }));
    // r12: the 3 backing sheets the bumpers come on, as the parts page (p4) and manual 4's inset (p7) draw them: a flat
    // rectangle holding 2 bumpers side by side. Step 1 layout only; the size is ours (the drawing gives no scale). r13: light
    // grey (M.metal, as KVISTBRO's sheets); the warm nylon read as cream next to the clear bumpers
    const SHEET_T = 0.06;
    const sheets = [0, 1, 2].map(() => { const s = K.block(3.4, SHEET_T, 1.9, M.metal); s.visible = false; table.add(s); return s; });
    const glass = K.block(W - 2 * T - 0.4, GT, D - 2 * T - 0.4, glassMat); table.add(glass);
    const GLASS_Y = TOP_Y + TAB_Y + 0.2 + 0.02; // 0.2 mm over the bumpers' tops: coplanar faces flickered (r7)

    const home = new Map();
    const set = (o, x, y, z) => { o.position.set(x, y, z); home.set(o, { p: [x, y, z], r: [o.rotation.x, o.rotation.y, o.rotation.z] }); };
    set(base, 0, BASE_Y, 0); set(top, 0, TOP_Y, 0); set(glass, 0, GLASS_Y, 0);
    UP.forEach(([sx, z], i) => set(uprights[i], sx * X, BASE_Y + T, z));
    feet.forEach((f) => set(f, f.position.x, 0, f.position.z));
    [...lowScrews.flat(), ...topScrews.flat()].forEach((s) => set(s, s.position.x, s.position.y, s.position.z));
    bumpers.forEach((b) => set(b, b.position.x, b.position.y, b.position.z));
    const all = [...home.keys()];

    function reset() {
      table.position.set(0, 0, 0); table.rotation.set(0, 0, 0);
      feet.forEach((f) => base.add(f)); bumpers.forEach((b) => top.add(b)); // step 1 lays them out on the floor
      table.add(glass); // steps 2-4 leave it on the floor in root (r13)
      all.forEach((o) => { const h = home.get(o); o.visible = true; o.scale.set(1, 1, 1); o.position.set(...h.p); o.rotation.set(...h.r); });
      sheets.forEach((s) => (s.visible = false));
    }
    const showOnly = (list, done, a) => list.forEach((o, i) => [].concat(o).forEach((x) => (x.visible = !!done[i] || i === a)));
    const upTop = (i) => [UP[i][0] * X, 0, UP[i][1]];
    /** Drive a screw pair in from outside: slide along x, then spin about the shaft. */
    const drive = (tl, ss, sx, at) => {
      // K.driveIn: one tool, each screw hidden until its turn, the audit's turn checks
      ss.forEach((s) => { s.userData.home = home.get(s).p; s.userData.out = [-sx * 6, 0, 0]; }); // in from the middle of the table
      // the step opens on the part coming in, then closes on the joint for its 2 screws, as manual 2-3's insets (v108)
      const p0 = K.rootPoint(ss[0]), p1 = K.rootPoint(ss[1]);
      K.follow(tl, at, p0.map((v, k) => (v + p1[k]) / 2), 2.4, { yaw: sideYaw });
      K.driveIn(tl, ss, at, 0.9);
    };

    /** Right-side screws go in on the -x (inner) face, away from the front-right camera: turn the table round for those joints. */
    /**
     * The side a task works on faces the camera: r13 (audit A1) turns the camera (`sideYaw`), not the table. Turning the
     * table half round made it jump 180 degrees between the tasks. Returns the point map the steps used (now the identity).
     */
    let sideYaw = 0;
    const faceSide = (a) => { sideYaw = a >= 0 && UP[a][0] > 0 ? PI : 0; table.rotation.y = 0; return (p) => p; };

    const BASE_LAID = [-40, 0, 0]; // the base's spot in step 1, where step 2 stands it up from (r7)
    // r13 (decision 2): the glass waits flat on the floor where step 1 laid it until step 5 lays it in (it was hidden in
    // steps 2-4). In root, so the table's half turn in steps 3-4 doesn't swing it round
    const GLASS_FLOOR = [40, 0, 0], GLASS_VIEW = [[14, 32, 0], 0.7]; // r17 merge: steps 4-5, the frame and the glass on the floor
    const glassOnFloor = () => { root.add(glass); glass.visible = true; glass.rotation.set(0, 0, 0); glass.position.set(...GLASS_FLOOR); };
    function final() {}
    const steps = [
      () => {
        // loose parts flat on the floor: base, top frame and glass side by side, the uprights lying in front
        base.position.set(...BASE_LAID); glass.position.set(...GLASS_FLOOR);
        top.rotation.set(PI, 0, 0); top.position.set(0, T, 0); // stubs up, so the frame lies flat on its tubes
        uprights.forEach((u, i) => { u.rotation.set(0, 0, PI / 2); u.position.set(UP_LEN / 2, T / 2, 34 + i * 4); });
        // r11: the parts page (p4) also lists 4 feet 122158, 16 screws 107616 and 3 sheets of 2 bumpers 123741; they were
        // hidden here. Laid out right of the glass, clear of the uprights: feet stud up, screws side by side along z,
        // bumpers in 3 pairs (one per sheet); each label at its row's far end so the row shows. Lent to the table here;
        // reset() gives them back to the base and the top frame
        feet.forEach((f, i) => { table.add(f); f.rotation.set(0, 0, 0); f.position.set(62 + i * 4, 0, 15); });
        const fit = [...lowScrews.flat(), ...topScrews.flat()];
        fit.forEach((sc, k) => { sc.rotation.set(PI / 2, 0, 0); sc.position.set(61 + k * 1.4, 0, 26); });
        // r12: each pair sits on its backing sheet (parts page p4), not loose on the floor
        sheets.forEach((s, k) => { s.visible = true; s.position.set(62.8 + k * 5, 0, 4); });
        bumpers.forEach((b, k) => { table.add(b); b.rotation.set(0, 0, 0); b.position.set(62 + Math.floor(k / 2) * 5 + (k % 2) * 1.6, SHEET_T, 4); });
        K.restOnFloor(...feet, ...fit);
        K.dropIn([base, top, glass, ...uprights, ...feet, ...fit, ...sheets.flatMap((s, k) => [s, bumpers[2 * k], bumpers[2 * k + 1]])], { lift: 24, gap: 0.04 });
        // r10 audit: the glass is smaller than the frames, so its tag sits on it, inside the back edge
        K.setLabels([{ html: "1x", at: [-40, 4, -D / 2 - 5] }, { html: "1x", at: [0, 8, -D / 2 - 5] }, { html: "1x<small>138025</small>", at: [40, 3, -D / 2 + 5] }, { html: "4x", at: [UP_LEN / 2 + 5, 3, 40] },
          { html: "4x<small>122158</small>", on: feet[3], side: "right" }, { html: "16x<small>107616</small>", on: fit[fit.length - 1], side: "right" }, { html: "3x<small>123741</small>", on: sheets[2], side: "right" }]); // r12 review: on the last sheet (at a root point it sat 2.5 cm past it). r16 merge: the 3 hardware tags beside their rows' right ends (on a 390 px phone the feet were 84% under their tag)
        K.camTo([12, 4, 6], 0.6); // r11: centred on the wider layout, the fittings right of the glass included
      },
      ({ st }) => {
        // like manual 1, the base stands on end (FRONT_UP = Rx(-PI/2): local z -> world y, local -y -> world +z) and each
        // foot goes in horizontally from the front, by hand, all 4 in one pose: K.handTurn keeps the fingertip on the
        // foot's top side, so the feet at the floor end turn without the hand going through the floor (v123)
        const FRONT_UP = [-PI / 2, 0, 0];
        [top, ...uprights, ...lowScrews.flat(), ...topScrews.flat()].forEach((o) => (o.visible = false));
        glassOnFloor();
        const done = st.tasks[1], a = nextIndex(done);
        const TASK_FOOT = [0, 2, 1, 3]; // the subs: left back, right back, left front, right front (FEET indices)
        base.rotation.set(...FRONT_UP); base.position.set(0, D / 2, 0);
        showOnly(TASK_FOOT.map((k) => feet[k]), done, a);
        const rings = TASK_FOOT.map((k) => { const [sx, z] = FEET[k]; return [sx * X, D / 2 + z, 2]; });
        // the first foot's loop opens with the base stood on end from where step 1 laid it flat (r7: it was a cut)
        const standing = a >= 0 && !done.some(Boolean);
        if (!standing) K.tasks(rings, done, a, 3);
        if (a >= 0) {
          // manual 1: each foot is screwed in by hand, turned clockwise as it threads into the tube (K.handTurn: a fingertip
          // on the knurled rim turns it while it advances). reset() restores the rotation a step change can stop mid-turn.
          const f = feet[TASK_FOOT[a]], tl = K.tl({ repeat: -1, repeatDelay: 0.8, delay: 0.4 });
          f.userData.home = home.get(f).p; f.userData.rot = home.get(f).r; f.userData.out = [0, -6, 0];
          // the manual's inset: the camera closes on the foot, then the hand turns it in
          const [sx, z] = FEET[TASK_FOOT[a]];
          let at = 0;
          if (standing) {
            base.rotation.set(0, 0, 0); base.position.set(BASE_LAID[0], 0, 0);
            at = K.turnOver(tl, base, [0, 0, 0], FRONT_UP, { at: 0, duration: 1.3, end: [0, 0] }) + 0.1;
            K.tasks(rings, done, a, 3, { after: [tl, at] });
            K.follow(tl, 0.1, [-20, 14, 0], 0.8); // wide enough for the base on its way over
          }
          K.follow(tl, at + 0.7, [sx * X, D / 2 + z, 1], 2.4);
          K.handTurn(tl, [f], { at: at + 0.8, turns: 4 });
        }
        // manual 1 (p5) looks at the stood-up base with its underside to the right and the stubs pointing left: that is
        // the front-left view in this pose (the default front-right view mirrored it)
        K.camTo([0, D / 2, 0], 1.05, { yaw: K.yawToward([-1, 0, 1]) });
      },
      ({ st }) => {
        [top, ...topScrews.flat()].forEach((o) => (o.visible = false));
        glassOnFloor();
        const done = st.tasks[2], a = nextIndex(done);
        showOnly(uprights, done, a); showOnly(lowScrews, done, a);
        const tf = faceSide(a);
        const rings = UP.map((_, i) => { const [x, , z] = upTop(i); return tf([x, BASE_Y + T + 2, z]); });
        const turning = a >= 0 && !done.some(Boolean); // the first upright's loop opens with the base's turn
        if (!turning) K.tasks(rings, done, a, 3.5);
        if (a >= 0) {
          const u = uprights[a], tl = K.tl({ repeat: -1, repeatDelay: 0.8, delay: 0.4 });
          // manual 2 opens with the base turned back over from its step-1 pose: on the first upright the loop plays the
          // turn, then the upright. One timeline, not an intro plus a delayed loop: the audit seeks each timeline on
          // its own clock, so a delayed loop would be checked while the base is still turning
          // r16 merge (audit: loop restart): a later upright drops in once the overview has landed (0.62 s): from 0 it
          // fell for 0.35 s while the camera was still on the last loop's close-up, above the frame
          let at = 0.62;
          if (!done.some(Boolean)) {
            base.rotation.set(-PI / 2, 0, 0); base.position.set(0, D / 2, 0);
            at = K.turnOver(tl, base, [-PI / 2, 0, 0], [0, 0, 0], { at: 0, duration: 1.4, end: [0, 0] }) + 0.2;
            u.visible = false; tl.set(u, { visible: true }, at); // not floating over the base while it turns
            K.tasks(rings, done, a, 3.5, { after: [tl, at] }); // placed for the base standing
          }
          tl.fromTo(u.position, { y: BASE_Y + T + 22 }, { y: BASE_Y + T, duration: 0.8, ease: "power2.out", immediateRender: done.some(Boolean) }, at); // a later upright waits up there from the loop's start
          drive(tl, lowScrews[a], UP[a][0], at + 0.9);
          const ov = tf([UP[a][0] * X * 0.5, 14, UP[a][1] + 12]);
          K.follow(tl, 0.62, ov, 0.8, { yaw: sideYaw }); K.camTo(ov, 0.8, { yaw: sideYaw }); // each loop opens on the overview again, then closes on the joint
        } else K.camTo([0, 30, 0], 0.95);
      },
      ({ st }) => {
        glassOnFloor(); bumpers.forEach((b) => (b.visible = false));
        const done = st.tasks[3], a = nextIndex(done);
        showOnly(topScrews, done, a);
        const tf = faceSide(a);
        K.tasks(UP.map((_, i) => { const [x, , z] = upTop(i); return tf([x, TOP_Y - 2.6, z]); }), done, a, 3.5);
        if (a >= 0) {
          const tl = K.tl({ repeat: -1, repeatDelay: 0.8, delay: 0.4 });
          // r16 merge (audit: loop restart): the top comes down once the overview has landed (0.62 s): from 0 it came down
          // for 0.5 s above the last loop's close-up
          const first = !done.some(Boolean), drop = first ? 0.62 : 0;
          if (first) tl.fromTo(top.position, { y: TOP_Y + 14 }, { y: TOP_Y, duration: 0.8, ease: "power2.out" }, drop);
          drive(tl, topScrews[a], UP[a][0], drop + 0.9);
          const ov = tf([UP[a][0] * X * 0.5, TOP_Y - 8, UP[a][1] + 12]);
          // r17 merge (audit: waiting parts cut by the step view): the step view takes in the glass waiting on the floor
          // (GLASS_VIEW), then the camera closes on the joint; on the joint, the glass was 90% off its edge
          K.follow(tl, 0.62, ov, 0.8, { yaw: sideYaw }); K.camTo(...GLASS_VIEW);
        } else K.camTo([0, 30, 0], 0.95);
      },
      () => {
        const tl = K.tl({ repeat: -1, repeatDelay: 1.2, delay: 0.4 });
        // manual 4: each bumper peeled off its sheet and pressed down onto the frame (not grown out of nothing)
        // by hand, one at a time: the engine shows the fingertip and spaces them 0.4 s apart (v118, v119)
        bumpers.forEach((b) => { b.userData.home = home.get(b).p; b.userData.out = [0, 4, 0]; });
        K.driveIn(tl, bumpers, 0.2, 0.4, null);
        const g = 0.2 + (bumpers.length - 1) * 0.4 + 0.8; // the last bumper is in and the hand is off
        // r13: picked up from the floor where steps 1-4 left it (it was hidden, then dropped from above): straight up, across
        // over the frame, then straight down onto the bumpers, since it fits the frame's inner faces with 2 mm to spare.
        // Built back to front (K.carry poses the part at each leg's start when called)
        const hi = GLASS_Y + 6, overG = [0, hi, 0], besideG = [GLASS_FLOOR[0], hi, 0];
        glass.position.set(0, GLASS_Y, 0);
        K.carry(tl, glass, { p: overG }, { at: g + 1.3, duration: 0.5, ease: "power2.out" });
        glass.position.set(...overG);
        K.carry(tl, glass, { p: besideG }, { at: g + 0.7, duration: 0.6 });
        glass.position.set(...besideG);
        K.carry(tl, glass, { p: GLASS_FLOOR }, { at: g, duration: 0.7 });
        const gIn = g + 1.8; // the glass is down
        // then level it: the front feet turn a little in and back out (manual 4, lower inset); up, never into the floor
        // like the manual's inset, the camera closes on the front right foot for the levelling, and opens on the overview
        // again at the start of each loop
        K.follow(tl, 0.6, [0, 34, 0], 0.95);
        K.follow(tl, gIn + 0.6, [X, 0.5, ZF], 2.4, { up: 0.3 }); // low, as the inset: the foot is under the tube
        K.levelFeet(tl, [feet[1], feet[3]], gIn + 0.7);
        // r10: hidden once the camera closes on the foot (pinned to the edge, it stood beside the low screws there)
        K.setLabels([{ html: "6x", at: [X + 6, TOP_Y + 4, ZE - 3], until: [tl, gIn + 0.6] }]);
        K.camTo(...GLASS_VIEW); // r17 merge (audit: waiting parts cut by the step view): at [0, 34, 0] and 0.95 the glass was a quarter off
      },
    ];
    return {
      root, spot: [0, 0.8, 0], view: 88, mat, reset, final, steps, decor: [],
      pieces: () => [base, ...uprights, ...lowScrews.flat(), top, ...topScrews.flat(), glass], center: [0, 32, 0], explode: 12, // manual order (r7)
      boxParts: [[base], uprights, [top], [glass], feet, [...lowScrews.flat(), ...topScrews.flat()], [...bumpers, ...sheets]], // r12: the sheets show in the step 1 layout only
      closeShot: [0, 32, 0, 0.95], badgeAt: [0, 74, 0], demoShadow: null,
    };
  }
  PRODUCTS.vittsjo.build = buildVittsjo;
