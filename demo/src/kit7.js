  // =====================================================================
  // Product build, batch 7: MULIG clothes rack. Same contract as the other builds (see above buildLack).
  // Local origin: floor, centre of the rack. Width along x, feet along z. Built in the upright pose;
  // the guided steps lay the whole rack on its back like the manual does.
  // =====================================================================
  function buildMulig(K) {
    const { THREE, M, PI } = K;
    const mat = K.woodMat(PRODUCTS.mulig.finishes[0]);
    const V = (x, y, z = 0) => new THREE.Vector3(x, y, z);
    // measured off the cover against the product page's 99 x 46 x 152 cm: the top rail's legs are short (the joints sit
    // about 22 cm under the top), and the feet's glides end 46 cm apart (v125)
    const XP = 47.9, JOINT = 130, TOPY = 150, R = 10, TR = 1.6, DEPTH = 21.4;
    // feet (manual cover and 3): a bar raised BAR_Y off the floor, its ends curving down onto glides, with a narrowed
    // spigot in the middle that goes up inside the upright tube's end (manual 3's insets: the spigot carries the spring
    // button, which clicks out through the tube's hole). Manual 4: an Allen screw through the tube's outer side into it
    const BAR_Y = 6, TUBE_END = BAR_Y + TR, SPIGOT = 6, BOLT_Y = TUBE_END + 5, BUTTON_Y = TUBE_END + 4;
    const root = new THREE.Group();
    const rack = new THREE.Group(); root.add(rack);
    const tubeMesh = (curve, seg = 40) => K.withEdges(new THREE.TubeGeometry(curve, seg, TR, 12, false), mat, 40);

    // top rail: U shape with rounded corners
    const path = new THREE.CurvePath();
    path.add(new THREE.LineCurve3(V(-XP, JOINT), V(-XP, TOPY - R)));
    path.add(new THREE.QuadraticBezierCurve3(V(-XP, TOPY - R), V(-XP, TOPY), V(-XP + R, TOPY)));
    path.add(new THREE.LineCurve3(V(-XP + R, TOPY), V(XP - R, TOPY)));
    path.add(new THREE.QuadraticBezierCurve3(V(XP - R, TOPY), V(XP, TOPY), V(XP, TOPY - R)));
    path.add(new THREE.LineCurve3(V(XP, TOPY - R), V(XP, JOINT)));
    const rail = tubeMesh(path, 120); rack.add(rail);
    /** A punched hole decal on a tube's -z face (the face that is up while the rack lies flat), for a spring button. */
    const buttonHole = (parent, x, y) => { const h = K.plain(new THREE.CircleGeometry(0.62, 16), M.hole); h.rotation.y = PI; h.position.set(x, y, -TR - 0.02); parent.add(h); return h; };
    // r8: manual 1 and 3 draw the hole each spring button clicks out through; it is punched in the rail and the tube
    [-XP, XP].forEach((x) => buttonHole(rail, x, JOINT + 3));
    // r12: the tube ends are open (TubeGeometry), and from outside the open end showed the background through the part
    // instead of a bore: a dark disc just inside each open end the next part slides into (the rail's 2 ends, the tubes'
    // lower ends), so the opening reads as a hole before the spigot arrives
    const bore = (parent, x, y) => K.tubeEnd(parent, [x, y, 0], [0, -1, 0], TR * 0.86); // r12: the engine's tube end (opens down)
    [-XP, XP].forEach((x) => bore(rail, x, JOINT));

    // upright tubes: origin at the joint so they can slide out along -y. Manual 1: a narrowed end goes up inside the
    // top rail and its spring button clicks out through a hole in the rail. Manual 1 and 3 draw every button and hole on
    // the face that is up while the rack lies flat. The cover (p1) shows the front of both joints with no button, so
    // that face is the back (-z), and the rack lies on its front for steps 1 to 5 (settled r5, was the front)
    // userData.retracts (r12, audit A4): pressed, it sinks into its own spigot, as the real spring button does
    const button = (g, y) => { const b = K.plain(new THREE.SphereGeometry(0.5, 8, 6), M.metal); b.position.set(0, y, -TR); b.userData.retracts = true; g.add(b); return b; };
    const buttons = []; // [tube 0, tube 1, foot 0, foot 1]: pressed in by the fingertip while their part slides in
    const tubes = [-XP, XP].map((x) => {
      const sx = Math.sign(x), g = new THREE.Group(); g.position.set(x, JOINT, 0);
      g.add(tubeMesh(new THREE.LineCurve3(V(0, 0), V(0, TUBE_END - JOINT)), 2));
      g.add(K.withEdges(new THREE.CylinderGeometry(TR * 0.75, TR * 0.75, 6, 12).translate(0, 3, 0), mat, 40));
      buttons.push(button(g, 3));
      buttonHole(g, 0, BUTTON_Y - JOINT); // the foot's button clicks out here (manual 3's inset)
      bore(g, 0, TUBE_END - JOINT);
      rack.add(g); return g;
    });

    // feet: a bar along z with upturned ends and a socket in the middle
    const feet = [-XP, XP].map((x) => {
      const g = new THREE.Group(); g.position.set(x, 0, 0);
      const bar = new THREE.CurvePath();
      bar.add(new THREE.QuadraticBezierCurve3(V(0, 1.4, -DEPTH), V(0, BAR_Y, -DEPTH), V(0, BAR_Y, -DEPTH + 6)));
      bar.add(new THREE.LineCurve3(V(0, BAR_Y, -DEPTH + 6), V(0, BAR_Y, DEPTH - 6)));
      bar.add(new THREE.QuadraticBezierCurve3(V(0, BAR_Y, DEPTH - 6), V(0, BAR_Y, DEPTH), V(0, 1.4, DEPTH)));
      g.add(tubeMesh(bar, 60));
      g.add(K.withEdges(new THREE.CylinderGeometry(TR * 0.75, TR * 0.75, SPIGOT + TR, 12).translate(0, BAR_Y + (SPIGOT + TR) / 2, 0), mat, 40));
      buttons.push(button(g, BUTTON_Y));
      // glides under the turned-down ends
      [-DEPTH, DEPTH].forEach((z) => { const c = K.withEdges(new THREE.CylinderGeometry(TR, TR, 1.6, 12).translate(0, 0.8, 0), M.plastic, 40); c.position.z = z; g.add(c); });
      rack.add(g); return g;
    });

    // manual 4 (and the cover): an oval crossbar spans the 2 tubes just above the feet. The parts page lists only the
    // hardware, so the crossbar shows up first in drawing 4: its ends take the Allen screws, through each tube and spigot
    const CROSS_L = 2 * (XP - TR);
    const cross = new THREE.Group();
    const crossBar = K.withEdges(new THREE.CylinderGeometry(1, 1, CROSS_L, 16).rotateZ(PI / 2), mat, 40);
    crossBar.scale.set(1, 1.3, 0.8); // oval, the long side in the frame's plane
    cross.add(crossBar); cross.position.set(0, BOLT_Y, 0); rack.add(cross);

    // manual 2 (and the cover's right joint): each small screw goes in across the U, from the tube's inner side, through
    // the rail into the spigot; the pan head stands on the rail
    // r9: 122006's shank is about 1.1 times its head across on page 2 (2.0 before): 1.2 long, through the rail wall into the spigot
    const smalls = [-XP, XP].map((x) => { const sx = Math.sign(x); return K.placedScrew(rack, 0.8, 0.25, [x - sx * (TR + 0.05), JOINT + 4.5, 0], [0, 0, sx * PI / 2], [-sx * 6, 0, 0], "cross", { head: "pan", drawn: { headD: 1, len: 1.1, src: "p2" } }); }); // 122006 has a pan head (manual 2); r8: it stands on the rail (0.05 off), no longer 0.45 out for a cone
    // manual 4: each Allen screw goes in from the outer side, through the tube wall into the foot's spigot
    // r9: page 2 draws 124682's shank about 2.2 times its head across (it was 2.7): 3.8 long, through the 3.2 cm tube and
    // 0.55 into the crossbar's end. r9 merge: page 2 (1:1) draws a socket cap head 9.3 mm across and 11-12 mm tall on a
    // thread 6 mm across at the crest (r 0.19): K.screw's "cap" head at that size, the length still the model's. It was
    // a 0.5 tall barrel 1.8 cm across on a 1.3 cm thread
    const bolts = [-XP, XP].map((x) => { const sx = Math.sign(x); return K.placedScrew(rack, 3.4, 0.19, [x + sx * (TR + 0.05), BOLT_Y, 0], [0, 0, -sx * PI / 2], [sx * 6, 0, 0], "hex", { head: "cap", headR: 0.465, headH: 1.15, drawn: { headD: 0.93, src: "p2" } }); }); // 124682: a socket cap, proud of the tube

    // r10: step 1 lays out the hardware page 2 draws, as the step's copy counts it: the Allen key 100002, 2 Allen screws
    // and 2 small screws. reset() hands the screws back to the rack.
    // r11: the key's size from page 4's step 4 inset, where the key stands in 124682's socket and both are drawn in one
    // view. Against the screw's cap head (9.3 mm across, page 2 at 1:1; its 11.5 mm length reads the same along the
    // screw's axis, so that axis isn't foreshortened) the key measures 3.6 cm between the bends' centre lines (the middle
    // runs across the view), and its end legs 1.4 and 1.7 cm (1.5 here), about 5 mm across flats. Page 2's perspective
    // drawing gave a smaller lower bound, 3.3 and 1.4
    const KEY = [3.6, 1.5, 0.29];
    const key = K.allenKey(1, M.steel, false, { size: KEY, crank: true });

    const all = [rail, ...tubes, ...feet, cross, ...smalls, ...bolts];
    function reset() {
      rack.position.set(0, 0, 0); rack.rotation.set(0, 0, 0);
      all.forEach((o) => { o.visible = true; o.rotation.set(0, 0, 0); o.scale.set(1, 1, 1); });
      rail.position.set(0, 0, 0);
      tubes.forEach((t, i) => t.position.set(i ? XP : -XP, JOINT, 0));
      feet.forEach((f, i) => f.position.set(i ? XP : -XP, 0, 0));
      cross.position.set(0, BOLT_Y, 0);
      buttons.forEach((b) => (b.position.z = -TR));
      [...smalls, ...bolts].forEach((o) => rack.add(o));
      K.seatScrews([...smalls, ...bolts]);
      if (key.parent) key.parent.remove(key);
    }
    /**
     * Manual 1 and 3 draw a finger pressing the spring button in before the part slides into its tube (round 6). The
     * engine's shared fingertip goes on `part` (it rides the slide) pointing down onto button `b` (rack -z is up while
     * the rack lies flat), presses it in, holds it while the part slides to `near` (the button just short of the tube's
     * mouth), lifts off, and the part is pushed home, where the button clicks out. Returns when the part is home.
     */
    const PRESSED = -1.0; // the button's centre pushed in: its outside inside the tube wall
    const pressSlide = (tl, part, b, { at, from, near, home }) => {
      const f = K.fingertip(tl), y = b.position.y, tipAt = (z) => ({ x: 0, y, z });
      // attached by a call, as the engine's press does: K.parkTools() (every step change, the audit's seeks) takes it off
      // r14: K.fingertip(tl) hides it again at the start of every pass. On a loop wrap gsap undid the hide at the end, so
      // from the second pass the fingertip rode the part from its spot on the floor through the carry until `at`
      tl.call(() => { part.add(f); f.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 0, -1)); f.userData.on = part; f.visible = true; }, null, at)
        .fromTo(f.position, tipAt(-TR - 3.5), Object.assign(tipAt(PRESSED - 0.5), { duration: 0.3, ease: "power2.out", immediateRender: false }), at)
        .fromTo(b.position, { z: -TR }, { z: PRESSED, duration: 0.12, ease: "power1.out", immediateRender: false }, at + 0.18)
        .fromTo(part.position, { y: from }, { y: near, duration: 0.9, ease: "power2.inOut", immediateRender: false }, at + 0.4)
        .fromTo(f.position, tipAt(PRESSED - 0.5), Object.assign(tipAt(-TR - 4), { duration: 0.25, ease: "power2.in", immediateRender: false }), at + 1.35)
        .set(f, { visible: false }, at + 1.6)
        .fromTo(part.position, { y: near }, { y: home, duration: 0.35, ease: "power2.out", immediateRender: false }, at + 1.65)
        .fromTo(b.position, { z: PRESSED }, { z: -TR, duration: 0.08, ease: "power1.out", immediateRender: false }, at + 2.0);
      return at + 2.08;
    };
    /**
     * Lays the rack on its front like the manual, back face (buttons) up: rack y becomes world -z, rack -z world up and
     * rack x world -x, so root-space points mirror x. Feet hang under it, so it rests on them.
     */
    const layFlat = (lift) => { rack.rotation.set(-PI / 2, PI, 0); rack.position.set(0, lift, 76); };

    /** Step 1's spot for tube i, lying on the floor beside the rail: step 2 picks each tube up from here (r7). */
    const tubeAside = (i) => [i ? XP + 18 : -XP - 18, JOINT - 6, 0];
    // r13 (Yassir's decision 2): the feet and the crossbar wait on the floor where step 1 laid them until their step, then
    // are carried from there. The crossbar lies beyond the tubes' ends (rack y -14, world z 90): at rack y 10 it lay
    // between the tube ends, nearly where it is fitted, and read as already in place
    const CROSS_LAY = -14;
    /** Lays a foot or the crossbar at its step 1 spot (rack frame), resting on the floor in whatever pose the rack is in. */
    const laySpot = (o) => {
      o.visible = true;
      if (o === cross) { cross.rotation.set(0, 0, 0); cross.position.set(0, CROSS_LAY, 0); }
      else { const i = feet.indexOf(o); o.rotation.set(-PI / 2, 0, 0); o.position.set(i ? 16 : -16, 76 - 34, 0); }
      K.restOnFloor(o);
    };
    /** `o`'s pose in root space now, for K.carry. */
    const rootPose = (o) => { const par = o.parent; root.attach(o); const pose = { p: o.position.toArray(), r: [o.rotation.x, o.rotation.y, o.rotation.z] }; par.attach(o); return pose; };
    function final() {}
    const steps = [
      () => {
        layFlat(TR);
        tubes.forEach((t, i) => t.position.set(...tubeAside(i)));
        // rack y is world -z and rack -z is up here (laid flat): the feet stand on their glides between the tubes, the crossbar in front
        [...feet, cross].forEach(laySpot);
        // page 2's hardware row, lying in front of the feet (root space): the key, the 2 Allen screws, the 2 small screws
        root.add(key); key.visible = true; key.position.set(16, 0, 50); key.rotation.set(PI / 2, 0, 0.3);
        // r10 review: lying along z, side by side across x (they lay along x, 2.4 apart, and each head sat in the shank before it)
        // r12 (audit A10): the Allen screws and the small screws 6 cm nearer the camera and 12 to the right (the crossbar lies at
        // z 66) and the key 8 cm further left (it was 24): side by side, their 3 tags stacked up to 43 px off them
        [...bolts, ...smalls].forEach((o, i) => { root.add(o); o.visible = true; o.position.set(32 + (i % 2) * 2.4 + (i < 2 ? 0 : 12), 0, i < 2 ? 54 : 60); o.rotation.set(PI / 2, 0, 0); });
        K.restOnFloor(key, ...bolts, ...smalls);
        K.dropIn([rail, ...tubes, ...feet, cross], { z: "-=24", gap: 0.08 }); // rack -z is up while it lies on its front
        K.dropIn([key, ...bolts, ...smalls], { lift: 24, gap: 0.08 }); // in root
        // r10 review: the key and the 4 screws get their part numbers (page 2), and each label sits on its parts (the feet's
        // label hung between them, the crossbar's past its end)
        K.setLabels([{ html: "1x", at: [0, 4, 76 - TOPY] }, { html: "2x", at: [XP + 18, 4, 76 - 40] }, { html: "2x", at: [16, 6, 34] }, { html: "1x", at: [-(CROSS_L / 2 - 12), 4, 76 - CROSS_LAY] }, // the far end from the hardware tags, or they stack onto it
          { html: "1x<small>100002</small>", at: [15, 0.5, 50], side: "left" }, { html: "2x<small>124682</small>", at: [33.2, 0.5, 54], side: "above" }, { html: "2x<small>122006</small>", at: [47.5, 0.5, 60], side: "right" }]); // r16 (audit: tags over their parts): the hardware tags beside the key and the screws. r17 merge (audit: tag beside its own group): the Allen screws' tag above them; right of them it ran onto the small screws
        K.camTo([0, 0, 0], 0.62);
      },
      ({ st }) => {
        layFlat(TR); [...smalls, ...bolts].forEach((o) => (o.visible = false));
        [...feet, cross].forEach(laySpot); // r13: waiting on the floor
        const done = st.tasks[1], a = nextIndex(done);
        // a tube not yet fitted still lies where step 1 put it (r7: it vanished between the steps)
        tubes.forEach((t, i) => { if (!done[i]) t.position.set(...tubeAside(i)); });
        K.tasks([-1, 1].map((sx) => [-sx * XP, TR + 1, 76 - JOINT]), done, a, 14);
        if (a >= 0) {
          const tl = K.tl({ repeat: -1, repeatDelay: 1, delay: 0.3 });
          // each loop opens on the tube's end, where a finger presses its spring button in (manual 1); the tube slides in
          // up to the rail, the finger lets go, and the camera closes on the joint where the button clicks out through
          // the rail's hole (manual 1's inset); root x mirrors rack x while it lies flat
          const rx = a ? -XP : XP;
          // picked up off the floor and lined up with the rail's end (its top end stays below the joint the whole way)
          tl.fromTo(tubes[a].position, { x: tubeAside(a)[0], y: tubeAside(a)[1] }, { x: -rx, y: JOINT - 40, duration: 0.55, ease: "power2.inOut" }, 0);
          K.follow(tl, 0.6, [rx, 2 * TR, 76 - JOINT + 20], 1.3);
          // the button 4 cm short of the rail's end when the finger lifts: the finger stays clear of the rail
          const home = pressSlide(tl, tubes[a], buttons[a], { at: 0.7, from: JOINT - 40, near: JOINT - 7, home: JOINT });
          K.follow(tl, home, [rx, 2 * TR, 76 - JOINT - 3], 2.0);
          tl.to({}, { duration: 1 }, home); // hold on the button
        }
        K.setLabels([{ html: "Click", at: a > 0 ? [-XP - 14, 6, 76 - JOINT + 6] : [XP + 10, 6, 76 - JOINT - 6] }]); // beside the joint's ring, outboard (r14, audit A4: the right one past the joint, the left one further out, off the finger's path)
        K.camTo([0, 0, 0], 0.62);
      },
      () => {
        layFlat(TR); bolts.forEach((o) => (o.visible = false));
        [...feet, cross].forEach(laySpot); // r13: waiting on the floor
        const tl = K.tl({ repeat: -1, repeatDelay: 1, delay: 0.3 });
        // each joint close up, as manual 2's inset, seen from across the U so the inner face shows
        K.driveFollow(tl, smalls, { at: 0.7, zoom: 2.6, yaw: (c) => K.yawToward([-Math.sign(c[0]), 0, 0.6]) });
        K.setLabels([{ html: "2x", at: [XP, 6, 76 - JOINT] }]); // r10 audit: over a joint (it hung between the two, 18 cm from both)
        // r17 merge (audit: waiting parts cut by the step view): step 2's view, the crossbar waiting past the tube ends in it
        // (at [0, 0, 76 - JOINT] and 1.1 it was half off); driveFollow closes on each joint
        K.camTo([0, 0, 0], 0.62);
      },
      ({ st }) => {
        layFlat(DEPTH + TR); bolts.forEach((o) => (o.visible = false));
        const done = st.tasks[3], a = nextIndex(done);
        // r13: the crossbar and a foot not fitted yet wait on the floor (step 1's spots); the foot fitted now is carried
        // from there. Rack -z is world up: raised DEPTH in the rack's frame they stay on the floor while the rack is lifted
        const rings = feet.map((f) => [-f.position.x, DEPTH + TR + 3, 76 - 8]);
        const waiting = [cross, ...feet.filter((f, i) => !done[i])];
        waiting.forEach(laySpot);
        const lifting = a >= 0 && !done.some(Boolean);
        if (!lifting) K.tasks(rings, done, a, 14);
        if (a >= 0) {
          const tl = K.tl({ repeat: -1, repeatDelay: 1, delay: 0.3 });
          // picked up off the floor and lined up under the tube's end. While the rack is lifted (the first foot) the carry
          // starts with it: its start is read with the rack still down, so the foot leaves the floor as the rack rises
          if (lifting) { rack.position.y = TR; laySpot(feet[a]); }
          const from = rootPose(feet[a]);
          feet[a].rotation.set(0, 0, 0); feet[a].position.set(a ? XP : -XP, -30, 0);
          const c0 = 0;
          K.carry(tl, feet[a], from, { at: c0, duration: 1, lift: 10 });
          rack.position.y = DEPTH + TR;
          if (lifting) {
            // the rack lay flat on the floor at the end of step 3: it is raised by the foot's height first, so the
            // feet's lower glides clear the floor, then the foot comes (r7: it jumped up 21 cm between the steps)
            tl.fromTo(rack.position, { y: TR }, { y: DEPTH + TR, duration: 0.5, ease: "power2.inOut" }, 0);
            // the parts on the floor stay there as the rack rises (rack -z is world up)
            waiting.filter((o) => o !== feet[a]).forEach((o) => tl.fromTo(o.position, { z: o.position.z - DEPTH }, { z: o.position.z, duration: 0.5, ease: "power2.inOut" }, 0));
            K.tasks(rings, done, a, 14, { after: [tl, 0.55] });
          }
          // manual 3: a finger presses the foot's spring button in, the spigot slides up into the tube, the finger lets
          // go short of the tube's end, and the button clicks out through the tube's hole
          K.follow(tl, c0 + 1.0, [-feet[a].position.x, DEPTH + TR, 76 - TUBE_END - 8], 1.5);
          const home = pressSlide(tl, feet[a], buttons[2 + a], { at: c0 + 1.1, from: -30, near: TUBE_END - BUTTON_Y - 3, home: 0 });
          tl.to({}, { duration: 0.8 }, home); // hold on the clicked button
        }
        K.camTo([0, 14, 40], 0.62);
      },
      () => {
        layFlat(DEPTH + TR);
        const tl = K.tl({ repeat: -1, repeatDelay: 1, delay: 0.3 });
        // manual 4: the crossbar is held between the tubes, lowered in from above (rack -z is up while it lies flat).
        // r13: picked up from the floor beyond the tube ends, where it waited since step 1
        laySpot(cross); const from = rootPose(cross);
        cross.position.set(0, BOLT_Y, -16);
        const c0 = K.carry(tl, cross, from, { at: 0, duration: 1, lift: 6 });
        tl.fromTo(cross.position, { z: -16 }, { z: 0, duration: 0.9, ease: "power2.out", immediateRender: false }, c0 + 0.05);
        // each end close up, as manual 4's inset, from its own outer side: the screws go in from outside along x
        K.driveFollow(tl, bolts, { at: c0 + 1.2, overview: [[0, 18, 60], 0.75], zoom: 2.6, yaw: (c) => K.yawToward([Math.sign(c[0]), 0, 0.6]) });
        // r15 (audit A6): once the crossbar is over its place (they named the gap between the tubes while it was carried)
        const barIn = { after: [tl, c0 + 0.5] };
        K.setLabels([{ html: "1x", at: [0, DEPTH + TR + 6, 76 - BOLT_Y], ...barIn }, { html: "2x<small>124682</small>", at: [XP / 2, DEPTH + TR + 6, 76 - BOLT_Y], ...barIn }]); // r14 (audit A4): inboard, the key comes from outside along x
        K.camTo([0, 18, 60], 0.75);
      },
      () => {
        const tl = K.tl({ repeat: -1, repeatDelay: 1.6, delay: 0.4 });
        layFlat(DEPTH + TR); // stood up, its back to the camera as it rises off its front: the engine keeps the feet on the floor
        K.turnOver(tl, rack, [-PI / 2, PI, 0], [0, PI, 0], { at: 0, duration: 1.6, end: [0, 0] });
        K.camTo([0, 70, 0], 0.62);
      },
    ];
    return {
      root, spot: [0, 0.8, 0], view: 170, mat, reset, final, steps, decor: [],
      keyShape: "crank", keySize: KEY, // r9: key 100002 is Z-shaped (page 2, page 4 inset)
      pieces: () => [rail, ...tubes, ...smalls, ...feet, cross, ...bolts], center: [0, 76, 0], explode: 26, // manual order (r7)
      boxParts: [[rail], tubes, feet, [cross], bolts, smalls, [key]], // r15: the key maps its step 1 model
      closeShot: [0, 76, 0, 0.95], badgeAt: [0, TOPY + 14, 0], demoShadow: null,
    };
  }
  PRODUCTS.mulig.build = buildMulig;
