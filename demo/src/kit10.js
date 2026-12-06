  // =====================================================================
  // Product build, batch 10: RAST chest of 3 drawers. Same contract as the other builds (see above buildLack).
  // Local origin: floor, centre of the chest, front facing +z. Built upright; steps lay parts flat like the manual.
  // =====================================================================
  function buildRast(K) {
    const { THREE, M, PI } = K;
    const mat = K.woodMat(PRODUCTS.rast.finishes[0]);
    const W = 60, D = 35, H = 59, T = 1.8, RAIL = 6;
    const SLOT = (H - T - RAIL) / 3;
    const root = new THREE.Group();
    const chest = new THREE.Group(); root.add(chest);
    const set = (o, x, y, z) => { o.position.set(x, y, z); o.userData.home = o.position.clone(); return o; };
    // r9 fitting sizes: bags 1-4 on pages 7-8 are drawn full size (the Allen key 100092 measures 4 mm across, the wall
    // plug 8 mm like the 8 mm drill on p6 and p19). The runner page p9 is not (its runner is drawn 8 cm long).
    // Screw r is set from the drawn thread (core about 0.4 x its width); the heads are set by K.screw headR from the
    // drawn diameters (r9 merge), with userData.drawn for the dev audit

    // sides carry their runners, so laying a side flat takes its runners with it
    const LUG = 0.9;
    const sides = [-1, 1].map((s) => {
      const g = set(new THREE.Group(), s * (W / 2 - T / 2), 0, 0);
      g.add(K.block(T, H, D, mat));
      g.userData.runners = [0, 1, 2].map((i) => {
        // manual 1: plastic runner 10118286, flange and 4 lugs; the 2 inner lugs take the screws (at z +-10). r9 merge: lugs
        // LUG deep, so the drawn 15 mm screw 146113 goes 0.6 into the side (K.runner lugDepth; the runner page p9 is not to scale)
        const r = set(K.runner(D - 6, -s, [-(D - 6) / 2 + 2, -10, 10, (D - 6) / 2 - 2], { lugDepth: LUG }), -s * (T / 2), RAIL + i * SLOT + 7.5, -1);
        g.add(r); return r;
      });
      chest.add(g); return g;
    });
    const top = set(K.block(W - 2 * T, T, D, mat), 0, H - T, 0); chest.add(top);
    const rails = [D / 2 - T / 2 - 0.4, -D / 2 + 1.2 + T / 2].map((z) => { const r = set(K.block(W - 2 * T, RAIL, T, mat), 0, 0, z); chest.add(r); return r; });
    // 0.45 short of the top: the wall brackets' plates pass over it under the top (manual 3). Its 2 top corners are cut
    // off on a slant (manual 7-8, about 12 x 10 cm): the brackets' legs hang behind those openings, so the screwdriver
    // reaches the wall screws from inside the chest (manual 14)
    const BACK_W = W - 2 * T + 1, BACK_H = H - T - 0.45, CUT_X = 12, CUT_Y = 10;
    const backShape = new THREE.Shape([[-BACK_W / 2, 0], [BACK_W / 2, 0], [BACK_W / 2, BACK_H - CUT_Y], [BACK_W / 2 - CUT_X, BACK_H],
      [-BACK_W / 2 + CUT_X, BACK_H], [-BACK_W / 2, BACK_H - CUT_Y]].map(([x, y]) => new THREE.Vector2(x, y)));
    const backGeo = new THREE.ExtrudeGeometry(backShape, { depth: 0.4, bevelEnabled: false }).translate(0, 0, -0.2);
    const back = set(K.withEdges(K.worldUVs(backGeo), M.shade), 0, 0, -D / 2 + 0.8); chest.add(back);
    // the line manual 7-10 draw down the middle of the back's outer face, from the top edge to the bottom (r10). Its 0.08
    // width is a drawing line, not a part dimension: the manual gives none
    { const line = K.plain(new THREE.PlaneGeometry(0.08, BACK_H), M.hole); line.rotation.y = PI; line.position.set(0, BACK_H / 2, -0.21); back.add(line); }
    // glide 153548 (manual 10): a bar along the side's bottom edge with 2 pegs pushed up into 2 holes by hand.
    // A fitting like a plug, upside down (body along its -y = up into the side): the engine drills a hole per peg (`bores`, v121)
    const glides = [-1, 1].flatMap((sx) => [-1, 1].map((sz) => {
      const g = new THREE.Group();
      // r9, p7: the bar about 6 cm long (7 before), its 2 pegs about 4 mm thick and 0.41 of its length apart (4 cm before)
      g.add(K.block(T + 0.4, 0.5, 6, M.plastic)); // a little wider than the side, so it shows once pressed home
      [-1.25, 1.25].forEach((z) => { const peg = K.plain(new THREE.CylinderGeometry(0.2, 0.2, 1.2, 10).translate(0, -0.6, 0), M.plastic); peg.position.z = z; g.add(peg); });
      g.userData.fitting = "plug"; g.userData.r = 0.2; g.userData.bores = [[0, 0, -1.25], [0, 0, 1.25]];
      return K.placedFitting(g, chest, [sx * (W / 2 - T / 2), 0.5, sz * (D / 2 - 5)], [PI, 0, 0], [0, -6, 0]);
    }));
    const hammer = K.hammer(0.8); hammer.visible = false; root.add(hammer); // manual 19: the drawer screws are knocked in
    // wall bracket 106989 (manual 3, 11, 14): the long arm with its long slot lies under the top's back edge (manual 3
    // screws it there through that slot), the short arm with a short slot hangs down behind the chest (manual 11 marks
    // the wall through it, manual 14 screws it to the wall). Children of the top (top space: y 0 is its underside).
    // Manual 11 slides it back to the wall. Manual 3 and 6-8 put each one near an end of the top, about 4.5 cm in from
    // the side, over the back's cut corner.
    // r9, p8 (full size): arms about 7.2 and 3.1 cm, about 1.3 cm wide. It was 3 cm wide, the arms the other way round
    // (5.5 cm under the top, a 7.5 cm leg hanging down)
    const WALL_GAP = 3, PLATE = 7.2, TAB = 3.1, BR_W = 1.3, BRACKET_X = W / 2 - T - 4.5;
    // `rest` is the screwed-on pose: userData.home is K.driveIn's target, set per step by pushBrackets
    const brackets = [-1, 1].map((s) => {
      const g = new THREE.Group(); g.userData.rest = [s * BRACKET_X, 0, -D / 2]; g.position.fromArray(g.userData.rest);
      const plate = K.block(BR_W, 0.3, PLATE, M.steel); plate.position.set(0, -0.3, PLATE / 2 - 0.3); g.add(plate);
      // the long slot the bracket screw slides along (manual 11): from 0.8 to 5.8 cm in, so the screw at 2 cm stays in it
      // once the bracket is slid WALL_GAP back
      const long = K.plain(new THREE.PlaneGeometry(0.45, 5), M.hole); long.rotation.x = PI / 2; long.position.set(0, -0.31, 3.3); g.add(long);
      const leg = K.block(BR_W, TAB, 0.3, M.steel); leg.position.set(0, -0.3 - TAB, -0.15); g.add(leg);
      [-0.32, 0.02].forEach((z) => { const slot = K.plain(new THREE.PlaneGeometry(0.45, 1.4), M.hole); slot.position.set(0, -0.3 - TAB / 2, z); if (z < 0) slot.rotation.y = PI; g.add(slot); });
      top.add(g); return g;
    });
    /**
     * Manual 3 and 11 move the brackets by hand: a fingertip pushes each one (K.driveIn, no tool) to `z` in the top's frame,
     * coming from `out` away. driveIn reads home and out from userData, so this sets them for the step; reset() puts each
     * bracket back at its rest pose.
     */
    const pushBrackets = (tl, z, out, at) => {
      brackets.forEach((b) => { b.userData.home = [b.userData.rest[0], b.userData.rest[1], z]; b.userData.out = out; });
      K.driveIn(tl, brackets, at, 0.45, null);
      return at + brackets.length * 0.45 + 0.35; // the last one is home and the fingertip has lifted off
    };

    // drawers: index 0 is the bottom slot; children keep a home so reset can rebuild them
    const FW = W - 2 * T - 0.6, FH = SLOT - 0.6, BW = W - 2 * T - 3.6, DD = D - T - 3;
    const drawers = [0, 1, 2].map((i) => {
      const g = set(new THREE.Group(), 0, RAIL + i * SLOT + 0.3, 0);
      const front = set(K.block(FW, FH, T, mat), 0, 0, D / 2 - T / 2);
      const sideL = set(K.block(1.4, FH - 3, DD, mat), -(BW / 2 - 0.7), 1, D / 2 - T - DD / 2);
      const sideR = set(K.block(1.4, FH - 3, DD, mat), BW / 2 - 0.7, 1, D / 2 - T - DD / 2);
      const bottom = set(K.block(BW - 2.8, 0.4, DD - 1.4, M.shade), 0, 2, D / 2 - T - DD / 2 + 0.7);
      const backP = set(K.block(BW - 2.8, FH - 5, 1.4, mat), 0, 2.4, D / 2 - T - DD + 0.7);
      // knob 10118587 (r9, p8 full size, and the cover): a 2.8 cm head on a 1.9 cm neck, about 2.5 cm deep (was a plain
      // 3 x 2.2 cylinder). Lathed along y from the front face, then turned to +z; corner points doubled for sharp edges
      const KNOB = [[0, 0], [0.95, 0], [0.95, 0], [0.95, 0.8], [0.95, 0.8], [1.4, 0.8], [1.4, 0.8], [1.4, 2.5], [1.4, 2.5], [0, 2.5]];
      const knob = set(K.withEdges(new THREE.LatheGeometry(KNOB.map(([r, y]) => new THREE.Vector2(r, y)), 32).rotateX(PI / 2), mat, 40), 0, FH / 2, D / 2);
      // r12: the bore in each side's front end that the cam bolt's barrel goes into (manual 16) comes from addHoles: the
      // bolt's head sits inside the side, so the engine casts back from its tip (`barrelR` 0.365, p8)
      g.userData.parts = { front, sideL, sideR, bottom, backP, knob };
      Object.values(g.userData.parts).forEach((p) => g.add(p));
      chest.add(g); return g;
    });

    // screws, as the manual (AA-2513017) draws them. Each rides on the group it is driven into, so it moves with it.
    // runner screws 146113: 2 per runner, from the runner's inner face into the side (shaft towards the side's outside)
    const runnerScrews = sides.map((g, i) => {
      const s = i ? 1 : -1;
      // r9: a pan head (p7), r 0.19 (thread about 4.8 mm). r9 merge: the drawn 15 mm shank (len 1.1) through the LUG-deep
      // lug, and the head 7.9 mm across (p7; it was 8.4)
      return g.userData.runners.map((r) => [-10, 10].map((dz) => K.placedScrew(g, 1.1, 0.19,
        [-s * (T / 2 + LUG), r.userData.home.y + 0.9, r.userData.home.z + dz], [0, 0, s * PI / 2], [-s * 3, 0, 0], "cross", { head: "pan", headR: 0.395, drawn: { headD: 0.79, src: "p7" } })));
    });
    // connector screws 100214: through each side's outer face, 2 into the top's end and 1 into each rail's end
    const connScrews = sides.map((g, i) => {
      // r9: 5.3 cm long (p7 draws 53 mm; it was 4.4), thread about 7 mm (r 0.28; was 0.32). r9 merge: the countersunk
      // head 8.7 mm across (p7), set by headR (2.4 r drew 13.4 mm)
      const s = i ? 1 : -1, at = (y, z) => K.placedScrew(g, 4.9, 0.28, [s * T / 2, y, z], [0, 0, -s * PI / 2], [s * 4, 0, 0], "hex", { headR: 0.435, drawn: { headD: 0.87, src: "p7" } });
      return [at(H - T / 2, D / 4), at(H - T / 2, -D / 4), ...rails.map((r) => at(RAIL / 2, r.userData.home.z))];
    });
    // per drawer: 4 cam bolts 118331 into the front's inner face, 4 drawer screws 110519 through the sides into the back's ends
    const camBolts = [], drawerScrews = [], knobScrews = [], stops = [];
    // the cam bolt's head and its cam lock: 2.95 cm back from the front's inner face (the bolt's flange sits on that face,
    // 2.8 under the head, whose middle is 0.15 further back; r10, p8 below)
    const CAM_Z = D / 2 - T - 2.95;
    drawers.forEach((d) => {
      const p = d.userData.parts, ys = [0.3, 0.7];
      // r9, cam bolt 118331 (p8, full size): 4.4 cm long, a small cross head (about 6 mm), a fluted barrel about 7 mm thick
      // from 0.9 to 3.3 cm down, a flange, then 0.8 cm of thread into the front. It was a plain 1.8 cm screw. r9 merge:
      // K.camBolt (its defaults are this bolt), head 6 mm across
      // r10, p8 measured at 254 dpi (10 px a mm): 42.8 mm overall; the head 6.2 mm across, about 5 mm drawn with its top
      // face (r10 merge: headH 0.48, the middle of the 4.5-5 mm the head stands once its drawn top face is taken off), a
      // 3.8 mm neck to 8.2 mm (shankR 0.19), the fluted barrel 7.3 mm across
      // to 30.2, the 8 mm flange to 33, then 9.4 mm of thread, 6.2 mm across its crest. Under the head: barrel 0.32-2.52,
      // flange 2.52-2.8, tip at 3.78 (len 3.38). It was a 2.4 cm barrel, the flange at 3.3 and 0.8 of thread
      const CAM = { headR: 0.31, headH: 0.48, shankR: 0.19, barrelR: 0.365, flangeR: 0.4, barrel: [0.32, 2.52], flange: [2.52, 2.8] };
      camBolts.push([-1, 1].flatMap((sx) => ys.map((f) => { const b = K.camBolt(3.38, 0.14, CAM); b.userData.drawn = { headD: 0.62, src: "p8" };
        return K.placedFitting(b, d, [sx * (BW / 2 - 0.7), 1 + (FH - 3) * f, CAM_Z + 0.15], [-PI / 2, 0, 0], [0, 0, -3]); })));
      // manual 19: 110519 are ribbed press-in screws with a domed head, knocked in with a hammer
      // r9: 4.4 cm under a 1.1 cm dome (p8 draws 45 mm overall, 12 mm head; it was 2.8 long)
      drawerScrews.push([-1, 1].flatMap((sx) => ys.map((f) => K.placedScrew(d, 4, 0.23,
        [sx * BW / 2, 2.4 + (FH - 5) * f, p.backP.userData.home.z], [0, 0, -sx * PI / 2], [sx * 3, 0, 0], "none"))));
      // manual 20: knob screw 109564 from inside the front into the knob (shaft +z)
      // r9: a pan head standing on the inner face (p8 and manual 20; the default cone was used), 3.2 cm shank (p8: 35 mm
      // overall), thread about 3.8 mm
      // r9 merge: head 7.8 mm across (p8)
      knobScrews.push(K.placedScrew(d, 2.8, 0.17, [0, FH / 2, D / 2 - T], [-PI / 2, 0, 0], [0, 0, -3], "cross", { head: "pan", headR: 0.39, drawn: { headD: 0.78, src: "p8" } }));
      // manual 22: 2 drawer stops 102323 into the back's inner face, the wide head standing proud of its top edge. Their
      // heads are slotted, turned with a flat blade (manual p23-24 insets, tools page p6; round 6)
      const backTop = 2.4 + FH - 5, backIn = p.backP.userData.home.z + 0.7;
      // r9: a flat disc head about 1.5 cm across on a short coarse shank about 0.8 long (p8; it was a 2.2 cm countersunk
      // cone on 1.4): K.screw's "barrel" head, standing on the face
      stops.push([-1, 1].map((sx) => K.placedScrew(d, 0.4, 0.34, [sx * (BW / 2 - 7), backTop - 0.5, backIn], [PI / 2, 0, 0], [0, 0, 3], "slot", { head: "barrel" })));
    });
    // washer 100823 (r9: 1.6 cm across, p8; was 1.2) under a pan head: the head stands on y 0, the washer just below it,
    // so each screw's home is 0.1 off the steel
    const washers = []; // r16: the box's washer row maps them (2 on the bracket screws, 2 on the wall screws)
    const washer = (s) => { const w = K.plain(new THREE.CylinderGeometry(0.8, 0.8, 0.1, 20).translate(0, -0.05, 0), M.steel); s.add(w); washers.push(w); return s; };
    // manual 3: 109049 with a washer, up through each plate's slot into the top (the top lies underside up there)
    // r9: pan heads (p8 and manual 3's inset; the default cone was used). 109049: 1.4 shank (17.7 mm overall), 109567: 3.1
    const bracketScrews = brackets.map((b) => washer(K.placedScrew(top, 1, 0.18, [b.userData.rest[0], -0.4, -D / 2 + 2], [PI, 0, 0], [0, -3, 0], "cross", { head: "pan" })));
    // manual 14: 109567 with a washer through the short arm's slot into the wall (shaft -z). The wall isn't drawn.
    const wallScrews = brackets.map((b) => { const s = washer(K.placedScrew(b, 2.7, 0.23, [0, -0.3 - TAB / 2, 0.1], [PI / 2, 0, 0], [0, 0, 4], "cross", { head: "pan" })); s.userData.wall = true; return s; });
    const screws = [...runnerScrews, ...connScrews, ...camBolts, ...drawerScrews, ...knobScrews, ...stops, ...bracketScrews, ...wallScrews].flat(2);
    // r15: the Allen key 100092 and the key extension 121030 that page 7 draws in bag 1, laid out in step 1 only (the
    // step stool's pair, kit8: the same parts). The key joins root through K.layOut and leaves with reset()'s K.unLay; the
    // extension waits hidden in root (so the build's shadow pass covers it) and K.unLay hides it again
    const layKey = K.allenKey(1, M.steel, false, { size: [5.8, 1.8, 0.23] });
    const extension = new THREE.Group(); extension.visible = false; root.add(extension);
    extension.add(K.withEdges(new THREE.BoxGeometry(8.6, 1.1, 1.3), M.nylon, 30));
    for (let k = 0; k < 6; k++) { const o = K.plain(new THREE.PlaneGeometry(0.9, 0.7), M.hole); o.rotation.x = -PI / 2; o.position.set((k - 2.5) * 1.2, 0.56, 0); extension.add(o); }
    // dowels 101345: 2 in each end of the top, 1 in each end of each rail (below its connector screw)
    // r9: 3.7 x 0.62 cm (p7, full size; was 3 x 0.8). Seated 2.55 into the top or rail and 1.15 into the 1.8 cm side, so
    // they stop inside it
    const DOWEL_L = 3.7, DOWEL_R = 0.31, DOWEL_X = W / 2 - T - (DOWEL_L / 2 - 1.15);
    const dowels = [-1, 1].flatMap((sx) => [
      ...[-12, 12].map((z) => K.placedFitting(K.woodDowel(DOWEL_L, DOWEL_R), top, [sx * DOWEL_X, T / 2, z], [0, 0, PI / 2], [sx * 3, 0, 0])),
      ...rails.map((r) => K.placedFitting(K.woodDowel(DOWEL_L, DOWEL_R), r, [sx * DOWEL_X, 1.4, 0], [0, 0, PI / 2], [sx * 3, 0, 0])),
    ]);
    // cam locks 106720: in each drawer side's OUTER face (manual 17 pushes them in from outside), over the head of its cam
    // bolt, turned to grip it
    // r9: 1 cm across (p8; was 1.4), over the longer cam bolt's head
    const cams = drawers.map((d) => [-1, 1].flatMap((sx) => [0.3, 0.7].map((f) => K.placedFitting(K.camLock(0.5), d,
      [sx * BW / 2, 1 + (FH - 3) * f, CAM_Z], [0, 0, -sx * PI / 2], [sx * 2, 0, 0]))));
    // plugs 151706 then pins 151705 (manual steps 8-9): a row of 4 across the hardboard back, pushed in from outside.
    // r10, read off manual 8 and 10 (fractions of the chest's outline, which an oblique view keeps): the row runs across
    // at 0.35 of the height up from the floor, about 20.5 cm (it was at mid-height, 28.6), the 4 at about 0.13, 0.40, 0.64
    // and 0.89 of the width: x ±22.5 and ±7.2 (they were ±19 and ±6.5). Nothing is drawn behind the back there: the
    // plug and its pin go through the back alone (what they hold stays an open question)
    // r12: the manual never says. Manual 7 (p14) draws the frame under the back with no part at the row, manual 8-9 (p14-15)
    // only the plug and the pin going in, manual 10 (p15) their flat heads; pages 7 and 16-24 don't show them again.
    // So the copy names no purpose
    const ROW = [-22.5, -7.2, 7.2, 22.5], ROW_Y = 20.5;
    // r9 (p7): plug flange about 1 cm and body 6 mm (r 0.3; was 0.35), pin cap about 8 mm and shank 4 mm (r 0.2; was a
    // 4 mm cap). Lengths kept: p7 draws both about 2.6 cm, and what they reach behind the back is an open question
    const plugs = ROW.map((x) => K.placedFitting(K.plug(1, 0.3), back, [x, ROW_Y, -0.45], [-PI / 2, 0, 0], [0, 0, -3]));
    const pins = ROW.map((x) => K.placedFitting(K.plug(1.2, 0.2, M.metal), back, [x, ROW_Y, -0.5], [-PI / 2, 0, 0], [0, 0, -3]));
    const fittings = [...dowels, ...cams.flat(), ...plugs, ...pins, ...glides];

    const frame = [...sides, top, ...rails];
    const all = [...frame, back, ...drawers];
    const kids = [...sides.flatMap((s) => s.userData.runners), ...drawers.flatMap((d) => Object.values(d.userData.parts))];
    const hide = (list) => list.forEach((o) => (o.visible = false));
    const show = (list) => list.forEach((o) => (o.visible = true));
    function reset() {
      K.unLay(); // step 1's bags and drawer kits back in place (r11)
      chest.position.set(0, 0, 0); chest.rotation.set(0, 0, 0);
      drawers.forEach((d) => chest.add(d)); // step 6 sets them on the floor in root
      [...all, ...kids].forEach((o) => { o.visible = true; o.rotation.set(0, 0, 0); o.scale.set(1, 1, 1); o.position.copy(o.userData.home); });
      brackets.forEach((b) => { b.rotation.set(0, 0, 0); b.scale.set(1, 1, 1); b.position.fromArray(b.userData.rest); });
      root.add(hammer); hammer.visible = false; // K.hammerIn moves it into a drawer
      K.seatScrews([...screws, ...fittings]);
      // the wall kit stays out of the demo and the first steps: shown from step 3 (brackets) and step 6 (wall screws)
      hide([...brackets, ...bracketScrews, ...wallScrews]);
    }
    /** Side lying inner face up: the left side turns +90° about z, the right one -90°. */
    const layFlat = (s, i, x, z) => { s.rotation.set(0, 0, i === 0 ? PI / 2 : -PI / 2); s.position.set(x, T / 2, z); };

    // the finished chest is fixed to the wall (manual 11-14): each bracket slid back along its slot, its 2 screws in
    function final() {
      brackets.forEach((b) => (b.position.z = b.userData.rest[2] - WALL_GAP));
      show([...brackets, ...bracketScrews]); // no wall drawn: the wall screws' shafts would float behind the chest (step 6 shows them)
    }
    // the drawers built in step 5 wait on the floor in a row beside the chest until step 6 slides them in (carry-over);
    // indexed by slot, the top drawer at the front of the row. In root, not the chest: reset() puts them back
    const ROWX = W / 2 + 48, ROWZ = [-40, 0, 40];
    const toRow = (d, slot) => { root.add(d); d.position.set(ROWX, 0, ROWZ[slot]); };
    /** A drawer kit's 5 panels, bottom first (the pile order). */
    const kitOf = (d) => { const p = d.userData.parts; return [p.bottom, p.front, p.backP, p.sideL, p.sideR]; };
    // each flat on its broad face: the sides are thin along x, the front and back along z, the bottom along y
    const FLAT = (o) => (drawers.some((d) => d.userData.parts.sideL === o || d.userData.parts.sideR === o) ? [0, 0, PI / 2] : drawers.some((d) => d.userData.parts.front === o || d.userData.parts.backP === o) ? [PI / 2, 0, 0] : [0, 0, 0]);
    /**
     * r13 (decision 2): parts waiting for a later step lie on the floor instead of hiding, in root (reset()'s K.unLay
     * hands them back), each where the next step picks it up, so nothing jumps between steps: the top underside up and
     * the rails flat in front (step 3's task 1 spots), the back flat on the floor under the spot step 4 slides it in
     * from (step 4 lifts it there). The plugs and pins ride in the back: the caller hides them first (shown, they hold
     * the back off the floor). Each drawer kit waits in a pile where its drawer will wait in the row once built (steps
     * 4-5; not in steps 2-3, where the sides lie flat across x -64..64 and reach the row), the first one's front where
     * step 5 builds on it.
     */
    const LAID = 40, BACK_FLOOR = [0, -H / 2 - H], BUILDZ = D / 2 + 34; // the back's floor spot [x, z]; its height is K.layOut's
    const topWaits = () => { top.visible = true; top.rotation.set(PI, 0, 0); top.position.set(0, T, LAID); };
    const railsWait = () => rails.forEach((r, i) => { r.visible = true; r.rotation.set(-PI / 2, 0, 0); r.position.set(0, T / 2, LAID + 26 + i * 8); });
    /** Rail i's railsWait pose in root space (the chest is at home in step 2 and step 3's task 1, so its frame is root's). */
    const railFloor = (i) => { const g = new THREE.Object3D(); g.rotation.set(-PI / 2, 0, 0); g.position.set(0, T / 2, LAID + 26 + i * 8); g.updateMatrix(); return g; };
    const backWaits = () => K.layOut(root, [back], { at: BACK_FLOOR, lie: [PI / 2, 0, 0] });
    // r13: a waiting pile is stacked in reverse build order (step 5 takes the front first, then the sides, the bottom and
    // the back), so each panel lifted off it is the top one
    const pileOf = (d) => { const p = d.userData.parts; return [p.backP, p.bottom, p.sideR, p.sideL, p.front]; };
    const pileAt = (slot, d = drawers[slot], skip = null) => K.layOut(root, pileOf(d).filter((x) => x !== skip), { at: [ROWX, ROWZ[slot]], stack: true, lie: FLAT });
    const kitsWait = (slots) => slots.forEach((slot) => pileAt(slot));
    const steps = [
      () => {
        hide([...glides, ...drawers]);
        layFlat(sides[0], 0, -6, -19); layFlat(sides[1], 1, -64, 19);
        sides.forEach((s) => s.userData.runners.forEach((r) => (r.visible = false)));
        hide([...runnerScrews, ...connScrews].flat(2)); hide([...dowels, ...plugs, ...pins]);
        back.rotation.set(PI / 2, 0, 0); back.position.set(32, 0.2, -(H - T) / 2);
        top.position.set(32, 0.4, 0);
        rails.forEach((r, i) => { r.rotation.set(-PI / 2, 0, 0); r.position.set(32, 3.1, -4 + i * 14); });
        // r11 (audit: every box group in step 1): pages 7-8 draw the 3 bags and the drawer parts with the panels. In front
        // of the panels: a pile of parts per drawer (bottom, front, back, sides), the knobs and runners, then the bags in rows
        drawers.forEach((d, i) => K.layOut(root, kitOf(d), { at: [-60 + i * 60, 58], stack: true, lie: FLAT }));
        const knobs = drawers.map((d) => d.userData.parts.knob), runners = sides.flatMap((s) => s.userData.runners);
        // the bags in rows across the front, bag 1 first, then bag 2, then the knobs (bag 3), the wall kit and the runners.
        // Each group in rows of 4, 6 cm apart (the longest screw is 5.3 cm). r15: then the 2 wall screws 109567 (bag 4, p8)
        // under the brackets, the extension and the key (bag 1, p7), which step 1 names; the small key last
        // r17 merge (audit: count tags beside their own group): K.bagGrid, 3 groups a row, seen square-on. From the default
        // corner the rows ran diagonally and on a phone the 23 tags formed a cloud no tag could be paired in (r12-r17 tried
        // row spacings of 18 to 25 cm)
        const BAG_DZ = 28, g = (list, html, lie, gap, per) => ({ list, html, lie, gap, per });
        const tags = K.bagGrid(root, [
          g(connScrews.flat(), "8x<small>100214</small>"), g(dowels, "8x<small>101345</small>"), g(pins, "4x<small>151705</small>", [PI / 2, 0, 0]),
          g(plugs, "4x<small>151706</small>", [PI / 2, 0, 0]), g(runnerScrews.flat(2), "12x<small>146113</small>"), g(glides, "4x<small>153548</small>", "down", 3),
          g(camBolts.flat(), "12x<small>118331</small>"), g(cams.flat(), "12x<small>106720</small>", "up"), g(drawerScrews.flat(), "12x<small>110519</small>"),
          g(knobScrews, "3x<small>109564</small>"), g(stops.flat(), "6x<small>102323</small>", "up", 2.2), g(knobs, "3x<small>10118587</small>", [-PI / 2, 0, 0], 4),
          // the runners (29 cm along z, 25 across) in one row, in the last column: nothing to their right for their tag
          g(brackets, "2x<small>106989</small>", "up", 3), g(bracketScrews, "2x<small>109049</small>"), g(wallScrews, "2x<small>109567</small>"),
          g(runners, "6x<small>10118286</small>", "up", 5, 6), g([extension], "1x<small>121030</small>", "up"), g([layKey], "1x<small>100092</small>"),
        ], { at: [0, 82], cols: 4, dx: 50, dz: BAG_DZ });
        K.holesUp(brackets); K.restOnFloor(...brackets); // their slots up, as p8 draws them
        const hw = [...drawers.flatMap(kitOf), ...[connScrews, dowels, pins, plugs, runnerScrews, glides, camBolts, cams, drawerScrews, knobScrews, stops, knobs, brackets, bracketScrews, runners, wallScrews, [extension], [layKey]].flat(3)];
        K.dropIn([...sides, back, top, ...rails, ...hw], { lift: 16, gap: 0.01, duration: 0.9 });
        K.setLabels([{ html: "2x side", at: [-34, 6, 40] }, { html: "1x", on: top }, { html: "2x", on: rails[1] }, { html: "1x", on: back },
          { html: "3x", on: drawers[1].userData.parts.front }, ...tags,
          { html: "4x<small>100823</small>", on: washers[3], side: "below" }]); // r16: the washers ride the bracket and wall screws (v137 left them untagged)
        K.camTo([0, 4, 74], 0.33, { up: 2.2, yaw: K.yawToward([0, 0, 1]) }); // r12: steeper, so the rows of parts and their tags part on a phone. r17 merge: square-on (K.bagGrid)
      },
      ({ st }) => {
        hide([top, ...rails, back, ...glides, ...drawers]);
        layFlat(sides[0], 0, -5, 0); layFlat(sides[1], 1, 5, 0);
        const done = st.tasks[1], a = nextIndex(done);
        sides.forEach((s, i) => s.userData.runners.forEach((r) => (r.visible = done[i] || i === a)));
        hide(connScrews.flat()); hide(dowels);
        hide([...plugs, ...pins]); backWaits(); railsWait(); topWaits(); // the top is task 3's work too
        runnerScrews.forEach((list, i) => list.flat().forEach((x) => (x.visible = !!done[i])));
        // task 3 is manual 3 (the step's only Phillips work besides the runners): the top lies underside up in front of the
        // sides and gets the 2 wall brackets on its back edge, which faces the camera
        const LAIDZ = LAID, onTop = done[2] || a === 2;
        if (onTop) show(brackets);
        bracketScrews.forEach((x) => (x.visible = !!done[2]));
        K.tasks([[-34.5, 3.8, 0], [34.5, 3.8, 0], [0, T + 0.1, LAIDZ]], done, a, 12);
        if (a === 2) {
          const tl = K.tl({ repeat: -1, repeatDelay: 1, delay: 0.3 }), OVB = [0, 4, LAIDZ + 8];
          // each bracket set on the edge, then a washer and a 109049 screwed down through its slot
          const placed = pushBrackets(tl, brackets[0].userData.rest[2], [0, -8, 0], 0.5); // the top lies flipped: its -y is up
          K.driveFollow(tl, bracketScrews, { at: placed, zoom: 2.4, overview: [OVB, 1.2] });
          K.setLabels([{ html: "2x<small>106989</small>", at: [-W / 2 - 4, 10, LAIDZ + D / 2] }, { html: "2x<small>109049</small>", at: [W / 2 + 4, 10, LAIDZ + D / 2] }]);
          // r17 merge (audit: waiting parts cut by the step view): the step view is the tasks 1-2 one, the sides and the back
          // in it; on the top alone they were 90% off its edge. driveFollow closes on the brackets
          K.camTo([0, 4, 0], 0.62);
          return;
        }
        if (a >= 0) {
          const dir = a === 0 ? 1 : -1, tl = K.tl({ repeat: -1, repeatDelay: 1, delay: 0.3 });
          sides[a].userData.runners.forEach((r, j) => tl.fromTo(r.position, { x: r.userData.home.x + dir * 10 }, { x: r.userData.home.x, duration: 0.6, ease: "power2.out" }, j * 0.25));
          // 2.1% of the two-sides view (v116): the camera goes to each runner for its 2 screws
          K.driveFollow(tl, runnerScrews[a].flat(), { at: 1.2, gap: 0.25, zoom: 1.8, overview: [[0, 4, 0], 0.62], group: (s) => runnerScrews[a].findIndex((l) => l.includes(s)) });
        }
        K.camTo([0, 4, 0], 0.62);
      },
      ({ st }) => {
        // manual 2, 4, 5 and 6 in order, one task each: dowels into the top and rails, the top onto the left side with
        // 2 screws, then the rails onto it and the right side over them with the other 6
        hide([back, ...glides, ...drawers]);
        hide([...plugs, ...pins]); backWaits();
        const done = st.tasks[2], a = nextIndex(done);
        const CLEAR = 3.2, hx = (o) => o.userData.home.x;
        // manual 4 and 6 build the frame lying on its front, the back edge up (the runners stand vertical, the top's
        // brackets on its upper edge): the pose step 4 keeps. Task 1 lays the loose parts flat instead (manual 2 and 5)
        const lying = a !== 0;
        if (lying) { chest.rotation.set(PI / 2, 0, 0); chest.position.set(0, D / 2, -H / 2); }
        const OV = K.inPose(chest, [0, H / 2, 0]);
        // the rails and second side count as in only once the top is: ticked out of order, the top would stand through the side
        const topIn = done[1] || a === 2, railsIn = done[2] && topIn;
        // loose parts for the dowels stand further off: the dowels start 3 cm out and must not start inside the left side
        const off = (o, isIn) => hx(o) + (isIn ? 0 : a === 0 ? 5 : CLEAR);
        top.position.x = off(top, topIn);
        rails.forEach((r) => { r.position.x = off(r, railsIn); r.visible = true; });
        // r13 (audit A1): in task 2 they stay where task 1 left them, flat in front (they were hidden for the task); task 3
        // carries them from there
        if (a === 1 && !railsIn) rails.forEach((r, i) => { chest.updateMatrixWorld(true); const g = railFloor(i); new THREE.Matrix4().copy(chest.matrixWorld).invert().multiply(root.matrixWorld).multiply(g.matrix).decompose(r.position, r.quaternion, new THREE.Vector3()); });
        sides[1].visible = railsIn || a === 2;
        dowels.forEach((d) => (d.visible = done[0] || a !== 0));
        show([...brackets, ...bracketScrews]);
        connScrews[0].forEach((s, k) => (s.visible = k < 2 ? topIn : railsIn));
        connScrews[1].forEach((s) => (s.visible = railsIn));
        // task 1 as manual 2 and 5: the top lies underside up (its brackets on, step 2) and the rails flat in front of the
        // chest, so the dowels go into their ends
        if (a === 0) {
          topWaits(); // where step 2 left it
          // the sides (runners and 12 screws on, step 2) wait flat behind the top until task 2 (carry-over, r5), where
          // step 2 left them
          sides[1].visible = true; layFlat(sides[0], 0, -5, 0); layFlat(sides[1], 1, 5, 0);
          railsWait();
        }
        // waits on its front edge beside the frame, runners on, where task 3 brings it from (manual 6)
        if (a === 1 || a === 2) { sides[1].visible = true; sides[1].position.x = hx(sides[1]) + 16; } // task 3 slides it in from there (r13: set at build, its tween no longer renders at once)
        // lying, the rings stand on the top's outer face, which faces the camera (+z)
        const ringAt = (p) => (lying ? K.inPose(chest, p) : p);
        const rings = [a === 0 ? [0, T + 0.1, LAID] : ringAt([off(top, topIn), H + 0.1, 0]), ringAt([-W / 2 + 6, H + 0.1, 0]), ringAt([W / 2 - 6, H + 0.1, 0])];
        // r14: task 2's rings sit on the top's outer face, which is only there once the top has slid on (K.tasks below)
        if (a !== 1) K.tasks(rings, done, a, 6, lying ? { face: [0, 0, 1] } : {});
        const left = { yaw: K.yawToward([-1, 0, 0.8]) }, right = { yaw: K.yawToward([1, 0, 0.8]) };
        // task 2 works on the left side's outer face, which the default view has its back to: face it from the start
        const ovYaw = a === 1 ? left : { yaw: 0 };
        const LAID_OV = [0, 2, LAID + 14], OV3 = 0.62;
        // r17 merge (audit: waiting parts cut by the step view): step views wide enough for the waiting sides, back and rails:
        // task 1 at step 2's view (on the laid top at 1.0, the sides and back were 90% off), tasks 2-3 at 0.62 (at 0.78
        // the rails and back were a quarter off); the follows close in on the work
        if (a === 0) K.camTo([0, 4, 0], 0.62); else K.camTo(OV, OV3, ovYaw);
        if (a < 0) return;
        const tl = K.tl({ repeat: -1, repeatDelay: 1.2, delay: 0.3 });
        const joint = (s, y) => K.inPose(chest, [s * (W / 2), y, 0]);
        if (a === 0) {
          // pushed in by hand, one end at a time: the far (-x) ends face away from the default view (strict audit)
          K.driveFollow(tl, dowels, { tool: null, gap: 0.4, zoom: 1.9, overview: [LAID_OV, 1.0],
            group: (d) => (d.parent === top ? "t" : "r") + Math.sign(d.userData.home[0]), yaw: (c) => K.yawToward([Math.sign(c[0]), 0, 0.7]) });
          K.setLabels([{ html: "8x<small>101345</small>", at: [10, T + 0.3, LAID + 26] }]); // r11: on the first rail, 16 cm in from the dowels at its ends
          return;
        }
        K.follow(tl, 0.62, OV, OV3, ovYaw); // each loop opens on the whole frame
        if (a === 1) {
          // r13 (audit A1): the left side and the top come from where task 1 left them, flat on the floor (the chest stood
          // at home then, so its frame was root's): the side is stood on its front edge, the top lifted to its slide
          K.carry(tl, sides[0], { p: [-5, T / 2, 0], r: [0, 0, PI / 2] }, { at: 0.02, duration: 1.0, lift: 12 });
          K.carry(tl, sides[1], { p: [5, T / 2, 0], r: [0, 0, -PI / 2] }, { at: 0.02, duration: 1.0, lift: 12 }); // to its wait beside the frame
          K.carry(tl, top, { p: [0, T, LAID], r: [PI, 0, 0] }, { at: 0.5, duration: 1.0, lift: 14 });
          const S = 1.6; // the top slides on
          K.tasks(rings, done, a, 6, { face: [0, 0, 1], after: [tl, S + 0.4] }); // r14: they hung in mid-air while the top was on the floor
          tl.fromTo(top.position, { x: hx(top) + CLEAR }, { x: hx(top), duration: 0.4, ease: "power2.out", immediateRender: false }, S);
          K.follow(tl, S + 1.0, joint(-1, H - T / 2), 2, left);
          K.driveIn(tl, connScrews[0].slice(0, 2), S + 1.0, 0.35);
          K.setLabels([{ html: "2x<small>100214</small>", at: [-12, H + 0.3, 0], parent: chest }]); // r11: on the top's outer face, clear of its ring and of the screwdriver at the side
          return;
        }
        // the rails come down into the lying frame clear of the left side (dowels 1.5 cm proud), then push onto it along
        // the dowels. Chest -z is world up here
        // r13 (audit A1): first lifted from the floor where tasks 1-2 left them, one after the other, to that start (R later)
        const R = 1.2;
        // r14: up off the floor, across above the frame, then down to that start. The lying frame stands 35 cm high and the
        // top is a wall across the way at z 28-30: a lift of 10 swept both rails through it
        const OVER = 42; // root y of the path over the frame (its back at 35, the brackets to 35.6, half a rail's turn 3)
        const railStart = (r) => (g) => { chest.updateMatrixWorld(true); r.updateMatrix(); new THREE.Matrix4().copy(root.matrixWorld).invert().multiply(chest.matrixWorld).multiply(r.matrix).decompose(g.position, g.quaternion, g.scale); g.position.y = Math.max(g.position.y, OVER); };
        rails.forEach((r, i) => {
          r.position.x = hx(r) + CLEAR; r.position.z = r.userData.home.z - 14;
          const floor = (g) => railFloor(i).matrix.decompose(g.position, g.quaternion, g.scale);
          K.carryPath(tl, r, [floor, (g) => { floor(g); g.position.y = OVER; }, railStart(r)], { at: 0.02 + i * 0.35, durations: [0.3, 0.5, 0.3] });
        });
        rails.forEach((r, i) => tl.fromTo(r.position, { x: hx(r) + CLEAR, z: r.userData.home.z - 14 }, { z: r.userData.home.z, duration: 0.6, ease: "power2.out", immediateRender: false }, R + 0.4 + i * 0.12)
          .to(r.position, { x: hx(r), duration: 0.3, ease: "power2.out" }, R + 1.0 + i * 0.12));
        K.follow(tl, R + 1.9, joint(-1, RAIL / 2), 2, left);
        K.driveIn(tl, connScrews[0].slice(2), R + 1.9, 0.35);
        K.follow(tl, R + 3.7, OV, OV3, { yaw: 0 }); // back out once the last rail screw is in, to see the second side arrive
        tl.fromTo(sides[1].position, { x: sides[1].userData.home.x + 16 }, { x: sides[1].userData.home.x, duration: 0.8, ease: "power2.out", immediateRender: false }, R + 3.7);
        K.follow(tl, R + 4.8, joint(1, H - T / 2), 2, right);
        K.driveIn(tl, connScrews[1].slice(0, 2), R + 4.8, 0.35);
        K.follow(tl, R + 6.4, joint(1, RAIL / 2), 2, right);
        K.driveIn(tl, connScrews[1].slice(2), R + 6.4, 0.35);
        K.setLabels([{ html: "6x<small>100214</small>", at: [12, H + 0.3, 0], parent: chest }]); // r11: on the top's outer face, clear of its ring and of the screwdriver at the side
      },
      () => {
        hide(drawers); show([...brackets, ...bracketScrews]);
        // r13 (decision 2): the kits wait in their row slots, except the first drawer's front, which lies face down where
        // step 5 builds on it (the rest of its kit in its slot). Its group goes there with only the front shown
        kitsWait([0, 1]);
        { const d = drawers[2], f = d.userData.parts.front; root.add(d); d.visible = true; d.rotation.set(PI / 2, 0, 0); d.position.set(0, D / 2, BUILDZ);
          d.children.forEach((c) => (c.visible = c === f)); pileAt(2, d, f); }
        // lying on its front like the manual: local y runs along world z, the back faces up
        chest.rotation.set(PI / 2, 0, 0); chest.position.set(0, D / 2, -H / 2);
        const tl = K.tl({ repeat: -1, repeatDelay: 1.2, delay: 0.3 });
        // r13: lifted from the floor where step 3 left it (straight under the slide's start, already flat), then slid in.
        // Laid as step 3 lays it (its plugs and pins hidden: K.driveFollow shows them as they go in)
        hide([...plugs, ...pins]); backWaits();
        const S = K.fromFloor(tl, back, 0.02, { duration: 0.9, pose: (o) => (o.position.y = -H) }); // after 0: its start pose is set on each wrap
        tl.fromTo(back.position, { y: -H }, { y: 0, duration: 1.2, ease: "power2.out", immediateRender: false }, S);
        // manual 8 and 9: pushed in by hand, then a pin into each plug spreads it. The row of 4 was 1.6% of the whole-chest
        // view (v116): each loop opens on the chest, then the camera closes on the row for the plugs and stays for the pins
        const row = { gap: 0.2, tool: null, zoom: 1.8, group: () => "row" };
        // r10: seen from the chest's bottom and its left side, as manual 7-10 draw it (the top was nearest the camera)
        const FROM = { yaw: K.yawToward([-0.7, 0, -1]) };
        const plugsIn = K.driveFollow(tl, plugs, { ...row, at: S + 1.4, yaw: FROM.yaw, overview: [[0, 18, 0], 0.72, FROM] });
        const pinsIn = K.driveFollow(tl, pins, { ...row, at: plugsIn + 0.3 });
        // manual 10, last: pressed in by hand into the bottom edges, which face away from the default view (the chest lies
        // on its front, bottom towards -z): the camera turns to each side's pair (v121). + 0.7: the camera leaves 0.6 s
        // before it lands
        const glidesAt = pinsIn + 0.7;
        K.driveFollow(tl, glides, { at: glidesAt, tool: null, zoom: 1.5,
          group: (g) => Math.sign(g.userData.home[0]), yaw: (c) => K.yawToward([Math.sign(c[0]) * 0.6, 0, -1]) });
        // r11: each on its part: the plugs' on the back 10 cm below their row (the pins come down from above it), the glides'
        // on the left side's bottom edge between its pair
        K.setLabels([{ html: "4 plugs + 4 pins", at: [0, ROW_Y - 10, -D / 2 + 0.4], parent: chest }, { html: "4x glide", at: [-(W / 2 - T / 2), -0.5, 0], parent: chest, after: [tl, glidesAt] }]); // r11: from the glides on (in the plug close-ups it stuck to the bottom edge)
        K.camTo([0, 18, 0], 0.72, FROM);
      },
      ({ st }) => {
        const done = st.tasks[4], a = nextIndex(done);
        show([...brackets, ...bracketScrews]);
        // task 0 is the top drawer, so task i lives in slot 2 - i. A finished drawer waits in step 6's row
        drawers.forEach((d, slot) => { d.visible = !!done[2 - slot]; if (d.visible) toRow(d, slot); });
        kitsWait([0, 1, 2].filter((slot) => !done[2 - slot] && slot !== 2 - a)); // the kits still to build wait in their slots
        // r13: the drawer the last task built stands where it was built (its turn ends there) until it is carried to its
        // slot in the row: on this task's loop, or once all are done, once
        const lastDone = a > 0 ? a - 1 : a < 0 && done.every(Boolean) ? 2 : -1;
        // r14: up over the row's drawers (16.5 tall), out along the front at BUILDZ (clear of the chest, z under 17.5), then
        // along the row to its slot and down. Straight across it cut through the chest's corner and the drawer in slot 2
        const AISLE_Y = 22;
        // the first waypoint's r: [0, 0, 0] is the build's end pose (the turnOver stands the drawer upright, unturned). The row's
        // slots have no yaw (toRow sets only a position; reset() zeroes the rotation), so the last leg ends unturned too
        const toRowFromBuild = (tl, at) => { const slot = 2 - lastDone;
          return K.carryPath(tl, drawers[slot], [{ p: [0, 0, BUILDZ], r: [0, 0, 0] }, { p: [0, AISLE_Y, BUILDZ] }, { p: [ROWX, AISLE_Y, BUILDZ] }, { p: [ROWX, AISLE_Y, ROWZ[slot]] }],
            { at, durations: [0.3, 0.6, 0.3, 0.3] }); };
        const rowTl = a < 0 && lastDone >= 0 ? K.tl({ delay: 0.3 }) : null, rowEnd = rowTl ? toRowFromBuild(rowTl, 0) : 0;
        hide(stops.flat()); // they go in once the drawers are in the chest (step 6)
        // a drawer's ring: on its front's inner face while it is built (r14, audit A5: it lay on the floor 9 cm in front of the
        // front, touching nothing), on its front once it waits in the row
        // the step view; with drawers waiting in the row, it takes the row in beside the one being built
        const [OVD, OVZ] = done.some(Boolean) ? [[38, 18, 22], 0.5] : [[0, 18, 26], 0.6];
        const ringPts = [0, 1, 2].map((i) => (done[i] ? [ROWX, FH + 0.1, ROWZ[2 - i] + D / 2 - T] : [0, T + 0.1, BUILDZ]));
        // r14: a finished drawer's ring sits on its front in the row, so the rings show once the last one built is there
        if (a < 0) K.tasks(ringPts, done, a, 8, rowTl ? { after: [rowTl, rowEnd] } : {});
        if (a >= 0) {
          const d = drawers[2 - a], p = d.userData.parts;
          const tl = K.tl({ repeat: -1, repeatDelay: 1.2, delay: 0.3 });
          // step 4 ends with the chest on its front: the first drawer's loop stands it up first (manual 11 draws it standing)
          let o = 0;
          if (!done.some(Boolean)) {
            chest.rotation.set(PI / 2, 0, 0); chest.position.set(0, D / 2, -H / 2);
            o = K.turnOver(tl, chest, [PI / 2, 0, 0], [0, 0, 0], { at: 0, duration: 1.2, end: [0, 0] }) + 0.2;
          }
          // front face down like the manual (local +z points down), sides standing on it
          // built on the floor in root, so the chest's turn doesn't carry it (reset() puts it back in the chest)
          root.add(d); d.visible = true; d.rotation.set(PI / 2, 0, 0); d.position.set(0, D / 2, BUILDZ);
          tl.set(d.rotation, { x: PI / 2 }, 0).set(d.position, { y: D / 2 }, 0);
          // r13 (decision 2): its panels wait in their pile (the first drawer's front already lies here, step 4) and each
          // is lifted off it to the start of its slide. The drawer the last task built goes to the row first: their paths cross
          const first = a === 0;
          pileAt(2 - a, d, first ? p.front : null);
          if (lastDone >= 0) o = toRowFromBuild(tl, 0.02) + 0.1;
          // the front goes back into the drawer now, so the turnOver below measures the drawer with it; its carry off the
          // pile is added after that turnOver (below)
          const frontAt = o, frontFrom = first ? null : K.laidPose(p.front), FRONT_PATH = 1.4;
          if (!first) { K.unLay([p.front]); p.front.visible = true; o += FRONT_PATH + 0.1; }
          const ringAt = !first ? o - 0.1 : frontAt > 0 ? frontAt - 0.1 : 0; // after the chest's turn or the last drawer's carry
          // r8: the sides wait until the screwdriver is off the last cam bolt (it turned there while the side slid over it):
          // driveIn's last turn ends 0.75 s after the 4th bolt starts (o + 0.3)
          const b = o + 0.7;
          // r13: each lifted off the pile to that start pose just as its slide begins (r12: shown there early, the bottom and
          // the back hung 26 and 10 cm over the drawer for 3-4 s; the sides reached over the screwdriver on the bolts)
          // (called after the drawer's turnOver below: it measures the drawer as built, without them)
          // straight up off the pile first, still flat, so it doesn't drag across or swing into the panel under it
          // then across, high enough to come down onto its slide's start over the panels already standing
          const above = (g, part) => { root.updateMatrixWorld(true); new THREE.Matrix4().copy(root.matrixWorld).invert().multiply(part.matrixWorld).decompose(g.position, g.quaternion, g.scale); g.position.y += 20; };
          // r14: still flat, out to the front along the row (at the pile's x plus its own x in the drawer), then across at the
          // build's z, turning to its pose: the straight way from the pile to the build cut through the chest's corner, its
          // runner and the drawers waiting in the row. The 2 sides leave 0.1 s apart: lifted to different heights and
          // parted in x, they never meet
          // r14 review (audit A1): the bottom turns upright over the right side while that side slides down onto its cam
          // bolts, and its tipping edge clipped the side's top by 0.3 cm with the 4 cm arc the other panels take
          const BOTTOM_LIFT = 10;
          const offPile = (part, slide) => { const lay = K.laidPose(part), up = part === p.sideR ? 18 : 24;
            return K.fromFloor(tl, part, slide - 1.35, { via: [(g) => { lay(g); g.position.y += up; },
            (g) => { const end = new THREE.Object3D(); above(end, part); lay(g); g.position.y += up; g.position.x += end.position.x; g.position.z = end.position.z; }, (g) => { above(g, part); }], durations: [0.3, 0.35, 0.4, 0.3], lift: [0, 0, part === p.bottom ? BOTTOM_LIFT : 4, 0],
            pose: (x) => (x.position.z = part === p.bottom ? x.userData.home.z - 26 : x.userData.home.z - 10) }); };
          // sides come straight onto the cam bolts along z, as the manual draws it (an x slide cut through the bolts)
          tl.fromTo(p.sideL.position, { z: p.sideL.userData.home.z - 10 }, { z: p.sideL.userData.home.z, duration: 0.6, ease: "power2.out" }, b + 0.5)
            .fromTo(p.sideR.position, { z: p.sideR.userData.home.z - 10 }, { z: p.sideR.userData.home.z, duration: 0.6, ease: "power2.out" }, b + 0.6)
            .fromTo(p.bottom.position, { z: p.bottom.userData.home.z - 26 }, { z: p.bottom.userData.home.z, duration: 0.8, ease: "power2.out" }, b + 1.3)
            .fromTo(p.backP.position, { z: p.backP.userData.home.z - 10 }, { z: p.backP.userData.home.z, duration: 0.6, ease: "power2.out" }, b + 2.1);
          // knob last: stand the drawer up, then screw it on
          // stood up by the engine (its lowest edge stays on the floor; the audit now runs callbacks, v86)
          K.driveIn(tl, camBolts[2 - a], o, 0.1);
          // manual 17: the cams go into the sides' outer faces. The right pair faces the default view; the camera then
          // turns to the left side for its pair and its 2 drawer screws, and back for the right ones (strict audit)
          const cm = cams[2 - a], ds = drawerScrews[2 - a];
          const sideAt = (sx) => () => K.rootPoint(d, [sx * BW / 2, FH / 2, D / 2 - T - 6]);
          // r11: manual 17's second inset (p21) turns them with a flat blade (the audit judges a cam by the tool lockCams gives it)
          K.lockCams(tl, cm.slice(2), b + 1.2, 0.3, "flat"); // once the sides sit on the cam bolts
          K.follow(tl, b + 2.7, sideAt(-1), 1.3, { yaw: K.yawToward([-1, 0, 0.5]) });
          K.lockCams(tl, cm.slice(0, 2), b + 2.7, 0.3, "flat");
          // manual 19: knocked in, not turned. The turn waits for the last blow: a visible hammer in the drawer would
          // count in turnOver's footprint and floor contact (review v94)
          const hitL = K.hammerIn(tl, ds.slice(0, 2), hammer, b + 3.7, { strikes: 2, beat: 0.22 });
          K.follow(tl, hitL + 0.7, OVD, OVZ, { yaw: 0 });
          const hit = K.hammerIn(tl, ds.slice(2), hammer, hitL + 0.7, { strikes: 2, beat: 0.22 });
          const up = K.turnOver(tl, d, [PI / 2, 0, 0], [0, 0, 0], { at: hit + 0.1, duration: 0.8, end: [0, BUILDZ] }) + 0.1;
          // the rings once the front they sit on lies at the build (carried from its pile after the last drawer has gone), until
          // the drawer stands up off it (r14, audit A5: the ring stayed on the floor as the drawer turned)
          K.tasks(ringPts, done, a, 8, { ...(ringAt ? { after: [tl, ringAt] } : {}), away: [tl, hit + 0.1] });
          { // the carries off the pile, worked out with the drawer as the loop starts (the tl.set at 0 above)
            const keep = [d.position.clone(), d.quaternion.clone()]; d.rotation.set(PI / 2, 0, 0); d.position.set(0, D / 2, BUILDZ);
            // r14: up, out along the row to the build's z, across, then down (the straight way crossed the chest's corner)
            if (frontFrom) { const at = (y, fromPile) => (g) => { const x = new THREE.Vector3(); frontFrom(g); x.copy(g.position); above(g, p.front); g.position.y = y; if (fromPile) g.position.x = x.x; };
              K.carryPath(tl, p.front, [frontFrom, (g) => { frontFrom(g); g.position.y = AISLE_Y + 2; }, at(AISLE_Y + 2, true), at(AISLE_Y + 2, false)], { at: frontAt, durations: [0.25, 0.4, 0.45, 0.3] }); }
            offPile(p.sideL, b + 0.5); offPile(p.sideR, b + 0.6); offPile(p.bottom, b + 1.3); offPile(p.backP, b + 2.1); // r13: the bottom once the sides stand (it crossed the right one), then the back
            d.position.copy(keep[0]); d.quaternion.copy(keep[1]);
          }
          tl.fromTo(p.knob.position, { z: p.knob.userData.home.z + 8 }, { z: p.knob.userData.home.z, duration: 0.5, ease: "power2.out", immediateRender: false }, up);
          p.knob.visible = false; tl.set(p.knob, { visible: true }, up);
          // r11 merge: held to the front by a fingertip on its face while the screw goes in from inside. Our staging: manual 20
          // (p22) draws no hand, only the knob, the screw and the driver; the audit flags a part that slides in untouched.
          // Attached by a call, as the engine's press does (parkTools takes it off)
          const finger = K.fingertip(tl); // r14 (E1): hidden again at the start of every pass
          tl.call(() => { p.knob.add(finger); finger.rotation.set(PI / 2, 0, 0); finger.position.set(0, 0, 2.5); finger.userData.on = p.knob; finger.visible = true; }, null, up)
            .call(() => { if (finger.parent === p.knob) finger.visible = false; }, null, up + 1.4);
          K.driveIn(tl, [knobScrews[2 - a]], up + 0.6, 0.6); // from inside the front, into the knob
          // r16 merge (audit: turns out of sight): from behind the drawer and above its back, onto the front's inner face
          // where the screw goes in: from the overview in front of the drawer the front hid the whole turn
          K.follow(tl, up + 0.5, () => K.rootPoint(knobScrews[2 - a]), 1.8, { yaw: K.yawToward([0, 0, -1]), up: 3 });
        }
        K.camTo(OVD, OVZ);
      },
      ({ st }) => {
        // manual 11-14 (the wall), then 21-24 (the drawers in, 2 stops each). The manual fixes the chest to the wall before
        // it builds the drawers; here that comes first in this step, with the drawers still out.
        const done = st.tasks[5], a = nextIndex(done);
        show([...brackets, ...bracketScrews]);
        const slid = (b) => b.userData.rest[2] - WALL_GAP;
        if (done[0] || a !== 0) brackets.forEach((b) => (b.position.z = slid(b)));
        // the drawers built in step 5 wait in its row until they go in, the top one (manual 21, then 23) at the front. On
        // the floor, not in the chest group: they stay put while the chest is pulled from the wall
        if (!done[1]) drawers.forEach(toRow);
        // the stops go in once each drawer is in its runners (task 2; driveIn shows each in turn)
        stops.flat().forEach((sc) => (sc.visible = !!done[1]));
        if (done[0]) show(wallScrews); // fixed to the wall in task 1 (review v122)
        // r14 (audit A5): task 2's ring on the middle drawer's front (it floated 6 cm in front of the chest, touching nothing)
        const rings = [[0, H + 0.1, -D / 2 + 4], [0, RAIL + SLOT * 1.5, D / 2 + 0.1]];
        if (a !== 0 && a !== 1) K.tasks(rings, done, a, 8);
        const tl = a >= 0 ? K.tl({ repeat: -1, repeatDelay: 1.2, delay: 0.3 }) : null;
        if (a === 0) {
          // root-space contact points: the back of each leg's slot, once slid to the wall
          const PULL = { x: -45, z: 32 }, wallZ = -D / 2 - WALL_GAP - 0.3, slotY = H - T - 0.3 - TAB / 2;
          const pts = brackets.map((b) => [b.userData.rest[0], slotY, wallZ]), OV6 = [-14, 32, 6], PULL_OV = [-24, 30, 8];
          // manual 11: each bracket pushed back along its slot to the wall by hand, then its 109049 screw tightened again
          // (seen from the open front, under the top: the drawers are still out)
          // seen through the open front, under the top: from the overview the chest hides them
          K.follow(tl, 0.8, [0, H - T - 3, -D / 2 + 4], 1.2, { yaw: K.yawToward([0, 0, 1]), up: -0.12 });
          const pushed = pushBrackets(tl, slid(brackets[0]), [0, 0, WALL_GAP], 0.9);
          // screwed on since step 2: shown before its push (after driveIn, so its tl.set records visible and keeps it on rewind)
          brackets.forEach((b) => (b.visible = true));
          // each screw from straight in front, looking up under the top through the open front (the drawers are still out)
          let tight = pushed + 0.7;
          bracketScrews.forEach((sc) => {
            const [x, y, z] = K.rootPoint(sc);
            K.follow(tl, tight, [x, y - 2, z + 6], 2.2, { yaw: K.yawToward([0, 0, 1]), up: -0.12 }); // nearly level: from lower, the screwdriver hanging under the head hides it
            K.tighten(tl, [sc], tight + 0.1, 0.5, "phillips");
            tight += 1.3;
          });
          const off = tight - 1.4; // the rest of the task waits for the tightening
          // manual 12: the chest comes away from the wall (aside and forward, so it doesn't stand between the camera and the
          // marks); the pencil and drill then work at the contact points, no wall drawn (K.wallFix)
          tl.fromTo(chest.position, { x: 0, z: 0 }, { ...PULL, duration: 1.0, ease: "power2.inOut", immediateRender: false }, 1.4 + off);
          // r16: out to the whole chest and the wall spot as it is pulled (the close-up on the last screw stayed put, so the
          // chest slid out of it and the stage stood empty for about a second before the wall view)
          K.follow(tl, 1.8 + off, PULL_OV, 0.55, { yaw: 0 });
          K.follow(tl, 2.8 + off, [0, slotY, wallZ], 1.5, { yaw: 0 });
          const bored = K.wallFix(tl, pts, { normal: [0, 0, 1], at: 2.9 + off, level: false }); // the manual draws no level (p6, manual 11-12)
          // manual 14: pushed back, then each bracket screwed to the wall through its slot, with a washer
          tl.to(chest.position, { x: 0, z: 0, duration: 1.0, ease: "power2.inOut" }, bored + 0.2);
          K.tasks(rings, done, a, 8, { after: [tl, bored + 1.2] }); // the ring rides on the top: shown once the chest is back
          K.follow(tl, bored + 0.8, OV6, 0.7, { yaw: 0 });
          // manual 14: the screwdriver works from inside the chest, through the back's cut corner, so the camera looks in
          // through the open front (the drawers are still out), across from the bracket and nearly level under the top
          K.driveFollow(tl, wallScrews, { at: bored + 2.0, tool: "phillips", zoom: 2.2, up: -0.12, yaw: (c) => K.yawToward([-Math.sign(c[0]) * 0.6, 0, 1]) });
          K.setLabels([{ html: "2x<small>106989</small>", at: [0, H + 8, -D / 2 - 4], parent: chest }, { html: "2x<small>109567</small>", at: [BRACKET_X, slotY - 12, -D / 2 + 0.4], parent: chest }]); // r11: on the back under the right bracket, below the screwdriver's path (r14: 4 cm lower for the phone)
          // r17 merge (audit: waiting parts cut by the step view): the step view takes in the drawers waiting in their row
          // (at OV6 they were 60% off its edge); the follows above close on the work
          K.camTo([16, 28, 6], 0.46);
          return;
        }
        // the row of drawers in view too while they wait
        // r9 merge: 0.54, not 0.5: the 1.5 cm stops were 1.0% of the view, at the dev audit's floor
        if (a === 1) K.camTo([36, 24, 6], 0.54); else K.camTo([0, 30, 0], 0.78);
        if (a !== 1) return;
        // manual 21-24, top drawer first: slid onto its runners, then, pulled most of the way out so its back is clear
        // of the chest, its 2 stops screwed into the back's top edge; then pushed home
        const OUT = DD - 4;
        let at = 0;
        [2, 1, 0].forEach((i) => {
          const d = drawers[i];
          // from its place in the row: out to the front of the row (the drawers ahead have left), across to its slot, in
          tl.fromTo(d.position, { x: ROWX, y: 0, z: ROWZ[i] }, { z: 40, duration: 0.4, ease: "power2.inOut", immediateRender: false }, at)
            .to(d.position, { x: 0, y: d.userData.home.y, duration: 0.7, ease: "power2.inOut" }, at + 0.45)
            .to(d.position, { z: OUT, duration: 0.6, ease: "power2.out" }, at + 1.2);
          const go = at + 1.9; K.driveIn(tl, stops[i], go, 0.4, "flat");
          const seated = go + 0.4 + 0.75; // second stop: its slide (0.4) and the tool's last turn (0.65 at most)
          tl.to(d.position, { z: 0, duration: 0.5, ease: "power2.inOut" }, seated);
          if (i === 1) K.tasks(rings, done, a, 8, { after: [tl, seated + 0.4] }); // once the middle drawer's front is home under it
          at = seated + 0.6;
        });
        K.setLabels([{ html: "6x<small>102323</small>", at: [-W / 2 - 10, H / 2, D / 2 + 6], loose: true }]); // beside the ring, not on it (loose)
      },
    ];
    return {
      // r9 merge: key 100092 as p7 draws it (full size): the long arm 5.8 cm, the short 1.8, 4 mm across flats
      keySize: [5.8, 1.8, 0.23],
      keyExtension: true, // manual 4 and 6: the Allen key goes in the key extension 121030
      // r11 merge: 121030 is the step stool's part too (8.6 cm from its p3 info panel). RAST's p7 draws it in perspective beside
      // the key 100092, about 1.5 times the key's long arm (8.6 / 5.8), which agrees within the drawing's foreshortening
      keyExtLen: 8.6,
      root, spot: [0, 0.8, 0], view: 90, mat, reset, final, steps, decor: [],
      // in the manual's order: the first side, the top, the rails, the second side, the back, the glides, the drawers
      pieces: () => [sides[0], top, ...rails, sides[1], back, ...glides, ...drawers.map((d) => [d, [0, 0, 1], 0])], center: [0, 30, 0], explode: 16, // drawers slide in from the front (r7: they came through the sides and top)
      // same order as PRODUCTS.rast.box; null = small fitting not modelled
      boxParts: [sides.map((s) => s.children[0]), [top], rails, [back], drawers.flatMap((d) => Object.values(d.userData.parts)), // r11: the drawer kits' parts (step 1 lays them out)
        sides.flatMap((s) => s.userData.runners), runnerScrews.flat(2), dowels, connScrews.flat(), plugs, pins, glides, camBolts.flat(), cams.flat(), drawerScrews.flat(),
        drawers.map((d) => d.userData.parts.knob), knobScrews, stops.flat(), brackets, null, wallScrews, bracketScrews, washers, [extension], [layKey]], // r15: the tools map their step 1 models
      // r16: the wall screws are laid out in step 1 and used in step 6, but the demo's finished chest draws no wall
      step1Only: [20],
      notDrawn: { 19: "wall plugs depend on the wall, which the guide never draws; they are not modelled (v137)" },
      closeShot: [0, 30, 0, 0.95], badgeAt: [0, H + 12, 0], demoShadow: null,
    };
  }
  PRODUCTS.rast.build = buildRast;
