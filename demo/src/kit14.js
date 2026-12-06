  // =====================================================================
  // Product build, batch 14: HYLLIS shelving unit. Same contract as the other builds (see above buildLack).
  // Local origin: floor, centre of the unit, front +z. Built upright; steps 3-5 lay it down like the manual.
  // =====================================================================
  function buildHyllis(K) {
    const { THREE, M, PI } = K;
    const mat = K.woodMat(PRODUCTS.hyllis.finishes[0]);
    const W = 60, D = 27, H = 140, F = 3, T = 0.3, CAP = 1, LIP = 3, SL = 0.4;
    // shelf tops, bottom to top: the order of the step subs
    const SHELF_Y = [14, 56, 98, H];
    // corners as [sx, sz]: back pair first (step 3), then the front pair (step 4)
    const CORNERS = [[-1, -1], [1, -1], [-1, 1], [1, 1]];
    const root = new THREE.Group(), unit = new THREE.Group(); root.add(unit);

    // upright: an L-angle in the corner, one flange on the front or back face, one on the side
    const uprights = CORNERS.map(([sx, sz]) => {
      const g = new THREE.Group();
      const a = K.block(F, H - CAP, T, mat); a.position.set(-sx * F / 2, CAP, -sz * T / 2); g.add(a);
      const b = K.block(T, H - CAP, F, mat); b.position.set(-sx * T / 2, CAP, -sz * F / 2); g.add(b);
      unit.add(g); return g;
    });
    // foot cap 157476 on the bottom end of each upright
    const caps = CORNERS.map(([sx, sz], i) => {
      const c = K.angleCap(F, CAP, sx, sz); c.position.set(0, 0, 0); uprights[i].add(c); return c; // manual 1: a triangular foot, L plug inside the angle
    });
    // shelf: a tray whose lips hang down LIP; group origin at the top surface
    const shelves = SHELF_Y.map(() => {
      const g = new THREE.Group();
      const top = K.block(W - 0.6, 0.25, D - 0.6, mat); top.position.y = -0.25; g.add(top);
      [-1, 1].forEach((s) => {
        const lip = K.block(W - 0.6, LIP, 0.25, mat); lip.position.set(0, -LIP, s * (D / 2 - 0.45)); g.add(lip);
        const sd = K.block(0.25, LIP, D - 0.6, mat); sd.position.set(s * (W / 2 - 0.45), -LIP, 0); g.add(sd);
      });
      unit.add(g); return g;
    });
    // screws 190018 (a pan head, parts page p6; K.screw head "pan", r8), 2 per shelf corner. kind "side": through the side flange (shaft along -sx x);
    // kind "face": through the front or back flange (shaft along -sz z). Heads sit on the outer face.
    // size off the parts page (p6, drawn full size: cap 157476 spans the 3 cm angle there): a head about 8.5 mm across
    // on a shank about 8 mm long (was 14 mm across, 20 mm long)
    const mkScrew = (i, sx, sz, kind) => {
      const s = K.screw(SL, 0.19, "cross", { head: "pan", drawn: { headD: 0.85, src: "p6" } }), y = SHELF_Y[i] - LIP / 2;
      if (kind === "side") { s.rotation.set(0, 0, -sx * PI / 2); s.userData.home = [sx * (W / 2 + 0.05), y, sz * (D / 2 - F / 2)]; }
      else { s.rotation.set(sz * PI / 2, 0, 0); s.userData.home = [sx * (W / 2 - F / 2), y, sz * (D / 2 + 0.05)]; }
      s.userData.out = kind === "side" ? [sx * 4, 0, 0] : [0, 0, sz * 4];
      s.userData.upright = CORNERS.findIndex(([a, b]) => a === sx && b === sz); // the demo flies it in with that upright
      unit.add(s); return s;
    };
    // per shelf: step 3 back side screws, step 4 front side + face screws, step 5 back face screws
    const backSide = SHELF_Y.map((_, i) => [-1, 1].map((sx) => mkScrew(i, sx, -1, "side")));
    const front = SHELF_Y.map((_, i) => [-1, 1].flatMap((sx) => [mkScrew(i, sx, 1, "side"), mkScrew(i, sx, 1, "face")]));
    const backFace = SHELF_Y.map((_, i) => [-1, 1].map((sx) => mkScrew(i, sx, -1, "face")));
    const screws = [...backSide.flat(), ...front.flat(), ...backFace.flat()];
    // manual 5: 2 wall screws (not included) through the back uprights' rear flanges in the top bay, from inside the unit
    // into the wall behind (shaft -z). The wall isn't drawn; they only show in the wall task.
    // manual 5 and the cover: the pre-punched holes about 4.5 cm under the top, just below the top shelf (was H - 24)
    const WALL_Y = H - 4.5;
    // r11: the "32x" label's anchor in step 6, moved to the front lip of the shelf row being tightened (K.labelAnchor: the
    // engine puts it back on the first row when a step starts)
    const tagAnchor = K.labelAnchor(unit, [0, SHELF_Y[0] - LIP / 2, D / 2]);
    const wallScrews = [-1, 1].map((sx) => { const s = K.screw(5, 0.3); s.rotation.set(PI / 2, 0, 0); s.userData.home = [sx * (W / 2 - F / 2), WALL_Y, -D / 2 + T + 0.05]; s.userData.out = [0, 0, 6]; s.userData.wall = true; s.userData.wallGap = T + 0.05; /* r12 review: head to the undrawn wall; out 6 (was 4) so the 5.4 cm screw starts with its tip out of the wall */ unit.add(s); return s; });

    const home = new Map();
    const set = (o, x, y, z) => { o.position.set(x, y, z); home.set(o, { p: [x, y, z], r: [o.rotation.x, o.rotation.y, o.rotation.z] }); };
    CORNERS.forEach(([sx, sz], i) => set(uprights[i], sx * W / 2, 0, sz * D / 2));
    caps.forEach((c) => set(c, c.position.x, c.position.y, c.position.z));
    shelves.forEach((s, i) => set(s, 0, SHELF_Y[i], 0));
    [...screws, ...wallScrews].forEach((s) => set(s, ...s.userData.home));
    const all = [...home.keys()];

    function reset() {
      screws.forEach((s) => unit.add(s)); // final(true) lends them to their uprights for the demo
      caps.forEach((c, i) => uprights[i].add(c)); // step 1 lays them out on the floor
      uprights.forEach((u) => delete u.userData.waitHidden); // step 3's (r13)
      unit.position.set(0, 0, 0); unit.rotation.set(0, 0, 0);
      all.forEach((o) => { const h = home.get(o); o.visible = true; o.scale.set(1, 1, 1); o.position.set(...h.p); o.rotation.set(...h.r); });
      wallScrews.forEach((s) => (s.visible = false)); // fittings that only make sense against the wall stay out of the demo
    }
    /** Lying on its back (the manual's steps 2-3): the top points to -x, the back faces the floor. */
    const lieBack = () => { unit.rotation.set(-PI / 2, 0, PI / 2); unit.position.set(H / 2, D / 2, 0); };
    /** Turned over onto its front (step 4 of the manual). */
    const lieFront = () => { unit.rotation.set(PI / 2, 0, PI / 2); unit.position.set(H / 2, D / 2, 0); };
    const fb = (x, y, z) => [H / 2 - y, D / 2 + z, -x];
    const ff = (x, y, z) => [H / 2 - y, D / 2 - z, x];
    const only = (list, done, a) => list.forEach((o, i) => [].concat(o).forEach((x) => (x.visible = !!done[i] || i === a)));
    /** Drives the active shelf's screws in one after another; each appears on its turn instead of hovering. */
    // the engine's K.driveIn: it tags each screw `driven`, so the dev audit checks the screwdriver is on it
    const driveIn = (list) => K.driveIn(K.tl({ repeat: -1, repeatDelay: 0.8, delay: 0.4 }), list, 0, 0.7);
    const shelfMid = (i, z) => [0, SHELF_Y[i] - LIP / 2, z];
    // r11: count labels sit on the active shelf's edge 12 cm from its middle (its ring), toward the end screwed first
    const TAG_X = -12;

    // `demo`: each screw rides in with its upright. Flying alone from above, the 48 screws dropped through the shelves'
    // lips and the flanges to their holes (r7)
    /**
     * One-shot intro while the unit lies on its back: `apart` (uprights) slide in sideways to their places, then `lowered`
     * parts come down from above (the unit's +z is up while it lies) one after another. Returns [timeline, end time].
     */
    function introIn(apart, lowered) {
      const t = K.tl({ delay: 0.2 });
      let at = 0;
      // carried from the row step 2 leaves them in (r7: they jumped from the row to 25 cm off their places)
      // r12 (audit A4): one after another, each lifted higher than the last: carried together, their paths crossed and the
      // uprights passed 3 cm through each other mid-air
      // r14: the row lies with the capped end at -x, the unit on its back has it at +x: the end pose is the row pose turned
      // half round about the vertical and rolled a quarter about the upright's length. One slerp did that about a tilted
      // axis, so the 140 cm upright cartwheeled end over end (113 cm up). Now it is lifted, turned flat about its middle
      // (not its capped end, the group's origin) while it rolls, and set down: 6 legs through sampled waypoints
      root.updateMatrixWorld(true);
      const Y = new THREE.Vector3(0, 1, 0), X = new THREE.Vector3(1, 0, 0), MIDDLE = new THREE.Vector3(0, H / 2, 0);
      apart.forEach((u, k) => {
        const i = uprights.indexOf(u), g0 = new THREE.Object3D(); flatPose(g0, i);
        const pe = new THREE.Vector3(), qe = new THREE.Quaternion();
        new THREE.Matrix4().copy(root.matrixWorld).invert().multiply(u.matrixWorld).decompose(pe, qe, new THREE.Vector3());
        // what is left after the half turn about the vertical: a turn about x (the row's length)
        const left = new THREE.Quaternion().setFromAxisAngle(Y, -PI).multiply(qe).multiply(g0.quaternion.clone().invert());
        // q and -q are the same turn: with w < 0 the angle read off it would be the long way round (over 180 degrees)
        if (left.w < 0) left.set(-left.x, -left.y, -left.z, -left.w);
        const rollAngle = 2 * Math.atan2(left.x, left.w), lift = 16 + 8 * k;
        const c0 = MIDDLE.clone().applyQuaternion(g0.quaternion).add(g0.position), c1 = MIDDLE.clone().applyQuaternion(qe).add(pe);
        // lifted clear of the row, rolled, turned flat (its ends sweep over the next upright, so only once it is up), then set
        // straight down. Roll and turn one at a time: slerped together between waypoints they tilted it 12 degrees
        const way = [[0.2, 0, 0], [0.35, 0, 1], [0.5, 0.5, 1], [0.65, 1, 1], [0.8, 1, 1]].map(([f, r, w]) => {
          const q = new THREE.Quaternion().setFromAxisAngle(Y, PI * r).multiply(new THREE.Quaternion().setFromAxisAngle(X, rollAngle * w)).multiply(g0.quaternion);
          const p = c0.clone().lerp(c1, f).sub(MIDDLE.clone().applyQuaternion(q)); p.y += lift * Math.sin(PI * f);
          return { p: p.toArray(), q: q.toArray() };
        });
        K.carryPath(t, u, [(g) => flatPose(g, i), ...way], { at: at + 1.2 * k, durations: 0.2, ease: "none" }); // one after the other: turning flat, they would cross
      });
      if (apart.length) at += 1.3 + 1.2 * (apart.length - 1);
      // hidden until brought, not parked in mid-air
      lowered.forEach((o, k) => {
        const h = home.get(o).p, go = at + k * 0.35;
        o.visible = false; t.set(o, { visible: true }, go);
        t.fromTo(o.position, { z: h[2] + 30 }, { z: h[2], duration: 0.8, ease: "power2.out", immediateRender: false }, go);
      });
      return [t, at + (lowered.length - 1) * 0.35 + 0.8]; // in the intro's own time (its 0.2 s delay not included)
    }
    function final(demo) {
      if (!demo) return;
      unit.updateMatrixWorld(true); screws.forEach((s) => uprights[s.userData.upright].attach(s));
    }
    const steps = [
      () => {
        // loose parts: 4 uprights lying side by side, 4 shelves stacked behind them
        layFlat();
        shelves.forEach((s, k) => s.position.set(0, LIP + k * (LIP + 0.6), -24));
        // r11: the parts page (p6) also lists 4 foot caps 157476 and 32 screws 190018; they were hidden here. Laid out on
        // the floor right of the shelf stack: the caps plug up, the screws side by side along z in 2 rows of 16. The caps
        // are lent to the unit here; reset() gives them back to their uprights
        // r16: each cap's triangle (3.5 cm, built toward its corner's -sx, -sz) centred on its spot: from the corner they
        // met in pairs and read as 2 caps
        caps.forEach((c, i) => { unit.add(c); c.rotation.set(0, 0, 0); c.position.set(38 + i * 7 + CORNERS[i][0] * 1.75, 0, -13 + CORNERS[i][1] * 1.75); });
        // r16: the screws moved right of the caps and both tags stand over their rows: at the rows' ends, the tags hid
        // 2 of the 4 caps and half the screws
        screws.forEach((sc, k) => { sc.rotation.set(PI / 2, 0, 0); sc.position.set(70 + (k % 16) * 1.2, 0, k < 16 ? -11 : -16); });
        K.restOnFloor(...caps, ...screws);
        K.dropIn([...uprights, ...shelves, ...caps, ...screws], { lift: 24, gap: 0.03 });
        // r10 audit: on the parts, not past their ends. r11: the fittings' labels at their rows' far ends, so the rows show.
        // r17 merge (audit: tag beside its own group): the screws' tag below their rows; over them, it stood nearer the caps
        K.setLabels([{ html: "4x", at: [H / 2 - 10, 3, 18] }, { html: "4x", at: [W / 2 - 6, 8, -24] },
          { html: "4x<small>157476</small>", at: [48.5, 12, -13] }, { html: "32x<small>190018</small>", at: [79, 0.5, -10], side: "below" }]);
        K.camTo([12, 4, -2], 0.85); // r16: closer (was 0.62), so the caps and screws show beside their tags
      },
      ({ st }) => {
        // the uprights lie in a row; each cap goes on the end nearest the camera's left
        [...shelves, ...screws].forEach((o) => (o.visible = false));
        layFlat();
        const done = st.tasks[1], a = nextIndex(done);
        only(caps, done, a);
        K.tasks(uprights.map((u) => [-H / 2, 0, u.position.z]), done, a, 4);
        if (a >= 0) {
          // manual 1: the cap is pushed onto the end along the upright (its local y) by hand: a fingertip presses it home
          const c = caps[a]; c.userData.home = home.get(c).p; c.userData.out = [0, -6, 0];
          // r17 merge (audit: waiting parts cut by the step view): the step view is the whole row, then the camera closes on
          // the end; a close-up step view cut the other 140 cm uprights in half
          const tl = K.tl({ repeat: -1, repeatDelay: 0.8, delay: 0.4 });
          K.follow(tl, 0.62, [-H / 2 + 6, 2, uprights[a].position.z], 2.4);
          K.driveIn(tl, [c], 1.6, 0.45, null);
        }
        K.camTo([0, 4, 0], 0.62);
      },
      ({ st }) => {
        lieBack();
        [uprights[2], uprights[3], ...front.flat(), ...backFace.flat()].forEach((o) => (o.visible = false));
        // r13 (audit A1, decision 2 "skip where complex"): the step 2 row lies under the unit as it lies on its back here,
        // so the front pair can't wait in it; step 4 brings them back in
        [uprights[2], uprights[3]].forEach((u) => (u.userData.waitHidden = "the layout row lies under the unit on its back (step 3)"));
        const done = st.tasks[2], a = nextIndex(done);
        only(backSide, done, a);
        // manual 2, first visit: the 2 capped uprights are laid apart and the 4 shelves set in on edge between them. Step 2
        // ends with the uprights in a row and the shelves aside; they used to start this step already assembled (r7)
        const intro = !done.some(Boolean) && a >= 0 ? introIn([uprights[0], uprights[1]], shelves) : null;
        K.tasks(SHELF_Y.map((_, i) => fb(...shelfMid(i, D / 2))), done, a, 5, intro ? { after: intro } : {});
        if (a >= 0) {
          // a screw at each end of a 60 cm shelf: 1.4% of the whole-shelf view (v114), so the camera goes to each end
          const ov = [fb(...shelfMid(a, 0)), 1.0];
          const dt = K.tl({ repeat: -1, repeatDelay: 0.8, delay: 0.4 });
          K.driveFollow(dt, backSide[a], { overview: ov, gap: 0.7 });
          if (intro) dt.delay(0.2 + intro[1] + 0.4); // after the intro; K.driveIn keeps each screw hidden until its turn
          // r11: on the shelf's upper edge, between its ring and the end screwed first (the tool works outside the ends),
          // shown once the intro has brought the parts. Past the shelf end it hung 8-10 cm off the part
          K.setLabels([{ html: "2x<small>190018</small>", at: fb(...shelfMid(a, D / 2).map((v, k) => (k ? v : TAG_X))), ...(intro ? { after: intro } : {}) }]);
          if (intro) K.camTo([0, 10, 0], 0.72); else K.camTo(...ov);
        } else K.camTo([0, 10, 0], 0.72);
      },
      ({ st }) => {
        lieBack(); backFace.flat().forEach((o) => (o.visible = false));
        const done = st.tasks[3], a = nextIndex(done);
        only(front, done, a);
        // manual 3, first visit: the 2 front uprights are laid on from above (they used to be there from the start, r7)
        const intro = !done.some(Boolean) && a >= 0 ? introIn([], [uprights[2], uprights[3]]) : null;
        K.tasks(SHELF_Y.map((_, i) => fb(...shelfMid(i, D / 2))), done, a, 5, intro ? { after: intro } : {});
        if (a >= 0) {
          // 2 screws at each end: one follow per end (grouped by the upright they go into)
          const ov = [fb(...shelfMid(a, 0)), 1.0];
          const dt = K.tl({ repeat: -1, repeatDelay: 0.8, delay: 0.4 });
          K.driveFollow(dt, front[a], { overview: ov, gap: 0.7, group: (s) => Math.sign(s.userData.home[0]) });
          if (intro) dt.delay(0.2 + intro[1] + 0.4);
          K.setLabels([{ html: "4x<small>190018</small>", at: fb(...shelfMid(a, D / 2).map((v, k) => (k ? v : TAG_X))), ...(intro ? { after: intro } : {}) }]); // r11: on the shelf, as step 3
          if (intro) K.camTo([0, 10, 0], 0.72); else K.camTo(...ov);
        } else K.camTo([0, 10, 0], 0.72);
      },
      ({ st }) => {
        lieFront();
        const done = st.tasks[4], a = nextIndex(done);
        only(backFace, done, a);
        const rings = SHELF_Y.map((_, i) => ff(...shelfMid(i, -D / 2)));
        const turning = a >= 0 && !done.some(Boolean);
        if (!turning) K.tasks(rings, done, a, 5);
        if (a >= 0) {
          // manual 4 opens with the turn: on the first shelf the loop plays it, then the screws (one timeline)
          const tl = K.tl({ repeat: -1, repeatDelay: 0.8, delay: 0.4 });
          let at = 0;
          if (turning) {
            lieBack(); at = K.turnOver(tl, unit, [-PI / 2, 0, PI / 2], [PI / 2, 0, PI / 2], { at: 0, duration: 1.6, end: [H / 2, 0] }) + 0.2;
            K.tasks(rings, done, a, 5, { after: [tl, at] }); // placed for the front-down pose the turn ends in
          }
          const ov = [ff(...shelfMid(a, 0)), 1.0];
          // each loop opens on the shelf (during the turn too), then the camera goes to each screw once the unit is down
          K.driveFollow(tl, backFace[a], { overview: ov, at: turning ? at + 0.8 : 0, gap: 0.7 });
          // r11: on the shelf, as step 3; after the turn (placed for the front-down pose)
          K.setLabels([{ html: "2x<small>190018</small>", at: ff(...shelfMid(a, -D / 2).map((v, k) => (k ? v : TAG_X))), ...(turning ? { after: [tl, at] } : {}) }]);
          K.camTo(...ov);
        } else K.camTo([0, 10, 0], 0.72);
      },
      ({ st }) => {
        // manual 5: stood up (the engine keeps the lowest edge on the floor), every screw tightened once more, then fixed to
        // the wall through the back uprights at the top
        const done = st.tasks[5], a = nextIndex(done);
        const wallZ = -D / 2, pts = wallScrews.map((s) => [s.userData.home[0], WALL_Y, wallZ]);
        // r14 (audit A5): the first ring round the front right corner's foot, where the tightening starts (it lay on the floor
        // 4 cm out from the corner, touching nothing)
        const rings = [[W / 2, 0, D / 2], [0, H + 0.1, -D / 2 + 4]];
        if (a < 0) { K.tasks(rings, done, a, 10); K.camTo([0, 90, 0], 0.85); }
        if (a < 0) return;
        const tl = K.tl({ repeat: -1, repeatDelay: 1.2, delay: 0.4 });
        if (a === 0) {
          // manual 5's arrow tips it up about its bottom end (the top rises from the left), so its front faces the side;
          // then it is turned a quarter on the floor to face the front. One slerp from lying to standing tumbled it
          // about a diagonal (a 120° screw turn). Each turn is called with its start pose placed (v124)
          lieFront();
          const q0 = unit.quaternion.clone(), qSide = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), -PI / 2).multiply(q0);
          const tip = K.turnOver(tl, unit, q0, qSide, { at: 0, duration: 1.5 });
          unit.quaternion.copy(qSide); unit.position.set(0, 0, 0);
          const up = K.turnOver(tl, unit, qSide, [0, 0, 0], { at: tip + 0.1, duration: 0.9, end: [0, 0] });
          lieFront();
          K.tasks(rings, done, a, 10, { after: [tl, up] });
          // the heads facing the camera (front face, right side); the "32x" label carries the rest (NISSAFORS lesson, v97):
          // the left and back heads face away and the strict audit flagged them hidden
          const seen = screws.filter((s) => s.userData.out[2] > 0 || s.userData.out[0] > 0);
          // r9: true-size heads (8.5 mm) are specks on the whole unit, so the camera closes on them. r10: per shelf the heads
          // sit at 3 corners (front left face, front right face and side, back right side): one close-up on the front
          // right corner left the screwdriver out of frame at the other two, so the camera visits each corner group. The
          // rows snake (left to right, then back) so it never crosses the whole unit between groups. Points come from
          // `home` (unit space): the unit stands, unturned, once the stand-up turn has ended
          const cornerOf = (s) => `${Math.sign(s.userData.home[0])},${Math.sign(s.userData.home[2])}`;
          const ORDER = ["-1,1", "1,1", "1,-1"];
          let t = up + 0.3;
          SHELF_Y.forEach((y, i) => {
            const row = seen.filter((s) => Math.abs(s.userData.home[1] - (y - LIP / 2)) < 0.1);
            (i % 2 ? [...ORDER].reverse() : ORDER).forEach((key) => {
              const group = row.filter((s) => cornerOf(s) === key);
              if (!group.length) return;
              const c = group.reduce((m, s) => m.map((v, k) => v + s.userData.home[k] / group.length), [0, 0, 0]);
              // r12: the tag moves to each corner group as the camera closes on it, 7 cm along the face toward the middle
              // (front groups on the front face, the back right group on the right side). Left on the front lip's middle, it
              // was clamped to the canvas edge in the right-hand close-ups
              const sx = Math.sign(c[0]), tag = c[2] > 0 ? [c[0] - sx * 7, c[1], D / 2 + 0.1] : [W / 2 + 0.1, c[1], c[2] + 7];
              tl.set(tagAnchor.position, { x: tag[0], y: tag[1], z: tag[2] }, t === up + 0.3 ? up : t); // the first from the moment it shows
              K.follow(tl, t, c, 2.4, { dur: 0.5 });
              K.tighten(tl, group, t + 0.55, 0.3);
              t = tl.duration() + 0.1;
            });
          });
          // round 7 review: not during the tip-up. r11: on the middle of the front lip of the row being tightened, clear
          // of the corner groups the tool visits (pinned left of the unit, it stuck to the top edge in the low close-ups)
          K.setLabels([{ html: "32x<small>190018</small>", at: [0, 0, 0], parent: tagAnchor, after: [tl, up] }]);
          // r8 merge: pan heads (lower than the cones) left the tightened heads at 1.0% of the view; a touch closer.
          // Phone pass: aimed left of the centre, so the unit sits right of the mode toggle that covers a phone's top-left
          K.camTo([-19, 69, 0], 1.0);
          return;
        }
        // task 2, manual 5: the level held plumb against the unit's left side (bottom-left of the drawing) while the wall is
        // marked through the 2 holes near the top; the unit comes away (aside and forward, so it doesn't stand between the
        // camera and the marks), the marks are drilled, it goes back, and the 2 screws go in from inside
        const OVW = [-10, 95, 10], DOWN = [0, -1, 0]; // the pencil comes in from below: the top shelf is just above the marks
        K.follow(tl, 0.7, [0, WALL_Y - 14, wallZ + 4], 1.25, { yaw: K.yawToward([-0.6, 0, 1]) });
        const marked = K.wallFix(tl, pts, { normal: [0, 0, 1], up: DOWN, at: 0.8, drill: false, plumb: { at: [-W / 2, WALL_Y - 26, -D / 2 + 1.5], face: [-1, 0, 0], len: 40 } });
        tl.fromTo(unit.position, { x: 0, z: 0 }, { x: -55, z: 38, duration: 1.1, ease: "power2.inOut", immediateRender: false }, marked + 0.1);
        K.follow(tl, marked + 1.2, [0, WALL_Y, wallZ], 1.3, { yaw: 0 });
        const bored = K.wallFix(tl, pts, { normal: [0, 0, 1], up: DOWN, at: marked + 1.3, mark: false });
        tl.to(unit.position, { x: 0, z: 0, duration: 1.1, ease: "power2.inOut" }, bored + 0.2);
        K.tasks(rings, done, a, 10, { after: [tl, bored + 1.3] }); // the ring rides on the top: shown once the unit is back
        K.follow(tl, bored + 0.9, OVW, 0.85, { yaw: 0 });
        // each head faces into the unit just under the top shelf: look in from the front, level with it (the shelf hides
        // it from above), across from the other side, past the side flanges
        K.driveFollow(tl, wallScrews, { at: bored + 2.1, tool: "phillips", zoom: 2.4, up: 0.05, yaw: (c) => K.yawToward([-Math.sign(c[0]) * 0.5, 0, 1]) });
        // r15 (audit A6): hidden while the unit is aside (it hung where the top shelf had been, the v135 cosmetic item)
        K.setLabels([{ html: "2x", at: [0, H + 0.5, -D / 2 + 2], away: [tl, marked + 0.1, bored + 1.3] }]); // r11: on the top shelf's back edge, between the 2 screws (it floated 3.5 cm above it)
        K.camTo(OVW, 0.85);
      },
    ];
    /** Parts layout: the uprights lie on the floor in a row, flange up, capped end at x = -H/2. */
    function layFlat() { uprights.forEach((u, i) => flatPose(u, i)); }
    /** Upright i's place in the layout row (root space: the unit is unturned in steps 1-2). */
    function flatPose(o, i) {
      const sx = CORNERS[i][0];
      o.rotation.set(0, sx > 0 ? 0 : PI, sx > 0 ? -PI / 2 : PI / 2);
      o.position.set(-H / 2, 0, 8 + i * 8);
    }
    return {
      root, spot: [0, 0.8, 0], view: 175, mat, reset, final, steps, decor: [], demoSpin: 0.25, // tall thin parts: a full spin swept them through each other
      // the manual's order (1-3): the 2 back uprights (capped), the 4 shelves, then the 2 front uprights; screws ride
      pieces: () => [uprights[0], uprights[1], ...shelves, uprights[2], uprights[3]], center: [0, 70, 0], explode: 14,
      boxParts: [uprights, shelves, caps, screws],
      closeShot: [0, 70, 0, 0.9], badgeAt: [0, H + 10, 0], demoShadow: null,
    };
  }
  PRODUCTS.hyllis.build = buildHyllis;
