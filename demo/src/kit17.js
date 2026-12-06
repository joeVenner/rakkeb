  // =====================================================================
  // Product build, batch 17: TORALD desk. Same contract as the other builds (see above buildLack).
  // Local origin: floor, centre of the desk, front facing +z. Two full-height sides, the top between them at the top
  // and the shelf under it, 2 metal braces across the back (manual cover and 5-6). Built upright in `asm`; manual 2-7
  // build it lying on its front edges with the back up (see lay()).
  // =====================================================================
  function buildTorald(K) {
    const { THREE, M, PI } = K;
    const mat = K.woodMat(PRODUCTS.torald.finishes[0]);
    // W, D, H and the 65 cm under the shelf: IKEA Maroc page. T (estimate): 4 panels ship in a 7 cm package (page), and the
    // cover draws the side's front edge about 1.3 cm against the 75 cm height. GL (estimate): the glide's height, read
    // off the cover (a thin pad). The shelf's back edge sits 1 cm in from the sides' back edges (estimate): manual 6 (p7)
    // screws the braces flat onto that edge between the sides.
    const W = 65, D = 40, H = 75, T = 1.5, GL = 0.5, HS = H - GL, TOPW = W - 2 * T, SHELF_Y = 65, RECESS = 1;
    const root = new THREE.Group(), asm = new THREE.Group(); root.add(asm);
    /** A panel centred on its group's origin (K.block is anchored at its bottom), so it turns about its middle. */
    const panel = (w, h, d) => { const g = new THREE.Group(), b = K.block(w, h, d, mat); b.position.y = -h / 2; g.add(b); return g; };
    const set = (o, x, y, z) => { o.position.set(x, y, z); o.userData.home = o.position.clone(); return o; };
    const sides = [1, -1].map((sx) => { const g = set(panel(T, HS, D), sx * (W / 2 - T / 2), GL + HS / 2, 0); asm.add(g); return g; });
    const [sideR, sideL] = sides;
    const top = set(panel(TOPW, T, D), 0, H - T / 2, 0); asm.add(top);
    const shelf = set(panel(TOPW, T, D - RECESS), 0, SHELF_Y + T / 2, RECESS / 2); asm.add(shelf);

    // ---- fittings. p3 is not drawn full size: its 100214 measures 37 mm, where RAST's full-size p7 draws the same part
    // 53 mm. Sizes below are p3's drawing x 1.43 (estimates); 100214 itself takes RAST's full-size reading.
    // connector screws 100214 (manual 3-4, p6): 5 per side through its outer face, 3 into the top's end and 2 into the
    // shelf's. Their places along the depth are read off the cover (p1) holes: the top's at 9, 47 and 86 % of the depth
    // from the back, the shelf's at 12 and 88 % (estimates)
    const TOP_Z = [-16.5, -1, 14.5], SHELF_Z = [-15, 15];
    const yIn = (side, y) => y - side.userData.home.y; // a desk height in a side's frame
    const conn = sides.map((g, i) => {
      const s = i === 0 ? 1 : -1, at = (y, z) => K.placedScrew(g, 4.9, 0.28, [s * T / 2, yIn(g, y), z], [0, 0, -s * PI / 2], [s * 4, 0, 0], "hex", { headR: 0.435, drawn: { headD: 0.87, src: "RAST p7, same part" } });
      return [...TOP_Z.map((z) => at(H - T / 2, z)), ...SHELF_Z.map((z) => at(SHELF_Y + T / 2, z))];
    });
    // dowels 101350 (manual 1, p4): 2 in each end of the top and of the shelf, between the screws (estimate). p3 x 1.43:
    // 3.4 x 0.85 cm (an 8 mm dowel). Seated 2.4 into the panel's end and 1.0 into the 1.5 cm side, so it stops inside it
    const DOWEL_L = 3.4, DOWEL_R = 0.4, DX = TOPW / 2 - (DOWEL_L / 2 - 1.0);
    const topDowels = [1, -1].flatMap((sx) => [-9, 7].map((z) => K.placedFitting(K.woodDowel(DOWEL_L, DOWEL_R), top, [sx * DX, 0, z], [0, 0, PI / 2], [sx * 3, 0, 0])));
    const shelfDowels = [1, -1].flatMap((sx) => [-8, 8].map((z) => K.placedFitting(K.woodDowel(DOWEL_L, DOWEL_R), shelf, [sx * DX, 0, z - RECESS / 2], [0, 0, PI / 2], [sx * 3, 0, 0])));
    const dowels = [...topDowels, ...shelfDowels];

    // metal braces 10085337 (p3, manual 5-6, cover): a steel strip with a lip along one edge and a bent tab at each end.
    // Manual 5 (p7): the 2 top ends side by side under the middle of the top, each lower end against a side's inner face
    // about 0.43 of the side's length down from the top (YL, measured on p7); the tabs' holes about 2.5 cm in from the
    // back (ZH, measured on p7). The strip lies in the back plane, on the shelf's back edge (manual 6). Strip 1.6 cm wide
    // (p3: about 1/28 of its length; estimate)
    const ZB = -D / 2 + RECESS - 0.1, ZH = -D / 2 + 2.5, YU = H - T - 0.2, YL = 42, UX = 1.5, SW = 1.6, TAB = 2.8;
    const braceScrews = [], shelfScrews = [];
    const braces = [1, -1].map((sx) => {
      const U = new THREE.Vector3(sx * UX, YU, ZB), L = new THREE.Vector3(sx * (W / 2 - T - 0.2), YL, ZB), C = U.clone().add(L).multiplyScalar(0.5);
      const g = set(new THREE.Group(), C.x, C.y, C.z);
      const dir = L.clone().sub(U), len = dir.length() - 1.2, bar = new THREE.Group();
      bar.rotation.z = Math.atan2(dir.y, dir.x); g.add(bar);
      bar.add(K.withEdges(new THREE.BoxGeometry(len, SW, 0.2), M.steel, 30));
      const lip = K.withEdges(new THREE.BoxGeometry(len - 1, 0.25, 0.5), M.steel, 30); lip.position.set(0, -SW / 2 + 0.125, -0.35); bar.add(lip);
      // the tabs: flat under the top (upper) and flat on the side's inner face (lower), bent forward from the strip
      const up = K.withEdges(new THREE.BoxGeometry(SW, 0.2, TAB), M.steel, 30); up.position.set(U.x - C.x, YU + 0.1 - C.y, ZB - 0.1 + TAB / 2 - C.z); g.add(up);
      const lo = K.withEdges(new THREE.BoxGeometry(0.2, SW, TAB), M.steel, 30); lo.position.set(L.x + sx * 0.1 - C.x, YL - C.y, ZB - 0.1 + TAB / 2 - C.z); g.add(lo);
      // 107716 (p3 x 1.43: 18 mm overall, head 7.9 mm; estimate): up through the upper tab into the top's underside, and
      // through the lower tab into the side (manual 5 inset, Phillips)
      const BS = { headR: 0.395, drawn: { headD: 0.79, src: "p3 x1.43" } };
      // the opening between the shelf and the top is about 7 cm (75 - 65 - 2 panels) and the shared Phillips driver
      // reaches 8.1 cm back from its tip: step 5 angles it out through the open back (driveIn's `tilt`, r18)
      braceScrews.push(K.placedScrew(g, 1.44, 0.2, [U.x - C.x, YU - C.y, ZH - C.z], [PI, 0, 0], [0, -3, 0], "cross", BS));
      braceScrews.push(K.placedScrew(g, 1.44, 0.2, [L.x - C.x, YL - C.y, ZH - C.z], [0, 0, sx * PI / 2], [-sx * 3, 0, 0], "cross", BS));
      // 108098 (p3 x 1.43: 22 mm overall, pan head 7.2 mm; estimate): through the strip where it crosses the shelf, into
      // the shelf's back edge (manual 6). The pan head stands on the strip's back face
      const yS = SHELF_Y + T / 2, f = (U.y - yS) / (U.y - L.y), xS = U.x + (L.x - U.x) * f;
      shelfScrews.push(K.placedScrew(g, 2.0, 0.19, [xS - C.x, yS - C.y, ZB - 0.1 - 0.45 - C.z], [-PI / 2, 0, 0], [0, 0, -3], "cross", { head: "pan", headR: 0.36, drawn: { headD: 0.72, src: "p3 x1.43" } }));
      asm.add(g); return g;
    });
    // glides 153549 (manual 7, p8): a bar with 2 pegs pressed into the side's bottom edge, as RAST's 153548. p3 x 1.43:
    // 3.7 cm long, pegs 2.3 cm apart (estimate); about 4.5 cm in from each end of the edge, as the cover draws them
    const glides = sides.flatMap((s) => [-1, 1].map((sz) => {
      const g = new THREE.Group();
      g.add(K.block(T + 0.2, GL, 3.7, M.plastic));
      [-1.15, 1.15].forEach((z) => { const peg = K.plain(new THREE.CylinderGeometry(0.2, 0.2, 1.2, 10).translate(0, -0.6, 0), M.plastic); peg.position.z = z; g.add(peg); });
      g.userData.fitting = "plug"; g.userData.r = 0.2; g.userData.bores = [[0, 0, -1.15], [0, 0, 1.15]];
      return K.placedFitting(g, s, [0, -HS / 2, sz * (D / 2 - 4.5)], [PI, 0, 0], [0, -6, 0]);
    }));
    const screws = [...conn.flat(), ...braceScrews, ...shelfScrews];
    // the Z-shaped Allen key 100001 (p3), laid out in step 1 only; the turning key is the same shape (keyShape below)
    const layKey = K.allenKey(1, M.steel, false, { crank: true });

    const parts = [...sides, top, shelf, ...braces];
    const hide = (list) => list.forEach((o) => (o.visible = false));
    function reset() {
      K.unLay();
      asm.position.set(0, 0, 0); asm.rotation.set(0, 0, 0);
      parts.forEach((o) => { asm.add(o); o.visible = true; o.rotation.set(0, 0, 0); o.scale.set(1, 1, 1); o.position.copy(o.userData.home); });
      K.seatScrews([...screws, ...dowels, ...glides]);
    }
    // manual 2-7 (p5-8): the desk lies on its front edges, back up, the top towards -x and the feet towards +x, so the
    // sides stand across z. Local y runs along world -x, local z along world -y, local x along world +z
    const LY = [PI / 2, 0, PI / 2];
    // from flat on the floor to standing in LY each panel turns a yaw and a roll: `turns: "split"` (r18) does the yaw
    // first, then the roll about its length, lifted clear (one slerp tipped the panels' length 2-5 cm into the floor)
    const SPLIT = { turns: "split" };
    /** A side from the pile: lifted, stood up on its front edge at z (yaw, then roll), then along to the middle. */
    const sideVia = (z) => [{ p: [PILE_AT[0], 26, PILE_AT[1]] }, { p: [48, D / 2 + 1, z], r: LY }, { p: [0, D / 2 + 1, z] }];
    const lay = () => { asm.rotation.set(...LY); asm.position.set(H / 2, D / 2, 0); asm.updateMatrixWorld(true); };
    const P = (p) => K.inPose(asm, p);
    // where the loose parts wait on the floor from step 2 until they are used (root [x, z]): the top underside up and
    // the shelf flat in front of the work (manual 1), the sides in a pile on the right, the braces on the left
    const TOP_AT = [-40, 62], SHELF_AT = [40, 62], PILE_AT = [85, 0], BRACE_AT = [[-86, -16], [-86, 22]];
    const PILE_LIE = [0, PI / 2, PI / 2], BRACE_LIE = [-PI / 2, 0, 0];
    const topWaits = () => K.layOut(root, [top], { at: TOP_AT, lie: [PI, 0, 0] });
    const shelfWaits = () => K.layOut(root, [shelf], { at: SHELF_AT, lie: [0, 0, 0] });
    const pileWaits = (list) => K.layOut(root, list, { at: PILE_AT, stack: true, lie: PILE_LIE });
    const bracesWait = () => braces.forEach((b, i) => K.layOut(root, [b], { at: BRACE_AT[i], lie: BRACE_LIE }));
    // the wide view of steps 2-4: the work, the pile and the braces all in it; follows close in on the joints
    const WIDE = [4, 6, 18], WIDE_Z = 0.42, CL = 3; // CL: a side starts this far off its dowels (1.4 cm proud)
    const LOOP = { repeat: -1, repeatDelay: 1.2, delay: 0.3 };
    function final() {}
    const steps = [
      () => {
        // p3: the panels, braces and fittings, with the Allen key
        hide(glides);
        const tags = K.bagGrid(root, [
          { list: conn.flat(), html: "10x<small>100214</small>" }, { list: dowels, html: "8x<small>101350</small>" }, { list: braceScrews, html: "4x<small>107716</small>" },
          { list: shelfScrews, html: "2x<small>108098</small>" }, { list: glides, html: "4x<small>153549</small>", lie: "down", gap: 3 }, { list: [layKey], html: "1x<small>100001</small>" },
        ], { at: [0, 52], cols: 3, dx: 50, dz: 20 });
        K.layOut(root, [sideL, sideR], { at: [-40, -30], stack: true, lie: [0, 0, PI / 2] });
        K.layOut(root, [top], { at: [36, -30], lie: [PI, 0, 0] });
        K.layOut(root, [shelf], { at: [36, 16], lie: [0, 0, 0] });
        braces.forEach((b, i) => K.layOut(root, [b], { at: [-58 + i * 34, 14], lie: BRACE_LIE }));
        K.holesUp(...braces); K.restOnFloor(...braces);
        K.dropIn([sideL, sideR, top, shelf, ...braces, ...conn.flat(), ...dowels, ...braceScrews, ...shelfScrews, ...glides, layKey], { lift: 16, gap: 0.01, duration: 0.9 });
        K.setLabels([{ html: "2x side", on: sideR }, { html: "1x top", on: top }, { html: "1x shelf", on: shelf }, { html: "2x<small>10085337</small>", on: braces[1] }, ...tags]);
        K.camTo([0, 0, 12], 0.55, { up: 2.2, yaw: K.yawToward([0, 0, 1]) });
      },
      () => {
        // manual 1 (p4): the top and the shelf lie flat, 2 dowels pushed into each end by hand
        hide([...screws, ...glides]);
        topWaits(); shelfWaits(); pileWaits([sideL, sideR]); bracesWait();
        const tl = K.tl(LOOP);
        const centreX = (c) => (c[0] < 0 ? TOP_AT[0] : SHELF_AT[0]);
        K.driveFollow(tl, dowels, { at: 0.7, tool: null, gap: 0.4, zoom: 1.8, overview: [WIDE, WIDE_Z],
          group: (d) => (d.parent === top ? "t" : "s") + Math.sign(d.userData.home[0]), yaw: (c) => K.yawToward([Math.sign(c[0] - centreX(c)), 0, 0.8]) });
        K.setLabels([{ html: "8x<small>101350</small>", at: [TOP_AT[0], 1.6, TOP_AT[1]] }]); // mid-panel, off the hand's path at the ends
        K.camTo(WIDE, WIDE_Z);
      },
      () => {
        // manual 2-3 (p5-6): the top and the shelf stood on their front edges, the first side pushed onto their dowels,
        // then 5 connector screws with the Allen key
        hide([...conn.flat(), ...braceScrews, ...shelfScrews, ...glides]); // not in yet (the second side's screws go in at step 4)
        lay(); topWaits(); shelfWaits(); pileWaits([sideL, sideR]); bracesWait();
        const tl = K.tl(LOOP);
        let t = K.fromFloor(tl, top, 0.7, { rise: 24, durations: [0.4, 1.5], ...SPLIT });
        t = K.fromFloor(tl, shelf, t + 0.1, { rise: 24, durations: [0.4, 1.5], ...SPLIT });
        // off the top of the pile, stood up beside it on its front edge, along the front of the work, then in to the dowels
        const hx = sideR.userData.home.x;
        t = K.fromFloor(tl, sideR, t + 0.1, { pose: (o) => { o.position.copy(o.userData.home); o.position.x += CL; },
          via: sideVia(56), durations: [0.4, 1.4, 0.7, 0.5], ...SPLIT });
        tl.fromTo(sideR.position, { x: hx + CL }, { x: hx, duration: 0.6, ease: "power2.out", immediateRender: false }, t + 0.1);
        K.driveFollow(tl, conn[0], { at: t + 1.0, gap: 0.35, zoom: 1.7, group: (s) => (s.userData.home[1] > 30 ? "top" : "shelf") });
        K.setLabels([{ html: "5x<small>100214</small>", at: [W / 2 + 0.3, 52, 0], parent: asm, after: [tl, t + 0.7] }]);
        K.camTo(WIDE, WIDE_Z);
      },
      () => {
        // manual 4 (p6): the second side pushed onto the free dowels, 5 more screws
        hide([...conn[1], ...braceScrews, ...shelfScrews, ...glides]);
        lay(); pileWaits([sideL]); bracesWait();
        const tl = K.tl(LOOP), hx = sideL.userData.home.x;
        // stood up beside the pile, carried along behind the work, then in to the dowels
        let t = K.fromFloor(tl, sideL, 0.7, { pose: (o) => { o.position.copy(o.userData.home); o.position.x -= CL; },
          via: sideVia(-56), durations: [0.4, 1.4, 0.7, 0.5], ...SPLIT });
        tl.fromTo(sideL.position, { x: hx - CL }, { x: hx, duration: 0.6, ease: "power2.out", immediateRender: false }, t + 0.1);
        const back = { yaw: K.yawToward([0.5, 0, -1]) };
        K.driveFollow(tl, conn[1], { at: t + 1.0, gap: 0.35, zoom: 1.7, yaw: back.yaw, group: (s) => (s.userData.home[1] > 30 ? "top" : "shelf") });
        K.setLabels([{ html: "5x<small>100214</small>", at: [-W / 2 - 0.3, 52, 0], parent: asm, after: [tl, t + 0.7] }]);
        K.camTo(WIDE, WIDE_Z);
      },
      () => {
        // manual 5 (p7): the 2 braces laid across the back, 4 screws 107716
        hide([...shelfScrews, ...glides]);
        lay(); bracesWait();
        const tl = K.tl(LOOP);
        let t = 0.7;
        braces.forEach((b, i) => {
          const h = b.userData.home, high = P([h.x, h.y, h.z - 23]);
          t = K.fromFloor(tl, b, t, { pose: (o) => { o.position.copy(h); o.position.z -= 8; },
            via: [{ p: [BRACE_AT[i][0], 62, BRACE_AT[i][1]] }, { p: high, r: LY }], durations: [0.6, 1.0, 0.6], flat: true }); // flat: it lies flat at both ends (tabs up on the floor, down on the back)
          tl.fromTo(b.position, { z: h.z - 8 }, { z: h.z, duration: 0.5, ease: "power2.out", immediateRender: false }, t);
          t += 0.6;
        });
        const look = (c) => (c[0] < -30 ? K.yawToward([1, 0, 0.4]) : K.yawToward([0.4, 0, -Math.sign(c[2])]));
        // the upper screws sit 7 cm over the shelf: the driver is angled out through the open back (up, as the desk lies)
        const tilt = (s) => (s.userData.home[1] > 0 ? { by: 0.45, toward: [0, 1, 0] } : null);
        K.driveFollow(tl, braceScrews, { at: t + 0.4, gap: 0.4, zoom: 1.8, up: 2, yaw: look, tilt, group: (s) => (s.position.y > 0 ? "u" : "l" + braces.indexOf(s.parent)) });
        K.setLabels([{ html: "4x<small>107716</small>", at: [0, H + 3, -D / 2 + 2], parent: asm, after: [tl, t] }]); // beyond the top, off the screwdriver's path
        K.camTo(P([0, 55, 0]), 0.62, { up: 1.6 });
      },
      () => {
        // manual 6 (p7): a screw 108098 through each brace into the shelf's back edge
        hide(glides); lay();
        const tl = K.tl(LOOP);
        K.driveFollow(tl, shelfScrews, { at: 0.7, gap: 0.4, zoom: 1.8, up: 1.6 });
        K.setLabels([{ html: "2x<small>108098</small>", at: [0, SHELF_Y - 6, -D / 2], parent: asm }]);
        K.camTo(P([0, 55, 0]), 0.62, { up: 1.6 });
      },
      () => {
        // manual 7 (p8): 2 glides pressed into each side's bottom edge, then the desk stood on its glides and turned round
        lay();
        const tl = K.tl(LOOP);
        const t = K.driveFollow(tl, glides, { at: 0.7, tool: null, gap: 0.4, zoom: 1.5, overview: [P([0, 20, 0]), 0.6],
          group: (g) => (g.parent === sideR ? "r" : "l"), yaw: (c) => K.yawToward([1, 0, Math.sign(c[2]) * 0.7]) });
        const qLY = new THREE.Quaternion().setFromEuler(new THREE.Euler(...LY));
        const qUp = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), -PI / 2).multiply(qLY); // stood on its feet, facing -x
        const end = K.turnChain(tl, asm, [qLY, qUp, new THREE.Quaternion()], { at: t + 0.6, duration: 1.4, ends: [null, [0, 0]] });
        K.follow(tl, t + 0.1, [0, 30, 0], 0.55, { yaw: 0 });
        K.setLabels([{ html: "4x<small>153549</small>", at: [0, -HS / 2, 0], parent: sideR, until: [tl, t + 0.6] }]); // on the bottom edge, between its pair
        K.camTo(P([0, 20, 0]), 0.6);
      },
    ];
    return {
      root, spot: [0, 0.8, 0], view: 110, mat, reset, final, steps, decor: [], // view 100 cut a waiting brace in step 5 (r18)
      pieces: () => [top, shelf, sideR, sideL, ...braces], center: [0, 38, 0], explode: 14, // manual order
      boxParts: [sides, [top], [shelf], braces, conn.flat(), dowels, braceScrews, shelfScrews, glides, [layKey]],
      closeShot: [0, 38, 0, 0.9], badgeAt: [0, H + 10, 0], demoShadow: null,
      keyShape: "crank", // p3: the turning key is the Z-shaped 100001
    };
  }
  PRODUCTS.torald.build = buildTorald;
