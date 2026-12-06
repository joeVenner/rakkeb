  // =====================================================================
  // Product build, batch 5: TERTIAL desk lamp. Same contract as the other builds (see above buildLack).
  // Local origin: top of the bracket, 5 cm above the desk surface (the base plate's underside, y = -5). The arm sits in
  // the x-y plane.
  // =====================================================================
  function buildTertial(K) {
    const { THREE, M, PI } = K;
    const mat = K.woodMat(PRODUCTS.tertial.finishes[0]);
    const V = (x, y, z = 0) => new THREE.Vector3(x, y, z);
    const UP = V(0, 1, 0);
    // the head hangs nearly straight down, its opening turned a little away from the arm (cover; manual 2-4 draw it upright
    // and push the shade straight up onto it). It was tilted 43 degrees towards the arm before r6
    const P1 = V(-9, 46), P2 = V(36, 52), HEAD_TILT = 0.12;
    /** Round bar between two points. */
    const rod = (a, b, r, m) => {
      const d = b.clone().sub(a), len = d.length();
      const c = K.plain(new THREE.CylinderGeometry(r, r, len, 10), m);
      c.quaternion.setFromUnitVectors(UP, d.normalize()); c.position.copy(a).add(b).multiplyScalar(0.5); return c;
    };
    const root = new THREE.Group();

    // bracket + clamp
    const bracket = new THREE.Group(); root.add(bracket);
    // manual p5 parts: a flanged base plate with 4 screw holes (the wall option, p7) under a narrower block with the pin hole
    const pinBlock = K.block(5.4, 5, 5.4, mat).translateY(-5);
    // r13: the block's pin hole is its top hole decal; the dev audit judges the pin's approach from the end of its carry (A3)
    bracket.add(K.block(10, 1.2, 8, mat).translateY(-5), pinBlock);
    [-1, 1].forEach((sx) => [-1, 1].forEach((sz) => { const h = K.plain(new THREE.CircleGeometry(0.45, 14), M.hole); h.rotation.x = -PI / 2; h.position.set(sx * 3.9, -3.78, sz * 2.9); bracket.add(h); }));
    const hole = K.plain(new THREE.CircleGeometry(1.1, 20), M.hole); hole.rotation.x = -PI / 2; hole.position.y = 0.02; bracket.add(hole);
    // r9: the block's side hole (page 5 parts drawing; the pin goes in here when the bracket is screwed to a wall, page 8)
    const sideHole = K.plain(new THREE.CircleGeometry(1.1, 20), M.hole); sideHole.position.set(0, -2.3, 2.72); bracket.add(sideHole);
    // r9 (page 5): the clamp is a round rod bent into an L. Its short top arm goes into the end of the bracket's base plate
    // from outside the desk edge (x -5), its long leg runs down past the edge, threaded below the jaw. The toothed jaw slides
    // on the rod and bears on the desk's underside, and a wing nut under it is turned by hand (step 1's arrow). Before r9
    // it was a C-clamp of flat blocks with a screw under the desk. Sizes are read against the 10 cm base plate
    const clamp = new THREE.Group(); root.add(clamp);
    // r12: the arm goes into a hole in the plate's end face at its mid-height (page 5 parts drawing, endHole below); no
    // hole was drawn, so it went into solid material
    const ROD_X = -5.6, ROD_R = 0.4, ARM_Y = -4.4, DESK_UNDER = -8, ROD_BOT = -21;
    // THREAD: the modelled thread pitch (the rod's ring spacing), not printed in the manual
    const NUT_TOP = DESK_UNDER - 1.4, NUT_H = 1.2, THREAD = 0.45;
    // the leg up to the nut's top, then the bent tube. r9 merge: one lit piece; the 1.2 cm under the nut was drawn unlit
    // while the dev audit judged a nut's visibility at a point inside the rod (it now samples the nut's rim, A1)
    const leg = K.plain(new THREE.CylinderGeometry(ROD_R, ROD_R, NUT_TOP - ROD_BOT, 10).translate(ROD_X, (ROD_BOT + NUT_TOP) / 2, 0), M.metal); clamp.add(leg);
    const rodPath = new THREE.CurvePath();
    rodPath.add(new THREE.LineCurve3(V(ROD_X, NUT_TOP), V(ROD_X, ARM_Y - 0.8)));
    rodPath.add(new THREE.QuadraticBezierCurve3(V(ROD_X, ARM_Y - 0.8), V(ROD_X, ARM_Y), V(ROD_X + 0.8, ARM_Y)));
    rodPath.add(new THREE.LineCurve3(V(ROD_X + 0.8, ARM_Y), V(-3.6, ARM_Y)));
    const rodTube = K.withEdges(new THREE.TubeGeometry(rodPath, 40, ROD_R, 10, false), M.metal, 40); clamp.add(rodTube);
    // r12 (audit A12): the arm's end is a solid rod's end: a steel disc closes it (loose in step 1, the background showed
    // through it); the leg end runs into the leg below
    const armEnd = K.plain(new THREE.CircleGeometry(ROD_R, 10), M.metal); armEnd.rotation.y = PI / 2; armEnd.position.set(-3.6, ARM_Y, 0); clamp.add(armEnd);
    rodTube.userData.capped = true;
    const endHole = K.plain(new THREE.CircleGeometry(ROD_R + 0.08, 16), M.hole); endHole.rotation.y = -PI / 2; endHole.position.set(-5.02, ARM_Y, 0); bracket.add(endHole);
    // the thread on the rod's lower part (page 5 draws it from just under the jaw to the end)
    for (let y = ROD_BOT + 0.4; y < DESK_UNDER - 1.6; y += THREAD) { const r = K.plain(new THREE.TorusGeometry(ROD_R + 0.02, 0.07, 4, 12), M.steel); r.rotation.x = PI / 2; r.position.set(ROD_X, y, 0); clamp.add(r); }
    // the jaw, snug under the desk: a collar round the rod and a tapering pad reaching in under the desk
    const jaw = K.block(1.8, 1.4, 1.8, mat); jaw.position.set(ROD_X, DESK_UNDER - 1.4, 0); clamp.add(jaw);
    const pad = K.block(5.6, 1.0, 2.4, mat); pad.position.set(ROD_X + 3.6, DESK_UNDER - 1.0, 0); clamp.add(pad);
    for (let k = 0; k < 6; k++) { const rib = K.plain(new THREE.BoxGeometry(0.12, 0.04, 2.0), M.hole); rib.position.set(ROD_X + 1.8 + k * 0.7, DESK_UNDER + 0.02, 0); clamp.add(rib); }
    // the wing nut under the jaw: a hub on the rod and a curved wing to turn it by
    const nutG = new THREE.Group(); clamp.add(nutG);
    nutG.add(K.withEdges(new THREE.CylinderGeometry(0.8, 0.9, NUT_H, 14).translate(0, -NUT_H / 2, 0), M.plastic, 40));
    nutG.add(K.withEdges(new THREE.BoxGeometry(3.8, 0.7, 1.0).translate(0, -0.45, 0), M.plastic, 40));
    const NUT_HOME = [ROD_X, NUT_TOP, 0];

    // lamp body: pin, lower arm (2 rods), elbow, upper arm (2 rods), head socket, cord
    const lamp = new THREE.Group(); root.add(lamp);
    lamp.add(K.withEdges(new THREE.CylinderGeometry(0.9, 0.9, 9, 12).translate(0, 2.5, 0), M.metal, 40));
    lamp.add(K.withEdges(new THREE.CylinderGeometry(1.8, 1.8, 3, 16).translate(0, 7, 0), mat, 40));
    [-1.1, 1.1].forEach((z) => { lamp.add(rod(V(0, 8, z), V(P1.x, P1.y, z), 0.45, mat)); lamp.add(rod(V(1.2, 8, z), V(P1.x + 3, P1.y - 2, z), 0.3, mat)); });
    const elbow = K.withEdges(new THREE.CylinderGeometry(2.2, 2.2, 3.4, 16), mat, 40); elbow.rotation.x = PI / 2; elbow.position.copy(P1); lamp.add(elbow);
    // wing knobs at the head joint and the base joint (cover, manual info page); the elbow has a plate and screws only
    const wing = (x, y, z) => { const k = K.withEdges(new THREE.BoxGeometry(4.2, 1.2, 0.8), M.plastic, 40); k.position.set(x, y, z); lamp.add(k);
      lamp.add(K.withEdges(new THREE.CylinderGeometry(0.9, 0.9, 1.4, 12).rotateX(PI / 2).translate(x, y, z - 0.8), M.plastic, 40)); };
    wing(P2.x, P2.y, 3.7); wing(0, 7, 2.6);
    [-1.1, 1.1].forEach((z) => { lamp.add(rod(V(P1.x, P1.y, z), V(P2.x, P2.y, z), 0.45, mat)); lamp.add(rod(V(P1.x + 2, P1.y - 2.2, z), V(P2.x - 3, P2.y - 2.4, z), 0.3, mat)); });
    const head = new THREE.Group(); head.position.copy(P2); head.rotation.z = HEAD_TILT; lamp.add(head);
    head.add(K.withEdges(new THREE.CylinderGeometry(3, 3.2, 7, 18).translate(0, -3.5, 0), mat, 40));
    // r9: 5 vent slots (manual 2-4 and the cover draw 5; there were 4)
    for (let k = 0; k < 5; k++) { const a = (k - 2) * 0.3, v = K.plain(new THREE.BoxGeometry(0.45, 2.6, 0.1), M.hole); v.position.set(3.11 * Math.sin(a), -3.5, 3.11 * Math.cos(a)); v.rotation.y = a; head.add(v); } // on the shell's curve
    const cord = K.plain(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([V(P2.x - 1, P2.y + 1), V(P2.x - 6, P2.y + 9), V(P1.x + 2, P1.y + 6), V(P1.x - 4, P1.y - 2), V(-5, 20), V(-6, 4), V(-8, -6)]), 60, 0.3, 6), M.charcoal);
    lamp.add(cord);
    // r12 (audit A12): the cord's open tube ends showed the background through it: a round cap on each end
    [0, 1].forEach((u) => { const c = K.plain(new THREE.SphereGeometry(0.3, 8, 6), M.charcoal); c.position.copy(cord.geometry.parameters.path.getPointAt(u)); cord.add(c); });
    cord.userData.capped = true;

    /** Coil spring from a to b: rings stacked along a local +x axis, so the group can stretch with scale.x. */
    // tightly wound, as the manual draws them (about 1 turn per 0.6 cm at the hooked length)
    // r10: page 5's parts drawing ends each spring in a round eye about as wide as the coil, turned in the plane of the
    // spring's axis; the eyes hook over the pegs. The eye centres sit on a and b, the coil between them. The eyes are
    // children of the stretching group, so each keeps its round shape with scale.x = 1 / the group's (keepEyes)
    const EYE_R = 0.5;
    const coil = (a, b, parent, n = 32) => {
      const g = new THREE.Group(), d = b.clone().sub(a), len = d.length(), c0 = 2 * EYE_R, c1 = len - 2 * EYE_R;
      for (let k = 0; k <= n; k++) { const r = K.plain(new THREE.TorusGeometry(0.55, 0.12, 6, 14), M.metal); r.rotation.y = PI / 2; r.position.x = c0 + (k / n) * (c1 - c0); g.add(r); }
      g.userData.eyes = [0, len].map((x) => { const e = K.plain(new THREE.TorusGeometry(EYE_R, 0.1, 6, 16), M.metal); e.position.x = x; g.add(e); return e; });
      g.position.copy(a); g.rotation.z = Math.atan2(d.y, d.x); parent.add(g); return g;
    };
    /** Keeps a stretching spring's eyes round: an onUpdate for the tweens on its scale.x. */
    const keepEyes = (g) => () => { const eyes = g.userData.eyes, s = 1 / g.scale.x; for (let k = 0; k < eyes.length; k++) eyes[k].scale.x = s; }; // r10: no closure per frame
    /** A hook peg standing out sideways (along z) from the arm, for a spring end to hook on. */
    const peg = (p, z0) => lamp.add(rod(V(p.x, p.y, z0), V(p.x, p.y, p.z + Math.sign(p.z) * 0.4), 0.22, M.metal));
    // the lower arm's springs come fitted (manual cover); the 2 upper ones hook from the elbow to a peg on the arm
    // (manual 3), so each end sits on a modelled peg instead of floating
    // their ends on pegs too, now that the eyes are drawn
    // r11: each peg stands on the rod it is fixed to. The lower pegs sat 0.6 cm beside the lower arm's thin rod (0.3 off its
    // surface), the upper studs 0.5 above the upper arm's rod and 0.3 outside the elbow. The ends now lie on the rod's (or the
    // elbow's) axis line, and each spring stands far enough out in z (2.1, 2.3) that its coil clears the rod beside it
    /** The point of rod a→b nearest p, at depth z. */
    const onRod = (a, b, p, z) => { const d = b.clone().sub(a).normalize(); return a.clone().addScaledVector(d, p.clone().sub(a).dot(d)).setZ(z); };
    [-2.1, 2.1].forEach((z) => {
      const [a, b] = [V(1.4, 10), V(-1.6, 25)].map((p) => onRod(V(1.2, 8), V(P1.x + 3, P1.y - 2), p, z));
      coil(a, b, lamp, 26); peg(a, Math.sign(z) * 1.1); peg(b, Math.sign(z) * 1.1);
    });
    // the stud sits about 44 % along the upper arm (manual 3), on its main rod; the elbow end 2 cm out from the elbow's
    // axis, inside its 2.2 radius
    const SPRING_A = P1.clone().addScaledVector(V(0.8, 0.6), 2), SPRING_B = onRod(P1, P2, V(11, 49.6), 0);
    const SPRINGS = [-2.3, 2.3].map((z) => [SPRING_A.clone().setZ(z), SPRING_B.clone().setZ(z)]);
    SPRINGS.forEach(([a, b]) => { peg(a, Math.sign(a.z) * 1.1); peg(b, Math.sign(b.z) * 1.1); });
    // the audit reads the hooked end (home) and the side it is pulled in from (out: back along the arm, then up, as the
    // finger comes from above), in root
    const springs = SPRINGS.map(([a, b]) => { const g = coil(a, b, root); g.userData.home = [b.x, b.y + 0.4, b.z]; g.userData.out = [0, 1, 0]; /* over the end ring, clear of its wire */ return g; });

    /**
     * Manual 3 draws a hand pinching each spring's free end, pulling it along the arm past the stud and hooking it on.
     * The engine's shared fingertip (K.fingertip, round 6) rides on that end, in root like the springs, from above and
     * a little in front so it stays clear of the arm. Tagged as the hand so the audit counts it as holding the spring.
     * K.parkTools() takes it off on every step change, so step 4 adds and aims it each time.
     */
    const FINGER_DIR = V(0, 1, 0.35).normalize();
    /** Where the fingertip pinches spring i when stretched to `sx` of its hooked length: on the coil, over its free end. */
    // a plain { x, y, z }: gsap reads a Vector3's prototype methods as properties to tween
    const pinchAt = (i, sx, up = 0.7) => { const [a, b] = SPRINGS[i], p = a.clone().lerp(b, sx).addScaledVector(FINGER_DIR, up); return { x: p.x, y: p.y, z: p.z }; };

    // shade: a bell opening downwards, child of a group placed at the head
    const shadeG = new THREE.Group(); root.add(shadeG);
    const prof = [V(3.3, 0), V(4.2, -1.5), V(6.5, -5.5), V(8, -9.5), V(8.5, -13)].map((p) => new THREE.Vector2(p.x, p.y));
    // The lathe is open, so the lamp material renders both faces (one material keeps finish changes in sync).
    mat.side = THREE.DoubleSide;
    const bell = K.withEdges(new THREE.LatheGeometry(prof, 40), mat, 40); shadeG.add(bell);
    const inner = K.plain(new THREE.CircleGeometry(8.4, 40), M.shade); inner.rotation.x = PI / 2; inner.position.y = -12.9; shadeG.add(inner);
    const placeShade = () => { shadeG.position.copy(P2); shadeG.rotation.set(0, 0, HEAD_TILT); shadeG.translateY(-5.5); };

    function reset() {
      [bracket, clamp, lamp, shadeG, ...springs].forEach((o) => { o.visible = true; o.rotation.set(0, 0, 0); o.scale.set(1, 1, 1); });
      bracket.position.set(0, 0, 0); clamp.position.set(0, 0, 0); lamp.position.set(0, 0, 0);
      nutG.position.set(...NUT_HOME); nutG.rotation.set(0, 0, 0); nutG.quaternion.identity(); nutG.visible = true; bell.rotation.set(0, 0, 0);
      springs.forEach((g, i) => { const [a, b] = SPRINGS[i], d = b.clone().sub(a); g.position.copy(a); g.rotation.set(0, 0, Math.atan2(d.y, d.x)); g.userData.eyes.forEach((e) => e.scale.set(1, 1, 1)); });
      placeShade();
    }
    // r13 (Yassir's decision 2): a part waiting for a later step stays where step 1 laid it on the desk (the plane the
    // bracket's base stands on), and is carried from there when its step comes, instead of hiding
    const DESK = -5;
    /** Lays each part at its step 1 spot on the desk; returns the last one's pose for K.carry. */
    const layOnDesk = (...objs) => {
      let pose = null;
      objs.forEach((o) => {
        if (o === lamp) { lamp.rotation.set(-PI / 2, 0, 0); lamp.position.set(-6, 0, 30); }
        else if (o === clamp) { clamp.rotation.set(0, 0, PI / 2); clamp.position.set(0, 0, 40); } // in front, under its "1x" label
        else if (o === shadeG) { shadeG.position.set(34, 0, 10); shadeG.rotation.set(0, 0, 0); }
        else { const i = springs.indexOf(o); o.position.set(6, 0, 14 + i * 3); o.rotation.set(0, 0, 0); o.scale.x = 1; keepEyes(o)(); } // r14: x 6, the first spring's far eye crossed the shade's rim at x 8
        o.visible = true; K.restOnFloor(o); o.position.y += DESK;
        pose = { p: o.position.toArray(), r: [o.rotation.x, o.rotation.y, o.rotation.z] };
      });
      return pose;
    };
    function final() {}
    const steps = [
      () => {
        // parts laid out flat in front of the bracket. r10: all on the plane the bracket's base stands on (y = DESK, the
        // desk top under the 5 cm bracket). The clamp stood upright with its rod 16 cm below that plane, and the lamp and
        // the springs lay 3 to 5 cm above it; the clamp now lies on its side
        layOnDesk(clamp, lamp, shadeG, ...springs);
        K.dropIn([bracket, clamp, lamp, shadeG, ...springs], { lift: 24, gap: 0.07 });
        K.setLabels([{ html: "1x", on: lamp }, { html: "1x", on: bracket }, { html: "1x", at: [12, DESK + 3, 44] }, { html: "1x", at: [34, DESK + 16, 10] }, { html: "2x", at: [12, DESK + 3, 16] }]);
        // r16: further right and out (it was [10, 0, 18] at 0.95): on the 390 px phone the lamp's head was cut at the right edge
        K.camTo([13, 0, 18], 0.88);
      },
      () => {
        // r13: the lamp, the shade and the springs wait out this step hidden, not on the desk: manual 1's low view under the
        // desk edge looks straight through where step 1 laid them, and they covered the bracket and the clamp
        [lamp, shadeG, ...springs].forEach((o) => (o.visible = false));
        const clampFrom = layOnDesk(clamp); clamp.rotation.set(0, 0, 0); clamp.position.set(-10, 0, 0);
        const t = K.tl({ repeat: -1, repeatDelay: 1, delay: 0.3 });
        // r13: picked up from its step 1 spot (it jumped from the desk to the bracket between the steps)
        const c0 = K.carry(t, clamp, clampFrom, { at: 0, duration: 0.9, lift: 18 }); // its rod hangs 16 cm under the arm: high enough to swing it upright clear of the desk plane
        // manual 1: the rod's top arm slides into the end of the base plate from outside the desk edge, then the wing nut
        // under the jaw is turned by hand until the jaw holds (r9: the clamp's own nut, no separate screw)
        // r12: the turns follow the rod's drawn thread (THREAD, the 0.45 cm ring spacing) over the nut's 3 cm run, about 6.7;
        // a fixed 3 turns gave 1 cm a turn
        nutG.userData.home = NUT_HOME; nutG.userData.out = [0, -3, 0]; nutG.userData.pitch = THREAD;
        t.fromTo(clamp.position, { x: -10 }, { x: 0, duration: 0.8, ease: "expo.out", immediateRender: false }, c0);
        K.handTurn(t, [nutG], { at: c0 + 1.0 });
        // on the rod, rides in with it. The start pose is set at build too: a tl.set alone shows reset()'s pose until the
        // 0.3 s delay ends, then snaps (r9 review)
        nutG.visible = true; nutG.position.set(NUT_HOME[0], NUT_HOME[1] - 3, NUT_HOME[2]);
        t.set(nutG, { visible: true }, 0).set(nutG.position, { y: NUT_HOME[1] - 3 }, 0);
        K.setLabels([{ html: "↻", at: [ROD_X - 4, NUT_HOME[1] - 3, 2] }]);
        // r9: a low view, as manual 1 draws it: the wing nut sits under the jaw
        K.camTo([-2, -11, 0], 1.6, { up: 0.15 });
      },
      () => {
        layOnDesk(shadeG, ...springs); // r13: waiting on the desk
        const lampFrom = layOnDesk(lamp); lamp.rotation.set(0, 0, 0); lamp.position.set(0, 16, 0);
        const t = K.tl({ repeat: -1, repeatDelay: 1.2, delay: 0.3 });
        // r13: stood up from the desk over the bracket, then pushed down into it
        const c0 = K.carry(t, lamp, lampFrom, { at: 0, duration: 1.1, lift: 8 });
        t.fromTo(lamp.position, { y: 16 }, { y: 0, duration: 1.1, ease: "power2.inOut", immediateRender: false }, c0 + 0.1);
        K.setLabels([{ html: "↓", at: [3, 14, 0] }]);
        K.camTo([10, 26, 0], 0.95);
      },
      ({ st }) => {
        layOnDesk(shadeG); // r13: waiting on the desk
        const done = st.tasks[3], a = nextIndex(done);
        springs.forEach((g, i) => { if (!done[i] && i !== a) layOnDesk(g); }); // the other spring waits on the desk
        // r7: each ring on the stud its spring hooks onto (it floated 8 cm short of it, over the coil)
        K.tasks(SPRINGS.map(([, b]) => [b.x, b.y, b.z]), done, a, 2.2);
        let springTag = {};
        if (a >= 0) {
          const g = springs[a], from = layOnDesk(g), [sa, sb] = SPRINGS[a], sd = sb.clone().sub(sa);
          g.position.copy(sa); g.rotation.set(0, 0, Math.atan2(sd.y, sd.x));
          const t = K.tl({ repeat: -1, repeatDelay: 0.8, delay: 0.3 });
          // r13: picked up from the desk and hooked at the elbow (its coil closing to the hand's start length on the way),
          // then stretched past the stud as before, D later
          // r14: the back spring (z -2.3) went straight through the upper arm's rods. It now comes round through the open
          // triangle under the upper arm: in front of it, through to behind the arm, up beside its place clear of the pegs
          // (they reach z -2.7), then in along the pegs' axis onto the elbow peg. The front spring's straight carry is clear
          const gap = (dz) => ({ p: [sa.x + 6, sa.y - 9, dz], r: [0, 0, Math.atan2(sd.y, sd.x)] });
          const D = (sa.z < 0
            ? K.carryPath(t, g, [from, gap(8), gap(-6), { p: [sa.x, sa.y, -6] }], { at: 0, durations: [0.8, 0.35, 0.35, 0.3], lift: [6, 0, 0, 0] })
            : K.carry(t, g, from, { at: 0, duration: 1, lift: 6 })) + 0.1;
          springTag = { after: [t, D - 0.1] };
          t.fromTo(g.scale, { x: 1 }, { x: 0.55, duration: 1, ease: "power2.inOut", onUpdate: keepEyes(g), immediateRender: false }, 0);
          // the free end is pulled past the stud (scale 1.08), then let back onto it (manual 3's hook arrow); the finger
          // tracks it with the same tweens, since the end moves linearly with scale.x
          const [x0, x1, x2] = [0.55, 1.08, 1];
          // attached by a call, as the engine's press does: K.parkTools() (every step change, the audit's seeks) takes it off
          // r14: K.fingertip(t) hides it again at the start of every pass. On a loop wrap gsap undid the hide below and the
          // position set, so the fingertip stood at the lamp's base until D on every pass after the first
          const finger = K.fingertip(t);
          t.call(() => { root.add(finger); finger.quaternion.setFromUnitVectors(UP, FINGER_DIR); finger.userData.on = g; finger.visible = true; }, null, D + 0.01)
            .set(finger.position, pinchAt(a, x0), D)
            .fromTo(g.scale, { x: x0 }, { x: x1, duration: 1.0, ease: "power2.inOut", onUpdate: keepEyes(g), immediateRender: false }, D + 0.2)
            .fromTo(finger.position, pinchAt(a, x0), Object.assign(pinchAt(a, x1), { duration: 1.0, ease: "power2.inOut", immediateRender: false }), D + 0.2)
            .to(g.scale, { x: x2, duration: 0.35, ease: "power2.out", onUpdate: keepEyes(g) }, D + 1.2)
            .to(finger.position, Object.assign(pinchAt(a, x2), { duration: 0.35, ease: "power2.out" }), D + 1.2);
          t.to(finger.position, Object.assign(pinchAt(a, x2, 3.7), { duration: 0.25, ease: "power2.in" }), D + 1.65).set(finger, { visible: false }, D + 1.9);
          // the dev audit: a hand on the spring mid-stretch (mid), and the hooked end judged once the hand is off it (t)
          g.userData.driven = { tl: t, t: D + 1.95, mid: D + 0.7, by: "hand" };
        }
        // r15 (audit A6): while a spring is carried in, once it is at the elbow (it named the arm with the springs away)
        K.setLabels([{ html: "2x", at: [0, 62, 0], ...springTag }]); // r14 (audit A4): higher, clear of the fingertip pinching the spring's free end
        K.camTo([12, 42, 0], 1.15);
      },
      ({ lang }) => {
        const end = shadeG.position.clone(), rot = shadeG.rotation.clone();
        const dir = V(Math.sin(HEAD_TILT), -Math.cos(HEAD_TILT), 0);
        // r13: picked up from the desk (step 1's spot), turned to the head's tilt under it, pushed on and twisted
        const from = layOnDesk(shadeG); shadeG.rotation.copy(rot); shadeG.position.set(end.x + dir.x * 12, end.y + dir.y * 12, end.z);
        const t = K.tl({ repeat: -1, repeatDelay: 1.2, delay: 0.3 });
        const c0 = K.carry(t, shadeG, from, { at: 0, duration: 1.1, lift: 10 });
        t.fromTo(shadeG.position, { x: end.x + dir.x * 12, y: end.y + dir.y * 12 }, { x: end.x, y: end.y, duration: 0.9, ease: "power2.out", immediateRender: false }, c0 + 0.1)
          .fromTo(bell.rotation, { y: 0 }, { y: 0.45, duration: 0.6, ease: "power2.inOut" }); // a short bayonet twist (manual 4)
        K.setLabels([{ html: ({ en: "Bulb sold separately", fr: "Ampoule vendue séparément", ar: "البولة كتباع بوحدها" })[lang], cls: "warn", at: [P2.x + 8, P2.y - 22, 0], dir: UI[lang].dir }]);
        // r17 merge (audit: waiting parts cut by the step view): the step view takes in the desk where the shade waits, and
        // the camera closes on the head as the shade arrives; on the head alone, the waiting shade was 78% off its edge
        K.follow(t, c0, [22, 40, 0], 1.1);
        K.camTo([24, 20, 6], 0.8);
      },
    ];
    return {
      root, spot: [-60, 76, 20], view: 80, mat, reset, final, steps, decor: [],
      // demo fly-in in the manual's order (r7): bracket, clamp, lamp, springs, shade
      pieces: () => [bracket, clamp, lamp, ...springs, shadeG],
      center: [10, 26, 0], explode: 22,
      boxParts: [[lamp], [bracket], [clamp], springs, [shadeG]],
      closeShot: [12, 22, 0, 0.95], badgeAt: [12, 64, 0], demoShadow: null,
    };
  }
  PRODUCTS.tertial.build = buildTertial;
