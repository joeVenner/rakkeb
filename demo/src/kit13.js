  // =====================================================================
  // Product build, batch 13: LINNMON / ADILS desk. Same contract as the other builds (see above buildLack).
  // Local origin: floor, centre of the desk, front +z. Built upright; the guided steps flip it like the manual.
  // =====================================================================
  function buildLinnmon(K) {
    const { THREE, M, PI } = K;
    const mat = K.woodMat(PRODUCTS.linnmon.finishes[0]);
    const legMat = K.woodMat({ color: "#4a4844", grain: 0 }); // black renders at ~#4a4844 so the edges stay visible
    // r10: the top's 3.4 cm thickness is the LINNMON top page's (IKEA Maroc, 404.902.09: 100 x 60 x 3.4 cm); the leg's
    // 4 cm diameter is the ADILS page's (IKEA Maroc, 702.179.73: height 70 cm, diameter 4 cm). LR was 1.8
    const W = 100, D = 60, H = 74, TT = 3.4, PT = 0.3, DOME = 0.8, LR = 2.0;
    const UNDER = H - TT, LEG_LEN = UNDER - PT - DOME, LX = W / 2 - 6, LZ = D / 2 - 6;
    // order matches the step subs: front left, front right, back left, back right
    const CORNERS = [[-1, 1], [1, 1], [-1, -1], [1, -1]];
    const root = new THREE.Group(), table = new THREE.Group(); root.add(table);

    const top = K.block(W, TT, D, mat); table.add(top);
    // mounting plate 104217: a flat disc under the top with a dome holding the leg's thread
    const plates = CORNERS.map(() => {
      const g = new THREE.Group();
      g.add(K.withEdges(new THREE.CylinderGeometry(5, 5, PT, 32).translate(0, -PT / 2, 0), M.metal, 40));
      // the raised centre is wider where it meets the disc (manual p5); it was the other way round, an overhang
      // r10: its flat face about half the plate's width (p7: 110 of 225 px), wider than the 4 cm leg that sits on it (was 1.9)
      g.add(K.withEdges(new THREE.CylinderGeometry(2.6, 2.3, DOME, 24).translate(0, -PT - DOME / 2, 0), M.metal, 40));
      // the threaded centre hole the leg's stud turns into (p5, p7); the seated leg covers it
      const h = K.plain(new THREE.CircleGeometry(0.45, 14).rotateX(PI / 2), M.hole); h.position.y = -PT - DOME - 0.02; g.add(h);
      table.add(g); return g;
    });
    // screw 108443: up through the plate rim into the top (shaft +y)
    const RIM = [0, 1, 2, 3, 4].map((k) => { const a = PI / 2 + (k * 2 * PI) / 5; return [Math.cos(a) * 4, Math.sin(a) * 4]; });
    // 108443: a pan head with a cross (parts page p5, step 1 p6, and p7 where they stand proud on the plate), about 8.5 mm
    // across; p6's 25 mm inset scales it to about 23 mm under the head, plate included: nearly through the 25 mm top the
    // inset draws, well inside the LINNMON top's 34 mm (it was a countersunk cone that sank into the 3 mm plate, 26 mm long)
    const screws = CORNERS.map(() => RIM.map(() => { const s = K.screw(1.9, 0.19, "cross", { head: "pan" }); s.rotation.set(PI, 0, 0); table.add(s); return s; }));
    // ADILS leg: tube, adjustable foot at the bottom, threaded stud at the top
    const legs = CORNERS.map(() => {
      const g = new THREE.Group();
      g.add(K.withEdges(new THREE.CylinderGeometry(LR, LR, LEG_LEN - 1, 28).translate(0, 1 + (LEG_LEN - 1) / 2, 0), legMat, 40));
      // the foot: knurled round its rim, as manual p7's levelling inset draws it
      g.add(K.withEdges(K.knurled(LR + 0.1, 1, 36).translate(0, 0.5, 0), M.plastic, 50));
      g.add(K.plain(new THREE.CylinderGeometry(0.4, 0.4, 1.2, 10).translate(0, LEG_LEN + 0.6, 0), M.steel));
      table.add(g); return g;
    });
    const feet = legs.map((g) => g.children[1]); // the knurled adjustable foot at the bottom of each leg

    const home = new Map();
    const set = (o, x, y, z) => { o.position.set(x, y, z); home.set(o, { p: [x, y, z], r: [o.rotation.x, o.rotation.y, o.rotation.z] }); };
    set(top, 0, UNDER, 0);
    CORNERS.forEach(([sx, sz], i) => {
      const x = sx * LX, z = sz * LZ;
      set(plates[i], x, UNDER, z); set(legs[i], x, 0, z);
      screws[i].forEach((s, k) => set(s, x + RIM[k][0], UNDER - PT, z + RIM[k][1]));
    });
    const all = [...home.keys()];

    function reset() {
      table.position.set(0, 0, 0); table.rotation.set(0, 0, 0);
      [...plates, ...screws.flat()].forEach((o) => table.add(o)); // final(true) hands them to the top
      all.forEach((o) => { const h = home.get(o); o.visible = true; o.scale.set(1, 1, 1); o.position.set(...h.p); o.rotation.set(...h.r); });
      feet.forEach((f) => { f.position.set(0, 0, 0); f.rotation.set(0, 0, 0); }); // K.levelFeet turns them
    }
    /** Upside down on the top, like the manual: world y = H - y, world z = -z. */
    const flip = () => { table.rotation.set(PI, 0, 0); table.position.set(0, H, 0); };
    const fp = (x, y, z) => [x, H - y, -z];
    const only = (list, done, a) => list.forEach((o, i) => [].concat(o).forEach((x) => (x.visible = !!done[i] || i === a)));
    const corner = (i) => [CORNERS[i][0] * LX, CORNERS[i][1] * LZ];

    /** The demo: each plate and its 5 screws ride on the top, so they fly in screwed on and never pass through it. */
    function final(demo) { if (demo) [...plates, ...screws.flat()].forEach((o) => top.attach(o)); }
    const steps = [
      () => {
        // loose parts: the top face down, the 4 legs lying in front of it, each leg's plate (dome up) and 5 screws beside them
        top.position.set(0, 0, -12);
        legs.forEach((l, i) => { l.rotation.set(0, 0, PI / 2); l.position.set(LEG_LEN / 2 + 0.6, LR + 0.1, 30 + i * 5); });
        plates.forEach((g, i) => { g.rotation.set(PI, 0, 0); g.position.set(-24 + i * 13, 0, 55); });
        // r10 audit (layout overlap): each screw lies along z, its row stepping across them (they lay along x, 2 apart, head in shank)
        // r16: both tags stood over the first plate and its 5 screws, which left 3 plates and 15 screws in sight: they now
        // sit past the last plate and the last screw row (the screws 4 cm further out, so the 2 tags clear each other)
        screws.forEach((row, i) => row.forEach((sc, k) => { sc.rotation.set(PI / 2, 0, 0); sc.position.set(-28 + i * 13 + k * 2, 0, 68); }));
        K.restOnFloor(top, ...legs, ...plates, ...screws.flat());
        K.dropIn([top, ...legs, ...plates, ...screws.flat()], { lift: 24, gap: 0.05 });
        // r10 audit (label far from its parts): each label on its parts, not beside them
        K.setLabels([{ html: "1x", at: [W / 2 - 8, 3, -12] }, { html: "4x", at: [LEG_LEN / 2, 3, 37] },
          { html: "4x<small>104217</small>", at: [24.5, 0.5, 55] }, { html: "20x<small>108443</small>", at: [24, 0.5, 69.5] }]);
        K.camTo([0, 4, 6], 0.7);
      },
      ({ st }) => {
        flip(); legs.forEach((l) => (l.visible = false));
        const done = st.tasks[1], a = nextIndex(done);
        only(plates, done, a); only(screws, done, a);
        K.tasks(CORNERS.map((_, i) => { const [x, z] = corner(i); return fp(x, UNDER - PT, z); }), done, a, 7);
        if (a >= 0) {
          const tl = K.tl({ repeat: -1, repeatDelay: 0.8, delay: 0.4 });
          tl.fromTo(plates[a].position, { y: UNDER - 12 }, { y: UNDER, duration: 0.6, ease: "power3.out" }, 0);
          screws[a].forEach((s) => { s.userData.home = home.get(s).p; s.userData.out = [0, -6, 0]; });
          K.driveIn(tl, screws[a], 0.7, 0.55); // one screwdriver, each screw hidden until its turn
          const [x, z] = corner(a);
          K.setLabels([{ html: "5x<small>108443</small>", at: fp(x + Math.sign(x) * 12, UNDER - 4, z + Math.sign(z) * 4) }]);
          K.camTo(fp(x, UNDER - 2, z), 2.4); // on the plate: at 1.3 its 5 screws and the screwdriver were specks on a 120 cm top (v106)
        } else K.camTo([0, 6, 0], 0.75);
      },
      ({ st }) => {
        flip();
        const done = st.tasks[2], a = nextIndex(done);
        only(legs, done, a);
        K.tasks(CORNERS.map((_, i) => { const [x, z] = corner(i); return fp(x, UNDER - PT - DOME, z); }), done, a, 5);
        if (a >= 0) {
          const l = legs[a], tl = K.tl({ repeat: -1, repeatDelay: 0.8, delay: 0.4 });
          // manual 2: the leg's stud is set on the plate's centre, then the leg is turned in by hand (clockwise from above,
          // the manual's arrow); K.handTurn holds it at the joint end
          // the stud is 1.2 cm long: it starts on the plate's hole and threads in over 8 turns (4 turns over 2 cm read as
          // a 5 mm thread, r8)
          const STUD = 1.2;
          l.userData.home = home.get(l).p; l.userData.out = [0, -STUD, 0];
          K.handTurn(tl, [l], { at: 0.7, turns: 8, grip: "near" });
          tl.set(l, { visible: true }, 0).fromTo(l.position, { y: -18 }, { y: -STUD, duration: 0.6, ease: "power3.out", immediateRender: false }, 0);
          const [x, z] = corner(a);
          // r12: manual 2 (p7) draws the joint up close, the turn arrow round the leg just above the stud. The whole-desk
          // view left the stud and the plate's hole a few pixels wide: the camera frames this corner's plate and the lower
          // half of the leg, and the arrow sits round the leg 8 cm above the plate (it hung over the leg's far end)
          K.spinArrow(fp(x, UNDER - 8, z), 1.0, { after: [tl, 0.6] }); // r14 (E5): once the leg's stud is on the plate
          K.camTo(fp(x, UNDER - 14, z), 1.5);
        } else K.camTo([0, 34, 0], 0.62);
      },
      () => {
        // stood up (the engine keeps the lowest edge on the floor), then levelled on the front feet (manual 2, info box)
        flip();
        const tl = K.tl({ repeat: -1, repeatDelay: 1.4, delay: 0.4 });
        const up = K.turnOver(tl, table, [PI, 0, 0], [0, 0, 0], { at: 0, duration: 1.6, end: [0, 0] });
        // like the manual's inset (p7), the camera closes on the front right foot for the levelling, then opens on the
        // whole desk again at the start of each loop
        K.follow(tl, 0.6, [0, 34, 0], 0.6);
        K.follow(tl, up + 0.7, [LX, 1, LZ], 2.4);
        K.levelFeet(tl, [feet[0], feet[1]], up + 0.8);
        K.camTo([0, 34, 0], 0.6);
      },
    ];
    return {
      root, spot: [0, 0.8, 0], view: 110, mat, reset, final, steps, decor: [],
      // in the manual's order: the top (its plates and screws ride on it in the demo), then the legs
      pieces: () => [top, ...plates.flatMap((g, i) => [g, ...screws[i]]), ...legs], center: [0, 36, 0], explode: 14,
      boxParts: [[top], legs, plates, screws.flat()],
      closeShot: [0, 36, 0, 0.9], badgeAt: [0, H + 10, 0], demoShadow: null,
    };
  }
  PRODUCTS.linnmon.build = buildLinnmon;
