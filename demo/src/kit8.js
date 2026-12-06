  // =====================================================================
  // Product build, batch 8: BEKVÄM step stool. Same contract as the other builds (see above buildLack).
  // Local origin: floor, centre of the stool. Width along x, the steps face +z.
  // =====================================================================
  function buildBekvamStep(K) {
    const { THREE, M, PI } = K;
    const mat = K.woodMat(PRODUCTS.bekvamstep.finishes[0]);
    const V = (x, y, z) => new THREE.Vector3(x, y, z);
    const UP = V(0, 1, 0);
    // height 63 cm (product page): the top's upper face at TOP_Y + 3
    const TOP_Y = 60, FX = 20.7, STAY_Y = 28;
    // the front frame's legs end in side rails that run back under the top (cover; manual 1-3 draw them rising from the
    // lying frame); the top sits on the rails
    const RAIL_H = 3.4, RAIL_BOT = TOP_Y - RAIL_H, RAIL_END = -11;
    // the back legs sit inside the rails: the hinge's bar lies on the rail's inner face and its leaf on the back leg's
    // outer face (manual 2 and 4), so the leg's outer face is a leaf's thickness inside the rail's
    const BX = FX - 1.3 - 0.3 - 1.3;
    const frontZ = (y) => 26 - 19 * (y / TOP_Y);   // front legs lean back towards the top
    // the hinge knuckle at the rail's back end; the back legs lean forward through it
    const KN_Y = RAIL_BOT - 0.5, KN_Z = RAIL_END + 0.8, BACK_K = (KN_Z + 24) / KN_Y, BACK_TOP = TOP_Y - 1.5;
    const backZ = (y) => KN_Z + BACK_K * (y - KN_Y);
    // screw lengths from the parts pages (100215 ≈ 3.2 and 122824 ≈ 2.7 times 109180)
    const L_LONG = 5.2, L_TOP = 4.5, L_SHORT = 1.6;
    /** Square beam between two points. */
    const beam = (a, b, w, d, m = mat) => {
      const dir = b.clone().sub(a), len = dir.length();
      const o = K.withEdges(K.worldUVs(new THREE.BoxGeometry(w, len, d)), m, 40); // r8: grain in world cm along the beam
      o.quaternion.setFromUnitVectors(UP, dir.normalize()); o.position.copy(a).add(b).multiplyScalar(0.5); return o;
    };
    const box = (w, h, d, m, x, y, z) => { const o = K.withEdges(K.worldUVs(new THREE.BoxGeometry(w, h, d)), m, 40); o.position.set(x, y, z); return o; };
    const root = new THREE.Group();
    // every part rides in `asm`, so a step can lay the whole stool down the way the manual does (step 4)
    const asm = new THREE.Group(); root.add(asm);

    const frontG = new THREE.Group(); asm.add(frontG);
    [-FX, FX].forEach((x) => {
      frontG.add(beam(V(x, 0, frontZ(0)), V(x, TOP_Y, frontZ(TOP_Y)), 2.6, 4.4));
      const zf = frontZ(TOP_Y) + 2.2;
      frontG.add(box(2.6, RAIL_H, zf - RAIL_END, mat, x, RAIL_BOT + RAIL_H / 2, (zf + RAIL_END) / 2));
    });

    const STEP_Y = [20, 40];
    // r9: the cover draws each step's top front edge rounded (the "Rounded edge" inset, page 5): a 2.2 x 13 profile with a
    // 1 cm round on that edge, extruded across the 38.8 between the legs. Shape x is world -z, so x = -6.5 is the front
    const treadGeo = (() => {
      const W = 2 * FX - 2.6, R = 1, sh = new THREE.Shape();
      sh.moveTo(-6.5, 0); sh.lineTo(6.5, 0); sh.lineTo(6.5, 2.2); sh.lineTo(-6.5 + R, 2.2); sh.quadraticCurveTo(-6.5, 2.2, -6.5, 2.2 - R); sh.lineTo(-6.5, 0);
      return K.worldUVs(new THREE.ExtrudeGeometry(sh, { depth: W, bevelEnabled: false, curveSegments: 6 }).rotateY(PI / 2).translate(-W / 2, 0, 0));
    })();
    const treads = STEP_Y.map((y) => { const t = K.withEdges(treadGeo, mat, 40); t.userData.home = V(0, y, frontZ(y) - 3); asm.add(t); return t; });

    // the front legs lean back: their axis and the outward normal of their back face (manual 2 screws the hinge's base
    // onto that face, just under the rail)
    const LEAN = Math.atan2(26 - frontZ(TOP_Y), TOP_Y), LEG_BACK = V(0, -Math.sin(LEAN), -Math.cos(LEAN));
    const legPoint = (sx, y, out) => V(sx * FX, y, frontZ(y)).addScaledVector(LEG_BACK, out); // on the leg's centre line, `out` cm back
    const PLATE_Y = RAIL_BOT - 4;
    const BACK_UP = V(0, 1, BACK_K).normalize();
    /** Hinge 122127 (parts page): a base on the leg's back face, a bar up the rail's inner face, the knuckle at the
     * rail's end and the leaf that the back leg is screwed to. Its group sits at the knuckle. */
    const hinges = [-1, 1].map((s) => {
      const h = new THREE.Group(), kn = V(s * (FX - 1.45), KN_Y, KN_Z); h.userData.home = kn; asm.add(h);
      const base = K.block(2.4, 7, 0.3, M.metal); base.rotation.x = -LEAN;
      base.position.copy(legPoint(s, PLATE_Y - 3.5, 2.35)).sub(kn); h.add(base);
      // r9: the bar lies flat under the rail, its 2 countersunk holes facing down: page 4 draws them on its broad face, the
      // page 6 step 3 inset puts 122824 through it beside the knuckle, and the page 7 inset shows that head on a flat plate
      // under the rail. It stood on the rail's inner face before. Its inner edge lines up with the knuckle
      const barEnd = frontZ(RAIL_BOT) - 2.3, barLen = barEnd - KN_Z;
      h.add(box(2.4, 0.3, barLen, M.metal, s * 1.2, RAIL_BOT - 0.15 - KN_Y, barLen / 2));
      const knuckle = K.withEdges(new THREE.CylinderGeometry(0.45, 0.45, 0.5, 14), M.metal, 40); knuckle.rotation.z = PI / 2; h.add(knuckle);
      const leaf = box(0.3, 8, 2.4, M.metal, 0, 0, 0); leaf.quaternion.setFromUnitVectors(UP, BACK_UP);
      leaf.position.copy(BACK_UP).multiplyScalar(-4.2); h.add(leaf);
      return h;
    });

    // r9: the cover draws the top with rounded corners (about 1.5 cm against its 44 cm width) and softened edges: a
    // rounded rectangle extruded 2.2 with a 0.4 bevel round it, 44 x 3 x 30 overall as before, its underside at y = 0
    const top = (() => {
      const w = 44 - 0.8, d = 30 - 0.8, r = 1.5, sh = new THREE.Shape();
      sh.moveTo(-w / 2 + r, -d / 2); sh.lineTo(w / 2 - r, -d / 2); sh.quadraticCurveTo(w / 2, -d / 2, w / 2, -d / 2 + r);
      sh.lineTo(w / 2, d / 2 - r); sh.quadraticCurveTo(w / 2, d / 2, w / 2 - r, d / 2); sh.lineTo(-w / 2 + r, d / 2);
      sh.quadraticCurveTo(-w / 2, d / 2, -w / 2, d / 2 - r); sh.lineTo(-w / 2, -d / 2 + r); sh.quadraticCurveTo(-w / 2, -d / 2, -w / 2 + r, -d / 2);
      const g = new THREE.ExtrudeGeometry(sh, { depth: 2.2, bevelEnabled: true, bevelThickness: 0.4, bevelSize: 0.4, bevelSegments: 2, curveSegments: 6 });
      return K.withEdges(K.worldUVs(g.rotateX(-PI / 2).translate(0, 0.4, 0)), mat, 40);
    })();
    asm.add(top);

    // back frame swings on the hinge axis, so its group sits at the pivot
    const PIVOT = V(0, KN_Y, KN_Z);
    const backG = new THREE.Group(); asm.add(backG);
    const local = (x, y, z) => V(x, y, z).sub(PIVOT);
    [-BX, BX].forEach((x) => backG.add(beam(local(x, 0, backZ(0)), local(x, BACK_TOP, backZ(BACK_TOP)), 2.6, 4)));
    backG.add(beam(local(-BX, 10, backZ(10)), local(BX, 44, backZ(44)), 2, 1.6));
    backG.add(beam(local(BX, 10, backZ(10)), local(-BX, 44, backZ(44)), 2, 1.6));

    // folding stays: metal strips from the front leg's outer face back to the back leg's outer face
    const STAY_LEN = frontZ(STAY_Y) - backZ(STAY_Y);
    // manual 5: a washer 110097 between the stay and the leg at each screw, so the stay stands 0.2 cm further out
    const washers = [], sleeves = [];
    const stays = [-1, 1].map((s) => {
      const g = new THREE.Group(); g.userData.home = V(s * (FX + 1.7), STAY_Y, frontZ(STAY_Y));
      // the back leg's outer face is FX - BX cm further in than the front leg's: the stay runs at an angle in plan
      // (manual 5 draws it on both legs' faces), turned so both washers (z -1 and -(STAY_LEN - 1)) sit flush
      const k = (FX - BX) / (STAY_LEN - 2);
      g.userData.yaw = s * Math.asin(k); g.userData.home.x += s * k; // the front washer stays where it was
      // r10: two links pinned together (page 4 parts, page 8 L/R insets): a short link from the back leg's screw to the
      // pivot, 0.39 of the hole-to-hole span (page 4: 0.387 on 122128, 0.392 on 122148), and a long link on to the front
      // leg's screw. The long link's round end lies over the short one's at the pivot (page 8 insets), with its pin. It was
      // one straight strip
      const PIV = -(STAY_LEN - 1) + 0.39 * (STAY_LEN - 2);
      const shortLink = K.withEdges(new THREE.BoxGeometry(0.4, 1.8, PIV + STAY_LEN), M.steel, 40); shortLink.position.z = (PIV - STAY_LEN) / 2; g.add(shortLink);
      const longLink = K.withEdges(new THREE.BoxGeometry(0.4, 1.6, -PIV), M.steel, 40); longLink.position.z = PIV / 2; g.add(longLink);
      const eye = K.withEdges(new THREE.CylinderGeometry(0.9, 0.9, 0.3, 18).rotateZ(PI / 2), M.steel, 40); eye.position.set(s * 0.35, 0, PIV); g.add(eye);
      const pin = K.withEdges(new THREE.CylinderGeometry(0.35, 0.35, 0.95, 12).rotateZ(PI / 2), M.metal, 40); pin.position.set(s * 0.2, 0, PIV); g.add(pin);
      // the locking sleeve rides on the short link next to the pivot (page 4); page 9 pushes it down over the joint by hand.
      // r10 review: seated, it covers the joint. Page 9's right inset draws the clip pressed down over the links' meeting
      // point with the pivot eye showing at its side, so it reaches 0.3 past PIV over the eye (it stopped at the eye's
      // edge, 0.9 short of the joint). Its centre stands 0.3 up: the clip's bridge rides over the strip's top edge, open
      // underneath, as both page 9 insets draw it (a reading of the drawing, not a printed size)
      const sleeve = K.withEdges(new THREE.BoxGeometry(1.0, 2.2, 2.2), M.steel, 40);
      sleeve.userData.home = [0, 0.3, PIV - 0.8]; sleeve.userData.out = [0, 2.6, 0]; sleeve.position.fromArray(sleeve.userData.home);
      g.add(sleeve); sleeves.push(sleeve);
      // held on the stay's inner face over each screw hole, so they swing in with it (strip: local x ±0.2)
      [-1, -(STAY_LEN - 1)].forEach((z) => {
        // r9: page 3 draws 110097 black and about 1.6 times the screw head across (r 0.6 was smaller than the head)
        const w = K.withEdges(new THREE.CylinderGeometry(0.85, 0.85, 0.2, 16), M.plastic, 40); w.rotation.z = PI / 2; w.position.set(-s * 0.3, 0, z);
        g.add(w); washers.push(w); w.userData.par = g; w.userData.pose = [w.position.clone(), w.rotation.clone()]; // r10: step 1 lays it out loose
      });
      asm.add(g); return g;
    });

    // screws, placed as the manual draws them (AA-498351-9). Shafts: -x is (0,0,-PI/2), +x (0,0,PI/2), -y (0,0,0), +y (PI,0,0).
    const SIDES = [-1, 1];
    // manual 1: a long screw 100215 through each front leg into each end of a step, head flush (the "!" panel)
    const longScrews = STEP_Y.map((y) => SIDES.map((sx) => K.placedScrew(asm, L_LONG, 0.3, [sx * (FX + 1.3), y + 1.1, frontZ(y + 1.1)], [0, 0, -sx * PI / 2], [sx * 4, 0, 0], "hex")));
    // short screws 109180 (r9 merge, page 3 drawn 1:1): a countersunk head 10.2 mm across, about 1.6 times the thread's
    // 6.3 mm crest (r 0.19). They were r 0.3 with the head tied to it (a 9.8 mm thread)
    // r10: all 12 are 109180. Page 3 lists 4 with the 4 washers 110097 (the stays, page 8's "4x 109180" inset) and the
    // hinge bag on page 4 lists 8 (the hinges, page 6, and the back legs, page 7). Both drawings measure the same at 1:1:
    // a head 10.3 mm across on a 6.1 mm thread
    const SHORT_R = 0.19, SHORT = { headR: 0.51, drawn: { headD: 1.02, src: "p3" } };
    // manual 2: each hinge's base lies on the back face of a front leg under the rail (K.block: 3.5 below PLATE_Y up to
    // 3.2 above it, along the leg), 2 short screws 109180 through it
    // into the leg, square to the leaning face (the frame lies face down, so they go straight down)
    const hingeScrews = SIDES.map((sx) => [PLATE_Y - 2, PLATE_Y + 1.5].map((y) => K.placedScrew(asm, L_SHORT, SHORT_R, legPoint(sx, y, 2.5).toArray(), [-PI / 2 - LEAN, 0, 0], LEG_BACK.clone().multiplyScalar(4).toArray(), "hex", SHORT)));
    // manual 3: 4 screws 122824 through the hinge bar and the rail into the top (up, in use); r9: the head sits flush in the
    // bar's countersunk hole, on its underside (0.3 under the rail)
    const topScrews = SIDES.map((sx) => [1.5, -7].map((z) => K.placedScrew(asm, L_TOP, 0.3, [sx * (FX - 0.25), RAIL_BOT - 0.3, z], [PI, 0, 0], [0, -5, 0], "hex")));
    // manual 4: 2 short screws each side through the hinge leaf into the back leg's outer face (they swing with the frame)
    const backScrews = SIDES.map((sx) => [2.5, 6].map((d) => {
      const p = V(sx * (FX - 1.3), KN_Y, KN_Z).addScaledVector(BACK_UP, -d);
      return K.placedScrew(backG, L_SHORT, SHORT_R, p.sub(PIVOT).toArray(), [0, 0, -sx * PI / 2], [sx * 4, 0, 0], "hex", SHORT);
    }));
    // manual 5: a short screw and washer at each end of each stay, into the front and back legs (they swing with the stay)
    const stayScrews = stays.map((g, i) => {
      const sx = SIDES[i];
      return [-1, -(STAY_LEN - 1)].map((z) => K.placedScrew(g, L_SHORT, SHORT_R, [sx * 0.2, 0, z], [0, 0, -sx * PI / 2], [sx * 4, 0, 0], "hex", SHORT));
    });
    const screws = [...longScrews, ...hingeScrews, ...topScrews, ...backScrews, ...stayScrews].flat();
    // r10: step 1 lays each screw out on the floor (root); reset() hands it back to the part it rides on
    screws.forEach((sc) => (sc.userData.par = sc.parent));
    const hide = (list) => list.flat().forEach((s) => (s.visible = false));

    // r10: step 1 lays out the Allen key 100092 and the key extension 121030 as page 3 draws them, side by side. The drawn
    // size is the one RAST's p7 draws full size, [5.8, 1.8, 0.23] (long arm, short arm, hex radius); page 3 here
    // measures the same at 1:1 (a 6.0 cm long arm). r10 merge: the build's keySize below, so the layout key and the key
    // that drives the screws are one size, with page 3's open slots.
    // r11: the extension's length from page 3's info panel, where the key 100092 lies in line with it, its long arm parallel
    // to the extension: the extension is 1.48 times that arm (5.8), 8.6 cm. r11 merge: the build's keyExtLen gives the
    // engine's slotted-in extension (driverFor) the same length (its 1.1 x 1.3 section is unchanged)
    const KEY = [5.8, 1.8, 0.23], EXT_LEN = 8.6;
    const key = K.allenKey(1, M.steel, false, { size: KEY });
    const extension = new THREE.Group(); root.add(extension);
    extension.add(K.withEdges(new THREE.BoxGeometry(EXT_LEN, 1.1, 1.3), M.nylon, 30));
    for (let k = 0; k < 6; k++) { const o = K.plain(new THREE.PlaneGeometry(0.9, 0.7), M.hole); o.rotation.x = -PI / 2; o.position.set((k - 2.5) * 1.2, 0.56, 0); extension.add(o); }
    // r16: wall hook 122132 (page 4 draws it with the parts, page 10 uses it): a plate with a screw hole in each upper
    // corner, its lower edge bent out into a lip ending in 3 tabs turned up. About 11 cm across, read against the 34 cm
    // stays on page 4 and the 44 cm top on page 10; it is optional and laid out in step 1 only, like the key extension
    const hook = new THREE.Group(); root.add(hook);
    const HOOK_W = 11, HOOK_H = 4, HOOK_LIP = 2.2, HOOK_T = 0.25;
    hook.add(box(HOOK_W, HOOK_H, HOOK_T, M.metal, 0, HOOK_H / 2, 0));
    hook.add(box(HOOK_W, HOOK_T, HOOK_LIP, M.metal, 0, HOOK_T / 2, HOOK_LIP / 2));
    [-1, 0, 1].forEach((k) => { const t = box(2.2, 1.4, HOOK_T, M.metal, k * 4, 0.7, HOOK_LIP); t.rotation.x = 0.3; hook.add(t); });
    [-1, 1].forEach((sx) => { const h = K.plain(new THREE.CircleGeometry(0.35, 14), M.hole); h.position.set(sx * (HOOK_W / 2 - 1), HOOK_H - 1, HOOK_T / 2 + 0.02); hook.add(h); });

    const all = [frontG, ...treads, ...hinges, top, backG, ...stays];
    function reset() {
      asm.position.set(0, 0, 0); asm.rotation.set(0, 0, 0);
      all.forEach((o) => { o.visible = true; o.rotation.set(0, 0, 0); o.scale.set(1, 1, 1); });
      washers.forEach((w) => { w.visible = true; w.userData.par.add(w); w.position.copy(w.userData.pose[0]); w.rotation.copy(w.userData.pose[1]); });
      sleeves.forEach((v) => { v.visible = true; v.position.fromArray(v.userData.home); });
      stays.forEach((g) => (g.rotation.y = g.userData.yaw)); // the swing tweens rotation.x only
      frontG.position.set(0, 0, 0);
      [...treads, ...hinges, ...stays].forEach((o) => o.position.copy(o.userData.home));
      top.position.set(0, TOP_Y, 0);
      backG.position.copy(PIVOT);
      screws.forEach((sc) => sc.userData.par.add(sc));
      K.seatScrews(screws);
      if (key.parent) key.parent.remove(key);
      extension.visible = false;
      hook.visible = false;
    }
    /**
     * Manual 3's pose: the front frame lies face down, resting on its feet and the top's front edge, so the top stands
     * at its end and the 4 screws go in sideways. The angle puts both contacts on the floor: the feet's front edge and
     * the top's upper front edge, (TOP_Y + 3)·cos θ = (15 − zFoot)·sin θ.
     */
    const LAID = [Math.atan2(TOP_Y + 3, 15 - (frontZ(0) + 2.2 * Math.cos(LEAN))), 0, 0];
    const layDown = () => K.poseOnFloor(asm, LAID, { around: [frontG, top] });
    /** Manual 1-2's pose: the front frame alone, lying face down on the floor (its legs' front faces down). */
    const FACE_DOWN = [PI / 2 + LEAN, 0, 0];
    const layFace = () => K.poseOnFloor(asm, FACE_DOWN, { around: [frontG] });
    function final() {}
    const steps = [
      () => {
        frontG.position.z = 22; backG.position.z = PIVOT.z - 26; top.position.set(0, 0, 0);
        // r14 review (audit A1): each tread's inner edge 1 cm outside the front legs' outer faces (FX + 1.3; the tread is
        // 2 FX - 2.6 wide). At x ±40 it lay 1.4 cm over the right leg's foot and dropped in through it
        const TREAD_X = 2 * FX + 1;
        treads.forEach((t, i) => t.position.set(i ? TREAD_X : -TREAD_X, 0, 44));
        // in front of the top, between the front legs: at their own spot they stood inside the top board (r6)
        hinges.forEach((h, i) => h.position.set(i ? 10 : -10, 0, 22)); K.restOnFloor(...hinges); // the arm hangs below the plate
        stays.forEach((g, i) => g.position.set(i ? 46 : -46, 1, 10));
        // page 3: the key in front, between the steps; its extension further back on the right (r10, see the labels)
        root.add(key); key.visible = true; key.position.set(-12, 0, 45); key.rotation.set(PI / 2, 0, 0.3); // r10: clear of the long screws' tips
        extension.visible = true; extension.position.set(28, 0, 22); extension.rotation.set(0, 0.3, 0);
        hook.visible = true; hook.position.set(42, 0, 27); hook.rotation.set(-PI / 2, 0, 0); // lying on its back, the holes and the lip up
        // and the screws in rows as pages 3-4 list them: 4 long 100215 and 4 screws 122824, then the 12 short 109180
        // r10 review: each screw lies along z and the row steps along x, across them (they lay along x, 1.4-1.6 apart, and each
        // head sat in the shank before it)
        const row = (list, x0, z, dx) => list.forEach((sc, i) => { root.add(sc); sc.visible = true; sc.position.set(x0 + i * dx, 0, z); sc.rotation.set(PI / 2, 0, 0); });
        const hw = [longScrews.flat(), topScrews.flat(), [...hingeScrews, ...backScrews, ...stayScrews].flat()];
        // r12 (audit A10): the short screws' row 8 cm in front of the others (4): their tag stacked 42 px off it
        row(hw[0], -18, 55, 1.6); row(hw[1], -8, 55, 1.6); row(hw[2], -18, 67, 1.4); // r17 review (A14): 12 cm back, 8 let the stacker set "4x 100215" against this row
        // r10: page 3 draws the 4 washers 110097 loose beside the screws; they ride the stays from step 5 (reset hands them back)
        washers.forEach((w, i) => { root.add(w); w.visible = true; w.position.set(24 + i * 2.2, 0, 30); w.rotation.set(0, 0, 0); });
        K.holesUp(washers);
        K.restOnFloor(key, extension, hook, ...hw.flat(), ...washers);
        K.dropIn([...all, key, extension, hook, ...hw.flat(), ...washers], { lift: 20, gap: 0.03 });
        // r10 review: labels with part numbers (pages 3-4) on the hinges, stays, key, extension, screw rows and washers. The
        // extension and washers lie apart from the screws, back between the right step and stay, so on a phone their tags
        // don't stack down under the controls. r17 merge (audit: tag beside its own group): the key's tag 3 cm right, over its
        // bend; it stacked over the long screws
        K.setLabels([{ html: "1x", on: frontG }, { html: "1x", on: top }, { html: "1x", on: backG }, { html: "2x", at: [TREAD_X, 4, 44] }, { html: "2x<small>122127</small>", at: [11.2, 4, 30] }, { html: "1x<small>122128</small>", at: [-44.5, 4, -7] },
          { html: "1x<small>122148</small>", at: [44.5, 4, -7] }, { html: "1x<small>100092</small>", at: [-9, 0.5, 44], side: "above" }, { html: "1x<small>121030</small>", at: [28, 1, 22], side: "above" },
          // r16 (audit: tags over their parts): the screw rows' tags at their outer ends, beside them (centred, they hid the rows)
          { html: "4x<small>100215</small>", at: [-19.5, 0.5, 55], side: "left" }, { html: "4x<small>122824</small>", at: [-2, 0.5, 55], side: "right" }, { html: "12x<small>109180</small>", at: [-19.5, 0.5, 67], side: "left" },
          { html: "4x<small>110097</small>", at: [27.3, 0.3, 31], side: "below" }, { html: "1x<small>122132</small>", on: hook, side: "below" }]); // r16 merge: below the hook, not on it (it was 76% under its tag)
        K.camTo([0, 20, 10], 0.56); // r16 merge (audit: cut by the frame edge): 0.62 cut the left tread on a 390 px phone's square stage
      },
      ({ st }) => {
        // manual 1: the front frame lies face down, each step goes in between the legs from above and a long screw goes
        // through each leg into its end
        [...hinges, top, backG, ...stays].forEach((o) => (o.visible = false));
        layFace();
        const done = st.tasks[1], a = nextIndex(done);
        treads.forEach((t, i) => (t.visible = done[i] || i === a));
        // the step's back edge, now its top edge
        hide([...hingeScrews, ...topScrews, ...backScrews, ...stayScrews]);
        longScrews.forEach((pair, i) => pair.forEach((s) => (s.visible = !!done[i])));
        const over = K.inPose(asm, [0, 30, 8]);
        const tl = a >= 0 ? K.tl({ repeat: -1, repeatDelay: 1, delay: 0.3 }) : null;
        // r14 (audit A5): the current ring as its step lands (it showed on the empty spot first)
        K.tasks(treads.map((t) => K.inPose(asm, [0, t.userData.home.y + 1.1, t.userData.home.z - 7.5])), done, a, 5, tl ? { after: [tl, 0.75] } : {});
        if (a >= 0) {
          const t = treads[a], h = t.userData.home;
          const [dx, dy, dz] = K.poseDir(asm, [0, 22, 0]); // from above, in the lying frame
          tl.fromTo(t.position, { x: h.x + dx, y: h.y + dy, z: h.z + dz }, { x: h.x, y: h.y, z: h.z, duration: 0.9, ease: "power2.out" }, 0);
          // one screw each side of the frame: the camera faces each leg's outer side in turn
          K.driveFollow(tl, longScrews[a], { at: 1.0, overview: [over, 0.85, { yaw: PI }], zoom: 2,
            group: (sc) => Math.sign(sc.userData.home[0]), yaw: (c) => K.yawToward([Math.sign(c[0] - over[0]), 0, 0.6]) });
        }
        K.setLabels([{ html: "2x", at: [0, STEP_Y[Math.max(a, 0)], frontZ(STEP_Y[Math.max(a, 0)])], parent: asm }]); // r14 (audit A4): mid-step, off the key's path at the leg
        // r9: manual 1 looks from the feet towards the rails (feet near, rails far); from the front-right the rails were near
        K.camTo(over, 0.85, { yaw: PI });
      },
      () => {
        // manual 2: still face down, a hinge goes on the back of each leg's top end, 2 short screws straight down
        [top, backG, ...stays].forEach((o) => (o.visible = false));
        layFace();
        const tl = K.tl({ repeat: -1, repeatDelay: 1, delay: 0.3 });
        const [dx, dy, dz] = K.poseDir(asm, [0, 14, 0]);
        hinges.forEach((hg, i) => { const h = hg.userData.home; tl.fromTo(hg.position, { x: h.x + dx, y: h.y + dy, z: h.z + dz }, { x: h.x, y: h.y, z: h.z, duration: 0.7, ease: "power2.out" }, i * 0.4); });
        hide([...topScrews, ...backScrews, ...stayScrews]);
        const over = K.inPose(asm, [0, TOP_Y - 6, 6]);
        K.driveFollow(tl, hingeScrews.flat(), { at: 1.2, overview: [over, 1.0, { yaw: PI }], zoom: 2, group: (sc) => Math.sign(sc.userData.home[0]) });
        K.setLabels([{ html: "2 × 2", at: [FX - 5, PLATE_Y - 3, frontZ(PLATE_Y)], parent: asm }]); // r14 (audit A4): inside the leg, off the key's path
        K.camTo(over, 1.0, { yaw: PI }); // r9: manual 2 too looks from the feet, the hinges on the far rails
      },
      () => {
        [backG, ...stays].forEach((o) => (o.visible = false));
        // a dry run in manual 3's pose, with the assembled top, for where the tilt ends, the top's slide and the camera
        layDown();
        const end = [asm.position.x, asm.position.z], over = K.inPose(asm, [0, TOP_Y - 24, 8]);
        // slide in level with the floor (root +z); the stool's own +y would dip it under the floor in this pose
        const [, sy, sz] = K.poseDir(asm, [0, 0, 18]);
        // step 3 ends with the frame face down: it tilts onto its feet and the rail ends rise (6°) as the top goes in
        top.visible = false; layFace();
        const tl = K.tl({ repeat: -1, repeatDelay: 1, delay: 0.3 });
        const tilt = K.turnOver(tl, asm, FACE_DOWN, LAID, { at: 0, duration: 0.5, end });
        tl.set(top, { visible: true }, tilt);
        tl.fromTo(top.position, { y: TOP_Y + sy, z: sz }, { y: TOP_Y, z: 0, duration: 0.9, ease: "power2.out", immediateRender: false }, tilt);
        hide([...backScrews, ...stayScrews]);
        // the 2 screws each side sit just inside their hinge plate: the camera faces each pair from the foot end and from
        // across the stool, since from its own side the plate hides it (strict audit: from one view, one pair was hidden)
        K.driveFollow(tl, topScrews.flat(), { at: tilt + 1.0, overview: [over, 0.7, { yaw: PI }], zoom: 1.8,
          group: (sc) => Math.sign(sc.userData.home[0]), yaw: (c) => K.yawToward([-0.7 * Math.sign(c[0] - over[0]), 0, -1]) });
        // r15 (audit A6): once the top is sliding in (it named the screws with the top not yet there)
        K.setLabels([{ html: "4x", at: [0, RAIL_BOT - 2, -3], parent: asm, after: [tl, tilt + 0.5] }]); // r14 (audit A4): mid-rail, off the key's path
        // the overview from the frame's foot end, so the screw heads face the camera as the manual draws them
        K.camTo(over, 0.7, { yaw: PI });
      },
      () => {
        // manual 4: the stool is turned from manual 3's pose onto its top (the curved arrow), the back frame goes onto
        // the hinges and 2 short screws each side fix it, driven sideways through the hinge into the back leg
        stays.forEach((o) => (o.visible = false)); backG.visible = false;
        K.poseOnFloor(asm, [PI, 0, 0], { around: [frontG, top] }); // a dry run, for where the turn ends and the camera
        const end = [asm.position.x, asm.position.z], over = K.inPose(asm, [0, 34, -4]);
        layDown();
        const tl = K.tl({ repeat: -1, repeatDelay: 1.2, delay: 0.3 });
        const t = K.turnOver(tl, asm, LAID, [PI, 0, 0], { at: 0.1, duration: 1.2, end });
        // the back frame comes down onto the hinges from above: upside down, world down is the group's +y
        tl.set(backG, { visible: true }, t);
        tl.fromTo(backG.position, { y: PIVOT.y - 20 }, { y: PIVOT.y, duration: 0.8, ease: "power2.out", immediateRender: false }, t);
        hide(stayScrews);
        // r10: page 7 looks from the front-left corner: the steps on the left, the cross-braced back frame on the right
        // (from the front-right it read mirrored)
        const SIDE = { yaw: K.yawToward([-1, 0, -1]) };
        K.driveFollow(tl, backScrews.flat(), { at: t + 1.2, overview: [over, 0.8, SIDE], zoom: 1.8,
          group: (sc) => Math.sign(sc.userData.home[0]), // turns about x keep each side's x
          yaw: (c) => K.yawToward([Math.sign(c[0] - over[0]), 0, 0.8]) });
        K.setLabels([{ html: "2 × 2", at: [-BX - 8, TOP_Y - 2, -6], parent: asm }]);
        K.camTo(over, 0.8, SIDE);
      },
      ({ st }) => {
        const done = st.tasks[5], a = nextIndex(done);
        stays.forEach((g, i) => (g.visible = done[i] || i === a));
        const rings = stays.map((g) => [g.userData.home.x, STAY_Y + 1.5, g.userData.home.z - STAY_LEN / 2]);
        const tl = a >= 0 ? K.tl({ repeat: -1, repeatDelay: 1, delay: 0.3 }) : null;
        // step 5 ends upside down and manual 5 draws the stool standing: the first stay's loop stands it up first
        let t0 = 0;
        if (a >= 0 && !done.some(Boolean)) {
          stays.forEach((g) => (g.visible = false));
          K.poseOnFloor(asm, [PI, 0, 0], { around: [frontG, top] });
          t0 = K.turnOver(tl, asm, [PI, 0, 0], [0, 0, 0], { at: 0, duration: 1.2, end: [0, 0] }) + 0.2;
          tl.set(stays[a], { visible: true }, t0);
        }
        const after = t0 ? { after: [tl, t0] } : {}; // rings and label wait for the stool to stand
        // r14 (audit A5): the rings once the stay has swung most of the way down onto them (power3.out over 0.9 s)
        K.tasks(rings, done, a, 4, a >= 0 ? { after: [tl, t0 + 0.45] } : {});
        if (a >= 0) {
          tl.fromTo(stays[a].rotation, { x: -0.9 }, { x: 0, duration: 0.9, ease: "power3.out", immediateRender: !t0 }, t0); // at −1.1 its end went under the floor
          K.driveIn(tl, stayScrews[a], t0 + 1.1);
          // page 9: with the stool open, the sleeve is pushed down over the stay's joint by hand, locking it
          K.driveIn(tl, [sleeves[a]], t0 + 2.6, 0.45, null);
        }
        K.setLabels([{ html: a === 1 ? "R" : "L", at: [stays[Math.max(a, 0)].userData.home.x * 1.3, STAY_Y - 8, 0], ...after }]);
        // the left stay's screw heads face -x, away from the default view: turn to the left side for it (manual 5 shows both sides)
        K.camTo([0, 28, 0], 0.85, { yaw: a === 0 ? -1.1 : 0 });
      },
    ];
    return {
      root, spot: [0, 0.8, 0], view: 90, mat, reset, final, steps, decor: [],
      // manual 1, 2, 4 and 5 draw the Allen key slotted into extension 121030; manual 3 draws no tool, but its hex screws
      // take the same key
      // r10 merge: keySize on; the arm sweep (aimTool) now tests the extension's 4 edges too, so step 5 keeps it off the top
      keySize: KEY, keyExtension: true, keyExtLen: EXT_LEN,
      // back and stay screws (and the washers) ride on their parent groups, so the demo moves them with those
      // in the manual's order: the front frame, the steps, the hinges, the top, the back frame, the stays. The hinges come
      // in square from behind (r9: their bar now lies under the rail, so from above it cut through the rail)
      pieces: () => [frontG, ...treads, ...longScrews.flat(), ...hinges.map((h) => [h, [0, 0, -1], 0]), ...hingeScrews.flat(), top, ...topScrews.flat(), backG, ...stays], center: [0, 30, 0], explode: 16,
      boxParts: [[frontG], treads, [top], [backG], hinges, [stays[0]], [stays[1]], longScrews.flat(), topScrews.flat(), [...hingeScrews, ...backScrews, ...stayScrews].flat(), washers, [extension], [key], [hook]], // r15: the tools map their step 1 models
      // r16: the wall hook is laid out in step 1 only (optional, page 10; the finished stool in the demo doesn't carry it)
      step1Only: [13],
      closeShot: [0, 30, 0, 0.95], badgeAt: [0, TOP_Y + 14, 0], demoShadow: null,
    };
  }
  PRODUCTS.bekvamstep.build = buildBekvamStep;
