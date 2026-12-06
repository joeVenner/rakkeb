  // =====================================================================
  // Product build, batch 11: LACK coffee table 90 × 55. Same contract as the other builds (see above buildLack).
  // Local origin: floor, centre of the table, front +z. Built upright; the guided steps flip it and lay it on its side like the manual.
  // =====================================================================
  function buildLackCoffee(K) {
    const { THREE, M, PI } = K;
    const mat = K.woodMat(PRODUCTS.lackcoffee.finishes[0]);
    // SH (r9): the shelf's underside, about 22 cm up. Read off both cover drawings (p1) against the 40 cm legs: the shelf's
    // top edge sits 23-24 cm above the feet (was 12). FY: the fitting screw's height, the middle of the fitting's leg flap
    const W = 90, D = 55, H = 45, SLAB = 5, LEG = 5, LEG_H = H - SLAB, SH = 22, FY = SH - 0.7;
    const LX = W / 2 - LEG / 2, LZ = D / 2 - LEG / 2, INZ = LZ - LEG / 2; // leg centres; the legs' inner z faces
    const CORNERS = [[-1, 1], [1, 1], [-1, -1], [1, -1]]; // front left, front right, back left, back right (catalogue subs)
    const root = new THREE.Group(), table = new THREE.Group(); root.add(table);

    const top = K.block(W, SLAB, D, mat); table.add(top);
    // like K.block, with 40 height segments: K.handTurn finds its grip from vertices near the joint end (manual 2), and a
    // plain box has none there, so the fingertip sat on the leg's axis, inside it
    const legs = CORNERS.map(() => { const l = K.withEdges(K.worldUVs(new THREE.BoxGeometry(LEG, LEG_H, LEG, 1, 40, 1).translate(0, LEG_H / 2, 0)), mat); table.add(l); return l; });
    const studs = CORNERS.map(() => { const s = K.dowel(); table.add(s); return s; });
    // the top's 4 pre-drilled corner holes (manual 1) come from addHoles, which drills placed K.dowel screws (v123)
    // the shelf runs the full length between the front and back legs (manual cover), so it slides in along x
    const shelf = K.block(W - 0.6, 1.6, 2 * INZ - 0.4, mat); table.add(shelf);

    // shelf fitting 120298: a flap on the leg's inner z face (manual 4: screwed down into the lower leg with the
    // table on its side) and a tab under the shelf
    // r9 sizes, parts page p3 (drawn about full size: the screws beside it measure 4 x 20 and 3 x 12 with heads in
    // proportion): about 11 mm wide and 2 mm thick, the leg flap with its round hole about 12 mm long, the shelf tab with
    // its rounded end and long slot about 16 mm. It was 24 x 30 mm and 24 x 26 mm
    const FIT_W = 1.1, FIT_T = 0.2, FLAP = 1.2, TAB_L = 1.6, R = FIT_W / 2;
    const TAB = new THREE.Shape();
    TAB.moveTo(-R, 0); TAB.lineTo(R, 0); TAB.lineTo(R, TAB_L - R); TAB.absarc(0, TAB_L - R, R, 0, PI, false); TAB.lineTo(-R, 0);
    const fittings = CORNERS.map(([, sz]) => {
      const g = new THREE.Group();
      const plate = K.block(FIT_W, FLAP, FIT_T, M.metal); plate.position.set(0, -FLAP, -sz * FIT_T / 2); g.add(plate);
      // the tab under the shelf has a rounded end (parts page p3): a flat shape, top face at y 0, reaching TAB_L from the leg
      const tab = K.withEdges(new THREE.ExtrudeGeometry(TAB, { depth: FIT_T, bevelEnabled: false, curveSegments: 12 }).rotateX(PI / 2), M.metal, 40);
      tab.rotation.y = sz > 0 ? PI : 0; g.add(tab);
      // its long slot (p3, manual 8: the short screw goes up through it), a decal on the underside, along the tab
      const slot = K.plain(new THREE.PlaneGeometry(0.3, 0.8), M.hole); slot.rotation.x = PI / 2; slot.position.set(0, -FIT_T - 0.01, -sz * 0.95); g.add(slot);
      table.add(g); return g;
    });
    // screw 108530 (a pan head, parts page p3; K.screw head "pan", r8): through the plate into the leg (shaft towards the leg, sz * z)
    // r9: shank 1.9 (len + 0.4), as p3 draws it (about 19 mm under the head); it was 2.2
    // r9 merge: head 8.7 mm across (p3), set by headR; r 0.12 puts the thread's crest at the drawn 4 mm (it was 0.16, which
    // drew a 7 mm head and a 5.2 mm thread)
    const fitScrews = CORNERS.map(([, sz]) => { const s = K.screw(1.5, 0.12, "cross", { head: "pan", headR: 0.435, drawn: { headD: 0.87, src: "p3" } }); s.rotation.set(-sz * PI / 2, 0, 0); table.add(s); return s; });
    // marking jig 120938: a plastic strip laid on the leg's inner face, its lip hooked over the leg's foot (manual 3)
    const jig = new THREE.Group();
    // grey plastic, as manual 3 draws it: light nylon vanished on the light oak leg. The mark is the hole at its far end (p3)
    // r9: the strip reaches just past the mark (manual 3's inset draws the jig running far along the leg)
    { const strip = K.block(LEG * 0.8, FY + 0.6, 0.25, M.plastic); jig.add(strip);
      const lip = K.block(LEG * 0.8, 0.25, 1.4, M.plastic); lip.position.set(0, -0.25, 0.6); jig.add(lip);
      const mark = K.plain(new THREE.CircleGeometry(0.35, 12), new THREE.MeshBasicMaterial({ color: PRODUCTS.lackcoffee.finishes[0].color })); /* a decal: the leg showing through the hole in the grey jig */ mark.position.set(0, FY, -0.14); mark.rotation.y = PI; jig.add(mark); }
    table.add(jig);
    // short screw 109041 (a pan head, parts page p3; K.screw head "pan", r8): up through the tab into the shelf
    // r9: shank 1.15 (p3 draws about 11-12 mm under the head; it was 1.5), against 1.9 for 108530: the manual's short/long pair
    // r9 merge: head 7.8 mm across (p3), thread crest 3 mm (r 0.09; it was 0.14, a 6.2 mm head)
    const shelfScrews = CORNERS.map(() => { const s = K.screw(0.75, 0.09, "cross", { head: "pan", headR: 0.39, drawn: { headD: 0.78, src: "p3" } }); s.rotation.set(PI, 0, 0); table.add(s); return s; });

    const home = new Map();
    const set = (o, x, y, z) => { o.position.set(x, y, z); home.set(o, [x, y, z]); };
    CORNERS.forEach(([sx, sz], i) => {
      set(legs[i], sx * LX, 0, sz * LZ);
      set(studs[i], sx * LX, LEG_H, sz * LZ);
      set(fittings[i], sx * LX, SH, sz * INZ);
      set(fitScrews[i], sx * LX, FY, sz * (INZ - FIT_T - 0.04)); // heads 0.04 proud of the plate and tab: flush faces z-fight
      set(shelfScrews[i], sx * LX, SH - FIT_T - 0.04, sz * (INZ - 0.95)); // through the tab's slot
    });
    set(top, 0, LEG_H, 0); set(shelf, 0, SH, 0);
    // K.driveIn: seated spot and the start offset each screw slides in from
    fitScrews.forEach((s, i) => { s.userData.home = home.get(s); s.userData.out = [0, 0, -CORNERS[i][1] * 6]; });
    // r8: the leg's hole is pricked by the awl in step 3 (manual 3): hidden before, shown at the awl's last strike
    // (K.markHole below). The fitting plate's own hole is punched in the factory and stays shown
    fitScrews.forEach((s, i) => K.holeMadeIn(s, 2, { part: legs[i] }));
    shelfScrews.forEach((s) => { s.userData.home = home.get(s); s.userData.out = [0, -4.7, 0]; });
    // manual 1: each double-threaded screw goes into the top by hand, from below (away from the top: local -y)
    // r9 merge: it starts with its upper tip at the hole and runs one half (HALF) in, as the side table's does
    const HALF = studs[0].userData.len / 2, TURNS = Math.round(HALF / studs[0].userData.pitch);
    studs.forEach((s) => { s.userData.home = home.get(s); s.userData.rot = [0, 0, 0]; s.userData.out = [0, -HALF, 0]; });
    // fitting 120298, held on the leg's inner face by hand (K.driveIn): it comes in square to the face
    fittings.forEach((f, i) => { f.userData.home = home.get(f); f.userData.rot = [0, 0, 0]; f.userData.out = [0, 0, -CORNERS[i][1] * 8]; });
    // manual 2: each leg is turned onto its double-threaded screw by hand (K.handTurn), starting HALF out (local -y)
    // rot y = PI (a square leg looks the same): handTurn grips a vertical part on its local +z side once flipped, and this
    // turns that side to the front, towards the camera
    legs.forEach((l) => { l.userData.home = home.get(l); l.userData.rot = [0, PI, 0]; l.userData.out = [0, -HALF, 0]; });
    const all = [top, shelf, ...legs, ...studs, ...fittings, ...fitScrews, ...shelfScrews];

    const awl = K.awl(0.8);
    function reset() {
      K.unLay(); // step 1's fitting rows back on the table (r11)
      if (awl.parent) awl.parent.remove(awl);
      jig.visible = false; jig.rotation.set(0, 0, 0); jig.position.set(0, 0, 0);
      table.position.set(0, 0, 0); table.rotation.set(0, 0, 0);
      all.forEach((o) => { o.visible = true; o.scale.set(1, 1, 1); o.position.set(...home.get(o)); });
      legs.forEach((l) => l.rotation.set(0, 0, 0)); studs.forEach((s) => s.rotation.set(0, 0, 0));
      fittings.forEach((f) => f.rotation.set(0, 0, 0)); top.rotation.set(0, 0, 0); shelf.rotation.set(0, 0, 0);
      fitScrews.forEach((s, i) => s.rotation.set(-CORNERS[i][1] * PI / 2, 0, 0));
      shelfScrews.forEach((s) => s.rotation.set(PI, 0, 0));
    }
    /** Upside down on the top, like the manual: world y = H - y, world z = -z. */
    const flip = () => { table.rotation.set(PI, 0, 0); table.position.set(0, H, 0); };
    /** Root-space point of a local table point once flipped. */
    const fp = (x, y, z) => [x, H - y, -z];
    const only = (list, done, a) => list.forEach((o, i) => (o.visible = !!done[i] || i === a));
    /**
     * Manual 3-8: on its long side, top on edge, legs level. s = 1 has the front legs (z+) on the floor, -1 the back
     * legs; manual 5 turns it over between the two pairs.
     */
    const onSide = (s) => K.poseOnFloor(table, [s * PI / 2, 0, 0]);
    /**
     * From side s to the other through resting on its top (manual 5's icon: legs up, the arrow rolling it over the top),
     * as 2 quarter turns: a half turn's slerp has no shortest way round.
     */
    const turnSides = (tl, s, at) => K.turnChain(tl, table, [[s * PI / 2, 0, 0], [PI, 0, 0], [-s * PI / 2, 0, 0]], { at, duration: 0.8, gap: 0 });
    const rp = (x, y, z) => K.rootPoint(table, [x, y, z]);
    /**
     * r13 (decision 2): parts waiting for a later step lie flat on the floor beside the work, in root, instead of hiding;
     * reset() (K.unLay) hands them back. The shelf lies upside down in front, just past where step 4 stands it up to slide
     * it in (step 4 lifts it from here, so it doesn't jump between steps); the legs still to come lie along z on the right (step 2 lifts each from there).
     * Its centre: step 4's start pose has the shelf over z 22-40 (feet ends at 22.4); 45 clear of that, plus half its 49 depth.
     */
    // r13: floor spots [x, z] only; the heights are K.layOut's, and the steps carry from them with K.fromFloor
    const SHELF_WAIT = [0, 45 + INZ - 0.2], LEG_WAIT = [W / 2 + 12, -LEG_H / 2];
    const waitOnFloor = (list) => list.forEach((o) => {
      if (o === shelf) K.layOut(root, [shelf], { at: SHELF_WAIT, lie: "down" });
      else K.layOut(root, [o], { at: [LEG_WAIT[0] + legs.indexOf(o) * 8, LEG_WAIT[1]], lie: [PI / 2, 0, 0] });
    });

    function final() {}
    const steps = [
      () => {
        // loose parts: top face down at the back, the shelf in the middle, the legs lying in front
        top.position.set(0, 0, -38); shelf.position.set(0, 0, 20);
        // r16 merge (audit: laid-out parts hidden): 8 cm right (x -12 to 28): at x 20 their left ends hid the last fitting
        // 120298 of the row at x -22 and sat under the screw rows' tags
        legs.forEach((l, i) => { l.rotation.set(0, 0, PI / 2); l.position.set(28, LEG / 2, 56 + i * 7); });
        // r11 (audit: every box group in step 1): page 3 draws the fittings with the parts, so they lie in rows left of the
        // legs (they were hidden until their steps)
        // r12 (audit A10): rows 10 cm apart (they were 5-8): their 4 labels stacked 46 px off the rows
        // r17: rows 16 cm apart (they were 10), the long fitting row in front: the rows run down to the right on screen, so
        // its right end sat where the 108530 tag goes and pushed it beside the 109041 row (and that tag onto the jig); the
        // two screws the manual keeps apart read swapped. The fitting row starts 10 cm further right, so it stays on a phone's
        // stage. Order as the parts page (p3): 115980, 108530, 109041, 120298
        K.layOut(root, studs, { at: [-40, 48], dx: 3 }); K.layOut(root, fittings, { at: [-30, 96], dx: 6, lie: "up" });
        K.holesUp(fittings); K.restOnFloor(...fittings); // their slots up, as p3 draws them
        K.layOut(root, fitScrews, { at: [-40, 64], dx: 2 }); K.layOut(root, shelfScrews, { at: [-40, 80], dx: 2 });
        const hw = [...studs, ...fittings, ...fitScrews, ...shelfScrews];
        // r15: the marking jig 120938 that page 3 draws and the step names, flat in front of the legs (they lie across x -12
        // to 28, z 56-80), its length along x and its lip up (it was only shown in step 3). reset()'s K.unLay hands it back
        // to the table, hidden
        // r17: in front of the legs' feet (x 8-48, z 53-82), clear of the screw rows, its tag beside it (it sat on the jig)
        K.layOut(root, [jig], { at: [26, 91], lie: [-PI / 2, 0, -PI / 2] });
        K.dropIn([top, shelf, ...legs, ...hw, jig], { lift: 30, gap: 0.04 });
        K.setLabels([{ html: "1x", at: [W / 2 - 8, 4, -38] }, { html: "1x", at: [W / 2 - 8, 4, 20] }, { html: "4x", at: [22, 4, 66] }, // r10 audit: on the parts, not past their ends
          // r16: each fitting row's tag at the row's left end, not on its second part: centred on the row it hid the fittings
          // r16 merge: set beside the row's right end (side): the rows lie at the frame's left edge, where left-hand tags
          // were stacked over each other and the rows
          { html: "4x<small>115980</small>", at: [-29.5, 1, 48], side: "right" }, { html: "4x<small>120298</small>", at: [-10, 1, 96], side: "right" }, { html: "4x<small>108530</small>", at: [-32.5, 1, 64], side: "right" }, { html: "4x<small>109041</small>", at: [-32.5, 1, 80], side: "right" },
          { html: "1x<small>120938</small>", on: jig, side: "right" }]);
        K.camTo([0, 8, 0], 0.62);
      },
      ({ st }) => {
        flip(); [shelf, ...fittings, ...fitScrews, ...shelfScrews].forEach((o) => (o.visible = false));
        const done = st.tasks[1], a = nextIndex(done);
        only(legs, done, a); only(studs, done, a);
        waitOnFloor([shelf, ...legs.filter((l, i) => !l.visible || i === a)]); // the leg this task fits too: carried from there
        K.tasks(CORNERS.map(([sx, sz]) => fp(sx * LX, LEG_H - 1, sz * LZ)), done, a, 5);
        if (a >= 0) {
          const l = legs[a], tl = K.tl({ repeat: -1, repeatDelay: 0.8, delay: 0.4 });
          // manual 1 then 2: the double-threaded screw is turned in by hand (fingertip turning it), then the leg is turned onto it
          const L0 = K.handTurn(tl, [studs[a]], { at: 0.1, turns: TURNS }) + 0.1;
          // r16: close on the corner while the double screw is turned in (manual 1's inset), then back out for the leg: at
          // the whole-table view the screw and the fingertip were a few pixels at the far corners
          K.follow(tl, 0.7, fp(CORNERS[a][0] * LX, LEG_H - 1, CORNERS[a][1] * LZ), 2.0);
          K.follow(tl, L0 + 0.4, [0, 24, 0], 0.62);
          // r13 (decision 2): it waits on the floor with the others until its screw is in, then is lifted up over the stud
          // (K.carry sets that start pose for the delay), lowered onto it and turned on by hand, the fingertip at the joint
          // end (grip "near")
          const up = K.fromFloor(tl, l, L0, { duration: 0.9, lift: 12, pose: (o) => { o.rotation.set(...o.userData.rot); o.position.set(home.get(o)[0], -16, home.get(o)[2]); } });
          K.handTurn(tl, [l], { at: up + 0.7, turns: TURNS, grip: "near" });
          l.visible = true; // r13 (audit A1): K.handTurn hides it until its turn, so it was carried unseen and popped in
          tl.fromTo(l.position, { y: -16 }, { y: -HALF, duration: 0.6, ease: "power3.out", immediateRender: false }, up);
          const [x, , z] = fp(CORNERS[a][0] * LX, 0, CORNERS[a][1] * LZ);
          K.spinArrow([x, H + 20, z], 1.4, { after: [tl, up + 0.6] }); // r14 (E5): once the leg is on its screw
        }
        K.camTo([0, 24, 0], 0.62);
      },
      ({ st }) => {
        shelfScrews.forEach((o) => (o.visible = false));
        waitOnFloor([shelf]);
        const done = st.tasks[2], a = nextIndex(done);
        only(fittings, done, a); only(fitScrews, done, a);
        const side = a >= 2 || a < 0 ? -1 : 1; // the pair on the floor is the pair being marked
        onSide(side);
        const rings = CORNERS.map(([sx, sz]) => rp(sx * LX, FY, sz * INZ));
        // r7: step 2 ends upside down, so the first task lays the table on its side first (a quarter turn)
        const first = done.every((d) => !d), TIP = [0.2, 1.0], tipped = TIP[0] + TIP[1] + 0.2;
        const tl = a >= 0 ? K.tl({ repeat: -1, repeatDelay: 0.8, delay: 0.4 }) : null;
        if (a !== 2) K.tasks(rings, done, a, 4, first ? { after: [tl, tipped] } : {});
        if (a >= 0) {
          const [sx, sz] = CORNERS[a], f = fittings[a], s = fitScrews[a];
          // camera points in the pose the work happens in (task 3 turns the table over first)
          const yaw = K.yawToward([0.35, 0, -side]), joint = rp(sx * LX, FY, sz * INZ), ov = rp(sx * LX, SH, sz * INZ), whole = rp(0, H / 2, 0);
          let at = 0.7;
          if (first) {
            const end = [table.position.x, table.position.z];
            flip(); K.turnOver(tl, table, [PI, 0, 0], [PI / 2, 0, 0], { at: TIP[0], duration: TIP[1], end }); at = tipped;
          }
          // each loop opens on the overview, then closes on the joint for the jig, awl, fitting and screw: at the
          // overview the fitting was 1.9% of the view (v106)
          K.follow(tl, at - 0.08, ov, 0.85, { yaw });
          if (a === 2) { onSide(1); at = turnSides(tl, 1, 0) + 0.2; K.tasks(rings, done, a, 4, { after: [tl, at] }); } // manual 5: turned over for the other 2 legs
          K.follow(tl, at + 0.7, joint, 2.6, { yaw });
          // the jig hooks over the leg's foot, the awl goes through its mark, the jig comes off (manual 3)
          const jz = sz * (INZ - 0.125);
          jig.visible = false; jig.rotation.set(0, sz > 0 ? 0 : PI, 0); jig.position.set(sx * LX, 0, jz);
          tl.set(jig, { visible: true }, at).fromTo(jig.position, { y: -8 }, { y: 0, duration: 0.6, ease: "power2.out", immediateRender: false }, at);
          if (awl.parent !== table) table.add(awl);
          // r8: the tip goes through the jig's hole and pricks the leg 0.15 deep (it stopped on the jig's face)
          const A = K.tap(tl, awl, [sx * LX, FY, sz * (INZ + 0.15)], { at: at + 0.7, strikes: 2, lift: 3, beat: 0.4, rot: [-sz * PI / 2, 0, 0] }) + 0.1;
          K.markHole(tl, s, A - 0.3, { part: legs[a] }); // the awl's last strike: tap's 2nd blow lands beat / 2 into it (A - 0.1 - 0.2)
          tl.to(jig.position, { z: jz - sz * 5, duration: 0.5, ease: "power2.in" }, A).set(jig, { visible: false }, A + 0.5);
          const F = A + 0.6;
          K.driveIn(tl, [f], F, 0.4, null); // held on by hand, square to the leg's face
          K.driveIn(tl, [s], F + 0.7, 1.0, "phillips"); // hidden until the fitting is in place
          K.setLabels([{ html: "1x<small>108530</small>", at: [sx * LX, FY + 13, sz * (INZ - 0.2)], parent: table }]); // r11: on the leg's inner face, 13 cm past the joint toward the top: clear of the jig, awl, hand and screwdriver
          // the top stands on edge on the side away from the legs' feet: look in from the open side
          // the first task opens on the whole table for its turn, then the follow above closes on the leg
          // r17 merge (audit: waiting parts cut by the step view): the whole table, the shelf waiting on the floor in it, but
          // for task 3, which turns the table over at once under its leg's view; the follows close on the leg (at ov,
          // task 4 cut the shelf in half)
          if (a === 2) K.camTo(ov, 0.85, { yaw }); else K.camTo(whole, 0.62, { yaw });
        } else K.camTo(rp(0, H / 2, 0), 0.62, { yaw: K.yawToward([0.35, 0, 1]) });
      },
      () => {
        // manual 7: still on its side, the shelf goes in between the front and back legs, leaning towards the top, and
        // the hand tips it (the curved arrow) about its lower long edge until it rests against the 4 fitting tabs.
        // Table frame: +z (front legs) is world up, +y (towards the top) is away from the camera.
        shelfScrews.forEach((o) => (o.visible = false));
        onSide(-1);
        const tl = K.tl({ repeat: -1, repeatDelay: 1, delay: 0.4 });
        // pivot: the shelf's lower long edge on its top-facing side, (y SH + 1.6, z -E) at home, so the opposite corner
        // swings up off the tabs, not into the back legs
        // r12 (audit A4): LEAN 0.6 swung the far edge 8.8 cm into the top. At 0.36 the far corner stays clear of the top
        // (23.6 + 44.6 sin 0.36 + CLEAR = 39.9, top at 40) and the shelf is 41.7 across, so it passes centred between the tabs (41.8
        // apart): it rises with its leaning box centred between the tabs (z TH/2 sin LEAN; z0 is 0.85 off centre and clipped
        // the near tabs 0.9), then sets down to z0. Its corners still graze the 0.2 cm tabs by about 0.25 (sheet tabs flex)
        const E = INZ - 0.2, TH = 1.6, LEAN = 0.36;
        const py = (f) => SH + TH - TH * Math.cos(f) - E * Math.sin(f), pz = (f) => -E - TH * Math.sin(f) + E * Math.cos(f);
        // CLEAR (r12, audit A4): leaning, the shelf's edge over the near tabs dipped 0.7 into them; it comes in CLEAR
        // higher and settles onto them as it tips
        const CLEAR = 0.6, y0 = py(-LEAN) + CLEAR, z0 = pz(-LEAN);
        // r13 (decision 2): lifted from the floor in front, where steps 2-3 leave it upside down (the short way round to its
        // lean), to the start of its slide; K.carry sets the start pose for the delay and each loop
        waitOnFloor([shelf]);
        const C = K.fromFloor(tl, shelf, 0.02, { duration: 1.0, lift: 8, pose: (o) => { o.rotation.set(-LEAN, 0, 0); o.position.set(0, y0 - 40, TH / 2 * Math.sin(LEAN)); } }); // after 0: its start pose is set on each wrap
        tl.fromTo(shelf.position, { x: 0, y: y0 - 40, z: TH / 2 * Math.sin(LEAN) }, { y: y0, duration: 1.1, ease: "power2.out", immediateRender: false }, C)
          .to(shelf.position, { z: z0, duration: 0.4, ease: "power2.in" }, C + 1.2); // set down on the lower legs, past their tabs
        // the tip: the pivot stays put, so the position follows the angle through custom eases (one per axis)
        const tip = gsap.parseEase("power2.inOut"), ang = (t) => -LEAN * (1 - tip(t));
        tl.to(shelf.rotation, { x: 0, duration: 1.1, ease: tip }, C + 1.8)
          .to(shelf.position, { y: SH, duration: 1.1, ease: (t) => (py(ang(t)) + CLEAR * (1 - tip(t)) - y0) / (SH - y0) }, C + 1.8)
          .to(shelf.position, { z: 0, duration: 1.1, ease: (t) => (pz(ang(t)) - z0) / (0 - z0) }, C + 1.8);
        K.camTo(rp(0, H / 2, 0), 0.62);
      },
      () => {
        // manual 8: a short screw 109041 through each fitting's tab into the shelf, the upper 2 first
        onSide(-1);
        const tl = K.tl({ repeat: -1, repeatDelay: 1, delay: 0.4 });
        // one screwdriver, one screw at a time, each hidden until its turn; the camera follows it (v107)
        // r13: the upper 2 (front legs, up here) sit under their leg, against the shelf's face: from above, the leg hid the
        // fitting, the screw and the screwdriver. Their close-ups look up from just below, as manual 8's insets 1-2 draw them
        shelfScrews.forEach((sc, k) => K.follow(tl, 0.7 + k * 1.3, K.rootPoint(sc), 2.8, { up: CORNERS[k][1] > 0 ? -0.15 : 1 }));
        K.driveIn(tl, shelfScrews, 0.7, 1.3);
        K.setLabels([{ html: "4x<small>109041</small>", at: [0, SH - 6, 0], parent: table }]);
        K.camTo(rp(0, SH, 0), 0.95); // the overview it starts on; K.follow above closes in on each screw
      },
    ];
    return {
      root, spot: [0, 0.8, 0], view: 110, mat, reset, final, steps, decor: [],
      // demo fly-in in the manual's order (r7)
      pieces: () => [top, ...studs, ...legs, ...fittings, ...fitScrews, [shelf, [0, -1, 0], 0], ...shelfScrews], // the shelf rises between the legs (r7: it came through them)
      center: [0, 22, 0], explode: 16,
      boxParts: [[top], legs, [shelf], studs, fittings, fitScrews, shelfScrews, [jig]], // r15: the jig maps its step 1 model
      closeShot: [0, 22, 0, 0.9], badgeAt: [0, H + 10, 0], demoShadow: null,
    };
  }
  PRODUCTS.lackcoffee.build = buildLackCoffee;
