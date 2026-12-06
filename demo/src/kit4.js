  // =====================================================================
  // Product build, batch 4: DALFRED bar stool. Same contract as the other builds (see above buildLack).
  // Local origin: floor centre. Legs splay from a top hub to feet on the diagonals.
  // =====================================================================
  function buildDalfred(K) {
    const { THREE, M, PI } = K;
    const mat = K.woodMat(PRODUCTS.dalfred.finishes[0]);
    const FOOT_R = 32, TOP_R = 8.5, HUB_Y = 54, HUB_H = 4, RING_Y = 24, SEAT_Y = 63, SPIN = 22;
    const UP = new THREE.Vector3(0, 1, 0);
    const angle = (i) => 3 * PI / 4 + i * PI / 2; // leg 0 front-left; steps 2–3 yaw the camera to each leg in turn
    const radial = (i) => new THREE.Vector3(Math.cos(angle(i)), 0, Math.sin(angle(i)));
    const legR = (y) => FOOT_R + (TOP_R - FOOT_R) * (y / (HUB_Y + HUB_H));
    // manual 1-2: the legs are bolted to TWO hub discs a few cm apart, one long screw per leg into each
    const DISC_T = 2.6, DISC_Y = [HUB_Y - 4, HUB_Y + HUB_H - DISC_T]; // bottom face of the lower and the upper disc
    const discR = (y) => legR(y + DISC_T / 2) - 1.5; // a hub disc's radius, from its bottom face y: 1.5 in from the legs' faces
    const at = (i, y, out = 0) => radial(i).multiplyScalar(legR(y) + out).setY(y);
    /** Outward normal of leg i's outer face: the radial line leaned back with the leg, so screws go in square to it. */
    const legNormal = (i) => { const d = at(i, HUB_Y + HUB_H).sub(at(i, 0)).normalize(), r = radial(i); return r.sub(d.multiplyScalar(r.dot(d))).normalize(); };

    // manual 1-2 side poses. SIDE1: the stool's axis level (feet toward +x), legs 0 and 2 level along z, tipped about z
    // so the hub's edge and the feet both touch the floor. SIDE2: a quarter turn about the axis (leg 0 up, leg 2 down),
    // then tipped by the legs' lean so leg 2 lies flat on its outer face; legs 1 and 3 are level along z
    const basis = (a, b, c) => new THREE.Matrix4().makeBasis(a, b, c);
    const r0 = radial(0), r1 = r0.clone().cross(UP); // r1 is leg 1's radial
    const W = (x, y, z) => new THREE.Vector3(x, y, z);
    const q0 = new THREE.Quaternion().setFromRotationMatrix(basis(W(0, 0, 1), W(-1, 0, 0), W(0, -1, 0)).multiply(basis(r0, UP, r1).transpose()));
    const LEAN_A = Math.atan2(FOOT_R - TOP_R, HUB_Y + HUB_H), qAbout = (ax, ang) => new THREE.Quaternion().setFromAxisAngle(ax, ang);
    const SIDE1 = qAbout(W(0, 0, 1), -0.115).multiply(q0);
    const SIDE2 = qAbout(W(0, 0, 1), LEAN_A).multiply(qAbout(W(1, 0, 0), -PI / 2)).multiply(q0);
    const eul = (q) => new THREE.Euler().setFromQuaternion(q).toArray().slice(0, 3);

    const root = new THREE.Group();
    // the base (legs, hub, ring, sleeve and their screws) is one pose group: manual 3-4 fit the ring with it upside down
    const base = new THREE.Group(); root.add(base);
    // legs: a square bar from the foot to the hub, oriented along that line
    const legs = [0, 1, 2, 3].map((i) => {
      const foot = at(i, 0), top = at(i, HUB_Y + HUB_H), dir = top.clone().sub(foot), len = dir.length();
      const g = new THREE.Group();
      const bar = K.withEdges(K.worldUVs(new THREE.BoxGeometry(3, len, 3)), mat);
      // turn a flat face out to the radial line first (the screws go through it), then lean the bar: a diagonal leg
      // leaned with setFromUnitVectors alone shows a corner outwards
      bar.quaternion.setFromUnitVectors(UP, dir.clone().normalize()).multiply(new THREE.Quaternion().setFromAxisAngle(UP, -angle(i)));
      g.add(bar); g.position.copy(foot).add(top).multiplyScalar(0.5); g.userData.home = g.position.clone();
      base.add(g); return g;
    });
    const hub = new THREE.Group(); base.add(hub);
    // each disc is bored through the middle for the gas sleeve; userData.bore tells the audit parts may pass along it
    DISC_Y.forEach((y) => {
      const r = discR(y), sh = new THREE.Shape().absarc(0, 0, r, 0, PI * 2), bore = new THREE.Path().absarc(0, 0, 2.3, 0, PI * 2, true);
      sh.holes.push(bore);
      const d = K.withEdges(new THREE.ExtrudeGeometry(sh, { depth: DISC_T, bevelEnabled: false, curveSegments: 32 }).rotateX(-PI / 2).translate(0, y, 0), mat, 40);
      d.userData.bore = 2.3; hub.add(d);
    });
    // manual 3-4: the foot ring is a flat steel band inside the legs, leaning with them (a cone), screwed from inside
    const RING_H = 2.6, RING_T = 0.3, LEAN = Math.hypot(FOOT_R - TOP_R, HUB_Y + HUB_H) / (HUB_Y + HUB_H); // 1 / cos(lean)
    const ringOut = (y) => legR(RING_Y + y) - 1.5 * LEAN; // the legs' inner faces, measured level
    const ring = K.withEdges(new THREE.LatheGeometry([[0, -1], [0, 1], [-RING_T, 1], [-RING_T, -1], [0, -1]]
      .map(([dr, k]) => new THREE.Vector2(ringOut(k * RING_H / 2) + dr, k * RING_H / 2)), 72), M.charcoal, 40);
    ring.position.y = RING_Y; base.add(ring);
    const sleeve = new THREE.Group(); base.add(sleeve);
    // r12: a tube, open at the top (page 2 draws it hollow, manual 6 shows the bore): solid, the spindle went down into
    // a closed cap in step 6. Bore 1.75: derived from the spindle thread 1.61, no printed size. Closed lathe loops, counterclockwise in
    // (r, y) so the faces point out; userData.bore lets the audit pass the spindle down it
    const SLEEVE_BORE = 1.75, tubeLathe = (r0, r1, y0, y1, segs) => {
      const m = K.withEdges(new THREE.LatheGeometry([[r0, y0], [r1, y0], [r1, y1], [r0, y1], [r0, y0]].map(([x, y]) => new THREE.Vector2(x, y)), segs), M.metal, 40);
      m.userData.bore = SLEEVE_BORE; sleeve.add(m); return m;
    };
    tubeLathe(SLEEVE_BORE, 2.2, HUB_Y - 4, HUB_Y + 6, 20);
    tubeLathe(SLEEVE_BORE, 4, HUB_Y + HUB_H, HUB_Y + HUB_H + 0.4, 24);
    // seat group: seat, plate underneath, threaded spindle, plug at the bottom
    const seatG = new THREE.Group(); root.add(seatG);
    // 4 height segments: K.handTurn grips the rim from vertices within 1 cm of the seat's top face (manual 9, both hands on the rim)
    // r10: bored in the middle from below for the plate's tube (BORE_R, BORE_D deep), a lathe from the axis round to the
    // axis (closed); the rim keeps 4 height segments
    const BORE_R = 1.6, BORE_D = 2.4;
    const seatProfile = [[0, BORE_D], [BORE_R, BORE_D], [BORE_R, 0], [15, 0], [15, 0.75], [15, 1.5], [15, 2.25], [15, 3], [0, 3]].map(([x, y]) => new THREE.Vector2(x, y));
    const seat = K.withEdges(new THREE.LatheGeometry(seatProfile, 48), mat, 40); seatG.add(seat);
    const plate = new THREE.Group(); seatG.add(plate);
    // r10, parts page 3 (sizes as fractions of the plate's 14 cm on that drawing): a tube 3.0 cm across (bore 2.3), standing
    // 2.3 cm up from the plate's top face into the seat's centre bore, and 2 pressed rings round it on the face below
    // (6.5 and 4.8 cm across, manual 5 and 7 show them on the spindle side). It was a low ring boss on the spindle side
    const TUBE_R = 1.5, TUBE_IN = 1.17, TUBE_H = 2.3;
    const annulus = (r, h, y) => {
      const sh = new THREE.Shape().absarc(0, 0, r, 0, PI * 2); sh.holes.push(new THREE.Path().absarc(0, 0, TUBE_IN, 0, PI * 2, true));
      const m = K.withEdges(new THREE.ExtrudeGeometry(sh, { depth: h, bevelEnabled: false, curveSegments: 32 }).rotateX(-PI / 2).translate(0, y, 0), M.metal, 40);
      m.userData.bore = TUBE_IN; plate.add(m); return m;
    };
    // the plate itself (r12, audit A4): bored through for the tube (TUBE_IN) like the tube above it; solid, the spindle's
    // end went 1.8 cm through it as the spindle went home
    annulus(7, 0.5, -0.5);
    annulus(TUBE_R, TUBE_H, 0); annulus(3.25, 0.25, -0.75); annulus(2.4, 0.25, -1.0);
    const spindle = new THREE.Group(); seatG.add(spindle);
    // p7: the spindle's top end below its collar is narrower, and goes through the plate into the tube; the collar sits
    // under the rings
    const END_R = 1.12, COLLAR_Y = -1.0;
    spindle.add(K.withEdges(new THREE.CylinderGeometry(END_R, END_R, TUBE_H - COLLAR_Y, 16).translate(0, (TUBE_H + COLLAR_Y) / 2, 0), M.steel, 40));
    spindle.add(K.withEdges(new THREE.CylinderGeometry(1.75, 1.75, 0.6, 20).translate(0, COLLAR_Y - 0.3, 0), M.steel, 40));
    spindle.add(K.withEdges(new THREE.CylinderGeometry(1.4, 1.4, SPIN - 1.1, 16).translate(0, -(SPIN - 1.1) / 2 - 1.6, 0), M.steel, 40));
    for (let k = 0; k < 15; k++) { const t = K.plain(new THREE.TorusGeometry(1.45, 0.16, 6, 18), M.metal); t.rotation.x = PI / 2; t.position.y = -3.4 - k * 1.2; spindle.add(t); }
    const plug = K.withEdges(new THREE.SphereGeometry(1.7, 16, 10, 0, PI * 2, 0, PI / 2), M.plastic, 40); plug.rotation.x = PI; plug.position.y = -SPIN - 0.5; spindle.add(plug); plug.userData.fitting = "plug"; // its own dome model, counted by the audit
    // placed like a K.plug (home, out, body radius), so addHoles opens the spindle's tube end until it goes on (manual 8)
    plug.userData.home = [0, -SPIN - 0.5, 0]; plug.userData.out = [0, -5, 0]; plug.userData.rot = [PI, 0, 0]; plug.userData.r = 1.1; // spindle -y is up while the seat lies face down

    // screws: 8 long (2 per leg into the hub), 4 short (1 per leg into the ring), 5 under the seat, 4 in the sleeve flange
    const hubPts = []; [0, 1, 2, 3].forEach((i) => DISC_Y.forEach((y) => hubPts.push([i, y + DISC_T / 2])));
    // r9, parts page 3 (all 4 screws on one scale): 105251 62 mm, 100212 42 mm, 108443 29 mm and 105298 21 mm long, every
    // head about 10 mm across. The lengths keep the model's 4.6 cm long screw (0.75 of the page), so the heads come to
    // about 0.77 cm: the countersunk ones were 1.06 and 0.96, the pan ones 0.70 and 0.57. r9 merge: heads and shanks at
    // their drawn size (headR, page 3 read at 150 dpi on a 5 mm grid), the lengths still the model's: heads about 1 cm;
    // 105251 a smooth shank 6.4 mm across over its upper 0.28, the thread's crest 7.8 mm (r 0.24); 100212 a 6.8 mm
    // shank and the same thread; the pan ones' threads 4.2 mm (108443, r 0.13) and 4.5 mm (105298, r 0.14)
    const DHEAD = { headR: 0.5, drawn: { headD: 1.0, src: "p3" } };
    // 105251 is the long one (manual 1): through the 3 cm leg and on into the hub disc's edge
    const longS = hubPts.map(() => { const s = K.screw(4.2, 0.24, "hex", { ...DHEAD, shankR: 0.32, thread: 0.72 }); base.add(s); return s; });
    // 100212 goes the other way (manual 3-4): head inside the ring, through the band into the leg
    const shortS = [0, 1, 2, 3].map(() => { const s = K.screw(2.6, 0.24, "hex", { ...DHEAD, shankR: 0.34 }); base.add(s); return s; });
    // manual 5: the 5 screws stand on a circle round the rings, none in the centre (the spindle goes there)
    const PLATE_PTS = [0, 1, 2, 3, 4].map((k) => [Math.cos(PI / 2 + k * 2 * PI / 5) * 5, Math.sin(PI / 2 + k * 2 * PI / 5) * 5]);
        // r9: 108443 and 105298 have pan heads with a cross (page 3, manual 5-6), not countersunk ones
    const plateS = PLATE_PTS.map(([x, z]) => { const s = K.screw(1.8, 0.13, "cross", { head: "pan", ...DHEAD }); s.userData.p = [x, z]; seatG.add(s); return s; });
    const sleeveS = [0, 1, 2, 3].map((k) => { const s = K.screw(1.2, 0.14, "cross", { head: "pan", ...DHEAD }); const a = PI / 4 + k * PI / 2; s.userData.p = [Math.cos(a) * 3.2, Math.sin(a) * 3.2]; base.add(s); return s; });
    // key 100092 (r9 merge): the size RAST's p7 draws full size, 5.8 and 1.8 cm, 4 mm across flats (keySize below too)
    const KEY = [5.8, 1.8, 0.23];
    const key = K.allenKey(1, M.charcoal, false, { size: KEY });
    const hammer = K.hammer(0.8), mallet = K.mallet(0.7); root.add(hammer, mallet);

    /** Screw i of a leg set: head on the leg's outer face (out = 1.5 sits flush), shank square to the face. */
    const placeRadial = (s, i, y, out) => { const n = legNormal(i); s.visible = true; s.position.copy(at(i, y)).addScaledVector(n, out); s.quaternion.setFromUnitVectors(UP, n); };
    const placeLong = (k, out = 1.6) => placeRadial(longS[k], hubPts[k][0], hubPts[k][1], out);
    /** Short screw i: head on the band's inner face, shaft pointing out through the band into leg i. */
    const placeShort = (i) => { const s = shortS[i], n = legNormal(i); s.visible = true; s.position.copy(at(i, RING_Y)).addScaledVector(n, -1.5 - RING_T - 0.02); s.quaternion.setFromUnitVectors(UP, n.negate()); };
        // pan heads stand on the face they fix (home on the surface, 0.04 off so the faces don't z-fight)
    const placePlate = (s) => { s.visible = true; s.position.set(s.userData.p[0], -0.54, s.userData.p[1]); s.rotation.set(PI, 0, 0); };
    const placeSleeveS = (s) => { s.visible = true; s.position.set(s.userData.p[0], HUB_Y + HUB_H + 0.44, s.userData.p[1]); s.rotation.set(0, 0, 0); };
    // steps 4-5: the seat lies face down beside the base, clear of its legs while the base turns over (r7)
    const ASIDE = [-42, 3, 10];
    const seatHome = (lift = 0) => { seatG.position.set(0, SEAT_Y + lift, 0); seatG.rotation.set(0, 0, 0); };

    function reset() {
      // the demo explodes positions and rotations, and a step can start mid-tween, so restore both
      base.position.set(0, 0, 0); base.rotation.set(0, 0, 0);
      legs.forEach((l) => { l.visible = true; l.position.copy(l.userData.home); l.rotation.set(0, 0, 0); });
      [hub, ring, sleeve, seatG, spindle, plate].forEach((o) => (o.visible = true));
      [hub, sleeve, spindle].forEach((o) => { o.position.set(0, 0, 0); o.rotation.set(0, 0, 0); });
      ring.position.set(0, RING_Y, 0); ring.rotation.set(0, 0, 0); plate.position.set(0, 0, 0); plate.rotation.set(0, 0, 0); plug.visible = true; plug.position.y = -SPIN - 0.5;
      seatHome();
      // every screw back on its seat, then hidden: a step that drove one leaves it mid-way otherwise (v112)
      final(); [...longS, ...shortS, ...plateS, ...sleeveS, hammer, mallet].forEach((o) => (o.visible = false));
      if (key.parent) key.parent.remove(key);
    }
    function final() {
      hubPts.forEach((_, k) => placeLong(k, 1.5)); [0, 1, 2, 3].forEach((i) => placeShort(i));
      plateS.forEach(placePlate); sleeveS.forEach(placeSleeveS);
    }
    /** Drives placed leg screws in square to the leg face with the step's Allen key (K.driveIn), on tl at `start`. */
    function driveRadial(list, i, start = 0, tl = K.tl({ repeat: -1, repeatDelay: 0.6, delay: 0.4 })) {
      list.forEach((s) => { s.userData.home = s.position.toArray(); s.userData.out = legNormal(i).multiplyScalar(7.5).toArray(); });
      return K.driveIn(tl, list, start, 1.0, "allen");
    }

    const steps = [
      () => {
        seatG.position.set(-40, 1.5, 22); seatG.rotation.set(0, 0, 0); spindle.visible = false; plate.visible = false;
        sleeve.position.set(30, -HUB_Y + 2, 30); ring.position.set(0, 0.8, 0);
        K.restOnFloor(seatG, sleeve, ring);
        // r14: the legs and the hub lie loose, as manual 1-2 fit them; the base stood assembled on the parts screen. Each
        // leg flat along x (outer face up, so its 2 screw holes show), behind the ring; the hub on its side (manual 1), tilted
        // so both discs' rims touch the floor (the upper disc is smaller: on its side untilted, it would hang 2.2 cm up)
        const flatLeg = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), PI / 2);
        legs.forEach((l, i) => { l.quaternion.copy(flatLeg).multiply(l.children[0].quaternion.clone().invert()); l.position.set(0, 2, -28 - i * 4.5); });
        const HUB_TILT = Math.atan2(discR(DISC_Y[0]) - discR(DISC_Y[1]), DISC_Y[1] - DISC_Y[0]);
        hub.rotation.set(0, 0, -PI / 2 - HUB_TILT);
        const hubC = new THREE.Vector3(0, HUB_Y, 0).applyEuler(hub.rotation); hub.position.set(-38 - hubC.x, 0, -12 - hubC.z);
        K.restOnFloor(hub, ...legs);
        // r10, parts pages 2-3: the spindle, the seat plate, the 4 kinds of screw, the plug and key 100092 are laid out too
        // (they were hidden, and the 8x label pointed at the hub). The seat sits at SEAT0, so the spindle and plate (its
        // children) are placed relative to it
        const SEAT0 = seatG.position.clone(), local = (x, z) => [x - SEAT0.x, 0, z - SEAT0.z];
        spindle.visible = true; spindle.rotation.set(0, 0, PI / 2); spindle.position.set(...local(4, 39)); // lying along +x, its plug end at x 26.5
        plate.visible = true; plate.position.set(...local(-18, 44));
        // r10 review: each lies along z (head towards -z) and the row steps along x, across the screws (they lay along x and
        // were stepped 1.6 along their own axis, so each head sat in the shank before it)
        const row = (list, x0, z, gap) => list.forEach((o, i) => { o.visible = true; o.rotation.set(PI / 2, 0, 0); o.position.set(x0 + i * gap, 0, z); });
        row(longS, 24, 47, 1.6); row(shortS, 24, 54, 1.6); // their 5 cm shanks run back towards -z, clear of the spindle (z 37-41)
        sleeveS.forEach((o, i) => { o.visible = true; o.rotation.set(PI / 2, 0, 0); o.position.set(-4 + i * 1.6, 0, 56); });
        plateS.forEach((o, i) => { o.visible = true; o.rotation.set(PI / 2, 0, 0); o.position.set(...local(-26 + i * 1.6, 54)); });
        root.add(key); key.visible = true; key.rotation.set(PI / 2, 0, 0.4); key.position.set(10, 0, 58);
        K.restOnFloor(spindle, plate, ...longS, ...shortS, ...sleeveS, ...plateS, key);
        K.dropIn([ring, seatG, sleeve, hub, ...legs, spindle, plate, ...longS, ...shortS, ...sleeveS, ...plateS, key], { lift: 30, gap: 0.04 });
        K.setShadow(110, 90, 0, 0, 0.2);
        // r10 audit: each label on its parts (the legs' tag stood off the slanted leg, the screw rows moved)
        K.setLabels([{ html: "4x", on: legs[0] }, { html: "1x", at: [-40, 8, 22] }, { html: "8x<small>105251</small>", at: [35.2, 0.5, 47], side: "right" }, { html: "4x<small>100212</small>", at: [26.4, 0.5, 54.5], side: "below" },
          { html: "5x<small>108443</small>", at: [-26, 0.5, 54], side: "left" }, { html: "4x<small>105298</small>", at: [-4, 0.5, 56], side: "left" }, { html: "1x", at: [-18, 5, 44] }, { html: "1x<small>107675</small>", at: [27, 5, 39], side: "left" },
          { html: "1x", on: hub }, { html: "1x", on: ring }, { html: "1x", on: sleeve }, { html: "1x", on: spindle }, { html: "1x<small>100092</small>", on: key, side: "below" }]); // r11: every box group named. r16: the plug's and key's tags beside them (centred, they hid them). r16 merge: the screw rows' tags beside each row's outer end (on a 390 px phone they covered the rows)
        K.camTo([0, 24, 14], 0.76); // r10: down and out to take in the laid-out hardware in front
      },
      ({ st }) => {
        seatG.visible = false; ring.visible = false; sleeve.visible = false;
        // manual 1-2: one pair of opposite legs, then the other pair (task k fits leg LEG_ORDER[k])
        const LEG_ORDER = [0, 2, 1, 3];
        const done = st.tasks[1], k = nextIndex(done), a = k >= 0 ? LEG_ORDER[k] : -1;
        legs.forEach((l, i) => { l.visible = done[LEG_ORDER.indexOf(i)] || i === a; });
        done.forEach((d, j) => d && [0, 1].forEach((m) => placeLong(LEG_ORDER[j] * 2 + m, 1.5)));
        // manual 1-2 lay the base on its side, the pair being fixed level with the floor: pose 1 for legs 0 and 2 (the
        // hub on its edge, the feet tipped down onto the floor), then a quarter turn about the stool's axis so leg 2 lies
        // on its outer face and legs 1 and 3 are level (pose 2)
        const around = [hub, ...legs], tl = K.tl({ repeat: -1, repeatDelay: 0.8, delay: 0.2 });
        const pair2 = k >= 2 || k < 0, turnsHere = k === 2;
        const q = pair2 ? SIDE2 : SIDE1;
        K.poseOnFloor(base, eul(q), { around });
        const points = LEG_ORDER.map((i) => K.inPose(base, at(i, 0, 0).toArray())); // the feet, in the pose the leg is fixed in
        const aim = K.inPose(base, [0, 30, 0]), wr = a >= 0 ? radial(a).applyQuaternion(base.quaternion) : null;
        const joint = a >= 0 ? K.inPose(base, at(a, HUB_Y).toArray()) : null; // in the pose the leg is fixed in, before any turn's start pose
        // r17: the leg slides in once the restart glide back to the overview has landed (0.62 s); from 0 it slid in under the
        // last pass's close-up, entering from off screen
        let t0 = 0.62;
        if (turnsHere) {
          // the start pose, then the turn; the leg waits hidden until the base has turned (it would pull the turn's centre)
          const end = [base.position.x, base.position.z];
          // hidden before the start pose is centred (r13, audit A1: centred with it, the base jumped 29 cm from where the
          // last task left it)
          legs[a].visible = false;
          K.poseOnFloor(base, eul(SIDE1), { around });
          // manual 1-2: a roll about the stool's own axis, which the hub's edge on the floor tips 16 degrees off level (r10 audit)
          t0 = K.turnOver(tl, base, SIDE1, SIDE2, { at: 0.3, duration: 1.4, end, diagonal: "manual 1-2" }) + 0.2;
          tl.set(legs[a], { visible: true }, t0);
        }
        // r14 (audit A5): the ring on the leg's foot shows once the leg has slid most of the way in (expo.out over 0.9 s)
        K.tasks(points, done, k, 5, a >= 0 ? { after: [tl, t0 + 0.25] } : {});
        if (a >= 0) {
          // one looping timeline: the leg comes in, then its 2 screws go in (the audit seeks this timeline, so the leg must be on it)
          const h = legs[a].userData.home, out = radial(a).multiplyScalar(18);
          tl.fromTo(legs[a].position, { x: h.x + out.x, z: h.z + out.z }, { x: h.x, z: h.z, duration: 0.9, ease: "expo.out", immediateRender: !turnsHere }, t0);
          placeLong(a * 2, 1.5); placeLong(a * 2 + 1, 1.5);
          // manual 1-2 draw the joint close up: black heads on a black leg were a speck in the whole-base view (r6). Each
          // loop opens on the base, then the camera closes on the leg's 2 holes at the hub for the screws
          const camOpts = { yaw: K.yawToward(wr) + 0.35, up: 1.2 };
          K.follow(tl, 0.62, aim, 0.85, camOpts);
          K.follow(tl, t0 + 1.1, joint, 2.2, camOpts);
          driveRadial([longS[a * 2], longS[a * 2 + 1]], a, t0 + 1.1, tl);
          // r15 (audit A6): once the leg is most of the way in (it named the empty spot while the base turned)
          K.setLabels([{ html: "2x<small>105251</small>", at: at(a, HUB_Y - 14, 1.6).toArray(), parent: base, after: [tl, t0 + 0.25] }]); // r11: on the leg's outer face, 14 cm down from the joint: the key hangs off the hub end
        }
        // face the leg being screwed, heads toward us, a little off square so the back leg doesn't read flat
        K.camTo(aim, 0.85, { yaw: wr ? K.yawToward(wr) + 0.35 : 0, up: 1.2 });
      },
      ({ st }) => {
        seatG.visible = false; sleeve.visible = false;
        hubPts.forEach((_, k) => placeLong(k, 1.5));
        // manual 3: the base stands upside down on its hub, so the ring goes in between the legs from their wide end
        const around = [hub, ...legs];
        K.poseOnFloor(base, [PI, 0, 0], { around });
        const done = st.tasks[2], a = nextIndex(done), first = done.every((d) => !d);
        done.forEach((d, i) => d && placeShort(i));
        // r7: the first task stands the base up from step 2's last pose (on its side), so the rings wait for the turn
        const tl = a >= 0 ? K.tl({ repeat: -1, repeatDelay: 1, delay: 0.3 }) : null, TURN = [0.3, 0.7], up = TURN[0] + 2 * TURN[1];
        K.tasks([0, 1, 2, 3].map((i) => K.inPose(base, at(i, RING_Y, -3.5).toArray())), done, a, 3, first ? { after: [tl, up] } : {});
        if (a >= 0) {
          let t = 0.62;
          // lowered in from above the feet (base y below 0 is above them, upside down), once the base stands on its hub
          if (first) {
            ring.visible = false;
            tl.set(ring, { visible: true }, up).fromTo(ring.position, { y: RING_Y - 26 }, { y: RING_Y, duration: 1.1, ease: "power3.out", immediateRender: false }, up);
            t = up + 1.4;
          }
          placeShort(a); const s = shortS[a]; s.userData.home = s.position.toArray(); s.userData.out = legNormal(a).multiplyScalar(-6).toArray();
          const byHand = K.handTurn(tl, [s], { at: t }); // manual 3: started by hand, turned, the Allen key crossed out
          K.tighten(tl, [s], byHand + 0.1, 0.8, "allen"); // manual 4: then tightened with the key
        }
        // r15: on the first visit the tag waits for the ring (it rode the base through the stand-up with nothing to name)
        K.setLabels([{ html: "4x<small>100212</small>", at: [0, RING_Y + 10, 0], parent: base, ...(first && tl ? { after: [tl, up] } : {}) }]);
        // the heads are inside the ring: look across it at leg a's inner face, from above
        const across = a >= 0 ? K.yawToward(radial(a).applyQuaternion(base.quaternion).negate()) + 0.4 : 0; // a little off square, so the near leg doesn't hide the middle
        const ringC = K.inPose(base, [0, RING_Y, 0]);
        // while it turns, the base lying on its side is longer than the close view: open wider, then close in
        K.camTo(ringC, first ? 0.85 : 1.25, { yaw: across, up: 1.3 });
        if (first) {
          // r16: each pass opens wide for the stand-up (on a loop wrap it stayed on the close view)
          K.follow(tl, 0.62, ringC, 0.85, { yaw: across, up: 1.3 });
          K.follow(tl, up - 0.2, ringC, 1.25, { yaw: across, up: 1.3 });
          // manual 3 opens upside down, and step 2 ended with the base on its side: stand it on its hub (built last, so
          // the tweens above were laid out in the upside-down pose, and the screen starts where step 2 ended)
          const end = [base.position.x, base.position.z];
          K.poseOnFloor(base, eul(SIDE2), { around });
          // r10: tipped up about a level axis onto its hub (its own axis straight down), then turned on the hub to the
          // manual 3 pose. One slerp was an 80 degree tumble about a diagonal axis (the r10 audit)
          const ax = new THREE.Vector3(0, 1, 0).applyQuaternion(SIDE2), qHub = new THREE.Quaternion().setFromUnitVectors(ax, new THREE.Vector3(0, -1, 0)).multiply(SIDE2);
          K.turnChain(tl, base, [SIDE2, qHub, [PI, 0, 0]], { at: TURN[0], duration: TURN[1], gap: 0, ends: [null, end] });
        }
      },
      () => {
        // the base built in steps 2-3 stays where step 3 left it, upside down with its 12 screws in (carry-over, r5; r7: it
        // jumped upright to z -70 before); the seat lies face down beside it, where step 5 works on it. The sleeve is step 5's
        sleeve.visible = false; K.poseOnFloor(base, [PI, 0, 0], { around: [hub, ...legs] });
        hubPts.forEach((_, k) => placeLong(k, 1.5)); [0, 1, 2, 3].forEach((i) => placeShort(i));
        spindle.visible = false;
        seatG.position.set(...ASIDE); seatG.rotation.set(PI, 0, 0);
        const t = K.tl({ repeat: -1, repeatDelay: 1.2, delay: 0.3 });
        t.fromTo(plate.position, { y: -12 }, { y: 0, duration: 0.8, ease: "expo.out" });
        plateS.forEach((s) => { placePlate(s); s.userData.home = s.position.toArray(); s.userData.out = [0, -5.5, 0]; });
        K.driveIn(t, plateS, t.duration(), 0.6); // one screwdriver, each screw hidden until its turn
        K.setLabels([{ html: "5x<small>108443</small>", at: [ASIDE[0] - 20, 6, ASIDE[2]] }]);
        // from the side away from the base (it filled the near side). r17 merge (audit: parts cut by the step view): from
        // higher up (up 3), so the upturned base's legs fall out of frame; level, their upper ends stood cut in its far edge
        K.camTo([ASIDE[0], 4, ASIDE[2]], 2.2, { yaw: K.yawToward([-1, 0, 0.4]), up: 3 });
      },
      () => {
        ring.visible = true; hubPts.forEach((_, k) => placeLong(k, 1.5)); [0, 1, 2, 3].forEach((i) => placeShort(i));
        // seat lies face down beside the base so the spindle can be tapped in
        seatG.position.set(...ASIDE); seatG.rotation.set(PI, 0, 0); plateS.forEach(placePlate);
        const t = K.tl({ repeat: -1, repeatDelay: 1.2, delay: 0.3 });
        // r7: step 4 left the base upside down; manual 6 has it standing, so it turns over first (2 quarter turns, built
        // last below, once every tween is laid out in the standing pose). T0: when it stands
        const TURN = [0.3, 0.8], T0 = TURN[0] + 2 * TURN[1] + 0.1;
        sleeve.visible = false;
        t.set(sleeve, { visible: true }, T0).fromTo(sleeve.position, { y: 16 }, { y: 0, duration: 0.8, ease: "expo.out", immediateRender: false }, T0);
        // manual: 4 wood screws through the sleeve with the screwdriver, then the spindle and plug tapped home
        sleeveS.forEach((s) => { placeSleeveS(s); s.userData.home = s.position.toArray(); s.userData.out = [0, 4, 0]; });
        // the screws were 1.6% of the base-and-seat view (v113): open on both, close on the sleeve, then on the seat
        const ov = [-14, 30, 4], sc = [0, 1, 2].map((k) => sleeveS.reduce((v, s) => v + K.rootPoint(s)[k], 0) / sleeveS.length);
        // r16: each pass opens on the overview for the turn over; on a loop wrap the camera stayed on the spindle's
        // close-up and the base turned over half out of frame
        K.follow(t, 0.62, ov, 0.85);
        K.follow(t, T0 + 0.62, ov, 0.85);
        K.follow(t, T0 + 1.3, sc, 2.2);
        K.driveIn(t, sleeveS, T0 + 1.3, 0.6, "phillips");
        // the seat lies face down at ASIDE: the spindle's end is at y = ASIDE y + SPIN + 0.5 in root space
        const END = [ASIDE[0], ASIDE[1] + SPIN + 0.5, ASIDE[2]], PROUD = 1.5;
        const sp = t.duration() + 0.2;
        K.follow(t, sp + 0.6, [ASIDE[0], ASIDE[1] + SPIN / 2, ASIDE[2]], 1.4); // the spindle rises while the camera moves
        spindle.visible = false; spindle.position.y = -18; // waits off stage until its turn
        t.set(spindle, { visible: true }, sp).fromTo(spindle.position, { y: -18 }, { y: -PROUD, duration: 0.6, ease: "power3.in", immediateRender: false }, sp);
        // each blow lands on the spindle's end where it is, then drives it a third of the way home
        const N = 3, proud = (k) => PROUD * (1 - k / N);
        const hit = K.tap(t, hammer, Array.from({ length: N }, (_, k) => [END[0], END[1] + proud(k), END[2]]),
          { at: sp + 0.7, strikes: N, yaw: 0.6, drive: [spindle.position, "y", Array.from({ length: N }, (_, k) => -proud(k + 1))] });
        // manual 8: the plug is started by hand (the fingertip pushes its ribbed shank part way in), then the mallet taps
        // it home: it moves only as each blow lands (r8). Spindle -y is up while the seat lies face down
        const PLUG_PROUD = 0.8, plugAt = (k) => PLUG_PROUD * (1 - k / 2);
        K.driveIn(t, [plug], hit + 0.1, 0.4, null, { stopShort: PLUG_PROUD });
        K.tap(t, mallet, [0, 1].map((k) => [END[0], END[1] + plugAt(k) + 1.7, END[2]]),
          { at: Math.max(hit + 0.7, t.duration() + 0.1), strikes: 2, yaw: 0.6, drive: [plug.position, "y", [1, 2].map((k) => -SPIN - 0.5 - plugAt(k))] });
        // r14: on the hub's front rim, below the sleeve: over it, the tag covered the screwdriver coming down
        // r15: each tag waits for its part (`after`): the screws' tag hung in the air where the hub ends up while the base
        // turned over, and the plug's tag over the empty seat until the spindle rose (about 6 s)
        K.setLabels([{ html: "4x<small>105298</small>", at: [4, HUB_Y + 2, 10], after: [t, T0] }, { html: "1x<small>107675</small>", at: [ASIDE[0], ASIDE[1] + SPIN - 4, ASIDE[2]], after: [t, sp + 0.6] }]); // r11: on the spindle just under its end, below where the hammer, fingertip and mallet work
        K.camTo(ov, 0.85);
        // the turn over, from step 4's upside-down pose to standing at the origin (the screen starts where step 4 ended)
        K.poseOnFloor(base, [PI, 0, 0], { around: [hub, ...legs] });
        K.turnChain(t, base, [[PI, 0, 0], [PI / 2, 0, 0], [0, 0, 0]], { at: TURN[0], duration: TURN[1], gap: 0, ends: [null, [0, 0]] });
      },
      () => {
        final(); seatHome();
        const t = K.tl({ repeat: -1, repeatDelay: 1.4, delay: 0.3 });
        // manual 9: lowered onto the sleeve, then turned by hand on the rim, clockwise seen from above, from the top of
        // its range (74 cm) down to the bottom (63 cm). K.handTurn grips a part on a vertical axis at its local -z side:
        // the seat is round, so a yaw turns that side to the rim nearest the default camera (front right)
        const RANGE = 11, GRIP = -3 * PI / 4;
        seatG.rotation.y = GRIP;
        Object.assign(seatG.userData, { home: [0, SEAT_Y, 0], out: [0, RANGE, 0], rot: [0, GRIP, 0] });
        // r7: the seat starts where step 5 left it, face down beside the base: it is lifted, turned face up and carried
        // over the sleeve (x and z late, so its rim clears the hub), then lowered onto it
        const OVER = SEAT_Y + RANGE + 10, LOW = 1.2;
        K.handTurn(t, [seatG], { at: LOW + 0.9, turns: 4 });
        // shown throughout (handTurn hides it until its turn starts)
        t.set(seatG, { visible: true }, 0)
          .fromTo(seatG.position, { y: ASIDE[1] }, { y: OVER, duration: 1.1, ease: "power3.out", immediateRender: false }, 0)
          .fromTo(seatG.position, { x: ASIDE[0], z: ASIDE[2] }, { x: 0, z: 0, duration: 1.1, ease: "power2.in", immediateRender: false }, 0)
          // r12 (audit A3): z too. handTurn leaves the quaternion, read back as (PI, y, PI), and with z left out the seat came
          // round the loop's wrap turned half about y instead of face down
          .fromTo(seatG.rotation, { x: PI, y: 0, z: 0 }, { x: 0, y: GRIP, z: 0, duration: 0.8, ease: "power2.inOut", immediateRender: false }, 0.15)
          .fromTo(seatG.position, { y: OVER }, { y: SEAT_Y + RANGE, duration: 0.8, ease: "power2.out", immediateRender: false }, LOW);
        // the screen before the loop starts: step 5's end pose
        seatG.visible = true; seatG.position.set(...ASIDE); seatG.rotation.set(PI, 0, 0);
        K.setShadow(90, 90, 0, 0, 0.2);
        K.setLabels([{ html: "63–74 cm", at: [22, SEAT_Y - 4, 0] }]); // r14 (audit A4): under the seat's rim, where the hand turns it
        K.camTo([0, 44, 0], 0.72);
      },
    ];
    return {
      root, spot: [140, 0, 60], view: 110, mat, reset, final, steps, decor: [], keySize: KEY,
      // in the manual's order (r7): hub and legs with their long screws, the ring and its screws, the sleeve, the seat. The
      // ring rises square from the floor inside the splayed legs; the sleeve and seat come straight down (level, from above
      // or spinning, they cut through the legs and hub)
      pieces: () => [hub, ...legs, ...longS, [ring, [0, -1, 0], 0], ...shortS, [sleeve, [0, 1, 0], 0], ...sleeveS, [seatG, [0, 1, 0], 0]], center: [0, 36, 0], explode: 30,
      boxParts: [legs, [hub], [ring], [seat], [plate], [sleeve], [spindle], longS, shortS, plateS, sleeveS, [plug], [key]],
      closeShot: [0, 38, 0, 0.95], badgeAt: [0, SEAT_Y + 14, 0], demoShadow: null,
    };
  }
  PRODUCTS.dalfred.build = buildDalfred;
