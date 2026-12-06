  // =====================================================================
  // Product build, batch 18: BILLY bookcase 40 × 28 × 106 cm. Same contract as the other builds (see above buildLack).
  // Local origin: floor, centre of the bookcase, front facing +z. Manual AA-2287622-4 (pages cited as pN).
  // The manual builds it lying on one side (p9-10, manual 3-6), turns it onto its front for the back (p11, manual 7),
  // stands it up and fixes it to the wall (p12-13, manual 8-11), then puts the shelves in (p14, manual 12-13).
  // =====================================================================
  function buildBilly40(K) {
    const { THREE, M, PI } = K;
    const mat = K.woodMat(PRODUCTS.billy40.finishes[0]);
    // W, D, H: the product page. T (panel thickness) is an estimate: p13 draws the side's front edge and the bottom
    // shelf's front at 1.6-2.0 cm against the 106 cm height; neither the manual nor the page gives it.
    // PL (plinth height, the bottom shelf's underside) is an estimate read off p13: about 11 cm against the 106 cm front edge.
    const W = 40, D = 28, H = 106, T = 1.6, PL = 11, IN = W / 2 - T, TOP_Y = H - T;
    // the back panel: hardboard in the sides' grooves, 1.3 cm in from their back edge (p11 draws the groove inset from the
    // edge; the depth is our estimate), from the bottom shelf's underside to the top's underside (p11: the plugs go through
    // it into the bottom shelf's rear edge; its top edge has the 2 notches the brackets pass under the top through)
    const BACK_Z = -D / 2 + 1.3, BACK_T = 0.3, BH = TOP_Y - PL, BW = 2 * IN - 0.1;
    // the bottom shelf and the loose shelves stop at the back panel's inner face
    const BD = D / 2 - (BACK_Z + BACK_T / 2), BZ = (BACK_Z + BACK_T / 2 + D / 2) / 2;
    const SD = BD - 0.4, SZ = BZ - 0.2;
    // the brackets' x, about 4 cm in from each side's inner face (p13 draws the right one just inside the right side and
    // the left one, dashed, behind the left side): an estimate
    const BX = IN - 4;
    // shelf heights: p14 (manual 13) splits the space between the bottom shelf and the top in 3 about equal parts; each
    // sits on supports in the pre-drilled rows (the row pitch 3.2 cm is an estimate: p13 draws about 23 holes down the
    // right front row over about 70 cm). Support axis 0.5 under the shelf, on a row hole
    const ROW_Y0 = 20, ROW_DY = 3.2, ROW_N = 25, PIN_K = [7, 17], SH = PIN_K.map((k) => ROW_Y0 + k * ROW_DY + 0.5);
    const ROW_Z = [D / 2 - 4, BACK_Z + 4.5]; // the 2 rows of holes per side, front and back (estimate, p13-14)

    const root = new THREE.Group(), unit = new THREE.Group(); root.add(unit);
    const homes = new Map();
    const set = (o, x, y, z, r = [0, 0, 0]) => { o.position.set(x, y, z); o.rotation.set(...r); homes.set(o, { p: [x, y, z], r }); return o; };

    // sides: the profile in z-y with the notch at the back of the foot (p8, p13: a curved cut-out at the bottom of the
    // back edge; about 3 cm deep and 6.5 cm high, read off p13 against the 106 cm height, an estimate). Extruded along x
    const NZ = 3, NH = 6.5;
    const sideShape = new THREE.Shape();
    sideShape.moveTo(-D / 2 + NZ, 0); sideShape.lineTo(D / 2, 0); sideShape.lineTo(D / 2, H); sideShape.lineTo(-D / 2, H); sideShape.lineTo(-D / 2, NH);
    for (let k = 1; k <= 12; k++) { const a = PI / 2 - (k / 12) * (PI / 2); sideShape.lineTo(-D / 2 + NZ * Math.cos(a), NH * Math.sin(a)); }
    const sideGeo = () => K.worldUVs(new THREE.ExtrudeGeometry(sideShape, { depth: T, bevelEnabled: false }).rotateY(-PI / 2).translate(T / 2, 0, 0));
    const sides = [-1, 1].map((sx) => {
      const g = set(new THREE.Group(), sx * (W / 2 - T / 2), 0, 0); g.userData.sx = sx;
      g.add(K.withEdges(sideGeo(), mat, 30));
      // the 2 rows of pre-drilled holes on the inner face (p8, p13-14 dotted rows); the supports' own holes come from
      // addHoles, so those row places are left out here
      ROW_Z.forEach((z) => { for (let k = 0; k < ROW_N; k++) {
        if (PIN_K.includes(k)) continue;
        const h = K.plain(new THREE.CircleGeometry(0.25, 12), M.hole); h.rotation.y = -sx * PI / 2; h.position.set(-sx * (T / 2 + 0.02), ROW_Y0 + k * ROW_DY, z); g.add(h);
      } });
      unit.add(g); return g;
    });
    const top = set(K.block(2 * IN, T, D, mat), 0, TOP_Y, 0); unit.add(top);
    const bottom = set(K.block(2 * IN, T, BD, mat), 0, PL, BZ); unit.add(bottom);
    const plinth = set(K.block(2 * IN, PL, T, mat), 0, 0, D / 2 - T / 2); unit.add(plinth);
    // back panel, its 2 notches at the brackets (p11 top inset: 2 half-round notches in its top edge; radius 1.3 an estimate)
    const NR = 1.3, backShape = new THREE.Shape();
    backShape.moveTo(-BW / 2, 0); backShape.lineTo(BW / 2, 0); backShape.lineTo(BW / 2, BH);
    backShape.lineTo(BX + NR, BH); backShape.absarc(BX, BH, NR, 0, PI, true);
    backShape.lineTo(-BX + NR, BH); backShape.absarc(-BX, BH, NR, 0, PI, true);
    backShape.lineTo(-BW / 2, BH); backShape.lineTo(-BW / 2, 0);
    const back = set(new THREE.Group(), 0, PL, BACK_Z); unit.add(back);
    back.add(K.withEdges(K.worldUVs(new THREE.ExtrudeGeometry(backShape, { depth: BACK_T, bevelEnabled: false, curveSegments: 10 }).translate(0, 0, -BACK_T / 2)), M.shade, 30));
    const shelves = SH.map((y) => {
      const s = set(K.block(2 * IN - 0.2, T, SD, mat), 0, y, SZ);
      // the holes on its underside the supports' pegs go into (p14 manual 13 inset)
      [-1, 1].forEach((sx) => ROW_Z.forEach((z) => { const h = K.plain(new THREE.CircleGeometry(0.34, 14), M.hole); h.rotation.x = PI / 2; h.position.set(sx * (IN - 0.5), -0.02, z - SZ); s.add(h); }));
      unit.add(s); return s;
    });
    const boards = [top, bottom, plinth];
    const panels = [...sides, ...boards, back, ...shelves];

    // ---- fittings (sizes read off p7, drawn full size: the cam bolt 118331 measures 43 mm there, as on RAST's p8) ----
    // cam bolts 118331: the RAST part (kit10), 4 per side: 2 into the top's ends, 2 into the bottom shelf's (manual 2, p8).
    // The flange sits on the side's inner face, the head 2.8 cm out in the board's end bore. Their z is an estimate
    const CAM = { headR: 0.31, headH: 0.48, shankR: 0.19, barrelR: 0.365, flangeR: 0.4, barrel: [0.32, 2.52], flange: [2.52, 2.8] };
    const CAM_ZS = [D / 2 - 5, -D / 2 + 6], CAM_YS = [TOP_Y + T / 2, PL + T / 2];
    const camBolts = sides.map((g) => { const sx = g.userData.sx;
      return CAM_YS.flatMap((y) => CAM_ZS.map((z) => { const b = K.camBolt(3.38, 0.14, CAM); b.userData.drawn = { headD: 0.62, src: "p7" };
        return K.placedFitting(b, g, [-sx * (T / 2 + 2.8), y, z], [0, 0, sx * PI / 2], [-sx * 3, 0, 0]); })); });
    // cam locks 119081 (p7: about 16 mm across): in the top's and the bottom shelf's underside over each bolt head
    // (manual 4 and 6 push them into the faces that look into the bays, p9-10), turned with the flat blade
    const cams = sides.map((g) => { const sx = g.userData.sx;
      return [top, bottom].flatMap((b) => CAM_ZS.map((z) => K.placedFitting(K.camLock(0.8), b, [sx * (IN - 2.95), 0, z - homes.get(b).p[2]], [PI, 0, 0], [0, -2, 0]))); });
    // dowels 101351 (p7: about 37 mm by 8 mm), 2 in each end of the 3 boards (manual 1, p8): 2.5 cm into the board,
    // 1.2 into the side, so they stop inside its 1.6 cm. Their z (and the plinth's heights) are estimates
    const DL = 3.7, DR = 0.4, DX = IN - (DL / 2 - 1.2), DOW_Z = [D / 2 - 3, -D / 2 + 3.5];
    const dowelAt = (b, sx, p) => K.placedFitting(K.woodDowel(DL, DR), b, [sx * DX, ...p], [0, 0, PI / 2], [sx * 3, 0, 0]);
    const dowels = [
      ...[-1, 1].flatMap((sx) => DOW_Z.map((z) => dowelAt(top, sx, [T / 2, z]))),
      ...[-1, 1].flatMap((sx) => DOW_Z.map((z) => dowelAt(bottom, sx, [T / 2, z - BZ]))),
      ...[-1, 1].flatMap((sx) => [3, PL - 3].map((y) => dowelAt(plinth, sx, [y, 0]))),
    ];
    // plugs 151706 then pins 151705 (manual 7, p11; same parts as RAST): through the back into the bottom shelf's rear
    // edge, pushed in from outside. Plug: 10 mm flange, 24.6 mm long (p7). Pin: a 13.5 mm cap on a 4 mm shank, 26 mm
    // long (p7): K.plug with its own cap size (`cap`, r18)
    const PLUG_X = [-9.5, 9.5]; // read off p11's main drawing (about a quarter in from each side): an estimate
    const plugs = PLUG_X.map((x) => K.placedFitting(K.plug(2.15, 0.3), back, [x, T / 2, -BACK_T / 2 - 0.28], [-PI / 2, 0, 0], [0, 0, -3]));
    const pinModel = () => K.plug(2.4, 0.2, M.plastic, { cap: 0.67, capDepth: 0.12 });
    const pins = PLUG_X.map((x) => K.placedFitting(pinModel(), back, [x, T / 2, -BACK_T / 2 - 0.28 - 0.13], [-PI / 2, 0, 0], [0, 0, -3]));
    // shelf supports 131372 (manual 12, p14; p7 draws a peg into the side, a body the shelf rests on and a post that goes
    // up into the shelf's underside, about 7 mm thick). No engine model: a plug-like fitting with the peg along its -y
    // into the side, the body standing 1 cm out of the face and the post up (world up is local x times sx here)
    const supportModel = (sx) => {
      const g = new THREE.Group();
      g.add(K.withEdges(new THREE.CylinderGeometry(0.25, 0.22, 0.8, 10).translate(0, -0.4, 0), M.plastic, 60));
      g.add(K.withEdges(new THREE.BoxGeometry(1.0, 1.0, 1.0).translate(0, 0.5, 0), M.plastic, 30));
      g.add(K.withEdges(new THREE.CylinderGeometry(0.33, 0.33, 0.6, 14).rotateZ(PI / 2).translate(sx * 0.8, 0.5, 0), M.plastic, 60));
      g.userData.fitting = "plug"; g.userData.r = 0.25; return g;
    };
    const supports = SH.map((y) => sides.flatMap((g) => { const sx = g.userData.sx;
      return ROW_Z.map((z) => K.placedFitting(supportModel(sx), g, [-sx * (T / 2), y - 0.5, z], [0, 0, sx * PI / 2], [-sx * 3, 0, 0])); }));

    // wall kit (manual 9-11, p12-13). Brackets 106989: the RAST part (kit10, sizes from its p8): a 7.2 cm arm with a long
    // slot under the top, a 3.1 cm leg with a short slot against the wall. In root at the wall plane (z = -D/2): they
    // stay on the wall while the bookcase is moved away (manual 9)
    const PLATE = 7.2, TAB = 3.1, BR_W = 1.3;
    const brackets = [-1, 1].map((sx) => {
      const g = new THREE.Group();
      const plate = K.block(BR_W, 0.3, PLATE, M.steel); plate.position.set(0, -0.3, PLATE / 2); g.add(plate);
      const slotL = K.plain(new THREE.PlaneGeometry(0.45, 5), M.hole); slotL.rotation.x = PI / 2; slotL.position.set(0, -0.31, 3.3); g.add(slotL);
      const slotT = K.plain(new THREE.PlaneGeometry(0.45, 5), M.hole); slotT.rotation.x = -PI / 2; slotT.position.set(0, 0.01, 3.3); g.add(slotT);
      const leg = K.block(BR_W, TAB, 0.3, M.steel); leg.position.set(0, -0.3 - TAB, 0); g.add(leg);
      const slotS = K.plain(new THREE.PlaneGeometry(0.45, 1.4), M.hole); slotS.position.set(0, -0.3 - TAB / 2, 0.31); g.add(slotS);
      g.userData.rest = [sx * BX, TOP_Y, -D / 2]; g.userData.home = g.userData.rest; g.userData.out = [0, 0, 6];
      K.wallMount(g); // a fitting the audit knows hangs on the undrawn wall (r18)
      g.position.fromArray(g.userData.rest); root.add(g); return g;
    });
    // washers 100823 (p7, 16 mm across; the RAST part): under each pan head, so the screw's home is 0.1 off the steel
    const washers = [];
    const washer = (s) => { const w = K.plain(new THREE.CylinderGeometry(0.8, 0.8, 0.1, 20).translate(0, -0.05, 0), M.steel); s.add(w); washers.push(w); return s; };
    // screws 109041 (p7: 14.5 mm, a pan head about 8.7 mm across), up through the arm's slot into the top (manual 11, p13)
    const topScrews = brackets.map((b) => washer(K.placedScrew(top, 1.1, 0.17, [b.userData.rest[0], -0.4, -D / 2 + 3.5], [PI, 0, 0], [0, -3, 0], "cross", { head: "pan", headR: 0.435, drawn: { headD: 0.87, src: "p7" } })));
    // wall screws: not in the box (p2: choose them for the wall). p12's inset draws one dashed through the leg's slot, with
    // a washer; its 4 cm length is our estimate. In root, held by the undrawn wall (KALLAX's pattern)
    const wallScrews = brackets.map((b) => { const s = washer(K.screw(4, 0.2, "cross", { head: "pan" })); root.add(s);
      s.userData.home = [b.userData.rest[0], TOP_Y - 0.3 - TAB / 2, -D / 2 + 0.3 + 0.1]; s.userData.rot = [PI / 2, 0, 0]; s.userData.out = [0, 0, 4];
      s.userData.wall = true; s.userData.wallGap = 0.4; return s; });
    const fittings = [...camBolts.flat(), ...cams.flat(), ...dowels, ...plugs, ...pins, ...supports.flat(), ...topScrews, ...wallScrews];

    // ---- poses ----
    // manual 3-6 (p9-10): lying on its right side, the top towards +x, the front towards the camera
    const qS = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, -PI / 2));
    const lieS = () => { unit.quaternion.copy(qS); unit.position.set(-H / 2, W / 2, 0); };
    // manual 7 (p11): rolled onto its front (a quarter turn about world x), the back up, the bottom end at -x
    const qF = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), PI / 2).multiply(qS);
    const lieF = () => { unit.quaternion.copy(qF); unit.position.set(-H / 2, D / 2, 0); };
    // stood up on its bottom end, front towards +x, then turned on the floor to face the front (2 axis turns, v125)
    const qUp = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), PI / 2).multiply(qF), qI = new THREE.Quaternion();
    const all = [...panels];
    function reset() {
      K.unLay();
      unit.position.set(0, 0, 0); unit.rotation.set(0, 0, 0);
      all.forEach((o) => { const h = homes.get(o); unit.add(o); o.visible = true; o.scale.set(1, 1, 1); o.position.set(...h.p); o.rotation.set(...h.r); });
      brackets.forEach((b) => { root.add(b); b.visible = false; b.rotation.set(0, 0, 0); b.scale.set(1, 1, 1); b.position.fromArray(b.userData.rest); b.userData.home = b.userData.rest; });
      K.seatScrews(fittings);
      washers.forEach((w) => (w.visible = true));
      [...topScrews, ...wallScrews].forEach((s) => (s.visible = false));
    }
    // the finished bookcase is fixed to the wall: brackets and their 2 screws into the top; no wall drawn, so the wall
    // screws stay out (RAST's rule)
    function final() { [...brackets, ...topScrews].forEach((o) => (o.visible = true)); }

    // ---- where parts wait on the floor ----
    // the 3 boards in a row in front (manual 1 lays them flat), 52 cm apart so a fingertip at one board's end clears the
    // next; the second side on the back panel in a pile on the left (the side used first); the 2 shelves side by side on
    // the right, both in sight; all clear of the work and of the wall behind
    // the side and the back are laid from their bottom end (their origin) towards +z, so the pile's origin sits back
    const PILE = [-100, -53], BOARD_Z = 38, SHELF_AT = [[86, -17], [86, 12]];
    const sideLie = new THREE.Euler().setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 0, 1), new THREE.Vector3(1, 0, 0)));
    const lieOf = (o) => (o === sides[0] ? [sideLie.x, sideLie.y, sideLie.z] : [PI / 2, 0, 0]);
    // K.layOut stacks by the panels' own meshes (r18): the back's seated plugs and pins don't lift the pile
    const pileWaits = (list) => K.layOut(root, list, { at: PILE, stack: true, lie: lieOf });
    const shelvesWait = () => shelves.forEach((s, i) => K.layOut(root, [s], { at: SHELF_AT[i], lie: [0, 0, 0] }));
    const BOARD_DX = 52, BOARD_X = [-BOARD_DX, 0, BOARD_DX];
    const boardsWait = (list = boards) => list.forEach((b) => K.layOut(root, [b], { at: [BOARD_X[boards.indexOf(b)], BOARD_Z], lie: b === plinth ? [-PI / 2, 0, 0] : "up" }));
    /** The laid board nearest root x (its dowel ends are 18 cm either side of it). */
    const boardX = (x) => BOARD_X[Math.max(0, Math.min(2, Math.round((x - BOARD_X[0]) / BOARD_DX)))];
    const hide = (l) => l.forEach((o) => (o.visible = false));
    const show = (l) => l.forEach((o) => (o.visible = true));
    /**
     * Carries a part laid on the floor this step to `off` (its parent's frame) from its home, over its place, then slides
     * it home along `off`: onto the dowels and cam bolts along their axis (manual 3 and 5).
     */
    const carryOn = (tl, part, at, off, { flat = false } = {}) => {
      const h = homes.get(part).p, s = { x: h[0] + off[0], y: h[1] + off[1], z: h[2] + off[2] };
      // up off the floor (`rise`), across to over its seat already turned (42 cm up: over the 37 cm boards standing on the
      // side), then straight down (`land`): turned near the work, a board's edge swept through the board already on
      const end = K.fromFloor(tl, part, at, { durations: [0.7, 0.8], lift: [10, 0], flat, rise: 45, land: { above: 42, duration: 0.5 }, pose: (o) => o.position.set(s.x, s.y, s.z) });
      tl.fromTo(part.position, s, { x: h[0], y: h[1], z: h[2], duration: 0.5, ease: "power2.out", immediateRender: false }, end);
      return end + 0.5;
    };
    /** Turns cam locks with the flat blade, the camera on each pair (by board) from `yaw`. Returns the end time. */
    const lockPairs = (tl, list, at, yawOf, up = 1) => {
      [top, bottom].forEach((b) => {
        const pair = list.filter((c) => c.parent === b); if (!pair.length) return;
        K.follow(tl, at, () => { const p = pair.map((c) => K.rootPoint(b, c.userData.home)); return [0, 1, 2].map((k) => (p[0][k] + p[1][k]) / 2); }, 1.6, { yaw: yawOf(b), up });
        K.lockCams(tl, pair, at, 0.6, "flat");
        at += 2 * 0.6 + 0.9;
      });
      return at;
    };
    // the lying frame's views: with the boards in front (step 3), and with the pile on the left (step 4)
    const SV2 = [0, 14, 12], SV3 = [-40, 14, 0];

    const steps = [
      () => {
        // parts (p7 and the panels): the first side lies where manual 3 builds on it, the boards in a row in front, the
        // second side, the back and the shelves piled on the left, the fittings in rows in front
        lieS(); hide([...boards, back, ...shelves, sides[0]]);
        boardsWait(); pileWaits([back, sides[0]]); shelvesWait();
        const g = (list, html, lie, gap, per) => ({ list, html, lie, gap, per });
        const tags = K.bagGrid(root, [
          g(camBolts.flat(), "8x<small>118331</small>"), g(dowels, "12x<small>101351</small>", "side", 1.6, 6), g(pins, "2x<small>151705</small>", [PI / 2, 0, 0], 3),
          g(plugs, "2x<small>151706</small>", [PI / 2, 0, 0], 3), g(cams.flat(), "8x<small>119081</small>", "up", 2.2), g(supports.flat(), "8x<small>131372</small>", "up", 2),
          g(topScrews, "2x<small>109041</small>", "side", 2), g(washers, "4x<small>100823</small>", "up", 2.2), g(brackets, "2x<small>106989</small>", "up", 3),
        ], { at: [0, 82], cols: 3, dx: 50, dz: 28 }); // RAST's spacing: each tag beside its own group
        K.holesUp(brackets); K.restOnFloor(...brackets);
        const hw = [...camBolts.flat(), ...dowels, ...pins, ...plugs, ...cams.flat(), ...supports.flat(), ...topScrews, ...washers, ...brackets];
        K.dropIn([sides[1], ...boards, shelves[1], shelves[0], back, sides[0], ...hw], { lift: 16, gap: 0.02, duration: 0.9 });
        K.setLabels([{ html: "2x side", on: sides[1] }, { html: "1x top", on: top }, { html: "1x bottom", on: bottom }, { html: "1x plinth", on: plinth },
          { html: "1x back", on: back, side: "below" }, { html: "2x shelf", on: shelves[1] }, ...tags]);
        K.camTo([-15, 4, 45], 0.45, { up: 2.2, yaw: K.yawToward([0, 0, 1]) });
      },
      ({ st }) => {
        // manual 1-2 (p8): dowels into the boards' ends by hand, then cam bolts into both sides' inner faces (Phillips)
        lieS(); hide([...boards, back, ...shelves, sides[0]]);
        boardsWait(); pileWaits([back, sides[0]]); shelvesWait();
        const done = st.tasks[1], a = nextIndex(done);
        hide(fittings.filter((f) => !dowels.includes(f) && !camBolts.flat().includes(f)));
        dowels.forEach((d) => (d.visible = !!done[0]));
        camBolts.flat().forEach((b) => (b.visible = !!done[1]));
        // while the dowels go in, the cam bolts wait on the floor between the side and the boards
        if (a === 0) K.layOut(root, camBolts.flat(), { at: [-6, 19], dx: 1.8, lie: "side" });
        const OV = [-14, 4, 20];
        K.tasks([[0, T + 0.1, BOARD_Z], [0, T + 0.1, 0]], done, a, 8);
        K.camTo(OV, 0.5);
        if (a < 0) return;
        const tl = K.tl({ repeat: -1, repeatDelay: 1, delay: 0.3 });
        if (a === 0) {
          // one end of one board at a time; the far (-x) ends face away from the default view
          K.driveFollow(tl, dowels, { tool: null, gap: 0.4, zoom: 1.8, overview: [OV, 0.5],
            group: (d) => boards.indexOf(d.parent) + ":" + Math.sign(d.userData.home[0]), yaw: (c) => K.yawToward([Math.sign(c[0] - boardX(c[0])) * 0.8, 0, 1]) });
          K.setLabels([{ html: "12x<small>101351</small>", at: [0, 1, BOARD_Z + 18] }]);
          return;
        }
        // the 4 bolts at each end of each side, the side lying on the pile second
        K.driveFollow(tl, [...camBolts[1], ...camBolts[0]], { tool: "phillips", gap: 0.45, zoom: 1.6, overview: [OV, 0.5],
          group: (b) => (camBolts[0].includes(b) ? "L" : "R") + (b.userData.home[1] > H / 2 ? "t" : "b") });
        K.setLabels([{ html: "8x<small>118331</small>", at: [0, T + 0.5, -10] }]);
      },
      () => {
        // manual 3-4 (p9): the bottom shelf, the plinth and the top pushed onto the lying side, onto their dowels and the
        // cam bolts (straight down along them), then 4 cam locks turned with the flat blade
        lieS(); hide([back, ...shelves, sides[0]]);
        boardsWait(); pileWaits([back, sides[0]]); shelvesWait();
        hide(fittings.filter((f) => !dowels.includes(f) && !camBolts.flat().includes(f)));
        const tl = K.tl({ repeat: -1, repeatDelay: 1.2, delay: 0.3 });
        // unit -x is world up in this pose: each board starts 4.5 cm above its seat, clear of the bolt heads (3.3 cm)
        K.follow(tl, 0.62, SV2, 0.52, { yaw: 0 });
        let at = 0.7;
        [bottom, plinth, top].forEach((b) => { at = carryOn(tl, b, at, [-4.5, 0, 0]) + 0.15; });
        // the cams that grip the bolts in the lying side: the bottom shelf's from the open bottom end, the top's through
        // the open front
        const camsAt = at + 0.3;
        lockPairs(tl, cams[1], camsAt, (b) => K.yawToward(b === bottom ? [-1, 0, 0.35] : [-0.6, 0, 1]));
        K.setLabels([{ html: "4x<small>119081</small>", on: bottom, after: [tl, camsAt] }]); // on a board: on a cam it covered the blade
        K.camTo(SV2, 0.52);
      },
      () => {
        // manual 5-6 (p10): the second side lowered on along the dowels and bolts, then the other 4 cam locks
        lieS(); hide([back, ...shelves]);
        pileWaits([back, sides[0]]); shelvesWait();
        hide(fittings.filter((f) => !dowels.includes(f) && !camBolts.flat().includes(f) && !cams[1].includes(f)));
        const tl = K.tl({ repeat: -1, repeatDelay: 1.2, delay: 0.3 });
        K.follow(tl, 0.62, SV3, 0.45, { yaw: 0 });
        // its inner face (bolts up on the pile) turns over to face down onto the boards: rolled about its length, kept level
        const on = carryOn(tl, sides[0], 0.7, [-4.5, 0, 0], { flat: true });
        // these cams sit just under the upper side: seen from low, through the open front and the open bottom end
        lockPairs(tl, cams[0], on + 0.3, (b) => K.yawToward(b === bottom ? [-1, 0, 0.35] : [-0.3, 0, 1]), 0.12);
        K.setLabels([{ html: "4x<small>119081</small>", on: bottom, after: [tl, on + 0.3] }]);
        K.camTo(SV3, 0.45);
      },
      () => {
        // manual 7 (p11): onto its front, the back slid into the grooves from the bottom end, 2 plugs, then 2 pins
        hide(shelves); pileWaits([back]); shelvesWait();
        hide([...supports.flat(), ...topScrews, ...wallScrews, ...plugs, ...pins]);
        const tl = K.tl({ repeat: -1, repeatDelay: 1.2, delay: 0.3 });
        lieS();
        const rolled = K.turnOver(tl, unit, qS, qF, { at: 0, duration: 1.4, end: [-H / 2, 0] });
        // the back's seat and its slide start in root space, worked out with the unit on its front; the back stays in
        // root through the step (it rides no turn here), and reset() hands it back
        lieF(); root.updateMatrixWorld(true);
        const seat = new THREE.Object3D(); unit.add(seat); seat.position.fromArray(homes.get(back).p); seat.updateMatrixWorld(true);
        const sp = new THREE.Vector3(), sq = new THREE.Quaternion(); new THREE.Matrix4().copy(root.matrixWorld).invert().multiply(seat.matrixWorld).decompose(sp, sq, new THREE.Vector3());
        unit.remove(seat);
        // out past the bottom end along the grooves (unit +y is world +x here): its whole length (BH from PL) clear of the
        // sides' bottom end before it slides in
        const slide = BH + PL + 3;
        const start = { x: sp.x - slide, y: sp.y, z: sp.z };
        // up off the pile, then in line with the grooves 25 cm out, so it comes up to them along their length
        const carried = K.fromFloor(tl, back, rolled + 0.1, { inRoot: true, rise: 12, via: [{ p: [start.x - 25, start.y, start.z], q: sq.toArray() }], durations: [0.3, 0.6, 0.4],
          pose: (o) => { o.quaternion.copy(sq); o.position.set(start.x, start.y, start.z); } });
        tl.fromTo(back.position, start, { x: sp.x, duration: 1.4, ease: "power2.out", immediateRender: false }, carried);
        lieS(); // the step opens on the side the last step left it on
        const OVF = [-40, 18, 0];
        const plugsIn = K.driveFollow(tl, plugs, { at: carried + 1.6, tool: null, gap: 0.4, zoom: 1.8, overview: [OVF, 0.45], group: () => "row" });
        K.driveFollow(tl, pins, { at: plugsIn + 0.3, tool: null, gap: 0.4, zoom: 1.8, group: () => "row" });
        K.setLabels([{ html: "2 plugs + 2 pins", at: [-H / 2 + PL + 6, D + 0.5, 0], after: [tl, carried + 1.4] }]);
        K.camTo(OVF, 0.45);
      },
      ({ st }) => {
        // manual 8-11 (p12-13), 2 tasks as KALLAX's wall step: (1) stood up against the wall, a line drawn through each
        // notch, moved away, the brackets screwed to the wall at the lines; (2) pushed back, each bracket screwed to the top
        hide(shelves); shelvesWait();
        hide([...supports.flat(), ...topScrews, ...wallScrews]);
        const done = st.tasks[5], a = nextIndex(done);
        // moved aside to the left (the pile there is used up) and forward, out of the camera's way to the wall
        const AWAY = { x: -75, z: 40 }, FRONT = K.yawToward([0, 0, 1]);
        const pts = brackets.map((b) => [b.userData.rest[0], TOP_Y, -D / 2]);
        // one ring per task: the left bracket's wall screw, then the right bracket's screw up into the top
        const rings = [[-BX, TOP_Y - 0.3 - TAB / 2, -D / 2 + 0.6], [BX, TOP_Y - 0.6, -D / 2 + 3.5]];
        const onWall = !!done[0], screwsIn = onWall && done[1];
        if (onWall) show([...brackets, ...wallScrews]);
        if (screwsIn) show(topScrews);
        // both overviews take in the shelves waiting on the right and the bookcase moved away to the left
        const OVW = [5, 55, 5], OV_AWAY = [-5, 55, 10];
        if (a < 0) { K.tasks(rings, done, a, 3, { face: [0, 0, 1] }); K.camTo(OVW, 0.42); return; }
        const tl = K.tl({ repeat: -1, repeatDelay: 1.2, delay: 0.3 });
        if (a === 0) {
          // p11's last arrow: stood up from its front, then turned on the floor to face the room (2 quarter turns)
          lieF();
          const up = K.turnChain(tl, unit, [qF, qUp, qI], { at: 0, duration: 1.2, gap: 0.15, ends: [null, [0, 0]] });
          lieF();
          K.follow(tl, up + 0.7, [0, TOP_Y - 4, -D / 2 + 6], 1.6, { yaw: FRONT, up: 0.1 });
          const marked = K.wallFix(tl, pts, { normal: [0, 0, 1], at: up + 0.8, drill: false, level: false, lean: -0.5 });
          // manual 9: moved away, each bracket held to the wall at its line and screwed on through the leg's slot with a
          // washer (the inset draws no tool: Phillips is our staging)
          const away = marked + 0.3;
          K.follow(tl, away, OV_AWAY, 0.42, { yaw: 0 });
          tl.fromTo(unit.position, { x: 0, z: 0 }, { x: AWAY.x, z: AWAY.z, duration: 1.2, ease: "power2.inOut", immediateRender: false }, away);
          const pushAt = away + 1.4;
          K.follow(tl, pushAt, [0, TOP_Y - 2, -D / 2 + 2], 1.2, { yaw: FRONT });
          K.driveIn(tl, brackets, pushAt, 0.5, null);
          const on = pushAt + 2 * 0.5 + 0.4;
          K.driveFollow(tl, wallScrews, { at: on + 0.2, tool: "phillips", zoom: 2.2, yaw: FRONT });
          K.tasks(rings, done, a, 3, { face: [0, 0, 1], after: [tl, pushAt] });
          K.setLabels([{ html: "2x line", at: [0, TOP_Y - 3, -D / 2], after: [tl, marked - 0.5], until: [tl, away] },
            { html: "2x<small>106989</small>", on: brackets[1], after: [tl, on] }]);
          K.camTo(OVW, 0.42);
          return;
        }
        // manual 10-11: pushed back from where task 1 left it (across, then straight back so the arms go through the
        // notches under the top), then a screw and a washer up through each arm's slot, seen from below the top
        show([...brackets, ...wallScrews]);
        unit.position.set(AWAY.x, 0, AWAY.z);
        K.follow(tl, 0.62, OV_AWAY, 0.42, { yaw: 0 });
        tl.fromTo(unit.position, { x: AWAY.x }, { x: 0, duration: 1.0, ease: "power2.inOut", immediateRender: false }, 0.7)
          .fromTo(unit.position, { z: AWAY.z }, { z: 0, duration: 1.0, ease: "power2.out", immediateRender: false }, 1.75);
        const back2 = 2.8;
        K.driveFollow(tl, topScrews, { at: back2 + 0.8, tool: "phillips", zoom: 2.2, up: -0.3, yaw: FRONT });
        K.tasks(rings, done, a, 3, { face: [0, 0, 1], after: [tl, back2] });
        K.setLabels([{ html: "2x<small>109041</small>", on: topScrews[1], after: [tl, back2 + 0.8] }]);
        K.camTo(OV_AWAY, 0.42);
      },
      ({ st }) => {
        // manual 12-13 (p14): 4 supports per shelf pushed in by hand, then each shelf laid on them
        show([...brackets, ...wallScrews, ...topScrews]);
        const done = st.tasks[6], a = nextIndex(done);
        supports.flat().forEach((s) => (s.visible = !!done[0]));
        const shelfIn = done[1] && done[0];
        if (!shelfIn) { hide(shelves); shelvesWait(); }
        // ring 1 on the front edge of the right side by the lower front support (seen from the front; on the support's own
        // spot it lay inside the side's shadow face); ring 2 on the lower shelf's front, once it is in
        const rings = [[IN - 1.2, SH[0] - 0.5, D / 2 - 0.5], [0, SH[0] + T + 0.1, SZ + 6]];
        const OV = [20, 55, 0];
        K.camTo(OV, 0.55);
        if (a < 0) { K.tasks(rings, done, a, 5); return; }
        const tl = K.tl({ repeat: -1, repeatDelay: 1.2, delay: 0.3 });
        if (a === 0) {
          // each side's pair per shelf, seen from across the bookcase so the face they go into looks at the camera
          const supEnd = K.driveFollow(tl, supports.flat(), { tool: null, gap: 0.4, zoom: 1.8, overview: [OV, 0.62],
            group: (s) => Math.sign(s.parent.userData.sx) + ":" + Math.round(s.userData.home[1]), yaw: (c) => K.yawToward([-Math.sign(c[0]) * 0.6, 0, 1]) });
          K.tasks(rings, done, a, 5, { face: [0, 0, 1] });
          // by the upper front right support, once the camera is back on the overview: on a support it covered the hand,
          // and on the side it pointed off screen
          K.setLabels([{ html: "8x<small>131372</small>", at: [IN - 1, SH[1] + 3, D / 2], after: [tl, supEnd] }]);
          return;
        }
        // the shelves from the pile (top one first: the lower shelf), up to the front, in over the supports, then down
        // onto their pegs
        show(supports.flat());
        let at = 0.7;
        K.follow(tl, 0.62, [30, 40, 20], 0.5, { yaw: 0 });
        let first = 0;
        [shelves[0], shelves[1]].forEach((s, i) => {
          const h = homes.get(s).p, over = { x: h[0], y: h[1] + 2, z: h[2] };
          // up, forward clear of the bookcase's front, across, then in: straight across, the far shelf cut through the side
          const end = K.fromFloor(tl, s, at, { durations: [0.7, 0.5, 0.7, 0.7], rise: h[1] + 2, via: [{ p: [SHELF_AT[i][0], h[1] + 2, D / 2 + 24] }, { p: [0, h[1] + 2, D / 2 + 24] }], pose: (o) => o.position.set(over.x, over.y, over.z) });
          tl.fromTo(s.position, over, { y: h[1], duration: 0.4, ease: "power2.out", immediateRender: false }, end);
          if (!i) first = end + 0.4;
          at = end + 0.6;
        });
        K.tasks(rings, done, a, 5, { face: [0, 0, 1], after: [tl, first] });
        K.setLabels([{ html: "2x shelf", on: shelves[1], after: [tl, at - 0.5] }]);
      },
    ];
    return {
      root, spot: [0, 0.8, 0], view: 120, mat, reset, final, steps, decor: [],
      // the manual's order: the first side, the 3 boards, the second side, the back, the shelves, the wall kit
      pieces: () => [sides[1], bottom, plinth, top, sides[0], [back, [0, 0, -1]], ...shelves.map((s) => [s, [0, 0, 1], 0]), ...brackets], center: [0, H / 2, 0], explode: 18, demoSpin: 0.25,
      // same order as PRODUCTS.billy40.box
      boxParts: [sides, [top], [bottom], [plinth], [back], shelves, camBolts.flat(), dowels, pins, plugs, cams.flat(), supports.flat(), topScrews, washers, brackets],
      closeShot: [0, H / 2, 0, 0.9], badgeAt: [0, H + 10, 0], demoShadow: null,
    };
  }
  PRODUCTS.billy40.build = buildBilly40;
