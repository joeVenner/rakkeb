  // =====================================================================
  // Product build, batch 6: NISSAFORS utility cart. Same contract as the other builds (see above buildLack).
  // Local origin: floor, centre of the cart. Length along x (handle at +x), depth along z.
  // =====================================================================
  function buildNissafors(K) {
    const { THREE, M, PI } = K;
    const mat = K.woodMat(PRODUCTS.nissafors.finishes[0]);
    // read off the cover against the product page's 50.5 x 19 x 67 cm: the 2 frames are the END frames (19 deep), in the
    // y-z plane at x = +-PX, with no rails along the long faces (manual 5-8 lay one flat, 67 long by 19 wide, and stand
    // the trays on end on it). Castor end at -x (posts stop at WHEEL_Y, one rail level with the top tray), handle end
    // at +x (posts to the floor, a rail at the top tray and the handle rail above it). v125
    const PX = 24.25, ZP = 8.5, T = 2, ER = 22.95, WHEEL_Y = 8, TOP = 60.7, HANDLE = 67;
    // r10: castor 10123135 as page 2 draws it at 1:1: 8.8 cm from the stem's top to the wheel's bottom (the model's 9), the
    // stem 7 mm across (it was 1 cm)
    const STEM_R = 0.36;
    const root = new THREE.Group();
    const cart = new THREE.Group(); root.add(cart);

    /** One end frame, in its own y-z plane: 2 posts at z = +-ZP and rails across z. */
    function endFrame(handle) {
      const g = new THREE.Group(), y0 = handle ? 0 : WHEEL_Y, y1 = handle ? HANDLE : TOP;
      [-1, 1].forEach((sz) => { const p = K.block(T, y1 - y0, T, mat); p.position.set(0, y0, sz * ZP); g.add(p); });
      // r9: manual 5 and 6 draw the castor frame lying flat as a closed rectangle, a rail at each end (the bottom one hidden
      // behind the deep tray's end rim on the cover); the handle frame's legs stand free at the floor (cover)
      (handle ? [TOP - T, HANDLE - T] : [WHEEL_Y, TOP - T]).forEach((y) => { const r = K.block(T, T, 2 * ZP - T, mat); r.position.y = y; g.add(r); });
      if (handle) [-1, 1].forEach((sz) => { const f = K.withEdges(new THREE.CylinderGeometry(1.1, 1.1, 0.8, 12).translate(0, 0.4, 0), M.plastic, 40); f.position.z = sz * ZP; g.add(f); });
      return g;
    }
    const frames = [false, true].map((h) => { const f = endFrame(h); f.position.x = h ? PX : -PX; cart.add(f); return f; });
    // the castor frame's post ends are open, a round socket the castor's stem clicks into (manual 8); the stem covers it
    [-1, 1].forEach((sz) => { const h = K.plain(new THREE.CircleGeometry(STEM_R, 16), M.hole); h.rotation.x = PI / 2; h.position.set(0, WHEEL_Y - 0.03, sz * ZP); frames[0].add(h); });

    /**
     * Click fastener insert 10050916 (manual 2 inset): a flanged sleeve, open at the top, so the cap's pin goes down
     * its bore. A solid plug let the cap's pin pass through it. Flange top at y = 0, body along -y, like K.plug.
     */
    const insertModel = () => {
      const R = 0.3, BORE = 0.15, FLANGE = 0.54;
      // counter-clockwise profile (x = radius), so the lathe's faces point out
      const prof = [[BORE, 0], [BORE, -0.65], [R * 0.8, -0.65], [R, -0.3], [FLANGE, -0.3], [FLANGE, 0], [BORE, 0]].map(([x, y]) => new THREE.Vector2(x, y));
      const g = new THREE.Group(); g.add(K.withEdges(new THREE.LatheGeometry(prof, 16), M.plastic, 40));
      g.userData.fitting = "plug"; g.userData.r = R; // read by addHoles and the audit, as for K.plug
      return g;
    };
    // trays: base + 4 rims, built around their own centre. Only the top tray's base is perforated (manual 5, 6 and 8)
    const holeGeo = new THREE.CircleGeometry(0.35, 8);
    function tray(h, perforated) {
      const g = new THREE.Group();
      g.add(K.block(2 * ER, 0.5, 18, mat));
      if (perforated) for (let x = -20; x <= 20; x += 3) for (let z = -6; z <= 6; z += 3) {
        const o = K.plain(holeGeo, M.hole); o.rotation.x = -PI / 2; o.position.set(x, 0.52, z); g.add(o);
      }
      const ends = [-1, 1].map((s) => { const e = K.block(0.6, h, 18, mat); e.position.x = s * ER; e.userData.s = s; g.add(e); return e; });
      // side rims wrap round the end rims' corners (manual 3's 4x inset)
      const sides = [-1, 1].map((s) => { const e = K.block(2 * (ER + 0.3), h, 0.6, mat); e.position.z = s * 8.7; e.userData.s = s; g.add(e); return e; });
      // click fasteners (manual 2 and 4), two parts each: the insert 10050916 goes into the hole through the base into
      // the rim's flange, then the cap 10050917 is pressed into the insert until it clicks. 2 for the end rims, then 4
      // for the side rims; 6 a tray, 18 of each in all. The cap's pin sits in the insert, so it shares its hole
      const clip = (x, z) => {
        const insert = K.placedFitting(insertModel(), g, [x, 0.8, z], [0, 0, 0], [0, 4, 0]);
        const capModel = K.plug(0.4, 0.12); capModel.children[0].scale.set(3, 1, 3); // the wide domed head over a thin pin
        // the head lands on the insert's flange (top at 0.8), its pin down the insert's bore
        const cap = K.placedFitting(capModel, g, [x, 1.08, z], [0, 0, 0], [0, 4, 0]);
        return [insert, cap];
      };
      const endPlugs = [-1, 1].map((s) => clip(s * (ER - 1.1), 0));
      const sidePlugs = [];
      [-1, 1].forEach((sx) => [-1, 1].forEach((sz) => sidePlugs.push(clip(sx * 14, sz * 7.6))));
      g.userData = { ends, sides, endPlugs: endPlugs.flat(), sidePlugs: sidePlugs.flat(), plugs: [...endPlugs, ...sidePlugs].flat(),
        inserts: [...endPlugs, ...sidePlugs].map((c) => c[0]), caps: [...endPlugs, ...sidePlugs].map((c) => c[1]) };
      return g;
    }
    // base heights and rim heights off the cover (top, middle, deep bottom tray)
    const TRAY_Y = [57.3, 38.4, 8.3], TRAY_H = [3.4, 3.6, 10];
    const trays = TRAY_H.map((h, i) => tray(h, i === 0));
    trays.forEach((t, i) => { t.position.y = TRAY_Y[i]; cart.add(t); });
    const plugs = trays.flatMap((t) => t.userData.plugs);

    // castors: stem, fork, wheel (stem top 1 cm up inside the post)
    function castor() {
      const g = new THREE.Group();
      g.add(K.withEdges(new THREE.CylinderGeometry(STEM_R, STEM_R, 4, 10).translate(0, WHEEL_Y - 1, 0), M.metal, 40));
      g.add(K.block(2.6, 1.2, 2.6, M.plastic).translateY(WHEEL_Y - 3.8));
      const w = K.withEdges(new THREE.CylinderGeometry(2.6, 2.6, 1.4, 20), M.plastic, 40); w.rotation.x = PI / 2; w.position.set(-1.2, 2.6, 0); g.add(w);
      const hub = K.plain(new THREE.CylinderGeometry(1, 1, 1.5, 12), M.metal); hub.rotation.x = PI / 2; hub.position.copy(w.position); g.add(hub);
      return g;
    }
    const castors = [ZP, -ZP].map((z) => {
      const c = castor(); c.position.set(-PX, 0, z); cart.add(c);
      c.userData.home = [-PX, 0, z]; c.userData.rot = [0, 0, 0]; c.userData.out = [0, -10, 0]; // for K.driveIn (step 5)
      return c;
    });

    // screws 190419 (manual 5-6): from inside each tray, through the end rim's corner into the frame's post, the pan
    // head standing on the rim. Per frame: 1 a post for each shallow tray, 2 a post for the deep one (8 in all)
    const screwsFor = (sx) => {
      const list = [];
      TRAY_Y.forEach((y, i) => (i < 2 ? [TRAY_H[i] / 2] : [2.5, 7.5]).forEach((dy) => [-1, 1].forEach((sz) => {
        // a flat pan head (manual 4-5 insets: a round head with a hex socket, standing on the rim), its underside on
        // the rim's inner face; the countersunk cone sank into the steel (r8). r9: page 2 and the page 5 inset draw a low
        // wafer head about 0.3 times as tall as it is wide (pan, not the 0.5 tall barrel) and a short shank about 0.8 times
        // the head across (0.9 here, it was 1.8): through the rim into the post's wall
        // r9 merge: the drawn proportion for the dev audit (head about 1.25 times the 0.8-across shank)
        // r10: page 2 read as 1:1, because its castor measures 8.8 cm overall against the model's 9 (from the cover and
        // the product page's 67 cm), and the key 190094 there is 3 mm across, the socket of a 5 mm thread like 190419's.
        // At that scale the wafer head is 10 mm across, twice the thread. It was 12.5
        const s = K.placedScrew(cart, 0.5, 0.25, [sx * (ER - 0.3), y + dy, sz * 7.75], [0, 0, sx * PI / 2], [-sx * 3, 0, 0], "hex", { head: "pan", headR: 0.5, drawn: { headD: 1.0, len: 1, src: "p2 (1:1)" } });
        s.userData.tray = i; list.push(s);
      })));
      return list;
    };
    const frameScrews = [screwsFor(-1), screwsFor(1)];
    const screws = frameScrews.flat();
    /**
     * Drives one frame's 8 screws tray by tray, the camera looking down into each tray from its open side (`side`:
     * world x the trays open toward), then with `tighten` a second round for manual 7's "tighten all". Manual 5-6 leave
     * each head a little proud (`stopShort`), and manual 7's pass drives them flush (round 6).
     */
    const PROUD = 0.3;
    const driveTrays = (tl, list, side, { at = 1.4, tighten = false } = {}) => {
      // each post's heads sit just inside a side rim (10 cm tall on the deep tray): look at them from across the tray
      const key = (s) => s.userData.tray + ":" + Math.sign(s.userData.home[2]);
      // the lying poses turn about z, so a head's root z has the sign of its cart z
      // r16 merge (audit: turns out of sight): the middle tray's heads (trays[1], the one nearest the group's centre) are
      // looked at more from across the tray (z) than from its open side: from there the tray in front hid 60-100% of their
      // turns
      const nearest = (c) => { let best = 0, d = Infinity; trays.forEach((t, i) => { const e = Math.abs(K.rootPoint(t)[0] - c[0]); if (e < d) { d = e; best = i; } }); return best; };
      const yaw = (c) => K.yawToward([side * (nearest(c) === 1 ? 0.35 : 1), 0, -Math.sign(c[2]) * 0.9]), zoom = 1.15, up = 2;
      // manual 5 (r8): key 190094's long arm goes in the screw, the short arm is the handle
      let t = K.driveFollow(tl, list, { at, group: key, yaw, zoom, up, stopShort: PROUD, keyGrip: "long" });
      if (tighten) [...new Set(list.map(key))].forEach((k) => {
        const g = list.filter((s) => key(s) === k);
        const c = () => { const pts = g.map((s) => K.rootPoint(s)); return [0, 1, 2].map((k) => pts.reduce((v, p) => v + p[k], 0) / pts.length); };
        t += 1.1; K.follow(tl, t, c, zoom, { yaw, up }); K.tighten(tl, g, t, 0.25); t += g.length * 0.25;
      });
      return t;
    };

    // r10: step 1 lays out the hardware page 2 draws: the Allen key 190094 (page 2 read as 1:1: the long arm 8.0 cm, the short
    // 2.4, 3 mm across flats), the 16 screws and the 18 click fasteners in their 2 parts. reset() hands each back
    const KEY = [8.0, 2.4, 0.17];
    const key = K.allenKey(1, M.steel, false, { size: KEY });
    const loose = [...screws, ...plugs];
    loose.forEach((o) => (o.userData.par = o.parent));

    const all = [...frames, ...trays, ...castors];
    // r13 (Yassir's decision 2): parts waiting for a later step lie where step 1 laid them out instead of vanishing. The
    // castors and the handle frame wait in root, so the cart's lying poses and turns (steps 3-5) leave them on the floor
    const CASTOR_LAY = (i) => [52 + i * 10, 1.4, 4], FRAME_Z = 28; // 9 cm clear of the castor frame, 3 of the open trays
    /** Lays castor i on the floor at its step 1 spot, in root; returns that pose for K.carry. */
    const parkCastor = (c) => {
      const i = castors.indexOf(c); root.add(c); c.visible = true;
      c.rotation.set(0, 0, PI / 2); c.position.set(...CASTOR_LAY(i)); K.restOnFloor(c);
      return { p: c.position.toArray(), r: [0, 0, PI / 2] };
    };
    /** The handle frame flat on the floor beside the work, in root, turned as it goes onto the cart in step 4. */
    const parkHandleFrame = () => { const f = frames[1]; root.add(f); f.visible = true; f.rotation.set(0, 0, -PI / 2); f.position.set(-33, 0, FRAME_Z); K.restOnFloor(f); };
    function reset() {
      cart.position.set(0, 0, 0); cart.rotation.set(0, 0, 0);
      [...frames, ...castors].forEach((o) => cart.add(o));
      castors.forEach((c, i) => { c.userData.home = [-PX, 0, i ? -ZP : ZP]; c.userData.rot = [0, 0, 0]; c.userData.out = [0, -10, 0]; });
      all.forEach((o) => { o.visible = true; o.rotation.set(0, 0, 0); o.scale.set(1, 1, 1); });
      frames.forEach((f, i) => f.position.set(i ? PX : -PX, 0, 0));
      trays.forEach((t, i) => {
        t.position.set(0, TRAY_Y[i], 0);
        t.userData.ends.forEach((e) => e.position.set(e.userData.s * ER, 0, 0));
        t.userData.sides.forEach((e) => e.position.set(0, 0, e.userData.s * 8.7));
      });
      castors.forEach((c, i) => c.position.set(-PX, 0, i ? -ZP : ZP));
      loose.forEach((o) => o.userData.par.add(o));
      K.seatScrews([...screws, ...plugs]);
      if (key.parent) key.parent.remove(key);
    }
    /** Pulls a tray's rims apart, ready to slide in. */
    const openTray = (t, k = 7) => {
      t.userData.ends.forEach((e) => (e.position.x = e.userData.s * (ER + k)));
      t.userData.sides.forEach((e) => (e.position.z = e.userData.s * (8.7 + k)));
    };
    // the lying poses rest on whatever is lowest and shown (set visibility first)
    /** Manual 5: on the castor frame, the cart's height along the floor (cart x up, the trays open toward world -x). */
    const layFlat = () => { cart.rotation.set(0, 0, PI / 2); cart.position.set(33, 0, 0); K.restOnFloor(cart); };
    /** Manual 6: turned over onto the handle frame (cart x down, the trays open toward world +x). */
    const layFlipped = () => { cart.rotation.set(0, 0, -PI / 2); cart.position.set(-33, 0, 0); K.restOnFloor(cart); };

    // the trays are built where step 1 laid them out (TRAY_Z), their rims opened RIM_GAP: no jump between the steps (r7)
    const TRAY_Z = 52, RIM_GAP = 3;
    function final() {}
    const steps = [
      () => {
        // the end frames lie flat side by side, 67 cm along x
        // r13: the castor frame where step 3 lays the cart on it (it lay 6 cm aside), the handle frame turned as it goes on in step 4
        frames[0].rotation.set(0, 0, PI / 2); frames[0].position.set(33, 0, 0);
        frames[1].rotation.set(0, 0, -PI / 2); frames[1].position.set(-33, 0, FRAME_Z);
        K.restOnFloor(...frames);
        trays.forEach((t, i) => { t.position.set(-58 + i * 58, 0, TRAY_Z); openTray(t, RIM_GAP); });
        castors.forEach((c, i) => { c.rotation.set(0, 0, PI / 2); c.position.set(52 + i * 10, 1.4, 4); }); // r10 audit: 8 apart, the 9 cm castors overlapped
        // page 2's hardware: rows of screws, inserts and caps, the key to their right (page 2 draws it first)
        // r16: right of the hardware rows (at x 46 the deep tray's 10 cm rim hid it from the camera)
        root.add(key); key.visible = true; key.position.set(92, 0, 16); key.rotation.set(PI / 2, 0, 0.2);
        const row = (list, x0, z, dx, flat) => list.forEach((o, i) => { root.add(o); o.visible = true; o.position.set(x0 + (i % 9) * dx, 0, z + Math.floor(i / 9) * 1.6); o.rotation.set(flat ? PI / 2 : 0, 0, 0); });
        const inserts = trays.flatMap((t) => t.userData.inserts), caps = trays.flatMap((t) => t.userData.caps);
        // r12 (audit A10): the caps beside the inserts, 16 cm to the right (they lay in a third row behind them, 4-5 cm apart):
        // on a 576 px stage the caps' tag stacked 59 px off them. Each row's tag on a different end (screws left, inserts and caps right)
        row(screws, 58, 18, 1.4, true); row(inserts, 58, 23, 1.4); row(caps, 74, 23, 1.4);
        K.restOnFloor(...trays, ...castors, key, ...loose);
        K.dropIn([...all, key, ...loose], { lift: 22, gap: 0.015 });
        K.setLabels([{ html: "2x", on: frames[0] }, { html: "3x", at: [0, 14, 52] }, { html: "2x<small>10123135</small>", at: [57, 6, 4] },
          // r11: every box group named on one of its parts (page 2's numbers)
          { html: "12x", on: trays[1].userData.ends[0] }, // r16 (audit: tags over their parts): each hardware tag beside its rows (centred on a part, the tags hid most of them)
          { html: "16x<small>190419</small>", at: [57, 0.5, 18.8], side: "left" }, { html: "18x<small>10050916</small>", at: [63.6, 0.5, 25.4], side: "below" }, { html: "18x<small>10050917</small>", at: [86.2, 0.5, 23.8], side: "right" }, { html: "1x<small>190094</small>", on: key, side: "right" }]);
        K.camTo([4, 0, 22], 0.41);
      },
      ({ st }) => {
        screws.forEach((o) => (o.visible = false));
        // r13: the frames and castors stay where step 1 laid them out
        frames[0].rotation.set(0, 0, PI / 2); frames[0].position.set(33, 0, 0); K.restOnFloor(frames[0]);
        parkHandleFrame(); castors.forEach(parkCastor);
        const done = st.tasks[1], a = nextIndex(done);
        trays.forEach((t, i) => { t.position.set(-58 + i * 58, 0, TRAY_Z); if (!done[i]) { openTray(t, RIM_GAP); t.userData.plugs.forEach((p) => (p.visible = false)); } });
        K.tasks(trays.map((t, i) => [-58 + i * 58, TRAY_H[i] + 0.1, TRAY_Z + 8.7]), done, a, 6); // on the near side rim's top edge: it hung in the air over the tray (r7)
        if (a >= 0) {
          const t = trays[a], u = t.userData;
          const tl = K.tl({ repeat: -1, repeatDelay: 1, delay: 0.3 });
          const tx = -58 + a * 58, over = [[tx, 4, TRAY_Z], 1.25, { yaw: 0 }];
          u.ends.forEach((e) => tl.fromTo(e.position, { x: e.userData.s * (ER + RIM_GAP) }, { x: e.userData.s * ER, duration: 0.6, ease: "power2.out" }, 0));
          // each clip sits 1.1 cm inside a rim wall (deeper on the deep tray), so the near wall hides it from the default
          // view: the camera looks at each one across the open tray, from the far end or the far corner (strict audit)
          const at = (s) => Math.sign(s.userData.home[0]) + ":" + Math.sign(Math.round(s.userData.home[2])); // insert and cap share a spot
          const across = (c) => K.yawToward([-(Math.sign(c[0] - tx) || 1), 0, Math.abs(c[2] - TRAY_Z) > 1 ? -Math.sign(c[2] - TRAY_Z) : 0.4]);
          // insert then cap, pressed in by hand until they click (manual 2)
          const sidesAt = K.driveFollow(tl, u.endPlugs, { at: 0.7, overview: over, group: at, yaw: across, tool: null });
          K.follow(tl, sidesAt + 0.7, ...over.slice(0, 2), over[2]); // back out for the side rims
          u.sides.forEach((e) => tl.fromTo(e.position, { z: e.userData.s * (8.7 + RIM_GAP) }, { z: e.userData.s * 8.7, duration: 0.6, ease: "power2.out" }, sidesAt + 0.7));
          K.driveFollow(tl, u.sidePlugs, { at: sidesAt + 1.5, group: at, yaw: across, tool: null });
          // black clips on a black tray barely read: the label points them out
          // r14 (audit A4 on the phone): until the side rims' clips, which the hand presses in beside it
          K.setLabels([{ html: "6x Click", at: [tx + 16, 5, TRAY_Z + 13], until: [tl, sidesAt + 1.5] }]); // beside the ring, by the near side rim
          // r17 merge (audit: waiting parts cut by the step view): the step view is the row of trays, and the camera closes
          // on the clips from 0.7 s (driveFollow); on the one tray, its neighbours were 80% off the edges
          K.camTo([0, 4, TRAY_Z], 0.56);
        } else K.camTo([0, 4, TRAY_Z], 0.56);
      },
      () => {
        // manual 5: the castor frame flat on the floor, the trays stood on end on it, deep one at the open end
        frameScrews[1].forEach((c) => (c.visible = false));
        parkHandleFrame(); castors.forEach(parkCastor); // r13: waiting beside the work (step 1's spots)
        layFlat();
        const tl = K.tl({ repeat: -1, repeatDelay: 1.2, delay: 0.3 });
        // manual 5 looks into the trays from their open side (world -x here), not at their bases
        // r10: from the open side's other corner, as page 5 draws it: the deep tray on the left, the perforated one on the
        // right and nearest. From the +z corner the order read the other way round
        // r17 merge (audit: waiting parts cut by the step view): the step view takes in the row of trays too, and the camera
        // closes on the frame once they are down; opening on the frame, the far tray waited 80% off the edge
        const over = [[0, 22, 0], 0.62], openSide = { yaw: K.yawToward([-1, 0, -0.9]) }, wide = [[0, 12, 22], 0.45];
        K.follow(tl, 1.9, ...over, openSide);
        // carried from step 2's row onto the frame (r7: they jumped from the row to 30 cm over the frame)
        trays.forEach((t, i) => K.carry(tl, t, { p: [-58 + i * 58, 0, TRAY_Z] }, { at: 0.1 + i * 0.35, duration: 1.1, lift: 25 }));
        driveTrays(tl, frameScrews[0], -1, { at: 2.2 });
        // r15 (audit A6): once the trays are down (it named their screws over the empty frame while they were carried)
        K.setLabels([{ html: "8x ↻", at: [12, 4, -14], after: [tl, 2.2] }]);
        K.camTo(...wide, openSide);
      },
      () => {
        // manual 6: the cart (castor frame and trays) is turned over, set onto the handle frame on the floor, and its
        // screws go in from above. A half turn as 2 quarter turns through standing upright (v100), then it is held up
        // while the frame slides in under it, and lowered on
        castors.forEach(parkCastor); // r13: still waiting on the floor
        // r13 review: hidden before the turns measure the cart (driveTrays' K.driveIn hides them too, from the build on, and
        // shows each as it comes in; scrubbed: none shows during the start delay or the turns)
        frames[1].visible = false; frameScrews[1].forEach((c) => (c.visible = false));
        // every height below is read by resting the cart in that pose, so each move starts where the last one ended:
        // the turn ends on the trays' end rims (the handle frame isn't under it yet), and the cart ends on the frame
        const LIFT = 22; // how far the cart is held up, and how far (cart x) the frame waits from its place
        layFlipped(); const turnY = cart.position.y;
        frames[1].visible = true; frames[1].position.set(PX, 0, 0); K.restOnFloor(cart); const onY = cart.position.y;
        const upY = onY + LIFT;
        // r13: the handle frame lies on the floor beside the cart (step 1's spot) and slides in under it: its place under
        // the cart, in root, with the cart resting on it; it waits FRAME_Z in front of that
        cart.updateMatrixWorld(true); root.attach(frames[1]); const frameZ = frames[1].position.z;
        frames[1].position.z = FRAME_Z;
        layFlat();
        const tl = K.tl({ repeat: -1, repeatDelay: 1.2, delay: 0.3 });
        K.follow(tl, 0.62, [0, 26, 0], 0.55, { yaw: 0 }); // each loop opens wide enough for the cart standing mid-turn
        let t = K.turnOver(tl, cart, [0, 0, PI / 2], [0, 0, 0], { at: 0.1, duration: 0.9, end: [0, 0] });
        cart.position.set(0, 0, 0); // turnOver reads its start place now: the first quarter ends standing at the centre
        t = K.turnOver(tl, cart, [0, 0, 0], [0, 0, -PI / 2], { at: t, duration: 0.9, end: [-33, 0] });
        layFlat();
        tl.fromTo(cart.position, { y: turnY }, { y: upY, duration: 0.5, ease: "power2.out", immediateRender: false }, t);
        tl.fromTo(frames[1].position, { z: FRAME_Z }, { z: frameZ, duration: 0.8, ease: "power2.inOut", immediateRender: false }, t + 0.5);
        K.follow(tl, t + 1.4, [0, 12, 0], 0.62, { yaw: 0 }); // the cart comes down in the overview
        // the frame stays on the floor (in root) while the cart comes down onto it
        tl.fromTo(cart.position, { y: upY }, { y: onY, duration: 0.8, ease: "power2.inOut", immediateRender: false }, t + 1.4);
        // its 8 screws, left proud, then manual 7: all 16 tightened flush. The castor frame's 8 heads now face down inside
        // the trays, out of any camera's sight, so the key revisits the 8 it can see and the "16x" label carries the
        // count; reset() seats those 8 (round 6)
        const tightEnd = driveTrays(tl, frameScrews[1], 1, { at: t + 2.6, tighten: true });
        // step 3 left the castor frame's 8 screws proud; manual 7 tightens all 16. Their heads face down inside the trays,
        // where no camera sees them: they start proud and go flush with the last of the pass (r7)
        K.tighten(tl, frameScrews[0], tightEnd, 0, undefined, { unseen: true, from: PROUD });
        // r11 (audit: clamped labels): "16x" names the whole pass from the overview; in the tray close-ups from t + 2.6 its point
        // is above the frame and it stuck to the top edge, so it shows until they start
        // r15 (audit A6): the "8x" once the handle frame has slid in under the cart (it named its screws over the empty
        // floor while the cart turned and the frame waited in front)
        K.setLabels([{ html: "8x ↻", at: [-12, 4, 14], after: [tl, t + 1.3] }, { html: "16x", at: [0, 54, 0], until: [tl, t + 2.6] }]);
        K.camTo([0, 12, 0], 0.62);
      },
      ({ st }) => {
        // manual 8: the cart stands upside down and the castors are pushed down into the leg ends until they click
        const done = st.tasks[4], a = nextIndex(done);
        castors.forEach((c, i) => (c.visible = !!done[i]));
        // upside down as a third quarter turn about the same axis as manual 6's (cart z): from lying on the handle frame
        // (step 4's end) the castor end tips over, so the first castor's loop opens with that turn (r7: it was a cut)
        const UPSIDE = [0, 0, -PI];
        K.poseOnFloor(cart, UPSIDE, { around: [...frames, ...trays] });
        const posed = [cart.position.x, cart.position.z];
        const turning = a >= 0 && !done.some(Boolean);
        const rings = [ZP, -ZP].map((z) => K.inPose(cart, [-PX, WHEEL_Y, z])), view = K.inPose(cart, [-PX / 2, 28, 0]);
        // r13: a castor not fitted yet lies on the floor (step 1's spot) and is carried to its leg. The one pushed in now
        // works in root: its seat and push-in direction under this pose (cart -y is world up), so the cart's turn first
        // leaves it on the floor
        castors.forEach((c, i) => { if (!done[i]) parkCastor(c); });
        let castorFrom = null;
        if (a >= 0) {
          const c = castors[a]; castorFrom = parkCastor(c);
          cart.add(c); c.position.fromArray(c.userData.home); c.rotation.set(0, 0, 0);
          cart.updateMatrixWorld(true); root.attach(c);
          c.userData.home = c.position.toArray(); c.userData.rot = [c.rotation.x, c.rotation.y, c.rotation.z]; c.userData.out = [0, 10, 0];
          c.position.y += 10;
        }
        // r17: on the post's open end (WHEEL_Y); at WHEEL_Y + 1 it lay 1 cm inside the post, hidden by the rail and the tray
        if (!turning) K.tasks(rings, done, a, 2.4);
        if (a >= 0) {
          const tl = K.tl({ repeat: -1, repeatDelay: 1, delay: 0.3 });
          let at = 0;
          if (turning) {
            layFlipped();
            at = K.turnOver(tl, cart, [0, 0, -PI / 2], UPSIDE, { at: 0, duration: 1.3, end: posed }) + 0.2;
            K.tasks(rings, done, a, 2.4, { after: [tl, at] });
          }
          // picked up off the floor, then pushed down into the leg by hand: the fingertip rides on the wheel
          at = K.carry(tl, castors[a], castorFrom, { at, duration: 1, lift: 8 }) + 0.15;
          K.driveIn(tl, [castors[a]], at, 0.8, null);
          castors[a].visible = true; // driveIn hides it until its push; it is carried before that
        }
        K.setLabels([{ html: "Click", at: [-PX - 6, WHEEL_Y + 4, 12], parent: cart }]);
        K.camTo(view, 0.72);
      },
    ];
    return {
      root, spot: [-50, 0.8, 40], view: 80, mat, reset, final, steps, decor: [], keySize: KEY,
      // manual order (r7): the trays and their clips, the castor frame and its screws, the handle frame and its screws, the castors
      pieces: () => [...trays, [frames[0], [-1, 0, 0], 0], ...frameScrews[0], [frames[1], [1, 0, 0], 0], ...frameScrews[1], ...castors, ...plugs], center: [0, 30, 0], explode: 18, // each end frame onto the tray ends from its side (r7)
      boxParts: [frames, trays.map((t) => t.children[0]), trays.flatMap((t) => [...t.userData.ends, ...t.userData.sides]), castors, screws, trays.flatMap((t) => t.userData.inserts), trays.flatMap((t) => t.userData.caps), [key]], // r15: the key maps its step 1 model
      closeShot: [0, 32, 0, 0.95], badgeAt: [0, HANDLE + 8, 0], demoShadow: null,
    };
  }
  PRODUCTS.nissafors.build = buildNissafors;
