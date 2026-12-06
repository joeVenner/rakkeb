  // =====================================================================
  // Product build, batch 9: KNARREVIK bedside table. Same contract as the other builds (see above buildLack).
  // Local origin: floor, centre of the table. Built upright; the guided steps lay it down like the manual (shelf first).
  // =====================================================================
  function buildKnarrevik(K) {
    const { THREE, M, PI } = K;
    const mat = K.woodMat(PRODUCTS.knarrevik.finishes[0]);
    // SHELF_Y: the shelf screws sit about 30.5 cm up on every leg of the manual's cover and step 6 drawings (was 22)
    // r10, cover p1 (measured against the 52 cm leg, 15.6 px/cm at 200 dpi): the top's folded edge is about 2.0 cm deep and
    // the shelf's about 2.1 (they were 4 and 3: a 1 cm sheet over a 3 or 2 cm skirt); every screw about 1.5 cm under the
    // tray's upper face. So the shelf's face is at 32 (was 32.5), keeping its screws at 30.5
    const H = 52, WAIT_X = 40, HW = 21.3, HD = 16.75, SHELF_Y = 32, FL = 2.4, T = 0.25, CAP_H = 1.2, SHEET = 0.3, SCREW_DOWN = 1.5;
    const root = new THREE.Group();
    const table = new THREE.Group(); root.add(table);

    /** Top or shelf: a sheet with folded edges hanging below it, `band` deep from its upper face. */
    function tray(w, d, band) {
      const g = new THREE.Group(), lip = band - SHEET;
      const sheet = K.block(w, SHEET, d, mat); sheet.position.y = -SHEET; g.add(sheet);
      [-1, 1].forEach((s) => {
        const a = K.block(w, lip, T, mat); a.position.set(0, -band, s * (d / 2 - T / 2)); g.add(a);
        const b = K.block(T, lip, d, mat); b.position.set(s * (w / 2 - T / 2), -band, 0); g.add(b);
      });
      return g;
    }
    const top = tray(2 * (HW - T), 2 * (HD - T), 2.0); table.add(top);
    // both trays end at the flanges' inner faces, so the legs sit outside them and touch them
    const shelf = tray(2 * (HW - T), 2 * (HD - T), 2.1); table.add(shelf);

    // legs: L-section, both flanges on the outside faces of a corner. Each leg takes 4 screws through its
    // flanges: 2 into the top's lip, 2 into the shelf's lip (manual: 16 screws).
    const CORNERS = [[-1, 1], [1, 1], [1, -1], [-1, -1]];
    const SCREW_Y = [H - SCREW_DOWN, SHELF_Y - SCREW_DOWN]; // in the folded edges (cover p1, r10)
    /** One screw per flange at height y; heads on the outer faces, shafts pointing into the corner. */
    // 10118490 has a round head with a flange, standing on the flange (manual 7's inset), not a countersunk one: K.screw's
    // pan head (r8)
    // r9 merge: the head 9.3 mm across (p6) set by headR, a blunt machine-screw end, and r 0.15 so the thread's crest
    // is the drawn 4.9 mm (r 0.2 drew 6.5 mm)
    const PAN = { head: "pan", headR: 0.465, tip: "blunt", drawn: { headD: 0.93, src: "p6" } };
    // r9 size, parts page p6 (drawn full size: the Allen key 100006 measures 3 mm across, the thread 4.9 mm, an M5): a
    // short machine screw, about 6.5 mm under a 9 mm wafer head. Shank 0.65 (len + 0.4) and r 0.2 (head 0.88 across);
    // it was 1.1 long with a 1.3 cm head
    const SCREW_LEN = 0.25, SCREW_R = 0.15;
    function legScrews(g, sx, sz, y) {
      const a = K.screw(SCREW_LEN, SCREW_R, "hex", PAN); a.rotation.x = sz * PI / 2; a.position.set(-sx * FL / 2, y, sz * T / 2); a.userData.out = [0, 0, sz * 3];
      const b = K.screw(SCREW_LEN, SCREW_R, "hex", PAN); b.rotation.z = -sx * PI / 2; b.position.set(sx * T / 2, y, -sz * FL / 2); b.userData.out = [sx * 3, 0, 0];
      [a, b].forEach((x) => { x.userData.home = x.position.toArray(); x.userData.rot = [x.rotation.x, x.rotation.y, x.rotation.z]; g.add(x); });
      return [a, b];
    }
    const legs = CORNERS.map(([sx, sz]) => {
      const g = new THREE.Group();
      const fx = K.block(FL, H, T, mat); fx.position.set(-sx * FL / 2, 0, 0); g.add(fx);
      const fz = K.block(T, H, FL, mat); fz.position.set(0, 0, -sz * FL / 2); g.add(fz);
      // the plastic foot cap that comes fitted in the foot end (manual cover, pages 7-8 insets): a wedge inside the angle
      const cap = K.withEdges(new THREE.ExtrudeGeometry(new THREE.Shape([new THREE.Vector2(-sx * T / 2, -sz * T / 2),
        new THREE.Vector2(-sx * FL, -sz * T / 2), new THREE.Vector2(-sx * T / 2, -sz * FL)]), { depth: CAP_H, bevelEnabled: false }), M.plastic, 40);
      cap.rotation.x = PI / 2; cap.position.y = CAP_H; g.add(cap); // shape y -> z, extruded down to the leg's end
      g.userData.home = new THREE.Vector3(sx * (HW - T / 2), 0, sz * (HD - T / 2));
      table.add(g); return g;
    });
    const topScrews = legs.map((g, i) => legScrews(g, CORNERS[i][0], CORNERS[i][1], SCREW_Y[0]));
    const shelfScrews = legs.map((g, i) => legScrews(g, CORNERS[i][0], CORNERS[i][1], SCREW_Y[1]));
    const screws = [...topScrews.flat(), ...shelfScrews.flat()];
    /** Screws already in at this stage: the top screws of the legs in `topIn`, the shelf screws of those in `shelfIn`. */
    function screwsIn(topIn, shelfIn) {
      legs.forEach((_, i) => { topScrews[i].forEach((x) => (x.visible = topIn.includes(i))); shelfScrews[i].forEach((x) => (x.visible = shelfIn.includes(i))); });
    }

    // r15: the Allen key 100006 that page 6 draws with the screws, laid out in step 1 only (steel, as driverFor draws it:
    // a dark key vanishes on the black finish). K.layOut adds it to root; reset()'s K.unLay takes it off the stage again
    const layKey = K.allenKey(1, M.steel, false, { size: [4.8, 1.9, 0.17] });
    const all = [top, shelf, ...legs];
    function reset() {
      K.unLay(); // step 1's screw rows back on their legs (r11)
      table.position.set(0, 0, 0); table.rotation.set(0, 0, 0);
      all.forEach((o) => { o.visible = true; o.rotation.set(0, 0, 0); o.scale.set(1, 1, 1); });
      K.seatScrews(screws);
      top.position.set(0, H, 0); shelf.position.set(0, SHELF_Y, 0);
      legs.forEach((l) => l.position.copy(l.userData.home));
    }
    /** Upside down on the top, for the parts layout: table y becomes H - y. */
    const flip = () => { table.rotation.set(PI, 0, 0); table.position.set(0, H, 0); };
    /**
     * The manual (AA-2547698-1, pages 7-11) builds it lying down with the legs level and fixes the SHELF first: 1) a leg
     * to the shelf standing on its long edge, then a quarter turn onto its short end; 2) the second leg of that long
     * side, then a quarter turn back onto that side, both legs on the floor; 3) the 2 other legs on top of the shelf;
     * 4) the top slid onto the leg ends and fixed to the 2 upper legs, then a half turn; 5) the top to the other 2
     * legs, then stood up; 6) every screw tightened. Each joint is a screw from above and one from the side.
     * Poses (Euler): side has +z up and the legs pointing back, end stands on its +x end, back has +z down, endN on
     * its -x end. Every turn goes the same way round (side, endN, back, end, side): counterclockwise seen from the feet,
     * as the arrows on pages 7, 8 and 10 (r11: it turned the other way, a mirror of the manual).
     * r11: the first leg is leg 0 (-x), not leg 1. The shelf with one leg is chiral (a rectangle and a leg with a 20 cm
     * and a 32 cm end), and every drawing on pages 7-11 looks from the feet: no camera yaw turns a mirror image into the
     * manual's. The parts are the same; the work starts at the corner of the other handedness and turns the other way.
     */
    const POSE = { side: [-PI / 2, 0, 0], end: [0, PI / 2, -PI / 2], back: [PI / 2, 0, PI], endN: [0, -PI / 2, PI / 2], up: [0, 0, 0] };
    /** Poses the table, centred on the shelf (which every pose holds), on the floor. */
    const pose = (k) => K.poseOnFloor(table, POSE[k], { around: [shelf] });
    /** Runs fn with the table in pose k, then puts it back as it was: points and `end`s for poses a turn ends in. */
    const inPose = (k, fn) => {
      const r = table.rotation.clone(), p = table.position.clone(); pose(k);
      const out = fn(); table.rotation.copy(r); table.position.copy(p); table.updateMatrixWorld(true); return out;
    };
    /**
     * Chains quarter turns through the poses in `keys` (the first is the pose it is in), each landing where `pose`
     * puts it: a half turn's slerp has no shortest way round. Returns the end time.
     */
    const turns = (tl, keys, at) => inPose(keys[0], () => {
      for (let i = 1; i < keys.length; i++) {
        const end = inPose(keys[i], () => [table.position.x, table.position.z]);
        pose(keys[i - 1]); // turnOver slides from where the group is when it's called
        const ease = keys.length === 2 ? "power2.inOut" : i === 1 ? "power2.in" : "power2.out";
        at = K.turnOver(tl, table, POSE[keys[i - 1]], POSE[keys[i]], { at, duration: 0.8, ease, end });
      }
      return at;
    });
    const mid = () => K.rootPoint(table, [0, H / 2, 0]);
    /**
     * Drives screws with the camera on each leg's joint in turn (one group per leg), facing the side the joint is on,
     * returning when the last turn ends. Each loop opens on the table: the 0.7 cm screws were 1.5% of the whole-table
     * view (v115).
     */
    const drive = (tl, list, at) => K.driveFollow(tl, list, {
      at, gap: 0.5, zoom: 2.2, overview: [mid, 0.6], group: (s) => s.parent.id, yaw: (c) => K.yawToward([Math.sign(c[0]) || 1, 0, 0.7]),
    });
    /**
     * r13: leg i is picked up from its floor slot (legWaits) and held against its corner from outside, along `axis` (the
     * side facing up), with the table in pose k by then. It stays in root (K.fromFloor `inRoot`): the table turns before
     * some of these carries, and a start pose worked out in the table's frame would ride that turn. reset() hands it back.
     */
    const bringLeg = (tl, i, at, axis, d, k) => {
      const l = legs[i], h = l.userData.home;
      const [slid, end] = inPose(k, () => [d, 0].map((off) => {
        const g = new THREE.Object3D(); g.position.copy(h); g.position[axis] += off; table.add(g); table.updateMatrixWorld(true);
        const p = K.rootPoint(g, [0, 0, 0]), q = table.quaternion.clone(); table.remove(g); return { p, q: q.toArray() };
      }));
      return K.fromFloor(tl, l, at, { inRoot: true, via: [slid], durations: [0.9, 0.8], lift: [18, 0], ease: "power2.inOut",
        pose: (o) => { o.position.fromArray(end.p); o.quaternion.fromArray(end.q); } }) + 0.1;
    };
    /** Ring on leg i's shelf joint (steps 2) in the current pose. */
    const legRing = (i) => { const h = legs[i].userData.home; return K.rootPoint(table, [h.x, h.y + SCREW_Y[1], h.z]); }; // r13: from the table, as the leg may still lie on the floor
    /** The step camera, on the table's centre in pose k, from the front, a little toward side sx. */
    const look = (k, sx = 0.3) => K.camTo(inPose(k, mid), 0.6, { yaw: K.yawToward([sx, 0, 1]) });
    const LABEL = "4x<small>10118490</small>";
    /**
     * r13 (decision 2): parts waiting for a later step lie flat on the floor beside the work, in root, instead of hiding:
     * the top upside down behind it (its edges up, as step 1 lays it; step 4 lifts it from there), the legs along z on
     * the right, each in its own slot. reset() (K.unLay) hands them back.
     */
    // the top lies behind the work, just past where step 4 stands it on edge (z -37 to -34.5 there), so step 4 tips it up
    // about its near edge. Upside down about z, not x: its turn to step 4's pose is then a quarter turn, not a flip. Its
    // origin is its sheet's upper face, on the floor (the folded edges stand up)
    const TOP_FLOOR = [0, 0, -37 - (HD - T)], TOP_LIE = [0, 0, PI], LEG_POSE = ["side", "endN", "back", "back"];
    // each leg has its own floor slot, by leg number (r13: by list position, a leg moved slot from one task to the next)
    const waitOnFloor = (topWaits, legList) => {
      if (topWaits) K.layOut(root, [top], { at: [TOP_FLOOR[0], TOP_FLOOR[2]], lie: TOP_LIE });
      // each turned as the table's pose it is brought in has it (all lie along z), so its carry only lifts it across
      legList.forEach((l) => { const i = legs.indexOf(l); K.layOut(root, [l], { at: [WAIT_X + (3 - i) * 6, -H / 2], lie: POSE[LEG_POSE[i]] }); });
    };

    function final() {}
    const steps = [
      () => {
        flip(); top.position.set(0, H, 0); shelf.position.set(-52, H, 0); screwsIn([], []);
        legs.forEach((l, i) => { l.rotation.set(0, 0, PI / 2); l.position.set(26, H - 3.6, -26 - i * 5); });
        // r11 (audit: every box group in step 1): page 6 draws the 16 screws 10118490 with the parts; 2 rows of 8 in front
        // of the legs, each lying along z
        K.layOut(root, screws, { at: [14, 48], dx: 1.6, per: 8, dz: 2.4 });
        K.layOut(root, [layKey], { at: [36, 38], lie: "side" }); // r15: behind and right of the screw rows, its long arm along x
        K.dropIn([top, shelf, ...screws, layKey], { lift: 18, gap: 0.04 });
        K.setLabels([{ html: "1x", on: top }, { html: "1x", on: shelf }, { html: "4x", on: legs[0] }, { html: "16x<small>10118490</small>", at: [19.6, 1, 56.5] }, { html: "1x<small>100006</small>", at: [33.5, 1, 44.5] }]); // r16: both tags in front of their parts, within the audit's 6 cm (on the screws, and nearer the key, the tag hid them all, most on the phone)
        K.camTo([-12, 6, 14], 0.55); // r15: on the layout's centre (x -73 to 41, z -17 to 50); at [16, 6, 8] the phone cut the shelf off at the left
      },
      ({ st }) => {
        // manual 1: leg 0 (-x, front) to the shelf on its long edge; quarter turn onto its -x end; manual 2: leg 1
        top.visible = false; legs[2].visible = legs[3].visible = false;
        const done = st.tasks[1], a = nextIndex(done);
        screwsIn([], [...(done[0] ? [0] : []), ...(done[1] ? [1] : [])]);
        legs[0].visible = !!done[0]; legs[1].visible = !!done[1];
        // the leg this task fits waits on the floor too, and is carried in from there (r13)
        waitOnFloor(true, [3, 2, 1, 0].filter((i) => !legs[i].visible).map((i) => legs[i]));
        const tl = a >= 0 ? K.tl({ repeat: -1, repeatDelay: 1, delay: 0.3 }) : null;
        if (a === 0) {
          pose("side"); K.tasks([legRing(0), legRing(1)], done, a, 5);
          drive(tl, shelfScrews[0], bringLeg(tl, 0, 0.02, "z", 10, "side"));
        } else {
          const rings = inPose("endN", () => [legRing(0), legRing(1)]);
          if (a === 1) {
            pose("side"); const t = turns(tl, ["side", "endN"], 0);
            drive(tl, shelfScrews[1], bringLeg(tl, 1, t + 0.1, "x", 10, "endN"));
            K.tasks(rings, done, a, 5, { after: [tl, t] }); // placed for the pose the turn ends in
          } else { pose("endN"); K.tasks(rings, done, a, 5); }
        }
        look(a === 0 ? "side" : "endN", -1);
      },
      () => {
        // manual 2's arrow: back onto the long side, legs 0 and 1 on the floor; manual 3: legs 2 and 3 on top, 4 screws
        screwsIn([], [0, 1]);
        pose("endN"); waitOnFloor(true, [legs[3], legs[2]]);
        const tl = K.tl({ repeat: -1, repeatDelay: 1, delay: 0.3 });
        const t = turns(tl, ["endN", "back"], 0);
        drive(tl, [...shelfScrews[2], ...shelfScrews[3]], bringLeg(tl, 3, bringLeg(tl, 2, t + 0.1, "z", -10, "back"), "z", -10, "back"));
        K.setLabels([{ html: LABEL, at: [0, SHELF_Y, -HD - 8], parent: table, after: [tl, t] }]);
        look("back", -1); // r11: from the front-left, the feet toward the lower right as pages 9-11 draw them
      },
      () => {
        // manual 4: the top slid onto the leg ends and fixed to the 2 upper legs (2 and 3)
        screwsIn([], [0, 1, 2, 3]);
        pose("back");
        const tl = K.tl({ repeat: -1, repeatDelay: 1, delay: 0.3 });
        // r13 (decision 2): lifted from the floor where steps 2-3 left it (K.carry sets that start pose for the delay and each
        // loop), to 16 cm off the leg ends, then slid onto them
        top.position.y = H + 16;
        const C = K.carry(tl, top, { p: TOP_FLOOR, r: TOP_LIE }, { at: 0.02, duration: 1.0, lift: 6 });
        tl.fromTo(top.position, { y: H + 16 }, { y: H, duration: 0.9, ease: "power2.out", immediateRender: false }, C);
        drive(tl, [...topScrews[2], ...topScrews[3]], C + 1.0);
        // r15 (audit A6): once the top is over the leg ends (it named the screws while the top was carried in)
        K.setLabels([{ html: LABEL, at: [0, SCREW_Y[0], -HD - 8], parent: table, after: [tl, C] }]);
        look("back", -1); // r11: from the front-left, the feet toward the lower right as pages 9-11 draw them
      },
      () => {
        // manual 4's arrow: a half turn, legs 0 and 1 up; manual 5: the top to them, 4 screws
        screwsIn([2, 3], [0, 1, 2, 3]);
        pose("back");
        const tl = K.tl({ repeat: -1, repeatDelay: 1, delay: 0.3 });
        const t = turns(tl, ["back", "end", "side"], 0); // on round the same way as the first 2 turns (page 10's arrow)
        drive(tl, [...topScrews[0], ...topScrews[1]], t + 0.2);
        K.setLabels([{ html: LABEL, at: [0, SCREW_Y[0], HD + 8], parent: table, after: [tl, t] }]);
        look("side", -1);
      },
      () => {
        // manual 5's arrow: stood on its feet; manual 6: every screw tightened, checked square
        pose("side");
        const tl = K.tl({ repeat: -1, repeatDelay: 1.4, delay: 0.4 });
        const up = K.turnOver(tl, table, POSE.side, POSE.up, { at: 0, duration: 1.4, end: [0, 0] });
        // leg by leg, the camera on each leg's screw face: the back legs' screws face away from the front view (audit v121)
        K.follow(tl, 0.62, [0, 26, 0], 0.85, { yaw: 0 }); // each loop opens on the whole table again, not on the last leg
        let t = up + 0.6;
        legs.forEach((_, i) => {
          const list = [...topScrews[i], ...shelfScrews[i]];
          K.follow(tl, t, mid, 0.85, { yaw: K.yawToward([0.35 * CORNERS[i][0], 0, CORNERS[i][1]]) });
          K.tighten(tl, list, t, 0.28);
          t += list.length * 0.28 + 0.7;
        });
        // r15 (audit A6): once the table stands (it hung over the top's end pose during the turn)
        K.setLabels([{ html: "16x", at: [0, H + 8, 0], after: [tl, up] }]);
        K.camTo([0, 26, 0], 0.85);
      },
    ];
    return {
      root, spot: [0, 0.8, 0], view: 80, mat, reset, final, steps, decor: [],
      // r9 merge: key 100006 as p6 draws it upright (full size): the long arm 4.8 cm, the short 1.9, 3 mm across flats
      keySize: [4.8, 1.9, 0.17],
      // in the manual's order: the shelf, the 4 legs (their screws ride on them), the top
      pieces: () => [shelf, ...legs, top], center: [0, 26, 0], explode: 14,
      boxParts: [[top], [shelf], legs, screws, [layKey]], // r15: the key maps its step 1 model (the audit wants every tool row drawn)
      closeShot: [0, 26, 0, 0.95], badgeAt: [0, H + 12, 0], demoShadow: null,
    };
  }
  PRODUCTS.knarrevik.build = buildKnarrevik;
