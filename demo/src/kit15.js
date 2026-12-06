  // =====================================================================
  // Product build, batch 15: KVISTBRO storage table. Same contract as the other builds (see above buildLack).
  // Local origin: floor, centre of the basket. The basket is a tapered wire lattice: narrow ring on the floor,
  // wide rim on top, diagonal wires crossing both ways, radial spokes across the bottom.
  // =====================================================================
  function buildKvistbro(K) {
    const { THREE, M, PI } = K;
    const mat = K.woodMat(PRODUCTS.kvistbro.finishes[0]);
    // HB: the wire height that makes the whole table 42 cm with its pads and lid (product page), was 43.1
    const R0 = 17, R1 = 21.5, HB = 39.7, LID_T = 1.2, WR = 0.22, PAD_T = 0.3, N = 18, TWIST = PI / 2.2;
    const WB = WR * 1.6, BY = PAD_T + WB, TOP = BY + HB + WR * 2, H = TOP + LID_T;
    const rAt = (t) => R0 + (R1 - R0) * t;
    class Diag extends THREE.Curve {
      constructor(a0, dir) { super(); this.a0 = a0; this.dir = dir; }
      getPoint(t, out = new THREE.Vector3()) { const a = this.a0 + this.dir * t * TWIST, r = rAt(t); return out.set(r * Math.cos(a), t * HB, r * Math.sin(a)); }
    }
    const ring = (r, y, tube) => { const m = K.plain(new THREE.TorusGeometry(r, tube, 8, 72), mat); m.rotation.x = PI / 2; m.position.y = y; return m; };

    const root = new THREE.Group(), unit = new THREE.Group(); root.add(unit);
    // the basket is one piece: rings, diagonal lattice and bottom spokes
    const basket = new THREE.Group(); unit.add(basket);
    [0, 0.25, 0.5, 0.75].forEach((t) => basket.add(ring(rAt(t), t * HB, t ? WR : WB)));
    basket.add(ring(R1, HB, WR * 2));
    for (let k = 0; k < N; k++) {
      const a0 = (k / N) * PI * 2;
      [1, -1].forEach((dir) => basket.add(K.plain(new THREE.TubeGeometry(new Diag(a0, dir), 40, WR, 5), mat)));
      const spoke = K.plain(new THREE.CylinderGeometry(WR, WR, R0 - 3.5, 5), mat);
      spoke.rotation.z = PI / 2; spoke.position.set(Math.cos(a0) * (R0 + 3.5) / 2, WR, -Math.sin(a0) * (R0 + 3.5) / 2); spoke.rotation.y = a0;
      basket.add(spoke);
    }
    basket.add(ring(3.5, WR, WR));
    // lid: a flat disc with a finger slot
    const lid = new THREE.Group(); unit.add(lid);
    lid.add(K.withEdges(new THREE.CylinderGeometry(R1 + 0.6, R1 + 0.6, LID_T, 72).translate(0, LID_T / 2, 0), mat, 40));
    // the slot has rounded ends (manual p6-7). r10: about 10 cm long, 1.2 cm across, measured on manual 2 (p7: 51 of the
    // lid's 227 px, lid 44 cm across on the product page) (was 7 cm long)
    const SLOT = new THREE.Shape(); SLOT.absarc(-4.4, 0, 0.6, PI / 2, (3 * PI) / 2, false); SLOT.absarc(4.4, 0, 0.6, -PI / 2, PI / 2, false);
    const slot = K.plain(new THREE.ShapeGeometry(SLOT, 10).rotateX(-PI / 2), M.hole); slot.position.y = LID_T + 0.02; lid.add(slot);
    // 4 pads under the bottom ring; the order round the ring is our own (the manual only shows 4). Manual 1: small
    // rectangles, the long side along the wire, stuck over it (box x = radial, z = along the ring)
    const PAD_A = [PI / 4, (3 * PI) / 4, (5 * PI) / 4, (7 * PI) / 4];
    const pads = PAD_A.map((a) => {
      // manual 1 inset (p6): the stuck pad bends round the wire as a half-round saddle, open along the wire (it was a flat
      // tile with 2 upright flaps). A half tube under the wire's centre, its lowest point on the floor (local y = -PAD_T)
      const SADDLE = new THREE.Shape();
      SADDLE.absarc(0, 0, WB + PAD_T, PI, 2 * PI, false); SADDLE.absarc(0, 0, WB, 2 * PI, PI, true);
      const geo = new THREE.ExtrudeGeometry(SADDLE, { depth: 2.6, bevelEnabled: false, curveSegments: 12 }).translate(0, WB, -1.3);
      const p = new THREE.Group(); p.add(K.withEdges(geo, M.nylon, 40)); p.rotation.y = a;
      unit.add(p); return p;
    });
    // the 2 sheets the pads come on (parts view only), 2 pads side by side on each (manual page 5: 2x, 148984);
    // light nylon pads: dark ones vanished on the black wire (v104)
    const onSheet = []; // the pads still on the sheets, in pad order: step 2 takes each one off as it is stuck on (r7)
    const sheets = [0, 1].map(() => {
      const s = K.block(3.6, 0.12, 3.2, M.metal);
      [-0.85, 0.85].forEach((x) => { const p = K.block(1.4, PAD_T, 2.6, M.nylon); p.position.set(x, 0.12, 0); s.add(p); onSheet.push(p); });
      s.visible = false; root.add(s); return s;
    });

    const home = new Map();
    const set = (o, x, y, z) => { o.position.set(x, y, z); home.set(o, { p: [x, y, z], r: [o.rotation.x, o.rotation.y, o.rotation.z] }); };
    set(basket, 0, BY, 0); set(lid, 0, TOP, 0);
    pads.forEach((p, i) => set(p, Math.cos(PAD_A[i]) * R0, PAD_T, -Math.sin(PAD_A[i]) * R0));
    sheets.forEach((s, i) => set(s, -R1 - 5 - i * 5, 0, 12));
    const all = [...home.keys()];

    function reset() {
      unit.position.set(0, 0, 0); unit.rotation.set(0, 0, 0);
      unit.add(lid); // steps 2-3 leave it on the floor in root (r13)
      all.forEach((o) => { const h = home.get(o); o.visible = true; o.scale.set(1, 1, 1); o.position.set(...h.p); o.rotation.set(...h.r); });
      sheets.forEach((s) => (s.visible = false));
      onSheet.forEach((p, i) => { p.visible = true; p.position.set(i % 2 ? 0.85 : -0.85, 0.12, 0); p.rotation.set(0, 0, 0); }); // step 2 carries them off
    }
    /** Upside down on its wide rim, like the manual's step 1: world y = H0 - y, world z = -z. */
    const H0 = TOP;
    const flip = () => { unit.rotation.set(PI, 0, 0); unit.position.set(0, H0, 0); };
    const fp = (x, y, z) => [x, H0 - y, -z];

    // r13 (decision 2): where the lid lies on the floor from step 1 until step 3 lays it on (it was hidden in step 2)
    const LID_FLOOR = [R1 * 2 + 6, 0, 0];
    // r17: steps 2-3 aim between the basket and the lid on the floor (x 12): aimed at the basket, the waiting lid and
    // its carry were cut by the right edge, on desktop and phone
    const WORK_VIEW = [12, 22, 0];
    /** The lid waits on the floor beside the work, in root so the basket's turns don't carry it. */
    const lidOnFloor = () => { root.add(lid); lid.visible = true; lid.rotation.set(0, 0, 0); lid.position.set(...LID_FLOOR); };
    function final() {}
    const steps = [
      () => {
        // parts: the basket on the floor, the lid flat beside it, the 2 sheets of pads in front
        pads.forEach((p) => (p.visible = false));
        sheets.forEach((s) => (s.visible = true));
        basket.position.y = WB;
        lid.position.set(...LID_FLOOR);
        K.dropIn([basket, lid, ...sheets], { lift: 20, gap: 0.08 });
        K.setLabels([{ html: "1x", on: basket }, { html: "1x", on: lid }, { html: "2x", at: [-R1 - 7.5, 5, 12] }]); // r11: every box group named
        K.camTo([R1 / 2, 14, 0], 0.62);
      },
      ({ st }) => {
        flip(); lidOnFloor();
        const done = st.tasks[1], a = nextIndex(done);
        pads.forEach((p, i) => (p.visible = !!done[i] || i === a));
        // the sheets stay on the floor where step 1 laid them, each pad gone from its sheet once it is taken (r7)
        sheets.forEach((s) => (s.visible = true)); onSheet.forEach((p, i) => (p.visible = !done[i]));
        const rings = pads.map((p) => fp(home.get(p).p[0], 0, home.get(p).p[2]));
        // manual 1 turns the basket upside down first: the first pad's loop opens with that turn (r7: it was a cut)
        const turning = a >= 0 && !done.some(Boolean);
        if (!turning) K.tasks(rings, done, a, 2.4);
        if (a >= 0) {
          const p = pads[a], tl = K.tl({ repeat: -1, repeatDelay: 0.8, delay: 0.4 });
          let at = 0.2;
          if (turning) {
            unit.rotation.set(0, 0, 0); unit.position.set(0, 0, 0);
            at = K.turnOver(tl, unit, [0, 0, 0], [PI, 0, 0], { at: 0, duration: 1.3, end: [0, 0] }) + 0.2;
            K.tasks(rings, done, a, 2.4, { after: [tl, at] });
          }
          // pressed on by hand (fingertip, v118); local -y points up while the basket is upside down
          p.userData.home = home.get(p).p; p.userData.out = [0, -6, 0];
          // r12: the pad is peeled off its sheet and carried to 6 cm over the wire, turned along it, where the stuck pad
          // takes over and is pressed on (it vanished from the sheet and appeared over the wire). The sheet pad (a 1.4 x
          // 2.6 cm tile, the saddle's footprint) ends where the saddle starts: root point of home + out in the upside-down
          // pose, its long side along the ring (Rx(PI) maps the pad's yaw a to PI - a). Two legs: straight up beside the
          // basket to that height, then across over the upturned bottom; one straight line cut through the wire lattice.
          // Built back to front, since K.carry poses the part at its start when called: the end pose, then the leg in from
          // the waypoint, then the lift from the sheet (which leaves it on the sheet for the step's start)
          const sp = onSheet[a], hp = home.get(p).p, sh = sp.parent, endW = fp(hp[0], hp[1] - 6, hp[2]);
          const sheetPose = { p: K.rootPoint(sp), r: [0, 0, 0] }, x0 = sp.position.x, y1 = endW[1] - sh.position.y - PAD_T;
          sp.position.set(endW[0] - sh.position.x, y1, endW[2] - sh.position.z); sp.rotation.set(0, PI - PAD_A[a], 0);
          const wayPose = { p: [sh.position.x + x0, sh.position.y + y1, sh.position.z], r: [0, PI - PAD_A[a], 0] };
          K.carry(tl, sp, wayPose, { at: at + 0.6, duration: 0.6 });
          sp.position.set(x0, y1, 0);
          K.carry(tl, sp, sheetPose, { at, duration: 0.6 });
          // the loop's wrap: K.carry sets the first leg's start pose just after 0 (r12, E1)
          const carried = at + 1.2;
          tl.set(sp, { visible: false }, carried);
          at = carried;
          K.driveIn(tl, [p], at, 0.4, null);
          // faces the pad's side of the ring, so it isn't seen through the lattice from behind (v104)
          const w = fp(home.get(p).p[0], 0, home.get(p).p[2]);
          const padView = [fp(home.get(p).p[0] * 0.5, 6, home.get(p).p[2] * 0.5), 1.25, { yaw: K.yawToward([w[0], 0, w[2]]), up: 2 }]; // looking down onto the upturned bottom, as manual 1
          if (turning) { K.follow(tl, 0.05, WORK_VIEW, 0.9, { yaw: 0 }); K.follow(tl, at - 0.1, ...padView); K.camTo(WORK_VIEW, 0.9); }
          else { K.follow(tl, at - 0.1, ...padView); K.camTo(WORK_VIEW, 0.9); } // r12: wide while the pad leaves its sheet
        } else K.camTo([0, H0, 0], 1.0);
      },
      () => {
        // manual 2: turned back over onto its new pads, then the lid laid on the rim
        const tl = K.tl({ repeat: -1, repeatDelay: 1, delay: 0.4 });
        lidOnFloor(); flip();
        const up = K.turnOver(tl, unit, [PI, 0, 0], [0, 0, 0], { at: 0, duration: 1.5, end: [0, 0] });
        // r13: picked up from the floor where step 2 left it (it was hidden, then dropped from above): straight up past the
        // rim, across, then down onto the rim, so the 45 cm disc never cuts the wire. Built back to front (K.carry poses
        // the part at each leg's start when called; the earliest leg sets the loop's start pose)
        const over = [0, TOP + 8, 0], beside = [LID_FLOOR[0], TOP + 8, 0];
        lid.position.set(0, TOP, 0);
        K.carry(tl, lid, { p: over }, { at: up + 1.5, duration: 0.6 });
        lid.position.set(...over);
        K.carry(tl, lid, { p: beside }, { at: up + 0.9, duration: 0.6 });
        lid.position.set(...beside);
        K.carry(tl, lid, { p: LID_FLOOR }, { at: up + 0.2, duration: 0.7 });
        K.camTo(WORK_VIEW, 0.9);
      },
    ];
    return {
      root, spot: [0, 0.8, 0], view: 92, mat, reset, final, steps, decor: [],
      pieces: () => [basket, ...pads, lid], center: [0, 21, 0], explode: 10, // manual order (r7)
      boxParts: [[basket], [lid], [...pads, ...sheets]], // the sheets show only in the step 1 layout, the pads after it (r11: both, so step 1 shows the group)
      closeShot: [0, 21, 0, 0.9], badgeAt: [0, H + 10, 0], demoShadow: null,
    };
  }
  PRODUCTS.kvistbro.build = buildKvistbro;
