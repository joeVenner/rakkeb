  // =====================================================================
  // Product build, batch 16: TEODORES chair. Same contract as the other builds (see above buildLack).
  // Local origin: floor, centre of the chair, the front facing +z. Manual AA-1968887-18 (ikea.com/fr PDF of the article).
  // Structure (cover p1, manual 1-2 p4-5, rear view p9): each side is a side frame (front leg, seat rail and a short post
  // in one bent tube, p4) bolted on the inside of a back leg (one tube: the back leg up to a bend under the seat, then the
  // back post, p5) with 2 connector bolts through a plastic strip. The backrest's side channels slide over the 2 back
  // posts (p6). A curved rear crossbar (p7) and a straight front crossbar (p8) sit between the seat rails, one bolt
  // through each rail. The seat hooks onto the front crossbar (p10, manual 9), its 4 pegs go into holes in the rails
  // (manual 10) and 4 screws through spacers hold it from below (p11).
  // Every part rides in `asm`, so step 10 can turn the whole chair upside down (manual 11). The parts not used yet lie
  // on the floor where step 1 laid them (v135); the fittings stay hidden until their step.
  // =====================================================================
  function buildTeodores(K) {
    const { THREE, M, PI } = K;
    const mat = K.woodMat(PRODUCTS.teodores.finishes[0]);
    const V = (x, y, z) => new THREE.Vector3(x, y, z);
    // Sizes: 46 x 54 x 80 cm, seat 40 x 37 cm at 45 cm (product page). Tube 2 cm square: an estimate against the 46 cm
    // width on the cover (p1). XL: the back legs' centre lines (outer faces at 22.6 plus the backrest channel's wall:
    // 46 cm across); XF: the side frames' centre lines, inside the back legs with the 0.3 cm strip between them (p5).
    const XL = 21.6, XF = 19.3, HT = 1, STRIP_T = 0.3, RAIL_Y = 42;
    // the back post leans back (cover p1, side view p9): 7 cm over 35 cm, read off p9's info panel (an estimate). J is
    // the back leg's bend just above the seat rail; P(t) the post's centre line, t cm up the post from J
    const U = V(0, 35, -7).normalize(), J = V(0, 44, -17), LEAN = Math.atan2(7, 35);
    const P = (t) => J.clone().addScaledVector(U, t);
    // front leg foot and seat-rail front bend (seat 37 cm deep, its front edge just over the front legs, cover p1)
    // foot points raised so the tube's lowest corner sits on y 0 (HT times the sine of each leg's slope)
    const FOOT_F = V(0, HT * Math.sin(Math.atan2(2, 42)), 24), BEND_F = V(0, RAIL_Y, 22), FOOT_B = V(0, HT * Math.sin(Math.atan2(7, 44)), -24);
    const T_REAR = (RAIL_Y - J.y) / U.y; // where the post's line meets the rail: the side frame's rear bend
    const T_FRAME_TOP = 12, T_BACK = 12.5, T_TUBE_TOP = 35.2, BACK_LEN = 24.1; // the backrest from t 12.5 to its 80 cm top
    // where the fittings sit (all estimates read off the drawings against the sizes above):
    // strip from t 1.9 to 11.8 (p4 inset: hole, peg, mark, hole, peg from the top); the 2 connector bolts through its holes
    const T_STRIP = 6.85, STRIP_L = 9.9, T_CONN = [10.8, 6.0], T_PEG = [9.2, 4.4], T_MARK = 7.6;
    // crossbar bolts through the rails: the rear one just in front of the rear bend (p7 insets), the front one behind the
    // front bend (p8); the seat's pegs and the spacer screws at 2 places on each rail (p10 inset, p11)
    const Z_REAR = -13, Z_FRONT = 19.5, Z_PEGS = [-9, 5];

    const root = new THREE.Group(), asm = new THREE.Group(); root.add(asm);
    /** A rounded-square steel tube along `path` (chamfered corners, so the edge lines run along it). */
    const sqShape = (hx, hy, c = 0.3) => {
      const s = new THREE.Shape();
      s.moveTo(-hx + c, -hy); s.lineTo(hx - c, -hy); s.lineTo(hx, -hy + c); s.lineTo(hx, hy - c); s.lineTo(hx - c, hy);
      s.lineTo(-hx + c, hy); s.lineTo(-hx, hy - c); s.lineTo(-hx, -hy + c); s.lineTo(-hx + c, -hy); return s;
    };
    const tube = (path, steps, hx = HT, hy = HT, m = mat) => K.withEdges(new THREE.ExtrudeGeometry(sqShape(hx, hy), { steps, bevelEnabled: false, extrudePath: path }), m, 40);
    const line = (a, b) => new THREE.LineCurve3(a, b), quad = (a, c, b) => new THREE.QuadraticBezierCurve3(a, c, b);
    const hole = (parent, r, pos, normal) => {
      const h = K.plain(new THREE.CircleGeometry(r, 16), M.hole); h.position.copy(pos).addScaledVector(normal, 0.03);
      h.quaternion.setFromUnitVectors(V(0, 0, 1), normal); parent.add(h); return h;
    };

    // side frames (p4): foot -> front leg -> front bend -> seat rail -> rear bend -> short post up beside the back post
    const legDirF = BEND_F.clone().sub(FOOT_F).normalize(), D = P(T_REAR);
    // one mesh per straight run and bend: the audit reads each part mesh as its bounding box, and one box round the
    // whole bent tube would fill the space under the rail where the spacers come in (step 10)
    const frameSegs = [[line(FOOT_F, BEND_F.clone().addScaledVector(legDirF, -3)), 1],
      [quad(BEND_F.clone().addScaledVector(legDirF, -3), BEND_F, V(0, RAIL_Y, 19)), 16],
      [line(V(0, RAIL_Y, 19), V(0, RAIL_Y, D.z + 3)), 1],
      [quad(V(0, RAIL_Y, D.z + 3), D, P(T_REAR + 3)), 16],
      [line(P(T_REAR + 3), P(T_FRAME_TOP)), 1]];
    const frames = [-1, 1].map((sx) => {
      const g = new THREE.Group(); g.userData.sx = sx;
      frameSegs.forEach(([c, n]) => g.add(tube(c, n)));
      // manual 10's inset: a hole in the rail's top for each of the seat's pegs
      Z_PEGS.forEach((z) => hole(g, 0.42, V(0, RAIL_Y + HT, z), V(0, 1, 0)));
      asm.add(g); return g;
    });
    // back legs (p5): one tube, the leg up to the bend at J, then the post up into the backrest's channel
    const legDirB = J.clone().sub(FOOT_B).normalize();
    const legSegs = [[line(FOOT_B, J.clone().addScaledVector(legDirB, -3)), 1], [quad(J.clone().addScaledVector(legDirB, -3), J, P(3)), 16], [line(P(3), P(T_TUBE_TOP)), 1]];
    const legs = [-1, 1].map((sx) => { const g = new THREE.Group(); g.userData.sx = sx; legSegs.forEach(([c, n]) => g.add(tube(c, n))); asm.add(g); return g; });

    // backrest (p6, cover): a shell curved back between 2 channels that slide over the back posts. Its group sits on the
    // post line at the backrest's lower edge, turned with the posts' lean, so local y runs up the posts
    const backrest = new THREE.Group(); asm.add(backrest);
    const SLV = HT + 0.4; // the channel's half width: a 0.4 cm wall round the post
    [-1, 1].forEach((sx) => { const s = K.block(2 * SLV, BACK_LEN, 2 * SLV, M.nylon); s.position.x = sx * XL; backrest.add(s); });
    const shell = (() => {
      const W = XL - SLV, sh = new THREE.Shape(), N = 16, zf = (x) => 0.45 - 2 * (1 - (x / W) ** 2);
      for (let i = 0; i <= N; i++) { const x = -W + (2 * W * i) / N; i ? sh.lineTo(x, -zf(x)) : sh.moveTo(x, -zf(x)); }
      for (let i = N; i >= 0; i--) { const x = -W + (2 * W * i) / N; sh.lineTo(x, -(zf(x) - 0.9)); }
      return K.withEdges(new THREE.ExtrudeGeometry(sh, { depth: BACK_LEN - 0.5, bevelEnabled: false }).rotateX(-PI / 2).translate(0, 0.25, 0), M.nylon, 40);
    })();
    backrest.add(shell);

    // crossbars (p7, p8): the rear one curves back between the rails; the front one is straight. Both sit at rail height
    // between the rails' inner faces, a bolt through each rail into each end
    const INNER = XF - HT - 0.05;
    const rearBar = new THREE.Group(); asm.add(rearBar);
    const rearPath = new THREE.CurvePath();
    rearPath.add(line(V(-INNER, 0, 0), V(-INNER + 2, 0, 0)));
    rearPath.add(quad(V(-INNER + 2, 0, 0), V(0, 0, -6), V(INNER - 2, 0, 0)));
    rearPath.add(line(V(INNER - 2, 0, 0), V(INNER, 0, 0)));
    rearBar.add(tube(rearPath, 60, 0.8, 0.6));
    const frontBar = new THREE.Group(); asm.add(frontBar);
    frontBar.add(K.withEdges(new THREE.CylinderGeometry(0.7, 0.7, 2 * INNER, 16).rotateZ(PI / 2), mat, 40));

    // seat (p10-11): a plate 40 x 37 cm on the rails, 4 hooks along its front edge that clip under the front crossbar
    // (manual 9's inset) and 4 pegs that go down into the rails' holes (manual 10). Its group sits on the front
    // crossbar's axis, so the seat swings down about it as manual 9-10 draw
    const seat = new THREE.Group(); asm.add(seat);
    const SEAT_Z0 = -11.5 - Z_FRONT, SEAT_Z1 = 25.5 - Z_FRONT, SEAT_Y = RAIL_Y + HT - RAIL_Y; // local: the plate's underside
    const plate = (() => {
      const w = 20, r0 = 3, r1 = 5, sh = new THREE.Shape(), a = -SEAT_Z1, b = -SEAT_Z0; // shape y = -z
      sh.moveTo(-w + r1, a); sh.lineTo(w - r1, a); sh.quadraticCurveTo(w, a, w, a + r1); sh.lineTo(w, b - r0); sh.quadraticCurveTo(w, b, w - r0, b);
      sh.lineTo(-w + r0, b); sh.quadraticCurveTo(-w, b, -w, b - r0); sh.lineTo(-w, a + r1); sh.quadraticCurveTo(-w, a, -w + r1, a);
      return K.withEdges(new THREE.ExtrudeGeometry(sh, { depth: 2, bevelEnabled: false, curveSegments: 6 }).rotateX(-PI / 2).translate(0, SEAT_Y, 0), M.nylon, 40);
    })();
    seat.add(plate);
    const pegs = [];
    [-1, 1].forEach((sx) => Z_PEGS.forEach((z) => {
      const p = K.withEdges(new THREE.CylinderGeometry(0.38, 0.38, 1.6, 12).translate(0, SEAT_Y - 0.8, 0), M.nylon, 40);
      p.position.set(sx * XF, 0, z - Z_FRONT); seat.add(p); pegs.push(p);
    }));
    [-12, -4, 4, 12].forEach((x) => {
      const w = K.block(1.4, 2.15, 0.3, M.nylon); w.position.set(x, -1.15, 0.9); seat.add(w);
      const lip = K.block(1.4, 0.3, 1.35, M.nylon); lip.position.set(x, -1.15, 0.375); seat.add(lip);
    });

    // ---------- fittings (parts page p3, drawn at 1:1 on the A5 page: 9.07 px/mm in p3.png) ----------
    // plastic strip (p4): plate 1.5 x 9.9 cm, 0.3 thick, pointed at its lower end; 2 click pegs into the frame's holes,
    // 2 holes for the connector bolts, and a square (one strip) or a circle (the other) between them. Which frame takes
    // which strip isn't readable from p4-p5; the square goes on the left frame here. Dark plastic, for contrast (v104).
    // A plug-like fitting: its face at y = 0, pegs along -y, `bores` at the pegs (v121)
    const stripGeo = (() => {
      const h = STRIP_L / 2, s = new THREE.Shape();
      s.moveTo(-0.75, h); s.lineTo(0.75, h); s.lineTo(0.75, -h + 2.4); s.quadraticCurveTo(0.75, -h + 0.6, 0, -h); s.lineTo(-0.75, -h + 2.4); s.lineTo(-0.75, h);
      return new THREE.ExtrudeGeometry(s, { depth: STRIP_T, bevelEnabled: false, curveSegments: 6 }).rotateX(PI / 2); // shape y -> local z, depth -> -y
    })();
    const strips = frames.map((f) => {
      const sx = f.userData.sx, g = new THREE.Group();
      g.add(K.withEdges(stripGeo, M.plastic, 40));
      T_PEG.forEach((t) => { const p = K.withEdges(new THREE.CylinderGeometry(0.28, 0.28, 0.7, 10).translate(0, -STRIP_T - 0.35, 0), M.plastic, 40); p.position.z = t - T_STRIP; g.add(p); });
      T_CONN.forEach((t) => hole(g, 0.4, V(0, 0, t - T_STRIP), V(0, 1, 0)));
      // the mark: a square outline on one, a circle on the other (p4 insets)
      const mk = sx < 0 ? K.plain(new THREE.RingGeometry(0.28, 0.42, 4, 1, PI / 4), M.nylon) : K.plain(new THREE.RingGeometry(0.28, 0.42, 20), M.nylon);
      mk.rotation.x = -PI / 2; mk.position.set(0, 0.02, T_MARK - T_STRIP); g.add(mk);
      g.userData.fitting = "plug"; g.userData.r = 0.28; g.userData.bores = T_PEG.map((t) => [0, 0, t - T_STRIP]);
      // local y out of the frame's outer face (sx), local z up the post
      const Y = V(sx, 0, 0), Z = U.clone(), X = Y.clone().cross(Z), q = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(X, Y, Z));
      const e = new THREE.Euler().setFromQuaternion(q), c = P(T_STRIP);
      return K.placedFitting(g, f, [sx * (HT + STRIP_T), c.y, c.z], [e.x, e.y, e.z], [sx * 4, 0, 0]);
    });
    // the 2 strips come joined at their top ends (p4 info panel), cut apart with scissors: the bridge shows in step 1 only
    const bridge = K.block(0.6, STRIP_T, 0.5, M.plastic); bridge.position.set(1.05, -STRIP_T, STRIP_L / 2 - 0.35); strips[0].add(bridge);

    // 10117292 (p3): a barrel 9.7 mm across and 21 mm long with a hex socket, on a 6 mm thread 12 mm long: 3.3 cm in
    // all. Manual 2: from the frame's inner face, through the frame and the strip into the back leg, Allen key 108490.
    // The barrel sinks into the frame's large hole (p5 inset): a cap head, 0.3 sunk, the barrel as its smooth shank
    const CONN = { head: "cap", headR: 0.485, headH: 0.45, shankR: 0.485, thread: 0.36, tip: "blunt", sunk: 0.3, drawn: { headD: 0.97, src: "p3" } };
    const conns = frames.map((f) => { const sx = f.userData.sx; return T_CONN.map((t) => { const c = P(t); return K.placedScrew(f, 3.3, 0.18, [-sx * HT, c.y, c.z], [0, 0, sx * PI / 2], [-sx * 4, 0, 0], "hex", CONN); }); });
    // 100104 (p3): countersunk hex bolt, head 12.4 mm across, about 42 mm overall on a 6.2 mm thread (r 0.19): through
    // the rail (2 cm) and 1.8 cm into the crossbar's end. Manual 5-6 turn them in by hand and leave a gap; manual 8 tightens
    const BOLT = { headR: 0.62, thread: 0.95, tip: "blunt", drawn: { headD: 1.24, src: "p3" } };
    const boltsAt = (z) => frames.map((f) => { const sx = f.userData.sx; return K.placedScrew(f, 3.8, 0.19, [sx * HT, RAIL_Y, z], [0, 0, -sx * PI / 2], [sx * 4, 0, 0], "hex", BOLT); });
    const rearBolts = boltsAt(Z_REAR), frontBolts = boltsAt(Z_FRONT), bolts = [...rearBolts, ...frontBolts];
    // 109544 (p3): countersunk Phillips, head 9 mm, 21.7 mm overall on a 3.1 mm thread (r 0.095). Manual 7: through the
    // back of each channel into the back post, 2 cm above the backrest's lower edge (p8 inset, p9)
    const backScrews = [-1, 1].map((sx) => K.placedScrew(backrest, 1.75, 0.095, [sx * XL, 2, -SLV], [-PI / 2, 0, 0], [0, 0, -4], "cross", { headR: 0.45, drawn: { headD: 0.9, src: "p3" } }));
    // 139369 (p3): a spacer, a collar 16.5 mm across and 10 mm tall on a spigot 8 mm across and 7 mm long that goes
    // into the hole under the rail (p11 inset). Plug-like: its face at y = 0, the spigot along -y. Dark, for contrast
    const spacer = () => {
      // K.plug with a 1 cm collar (`capDepth`, r18): the engine drills the rail's hole under the collar, not under its face
      const g = K.plug(0.7, 0.4, M.plastic, { cap: 0.83, capDepth: 1 });
      const b = K.plain(new THREE.CircleGeometry(0.3, 14), M.hole); b.rotation.x = -PI / 2; b.position.y = 0.02; g.add(b);
      return g;
    };
    // 121760 (p3): pan head Phillips, head 9.7 mm across, 4.8 mm tall, 17.6 mm under it on a 3.8 mm thread (r 0.12):
    // through the spacer and the rail into the seat's peg (p11). Both go in from under the rail (shaft +y); the screw's
    // head stands on the spacer's face, on its axis by design (`userData.through`, r18)
    const spacers = [], seatScrews = [];
    frames.forEach((f) => Z_PEGS.forEach((z) => {
      const sp = K.placedFitting(spacer(), f, [0, RAIL_Y - HT - 1, z], [PI, 0, 0], [0, -3, 0]); sp.userData.sx = f.userData.sx; spacers.push(sp);
      const sc = K.placedScrew(f, 1.76, 0.12, [0, RAIL_Y - HT - 1, z], [PI, 0, 0], [0, -3, 0], "cross", { head: "pan", headR: 0.485, headH: 0.48, drawn: { headD: 0.97, src: "p3" } });
      sc.userData.sx = f.userData.sx; sc.userData.through = sp; seatScrews.push(sc);
    }));
    const fittings = [...strips, ...conns.flat(), ...bolts, ...backScrews, ...spacers, ...seatScrews];
    fittings.forEach((s) => (s.userData.par = s.parent));

    // Allen keys (p3, 1:1, isometric so lengths are a little short): 108490 an L key, long arm 4.2 cm, short 1.8, about
    // 5 mm across flats; 100001 a Z-shaped key, 3.1 cm between the bends, end legs about 1.2, about 4 mm across flats.
    // Step 3 turns with 108490 (the build's keySize); step 8 tightens with 100001 (K.tighten's `key`, r18)
    const KEY_L = [4.2, 1.8, 0.29], KEY_Z = [3.1, 1.2, 0.23];
    const keyL = K.allenKey(1, M.steel, false, { size: KEY_L }), keyZ = K.allenKey(1, M.steel, false, { size: KEY_Z, crank: true });

    // ---------- homes ----------
    const home = new Map();
    const setHome = (o, p, r = [0, 0, 0]) => { home.set(o, { p, r }); o.position.set(...p); o.rotation.set(...r); };
    frames.forEach((f) => setHome(f, [f.userData.sx * XF, 0, 0]));
    legs.forEach((l) => setHome(l, [l.userData.sx * XL, 0, 0]));
    const B0 = P(T_BACK);
    setHome(backrest, [0, B0.y, B0.z], [-LEAN, 0, 0]);
    setHome(rearBar, [0, RAIL_Y, Z_REAR]); setHome(frontBar, [0, RAIL_Y, Z_FRONT]); setHome(seat, [0, RAIL_Y, Z_FRONT]);
    const big = [...frames, ...legs, backrest, rearBar, frontBar, seat];
    const goHome = (o) => { const h = home.get(o); o.visible = true; o.position.set(...h.p); o.rotation.set(...h.r); };

    // ---------- floor layout (step 1, and where each part waits until its step) ----------
    // side frames flat beside the chair's place, the strip's face up; back legs flat behind, the rear crossbar behind
    // them; backrest (on its back), seat and front crossbar in front; the fittings in a grid on the chair's place in the middle (K.bagGrid)
    const LAY = new Map([
      [frames[0], { p: [-100, 0, 0], r: [0, 0, -PI / 2] }], [frames[1], { p: [100, 0, 0], r: [0, 0, PI / 2] }],
      [legs[0], { p: [-86, 0, -30], r: [0, 0, -PI / 2] }], [legs[1], { p: [86, 0, -30], r: [0, 0, PI / 2] }],
      [rearBar, { p: [0, 0, -62], r: [0, 0, 0] }],
      [backrest, { p: [-30, 0, 62], r: [-PI / 2, 0, 0] }], [seat, { p: [35, 0, 60], r: [0, 0, 0] }],
      [frontBar, { p: [0, 0, 74], r: [0, 0, 0] }],
    ]);
    /** Lays `o` flat at its floor spot (asm is unturned whenever a part waits, so asm space is root space). */
    const lay = (o) => { const l = LAY.get(o); o.visible = true; o.position.set(...l.p); o.rotation.set(...l.r); K.restOnFloor(o); return { p: o.position.toArray(), r: l.r }; };
    const layPose = (o) => { const was = { p: o.position.clone(), r: o.rotation.clone(), v: o.visible }; const pose = lay(o); o.position.copy(was.p); o.rotation.copy(was.r); o.visible = was.v; return pose; };

    function reset() {
      K.unLay();
      asm.position.set(0, 0, 0); asm.rotation.set(0, 0, 0);
      big.forEach(goHome);
      fittings.forEach((s) => s.userData.par.add(s));
      K.seatScrews(fittings);
      bridge.visible = false;
      [keyL, keyZ].forEach((k) => { if (k.parent) k.parent.remove(k); });
    }
    // the demo: each fitting flies in with the part it goes into last (v128)
    function final(demo) {
      if (!demo) return;
      rearBolts.forEach((b) => rearBar.attach(b)); frontBolts.forEach((b) => frontBar.attach(b));
      [...spacers, ...seatScrews].forEach((s) => seat.attach(s));
    }
    const CHAIR = [0, 40, 0];
    const sideOf = (i) => frames[i].userData.sx;
    /** Root-space point of the strip's centre on frame i (as the frame lies now). */
    const stripAt = (i) => K.rootPoint(frames[i], strips[i].userData.home);
    /** Leaves screws `list` standing `gap` cm proud (manual 5-6's gap under the head), tagged as handTurn's stopShort does. */
    const GAP = 0.6;
    const leaveProud = (list) => list.forEach((s) => { const h = s.userData.home, o = V(...s.userData.out).normalize(); s.position.set(h[0] + o.x * GAP, h[1] + o.y * GAP, h[2] + o.z * GAP); s.userData.proud = GAP; });
    /** Hides the fittings of later steps. */
    const hide = (list) => list.forEach((s) => (s.visible = false));

    const steps = [
      () => {
        // parts page p3 and the parts the drawings show: every part flat on the floor, the fittings in a grid in the middle
        hide(fittings); big.forEach(lay);
        bridge.visible = true;
        const tags = K.bagGrid(root, [
          { list: bolts, html: "4x<small>100104</small>" }, { list: conns.flat(), html: "4x<small>10117292</small>" },
          { list: seatScrews, html: "4x<small>121760</small>" }, { list: backScrews, html: "2x<small>109544</small>" },
          { list: spacers, html: "4x<small>139369</small>", lie: "down" }, { list: strips, html: "2x", lie: "up", gap: 2.1 },
          { list: [keyL], html: "1x<small>108490</small>", lie: [PI / 2, 0, 0] }, { list: [keyZ], html: "1x<small>100001</small>", lie: [PI / 2, 0, 0] },
        ], { at: [0, -8], cols: 3, dx: 34, dz: 18 });
        K.dropIn([...big, ...fittings, keyL, keyZ], { lift: 20, gap: 0.02 });
        K.setLabels([{ html: "2x", on: frames[0] }, { html: "2x", on: legs[0] }, { html: "1x", on: backrest }, { html: "1x", on: seat },
          { html: "1x", on: rearBar }, { html: "1x", on: frontBar, side: "left" }, ...tags]);
        K.camTo([0, 0, 12], 0.5, { yaw: K.yawToward([0, 0, 1]) });
      },
      ({ st }) => {
        // manual 1 (p4): the side frames lie flat; each strip is pressed onto the holes at the frame's top end until it clicks
        hide(fittings); big.forEach(lay);
        const done = st.tasks[1], a = nextIndex(done);
        strips.forEach((s, i) => { if (done[i]) { s.visible = true; s.position.fromArray(s.userData.home); } });
        const rings = [0, 1].map(stripAt);
        K.tasks(rings, done, a, 5);
        if (a >= 0) {
          const tl = K.tl({ repeat: -1, repeatDelay: 1, delay: 0.3 });
          K.follow(tl, 0.05, rings[a], 2.2, { yaw: K.yawToward([0, 0, 1]) });
          K.driveIn(tl, [strips[a]], 0.8, 0.45, null);
        }
        K.setLabels([{ html: a === 1 ? "Circle" : "Square", at: [rings[Math.max(a, 0)][0], 2, rings[Math.max(a, 0)][2] + 6] }]);
        K.camTo([0, 0, 0], 0.5, { yaw: K.yawToward([0, 0, 1]) });
      },
      ({ st }) => {
        // manual 2 (p5): each side frame stands up, its back leg comes in against the outside of its top end and 2
        // connector bolts go in from the frame's inner side
        hide([...conns.flat(), ...bolts, ...backScrews, ...spacers, ...seatScrews]); big.forEach(lay);
        const done = st.tasks[2], a = nextIndex(done);
        [0, 1].forEach((i) => { if (done[i]) { goHome(frames[i]); goHome(legs[i]); conns[i].forEach((c) => { c.visible = true; c.position.fromArray(c.userData.home); }); } });
        const joint = (i) => { const c = P((T_CONN[0] + T_CONN[1]) / 2); return [sideOf(i) * XF, c.y, c.z]; };
        const tl = a >= 0 ? K.tl({ repeat: -1, repeatDelay: 1, delay: 0.3 }) : null;
        if (a >= 0) {
          const f = frames[a], l = legs[a], sx = sideOf(a);
          const fromF = layPose(f); goHome(f);
          K.carry(tl, f, fromF, { at: 0, duration: 1.4, lift: 6 });
          // the back leg stands up where it lies, comes forward beside the frame, then in against the strip
          const fromL = layPose(l); goHome(l);
          K.carryPath(tl, l, [fromL, { p: [sx * 60, 0, LAY.get(l).p[2]], r: [0, 0, 0] }, { p: [sx * (XL + 12), 0, 0], r: [0, 0, 0] }], { at: 1.5, durations: [1.1, 0.8, 0.6], lift: [6, 0, 0] });
          K.follow(tl, 4.0, joint(a), 2.2, { yaw: K.yawToward([-sx, 0, 1.6]) });
          K.driveIn(tl, conns[a], 4.7, 0.6, "allen");
        }
        K.tasks([0, 1].map(joint), done, a, 5, tl ? { after: [tl, 4.1] } : {});
        const lab = Math.max(a, 0); // low on the back leg, outside: clear of the key at the joint
        K.setLabels([{ html: "2x<small>10117292</small>", at: [sideOf(lab) * (XL + 1), P(2).y, P(2).z], side: sideOf(lab) < 0 ? "left" : "right", ...(tl ? { after: [tl, 4.1] } : {}) }]);
        K.camTo(CHAIR, 0.46); // wide enough for the back leg waiting on the floor (r18)
      },
      () => {
        // manual 3-4 (p6): the backrest's channels slide down over the 2 back posts. The manual holds each side in turn;
        // standing on the floor, both sides are in place, so both channels go on together
        hide([...bolts, ...backScrews, ...spacers, ...seatScrews]);
        big.forEach(lay); [...frames, ...legs].forEach(goHome);
        const tl = K.tl({ repeat: -1, repeatDelay: 1, delay: 0.3 });
        const from = layPose(backrest); goHome(backrest);
        const h = home.get(backrest).p, up = U.clone().multiplyScalar(26);
        K.carryPath(tl, backrest, [from, { p: [0, 105, 40], r: [-LEAN, 0, 0] }, { p: [0, h[1] + up.y, h[2] + up.z], r: [-LEAN, 0, 0] }], { at: 0, durations: [1.3, 0.9, 1.1], lift: [8, 0, 0] });
        K.setLabels([{ html: "1x", on: backrest }]);
        K.camTo([0, 55, 0], 0.56);
      },
      () => {
        // manual 5 (p7): the curved crossbar goes up between the rails near the back legs; a bolt through each rail, turned
        // in by hand, its head left with a gap
        hide([...frontBolts, ...backScrews, ...spacers, ...seatScrews]);
        big.forEach(lay); [...frames, ...legs, backrest].forEach(goHome);
        const tl = K.tl({ repeat: -1, repeatDelay: 1, delay: 0.3 });
        const from = layPose(rearBar); goHome(rearBar);
        K.carryPath(tl, rearBar, [from, { p: [0, 33, -45], r: [0, 0, 0] }, { p: [0, 33, Z_REAR], r: [0, 0, 0] }], { at: 0, durations: [1, 0.9, 0.6], lift: [6, 0, 0] });
        let t = 2.8;
        rearBolts.forEach((b, i) => {
          const sx = sideOf(i);
          K.follow(tl, t, [sx * XF, RAIL_Y, Z_REAR], 2.2, { yaw: K.yawToward([sx, 0, 0.7]) });
          t = K.handTurn(tl, [b], { at: t + 0.7, stopShort: GAP }) + 0.2;
        });
        K.setLabels([{ html: "2x<small>100104</small>", at: [0, RAIL_Y + 4, Z_REAR], after: [tl, 2.6] }]);
        K.camTo([0, 30, 15], 0.5, { yaw: K.yawToward([1, 0, -0.6]) });
      },
      () => {
        // manual 6 (p8): the straight crossbar near the front legs, the same way; the rear bolts still stand proud
        hide([...backScrews, ...spacers, ...seatScrews]);
        big.forEach(lay); [...frames, ...legs, backrest, rearBar].forEach(goHome); leaveProud(rearBolts);
        const tl = K.tl({ repeat: -1, repeatDelay: 1, delay: 0.3 });
        const from = layPose(frontBar); goHome(frontBar);
        K.carryPath(tl, frontBar, [from, { p: [0, 33, 45], r: [0, 0, 0] }, { p: [0, 33, Z_FRONT], r: [0, 0, 0] }], { at: 0, durations: [1, 0.9, 0.6], lift: [6, 0, 0] });
        let t = 2.8;
        frontBolts.forEach((b, i) => {
          const sx = sideOf(i);
          K.follow(tl, t, [sx * XF, RAIL_Y, Z_FRONT], 2.2, { yaw: K.yawToward([sx, 0, 0.7]) });
          t = K.handTurn(tl, [b], { at: t + 0.7, stopShort: GAP }) + 0.2;
        });
        K.setLabels([{ html: "2x<small>100104</small>", at: [0, RAIL_Y + 4, Z_FRONT], after: [tl, 2.6] }]);
        K.camTo([0, 38, 10], 0.8);
      },
      () => {
        // manual 7 (p8): a screw 109544 through the back of each channel into the back post, with a Phillips screwdriver
        hide([...spacers, ...seatScrews]);
        big.forEach(lay); [...frames, ...legs, backrest, rearBar, frontBar].forEach(goHome); leaveProud(bolts);
        const tl = K.tl({ repeat: -1, repeatDelay: 1, delay: 0.3 });
        const over = [0, 50, 0], yaw = K.yawToward([0.5, 0, -1]);
        K.driveFollow(tl, backScrews, { at: 0.2, overview: [over, 0.6, { yaw }], zoom: 2.4, yaw: (c) => K.yawToward([Math.sign(c[0]) * 0.6, 0, -1]), tool: "phillips" });
        K.setLabels([{ html: "2x<small>109544</small>", at: [0, B0.y + 2, B0.z - 4] }]);
        K.camTo(over, 0.6, { yaw });
      },
      () => {
        // manual 8 (p9): the 4 bolts tightened flush with Allen key 100001 (the Z key), the chair on its 4 feet
        hide([...spacers, ...seatScrews]);
        big.forEach(lay); [...frames, ...legs, backrest, rearBar, frontBar].forEach(goHome); leaveProud(bolts);
        const tl = K.tl({ repeat: -1, repeatDelay: 1, delay: 0.3 });
        let t = 0.2;
        [0, 1].forEach((i) => {
          const sx = sideOf(i);
          K.follow(tl, t, [sx * XF, RAIL_Y, (Z_REAR + Z_FRONT) / 2], 1.1, { yaw: K.yawToward([sx, 0, 0.5]) });
          K.tighten(tl, [rearBolts[i], frontBolts[i]], t + 0.7, 0.7, undefined, { key: { shape: "crank", size: KEY_Z } }); // 100001
          t = tl.duration() + 0.2;
        });
        K.setLabels([{ html: "4x<small>100104</small>", at: [XF, RAIL_Y + 3, 2] }]);
        K.camTo(CHAIR, 0.62);
      },
      () => {
        // manual 9-10 (p10): the seat's front hooks go onto the front crossbar with its back raised, then the back swings
        // down about the crossbar until the 4 pegs are in the rails' holes
        hide([...spacers, ...seatScrews]);
        big.forEach(lay); [...frames, ...legs, backrest, rearBar, frontBar].forEach(goHome);
        const tl = K.tl({ repeat: -1, repeatDelay: 1, delay: 0.3 });
        const TILT = 0.07, from = layPose(seat);
        goHome(seat); seat.rotation.x = TILT;
        const h = home.get(seat).p;
        K.carryPath(tl, seat, [from, { p: [35, 70, 60], r: [TILT, 0, 0] }, { p: [0, 75, 45], r: [TILT, 0, 0] }, { p: [0, h[1] + 0.3, h[2] + 3], r: [TILT, 0, 0] }], { at: 0, durations: [1, 0.8, 0.9, 0.7], lift: [8, 0, 0, 0] });
        tl.fromTo(seat.rotation, { x: TILT }, { x: 0, duration: 0.8, ease: "power2.inOut", immediateRender: false }, 3.6);
        K.setLabels([{ html: "4 pegs", at: [XF + 4, RAIL_Y + 3, -2], after: [tl, 4.4] }]);
        K.camTo([0, 40, 15], 0.68);
      },
      () => {
        // manual 11 (p11): the chair upside down (on the floor here, the manual uses a table), resting on the seat's
        // front edge and the backrest's top edge; a spacer in each of the 4 holes under the rails, then a screw through each
        hide([]);
        const phi = PI - Math.atan2(80 - 45, 51); // the two contacts level: the seat's front edge and the backrest's top
        K.poseOnFloor(asm, [phi, 0, 0]); const end = [asm.position.x, asm.position.z];
        const over = K.inPose(asm, [0, RAIL_Y, 5]);
        asm.position.set(0, 0, 0); asm.rotation.set(0, 0, 0);
        const tl = K.tl({ repeat: -1, repeatDelay: 1, delay: 0.3 });
        const t0 = K.turnChain(tl, asm, [[0, 0, 0], [PI / 2, 0, 0], [phi, 0, 0]], { at: 0, duration: 1.1, ends: [[0, 0], end] }) + 0.3;
        K.driveFollow(tl, spacers, { at: t0, overview: [over, 0.8], zoom: 2, group: (s) => s.userData.sx, yaw: (c) => K.yawToward([Math.sign(c[0]), 0, 0.5]), tool: null });
        K.driveFollow(tl, seatScrews, { at: tl.duration() + 0.2, overview: [over, 0.8], zoom: 2, group: (s) => s.userData.sx, yaw: (c) => K.yawToward([Math.sign(c[0]), 0, 0.5]), tool: "phillips" });
        // one tag per rail, on the seat's edge below it (the floor side with the chair upside down), between its 2 holes:
        // the hand and the screwdriver come from above
        K.setLabels([-1, 1].map((sx) => ({ html: "2x<small>139369</small> + 2x<small>121760</small>", at: [sx * 20, RAIL_Y + HT + 2, (Z_PEGS[0] + Z_PEGS[1]) / 2], side: "below", parent: asm, after: [tl, t0] })));
        K.camTo(over, 0.8);
      },
    ];
    return {
      root, spot: [0, 0.8, 0], view: 100, mat, reset, final, steps, decor: [],
      keySize: KEY_L, // 108490 (step 3); step 8 tightens with 100001, see KEY_Z
      pieces: () => [...frames, ...legs, backrest, [rearBar, [0, -1, 0]], [frontBar, [0, -1, 0]], ...backScrews, seat],
      center: [0, 40, 0], explode: 18,
      boxParts: [frames, legs, [backrest], [seat], [rearBar], [frontBar], strips, bolts, conns.flat(), seatScrews, backScrews, spacers, [keyL], [keyZ]],
      closeShot: [0, 40, 0, 0.9], badgeAt: [0, 94, 0], demoShadow: null,
    };
  }
  PRODUCTS.teodores.build = buildTeodores;
