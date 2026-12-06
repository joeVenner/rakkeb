  // =====================================================================
  // 3D kit
  // =====================================================================
  const VIEW_H = 100;
  const BASE_DIR = new THREE.Vector3(1, 0.82, 1.32).normalize();
  const K = { ok: false };
  try { initKit(); K.ok = true; } catch (err) {
    console.error("[Rakkeb] 3D unavailable", err);
    const fb = document.createElement("div"); fb.className = "fallback"; fb.id = "fallback";
    $("canvas-box").appendChild(fb);
  }

  function canvasTex(w, h, draw) {
    const c = document.createElement("canvas"); c.width = w; c.height = h;
    draw(c.getContext("2d"), w, h);
    // repeating: K.block's UVs are in world cm (r8), so they run past 1 on any face over 40 cm
    const t = new THREE.CanvasTexture(c); t.anisotropy = 4; t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
  }
  function rng(seed) { return () => ((seed = (seed * 16807) % 2147483647) / 2147483647); }
  function speckle(g, w, h, n, rgb, a) { const r = rng(11); for (let i = 0; i < n; i++) { g.fillStyle = `rgba(${rgb},${r() * a})`; g.fillRect(r() * w, r() * h, 2, 2); } }
  function woodTexture(hex, grain) {
    return canvasTex(256, 256, (g, w, h) => {
      g.fillStyle = hex; g.fillRect(0, 0, w, h);
      if (!grain) return;
      const r = rng(7);
      // tiles both ways (r8, the texture repeats every 40 cm): each wave has a whole number of periods across the width,
      // and a line near the top or bottom edge is drawn again one height over, so it carries on in the next tile
      // 50 lines a tile, 1 or 2 slow waves across it: the tile is 40 cm now, near the old texture's span on a panel
      for (let i = 0; i < 50; i++) {
        const y0 = r() * h, amp = 1.5 + r() * 4.5, f = (2 * Math.PI * (r() < 0.7 ? 1 : 2)) / w;
        g.strokeStyle = `rgba(90, 58, 24, ${(0.04 + r() * 0.09) * grain})`; g.lineWidth = 0.6 + r() * 1.6;
        [-h, 0, h].forEach((dy) => {
          if (Math.abs(y0 + dy - h / 2) > h / 2 + amp + 2) return;
          g.beginPath(); for (let x = 0; x <= w; x += 8) g.lineTo(x, y0 + dy + Math.sin(x * f + i) * amp); g.stroke();
        });
      }
    });
  }

  function initKit() {
    let box = $("canvas-box");
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setClearColor(0x000000, 0);
    box.prepend(renderer.domElement);
    renderer.domElement.setAttribute("aria-hidden", "true");
    const scene = new THREE.Scene();
    const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 1, 4000);
    scene.add(new THREE.AmbientLight(0xfff8ef, 0.46));
    const sun = new THREE.DirectionalLight(0xfff1dc, 0.5); sun.position.set(120, 260, 180); scene.add(sun);
    const fill = new THREE.DirectionalLight(0xe7ecff, 0.12); fill.position.set(-160, 80, -40); scene.add(fill);
    // real shadows from the sun: parts shade each other and the floor. The frustum is fitted to each product in use().
    renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    const SUN_DIR = sun.position.clone().normalize();
    // half the sun casts, half doesn't: shadows keep half the sunlight, so they read as soft shade, not black wedges
    const sunSoft = sun.clone(); sunSoft.intensity = sun.intensity * 0.45; sun.intensity *= 0.55; scene.add(sunSoft);
    sun.castShadow = true; scene.add(sun.target);
    const small = Math.min(window.innerWidth, window.innerHeight) < 700;
    sun.shadow.mapSize.set(small ? 1024 : 2048, small ? 1024 : 2048);
    sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.05;
    // invisible floor that only shows shadows (floor products; wall-mounted ones have nothing under them)
    const catcher = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShadowMaterial({ opacity: 0.13 }));
    catcher.rotation.x = -Math.PI / 2; catcher.receiveShadow = true; catcher.visible = false; scene.add(catcher);
    /** Every lit mesh receives and casts; flat basic-material decals (holes, rings, labels) do neither, and see-through parts (glass) don't cast: the shadow map ignores opacity. */
    const castsShadow = (root) => root.traverse((o) => { if (o.isMesh && !o.material.isMeshBasicMaterial) { o.castShadow = !o.material.transparent; o.receiveShadow = true; } });
    const ramp = new THREE.DataTexture(new Uint8Array([150, 200, 240]), 3, 1, THREE.LuminanceFormat);
    ramp.minFilter = ramp.magFilter = THREE.NearestFilter; ramp.needsUpdate = true;
    /**
     * r8: the toon ramp lights faces up to 90° past the sun, and r128 multiplies the cast shadow onto that light, so a
     * face turned away from the sun showed other parts' shadows (RAST step 3's left side). The shadow now fades in only
     * where the face turns towards the sun (dotNL > 0); past it the ramp's dark band is the shade.
     */
    const SHADOW_LINE = "directLight.color *= all( bvec2( directLight.visible, receiveShadow ) ) ? getShadow( directionalShadowMap[ i ], directionalLightShadow.shadowMapSize, directionalLightShadow.shadowBias, directionalLightShadow.shadowRadius, vDirectionalShadowCoord[ i ] ) : 1.0;";
    const litChunk = THREE.ShaderChunk.lights_fragment_begin.includes(SHADOW_LINE)
      ? THREE.ShaderChunk.lights_fragment_begin.replace(SHADOW_LINE, "directLight.color *= all( bvec2( directLight.visible, receiveShadow ) ) ? mix( 1.0, getShadow( directionalShadowMap[ i ], directionalLightShadow.shadowMapSize, directionalLightShadow.shadowBias, directionalLightShadow.shadowRadius, vDirectionalShadowCoord[ i ] ), smoothstep( 0.0, 0.12, dot( geometry.normal, directLight.direction ) ) ) : 1.0;")
      : null;
    if (!litChunk) console.warn("[Rakkeb] toon shadow patch did not match this three.js; back faces keep cast shadows");
    const frontShadow = (shader) => { shader.fragmentShader = shader.fragmentShader.replace("#include <lights_fragment_begin>", litChunk); };
    const toon = (color, map) => { const m = new THREE.MeshToonMaterial({ color, gradientMap: ramp, map: map || null }); if (litChunk) m.onBeforeCompile = frontShadow; return m; };

    // ---------- textures ----------
    const plasterTex = (hex) => canvasTex(512, 512, (g, w, h) => { g.fillStyle = hex; g.fillRect(0, 0, w, h); speckle(g, w, h, 6000, "120,100,75", 0.07); });
    const linenTex = (hex) => canvasTex(256, 256, (g, w, h) => {
      g.fillStyle = hex; g.fillRect(0, 0, w, h);
      for (let y = 0; y < h; y += 3) { g.fillStyle = `rgba(0,0,0,${0.02 + (y % 9 === 0 ? 0.02 : 0)})`; g.fillRect(0, y, w, 1); }
      for (let x = 0; x < w; x += 3) { g.fillStyle = "rgba(255,255,255,0.04)"; g.fillRect(x, 0, 1, h); }
    });
    const shadowTex = canvasTex(256, 256, (g, w, h) => {
      const gr = g.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
      gr.addColorStop(0, "rgba(60,44,30,0.32)"); gr.addColorStop(0.6, "rgba(60,44,30,0.1)"); gr.addColorStop(1, "rgba(60,44,30,0)");
      g.fillStyle = gr; g.fillRect(0, 0, w, h);
    });

    const M = {
      metal: toon(0xc9cdd0), steel: toon(0x7b8085), plastic: toon(0x3a3633), nylon: toon(0xe6e1d6), beech: toon(0xd9b98a),
      amber: toon(0xc98a3a), charcoal: toon(0x2f2b28), glass: toon(0xdfe7e6), glove: toon(0xe7d8c6), // glove: the pressing fingertip
      lidRed: toon(0xa8432a), lidGreen: toon(0x5d7a64), lidOchre: toon(0xc9a046), lidCream: toon(0xe9dcc4),
      plaster: toon(0xffffff, plasterTex("#ece3d4")),
      linen: toon(0xffffff, linenTex("#d9cdb8")), sageFab: toon(0xffffff, linenTex("#8f9c80")),
      throwFab: toon(0xffffff, linenTex("#c9a983")),
      oakSolid: toon(0xffffff, woodTexture("#c9a77c", 1)), clayPot: toon(0xb8774f), leaf: toon(0x6b7f58), leaf2: toon(0x56693f),
      shade: toon(0xf4ecdc), terracotta: toon(0xb5603a), book1: toon(0x5d7a64), book2: toon(0xd9c3a0), book3: toon(0x8a5a3b),
      artA: toon(0xc9a46a), graphite: new THREE.MeshBasicMaterial({ color: 0x3a3632 }), hole: new THREE.MeshBasicMaterial({ color: 0x2a2421 }),
      edge: new THREE.LineBasicMaterial({ color: 0x1b1b1a, transparent: true, opacity: 0.28 }),
      ring: new THREE.MeshBasicMaterial({ color: 0xc4532c, side: THREE.DoubleSide }),
      ringOk: new THREE.MeshBasicMaterial({ color: 0x3e6a4d, side: THREE.DoubleSide }),
      arrow: new THREE.MeshBasicMaterial({ color: 0xc4532c }),
      hit: new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false }),
      // half strength: the sun's real shadow does the rest, this only adds soft contact shade under the object
      shadow: new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false, opacity: 0.5 }),
    };
    M.glass.transparent = true; M.glass.opacity = 0.85;

    const withEdges = (geo, mat, angle = 28) => { const m = new THREE.Mesh(geo, mat); m.add(new THREE.LineSegments(new THREE.EdgesGeometry(geo, angle), M.edge)); return m; };
    /**
     * Box UVs in world centimetres (r8): on each face u runs along its longer side and v across it, 40 cm to a texture
     * tile, so the grain runs along a leg or rail and keeps one scale on every face (the default 0..1 per face stretched
     * a 40 cm leg's grain and squashed it across a 1.6 cm edge).
     */
    const GRAIN_CM = 40;
    function worldUVs(geo) {
      // per vertex, by its normal (a box's normals are square to its faces): works with segmented boxes too (LACK coffee legs)
      const pos = geo.attributes.position, nor = geo.attributes.normal, uv = geo.attributes.uv; geo.computeBoundingBox();
      const size = geo.boundingBox.getSize(new THREE.Vector3()).toArray(), get = (attr, i) => [attr.getX(i), attr.getY(i), attr.getZ(i)];
      for (let i = 0; i < pos.count; i++) {
        const nv = get(nor, i).map(Math.abs), n = nv.indexOf(Math.max(...nv)), p = get(pos, i);
        let [a, b] = [0, 1, 2].filter((k) => k !== n);
        if (size[b] > size[a]) [a, b] = [b, a];
        uv.setXY(i, p[a] / GRAIN_CM, p[b] / GRAIN_CM);
      }
      uv.needsUpdate = true; return geo;
    }
    const block = (w, h, d, mat) => withEdges(worldUVs(new THREE.BoxGeometry(w, h, d).translate(0, h / 2, 0)), mat);
    const plain = (geo, mat) => new THREE.Mesh(geo, mat);
    /**
     * A plastic drawer runner screwed to a cabinet side (RAST manual 1, part 10118286): a rail the drawer rides on,
     * a thin flange against the side and screw lugs through it. Local frame: x = 0 on the side's inner face, `dir`
     * (+1 / -1) points into the cabinet, y = 0 is the rail's middle, z along the runner. Screw heads sit at x = dir * lugDepth,
     * y = 0.9 at each lug z, so a screw from K.placedScrew lands on a lug.
     * @param {number} len runner length (cm)
     * @param {number} dir +1 or -1: which way x points into the cabinet
     * @param {number[]} lugs z of each lug (the manual draws 4; 2 take screws)
     * @param {{ lugDepth?: number }} [opts] how far each lug stands in from the side (default 1.6); the screw heads sit
     *   at x = dir * lugDepth (r9: RAST's lugs are 0.9 deep, so its 15 mm screws 146113 reach the side)
     */
    const runner = (len, dir, lugs, { lugDepth = 1.6 } = {}) => {
      const g = new THREE.Group(), X = (a, w) => dir * (a + w / 2); // centre of a span [a, a + w] measured into the cabinet
      const body = withEdges(new THREE.BoxGeometry(1.6, 1, len), M.nylon, 30); body.position.set(X(0, 1.6), -0.4, 0); g.add(body);
      const groove = plain(new THREE.BoxGeometry(0.05, 0.35, len - 1), M.hole); groove.position.set(X(1.6, 0.05), -0.4, 0); g.add(groove); // the channel the drawer side rides in
      const flange = withEdges(new THREE.BoxGeometry(0.5, 1.4, len), M.nylon, 30); flange.position.set(X(0, 0.5), 0.8, 0); g.add(flange);
      lugs.forEach((z) => {
        const lug = withEdges(new THREE.CylinderGeometry(0.75, 0.75, lugDepth, 16).rotateZ(PI / 2), M.nylon, 30); lug.position.set(X(0, lugDepth), 0.9, z); g.add(lug);
      });
      g.userData.lugDepth = lugDepth;
      return g;
    };
    /**
     * Foot cap for a steel L-angle upright (HYLLIS 157476): a triangular foot under the angle's end and an L-shaped
     * plug that pushes up inside it. The angle's outer corner is at the origin, its flanges run towards -sx (x) and
     * -sz (z), each `f` wide; the foot spans y 0..h and the plug rises above it.
     */
    const angleCap = (f, h, sx, sz, mat = M.plastic) => {
      const g = new THREE.Group(), e = f + 0.5; // hypotenuse clear of the flange tips (review v96)
      const tri = new THREE.Shape([new THREE.Vector2(0.1 * sx, 0.1 * sz), new THREE.Vector2(-sx * e, 0.1 * sz), new THREE.Vector2(0.1 * sx, -sz * e)]);
      // shape (x, z) extruded along +z, then turned so the extrusion runs down y: lift it back to y 0..h
      const foot = withEdges(new THREE.ExtrudeGeometry(tri, { depth: h, bevelEnabled: false }).rotateX(PI / 2).translate(0, h, 0), mat, 30); g.add(foot);
      [[f - 0.4, 0.3, -sx * (f / 2 + 0.2), -sz * 0.55], [0.3, f - 0.4, -sx * 0.55, -sz * (f / 2 + 0.2)]].forEach(([w, d, x, z]) => {
        const plug = withEdges(new THREE.BoxGeometry(w, 1.2, d).translate(0, h + 0.6, 0), mat, 30); plug.position.set(x, 0, z); g.add(plug);
      });
      return g;
    };
    /** A pencil cross on a surface (flat in local xy). Tagged `mark`: drawn on by scaling up, the one part the audit lets grow from 0. */
    const pencilMark = (len = 1.8) => {
      const g = new THREE.Group(); g.userData.mark = true;
      [PI / 4, -PI / 4].forEach((r) => { const m = plain(new THREE.PlaneGeometry(0.22, len), M.graphite); m.rotation.z = r; g.add(m); });
      return g;
    };
    const woodMat = (f) => toon(0xffffff, woodTexture(f.color, f.grain));

    class Helix extends THREE.Curve {
      constructor(r, len, turns) { super(); this.r = r; this.len = len; this.turns = turns; }
      getPoint(t, target = new THREE.Vector3()) { const a = t * this.turns * PI * 2; return target.set(this.r * Math.cos(a), (t - 0.5) * this.len, this.r * Math.sin(a)); }
    }
    /**
     * Double-threaded screw (LACK 115980): centred on the origin, axis along y, a collar at the joint. Sizes (r9) from the
     * LACK side table's parts page (p1, drawn 1:1; the coffee table's p3 draws the same 63.4 mm on an A4 page): 6.3 cm
     * tip to tip, crests 7 mm across (`threadR` 0.35) on a 4.9 mm core, a collar 8 mm across (`collarR` 0.4), crests
     * every 2.9 mm (`pitch`). It was 7.5 cm, with crests 10 mm and a 19 mm collar.
     */
    function dowel({ len = 6.3, threadR = 0.35, collarR = 0.4, pitch = 0.29 } = {}) {
      const g = new THREE.Group(), half = len / 2, TIP = 0.5, COLLAR = 0.3, tube = 0.08, core = threadR * 0.7;
      g.add(withEdges(new THREE.CylinderGeometry(core, core, len - 2 * TIP, 14), M.metal, 60));
      [[half - TIP / 2, 0], [-(half - TIP / 2), PI]].forEach(([y, r]) => { const t = withEdges(new THREE.ConeGeometry(core, TIP, 14), M.metal, 60); t.position.y = y; t.rotation.x = r; g.add(t); });
      // each half's thread, from the collar to the start of the tip
      const run = half - COLLAR / 2 - TIP * 0.6;
      [-1, 1].forEach((s) => { const th = plain(new THREE.TubeGeometry(new Helix(threadR - tube, run, run / pitch), 140, tube, 5), M.steel); th.position.y = s * (COLLAR / 2 + run / 2); g.add(th); });
      g.add(withEdges(new THREE.CylinderGeometry(collarR, collarR, COLLAR, 24), M.metal, 60));
      g.userData.screwLike = true; // double-ended: the audit counts it as drawn (screw and dowel)
      // read by addHoles once placed (K.placedFitting): a pilot hole in each part an end goes into, as for woodDowel (v123)
      g.userData.pitch = pitch; // read by threadTurns (r8) and the kits' hand-turn counts
      g.userData.len = len; g.userData.r = threadR; // tip to tip; the hole's radius (1.15 r = 0.4) reads like the pre-drilled holes
      return g;
    }
    /**
     * A knurled disc or ring (r9, shared by VITTSJÖ's feet 122158 and LINNMON's adjustable feet): a cylinder of radius r
     * and height h, centred on the origin, whose rim vertices alternate between r and 0.95 r over n ridges, with its
     * normals recomputed. Returns the geometry: wrap it in withEdges(geo, mat, 50), so only the ridges' 50° edges draw.
     */
    function knurled(r, h, n = 24) {
      // the ridges alternate on 2n rim vertices from the x axis, which lines up with the cylinder's own vertices only
      // for an even n (review)
      n += n % 2;
      const geo = new THREE.CylinderGeometry(r, r, h, n * 2, 1), p = geo.attributes.position;
      for (let i = 0; i < p.count; i++) {
        const x = p.getX(i), z = p.getZ(i);
        if (Math.hypot(x, z) < r * 0.5) continue; // the cap centres stay put
        const seg = Math.round(Math.atan2(z, x) / (PI / n)), k = ((seg % 2) + 2) % 2 ? 0.95 : 1;
        p.setX(i, x * k); p.setZ(i, z * k);
      }
      geo.computeVertexNormals(); return geo;
    }
    /** Wooden dowel (fluted beech peg): centred on the origin, axis along y. Placed with placedFitting, tapped in with driveIn(..., null). */
    function woodDowel(len = 3, r = 0.4) {
      const g = new THREE.Group();
      g.add(withEdges(new THREE.CylinderGeometry(r, r, len - 0.3, 12), M.beech, 60));
      [-1, 1].forEach((s) => { const c = withEdges(new THREE.CylinderGeometry(s > 0 ? r * 0.7 : r, s > 0 ? r : r * 0.7, 0.15, 12), M.beech, 60); c.position.y = s * (len / 2 - 0.075); g.add(c); });
      // fluting: the glue grooves along a real dowel
      for (let k = 0; k < 3; k++) { const a = (k * 2 * PI) / 3, f = plain(new THREE.BoxGeometry(0.05, len - 0.6, 0.05), M.hole); f.position.set(r * Math.cos(a), 0, r * Math.sin(a)); g.add(f); }
      g.userData.fitting = "dowel"; // read by the dev audit
      g.userData.len = len; g.userData.r = r; // read by addHoles: a dowel's two holes
      return g;
    }
    /**
     * Cam lock: its face at y = 0 (flush with the part), body along -y. The slot and the arrow sit on an inner group
     * (`userData.spin`) that lockCams turns, so the turn is about the cam's own axis whatever its rotation.
     */
    function camLock(r = 0.75) {
      const g = new THREE.Group(), spin = new THREE.Group(); g.add(spin);
      // face 0.04 proud of the part: a face exactly on the panel's surface z-fights and disappears
      spin.add(withEdges(new THREE.CylinderGeometry(r, r, 1, 24).translate(0, -0.46, 0), M.metal, 60));
      const slot = plain(new THREE.BoxGeometry(r * 1.3, 0.06, r * 0.22), M.hole); slot.position.y = 0.06; spin.add(slot);
      const mark = plain(new THREE.ConeGeometry(r * 0.22, r * 0.4, 3).rotateZ(-PI / 2).rotateX(PI / 2), M.hole); mark.position.set(r * 0.7, 0.07, 0); mark.scale.y = 0.15; spin.add(mark);
      g.userData.spin = spin; g.userData.locked = -PI * 0.6; // a little over a quarter turn grips the cam bolt
      g.userData.r = r; // read by addHoles: the cam's bore
      g.userData.fitting = "cam";
      return g;
    }
    /**
     * Plug or pin: a round cap at y = 0 with its body along -y, pushed in by hand (driveIn(..., null)).
     * r18: `cap` is the cap's radius (default 1.8 r; BILLY's pin 151705 has a 13.5 mm cap on a 4 mm shank) and `capDepth`
     * its height (default 0.3). A cap deeper than 0.3 (TEODORES's spacer 139369, a 1 cm collar on its spigot) is recorded
     * in `userData.capDepth`, and addHoles looks for the part under the cap's underside, not just under its origin.
     */
    function plug(len = 1.2, r = 0.35, mat = M.plastic, { cap = null, capDepth = 0.3 } = {}) {
      const g = new THREE.Group(), cr = cap ?? r * 1.8;
      g.add(withEdges(new THREE.CylinderGeometry(cr, cr, capDepth, 16).translate(0, -capDepth / 2, 0), mat, 60));
      g.add(withEdges(new THREE.CylinderGeometry(r, r * 0.8, len, 12).translate(0, -capDepth - len / 2, 0), mat, 60));
      g.userData.fitting = "plug";
      g.userData.r = r; // read by addHoles: the hole it is pushed into (v120)
      if (capDepth > 0.3) g.userData.capDepth = capDepth;
      return g;
    }
    /**
     * Any screw-like part (screw, dowel, cam lock, plug) with its assembled pose recorded, for driveIn / lockCams / seatScrews.
     * Same pos / rot / out rules as placedScrew.
     */
    function placedFitting(model, parent, pos, rot, out) {
      model.userData.home = pos; model.userData.rot = rot; model.userData.out = out;
      model.position.fromArray(pos); model.rotation.set(...rot); parent.add(model); return model;
    }
    /**
     * r18: marks `part` as hardware fixed to the undrawn wall (a wall bracket screwed on before the unit is pushed back:
     * BILLY manual 9). It is a fitting of kind `kind` (`userData.fitting`, default "bracket"), and `userData.wallMount`
     * tells the dev audit the wall holds it, so it may touch nothing drawn while the unit is away. Returns the part.
     */
    function wallMount(part, { kind = "bracket" } = {}) { part.userData.fitting = kind; part.userData.wallMount = true; return part; }
    /**
     * Presses cam locks in one after another from `at` and turns each to its locked angle with the step's tool
     * (a screwdriver unless `tool` says otherwise). Hidden until their turn, like driveIn.
     */
    /**
     * `userData.driven` for the dev audit: times on `tl` that follow it when a tween added later at a negative position
     * shifts every child (NISSAFORS's trays, v113). `anchor` is any tween already in `tl`; all children shift alike.
     */
    function liveDriven(tl, anchor, times) {
      const d = { tl };
      if (!anchor) return Object.assign(d, times);
      const base = anchor.startTime();
      Object.keys(times).forEach((k) => Object.defineProperty(d, k, { get: () => anchor.startTime() - base + times[k], enumerable: true }));
      return d;
    }
    /**
     * r12 (E11): records a drive or turn for the dev audit. `userData.driven` stays the latest record (its readers expect
     * one); `userData.drivenAll` lists every record on live timelines, so a handTurn then a tighten keeps both.
     */
    function noteDriven(s, e, { asDriven = true } = {}) {
      if (asDriven) s.userData.driven = e;
      s.userData.drivenAll = (s.userData.drivenAll || []).filter((x) => x.tl.parent && x !== e);
      s.userData.drivenAll.push(e);
      return e;
    }
    function lockCams(tl, list, at = 0, gap = 0.45, tool = "phillips") {
      if (tool) at = Math.max(at, toolFree.get(tl) || 0); // shares the tool queue with driveIn
      list.forEach((c, k) => {
        const h = c.userData.home, o = c.userData.out, t = at + k * gap, spin = c.userData.spin, turn = Math.max(0.3, Math.min(0.6, gap - 0.05));
        // r12 (E3): the tool's exit along the axis comes out of the same window, so the cam turns a little faster
        const turnD = tool ? turn - exitFor(turn) : turn;
        c.visible = false; spin.rotation.y = 0;
        tl.set(c, { visible: true }, t);
        const e = Object.assign(liveDriven(tl, tl.recent(), { start: t, t: t + 0.25 + turnD, mid: t + 0.25 + turnD / 2, hide: t + 0.25 + turn }), { by: tool || "hand" }); // the dev audit: tool on the cam mid-turn
        noteDriven(c, e);
        tl.fromTo(c.position, { x: h[0] + o[0], y: h[1] + o[1], z: h[2] + o[2] }, { x: h[0], y: h[1], z: h[2], duration: 0.25, ease: "power2.out", immediateRender: false }, t)
          .fromTo(spin.rotation, { y: 0 }, { y: c.userData.locked, duration: turnD, ease: "power1.inOut", immediateRender: false }, t + 0.25);
        // the tool rides on the cam's outer group and turns by the same angle as the cam
        if (tool) { turnTool(tl, c, t + 0.25, t + 0.25 + turn, tool, c.userData.locked, { spin: turnD, ease: "power1.inOut" }); toolFree.set(tl, t + 0.25 + turn); }
      });
      return tl;
    }
    /**
     * A screw with its assembled pose recorded, for driveIn / seatScrews.
     * @param parent group it belongs to; pos is in that group's space
     * @param rot Euler [x, y, z] that points the shaft into the part: shaft -y [0,0,0], +y [PI,0,0],
     *   -x [0,0,-PI/2], +x [0,0,PI/2], -z [PI/2,0,0], +z [-PI/2,0,0]
     * @param out offset it starts from before it is driven, usually 3 cm back along the shaft
     * @param drive "hex" for screws the manual turns with an Allen key (default: Phillips cross)
     */
    function placedScrew(parent, len, r, pos, rot, out, drive, opts) { return placedFitting(screw(len, r, drive, opts), parent, pos, rot, out); }
    /** Shows placed screws and fittings at their assembled pose (cam locks turned to locked); call from reset(). */
    function seatScrews(list) {
      list.forEach((s) => { delete s.userData.proud; s.visible = true; s.position.fromArray(s.userData.home); s.rotation.set(...s.userData.rot); if (s.userData.spin) s.userData.spin.rotation.y = s.userData.locked; });
    }
    /**
     * Drives placed screws in one after another from `at`; each stays hidden until its turn, so none hover.
     * The step's tool (from its catalogue `tools`: allen, else phillips) rides on each head and turns it in.
     * Pass tool = null for screws driven by hand, or "allen" / "phillips" / "flat" to override the step's tools.
     * `{ stopShort: d }` (round 6): each screw stops d cm short of home, its head proud (NISSAFORS manual 5-6 leave them
     * loose), and is tagged `userData.proud` until a later K.tighten on the same step drives it home. Its hole stays
     * shown (not seated). seatScrews (reset) clears the tag.
     */
    const toolFree = new WeakMap(); // timeline -> when its tool is free again (one tool can't drive two screws at once)
    /** One hand, one fitting at a time: by hand, the next fitting starts only once the fingertip has pushed the last one home (v119). */
    const pressGap = (gap, tool = stepTool()) => (tool ? gap : Math.max(gap, 0.4)); // undefined: the step's tool, as driveIn's default
    /**
     * `keyGrip: "long"` (r8): the Allen key's long arm goes in these screws, the short arm is the handle (NISSAFORS 5).
     * r18: `key: { shape, size }` turns these screws with that Allen key, each field falling back to the build's
     * `keyShape` / `keySize`; `tilt: { by, toward }` (or a function of the screw) angles the tool off the axis (turnTool).
     */
    function driveIn(tl, list, at = 0, gap = 0.45, tool = stepTool(), { stopShort = 0, keyGrip = null, bit = false, key = null, tilt = null } = {}) {
      if (tool) at = Math.max(at, toolFree.get(tl) || 0); // a second driveIn on the same timeline waits for the tool
      gap = pressGap(gap, tool);
      list.forEach((s, k) => {
        const o = s.userData.out, t = at + k * gap, h = stopShort ? proudPoint(s, stopShort) : s.userData.home;
        if (stopShort) s.userData.proud = stopShort; else delete s.userData.proud; // set at build time: the timeline repeats
        if (keyGrip) s.userData.keyGrip = keyGrip; else delete s.userData.keyGrip;
        setBit(s, bit);
        s.visible = false;
        tl.set(s, { visible: true }, t);
        const anchor = tl.recent(), o0 = s.userData.home; // it starts from the same place either way: home + out
        const start = { x: o0[0] + o[0], y: o0[1] + o[1], z: o0[2] + o[2] };
        if (!tool) {
          const dur = 0.4;
          noteDriven(s, Object.assign(liveDriven(tl, anchor, { start: t, t: t + dur, mid: t + dur / 2 }), { by: "hand" })); // the dev audit: seat time, mid-push
          tl.fromTo(s.position, start, { x: h[0], y: h[1], z: h[2], duration: dur, ease: "power2.out", immediateRender: false }, t);
          press(tl, s, t, dur, s.userData.pressDir || o); // by hand: a fingertip pushes it home (plugs, clips, dowels; v118)
          return;
        }
        // one tool can't turn two screws: it moves on after `gap`, so this screw's approach, turn and the tool's exit
        // all fit in its window (the last one keeps 0.75 s, as before). The next screw starts when it did before r12, but
        // this one seats at `work`, before the exit, not at the end of its window
        const turnEnd = k < list.length - 1 ? at + (k + 1) * gap : t + 0.75, W = turnEnd - t;
        const work = Math.max(0.1, Math.min(0.65, W - exitFor(W)));
        // r12 (E2): the tool rides on the head without turning until the tip reaches the part's face (the screw's shaft
        // length from home), then turns over the travel left: the engaged length (no more than the thread) over the pitch
        const outLen = Math.hypot(o[0], o[1], o[2]), L = s.userData.fastener ? entryDepth(s) : outLen;
        const reachIn = Math.min(outLen, L), approach = outLen - reachIn, D = Math.max(0, reachIn - stopShort);
        const ta = approach > 0.05 && D > 0.01 ? work * Math.min(0.5, Math.max(0.2, approach / (approach + D))) : 0, tt = work - ta;
        const f = outLen > 1e-6 ? reachIn / outLen : 0, entry = { x: o0[0] + o[0] * f, y: o0[1] + o[1] * f, z: o0[2] + o[2] * f };
        if (ta > 0) tl.fromTo(s.position, start, { ...entry, duration: ta, ease: "power1.inOut", immediateRender: false }, t);
        tl.fromTo(s.position, ta > 0 ? entry : start, { x: h[0], y: h[1], z: h[2], duration: tt, ease: THREAD_EASE, immediateRender: false }, t + ta);
        const engaged = Math.min(D, s.userData.threadLen || D), turns = D > 0.01 ? Math.max(0.5, Math.min(spinMax(tt), engaged / (s.userData.pitch || WOOD_PITCH))) : 0;
        const times = turnTool(tl, s, t, turnEnd, tool, -2 * PI * turns, { from: t + ta, spin: tt, ease: THREAD_EASE, key, tilt });
        noteDriven(s, Object.assign(liveDriven(tl, anchor, { start: t, t: t + work, mid: t + ta + tt / 2, from: t + ta, hide: times.hide }), { by: tool, turns, ease: THREAD_EASE })); // the dev audit: seat time, mid-turn
        toolFree.set(tl, turnEnd); // free only once the turn and the exit end
      });
      return tl;
    }
    /**
     * `bit` (r11, E3) on driveIn and tighten: `true` sizes the screwdriver's tip to the screw's own recess (the cross or slot
     * K.screw cuts, `userData.recessR`), a number is the tip radius in cm. Unset, the tip is the shared default (0.17 cm).
     * KNAGGLIG p2-p3 draw a bigger Phillips bit in 108363 than in 108560.
     */
    function setBit(s, bit) {
      const r = bit === true ? s.userData.recessR : typeof bit === "number" ? bit : 0;
      if (r) s.userData.bit = r; else delete s.userData.bit;
    }
    /**
     * r12 (E2): how deep a placed screw's tip sits in the parts at home: its length less the gap from the head to the
     * first shown part face along the shaft (a cam bolt's head stands 2.8 cm proud, RAST p8). The ray starts 1 cm behind
     * the head, so a sunk head still finds its own part's face. Fittings and tools are not parts. Its length when no
     * part is there yet.
     */
    const entryRay = new THREE.Raycaster();
    function entryDepth(s) {
      const L = s.userData.fastener;
      if (!active || !s.parent || !s.userData.home) return L;
      const d = entryGap(s, false);
      if (Number.isFinite(d)) return Math.max(0, Math.min(L, L - d));
      // r12 review: nothing shown is there. The part it goes into may arrive in this same step (hidden until its turn, or
      // still lifted by K.dropIn when the build calls driveIn): look again with the parts as assembled, the step's
      // dropIn tweens at their ends and hidden parts counted, then put them back
      // (each tween's start time put back too: the root timeline re-aligns a child whose progress is set, losing its stagger)
      const drops = live.filter((x) => x && x.data === "dropIn" && x.progress && x.progress() < 1), was = drops.map((x) => [x.progress(), x.startTime()]);
      drops.forEach((x) => x.progress(1, true));
      const d2 = entryGap(s, true);
      drops.forEach((x, i) => { x.progress(was[i][0], true); x.startTime(was[i][1]); });
      active.root.updateMatrixWorld(true);
      return Number.isFinite(d2) ? Math.max(0, Math.min(L, L - d2)) : L;
    }
    /** The gap from a placed screw's head (at home) to the first part face along its shaft, Infinity if none (entryDepth). */
    function entryGap(s, hidden) {
      const L = s.userData.fastener, h = s.userData.home, rot = s.userData.rot;
      s.parent.updateWorldMatrix(true, false); active.root.updateMatrixWorld(true);
      const head = s.parent.localToWorld(new THREE.Vector3().fromArray(h));
      const q = s.parent.getWorldQuaternion(new THREE.Quaternion()).multiply(new THREE.Quaternion().setFromEuler(rot ? new THREE.Euler(...rot) : s.rotation)); // a wall screw sets its rotation directly
      const dir = new THREE.Vector3(0, -1, 0).applyQuaternion(q), solids = [];
      active.root.traverse((m) => {
        if (!m.isMesh || m.material === M.hole || m.material.isMeshBasicMaterial) return;
        for (let p = m; p && p !== active.root; p = p.parent) if ((!hidden && !p.visible) || p.userData.tool || p.userData.fastener || p.userData.fitting || p.userData.screwLike || p.userData.nut || p.userData.bolt) return;
        solids.push(m);
      });
      entryRay.set(head.clone().addScaledVector(dir, -1), dir); entryRay.far = L + 1;
      const n = new THREE.Vector3();
      const hit = entryRay.intersectObjects(solids, false).find((x) => x.face && n.copy(x.face.normal).transformDirection(x.object.matrixWorld).dot(dir) < 0);
      let d = hit ? hit.distance - 1 : Infinity;
      // r12 review: a wall screw on a floor product (KALLAX, HYLLIS) names how far its head (home) stands off the undrawn wall
      if (s.userData.wallGap !== undefined) d = Math.min(d, s.userData.wallGap);
      // a wall product: the wall behind root z = 0 isn't drawn, but a wall screw's tip goes into it there (BEKVÄM 5)
      if (active.spot[1] > 1) {
        const inv = new THREE.Matrix4().copy(active.root.matrixWorld).invert(), hz = head.clone().applyMatrix4(inv).z, dz = dir.clone().transformDirection(inv).z;
        if (dz < -1e-3 && hz > 0) d = Math.min(d, hz / -dz);
      }
      return d;
    }
    /** Where a screw left `d` cm short of home stands: back along its `out` (the side it is driven in from). */
    function proudPoint(s, d) {
      const h = s.userData.home, o = new THREE.Vector3().fromArray(s.userData.out).normalize();
      return [h[0] + o.x * d, h[1] + o.y * d, h[2] + o.z * d];
    }
    // one shared screwdriver (Phillips or flat) and Allen key; each rides as a child of the screw it is turning
    const drivers = {};
    /**
     * The shared driver for `kind`, shaped for screw `s` (r8): `keyGrip: "long"` (the build's, or the screw's from
     * driveIn) puts the key's long arm in the screw with the short arm as the handle (NISSAFORS manual 5); a build's
     * `keyShape: "crank"` draws the Z-shaped key (KALLAX 100001, page 10). Each shape is its own cached tool.
     * r18: `key` ({ shape, size }, from a driveIn / tighten / driveFollow `key` option) is this drive's own Allen key; each
     * field left out falls back to the build's `keyShape` / `keySize` (TEODORES turns with 108490 in step 3 and 100001 in
     * step 8). `shape`: "crank" for the Z key, "L" for the plain one.
     */
    function driverFor(kind, s = null, key = null) {
      // a build with `keyExtension: true` turns its Allen screws with the key slotted into the box's plastic handle (RAST 121030)
      const allen = kind === "allen", ext = allen && !!(active && active.keyExtension);
      const grip = allen && ((s && s.userData.keyGrip) || (active && active.keyGrip)) === "long" ? "long" : "short";
      const shape = key && key.shape ? key.shape : active && active.keyShape;
      const crank = allen && shape === "crank";
      // r9: a build's `keySize` ([long, short, hexR], cm) is its own key; each size is its own cached tool
      const size = allen && key && key.size ? key.size : allen && active && active.keySize ? active.keySize : null;
      // r11: a build's `keyExtLen` (cm) is its extension's length (121030 is 8.6, step stool p3, RAST p7); in the cache key
      const extLen = ext && active.keyExtLen ? active.keyExtLen : 11;
      // r11 (E3): a screw's `userData.bit` (driveIn / tighten `bit`) sizes the Phillips or flat tip to its recess
      const bit = !allen && s && s.userData.bit ? s.userData.bit : 0;
      const id = allen ? ["allen", ext ? "ext" + extLen : "", grip === "long" ? "long" : "", crank ? "crank" : "", size ? size.join("x") : ""].filter(Boolean).join("+") : bit ? `${kind}+bit${bit.toFixed(3)}` : kind;
      if (!drivers[id]) { drivers[id] = allen ? allenKey(1.3, M.steel, ext, { grip, crank, size, extLen }) : screwdriver(0.6, kind === "flat", { bit }); castsShadow(drivers[id]); } // steel: a dark key vanishes on black finishes
      return drivers[id];
    }
    /** The tool the current guided step names in its catalogue `tools` list, or null when it is done by hand. */
    function stepTool() {
      // tool ids carry product suffixes (allenS, allenN, allenD are each product's own key)
      const t = K.stepTools || [], has = (p) => t.some((x) => x.startsWith(p));
      return has("allen") ? "allen" : has("phillips") ? "phillips" : has("flat") ? "flat" : null;
    }
    /**
     * Seats the tool on screw `s` (tip on the head, handle back along the shaft) from t to end, turning it clockwise
     * as seen from the head. The screw's own local +y is the handle direction, so the tool follows any drive-in slide.
     */
    /**
     * Turns that drive fitting `s` in by `travel` cm (default its `out` length): travel / pitch (r8), the pitch from the
     * fitting's thread (K.screw, K.dowel), else 0.25 cm for a wood screw. At least 1.5 turns, at most `max`.
     */
    const WOOD_PITCH = 0.25;
    function threadTurns(s, travel = null, max = 8, pitch = null) {
      const o = s.userData.out, run = travel ?? (o ? Math.hypot(o[0], o[1], o[2]) : 0);
      return Math.max(1.5, Math.min(max, Math.abs(run) / (pitch || s.userData.pitch || WOOD_PITCH)));
    }
    /** r12: a thread's advance and the tool's spin share one ease, so the screw moves one pitch per turn throughout. */
    const THREAD_EASE = "sine.inOut";
    /**
     * r12 (E3): the tool leaves along the screw's axis before it is hidden: EXIT_BACK cm back off the head over
     * exitFor(window) s (0.22 at most, never more than 35 % of a short window), inside the window the caller gives it.
     */
    const EXIT_T = 0.22, EXIT_BACK = 2;
    const exitFor = (w) => Math.min(EXIT_T, 0.35 * Math.max(0, w));
    /**
     * Most turns a tool spin of `dur` s can show and still read as turning: sine.inOut peaks at 1.57 × the mean speed,
     * and above ~120° a frame (60 fps) the key's arm seems to spin backwards. 12.5 turns a second, 8 at most
     * (animation constants, r8).
     */
    const spinMax = (dur) => Math.min(8, 12.5 * dur);
    /**
     * The tool goes on the head at `t`, turns by `angle` from `from` for `spin` s (default: the window less the exit,
     * 0.65 s at most), then backs EXIT_BACK cm (world) off along the screw's axis and is hidden (r12, E3). r12 (E4): a
     * placed screw (K.screw with `userData.rot`) turns with it about its own axis, the tool riding on it. The first turn
     * of a screw on a timeline sets it back to its placed rotation at `t` (seatScrews does too); a later one (driveIn
     * `stopShort`, then K.tighten: NISSAFORS 5-6) carries on from where the earlier turns left the head (r12 review: it
     * snapped back up to 180 degrees). A stroking key (near the floor) turns the head on its tightening half-strokes
     * only and comes back alone, as a key re-seated by hand. Cam locks turn their own `spin` group instead.
     * Returns { spinEnd, hide }.
     * r18: `key` ({ shape, size }) picks this turn's own Allen key (driverFor). `tilt` ({ by, toward }, or a function of
     * the screw giving one or null) angles the tool `by` radians off the screw's axis, its handle leaning towards root-space
     * direction `toward`, about its own tip on the head: a hand angles a driver into a gap too short for it (TORALD 5,
     * 7 cm between the shelf and the top). Only the tool tilts; the screw goes in square. The tilt holds still in the
     * screw's placed frame while the head turns, the tool spins about its own tilted axis and backs off along it. The
     * audit's tool clash check reads the tool's own meshes, so it judges the tilted pose.
     */
    const headTurns = new WeakMap(); // timeline -> Map(screw -> the turns built on it so far, in order)
    function turnTool(tl, s, t, end, kind = stepTool(), angle = null, { from = t, spin: spinSet = null, ease = "sine.inOut", key = null, tilt = null } = {}) {
      if (!kind) return { spinEnd: t, hide: t };
      const d = driverFor(kind, s, key), spin = { p: 0 }, back = { e: 0 }, how = { base: 0, stroke: false, amp: TOOL_STROKE, back: EXIT_BACK };
      const tiltOf = typeof tilt === "function" ? tilt(s) : tilt;
      // the tilt in the screw's placed (rest) frame, worked out when the tool goes on; null: the tool stays on the axis
      const tq = { T: null, rest: new THREE.Quaternion(), rel: new THREE.Quaternion(), q: new THREE.Quaternion(), y: 0 }, tAx = new THREE.Vector3(), tY = new THREE.Quaternion();
      const setY = (y) => { tq.y = y; if (!tq.T) { d.rotation.y = y; return; } toolPose(); };
      const toolPose = (e = 0) => {
        if (!tq.T) { d.position.y = lift + e; return; }
        tq.rel.copy(tq.rest).invert().multiply(s.quaternion); // the head's turn since the rest pose
        tq.q.copy(tq.rel).invert().multiply(tq.T).multiply(tq.rel);
        d.quaternion.copy(tq.q).multiply(tY.setFromAxisAngle(UP, tq.y));
        tAx.set(0, 1, 0).applyQuaternion(tq.q); d.position.set(0, lift, 0).addScaledVector(tAx, e);
      };
      const aimTilt = () => {
        tq.T = null; if (!tiltOf || !tiltOf.by || !tiltOf.toward) return;
        tq.rest.copy(s.userData.rot ? new THREE.Quaternion().setFromEuler(new THREE.Euler(...s.userData.rot)) : s.quaternion);
        const wr = s.parent ? s.parent.getWorldQuaternion(new THREE.Quaternion()).multiply(tq.rest) : tq.rest.clone();
        const lean = new THREE.Vector3().fromArray(tiltOf.toward).transformDirection(active.root.matrixWorld).applyQuaternion(wr.invert());
        lean.y = 0; if (lean.lengthSq() < 1e-6) return;
        tq.T = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0).cross(lean).normalize(), tiltOf.by);
      };
      const E = exitFor(end - t), dur = spinSet ?? Math.max(0.1, Math.min(0.65, end - from - E)), lift = s.userData.headLift || 0;
      // the thread decides the turns (r8): each tween keeps its duration and turns faster to cover them
      if (angle === null) angle = -2 * PI * threadTurns(s, null, spinMax(dur));
      const rot = s.userData.rot, withHead = !!(s.userData.fastener && rot && !s.userData.spin), q0 = new THREE.Quaternion(), qa = new THREE.Quaternion();
      let before = [];
      if (withHead) {
        q0.setFromEuler(new THREE.Euler(...rot));
        if (!headTurns.has(tl)) headTurns.set(tl, new Map());
        const chain = headTurns.get(tl);
        if (!chain.has(s)) { chain.set(s, []); tl.set(s.rotation, { x: rot[0], y: rot[1], z: rot[2] }, t); }
        before = chain.get(s).slice();
        // how far this turn takes the head, read once it has played (a stroke is decided when the tool goes on)
        chain.get(s).push(() => (how.stroke ? Math.sign(angle) * how.amp * 4 : angle));
      }
      const sgn = Math.sign(angle) || -1;
      tl.call(() => {
        s.add(d); d.visible = true; d.rotation.set(0, 0, 0); aimTool(d, s, how); d.position.set(0, lift, 0); // a barrel head stands proud: the tip on its top
        aimTilt(); setY(how.base);
        // E3: EXIT_BACK cm in the world, whatever the screw's own scale
        const sc = s.getWorldScale(new THREE.Vector3()).y; how.back = EXIT_BACK / (Math.abs(sc) > 1e-6 ? Math.abs(sc) : 1);
      }, null, t)
        .fromTo(spin, { p: 0 }, { p: 1, duration: dur, ease, immediateRender: false,
          // near the floor a key can't go round: short strokes about "arm up", as you'd turn it by hand there
          onUpdate: () => {
            if (d.parent !== s) return;
            const base0 = before.reduce((a, f) => a + f(), 0);
            if (how.stroke) {
              const key = how.amp * Math.sin(spin.p * PI * 4);
              if (!withHead) { setY(how.base + key); return; }
              const head = sgn * how.amp * ratchet(spin.p * PI * 4, sgn);
              s.quaternion.copy(q0).multiply(qa.setFromAxisAngle(UP, base0 + head)); setY(how.base + key - head);
              return;
            }
            if (withHead) { s.quaternion.copy(q0).multiply(qa.setFromAxisAngle(UP, base0 + angle * spin.p)); setY(how.base); }
            else setY(how.base + angle * spin.p);
          } }, from)
        .fromTo(back, { e: 0 }, { e: 1, duration: E, ease: "power1.in", immediateRender: false,
          onUpdate: () => { if (d.parent === s) toolPose(how.back * back.e); } }, from + dur)
        .call(() => { if (d.parent === s) d.visible = false; }, null, from + dur + E);
      return { spinEnd: from + dur, hide: from + dur + E };
    }
    /**
     * A stroking key's tightening travel so far, in stroke amplitudes, at phase `u` of its sine (2 a stroke): it carries
     * the head while it swings the tightening way (`sgn`) and comes back on its own.
     */
    function ratchet(u, sgn) {
      const n = Math.floor(u / (2 * PI)), f = u - n * 2 * PI, sn = Math.sin(f);
      const part = sgn < 0 ? (f < PI / 2 ? 0 : f < 1.5 * PI ? 1 - sn : 2) : (f < PI / 2 ? sn : f < 1.5 * PI ? 1 : 2 + sn);
      return 2 * n + part;
    }
    const TOOL_STROKE = 0.7, FLOOR_CLEAR = 0.4, UP = new THREE.Vector3(0, 1, 0);
    /**
     * Where a tool with a side arm (the Allen key) starts its turn: arm pointing as far up as it can, and whether a full
     * circle would sweep it through the floor (floor products only) or a shown part of the product (r8: GLADOM's leg
     * tops, NISSAFORS's tray rims). Then it strokes about the middle of the widest clear arc instead, its amplitude
     * fitted inside that arc.
     */
    const SWEEP_N = 24, sweepRay = new THREE.Raycaster();
    function aimTool(d, s, how) {
      how.base = 0; how.stroke = false; how.amp = TOOL_STROKE;
      const arm = d.userData.arm; if (!arm) return;
      s.updateWorldMatrix(true, false);
      const q = s.getWorldQuaternion(new THREE.Quaternion());
      const u = UP.clone().applyQuaternion(q.clone().invert()); // world up, in the screw's frame
      how.base = Math.atan2(-u.z, u.x); // the arm (local +x turned about y) points up
      if (!active) return;
      // judge from the seated head: a driven screw is still out at its start offset when the tool goes on
      const home = s.userData.home, head = home && s.parent ? s.parent.localToWorld(new THREE.Vector3().fromArray(home)) : s.getWorldPosition(new THREE.Vector3());
      const axis = UP.clone().applyQuaternion(q), lift = s.userData.headLift || 0;
      // the arm's circle: centred on the axis `leg` above the tip; a crank's handle leg rises `handle` further at its end
      const C = head.clone().addScaledVector(axis, lift + arm.leg), floorY = active.spot[1] <= 1 ? active.root.position.y + FLOOR_CLEAR : -Infinity;
      // r10: the parts' world matrices as posed now; a seek that jumps over a turn left them a frame stale, and the sweep
      // then missed the step stool's top (the audit's step 5 key)
      active.root.updateMatrixWorld(true);
      const solids = [];
      active.root.traverse((m) => {
        if (!m.isMesh || m.material.isMeshBasicMaterial || !m.material.isMaterial) return;
        for (let p = m; p && p !== active.root; p = p.parent) if (!p.visible || p.userData.tool || p === s) return;
        solids.push(m);
      });
      const blocked = [], dir = new THREE.Vector3(), tipEnd = new THREE.Vector3(), side = new THREE.Vector3(), from = new THREE.Vector3();
      // r10 (E1): a thick arm (the key extension, 1.1 along the screw axis by 1.3 across) sweeps its 4 edges as well as
      // its centre line; the centre line alone let the extension's lower face cut the step stool's top (step 5)
      // and over the screw's travel: the key goes on while the screw still stands out (the step stool's back screws are
      // 0.7 cm proud when the extension's corner reached the top), so the arm is swept at the start and half way too
      const th2 = (arm.thick || 0) / 2, wd2 = (arm.width || 0) / 2;
      // the travel from the fitting's data as well as its pose: a seek past the stroke fires this with the screw already
      // home, and the sweep must not depend on how the timeline got here (r10 review). Only a thick arm needs it
      const out = s.userData.out ? Math.hypot(...s.userData.out) : 0;
      const travel = th2 || wd2 ? Math.max(0, out, s.getWorldPosition(new THREE.Vector3()).sub(head).dot(axis)) : 0;
      const offs = [];
      (travel > 0.05 ? [0, travel / 2, travel] : [0]).forEach((a) => offs.push(...(th2 || wd2 ? [[a, 0], [a + th2, wd2], [a + th2, -wd2], [a - th2, wd2], [a - th2, -wd2]] : [[a, 0]])));
      for (let k = 0; k < SWEEP_N; k++) {
        const th = how.base + (k * 2 * PI) / SWEEP_N;
        dir.set(Math.cos(th), 0, -Math.sin(th)).applyQuaternion(q); // local +x turned by th about y, in the world
        side.crossVectors(axis, dir).normalize();
        tipEnd.copy(C).addScaledVector(dir, arm.reach);
        let hit = tipEnd.y - th2 < floorY || C.y - th2 < floorY;
        if (arm.handle && tipEnd.clone().addScaledVector(axis, arm.handle).y < floorY) hit = true;
        for (let j = 0; !hit && j < offs.length; j++) {
          from.copy(C).addScaledVector(axis, offs[j][0]).addScaledVector(side, offs[j][1]);
          sweepRay.set(from, dir); sweepRay.far = arm.reach; hit = sweepRay.intersectObjects(solids, false).length > 0;
        }
        if (!hit && arm.handle) { sweepRay.set(tipEnd.clone().addScaledVector(dir, -arm.reach * 0.02), axis); sweepRay.far = arm.handle; hit = sweepRay.intersectObjects(solids, false).length > 0; }
        blocked.push(hit);
      }
      if (!blocked.some(Boolean)) return;
      how.stroke = true;
      // the widest run of clear samples, round the circle
      let best = 0, bestMid = 0;
      for (let k = 0; k < SWEEP_N; k++) {
        if (blocked[k] || !blocked[(k + SWEEP_N - 1) % SWEEP_N]) continue; // runs start after a blocked sample
        let n = 0; while (n < SWEEP_N && !blocked[(k + n) % SWEEP_N]) n++;
        if (n > best) { best = n; bestMid = k + (n - 1) / 2; }
      }
      if (!best) return; // boxed in all round: short strokes about arm up, as before
      const arc = ((best - 1) * 2 * PI) / SWEEP_N; // between the outermost clear samples
      how.base += (bestMid * 2 * PI) / SWEEP_N;
      how.amp = Math.min(TOOL_STROKE, Math.max(0.12, arc / 2));
    }
    /**
     * A final tightening pass ("tighten all 16"): the step's tool visits each seated screw in turn for `per` s and
     * gives it a turn. Shares the tool queue with driveIn; tags each screw so the dev audit checks the tool is on it.
     * The entry always goes in `userData.tightened`. It also becomes `userData.driven` unless this timeline already
     * drove the screw in with a tool: that entry keeps the seat time and the drive-in turn (v123). A screw started by
     * hand on this timeline (DALFRED 3) still gets the tighten entry as `driven`, as before, so the audit asks for the key.
     * `{ unseen: true, from: d }`: see below; for screws out of every camera's sight only.
     * r18: `key: { shape, size }` and `tilt: { by, toward }` as driveIn (TEODORES 8 tightens with the Z key 100001).
     */
    function tighten(tl, list, at = tl.duration(), per = 0.3, tool = stepTool(), { unseen = false, from = 0, bit = false, key = null, tilt = null } = {}) {
      // `unseen` (round 7): screws an earlier step left `from` cm proud whose heads no camera can see (NISSAFORS's castor
      // frame, heads down inside the trays). They stand proud from the build on, so the step starts where the last one
      // ended, and are set flush at `at`, with no tool shown. Tagged `userData.unseen` for the dev audit
      if (unseen) {
        list.forEach((s) => {
          const p = proudPoint(s, from), h = s.userData.home;
          s.position.set(p[0], p[1], p[2]); s.userData.unseen = { tl };
          tl.set(s.position, { x: h[0], y: h[1], z: h[2] }, at);
        });
        return tl;
      }
      if (!tool) return tl;
      at = Math.max(at, toolFree.get(tl) || 0);
      list.forEach((s, k) => {
        const t = at + k * per, end = t + per;
        // unset keeps the bit only when this timeline drove the screw in: a step opened on its own gets the same tip
        // whichever step was built before it (r11 review)
        if (bit) setBit(s, bit); else if (!(s.userData.driven && s.userData.driven.tl === tl)) delete s.userData.bit;
        const times = turnTool(tl, s, t, end, tool, -PI, { key, tilt }), spun = times.spinEnd - t;
        // a screw driveIn left proud (stopShort) goes the rest of the way home while the tool turns it
        if (s.userData.proud) {
          const p = proudPoint(s, s.userData.proud), h = s.userData.home;
          tl.fromTo(s.position, { x: p[0], y: p[1], z: p[2] }, { x: h[0], y: h[1], z: h[2], duration: Math.min(0.2, spun), ease: "power1.inOut", immediateRender: false }, t);
          delete s.userData.proud; // home by the step's end: the audit judges it seated
        }
        const e = Object.assign(liveDriven(tl, tl.recent(), { start: t, t: times.spinEnd, mid: t + spun / 2, hide: times.hide }), { by: tool, tighten: true }); // the dev audit samples the tool on the head here
        const d = s.userData.driven, keep = d && d.tl === tl && !d.tighten && d.by && d.by !== "hand";
        s.userData.tightened = e; noteDriven(s, e, { asDriven: !keep });
      });
      toolFree.set(tl, at + list.length * per);
      return tl;
    }
    /** Takes the shared tools off whatever screw they were left on (a step change kills their timeline mid-turn). */
    function parkTools() { [...Object.values(drivers), ...(fingerTip ? [fingerTip] : []), ...wallKit.all()].forEach((d) => { if (d.parent) d.parent.remove(d); d.visible = false; }); if (fingerTip) fingerTip.userData.on = null; wallKit.next = 0; wallKit.last = null; }
    /** Shared wall-fixing tools for K.wallFix: one pencil, level and drill, and pools of pencil marks and drilled holes. */
    const wallKit = {
      pencil: null, level: null, drill: null, marks: [], holes: [],
      next: 0, last: null, // pool cursor, reset on step change: two calls in one step get their own marks and holes (v122)
      get(k) { if (!this[k]) { this[k] = ({ pencil, level: () => level(60), drill })[k](); castsShadow(this[k]); } return this[k]; },
      mark(i) { if (!this.marks[i]) this.marks[i] = pencilMark(1.8); return this.marks[i]; },
      hole(i) { if (!this.holes[i]) { const h = plain(new THREE.CircleGeometry(0.4, 16), M.hole); h.userData.mark = true; this.holes[i] = h; } return this.holes[i]; },
      all() { return [this.pencil, this.level, this.drill, ...this.marks, ...this.holes].filter(Boolean); },
    };
    /**
     * Wall fixing with no wall drawn (Yassir, 2026-11-05: tools at the contact points, object only). `points` are the
     * product's wall contact points in root space (bracket or rail holes); `normal` points out of the wall, `up` is world up.
     * In order: the level held across the points while the pencil marks each one (`mark`), then the drill bores each mark,
     * leaving a hole (`drill`). Tools are shared singletons parked on step change; returns the time the last tool leaves.
     * `plumb: { at, face, len }` holds the level upright on a product face instead of across the points (KALLAX manual 17:
     * the level stands on the outer side panel): `at` its root-space centre on the face, `face` the face's outward normal.
     */
    function wallFix(tl, points, { normal = [0, 0, 1], up = [0, 1, 0], at = 0, mark = true, drill: bore = true, levelOffset = 2.5, marks = null, plumb = null, level: useLevel = true, lean = 0.5 } = {}) {
      // `lean` (r8): how far the pencil leans along `up` (negative: down), and the side it comes from. Inside a cube's top
      // corner (KALLAX 6) the usual upward lean took it through the top panel
      if (!active || !points.length) return at;
      // own pool slots; a drill-only call bores the marks of this step's previous mark-only call at the same points (v122)
      const base = wallKit.next; wallKit.next += points.length;
      const prevMarks = !mark && wallKit.last && wallKit.last.n === points.length ? wallKit.last.base : null;
      if (mark) wallKit.last = { base, n: points.length };
      const root = active.root, N = new THREE.Vector3().fromArray(normal).normalize(), U = new THREE.Vector3().fromArray(up).normalize();
      if (Math.abs(U.dot(N)) > 0.99) U.set(Math.abs(N.y) < 0.9 ? 0 : 1, Math.abs(N.y) < 0.9 ? 1 : 0, 0); // up along the normal: any other up
      const X = new THREE.Vector3().crossVectors(U, N).normalize(), basis = new THREE.Matrix4().makeBasis(X, U, N);
      const P = points.map((p) => new THREE.Vector3().fromArray(p)), off = (p, n, u = 0) => p.clone().addScaledVector(N, n).addScaledVector(U, u);
      const flat = new THREE.Quaternion().setFromRotationMatrix(basis); // a mark or hole disc lying on the wall plane
      const attach = (o, t, q) => tl.call(() => { root.add(o); o.visible = true; if (q) o.quaternion.copy(q); }, null, t);
      const hide = (o, t) => tl.call(() => { o.visible = false; }, null, t);
      let t = at;
      if (mark) {
        const lv = useLevel ? wallKit.get("level") : null, pc = wallKit.get("pencil"), mid = P.reduce((a, p) => a.add(p), new THREE.Vector3()).divideScalar(P.length);
        const span = P.reduce((m, p) => Math.max(m, Math.abs(p.clone().sub(mid).dot(X))), 0) * 2 + 16;
        if (lv) tl.set(lv.scale, { x: plumb ? (plumb.len || 40) / 60 : span / 60, y: 1, z: 1 }, t); // per call: two calls in one step share the level (review v122)
        let lq = flat.clone(), lp = off(mid, 1.2, levelOffset); // levelOffset < 0 puts it below the points
        if (plumb) {
          // its length (x) along up, its bottom (-y) on the face: y along the face normal
          // the face normal made square to up: a face given with an up component would shear the level
          const F = new THREE.Vector3().fromArray(plumb.face).addScaledVector(U, -new THREE.Vector3().fromArray(plumb.face).dot(U)).normalize();
          if (F.lengthSq() < 0.5) F.copy(N); const Z = new THREE.Vector3().crossVectors(U, F).normalize();
          lq = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(U, F, Z));
          lp = new THREE.Vector3().fromArray(plumb.at); // block() is centred along its length
        }
        // `level: false`: the manual draws no level for this marking (BEKVÄM 3, v125)
        if (useLevel) { attach(lv, t, lq); tl.set(lv.position, { x: lp.x, y: lp.y, z: lp.z }, t); }
        // the pencil's tip (its -y) to the wall: its +y along the normal, leaning up a little
        const pq = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), N.clone().addScaledVector(U, lean).normalize());
        attach(pc, t, pq);
        P.forEach((p, i) => {
          const m = wallKit.mark(base + i), from = off(p, 7, 8 * lean), to = off(p, 0.15);
          // placed now, shown by reversible sets: a call at the loop's start doesn't undo the last loop's marks (review v122)
          root.add(m); m.quaternion.copy(flat); m.position.copy(off(p, 0.05));
          tl.set(m, { visible: false }, 0).set(m, { visible: true }, t + 0.8);
          // the pencil starts above its mark, or lifts there from the last one, then draws
          if (i === 0) tl.set(pc.position, { x: from.x, y: from.y, z: from.z }, t);
          else tl.to(pc.position, { x: from.x, y: from.y, z: from.z, duration: 0.3, ease: "power1.inOut" }, t);
          tl.to(pc.position, { x: to.x, y: to.y, z: to.z, duration: 0.5, ease: "power2.inOut" }, t + 0.3);
          t += 0.9;
        });
        hide(pc, t + 0.2); if (lv) hide(lv, t + 0.2); t += 0.5;
      }
      if (bore) {
        const dr = wallKit.get("drill"), dq = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, -1), N.clone().negate());
        attach(dr, t, dq);
        P.forEach((p, i) => {
          const h = wallKit.hole(base + i), from = off(p, 9), to = off(p, 0.1), mk = marks ? marks[i] : wallKit.marks[(prevMarks ?? (mark ? base : -1e9)) + i]; // `marks`: a kit's own marks, hidden as each hole is bored
          root.add(h); h.quaternion.copy(flat); h.position.copy(off(p, 0.06)); tl.set(h, { visible: false }, 0);
          tl.fromTo(dr.position, { x: from.x, y: from.y, z: from.z }, { x: to.x, y: to.y, z: to.z, duration: 0.45, ease: "power2.inOut", immediateRender: false }, t);
          // drilling: a short shake along the bit while it bores
          tl.to(dr.position, { x: to.x - N.x * 0.6, y: to.y - N.y * 0.6, z: to.z - N.z * 0.6, duration: 0.12, repeat: 3, yoyo: true, ease: "sine.inOut" }, t + 0.45);
          tl.set(h, { visible: true }, t + 0.95); if (mk) tl.set(mk, { visible: false }, t + 0.95);
          tl.to(dr.position, { x: from.x, y: from.y, z: from.z, duration: 0.35, ease: "power2.in" }, t + 0.95);
          t += 1.35;
        });
        hide(dr, t); t += 0.2;
      }
      return t;
    }
    /**
     * Fittings pressed in by hand showed nothing pushing them. One shared fingertip rides on the fitting, behind it along
     * its `out` direction (the side it comes in from), for the push, then lifts off. Tagged as a tool so the audit
     * leaves it out of part framing and sizes; "hand" isn't a turning tool, so the by-hand checks still pass.
     */
    let fingerTip = null;
    const TIP_R = 0.75, TIP_RADIAL = 0.8 / Math.hypot(1, 0.8); // the pad's radius; handTurn tilts the finger 0.8 out per 1 along the axis
    /**
     * The shared fingertip, exported as K.fingertip() (round 6): its pad's tip at the origin, the finger along +y, hidden
     * until used, `userData.tool = "hand"`. A product adds it where it presses (TERTIAL's springs, MULIG's buttons) and
     * places it with position.set / quaternion, never `+=`: K.parkTools() takes it off on every step change.
     */
    const fingerHid = new WeakSet();
    function fingerTipModel(tl = null) {
      // r14 (E1): `K.fingertip(tl)` also hides it just after 0 on `tl`, once per timeline. A fingertip attached in a
      // `tl.call` and hidden by a set came back on every pass after the first: gsap's wrap undid the set (TERTIAL 4, MULIG 2/4)
      if (tl && !fingerHid.has(tl)) { fingerHid.add(tl); tl.set(fingerTipModel(), { visible: false }, CARRY_SET); }
      if (!fingerTip) {
        const r = TIP_R, g = new THREE.Group();
        g.add(plain(new THREE.CylinderGeometry(r, r * 1.08, 7, 16).translate(0, r + 3.5, 0), M.glove), plain(new THREE.SphereGeometry(r, 16, 10).translate(0, r, 0), M.glove));
        g.userData.tool = "hand"; g.visible = false; castsShadow(g); fingerTip = g;
      }
      return fingerTip;
    }
    /**
     * `from` (r8): the side the finger pushes from, read when the step is built: a fitting driven in twice with two `out`s
     * (KALLAX's keyhole plates) pushed both times from the last one. `userData.pressDir` at the driveIn call sets it apart
     * from `out` (a plate slid down under a panel is pushed from the front).
     */
    const pressCaster = new THREE.Raycaster();
    /** How far the part's surface stands out along `dir` on the line through `mid` (both in the part's frame), or null. */
    function pressRay(s, mid, dir) {
      const meshes = []; s.traverse((m) => { if (!m.isMesh) return; for (let p = m; p && p !== s; p = p.parent) if (p.userData.tool) return; meshes.push(m); });
      const o = mid.clone().addScaledVector(dir, 200), e = mid.clone();
      s.localToWorld(o); s.localToWorld(e);
      pressCaster.set(o, e.sub(o).normalize()); pressCaster.far = 400;
      const hits = pressCaster.intersectObjects(meshes, false); if (!hits.length) return null;
      return s.worldToLocal(hits[0].point.clone()).dot(dir);
    }
    function press(tl, s, t, dur, from = s.userData.out) {
      if (!from) return;
      from = from.slice();
      const f = fingerTipModel(), lift = { d: 0 }, dir = new THREE.Vector3(), q = new THREE.Quaternion(), bb = new THREE.Box3(), c = new THREE.Vector3();
      let reach = 0; const mid = new THREE.Vector3();
      tl.call(() => {
        // the push direction in the fitting's own frame, and how far its back face stands out along it
        dir.fromArray(from).normalize().applyQuaternion(q.copy(s.quaternion).invert());
        if (f.parent) f.parent.remove(f); f.userData.on = null; // no longer riding beside a K.handTurn fitting
        reach = 0; s.updateWorldMatrix(true, true);
        // r8: and the middle of its face across the push, so the finger is on the part, not on an origin at its edge (a
        // KALLAX angle's origin is on the side panel's face, and the finger went half into the panel)
        const span = new THREE.Box3();
        s.traverse((m) => { if (!m.isMesh) return; for (let p = m; p && p !== s; p = p.parent) if (p.userData.tool) return; if (!m.geometry.boundingBox) m.geometry.computeBoundingBox(); bb.copy(m.geometry.boundingBox);
          for (let k = 0; k < 8; k++) { c.set(k & 1 ? bb.max.x : bb.min.x, k & 2 ? bb.max.y : bb.min.y, k & 4 ? bb.max.z : bb.min.z).applyMatrix4(m.matrixWorld); s.worldToLocal(c); reach = Math.max(reach, c.dot(dir)); span.expandByPoint(c); } });
        if (span.isEmpty()) mid.set(0, 0, 0); else span.getCenter(mid); mid.addScaledVector(dir, -mid.dot(dir));
        // r8 review: the farthest corner along a tilted push is off the press line (a KALLAX keyhole plate pushed along
        // [0, 0.4, 1] left the finger 0.9 cm off its face), so cast down the press line onto the part when it can be hit
        // never below the fitting's origin plane (castors pressed along -y keep the old 0)
        const hit = pressRay(s, mid, dir); if (hit !== null && hit > 0) reach = Math.min(reach, hit);
        s.add(f); f.visible = true; f.quaternion.setFromUnitVectors(UP, dir); f.position.copy(dir).multiplyScalar(reach + 0.05).add(mid);
      }, null, t)
        .fromTo(lift, { d: 0 }, { d: 3, duration: 0.25, ease: "power2.in", immediateRender: false,
          onUpdate: () => { if (f.parent === s) f.position.copy(dir).multiplyScalar(reach + 0.05 + lift.d).add(mid); } }, t + dur + 0.1)
        .call(() => { if (f.parent === s) f.visible = false; }, null, t + dur + 0.35);
    }
    /**
     * Threads placed fittings in by hand, one after another from `at`: LACK's double screws and legs, the screws DALFRED's
     * manual 3 starts by hand, MARIUS's bolt (v123). Each fitting turns clockwise (seen from the side it comes in from)
     * `turns` times about its own axis (`out`) while it advances from `home + out` to `home`, both from one tween so
     * the thread advance stays locked to the turn. The shared fingertip grips the side of its near end (the head, or a
     * double screw's free half) and turns with it, then lifts off. Hidden until its turn, like driveIn.
     * Ends exactly at its start rotation (`userData.rot` if placed, else its rotation now), but reset() must restore the
     * rotation as well as the position: a step change can stop the turn half way.
     * Sets `userData.driven` ({ t, mid, by: "hand", turn: true }) for the dev audit. Follow with K.tighten for a tool.
     * r18: `stopShort: d` stops each fitting d cm short of home, back along its `out`, its head left proud (TEODORES
     * 5-6 turn the crossbar bolts in by hand and leave a gap), tagged `userData.proud` as driveIn's stopShort, so a later
     * K.tighten drives it home with the tool. It starts from the same place (home + out); the turns cover the shorter run.
     * @returns the time the last fitting is home and the hand has lifted off (`at` for an empty list)
     */
    function handTurn(tl, list, { at = 0, gap = 0.45, turns: turnsSet = null, grip = "far", pitch = null, stopShort = 0 } = {}) {
      // no `turns` (r8): from each fitting's thread pitch over its `out`, 8 at most, and the hand's time capped at 1.6 s
      // (animation constants) so a long run doesn't stall the step; a given `turns` keeps 0.35 s a turn, as before
      // r12: `pitch` (cm) overrides the fitting's own `userData.pitch` (a nut or knob the build models without a thread)
      const run = (s) => (stopShort ? Math.max(0, Math.hypot(...s.userData.out) - stopShort) : null); // the travel when it stops short
      const turnsOf = (s) => turnsSet ?? threadTurns(s, run(s), 8, pitch), durOf = (s) => (turnsSet !== null ? Math.max(0.4, 0.35 * turnsSet) : Math.max(0.4, Math.min(1.6, 0.35 * turnsOf(s)))), lift = 0.35;
      const gapMin = Math.max(0, ...list.map((s) => durOf(s) + lift));
      gap = Math.max(gap, gapMin); // one hand, one fitting at a time (v119)
      const f = fingerTipModel(), inv = new THREE.Matrix4(), rel = new THREE.Matrix4(), v = new THREE.Vector3();
      let end = at;
      list.forEach((s, k) => {
        if (!s.userData.home || !s.userData.out) return;
        // stopped short: the run ends `stopShort` back along `out`, from the same start (home + out)
        const h = stopShort ? proudPoint(s, stopShort) : s.userData.home, o0 = s.userData.out;
        const o = stopShort ? o0.map((v, i) => s.userData.home[i] + v - h[i]) : o0;
        if (stopShort) s.userData.proud = stopShort; // set at build time, as driveIn's: K.tighten reads it
        const turns = turnsOf(s), dur = durOf(s);
        const t = at + k * gap, q0 = new THREE.Quaternion().setFromEuler(s.userData.rot ? new THREE.Euler(...s.userData.rot) : s.rotation);
        const axis = new THREE.Vector3().fromArray(o).normalize().applyQuaternion(q0.clone().invert()); // `out` in its own frame
        // the grip: the side of the part nearest the hand, within 1 cm of its far end along the axis (vertices, not boxes:
        // a box corner sits outside a round head)
        let reach = -Infinity, rad = 0; const pts = [];
        s.updateWorldMatrix(true, true); inv.copy(s.matrixWorld).invert();
        s.traverse((m) => {
          if (!m.isMesh || !m.geometry.attributes.position) return;
          for (let p = m; p && p !== s; p = p.parent) if (p.userData.tool) return;
          rel.multiplyMatrices(inv, m.matrixWorld); const a = m.geometry.attributes.position;
          for (let i = 0; i < a.count; i++) { v.fromBufferAttribute(a, i).applyMatrix4(rel); const d = v.dot(axis); reach = Math.max(reach, d); pts.push(d, v.clone().addScaledVector(axis, -d)); }
        });
        if (reach === -Infinity) return;
        // grip "near": a long part (a LACK leg) is held by the end at the joint, not 40 cm away at its free end
        if (grip === "near") { let lo = Infinity; for (let i = 0; i < pts.length; i += 2) lo = Math.min(lo, pts[i]); reach = lo + 2.5; }
        // the grip's distance from the axis: how far the part reaches towards the hand's side (a support distance, so a
        // square leg's face, not its corner), from the vertices near the grip, or all of them when a plain block or a
        // one-segment cylinder has none there (the finger sat on the axis inside a LACK coffee leg, review v124)
        const radFor = (dir) => {
          let r = -Infinity, any = false;
          for (let i = 0; i < pts.length; i += 2) if (Math.abs(pts[i] - (reach - 0.5)) < 0.5) { any = true; r = Math.max(r, pts[i + 1].dot(dir)); }
          // no vertex at the grip: the nearest 3 cm along the axis (a flared foot 40 cm away must not size it)
          if (!any) for (let i = 0; i < pts.length; i += 2) if (Math.abs(pts[i] - reach) < 3) r = Math.max(r, pts[i + 1].dot(dir));
          if (r === -Infinity) for (let i = 1; i < pts.length; i += 2) r = Math.max(r, pts[i].dot(dir));
          return Math.max(r, 0.2);
        };
        // the fingertip rides on the side facing up, in the parent's space, and rolls the rim back and forth rather than
        // circling with the part: a foot turned in level near the floor took the finger 5 cm through it (VITTSJÖ, v123)
        const sideAt = () => {
          const wq = new THREE.Quaternion(); s.parent.getWorldQuaternion(wq);
          const w = new THREE.Vector3(0, 1, 0).applyQuaternion(wq.invert()).applyQuaternion(q0.clone().invert()); // world up, in its frame
          w.addScaledVector(axis, -w.dot(axis));
          // blended with the side facing the viewer, so a vertical axis (DALFRED's seat, LACK's legs) or one a few degrees
          // off it gets the hand in view, not an arbitrary side. The view direction comes from cam (yaw, pitch), not the
          // camera object, which is stale until the next render (mid-follow, in the audit; review v124)
          const vd = BASE_DIR.clone(); vd.y *= cam.up; vd.normalize().applyAxisAngle(UP, cam.yaw);
          const qw = new THREE.Quaternion(); s.parent.getWorldQuaternion(qw);
          vd.applyQuaternion(qw.invert()).applyQuaternion(q0.clone().invert()); vd.addScaledVector(axis, -vd.dot(axis));
          w.addScaledVector(vd, 0.6);
          if (w.lengthSq() < 1e-4) w.crossVectors(axis, Math.abs(axis.x) < 0.9 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 0, 1));
          return w.normalize();
        };
        let side = null; const turn = new THREE.Quaternion(), roll = new THREE.Quaternion(), p = { v: 0 }, up = { d: 0 }, pv = new THREE.Vector3(), av = new THREE.Vector3();
        const place = (lift = 0) => {
          // rolls ±0.45 rad with each turn, then sits on its side, `lift` back along its own length
          roll.setFromAxisAngle(axis, p.v >= 1 ? 0 : -0.45 * Math.sin(2 * PI * turns * p.v));
          // the pad's sphere (centre r along the tilted finger) touches the rim, not sinks r(1 - tilt's radial part) into it (r8)
          pv.copy(side).applyQuaternion(roll).multiplyScalar(rad + 0.05 + TIP_R * (1 - TIP_RADIAL)).addScaledVector(axis, reach - 0.35);
          av.copy(axis).addScaledVector(pv.clone().addScaledVector(axis, -(reach - 0.35)).normalize(), 0.8).normalize();
          // in its own units, then its scale (a scaled fitting would float the finger off it), then into the parent.
          // Uniform scale only: a non-uniform one would also bend `axis` and the finger's direction
          pv.multiply(s.scale).addScaledVector(av, lift).applyQuaternion(q0).add(s.position); av.applyQuaternion(q0);
          f.position.copy(pv); f.quaternion.setFromUnitVectors(UP, av);
        };
        s.visible = false;
        tl.set(s, { visible: true }, t);
        noteDriven(s, Object.assign(liveDriven(tl, tl.recent(), { start: t, t: t + dur, mid: t + dur / 2 }), { by: "hand", turn: true })); // the dev audit: seat time, mid-turn
        s.userData.handDriven = s.userData.driven; // kept when K.tighten takes over `driven`: the audit still asks for the finger (review v123)
        // a backward crossing (a scrub, not the loop's wrap) must not re-attach the finger to a fitting not yet shown
        tl.call(() => { if (tl.time() < t - 1e-3) { f.visible = false; return; } if (f.parent) f.parent.remove(f); s.parent.add(f); f.visible = true; f.userData.on = s; side = sideAt(); rad = radFor(side); p.v = 0; s.position.set(h[0] + o[0], h[1] + o[1], h[2] + o[2]); place(); }, null, t)
          .fromTo(p, { v: 0 }, { v: 1, duration: dur, ease: "power1.inOut", immediateRender: false, onUpdate: () => {
            s.position.set(h[0] + o[0] * (1 - p.v), h[1] + o[1] * (1 - p.v), h[2] + o[2] * (1 - p.v));
            if (p.v >= 1) s.quaternion.copy(q0); else s.quaternion.copy(q0).multiply(turn.setFromAxisAngle(axis, -2 * PI * turns * p.v));
            if (f.userData.on === s && side) place();
          } }, t)
          .fromTo(up, { d: 0 }, { d: 2.5, duration: 0.25, ease: "power2.in", immediateRender: false,
            onUpdate: () => { if (f.userData.on === s && side) place(up.d); } }, t + dur + 0.05)
          .call(() => { if (f.userData.on === s && tl.time() >= t + dur + lift - 1e-3) f.visible = false; }, null, t + dur + lift);
        end = t + dur + lift;
      });
      return end;
    }
    /**
     * Screw: head at y = 0, shank pointing -y.
     * @param drive "cross" (Phillips slot), "hex" (Allen socket) or "slot" (one straight slot, flat blade): match the
     *   tool the manual turns it with
     */
    /**
     * `head: "barrel"`: a flat cylinder head that sits proud (MULIG 124682, v125); `head: "pan"` (r8): a low cheese head
     * with a domed top, 0.3 tall, standing on the surface (KNARREVIK 10118490, MULIG 122006, HYLLIS 190018, LACK coffee
     * 108530 / 109041, KALLAX's wall screws); `head: "cap"` (r9): a socket cap head, a cylinder taller than wide (MULIG
     * 124682 on page 2: height about 1.2-1.4 times its width, the width about 1.5 times the thread); default the
     * countersunk cone. A proud head stands above y = 0, so its home is the surface it stands on, and its shank starts at
     * y = 0 (a neck under the head, no gap while it slides in).
     *
     * Sizes (r9), all optional; without them the screw is drawn exactly as before:
     *  - `headR`: the head's radius, half the drawn diameter (default 2.4 r countersunk, 2.2 r pan and barrel, 1.5 r cap);
     *  - `headH`: its height (default 0.45 countersunk, 0.3 pan, 0.5 barrel, a cap 1.4 times its width);
     *  - `thread`: the threaded share of the length (default 0.8). Less leaves a smooth upper shank (KALLAX 104321,
     *    DALFRED 105251, BEKVÄM 100224); the helix keeps its 9 turns, so its pitch is len × thread / 9;
     *  - `shankR`: that smooth shank's radius, when the drawing shows it wider than the thread's core (default r);
     *  - `tip: "blunt"`: a machine screw, no taper (VITTSJÖ 107616);
     *  - `sunk`: how far a proud head sits inside its surface, in a counterbore (KNAGGLIG 108363, pages 3-4). The kit
     *    sets the home that far in, at most the head's height less 0.02 so the top still shows; addHoles draws the
     *    counterbore ring. The dev audit's 0.3 cm seat tolerance covers it, so keep `sunk` at 0.3 or less;
     *  - `drawn: { headD, len, src }`: the manual's drawn head diameter (and length under the head, when the model
     *    scales the screw), read by the dev audit's head-size check.
     * `r` stays the thread's core radius: the crest is 1.63 r (the helix at 1.35 r, its tube 0.28 r), and addHoles
     * drills about 1.35 r.
     */
    const HEADS = { cone: [2.4, 0.45], pan: [2.2, 0.3], barrel: [2.2, 0.5], cap: [1.5, 0] };
    function screw(len = 4.2, r = 0.2, drive = "cross", { head = "cone", headR = null, headH = null, thread = 0.8, shankR = null, tip = "point", sunk = 0, drawn = null } = {}) {
      const g = new THREE.Group(), proud = head !== "cone";
      const R = headR ?? r * HEADS[head][0], H = headH ?? (head === "cap" ? 2.8 * R : HEADS[head][1]);
      const k = R / (r * HEADS[head][0]); // the drive recess scales with the head against its default size
      const lift = proud ? H : 0;
      g.userData.headLift = lift; // turnTool seats the tip on top of a proud head
      g.userData.head = head; // read by the dev audit (head types it accepts: cone, barrel, pan, cap)
      g.userData.headR = R; g.userData.headH = H; // read by the dev audit's head-size check and addHoles (r9)
      if (sunk) g.userData.sunk = Math.min(sunk, Math.max(0, H - 0.02));
      if (drawn) g.userData.drawn = drawn;
      if (head === "barrel" || head === "cap") g.add(withEdges(new THREE.CylinderGeometry(R, R, H, 20).translate(0, H / 2, 0), M.metal, 60));
      else if (head === "pan") {
        // a cylinder two thirds of the height under a dome: at the default sizes, 0.2 under 0.1, about r × 2.2 across (radius)
        const side = (H * 2) / 3, dome = H / 3, top = R * (2.1 / 2.2);
        g.add(withEdges(new THREE.CylinderGeometry(top, R, side, 20).translate(0, side / 2, 0), M.metal, 60));
        g.add(plain(new THREE.SphereGeometry(top, 20, 6, 0, PI * 2, 0, PI / 2).scale(1, dome / top, 1).translate(0, side, 0), M.metal));
      } else g.add(withEdges(new THREE.CylinderGeometry(R, shankR ?? r, H, 20).translate(0, 0.005 - H / 2, 0), M.metal, 60));
      const top = proud ? lift + 0.02 : 0.02; // the socket or slot on the head's top
      if (drive === "none") { // hammered press-in fastener (RAST 110519): a plain domed head, nothing to turn
        // the dome keeps its pre-r9 size whatever the head (review): 2.4 r, which is R only for the default cone
        const domeR = head === "cone" ? R : r * 2.4;
        g.add(withEdges(new THREE.SphereGeometry(domeR, 20, 8, 0, PI * 2, 0, PI / 2).scale(1, 0.5, 1), M.metal, 60));
      } else if (drive === "hex") {
        const sock = plain(new THREE.CylinderGeometry(r * 1.1 * k, r * 1.1 * k, 0.06, 6), M.hole); sock.position.y = top; g.add(sock);
      } else {
        const slot = plain(new THREE.BoxGeometry(r * 2.6 * k, 0.06, r * 0.5 * k), M.hole); slot.position.y = top; g.add(slot);
        g.userData.recessR = r * 1.3 * k; // half the cross or slot: the tip a driveIn / tighten `bit: true` sizes to (r11)
        if (drive !== "slot") { const slot2 = slot.clone(); slot2.rotation.y = PI / 2; g.add(slot2); } // a slot head: one slot across
      }
      g.userData.drive = drive; // read by the dev audit: the head must suit the step's tool
      // the shank: from under a countersunk head, or from y = 0 under a proud one; its tip 0.4 + len down either way
      const neck = proud ? 0 : -0.4, tipY = -(len + 0.4), tipR = tip === "blunt" ? r * 0.9 : r * 0.5;
      const threadTop = -0.4 - (0.95 - thread) * len; // the helix runs from here to 0.95 len under the neck
      if (thread === 0.8 && shankR === null) {
        g.add(withEdges(new THREE.CylinderGeometry(r, tipR, neck - tipY, 12).translate(0, (neck + tipY) / 2, 0), M.metal, 60));
      } else {
        // a smooth upper shank (shankR) down to the thread, then the thread's core to the tip
        const S = shankR ?? r, top0 = Math.min(neck, threadTop);
        if (neck - top0 > 0.01) g.add(withEdges(new THREE.CylinderGeometry(S, S, neck - top0, 12).translate(0, (neck + top0) / 2, 0), M.metal, 60));
        g.add(withEdges(new THREE.CylinderGeometry(r, tipR, top0 - tipY, 12).translate(0, (top0 + tipY) / 2, 0), M.metal, 60));
      }
      const th = plain(new THREE.TubeGeometry(new Helix(r * 1.35, len * thread, 9), 120, r * 0.28, 5), M.steel); th.position.y = -0.4 - (0.95 - thread / 2) * len; g.add(th);
      g.userData.threadLen = len * (thread + 0.05); // r12 (E2): the helix from 0.95 len under the neck to its top
      g.userData.pitch = (len * thread) / 9; // the helix above: 9 turns over its threaded length (read by threadTurns, r8)
      g.userData.fastener = len + 0.4; // read by the dev audit: head at y = 0, shaft along -y
      g.userData.r = r; // read by addHoles: the hole is a little wider than the shank
      return g;
    }
    /**
     * Cam bolt (r9; RAST 118331, drawn full size on p8): K.screw's pan head with a cross at y 0 (the cam lock grips it),
     * then down the shaft a fluted barrel, a flange that sits on the panel's face, and the thread into the panel. RAST's
     * sizes are the defaults: len 3.7 (4.1 under a 6 mm head), the barrel 0.72 cm across from 0.6 to 3.0 under the head,
     * the flange 0.8 cm across from 3.0 to 3.3, then 0.8 of thread. `barrel` and `flange` are [from, to] under the head.
     */
    function camBolt(len = 3.7, r = 0.14, { headR = null, headH = null, shankR = null, barrelR = 0.36, flangeR = 0.4, barrel = [0.6, 3.0], flange = [3.0, 3.3] } = {}) {
      const g = screw(len, r, "cross", { head: "pan", headR, headH, shankR }); // r10: headH, shankR passed through (null = K.screw's defaults)
      const piece = (rad, [a, b], n) => withEdges(new THREE.CylinderGeometry(rad, rad, b - a, n).translate(0, -(a + b) / 2, 0), M.metal, 60);
      g.add(piece(barrelR, barrel, 14), piece(flangeR, flange, 16));
      // its 4 flutes, as p8 draws them
      const fl = barrel[1] - barrel[0] - 0.3;
      for (let k = 0; k < 4; k++) { const a = (k * PI) / 2, f = plain(new THREE.BoxGeometry(0.05, fl, 0.05), M.hole); f.position.set(barrelR * Math.cos(a), -(barrel[0] + barrel[1]) / 2, barrelR * Math.sin(a)); g.add(f); }
      g.userData.camBolt = true;
      g.userData.barrelR = barrelR; // r12 (E6): addHoles sizes the bore the barrel leaves its part through
      return g;
    }
    /**
     * Allen key: tip at the origin, short leg along +y, long arm along +x. With `ext`, the long arm sits in a plastic key
     * extension (RAST 121030): an 11 cm handle that makes the arm a longer lever, as the manual draws it.
     */
    /**
     * `grip: "long"` (r8): the long arm in the screw (along +y) and the short arm as the handle (NISSAFORS manual 5, key
     * 190094). `crank: true` (r8): the Z-shaped key KALLAX's page 10 draws (100001), a second short leg rising at the
     * long arm's end as a handle.
     */
    /**
     * `size: [long, short, hexR]` (r9): the key's own arm lengths and hex radius in cm, in place of the scale `s` (a
     * 6-sided cylinder's radius is the corner radius: a key across flats AF has hexR = AF / √3). A build's `keySize`
     * gives driverFor the same size (BEKVÄM, KNARREVIK, GLADOM 100006; RAST 100092).
     * `extLen` (r11): the extension's length in cm (default 11, unsourced); a build's `keyExtLen` sets it (121030: 8.6).
     */
    function allenKey(s = 1, mat = M.charcoal, ext = false, { grip = "short", crank = false, size = null, extLen = 11 } = {}) {
      const g = new THREE.Group(), EXT = extLen, [LO, SH, r] = size || [6.5 * s, 2.4 * s, 0.16 * s];
      const [leg, armL] = grip === "long" ? [LO, SH] : [SH, LO];
      g.userData.tool = "allen"; // read by the dev audit: tip at the origin
      g.userData.arm = { leg, reach: ext ? 0.6 + EXT : armL, handle: crank ? SH : 0, thick: ext ? 1.1 : 0, width: ext ? 1.3 : 0 }; // read by turnTool: the arm sweeps a circle about the screw (thick, width: the extension's section)
      g.add(withEdges(new THREE.CylinderGeometry(r, r, leg, 6).translate(0, leg / 2, 0), mat, 40));
      const l = withEdges(new THREE.CylinderGeometry(r, r, armL, 6).translate(0, armL / 2, 0), mat, 40); l.rotation.z = -PI / 2; l.position.y = leg; g.add(l);
      if (crank) { const c = withEdges(new THREE.CylinderGeometry(r, r, SH, 6).translate(0, SH / 2, 0), mat, 40); c.position.set(armL, leg, 0); g.add(c); }
      if (ext) { const h = withEdges(new THREE.BoxGeometry(EXT, 1.1, 1.3), M.nylon, 30); h.position.set(0.6 + EXT / 2, SH, 0); g.add(h); }
      return g;
    }
    /** Screwdriver: tip at origin, handle along +y. */
    /** `flat` (round 6): a flat blade for slot heads (RAST's drawer stops, KALLAX's wall screws), tagged "flat". */
    /** `bit` (r11): the tip's radius in cm (a flat blade's half width), sized to the screw's recess; 0 keeps the default. */
    function screwdriver(s = 1, flat = false, { bit = 0 } = {}) {
      const g = new THREE.Group(), tipR = bit || 0.28 * s;
      g.userData.tool = flat ? "flat" : "phillips"; // read by the dev audit: tip at the origin
      if (flat) g.add(withEdges(new THREE.BoxGeometry(bit ? 2 * bit : 0.5 * s, 0.6 * s, 0.1 * s).translate(0, 0.3 * s, 0), M.steel, 40)); // the blade, its edge at the origin
      else {
        g.add(withEdges(new THREE.ConeGeometry(tipR, 0.6 * s, 4).translate(0, 0.3 * s, 0), M.steel, 40)).rotation.x = PI;
        const tip = g.children[0]; tip.rotation.x = PI; tip.position.y = 0.6 * s;
      }
      const shaftR = bit ? Math.max(0.22 * s, tipR * 0.8) : 0.22 * s; // a bigger bit on a shaft that carries it
      g.add(withEdges(new THREE.CylinderGeometry(shaftR, shaftR, 6 * s, 10).translate(0, 3.6 * s, 0), M.metal, 40));
      g.add(withEdges(new THREE.CylinderGeometry(1.05 * s, 0.9 * s, 7 * s, 8).translate(0, 10 * s, 0), flat ? M.lidRed : M.amber, 30)); // a red handle tells the flat blade apart
      g.add(withEdges(new THREE.CylinderGeometry(1.1 * s, 1.1 * s, 0.8 * s, 16).translate(0, 6.9 * s, 0), M.charcoal, 30));
      // one ridge down the handle: without it the 8 facets repeat every 45 degrees and a fast spin reads backwards
      g.add(withEdges(new THREE.BoxGeometry(0.35 * s, 6 * s, 0.35 * s).translate(1.0 * s, 10 * s, 0), M.charcoal, 30));
      return g;
    }
    /** A hex nut, turned about its own y axis. Tagged so the dev audit expects a spanner on it when it turns. */
    function nut(r = 0.85, h = 0.8, mat = M.steel) {
      const g = new THREE.Group();
      g.add(withEdges(new THREE.CylinderGeometry(r, r, h, 6).translate(0, -h / 2, 0), mat, 40));
      g.userData.nut = true; // read by the dev audit: a nut turn needs the step's spanner at it
      return g;
    }
    /**
     * An open-ring spanner whose ring centre is the origin (the tool's tip), handle along +z. Add it to the nut it turns.
     * `len` is the handle from 0.9 r out; `tube` the ring's tube radius and `width` the handle's width (r9: MARIUS 108184
     * is a small pressed spanner, its ring 1.6 cm across outside). The handle is no thicker than the ring.
     */
    function spanner(r = 1.25, len = 12, { tube = 0.4, width = 1.4 } = {}) {
      const g = new THREE.Group();
      g.userData.tool = "wrench"; // read by the dev audit: tip at the origin
      g.add(withEdges(new THREE.TorusGeometry(r, tube, 8, 18).rotateX(PI / 2), M.metal, 40));
      g.add(withEdges(new THREE.BoxGeometry(width, Math.min(0.45, 2 * tube), len).translate(0, 0, len / 2 + r * 0.9), M.metal, 40));
      return g;
    }
    // Hand tools other than the turning ones. Each carries userData.tool (the dev audit flags a step that lists a tool
    // it never shows) and has its working point at the origin.
    /** Claw hammer: striking face at the origin facing -y, handle along +x. */
    function hammer(s = 1) {
      const g = new THREE.Group(); g.userData.tool = "hammer";
      g.add(withEdges(new THREE.CylinderGeometry(0.75 * s, 0.75 * s, 5 * s, 12).translate(0, 2.5 * s, 0), M.charcoal, 40));
      g.add(withEdges(new THREE.BoxGeometry(14 * s, 1.1 * s, 0.9 * s).translate(7.5 * s, 2.5 * s, 0), M.oakSolid, 40));
      return g;
    }
    /** Rubber mallet: flat face at the origin facing -y, handle along +x. */
    function mallet(s = 1) {
      const g = new THREE.Group(); g.userData.tool = "mallet";
      g.add(withEdges(new THREE.CylinderGeometry(1.8 * s, 1.8 * s, 7 * s, 18).translate(0, 3.5 * s, 0), M.charcoal, 40));
      g.add(withEdges(new THREE.CylinderGeometry(0.55 * s, 0.6 * s, 15 * s, 10).rotateZ(PI / 2).translate(9.3 * s, 3.5 * s, 0), M.oakSolid, 40));
      return g;
    }
    /** Awl: point at the origin facing -y, handle up. */
    function awl(s = 1) {
      const g = new THREE.Group(); g.userData.tool = "awl";
      g.add(withEdges(new THREE.ConeGeometry(0.16 * s, 4 * s, 8).rotateX(PI).translate(0, 2 * s, 0), M.steel, 40));
      g.add(withEdges(new THREE.CylinderGeometry(0.7 * s, 0.9 * s, 5 * s, 12).translate(0, 6.5 * s, 0), M.oakSolid, 40));
      return g;
    }
    /** Pencil: tip at the origin facing -y. */
    function pencil(s = 1) {
      const g = new THREE.Group(); g.userData.tool = "pencil";
      g.add(withEdges(new THREE.CylinderGeometry(0.42 * s, 0.42 * s, 9 * s, 6).translate(0, 5.6 * s, 0), M.amber, 40));
      g.add(withEdges(new THREE.ConeGeometry(0.42 * s, 1.1 * s, 6).rotateX(PI).translate(0, 0.55 * s, 0), M.lidCream, 40));
      return g;
    }
    /** Cordless drill: bit tip at the origin facing -z. */
    function drill(s = 1) {
      const g = new THREE.Group(); g.userData.tool = "drill";
      g.add(withEdges(new THREE.BoxGeometry(2.6 * s, 3.2 * s, 8 * s).translate(0, 0, 6.8 * s), M.amber));
      g.add(withEdges(new THREE.BoxGeometry(2.1 * s, 6 * s, 2.6 * s).translate(0, -3.8 * s, 8.6 * s), M.charcoal));
      const chuck = withEdges(new THREE.CylinderGeometry(0.9 * s, 1.1 * s, 2 * s, 18).translate(0, s, 0), M.charcoal, 40); chuck.rotation.x = PI / 2; chuck.position.z = 2.8 * s; g.add(chuck);
      const bit = withEdges(new THREE.CylinderGeometry(0.2 * s, 0.2 * s, 2.8 * s, 8).translate(0, 1.4 * s, 0), M.steel, 40); bit.rotation.x = PI / 2; g.add(bit);
      return g;
    }
    /** Spirit level lying along x, bottom at y = 0. */
    function level(len = 60) {
      const g = new THREE.Group(); g.userData.tool = "level";
      g.add(block(len, 2.6, 2, M.amber));
      const vial = plain(new THREE.BoxGeometry(5, 0.8, 0.2), M.sageFab); vial.position.set(0, 1.3, 1.05); g.add(vial);
      const bubble = plain(new THREE.SphereGeometry(0.32, 10, 8), M.shade); bubble.position.set(0, 1.3, 1.15); g.add(bubble);
      return g;
    }
    /**
     * Strikes `tool` (face or point at its origin, working along its own -y) onto `point` in its parent's space,
     * `strikes` times from `at`. `point` may be a list with one point per strike (a part driven down moves its top).
     * `rot` (Euler, parent space) turns the tool to strike sideways: an awl into a leg's face.
     * `drive: [obj, key, values]` sets obj[key] to values[k] as strike k lands (a spindle tapped home in steps).
     * Returns when the tool is put away.
     */
    /**
     * `pushFrom: fitting` (r12, E8): before the first blow, a fingertip pushes that placed fitting in from outside the
     * face along its `out` (K.driveIn by hand), `stopShort` cm proud (default 0.8), as KALLAX's dowels go in; the blows
     * start once the finger has lifted off. Pass `drive` to move it home on the blows.
     */
    function tap(tl, tool, point, { at = tl.duration(), strikes = 3, lift = 5, beat = 0.32, yaw = 0, rot = null, drive = null, pushFrom = null, stopShort = 0.8 } = {}) {
      if (pushFrom) { driveIn(tl, [pushFrom], at, 0.45, null, { stopShort }); at += 0.75; } // 0.4 push, then the finger lifts off
      const pts = Array.isArray(point[0]) ? point : Array.from({ length: strikes }, () => point), end = at + strikes * beat;
      tool.visible = false;
      if (rot) tool.rotation.set(...rot); else tool.rotation.set(0, yaw, 0);
      const up = new THREE.Vector3(0, 1, 0).applyEuler(tool.rotation).multiplyScalar(lift); // backs off along its handle
      tl.set(tool, { visible: true }, at).set(tool.rotation, { x: tool.rotation.x, y: tool.rotation.y, z: tool.rotation.z }, at); // a second tap() with another rot on the same tool
      // drop records of timelines a step change killed (gsap detaches them), so they don't pile up on the page
      tool.userData.taps = (tool.userData.taps || []).filter((e) => e.tl.parent);
      for (let k = 0; k < strikes; k++) {
        const [x, y, z] = pts[k], hit = at + k * beat + beat / 2, high = { x: x + up.x, y: y + up.y, z: z + up.z };
        tl.fromTo(tool.position, high, { x, y, z, duration: beat / 2, ease: "power2.in", immediateRender: false }, at + k * beat)
          .to(tool.position, { ...high, duration: beat / 2, ease: "power2.out" }, hit);
        if (drive) tl.set(drive[0], { [drive[1]]: drive[2][k] }, hit); // the part moves on the blow, not between blows
        (tool.userData.taps ||= []).push({ tl, t: hit, p: [x, y, z], back: up.clone().normalize().toArray() }); // dev audit: is the blow in view
      }
      tl.set(tool, { visible: false }, end);
      return end;
    }
    /**
     * Hammers press-in fasteners home (RAST drawer screws 110519, manual 19: ribbed shanks, knocked in, never turned).
     * Each one appears pushed half in by hand along its `out`, then `tool` strikes its head `strikes` times and it moves
     * in on each blow. All of `list` must share one parent; the tool is moved into it. Tags each as driven, so the dev
     * audit checks it is in view and does not take it for a hand-slid screw. Returns when the tool is put away.
     * @param {gsap.core.Timeline} tl
     * @param {THREE.Object3D[]} list fasteners from K.placedScrew / K.placedFitting (home, rot and out set)
     * @param {THREE.Object3D} tool a K.hammer or K.mallet
     */
    function hammerIn(tl, list, tool, at = 0, { strikes = 3, beat = 0.3, head = 0.3 } = {}) {
      if (!list.length) return at;
      list[0].parent.add(tool);
      list.forEach((f) => {
        const h = f.userData.home, o = f.userData.out, start = 0.5;
        const pos = (frac) => [h[0] + o[0] * frac, h[1] + o[1] * frac, h[2] + o[2] * frac];
        const up = new THREE.Vector3(0, head, 0).applyEuler(new THREE.Euler(...f.userData.rot)); // the head's top, back along the shaft
        const after = Array.from({ length: strikes }, (_, k) => start * (1 - (k + 1) / strikes));
        const [x0, y0, z0] = pos(start);
        f.visible = false; tl.set(f, { visible: true }, at).set(f.position, { x: x0, y: y0, z: z0 }, at);
        after.forEach((fr, k) => { const [x, y, z] = pos(fr); tl.set(f.position, { x, y, z }, at + k * beat + beat / 2); }); // moves on the blow
        const end = tap(tl, tool, after.map((fr) => { const p = pos(fr); return [p[0] + up.x, p[1] + up.y, p[2] + up.z]; }),
          { at, strikes, lift: 4, beat, rot: f.userData.rot });
        noteDriven(f, Object.assign(liveDriven(tl, tl.recent(), { start: at, t: end }), { by: "hammer" }));
        at = end + 0.05;
      });
      return at;
    }
    function arrowMesh() {
      const g = new THREE.Group(), arc = PI * 1.45, r = 4;
      const torus = plain(new THREE.TorusGeometry(r, 0.45, 10, 56, arc), M.arrow);
      const head = plain(new THREE.ConeGeometry(1.15, 2.5, 18), M.arrow);
      head.position.set(r * Math.cos(arc), r * Math.sin(arc), 0); head.rotation.z = arc;
      torus.add(head); torus.rotation.x = PI / 2; g.add(torus);
      return g;
    }

    /**
     * r15 (E1): a two-way turn arrow (a head at each end of the arc), as the manuals' levelling insets draw round a foot.
     * Its gap faces the default front-right view, so the two heads meet in front of the foot, side on: a gap behind or a
     * half ring put the heads at the foot's sides, seen end on.
     */
    function twoWayArrowMesh() {
      const g = new THREE.Group(), arc = PI * 1.6, r = 4;
      const torus = plain(new THREE.TorusGeometry(r, 0.45, 10, 56, arc), M.arrow);
      [[arc, arc], [0, PI]].forEach(([at, rz]) => { const head = plain(new THREE.ConeGeometry(1.15, 2.5, 18), M.arrow); head.position.set(r * Math.cos(at), r * Math.sin(at), 0); head.rotation.z = rz; torus.add(head); });
      torus.rotation.set(PI / 2, 0, PI * 1.25 - arc / 2); g.add(torus);
      return g;
    }

    // ---------- shared stage helpers ----------
    const arrow = arrowMesh(); arrow.visible = false; scene.add(arrow);
    // r15 (E1): one per levelled foot (the manuals level two at a time; four covers a table)
    const footArrows = Array.from({ length: 4 }, () => { const a = twoWayArrowMesh(); a.visible = false; scene.add(a); return a; });
    const shadow = plain(new THREE.PlaneGeometry(1, 1), M.shadow); shadow.rotation.x = -PI / 2; shadow.renderOrder = 1; scene.add(shadow);
    const ringGeo = new THREE.RingGeometry(0.32, 0.42, 48), hitGeo = new THREE.CylinderGeometry(1, 1, 2, 16);
    const pool = Array.from({ length: 6 }, (_, i) => {
      // the holder carries the position and a scale that keeps the ring's size on screen when a follow zooms in (v117)
      const holder = new THREE.Group(); scene.add(holder);
      const ring = plain(ringGeo, M.ring); ring.rotation.x = -PI / 2; ring.visible = false; holder.add(ring);
      const hit = plain(hitGeo, M.hit); hit.visible = false; hit.userData.task = i; scene.add(hit);
      return { ring, hit, holder };
    });

    // ---------- camera rig ----------
    const cam = { tx: 0, ty: 40, tz: 0, zoom: 0.5, yaw: 0, up: 1 }; // up: 1 looks down as usual, < 0 from below
    // the viewer's own zoom (pinch, ctrl-wheel, the zoom buttons) on top of whatever the step's camera does; each step
    // and the demo start back at 1
    const userView = { zoom: 1 }, USER_ZOOM = [0.6, 3];
    const clampZoom = (z) => Math.max(USER_ZOOM[0], Math.min(USER_ZOOM[1], z));
    const dir = new THREE.Vector3();
    /**
     * The view for canvas aspect a (width / height): VIEW_H tall, and never narrower than VIEW_H. A phone stage is a
     * little taller than wide (348 × 360 at 390 px), and fitting the height alone cropped the sides that a square
     * desktop stage shows (LACK step 3, phone pass). From a = 1 up it is the same view as before.
     */
    function fitFrustum(a) {
      const hw = VIEW_H * Math.max(a, 1) / 2, hh = VIEW_H / Math.min(a, 1) / 2;
      camera.left = -hw; camera.right = hw; camera.top = hh; camera.bottom = -hh;
      camera.updateProjectionMatrix();
    }
    function resize() {
      const w = box.clientWidth, h = box.clientHeight; if (!w || !h) return;
      renderer.setSize(w, h, false);
      fitFrustum(w / h);
    }
    const ro = new ResizeObserver(resize); ro.observe(box);
    function placeCamera() {
      dir.copy(BASE_DIR); dir.y *= cam.up; dir.normalize().applyAxisAngle(new THREE.Vector3(0, 1, 0), cam.yaw).multiplyScalar(900);
      camera.position.set(cam.tx + dir.x, cam.ty + dir.y, cam.tz + dir.z);
      camera.lookAt(cam.tx, cam.ty, cam.tz); camera.zoom = cam.zoom * K.zoomScale * userView.zoom; camera.updateProjectionMatrix();
    }

    // ---------- labels ----------
    const labelLayer = $("labels"), bigNum = $("bignum"), tmp = new THREE.Vector3();
    let labels = [];
    /**
     * Labels at points in `parent`'s frame (the product root by default). `after: [tl, t]` keeps a label hidden until
     * `tl` reaches `t`, as K.tasks does for rings: a label placed for the end pose floats while the step turns the
     * product over (NISSAFORS step 4, v123). A `tl.set`, so a looping timeline hides it again when it rewinds.
     */
    const SIDES = new Set(["left", "right", "below", "above"]), SIDE_GAP = 4; // px between a beside tag and its point
    function setLabels(list) {
      labelLayer.innerHTML = "";
      if (!list.length) anchors.forEach((g) => g.position.fromArray(g.userData.labelAnchor)); // a new step (clearStage, the audit) starts them home
      labels = list.map((l) => {
        const el = document.createElement("div"); el.className = "tag" + (l.cls ? " " + l.cls : ""); el.innerHTML = l.html;
        if (l.dir) el.dir = l.dir; labelLayer.appendChild(el);
        if (l.after) { el.style.visibility = "hidden"; l.after[0].set(el, { visibility: "visible" }, l.after[1]); }
        // `until: [tl, t]` (r8): shown until `tl` reaches `t`, then hidden (a label for a pose the step turns away from)
        // r17: with `after` too, it shows from `after` to `until`: until's own show at 0 overrode after's wait, so the tag
        // showed from the start. Both on one timeline, so a loop rewinds them in order
        if (l.until && l.after) {
          if (l.until[0] !== l.after[0]) throw new Error("setLabels: after and until on different timelines");
          if (l.until[1] <= l.after[1]) throw new Error("setLabels: until must come after after");
          l.until[0].set(el, { visibility: "hidden" }, l.until[1]);
        } else if (l.until) l.until[0].set(el, { visibility: "visible" }, 0).set(el, { visibility: "hidden" }, l.until[1]);
        // r15: `away: [tl, t0, t1]` hides it from t0 to t1, as K.tasks({ away }) does for rings: the work it names is moved
        // off for a while (HYLLIS step 6's unit set aside while the wall is drilled)
        if (l.away) { l.away[0].set(el, { visibility: "hidden" }, l.away[1]); if (l.away[2] !== undefined) l.away[0].set(el, { visibility: "visible" }, l.away[2]); }
        // `on: part` (r11): the label sits on the part itself, at the centre of its own box, and rides with it (a parts
        // layout names each group on one of its parts; dropIn lifts it at build, so a root-space point would be stale)
        // `face: "top"` (r12, E10): on the part's top face above its centre, not the vertex nearest the centre (KNAGGLIG's
        // "1x" sat on the back edge)
        // `small` read once here: the stacker drops it per frame from a class (no DOM query each frame)
        // r16: `side: "left" | "right" | "below" | "above"` sets the tag beside its point, its near edge SIDE_GAP px from it,
        // not centred on it: a centred tag hid the small parts it named (RAST, LACK coffee, MARIUS, GLADOM step 1)
        if (l.side && !SIDES.has(l.side)) throw new Error("setLabels: unknown side " + l.side);
        const hasSmall = !!el.querySelector("small"), lay = { i: 0, x: 0, y: 0, x0: 0, y0: 0, hw: 0, hh: 0, on: false, dx: 0, dy: 0 }, side = l.side || null;
        // r16 merge: an `on` tag set beside its part keeps the part's own box, so the tag clears the whole part, not just its
        // centre (NISSAFORS's Allen key was 77% under a tag set right of its centre)
        const edge = l.on && side ? localBox(l.on) : null;
        if (l.on) return { el, pos: l.face === "top" ? topCentre(l.on) : localCentre(l.on), parent: l.on, part: l.on, loose: !!l.loose, html: l.html, hasSmall, lay, side, edge };
        return { el, pos: new THREE.Vector3(...l.at), parent: l.parent || active.root, part: null, loose: !!l.loose, html: l.html, hasSmall, lay, side, edge };
      });
    }
    /**
     * r12 (E10): the point on a part's top face (world up) straight above the centre of its shown meshes, in its own
     * frame; the nearest-vertex centre when nothing of it lies above that centre (a frame, a basket).
     */
    const topRay = new THREE.Raycaster();
    function topCentre(o) {
      o.updateWorldMatrix(true, true);
      const meshes = [], bx = new THREE.Box3();
      o.traverse((m) => {
        if (!m.isMesh || m.material === M.hole) return;
        for (let p = m; p && p !== o; p = p.parent) if (!p.visible) return;
        meshes.push(m); bx.expandByObject(m);
      });
      if (bx.isEmpty()) return localCentre(o);
      const c = bx.getCenter(new THREE.Vector3());
      topRay.set(new THREE.Vector3(c.x, bx.max.y + 10, c.z), new THREE.Vector3(0, -1, 0)); topRay.far = bx.max.y - bx.min.y + 20;
      const hit = topRay.intersectObjects(meshes, false)[0];
      return hit ? o.worldToLocal(hit.point.clone()) : localCentre(o);
    }
    /** The box of a part's shown meshes (holes left out), in its own frame. */
    function localBox(o) {
      o.updateWorldMatrix(true, true);
      const inv = new THREE.Matrix4().copy(o.matrixWorld).invert(), bx = new THREE.Box3(), mb = new THREE.Box3(), m4 = new THREE.Matrix4();
      o.traverse((m) => {
        if (!m.isMesh || m.material === M.hole) return;
        for (let p = m; p && p !== o; p = p.parent) if (!p.visible) return;
        if (!m.geometry.boundingBox) m.geometry.computeBoundingBox();
        bx.union(mb.copy(m.geometry.boundingBox).applyMatrix4(m4.multiplyMatrices(inv, m.matrixWorld)));
      });
      return bx;
    }
    /** The centre of a part's shown meshes (holes left out), in its own frame. */
    function localCentre(o) {
      const bx = localBox(o), inv = new THREE.Matrix4().copy(o.matrixWorld).invert(), m4 = new THREE.Matrix4();
      if (bx.isEmpty()) return new THREE.Vector3();
      // on the part, not in the air its box holds (a frame, a basket): the vertex nearest the box centre
      const c = bx.getCenter(new THREE.Vector3()), v = new THREE.Vector3(), best = c.clone(); let d = Infinity;
      o.traverse((m) => {
        if (!m.isMesh || m.material === M.hole || !m.geometry.attributes.position) return;
        for (let p = m; p && p !== o; p = p.parent) if (!p.visible) return;
        m4.multiplyMatrices(inv, m.matrixWorld); const pos = m.geometry.attributes.position, step = Math.max(1, Math.floor(pos.count / 4000));
        for (let i = 0; i < pos.count; i += step) { v.fromBufferAttribute(pos, i).applyMatrix4(m4); const e = v.distanceToSquared(c); if (e < d) { d = e; best.copy(v); } }
      });
      return best;
    }
    /**
     * Step 1 layouts (r11): lays `list` out on the floor of `root` in a row from `at` ([x, z], root space), `dx` apart
     * along x, wrapping after `per` items into a new row `dz` further along z. `lie`: "side" turns each fitting's axis
     * (its local y) along z, as the parts pages draw screws side by side; "up" keeps it upright, "down" upside down. Each
     * part is moved onto `root` (its pose set there) and shown; its parent, pose and visibility are kept, and `K.unLay()` (first
     * thing in reset()) hands every laid part back. Fittings hidden until their step (RAST's bags) show this way.
     * `lie` may also be an Euler array, or a function of the part giving one. `stack: true` piles the parts at `at`, each
     * on the one before it (a drawer kit's panels), by their shown meshes only (r13, E2: RAST's top with its hidden
     * brackets floated the rails 3.4 cm). Each laid part's root pose is recorded (r13, E4): `K.fromFloor` carries it from
     * there, so kits never hard-code a floor pose.
     */
    const laid = new Map();
    /** World-space box of `o`'s shown meshes (hole decals left out); empty when none shows. */
    function shownBox(o, skip = null) {
      const bx = new THREE.Box3(), mb = new THREE.Box3();
      o.updateWorldMatrix(true, true);
      o.traverse((m) => {
        if (!m.isMesh || m.material === M.hole || (skip && skip(m))) return;
        for (let p = m; p && p !== o.parent; p = p.parent) if (!p.visible) return;
        if (!m.geometry.boundingBox) m.geometry.computeBoundingBox();
        bx.union(mb.copy(m.geometry.boundingBox).applyMatrix4(m.matrixWorld));
      });
      return bx;
    }
    const LIE = { side: [PI / 2, 0, 0], up: [0, 0, 0], down: [PI, 0, 0] };
    /**
     * r18: a mesh of `o` that belongs to a fitting seated in it (a screw, plug, pin, dowel or cam inside the part's
     * group), not to the part itself. K.layOut sets a part on the floor and stacks parts by their own meshes only: seated
     * screws, plugs and pins held TORALD's and BILLY's stacked panels 2.6-3.4 cm up. A laid fitting is itself `o`, so
     * its own meshes count.
     */
    const isFitting = (o) => !!(o.userData.fastener || o.userData.fitting || o.userData.screwLike || o.userData.nut || o.userData.bolt);
    const inFittingOf = (o) => (m) => { for (let q = m; q && q !== o; q = q.parent) if (isFitting(q)) return true; return false; };
    function layOut(root, list, { at = [0, 0], dx = 1.6, dz = 2, per = 0, lie = "side", stack = false } = {}) {
      list.forEach((o, i) => {
        if (!laid.has(o)) laid.set(o, { parent: o.parent, p: o.position.clone(), q: o.quaternion.clone(), s: o.scale.clone(), v: o.visible });
        const rot = typeof lie === "function" ? lie(o) : Array.isArray(lie) ? lie : LIE[lie];
        if (!rot) throw new Error("layOut: unknown lie " + lie);
        root.add(o); o.visible = true; o.scale.set(1, 1, 1); o.rotation.set(...rot);
        const col = stack ? 0 : per ? i % per : i, row = stack ? 0 : per ? Math.floor(i / per) : 0;
        o.position.set(at[0] + col * dx, 0, at[1] + row * dz);
      });
      // r18: on the floor and in the stack by the part's own meshes (inFittingOf), unless it has none
      const own = (o) => { const skip = inFittingOf(o); return shownBox(o, skip).isEmpty() ? null : skip; };
      list.forEach((o) => restOn(o, own(o)));
      if (stack) { let h = 0; list.forEach((o) => { const bx = shownBox(o, own(o)); if (bx.isEmpty()) return; o.position.y += h; h += bx.max.y - bx.min.y; }); }
      list.forEach((o) => { laid.get(o).at = { p: o.position.clone(), q: o.quaternion.clone() }; }); // root space: layOut puts it on root
      return list;
    }
    /**
     * r17 merge: step 1's bags as a grid of box groups, each laid with K.layOut: group i in column i % cols (`dx` apart,
     * centred on at[0]) and row floor(i / cols) (`dz` apart from at[1]). A group is { list, html, lie, gap, per, side }:
     * its parts `gap` apart, `per` to a row 6 cm deep. Returns the tags, each beside the last part of its group's first row
     * (side "right" unless given). Meant for a square-on view (camTo yaw K.yawToward([0, 0, 1])): each grid row runs across
     * the screen and each tag stands right of its group, so a narrow stage stacks no tag onto another group's row. Seen from
     * the default corner, the grid's rows and columns both ran diagonally and RAST's 23 tags piled up on a phone
     */
    function bagGrid(root, groups, { at = [0, 0], cols = 3, dx = 66, dz = 24 } = {}) {
      return groups.map(({ list, html, lie = "side", gap = 1.6, per = 4, side = "right" }, i) => {
        if (!list.length) throw new Error(`bagGrid: group ${i} has no parts`);
        layOut(root, list, { at: [at[0] + (i % cols - (cols - 1) / 2) * dx, at[1] + Math.floor(i / cols) * dz], dx: gap, lie, per, dz: 6 });
        return { html, on: list[Math.min(per, list.length) - 1], side };
      });
    }
    /** Hands every laid part back (or only those in `only`): its parent, pose and visibility from before K.layOut. */
    function unLay(only = null) {
      (only ? only.filter((o) => laid.has(o)) : [...laid.keys()]).forEach((o) => {
        const h = laid.get(o); laid.delete(o);
        if (h.parent) h.parent.add(o); else if (o.parent) o.parent.remove(o); o.position.copy(h.p); o.quaternion.copy(h.q); o.scale.copy(h.s); o.visible = h.v;
      });
    }
    /** Root-space pose a K.layOut call left `part` in, as K.carry's `from`, or null when it isn't laid out now. */
    function laidPose(part) {
      const h = laid.get(part); if (!h || !h.at) return null;
      const { p, q } = h.at; return (g) => { g.position.copy(p); g.quaternion.copy(q); };
    }
    /**
     * r13 (E4): carries a part K.layOut laid on the floor (this step, before this call) from that floor pose to where the
     * step uses it, so a kit never hard-codes a floor pose. The part goes back to its own parent (as `K.unLay([part])`),
     * shown; `pose(part)` then sets its end pose in that parent (default: its pose from before layOut). With `inRoot: true`
     * it stays on root instead (reset()'s K.unLay still hands it back) and `pose(part)` sets its end in root space: for a
     * parent that turns over before the carry (KNARREVIK's table), since K.carry's start pose is worked out in the
     * parent's frame when it is called and would ride the turn. Other options as K.carry; `via: [pose, ...]` adds root-space
     * waypoints between the floor and the end (K.carryPath). Returns the end time.
     * r18: `rise: d` adds a first waypoint d cm straight over its floor spot, still lying as laid (BILLY read
     * K.laidPose before the carry for this). carryPath's `land` and `turns` pass through.
     */
    function fromFloor(tl, part, at, { pose = null, inRoot = false, via = [], rise = 0, ...opts } = {}) {
      const from = laid.get(part) && laid.get(part).at;
      if (!from) throw new Error("fromFloor: the part is not laid out in this step (K.layOut it first)");
      const start = { p: from.p.toArray(), q: from.q.toArray() };
      const up = rise ? [{ p: [start.p[0], start.p[1] + rise, start.p[2]], q: start.q }] : [];
      if (inRoot) part.visible = true; else { unLay([part]); part.visible = true; }
      if (pose) pose(part);
      const legs = [...up, ...via];
      return legs.length || opts.land || opts.turns ? carryPath(tl, part, [start, ...legs], { at, ...opts }) : carry(tl, part, start, { at, ...opts });
    }
    /**
     * A label's moving anchor (r11, E4): an empty group in `parent` at `at` (its frame) for a label that follows the work,
     * as `setLabels([{ ..., at: [0, 0, 0], parent: anchor }])`. The kit moves it per stage with `tl.set(anchor.position,
     * {...}, t)`; the engine puts it back at `at` when the next step starts (setLabels([]) from clearStage), so reset()
     * needn't. Make it once, at build time (HYLLIS step 6: the "32x" tag on the shelf row being tightened).
     */
    const anchors = new Set();
    function labelAnchor(parent, at = [0, 0, 0]) {
      const g = new THREE.Group(); g.userData.labelAnchor = at.slice(); g.position.fromArray(at); parent.add(g); anchors.add(g);
      return g;
    }
    /**
     * Dev audit (r10): each label's world anchor, whether it shows now (`after` / `until` read off its visibility), and
     * `loose` (a label pointing at a group on purpose, exempt from the label-near-its-part check).
     */
    function labelAnchors() {
      // r15: `anchored`: the tag rides a K.labelAnchor the kit moves from group to group, so it names what it is over now
      // r16: `part` the part an `on:` tag names (null for a point), `side` where it sits beside its point
      return labels.map((l) => ({ at: l.parent.localToWorld(l.pos.clone()), on: l.el.style.visibility !== "hidden", loose: l.loose, html: l.html, anchored: anchors.has(l.parent), part: l.part, side: l.side }));
    }
    const COMPACT_W = 400; // px of stage width
    const SHORT_DRIFT = 40; // px: the dev audit's label drift limit (A10)
    const LONG_DRIFT = 25; // px: a short tag back this near its part shows its article number again (hysteresis)
    const KEEP_SLACK = 12; // px: a tag keeps last frame's spot while that is no more than this further than the best one
    const order = [], placed = []; // the stacker's working lists, reused every frame
    // r16: the points `side` tags name, in px [x0, y0, x1, y1, ...] this frame: a tag moved by the stacker keeps off them,
    // so it isn't pushed back over the small part another tag was set beside (RAST step 1 on a phone)
    const sidePts = [];
    const onSidePt = (a, x, y) => { for (let k = 0; k < sidePts.length; k += 2) if (Math.abs(sidePts[k] - x) < a.hw + 2 && Math.abs(sidePts[k + 1] - y) < a.hh + 2) return true; return false; };
    /** Whether tag `a` centred at (x, y) would touch the placed tag `p` (2 px gap). */
    const meets = (a, x, y, p) => Math.abs(x - p.x) < a.hw + p.hw + 2 && Math.abs(y - p.y) < a.hh + p.hh + 2;
    /** Whether tag `a` centred at (x, y) lies in the label band and touches none of the first `n` placed tags. */
    function spotFree(a, x, y, n, w, top, bottom) {
      if (x < a.hw + 4 || x > w - a.hw - 4 || y < top || y > bottom) return false;
      for (let k = 0; k < n; k++) if (meets(a, x, y, placed[k])) return false;
      return !onSidePt(a, x, y);
    }
    /** Whether tag `a`, `hw` half-wide (its width with the article number), fits at its part's own spot. */
    function wideFits(a, hw, w, top, bottom) {
      if (a.x0 < hw + 4 || a.x0 > w - hw - 4 || a.y0 < top || a.y0 > bottom) return false;
      for (let k = 0; k < placed.length; k++) {
        const p = placed[k];
        if (p !== a && Math.abs(a.x0 - p.x) < hw + p.hw + 2 && Math.abs(a.y0 - p.y) < a.hh + p.hh + 2) return false;
      }
      return true;
    }
    function updateLabels() {
      const w = box.clientWidth, h = box.clientHeight;
      // r12 (E9): a narrow stage (a phone) shows "2x", not "2x 109049": the numbers crowded RAST and KALLAX step 1
      const compact = w > 0 && w < COMPACT_W; if (labelLayer.classList.contains("compact") !== compact) labelLayer.classList.toggle("compact", compact);
      // keep labels in the band between the mode toggle (top) and the playback controls (bottom),
      // which matters on phones where the stage is short and the badge sits near the top edge
      const top = 66, bottom = h - 64;
      // and across: a label whose point is on screen stays whole at the side (phone pass: RAST 4, LINNMON 1 ran off the
      // edge). One whose point is off the side (a K.follow close-up on other work) is hidden: pinned to the edge, it
      // named a part that wasn't there
      // The step number (bignum) covers the top-left corner under the mode toggle: a label there moves below it
      const bn = bigNum && !bigNum.hidden && bigNum.offsetWidth && bigNum.offsetParent === box.offsetParent ? [bigNum.offsetLeft - box.offsetLeft, bigNum.offsetTop - box.offsetTop, bigNum.offsetWidth, bigNum.offsetHeight] : null;
      // all reads first: one layout per frame. A label hidden last frame reads 0 wide, so it keeps its last measured size
      for (let i = 0; i < labels.length; i++) {
        const l = labels[i], a = l.lay, ow = l.el.offsetWidth;
        if (ow) { a.hw = ow / 2; a.hh = l.el.offsetHeight / 2; if (!l.el.classList.contains("short")) l.wideHw = a.hw; }
      }
      // then the writes (hidden), so no read follows a write in the frame
      order.length = 0; sidePts.length = 0;
      for (let i = 0; i < labels.length; i++) {
        const l = labels[i], a = l.lay;
        tmp.copy(l.pos); l.parent.localToWorld(tmp); tmp.project(camera);
        const px = (tmp.x + 1) / 2 * w, py = (1 - tmp.y) / 2 * h, sd = l.side;
        // r16 merge: beside a part (`on` + side), the point moves out to the edge of the part's projected box on that side
        let ex = px, ey = py;
        if (l.edge && !l.edge.isEmpty()) {
          const b = l.edge; let lo = Infinity, hi = -Infinity;
          for (let c = 0; c < 8; c++) {
            tmp.set(c & 1 ? b.max.x : b.min.x, c & 2 ? b.max.y : b.min.y, c & 4 ? b.max.z : b.min.z); l.parent.localToWorld(tmp); tmp.project(camera);
            const v = sd === "left" || sd === "right" ? (tmp.x + 1) / 2 * w : (1 - tmp.y) / 2 * h;
            if (v < lo) lo = v; if (v > hi) hi = v;
          }
          if (sd === "right") ex = hi; else if (sd === "left") ex = lo; else if (sd === "below") ey = hi; else ey = lo;
        }
        // r16: a `side` tag's centre is shifted so its near edge sits SIDE_GAP px from the point; shown or hidden by the point
        const cx = sd === "right" ? ex + a.hw + SIDE_GAP : sd === "left" ? ex - a.hw - SIDE_GAP : px, cy = sd === "below" ? ey + a.hh + SIDE_GAP : sd === "above" ? ey - a.hh - SIDE_GAP : py;
        a.i = i; a.x = Math.min(w - a.hw - 4, Math.max(a.hw + 4, cx));
        l.el.hidden = px < 0 || px > w;
        a.y = Math.min(bottom, Math.max(top, cy));
        if (bn && a.x - a.hw < bn[0] + bn[2] && a.y - a.hh < bn[1] + bn[3] && a.y + a.hh > bn[1]) a.y = Math.max(a.y, bn[1] + bn[3] + a.hh + 2);
        a.on = !l.el.hidden && l.el.style.visibility !== "hidden"; a.x0 = a.x; a.y0 = a.y;
        if (!a.on) continue;
        if (sd) sidePts.push(ex, ey);
        // top first (then left): insertion into the reused list, no sort and no new array
        let k = order.length; order.push(a);
        while (k > 0 && (order[k - 1].y > a.y || (order[k - 1].y === a.y && order[k - 1].x > a.x))) { order[k] = order[k - 1]; k--; }
        order[k] = a;
      }
      // labels that would overlap move apart, top first: a parts layout names several small parts lying close together, and
      // on a phone stage their labels piled into one unreadable block (MARIUS and KALLAX step 1, phone pass).
      // r12 (A10): each label takes the free spot nearest its part: just below, above or beside a label it meets, or tucked
      // half a width over (a column of tags staggers instead of stacking). Spots stay in the band above the controls,
      // as the old stack did. Last frame's offset is kept while it is free and nearly as near, so a tag in a follow
      // close-up doesn't hop between spots. Gaps are the test's 2 px plus 1, so a spot found is free. None free in the
      // band: the old downward stack (a label only moves down, so that pass ends)
      placed.length = 0;
      for (let j = 0; j < order.length; j++) {
        const a = order[j], n = placed.length;
        let hit = onSidePt(a, a.x, a.y);
        for (let k = 0; k < n && !hit; k++) hit = meets(a, a.x, a.y, placed[k]);
        if (hit) {
          let bx = 0, by = 0, bd = Infinity;
          for (let k = 0; k < n; k++) {
            const p = placed[k], dy = p.hh + a.hh + 3, dx = p.hw + a.hw + 3;
            for (let c = 0; c < 8; c++) {
              const x = c < 2 ? a.x : c === 2 ? p.x + dx : c === 3 ? p.x - dx : c & 1 ? p.x - dx / 2 : p.x + dx / 2;
              const y = c === 0 ? p.y + dy : c === 1 ? p.y - dy : c < 4 ? a.y : c < 6 ? p.y + dy : p.y - dy;
              const d2 = (x - a.x0) * (x - a.x0) + (y - a.y0) * (y - a.y0);
              if (d2 < bd && spotFree(a, x, y, n, w, top, bottom)) { bd = d2; bx = x; by = y; }
            }
          }
          const kx = a.x0 + a.dx, ky = a.y0 + a.dy, kd = Math.hypot(a.dx, a.dy);
          if ((a.dx || a.dy) && (bd === Infinity || kd <= Math.sqrt(bd) + KEEP_SLACK) && spotFree(a, kx, ky, n, w, top, bottom)) { a.x = kx; a.y = ky; }
          else if (bd < Infinity) { a.x = bx; a.y = by; }
          else for (let k = 0; k < n; k++) { const p = placed[k]; if (meets(a, a.x, a.y, p)) { a.y = Math.max(a.y, p.y + p.hh + a.hh + 3); k = -1; } }
        }
        placed.push(a);
      }
      // a tall stack stays on the stage: its last labels may overlap rather than slide off under the controls (review)
      for (let j = 0; j < placed.length; j++) { const a = placed[j]; a.y = Math.min(a.y, h - a.hh - 2); }
      // r12 (A10): how far the stacker pushed each tag from where its part projects, for the dev audit.
      // A tag pushed more than SHORT_DRIFT px off its part drops its article number (the count stays) and is laid out again
      // next frame, narrower: mid-size stages (576-700 px) crowded parts layouts the compact phone rule doesn't cover. It
      // gets the number back once it sits within LONG_DRIFT px and its full width would fit at its part's own spot
      // (so it doesn't flick between the two every frame)
      for (let i = 0; i < labels.length; i++) {
        const l = labels[i], a = l.lay, ddx = a.x - a.x0, ddy = a.y - a.y0, drift = Math.hypot(ddx, ddy);
        a.dx = a.on ? ddx : 0; a.dy = a.on ? ddy : 0;
        if (l.hasSmall) {
          const short = l.el.classList.contains("short");
          if (!short && a.on && drift > SHORT_DRIFT) l.el.classList.add("short");
          else if (short && a.on && drift < LONG_DRIFT && wideFits(a, l.wideHw || a.hw, w, top, bottom)) l.el.classList.remove("short");
        }
        l.drift = drift; l.el.style.left = a.x.toFixed(1) + "px"; l.el.style.top = a.y.toFixed(1) + "px";
      }
    }
    /** Dev audit (r12, A10): lays the labels out now, through the current camera, and returns each one's stacking drift in px. */
    function labelLayout() { updateLabels(); updateLabels(); return labels.map((l) => l.drift || 0); } // twice: as 2 frames, after any tag went short

    // ---------- tween registry ----------
    let live = [];
    // undoes for the demo's flying pieces: clearStage puts each back in its final pose, so a demo cut short mid-flight
    // never leaves a spun pose for a part that no step's reset re-homes (round 7 review)
    let demoUndo = [];
    const reg = (t) => (live.push(t), t);
    const tw = (t, v) => reg(gsap.to(t, v));
    const from = (t, v) => reg(gsap.from(t, v));
    const fromTo = (t, a, b) => reg(gsap.fromTo(t, a, b));
    const tl = (v) => reg(gsap.timeline(v));

    // ---------- product context ----------
    let active = null;           // { id, root, spot, view, ... } built product
    const built = {};
    const local = new THREE.Vector3();
    function toWorld(p) { active.root.updateMatrixWorld(true); local.set(p[0], p[1], p[2]); active.root.localToWorld(local); return [local.x, local.y, local.z]; }
    /**
     * Root-space position of point p in obj's own frame, for task rings, labels and camera targets on a part the step
     * has posed (KNARREVIK on its side). Hand-mapped points broke whenever the pose changed.
     */
    function rootPoint(obj, p = [0, 0, 0]) { active.root.updateMatrixWorld(true); local.set(p[0], p[1], p[2]); obj.localToWorld(local); active.root.worldToLocal(local); return [local.x, local.y, local.z]; }
    /**
     * Frames root-space point p at `zoom`. `yaw` (radians about y, 0 = the default front-right view) turns the camera
     * to face the side a step works on: screws on faces turned away from the default view are hidden otherwise.
     * Dragging and double-click reset work around the step's yaw.
     */
    let stepYaw = 0, yawTween = null, stepZoom = 0;
    // r16: the step's own view (its last camTo that is not a follow's close-up), root space: a looping step returns to it
    // as each pass restarts (K.follow's restart call). Cleared by clearStage
    let stepView = null;
    /** `up`: 1 the usual view from above; negative looks up at an underside (screws driven from below). */
    function camTo(p, zoom, { yaw = 0, up = 1, dur = 1.3, ease = "expo.inOut", close = false } = {}) {
      const w = toWorld(p); stepYaw = yaw;
      if (!close) { stepZoom = zoom * (VIEW_H / active.view); stepView = { p: [p[0], p[1], p[2]], zoom, yaw, up }; } // the overview the task rings are sized for (a follow is `close`)
      // a new move replaces the one in flight: K.follow's first call landed while the step's 1.3 s overview tween still
      // ran, and the older tween pulled the camera back when the follow ended (review v107)
      gsap.killTweensOf(cam, "tx,ty,tz,zoom,up"); if (yawTween) yawTween.kill();
      tw(cam, { tx: w[0], ty: w[1], tz: w[2], zoom: zoom * (VIEW_H / active.view), up, duration: dur, ease });
      yawTween = tw(cam, { yaw, duration: dur, ease }); // its own tween, so a drag can take over (pointerdown kills it)
    }
    /** The camTo yaw that looks at the model from root-space direction d (only x, z count): face a radial screw head-on. */
    const yawToward = (d) => {
      const w = Math.atan2(d.x ?? d[0], d.z ?? d[2]) - Math.atan2(BASE_DIR.x, BASE_DIR.z) - cam.yaw;
      return cam.yaw + Math.atan2(Math.sin(w), Math.cos(w)); // the short way round from where the camera is
    };
    /**
     * Moves the camera to root-space point p at `zoom`, `dur` seconds before time `at` of `tl`, on every loop: for
     * fittings too far apart to frame close together (MULIG's 2 joints 80 cm apart, LACK coffee's 4 shelf screws,
     * v107). The step's own camTo is the overview it starts on. A drag stops it following until the next step. The dev
     * audit sets `K.noFollow` and judges the overview, so its checks don't depend on which call fired last.
     */
    let followOff = false;
    // every follow per timeline, so the dev audit can judge a fitting through the camera that frames it (v113)
    const followLog = new WeakMap();
    /**
     * r16: a repeating timeline that follows the work restarts each pass on the step's own view. Without this the camera
     * stayed on the last pass's final close-up as the loop wrapped, and the opening work played half out of frame (LACK
     * shelf 3, DALFRED 3 and 5, KALLAX 6, MARIUS 2 each needed a hand-written opening follow). Added with a timeline's
     * first follow; everything is decided when it fires, as kits add camTo and later follows after it: nothing on the
     * first pass (gsap's iteration() is 1-based; the camera is on the step's camTo then), nothing when a follow of the kit's own lands by RESTART_LAND,
     * when the user dragged the view, or under the dev audit (K.noFollow). `K.noRestart` turns it off (dev plant tests).
     * Kept out of followLog, so the audit's follow cameras are the kit's own; K.devRestart reads it.
     */
    const RESTART_AT = 0.02, RESTART_DUR = 0.6, RESTART_LAND = RESTART_AT + RESTART_DUR;
    const restartLog = new WeakMap();
    const landsBy = (tl, t) => (followLog.get(tl) || []).some((x) => x.call.startTime() + x.dur <= t + 0.03);
    /** The kit's own follow on `tl` that opens each pass (the last one landing by RESTART_LAND), or null. */
    const openerOf = (tl) => (followLog.get(tl) || []).filter((x) => x.call.startTime() + x.dur <= RESTART_LAND + 0.03).sort((a, b) => a.call.startTime() + a.dur - b.call.startTime() - b.dur).pop() || null;
    /**
     * r17: on a later pass the loop holds still at RESTART_AT while the camera glides back (to the step view, or to the
     * kit's own opening follow), then plays on: parts that start moving in the loop's first 0.6 s moved under the last
     * pass's close-up and entered from off screen (DALFRED step 2's leg; the audit's A8 found 25 more steps, a turn or a
     * carry starting from 0). The first pass is unchanged: the camera is on the step's camTo then. `K.noHold` turns the
     * hold off (dev plant tests); the app's pause stops the delayed resume too (both on the global timeline)
     */
    const holds = (tl) => !K.noRestart && !K.noHold && restartLog.has(tl);
    function addRestart(tl) {
      tl.call(() => {
        if (followOff || K.noFollow || K.noRestart || !stepView || tl.iteration() <= 1) return;
        // a loop the dev tools paused and seek (devAt) is left paused: the delayed resume would set it running
        // kill() clears tl.parent: never revive a loop that clearStage killed during the hold.
        if (!K.noHold && !tl.paused()) { tl.pause(); gsap.delayedCall(RESTART_DUR, () => { if (tl.parent) tl.resume(); }); }
        const op = landsBy(tl, RESTART_LAND) ? openerOf(tl) : null;
        if (op) { if (K.noHold) return; const [q, y] = op.aim(); camTo(q, op.zoom, { yaw: y, up: op.up ?? 1, dur: RESTART_DUR, ease: "power2.inOut", close: true }); return; }
        const v = stepView; camTo(v.p, v.zoom, { yaw: v.yaw, up: v.up, dur: RESTART_DUR, ease: "power2.inOut", close: true });
      }, null, RESTART_AT);
      restartLog.set(tl, tl.recent());
    }
    function follow(tl, at, p, zoom, { yaw = null, dur = 0.6, up = 1 } = {}) { // up: the camera pitch, as camTo (KALLAX 6, v122)
      if (!followLog.has(tl) && !restartLog.has(tl) && tl.repeat && tl.repeat() === -1) addRestart(tl);

      // never at 0: a call at a repeating timeline's very start didn't fire when the loop wrapped (VITTSJÖ, v108)
      // p and yaw may be functions, read when the camera moves: points after a turn aren't where they are when the step is
      // built (HYLLIS step 5 turns the unit over first, v114)
      const aim = () => { const q = typeof p === "function" ? p() : p, y = typeof yaw === "function" ? yaw(q) : yaw; return [q, y ?? stepYaw]; };
      tl.call(() => { if (!followOff && !K.noFollow) { const [q, y] = aim(); camTo(q, zoom, { yaw: y, up, dur, ease: "power2.inOut", close: true }); } }, null, Math.max(0.02, at - dur));
      // the call itself, not `at`: a tween added later at a negative position shifts the whole timeline (NISSAFORS)
      if (!followLog.has(tl)) followLog.set(tl, []);
      followLog.get(tl).push({ call: tl.recent(), dur, aim, zoom, up }); // up: the audit judges with the same pitch
    }
    /**
     * Drives `list` with the camera on the work: each loop opens on `overview` ([p, zoom, opts]), then for each group of
     * screws (same `group(screw)` key; default one group per screw) follows to the group's centre and drives it. The
     * pattern NISSAFORS, KALLAX, DALFRED and LACK coffee wrote by hand (v107-v114). `yaw` is a number, or a function of
     * the group's root-space centre (`(c) => K.yawToward(...)`). Returns the time the last turn ends.
     * r18: `key` and `tilt` go to driveIn (one Allen key for this drive; the tool angled off the axis in a tight gap).
     */
    function driveFollow(tl, list, { at = 0, zoom = 2.2, overview = null, yaw = null, group = null, gap = 0.4, tool, up = 1, stopShort = 0, keyGrip = null, key: keyOpt = null, tilt = null } = {}) {
      gap = pressGap(gap, tool); // the group timing below must match driveIn's
      if (overview) follow(tl, 0.62, overview[0], overview[1], Object.assign({ up }, overview[2] || {}));
      const keys = list.map((s, i) => (group ? group(s) : i)), order = [...new Set(keys)];
      // the camera is on the overview by 0.62: the first follow leaves it after that (it starts dur = 0.6 before landing)
      if (!list.length) return at;
      // and never before an earlier driveIn on this timeline frees the tool, or the camera lands before the screw (review v114)
      let t = Math.max(at, overview ? 1.4 : 0.62, toolFree.get(tl) || 0);
      order.forEach((key) => {
        const g = list.filter((_, i) => keys[i] === key);
        // the group's centre where it is when the camera moves (after any turn the timeline plays first)
        const centre = () => { const pts = g.map((s) => rootPoint(s.parent, s.userData.home)); return [0, 1, 2].map((k) => pts.reduce((v, p) => v + p[k], 0) / pts.length); };
        follow(tl, t, centre, zoom, { yaw, up }); // up: the camera pitch, as follow (KALLAX wall screws, v123)
        driveIn(tl, g, t, gap, tool, { stopShort, keyGrip, key: keyOpt, tilt });
        // the next move leaves once this group's last turn is over (driveIn's turn end, or its slide when by hand)
        t = Math.max(toolFree.get(tl) || 0, t + (g.length - 1) * gap + 0.75) + 0.7;
      });
      return t - 0.7;
    }
    /** Back to the default view, for the demo, the snapshot and the hero: a yawed step must not leak into them. */
    function resetYaw() { if (yawTween) yawTween.kill(); stepYaw = 0; cam.yaw = 0; cam.up = 1; }
    /**
     * Task rings at root-space points. `after: [tl, t]` keeps them hidden until `tl` reaches `t`: when the step first
     * turns the product over, rings placed for the end pose would float where the parts will be (v102).
     */
    /** `face`: a root-space normal the rings face (wall work seen at a low pitch, KALLAX 6); default lying flat. */
    /**
     * r14: `away: [tl, t0, t1]` hides the shown rings from `t0` to `t1` (the loop's end when left out) on `tl`: the work
     * they sit on is carried off for a while (KALLAX step 6's unit moved from the wall while the wall screws go in).
     */
    function tasks(points, done, current, radius, { after = null, face = null, away = null } = {}) {
      const fq = new THREE.Quaternion(), n = UP.clone();
      active.root.updateMatrixWorld(true);
      if (face) { n.fromArray(face).transformDirection(active.root.matrixWorld); fq.setFromUnitVectors(UP, n); }
      pool.forEach((p, i) => {
        p.holder.quaternion.copy(fq);
        p.ring.visible = false; p.hit.visible = false;
        if (i >= points.length) return;
        const w = toWorld(points[i]);
        p.hit.visible = !after; p.hit.position.set(w[0] + n.x * radius * 0.6, w[1] + n.y * radius * 0.6, w[2] + n.z * radius * 0.6); p.hit.quaternion.copy(fq); p.hit.scale.set(radius, radius, radius); // along the ring's normal (face)
        if (after) after[0].set(p.hit, { visible: true }, after[1]); // no clicks on a ring spot in mid-air while it turns
        if (!done[i] && i !== current) return;
        p.ring.visible = true; p.ring.material = done[i] ? M.ringOk : M.ring;
        p.holder.position.set(w[0] + n.x * 0.08, w[1] + n.y * 0.08, w[2] + n.z * 0.08); p.ring.scale.setScalar(radius); p.ring.userData.radius = radius; // off the surface along its normal
        if (i === current) tw(p.ring.scale, { x: radius * 1.35, y: radius * 1.35, z: radius * 1.35, duration: 0.8, yoyo: true, repeat: -1, ease: "sine.inOut" });
        if (after) { p.ring.visible = false; after[0].set(p.ring, { visible: true }, after[1]); } // a loop restart rewinds it hidden
        if (away) { away[0].set(p.ring, { visible: false }, away[1]); if (away[2] !== undefined) away[0].set(p.ring, { visible: true }, away[2]); }
      });
    }
    /**
     * `cw: false` turns it anticlockwise seen from above: a nut threaded on from below (MARIUS 2, v125).
     * `after: [tl, t]` (round 7): hidden until `tl` reaches `t` (after a turn), and again on each loop restart.
     */
    function spinArrow(p, scale, { cw = true, after = null } = {}) {
      const w = toWorld(p);
      // r13 (E1): hidden at 0 as well, so it never shows during the next pass's carry or turn
      arrow.visible = !after; if (after) after[0].set(arrow, { visible: false }, 0).set(arrow, { visible: true }, after[1]); arrow.position.set(w[0], w[1], w[2]); arrow.scale.set(cw ? scale : -scale, scale, scale); arrow.rotation.set(0, 0, 0);
      tw(arrow.rotation, { y: (cw ? -1 : 1) * PI * 2, duration: 1.8, ease: "none", repeat: -1 });
    }
    /** Sets each object down so its lowest visible vertex touches the floor (root y = 0). Works under rotated or scaled parents. */
    function restOnFloor(...objs) { objs.forEach((o) => restOn(o)); }
    /** restOnFloor for one object; meshes `skip(mesh)` are left out (K.turnOver's held parts). */
    function restOn(o, skip = null) {
      const v = new THREE.Vector3();
      {
        let root = o; while (root.parent && !root.parent.isScene) root = root.parent;
        root.updateMatrixWorld(true);
        let low = Infinity;
        const shown = (m) => { for (let q = m; q && q !== o.parent; q = q.parent) if (!q.visible) return false; return true; };
        o.traverse((m) => {
          if (!m.isMesh || !shown(m) || (skip && skip(m))) return;
          const pos = m.geometry.attributes.position;
          for (let k = 0; k < pos.count; k++) low = Math.min(low, v.fromBufferAttribute(pos, k).applyMatrix4(m.matrixWorld).y);
        });
        if (low === Infinity) return;
        // the gap is a world-up move; map it into the parent's frame so rotated parents work (MULIG feet, round 5 review)
        const gap = root.getWorldPosition(v).y - low, from = o.getWorldPosition(new THREE.Vector3()), to = from.clone();
        to.y += gap;
        o.position.add(o.parent.worldToLocal(to).sub(o.parent.worldToLocal(from)));
      }
    }
    /**
     * Turns `group` over by hand on timeline `tl`: rotation from `from` to `to` (radians), its footprint centre kept in
     * place and its lowest vertex kept on the floor at every frame, so it never sinks or floats mid-turn (KVISTBRO,
     * the pattern KNARREVIK and MULIG wrote by hand). Returns the time the turn ends.
     * `end: [x, z]`: the group's position at the end of the turn (its built place), slid to from its position when
     * turnOver is called (set the start pose first). Pass it whenever the part has a home: keeping the box centre alone lands an asymmetric part off its
     * place (VITTSJÖ's base ended 1.75 cm off its stubs, review v87).
     * `hold: [parts]`: parts of the group that stay fixed in root space (where they are at the end of the turn) while
     * the rest turns over onto them; they take that place at once, so the start delay shows it. `lift`: cm of bump in
     * the middle of the turn, so the turning parts clear what they pass over (round 7, MARIUS's frames onto the seat).
     */
    // `diagonal` (r10): a turn of more than 60 degrees about an axis off the world's axes is a tumble the dev audit flags;
    // pass a manual citation (`diagonal: "p15"`) only where the manual draws it so
    function turnOver(tl, group, from, to, { at = tl.duration(), duration = 1.4, ease = "power2.inOut", end = null, hold = [], lift = 0, diagonal = false } = {}) {
      const p = { t: 0 }, box = new THREE.Box3(), c = new THREE.Vector3(), q0 = new THREE.Quaternion(), q1 = new THREE.Quaternion(), q = new THREE.Quaternion();
      // poses as Euler arrays, or quaternions (KALLAX keeps its lying and standing poses as quaternions)
      if (from.isQuaternion) q0.copy(from); else q0.setFromEuler(new THREE.Euler(...from));
      if (to.isQuaternion) q1.copy(to); else q1.setFromEuler(new THREE.Euler(...to));
      const x0 = group.position.x, z0 = group.position.z; // the start pose: callers set it before calling (every loop restarts here)
      // `hold` (round 7): parts that stay put in root space while the rest turns over them (MARIUS's seat, face down on the
      // floor while the frames go over onto it). They are left out of the floor rest and the centre box
      const heldSet = new Set(hold.filter(Boolean));
      const isHeld = heldSet.size ? (m) => { for (let k = m; k && k !== group; k = k.parent) if (heldSet.has(k)) return true; return false; } : null;
      // shown meshes only: a part hidden until after the turn (KVISTBRO's lid) must not pull the centre
      const centre = (rot) => {
        group.quaternion.copy(rot); group.updateMatrixWorld(true);
        box.makeEmpty(); group.traverse((m) => { if (!m.isMesh || (isHeld && isHeld(m))) return; for (let k = m; k && k !== group.parent; k = k.parent) if (!k.visible) return; box.expandByObject(m); });
        box.getCenter(c); if (group.parent) group.parent.worldToLocal(c);
      };
      // the footprint centre, measured once, now, in the caller's start pose: a chain of turns keeps it, so it holds
      // for every turn of the chain whatever pose and place the group is in when a seek, a throttled frame or a loop
      // restart first updates it. Measuring it at the first update drifted KNARREVIK's roll 22 cm (v100, review)
      const c0 = new THREE.Vector3();
      if (!end) { const keep = group.quaternion.clone(); centre(keep); c0.copy(c); group.quaternion.copy(keep); group.updateMatrixWorld(true); }
      // held parts: their root-space pose at the end of the turn (the group resting with them in place), and how much
      // higher the group ends than resting on its other parts alone (they end on the held part, not the floor)
      let rise = 0; const heldAt = [];
      if (heldSet.size) {
        const kp = group.position.clone(), kq = group.quaternion.clone();
        group.quaternion.copy(q1); if (end) { group.position.x = end[0]; group.position.z = end[1]; }
        restOn(group, isHeld); const yA = group.position.y; restOn(group); rise = group.position.y - yA;
        group.updateMatrixWorld(true); const rootInv = new THREE.Matrix4().copy(active.root.matrixWorld).invert();
        heldSet.forEach((h) => heldAt.push([h, rootInv.clone().multiply(h.matrixWorld)]));
        group.position.copy(kp); group.quaternion.copy(kq); group.updateMatrixWorld(true);
      }
      const m4 = new THREE.Matrix4(), sc = new THREE.Vector3();
      const settle = () => {
        restOn(group, isHeld);
        group.position.y += rise * p.t + lift * Math.sin(PI * p.t);
        if (!heldAt.length) return;
        group.updateMatrixWorld(true);
        heldAt.forEach(([h, mr]) => { m4.copy(h.parent.matrixWorld).invert().multiply(active.root.matrixWorld).multiply(mr).decompose(h.position, h.quaternion, sc); });
      };
      const apply = () => {
        if (end) {
          group.quaternion.copy(q0).slerp(q1, p.t);
          group.position.x = x0 + (end[0] - x0) * p.t; group.position.z = z0 + (end[1] - z0) * p.t;
          settle(); return;
        }
        centre(q.copy(q0).slerp(q1, p.t));
        group.position.x += c0.x - c.x; group.position.z += c0.z - c.z;
        settle();
      };
      if (heldAt.length) apply(); // held parts take their place now, through the start delay too
      tl.fromTo(p, { t: 0 }, { t: 1, duration, ease, onUpdate: apply, immediateRender: false, data: { turnOver: group, q0: q0.clone(), q1: q1.clone(), diagonal } }, at); // data: the dev audit finds turns (and their axis)
      // r12 (A3 found it): the wrap of a repeating timeline skips onUpdate, so a turn starting after 0 left the product in
      // its end pose until the turn played again (DALFRED, NISSAFORS, LACK coffee). The earliest turn of `group` on `tl`
      // poses its start just after 0 on every pass (a call: it runs on the forward render after the wrap)
      const seen = turnStarts.get(tl) || new Map(); turnStarts.set(tl, seen);
      const prev = seen.get(group);
      if (!prev || at < prev.at) {
        if (prev && prev.tween) tl.remove(prev.tween);
        if (at <= CARRY_SET) { seen.set(group, { at, tween: null }); return at + duration; } // a turn from 0 poses its own start
        tl.call(() => { p.t = 0; apply(); }, null, CARRY_SET);
        seen.set(group, { at, tween: tl.recent() });
      }
      return at + duration;
    }
    /**
     * Step 1 layouts (r10): turns each loose part whose hole decals (M.hole discs and squares, drilled by addHoles on the
     * face a screw enters) all face the floor over onto its other face, so the holes show as the parts page draws them
     * (the step stool's washers, the MARIUS spacers). Call it after posing the parts, before K.restOnFloor.
     */
    const FLAT_DECAL = new Set(["CircleGeometry", "PlaneGeometry", "RingGeometry"]);
    function holesUp(...parts) {
      const n = new THREE.Vector3(), inv = new THREE.Matrix4(), mb = new THREE.Box3(), lb = new THREE.Box3(), wb = new THREE.Box3();
      parts.flat().forEach((p) => {
        p.updateWorldMatrix(true, true); let up = 0, down = 0;
        p.traverse((m) => { if (!m.isMesh || m.material !== M.hole || !FLAT_DECAL.has(m.geometry.type)) return; n.set(0, 0, 1).transformDirection(m.matrixWorld); if (n.y > 0.7) up++; else if (n.y < -0.7) down++; });
        if (!down || up) return;
        // r11 (E1): half a turn about the part's own longest horizontal axis, through the centre of its world box, so it
        // stays where it lies. The r10 turn about the world x axis swung a long board end over end under a yawed root
        // (KALLAX's side moved 140 cm), and rotateOnWorldAxis is only right under an unrotated parent
        if (p.scale.lengthSq() < 1e-6) return; // a part still popped to scale 0 has no frame to measure in
        inv.copy(p.matrixWorld).invert(); lb.makeEmpty(); wb.makeEmpty();
        p.traverse((m) => {
          if (!m.isMesh || m.material === M.hole) return;
          // only what shows: a hidden fitting inside the part would shift the pivot and the part would jump sideways
          for (let o = m; o && o !== p; o = o.parent) if (!o.visible) return;
          if (!m.geometry.boundingBox) m.geometry.computeBoundingBox();
          lb.union(mb.copy(m.geometry.boundingBox).applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv, m.matrixWorld)));
          wb.union(mb.copy(m.geometry.boundingBox).applyMatrix4(m.matrixWorld));
        });
        if (lb.isEmpty()) return;
        // in the part's scaled units: a non-uniformly scaled part compares its true lengths
        const size = lb.getSize(new THREE.Vector3()).multiply(new THREE.Vector3(Math.abs(p.scale.x), Math.abs(p.scale.y), Math.abs(p.scale.z))), axes = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
        let best = null, bestLen = -1;
        axes.forEach((a, k) => {
          const w = new THREE.Vector3(...a).transformDirection(p.matrixWorld);
          if (Math.abs(w.y) < 0.5 && size.getComponent(k) > bestLen) { best = w; bestLen = size.getComponent(k); }
        });
        if (!best) best = new THREE.Vector3(1, 0, 0); // no horizontal axis (a part on a slant): world x, as before
        best.y = 0; best.normalize();
        // the axis and the centre in the parent's frame
        const parentQ = p.parent ? p.parent.getWorldQuaternion(new THREE.Quaternion()) : new THREE.Quaternion();
        const axis = best.clone().applyQuaternion(parentQ.clone().invert()).normalize();
        const c = wb.getCenter(new THREE.Vector3()); if (p.parent) p.parent.worldToLocal(c);
        const half = new THREE.Quaternion().setFromAxisAngle(axis, PI);
        p.quaternion.premultiply(half);
        p.position.sub(c).applyQuaternion(half).add(c);
        p.updateWorldMatrix(false, true);
      });
    }
    /**
     * A chain of turns (KNARREVIK's half turn as 2 quarter turns, HYLLIS tipped up then turned on the floor, v125):
     * `poses` are the start pose and each pose after it (Euler arrays or quaternions). turnOver reads the group's place
     * when it is called, so each leg is called with the group set in that leg's start pose, its footprint centre where
     * the last leg left it (or at `ends[i - 1]`), and the group is put back in its start pose and place afterwards.
     * `ends[i]`: as turnOver's `end` for leg i (its built place at the end of that leg). Returns the time the last ends.
     */
    function turnChain(tl, group, poses, { at = tl.duration(), duration = 1.4, gap = 0.15, ease, ends = [], diagonal = false } = {}) {
      const q = (r) => (r.isQuaternion ? r.clone() : new THREE.Quaternion().setFromEuler(new THREE.Euler(...r)));
      const p0 = group.position.clone(), box = new THREE.Box3(), c = new THREE.Vector3();
      const centre = () => { group.updateMatrixWorld(true); box.makeEmpty(); group.traverse((m) => { if (!m.isMesh) return; for (let k = m; k && k !== group.parent; k = k.parent) if (!k.visible) return; box.expandByObject(m); }); box.getCenter(c); if (group.parent) group.parent.worldToLocal(c); return c.clone(); };
      group.quaternion.copy(q(poses[0])); restOnFloor(group); const c0 = centre();
      let t = at;
      for (let i = 0; i + 1 < poses.length; i++) {
        if (i > 0) {
          group.quaternion.copy(q(poses[i]));
          const e = ends[i - 1];
          if (e) { group.position.x = e[0]; group.position.z = e[1]; }
          else { const ci = centre(); group.position.x += c0.x - ci.x; group.position.z += c0.z - ci.z; }
          restOnFloor(group);
        }
        t = turnOver(tl, group, poses[i], poses[i + 1], { at: t, duration, ease, end: ends[i] || null, diagonal }) + gap;
      }
      // back in the chain's start pose, resting on the floor at the caller's x and z (review v125: q0 was un-rested)
      group.quaternion.copy(q(poses[0])); group.position.x = p0.x; group.position.z = p0.z; restOnFloor(group); group.updateMatrixWorld(true);
      return t - gap;
    }
    /**
     * Carries `part` from where the last step left it to its place in this one (round 7: NISSAFORS trays, HYLLIS
     * uprights jumped between steps). `from` is that earlier pose in root space: `{ p: [x, y, z], r: [x, y, z] }` (Euler)
     * or a function that poses a stand-in Object3D there. The part's current local pose is where it ends. It is set to
     * the start pose now, so the start delay shows it there, and moves (position lerp, rotation slerp) with a `lift`
     * cm bump straight up mid-way, so it clears the floor and the parts beside it. Call it with the parent posed as the
     * step plays it. `reset()` must restore the part. Returns the end time. `from.q` (a quaternion array) may stand for
     * `from.r`.
     * The start pose is also set just after 0 (CARRY_SET) on every pass, see below. r13 (E3): that set is left out when
     * another tween (not a set) on the same timeline already owns the part's position or rotation from 0 (MULIG's lift compensation:
     * the set undid it and sank a foot 20 cm), and `startSet: false` leaves it out explicitly, for a tween added after
     * this call. The caller's tween then owns the start pose on each pass.
     */
    /** r14: `o`'s box in its own frame, from the meshes under it that show (`o`'s own visibility aside: it may show later). */
    function ownBox(o) {
      const bx = new THREE.Box3(), mb = new THREE.Box3(), inv = new THREE.Matrix4();
      o.updateWorldMatrix(true, true); inv.copy(o.matrixWorld).invert();
      o.traverse((m) => {
        if (!m.isMesh || m.material === M.hole || m.material.isMeshBasicMaterial) return;
        for (let p = m; p && p !== o; p = p.parent) if (!p.visible || p.userData.tool) return;
        if (!m.geometry.boundingBox) m.geometry.computeBoundingBox();
        bx.union(mb.copy(m.geometry.boundingBox).applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv, m.matrixWorld)));
      });
      return bx;
    }
    /**
     * r14 (E3): `flat: true` turns a part that lies flat at both ends of the carry by a yaw about the vertical and a roll
     * about its own length (its box's longest axis), both through the carry, about `pivot` (a point in the part's frame;
     * default its box centre). Its length stays level all the way. One slerp from end to end turned it about a tilted
     * axis, and HYLLIS's 140 cm upright cartwheeled 113 cm up. Without `flat`, a `pivot` alone still keeps that point
     * on the straight line (plus `lift`) instead of the origin.
     */
    function carry(tl, part, from, { at = tl.duration(), duration = 1, lift = 0, ease = "power2.inOut", startSet = true, flat = false, pivot = null } = {}) {
      const par = part.parent; if (!par) return at;
      active.root.updateMatrixWorld(true);
      const ghost = new THREE.Object3D();
      if (typeof from === "function") from(ghost); else { ghost.position.fromArray(from.p); if (from.q) ghost.quaternion.fromArray(from.q); else ghost.rotation.set(...(from.r || [0, 0, 0])); }
      ghost.updateMatrix();
      // root space -> the parent's frame: parent⁻¹ · root · ghost
      const m = new THREE.Matrix4().copy(par.matrixWorld).invert().multiply(active.root.matrixWorld).multiply(ghost.matrix);
      const p0 = new THREE.Vector3(), q0 = new THREE.Quaternion(), s0 = new THREE.Vector3(); m.decompose(p0, q0, s0);
      const p1 = part.position.clone(), q1 = part.quaternion.clone();
      const up = new THREE.Vector3(0, 1, 0).transformDirection(new THREE.Matrix4().copy(par.matrixWorld).invert()); // world up in the parent's frame
      const st = { t: 0 };
      let apply = () => {
        const e = st.t;
        part.position.lerpVectors(p0, p1, e).addScaledVector(up, lift * Math.sin(PI * e));
        part.quaternion.copy(q0).slerp(q1, e);
      };
      if (flat || pivot) {
        const bx = ownBox(part), piv = pivot ? new THREE.Vector3().fromArray(pivot) : bx.isEmpty() ? new THREE.Vector3() : bx.getCenter(new THREE.Vector3());
        const c0 = piv.clone().applyQuaternion(q0).add(p0), c1 = piv.clone().applyQuaternion(q1).add(p1);
        let yaw = 0, rest = q0.clone().invert().multiply(q1); // the turn left after the yaw, in the part's own frame
        if (flat && !bx.isEmpty()) {
          const sz = bx.getSize(new THREE.Vector3()), L = new THREE.Vector3(sz.x >= sz.y && sz.x >= sz.z ? 1 : 0, sz.y > sz.x && sz.y >= sz.z ? 1 : 0, sz.z > sz.x && sz.z > sz.y ? 1 : 0);
          const flatOf = (q) => { const a = L.clone().applyQuaternion(q); return a.addScaledVector(up, -a.dot(up)); };
          const h0 = flatOf(q0), h1 = flatOf(q1);
          if (h0.lengthSq() > 1e-6 && h1.lengthSq() > 1e-6) yaw = Math.atan2(up.dot(h0.clone().cross(h1)), h0.dot(h1));
          rest = q0.clone().invert().multiply(new THREE.Quaternion().setFromAxisAngle(up, -yaw)).multiply(q1);
        }
        const id = new THREE.Quaternion(), qy = new THREE.Quaternion(), qr = new THREE.Quaternion(), c = new THREE.Vector3(), pv = new THREE.Vector3();
        apply = () => {
          const e = st.t;
          qr.copy(id).slerp(rest, e); qy.setFromAxisAngle(up, yaw * e);
          part.quaternion.copy(qy).multiply(q0).multiply(qr);
          c.lerpVectors(c0, c1, e).addScaledVector(up, lift * Math.sin(PI * e));
          part.position.copy(c).sub(pv.copy(piv).applyQuaternion(part.quaternion));
        };
      }
      apply();
      tl.fromTo(st, { t: 0 }, { t: 1, duration, ease, onUpdate: apply, immediateRender: false, data: { carry: part, lift, flat } }, at); // data: the dev audit's A5 judges travel from the last carry's end (r13, A3); r14 A2 reads lift
      // r12 (E1): gsap renders a repeating timeline's wrap with events off, so onUpdate never put the part back and it sat
      // at its end pose until its carry played again. Plain sets of the start pose just after 0 run on every pass. One
      // per part and timeline, from its earliest carry: a chain built back to front (KVISTBRO 2) calls the later leg first
      const seen = carryStarts.get(tl) || new Map(); carryStarts.set(tl, seen);
      const prev = seen.get(part);
      // a carry from 0 sets itself (and a set after it at 0.001 would undo its end pose on a one-jump seek)
      if (!prev || at < prev.at) {
        if (prev) prev.tweens.forEach((tw) => tl.remove(tw));
        if (at <= CARRY_SET) { seen.set(part, { at, tweens: [] }); return at + duration; }
        // E3: another running tween (not a set) on this part's position or rotation that starts by CARRY_SET owns the start
        const owns = (target) => tl.getTweensOf(target).some((tw) => tw.duration() > 0 && tw.startTime() <= CARRY_SET + 1e-6);
        const tweens = [];
        if (startSet && !owns(part.position)) { tl.set(part.position, { x: p0.x, y: p0.y, z: p0.z }, CARRY_SET); tweens.push(tl.recent()); }
        if (startSet && !owns(part.quaternion) && !owns(part.rotation)) { tl.set(part.quaternion, { x: q0.x, y: q0.y, z: q0.z, w: q0.w }, CARRY_SET); tweens.push(tl.recent()); }
        seen.set(part, { at, tweens });
      }
      return at + duration;
    }
    /**
     * r13 (E4): a carry in legs through root-space waypoints: `path` is [start, ..., last], each `{ p, r | q }` or a
     * function posing a stand-in (as K.carry's `from`); a waypoint with no `r`/`q` keeps the one before's turn. The part
     * ends at its pose when this is called. `durations` (and `lift`): one per leg (path.length legs), or one number for all. Built back
     * to front, as each K.carry ends at the part's pose when it is called (the kit2 liftOver pattern). Returns the end time.
     * r14: `clearOf` / `margin` (E2, below), and `flat` / `pivot` for every leg (K.carry).
     * The `clearOf` boxes are read when carryPath is called, so a later move of those objects doesn't raise the path.
     *
     * r18 options (each off by default, so a path without them plays as before):
     *  - `turns: "split"`: a leg whose turn needs both a yaw about the vertical and a roll about the part's length (its
     *    own box's longest axis) is split in two, each half its time: first the yaw, the part travelling to a point half
     *    way along the leg, raised so that its box clears the floor whichever way it rolls (`margin` cm), then the roll
     *    about its length (both legs keep the box centre on a straight line). One slerp turned both at once about a tilted
     *    axis and dipped TORALD's panels' length 2-5 cm into the floor. Legs with only one of the two are left alone.
     *  - `land: { above, duration = 0.5 }`: a last waypoint `above` cm straight over the end pose, so the part comes
     *    straight down onto its seat at the end, already turned (BILLY's boards onto the lying side). Its leg is added
     *    after the `durations` given.
     * Returns the end time.
     */
    function carryPath(tl, part, path, { at = tl.duration(), durations = 1, lift = 0, ease = "power1.inOut", startSet = true, clearOf = null, margin = 2, flat = false, pivot = null, turns = null, land = null } = {}) {
      const par = part.parent; if (!par || !path.length) return at;
      // r18 review: a short durations array gave NaN end times silently (rise adds a leg)
      if (Array.isArray(durations) && durations.length < path.length) throw new Error(`carryPath: ${path.length} waypoints need ${path.length} durations, got ${durations.length}`);
      active.root.updateMatrixWorld(true);
      // each waypoint as a root-space matrix; a missing turn is the one before's. One leg per waypoint, to the next
      // (the last one to the part's pose now)
      let q = new THREE.Quaternion();
      const legs = path.map((w, i) => {
        const g = new THREE.Object3D();
        if (typeof w === "function") w(g); else { g.position.fromArray(w.p); if (w.q) g.quaternion.fromArray(w.q); else if (w.r) g.rotation.set(...w.r); else g.quaternion.copy(q); }
        q = g.quaternion.clone(); g.updateMatrix();
        return { m: g.matrix.clone(), d: Array.isArray(durations) ? durations[i] : durations, lift: Array.isArray(lift) ? lift[i] : lift, pivot };
      });
      const rootInv = new THREE.Matrix4().copy(active.root.matrixWorld).invert();
      part.updateMatrix();
      const endM = new THREE.Matrix4().multiplyMatrices(rootInv, par.matrixWorld).multiply(part.matrix); // the end pose, root space
      if (land) { const m = endM.clone(); m.elements[13] += land.above; legs.push({ m, d: land.duration ?? 0.5, lift: 0, pivot }); }
      if (turns === "split") splitTurns(part, legs, endM, margin);
      // r14 (E2): `clearOf: [objects]` raises each waypoint after the first so the part's box clears the top of those
      // objects' shown boxes (root space) by `margin` cm (RAST's rails over the lying top). The start and end stay
      if (clearOf && clearOf.length) {
        const top = new THREE.Box3();
        clearOf.forEach((o) => { const wb = shownBox(o); if (!wb.isEmpty()) top.union(wb.applyMatrix4(rootInv)); });
        const own = ownBox(part), v = new THREE.Vector3();
        if (!top.isEmpty() && !own.isEmpty()) legs.forEach(({ m }, i) => {
          if (i === 0) return;
          let low = Infinity; for (let k = 0; k < 8; k++) low = Math.min(low, v.set(k & 1 ? own.max.x : own.min.x, k & 2 ? own.max.y : own.min.y, k & 4 ? own.max.z : own.min.z).applyMatrix4(m).y);
          const need = top.max.y + margin - low; if (need > 0) m.elements[13] += need;
        });
      }
      const endP = part.position.clone(), endQ = part.quaternion.clone();
      const toLocal = new THREE.Matrix4().copy(par.matrixWorld).invert().multiply(active.root.matrixWorld);
      const total = legs.reduce((x, l) => x + l.d, 0);
      let t = at + total;
      for (let i = legs.length - 1; i >= 0; i--) {
        // this leg ends at waypoint i + 1 (the part's end pose for the last leg)
        if (i === legs.length - 1) { part.position.copy(endP); part.quaternion.copy(endQ); }
        else { const sc = new THREE.Vector3(); new THREE.Matrix4().multiplyMatrices(toLocal, legs[i + 1].m).decompose(part.position, part.quaternion, sc); }
        t -= legs[i].d;
        const m = legs[i].m; carry(tl, part, (g) => m.decompose(g.position, g.quaternion, g.scale), { at: t, duration: legs[i].d, lift: legs[i].lift, ease, startSet, flat, pivot: legs[i].pivot });
      }
      // the part shows its first pose now (the start delay), as K.carry does
      const sc = new THREE.Vector3(); new THREE.Matrix4().multiplyMatrices(toLocal, legs[0].m).decompose(part.position, part.quaternion, sc);
      return at + total;
    }
    /**
     * r18: carryPath's `turns: "split"`. Splits, in place, each leg of `legs` (root-space start matrices; the last leg
     * ends at `endM`) that turns the part both about the vertical (its length's heading) and about its length, by more
     * than 0.1 rad each: yaw to a raised half-way point, then the roll, both about the part's box centre.
     */
    function splitTurns(part, legs, endM, margin) {
      const box = ownBox(part); if (box.isEmpty()) return;
      const sz = box.getSize(new THREE.Vector3()), ctr = box.getCenter(new THREE.Vector3());
      const L = sz.x >= sz.y && sz.x >= sz.z ? new THREE.Vector3(1, 0, 0) : sz.y >= sz.z ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(0, 0, 1);
      const across = [sz.x, sz.y, sz.z].filter((_, k) => !L.getComponent(k)), R = Math.hypot(...across) / 2; // the box's reach about its length
      const Y = new THREE.Vector3(0, 1, 0), dec = (m) => { const p = new THREE.Vector3(), qq = new THREE.Quaternion(); m.decompose(p, qq, new THREE.Vector3()); return [p, qq]; };
      for (let i = legs.length - 1; i >= 0; i--) {
        const [pa, qa] = dec(legs[i].m), [pb, qb] = dec(i + 1 < legs.length ? legs[i + 1].m : endM);
        const ha = L.clone().applyQuaternion(qa).setY(0), hb = L.clone().applyQuaternion(qb).setY(0);
        if (ha.lengthSq() < 1e-4 || hb.lengthSq() < 1e-4) continue; // its length stands up at an end: no heading to yaw
        const yaw = Math.atan2(Y.dot(ha.clone().cross(hb)), ha.dot(hb));
        const qy = new THREE.Quaternion().setFromAxisAngle(Y, yaw).multiply(qa), rest = qy.clone().invert().multiply(qb);
        const roll = 2 * Math.acos(Math.min(1, Math.abs(rest.w)));
        if (Math.abs(yaw) < 0.1 || roll < 0.1) continue;
        const ca = ctr.clone().applyQuaternion(qa).add(pa), cb = ctr.clone().applyQuaternion(qb).add(pb);
        const cm = ca.clone().add(cb).multiplyScalar(0.5); cm.y = Math.max(ca.y, cb.y, R + margin);
        const pm = cm.clone().sub(ctr.clone().applyQuaternion(qy));
        const mid = new THREE.Matrix4().compose(pm, qy, new THREE.Vector3(1, 1, 1));
        const d = legs[i].d / 2, piv = ctr.toArray();
        legs.splice(i, 1, { m: legs[i].m, d, lift: legs[i].lift, pivot: piv }, { m: mid, d, lift: 0, pivot: piv });
      }
    }
    const carryStarts = new WeakMap(), turnStarts = new WeakMap(), CARRY_SET = 0.001;
    /**
     * Keeps `group`'s lowest vertex on the floor from `at` for `duration` while other tweens move its parts (a hinge
     * unfolding: BEKVÄM's back legs swing through an arc that would dip under the floor). Call it after the tweens that
     * set the start pose. Returns the end time.
     */
    function stayOnFloor(tl, group, at = tl.duration(), duration = 1) {
      // settled once now too: the start pose (set by the caller's immediate-render tweens) shows during the delay
      restOnFloor(group);
      const p = { t: 0 };
      tl.fromTo(p, { t: 0 }, { t: 1, duration, ease: "none", onUpdate: () => restOnFloor(group), immediateRender: false }, at);
      return at + duration;
    }
    /**
     * Levels a product on its adjustable feet (VITTSJÖ, ADILS manuals): each foot turns `turn` radians one way and back
     * on `tl` at `at`, in place with its pad on the floor, inside a two-way turn arrow that rocks with it (the manuals'
     * insets). r15 (E1): the foot used to screw 3 mm up into its leg, its pad lifting off the floor, and the close-up
     * looked still. The arrows show from `at` to the end of the turn only (hidden at 0.001 too, so a loop restart
     * doesn't carry them). The caller's reset() must restore the feet's rotation.y. Returns the end time.
     */
    function levelFeet(tl, feet, at = tl.duration(), { turn = PI, dur = 0.8 } = {}) {
      // one arrow per foot: a fifth foot would turn with no arrow and read as a still part
      if (feet.length > footArrows.length) throw new Error(`levelFeet: ${feet.length} feet, arrow pool holds ${footArrows.length}`);
      const end = at + dur * 2, wp = new THREE.Vector3(), box = new THREE.Box3(), sz = new THREE.Vector3();
      const arrows = feet.map((f, i) => footArrows[i]);
      feet.forEach(f => {
        f.userData.foot = true; // the dev audit's lifted-foot check (A7)
        tl.fromTo(f.rotation, { y: f.rotation.y }, { y: f.rotation.y + turn, duration: dur, ease: "power1.inOut", yoyo: true, repeat: 1, immediateRender: false }, at);
      });
      // placed when the window opens: the product may still be turning over when the step is built
      const rock = { y: 0 };
      const place = () => {
        active.root.updateMatrixWorld(true);
        feet.forEach((f, i) => {
          const a = arrows[i];
          box.setFromObject(f); box.getCenter(wp); box.getSize(sz);
          // 1.2 cm clear of the foot's rim: on VITTSJÖ's 2 cm foot a tighter ring hid behind the foot in the low close-up
          const s = (Math.max(sz.x, sz.z) / 2 + 1.2) / 4;
          a.scale.setScalar(s); a.position.set(wp.x, Math.max(wp.y, box.min.y + 1.2 * s), wp.z);
          // the gap (and both heads) toward the camera, whichever side the close-up looks from (VITTSJÖ's looks along x):
          // the arc's gap faces world angle 45° at rotation 0
          a.rotation.y = PI / 4 - Math.atan2(camera.position.z - wp.z, camera.position.x - wp.x) + rock.y;
        });
      };
      arrows.forEach(a => {
        a.visible = false;
        tl.set(a, { visible: false }, 0.001).set(a, { visible: true }, at).set(a, { visible: false }, end);
      });
      tl.call(place, null, at);
      // rocks with the feet: a turn of the arc reads as the foot's turn even where the knurl is too fine to see
      // (placed on each update as well: a seek with callbacks off skips the call, and the camera may still be closing in)
      tl.fromTo(rock, { y: 0 }, { y: turn * 0.25, duration: dur, ease: "power1.inOut", yoyo: true, repeat: 1, immediateRender: false, onUpdate: place }, at);
      return end;
    }
    /**
     * Re-poses a group of parts for a step the manual draws lying down or on its side: sets the rotation, centres the
     * group on the stage (x and z, from its visible parts or `around`), rests its lowest visible vertex on the floor and
     * refreshes its matrix, so `inPose` / `poseDir` and labels parented to it read the new pose straight away.
     * The group's parent must be the product root (unrotated). `reset()` must zero the group's rotation and position.
     */
    function poseOnFloor(group, rot, { around = null } = {}) {
      group.rotation.set(rot[0], rot[1], rot[2]); group.position.set(0, 0, 0); group.updateMatrixWorld(true);
      const box = new THREE.Box3();
      (around || [group]).forEach((o) => box.expandByObject(o));
      const c = box.getCenter(new THREE.Vector3()), p = group.parent;
      if (p) p.worldToLocal(c);
      group.position.x = -c.x; group.position.z = -c.z;
      restOnFloor(group); group.updateMatrixWorld(true);
    }
    /**
     * Drops a parts layout in, one part after another. `lift` is how far above its place each part starts, in world
     * cm: it's turned into the part's parent frame, so it still comes from above inside a flipped or tilted group.
     * Other vars (e.g. { z: "+=24" }) are passed as they are. The ease never passes the resting place: `back.out`
     * overshot it and sank every part 1–4 cm into the floor before it settled.
     */
    function dropIn(list, { lift = 0, gap = 0.06, delay = 0.1, duration = 1, ...to } = {}) {
      const q = new THREE.Quaternion();
      list.forEach((o, i) => {
        const v = { ...to };
        if (lift && o.parent) {
          o.parent.getWorldQuaternion(q); // refreshes the ancestors' matrices itself
          const d = new THREE.Vector3(0, lift, 0).applyQuaternion(q.invert());
          ["x", "y", "z"].forEach((k) => { if (Math.abs(d[k]) > 1e-6) v[k] = (d[k] < 0 ? "-=" : "+=") + Math.abs(d[k]); });
        }
        from(o.position, { ...v, duration, delay: delay + i * gap, ease: "power3.out", data: "dropIn" }); // the audit tells a parts layout from a hand-made screw slide by this tag
      });
    }
    /** Root-space point of a point given in the group's own frame (camera targets, task rings, unparented labels). */
    function inPose(group, p) { group.updateMatrixWorld(true); return new THREE.Vector3(p[0], p[1], p[2]).applyMatrix4(group.matrix).toArray(); }
    /** The group-frame direction of a root-space direction: tween along it to slide a part in level with the floor. */
    function poseDir(group, d) { return new THREE.Vector3(d[0], d[1], d[2]).applyQuaternion(group.quaternion.clone().invert()).toArray(); }
    /**
     * The soft contact shade under the object. r8: "auto" is the default, and the numbers a step passes are only its
     * first frame: each frame the patch is fitted to the floor footprint of the shown meshes within 2 cm of the floor,
     * padded 25 %, so it follows a lying, turning or standing pose (KALLAX 5 tweened its size by hand). Pass
     * `{ fixed: true }` as a 6th argument to keep a hand-set patch.
     */
    let autoShade = false;
    function setShadow(w, d, x = 0, z = 0, y = 0.2, { fixed = false } = {}) {
      if (w === "auto") { autoShade = true; shadow.visible = true; updateShade(); return; }
      const p = toWorld([x, y, z]); shadow.visible = true; shadow.scale.set(w, d, 1); shadow.position.set(p[0], p[1], p[2]);
      autoShade = !fixed; if (autoShade) updateShade();
    }
    const shadeBox = new THREE.Box3(), shadeMesh = new THREE.Box3();
    function updateShade() {
      if (!autoShade || !active || active.spot[1] > 1) return;
      active.root.updateMatrixWorld();
      const floor = active.root.position.y; shadeBox.makeEmpty();
      active.root.traverse((m) => {
        if (!m.isMesh || !m.castShadow || !shownInWorld(m, active.root)) return;
        for (let p = m; p && p !== active.root; p = p.parent) if (p.userData.tool) return;
        if (!m.geometry.boundingBox) m.geometry.computeBoundingBox();
        shadeMesh.copy(m.geometry.boundingBox).applyMatrix4(m.matrixWorld);
        if (shadeMesh.min.y > floor + 2) return;
        shadeBox.union(shadeMesh);
      });
      if (shadeBox.isEmpty()) { shadow.visible = false; return; }
      shadow.visible = true;
      const cx = (shadeBox.min.x + shadeBox.max.x) / 2, cz = (shadeBox.min.z + shadeBox.max.z) / 2;
      shadow.scale.set(Math.max(4, (shadeBox.max.x - shadeBox.min.x) * 1.25), Math.max(4, (shadeBox.max.z - shadeBox.min.z) * 1.25), 1);
      shadow.position.set(cx, floor + 0.2, cz);
    }

    function ensureBuilt(id) {
      if (!built[id]) {
        const prod = PRODUCTS[id], b = prod.build(K);
        b.id = id; b.root.position.set(...b.spot); b.root.visible = false; scene.add(b.root);
        // Object-only stage: no room, wall, work surface or styling props. The builds still create them, so detach them here.
        if (b.workSurface) b.workSurface(-1);
        // Jars on the spice rack and the blanket in the box are what the product holds, so those builds keep them.
        if (!b.keepDecor) { b.decor.forEach((d) => d.parent && d.parent.remove(d)); b.decor = []; }
        addHoles(b); castsShadow(b.root);
        built[id] = b;
      }
      return built[id];
    }
    /**
     * Pre-drilled holes for every screw, so a part shows where its screws go before they are in.
     * In the assembled pose, from just outside each screw head, cast along the shaft; the first part hit is the one the screw enters.
     * A dark disc goes on that surface, parented to the part so it follows flips and the demo explode.
     * frame() hides it while its screw is visible and seated. A screw that hits nothing gets no hole
     * (the dev audit reports those as floating).
     */
    const holeGeo = new THREE.CircleGeometry(1, 20), squareHoleGeo = new THREE.PlaneGeometry(2, 2), Z_AXIS = new THREE.Vector3(0, 0, 1);
    function addHoles(b) {
      // the assembled pose, as the demo shows it: some builds only place their screws in final()
      b.reset(); b.final(true); b.root.updateMatrixWorld(true);
      // fittings (dowels, cam locks, plugs) are not parts: a cam lock sits over its cam bolt's head and would take its hole
      const inFastener = (o) => { for (let p = o; p; p = p.parent) if (p.userData.fastener || p.userData.fitting || p.userData.screwLike) return true; return false; };
      const fasteners = [], targets = [];
      // the raycaster ignores visibility: a part hidden in the assembled pose (wall panel, drill) must not take the hole
      // hand-made bolts (r8): `userData.bolt = { len, r, boreShape }` (head at y = 0, shank along -y) are drilled like
      // screws; `boreShape: "square"` for a square neck (MARIUS). Not `len`: that would put it in the dowel loop below
      b.root.traverse((o) => {
        if (o.userData.fastener || o.userData.bolt) fasteners.push(o);
        else if (o.isMesh && o.material !== M.hole && !inFastener(o) && shownInWorld(o, b.root)) targets.push(o);
      });
      const rc = new THREE.Raycaster(), head = new THREE.Vector3(), dir = new THREE.Vector3(), n = new THREE.Vector3();
      b.holes = [];
      fasteners.forEach((f) => {
        head.setFromMatrixPosition(f.matrixWorld);
        dir.set(0, -1, 0).transformDirection(f.matrixWorld);
        const bolt = f.userData.bolt, reach = bolt ? bolt.len : f.userData.fastener, fr = bolt ? bolt.r : f.userData.r;
        rc.set(head.clone().addScaledVector(dir, -1.2), dir); rc.far = 1.2 + reach;
        // a pilot hole in every part the shaft enters, not only the first: a screw through a hinge, fitting plate or
        // upright into a panel shows the panel's own hole in the steps before the first part goes on
        const drilled = new Set();
        rc.intersectObjects(targets, false).forEach((hit, k) => {
          if (!hit.face || drilled.has(hit.object)) return;
          n.copy(hit.face.normal).transformDirection(hit.object.matrixWorld);
          if (k > 0 && n.dot(dir) > -0.2) return; // deeper hits: entry faces only (the first keeps its old rule)
          if (n.dot(dir) > 0) n.negate();
          drilled.add(hit.object);
          const h = new THREE.Mesh(bolt && bolt.boreShape === "square" ? squareHoleGeo : holeGeo, M.hole);
          // r9: never wider than the head that covers it; a sunk head's counterbore (first part only) is the whole bore
          const R = f.userData.headR, sunk = f.userData.sunk && k === 0;
          h.scale.setScalar(sunk ? R * 1.12 : R ? Math.min(fr * 1.35, R * 0.9) : fr * 1.35);
          h.position.copy(hit.point).addScaledVector(n, 0.04);
          h.quaternion.setFromUnitVectors(Z_AXIS, n);
          hit.object.attach(h); // h has no parent yet, so its position is read as world space
          b.holes.push({ h, f, home: f.position.clone() });
          if (sunk) {
            // the counterbore's rim stays drawn round the seated head (outside syncHoles: it never hides)
            const ring = new THREE.Mesh(new THREE.RingGeometry(R * 1.0, R * 1.15, 24), M.hole);
            ring.position.copy(hit.point).addScaledVector(n, 0.04); ring.quaternion.setFromUnitVectors(Z_AXIS, n);
            ring.userData.counterbore = f; hit.object.attach(ring);
          }
        });
        // r12 (E6): a head inside a part (a cam bolt's head in the drawer side's cam) starts the ray inside that part, so
        // its face where the shaft leaves it was never drilled. Cast back from the tip along the shaft: the first face of
        // a part that holds the head, facing the tip, gets a bore the barrel's size (`barrelR`, else the hole's)
        // cam bolts only (`barrelR`): a plain screw's head sits on a face, and an L-shaped or hollow part's box would pass
        if (!f.userData.barrelR) return;
        const inner = new THREE.Vector3(), probe = head.clone().addScaledVector(dir, 0.05);
        const hosts = targets.filter((m) => { if (drilled.has(m)) return false; if (!m.geometry.boundingBox) m.geometry.computeBoundingBox(); return m.geometry.boundingBox.clone().expandByScalar(-0.2).containsPoint(m.worldToLocal(inner.copy(probe))); });
        if (!hosts.length) return;
        const tipP = head.clone().addScaledVector(dir, reach + 0.2);
        rc.set(tipP, dir.clone().negate()); rc.far = reach + 0.2;
        const out = rc.intersectObjects(hosts, false).find((x) => x.face && n.copy(x.face.normal).transformDirection(x.object.matrixWorld).dot(dir) > 0.2);
        if (!out) return;
        const h = new THREE.Mesh(holeGeo, M.hole);
        h.scale.setScalar(f.userData.barrelR ? f.userData.barrelR * 1.07 : fr * 1.35);
        h.position.copy(out.point).addScaledVector(n, 0.03);
        h.quaternion.setFromUnitVectors(Z_AXIS, n);
        out.object.attach(h);
        b.holes.push({ h, f, home: f.position.clone() });
      });
      // placed dowels (K.placedFitting): a close-fit hole in each part an end goes into. A ray from just inside each tip
      // back along the dowel leaves that tip's part through a back face (ignored) and meets the other part's face at the
      // joint, wherever along the dowel the joint is (RAST: mid-dowel; KALLAX: 0.9 into the side, 2.1 into the shelf).
      // K.dowel double-threaded screws too (LACK, v123): two-ended like a wooden dowel, its collar sits at the joint
      const dowels = []; b.root.traverse((o) => { if ((o.userData.fitting === "dowel" || o.userData.screwLike) && o.userData.home && o.userData.len) dowels.push(o); });
      dowels.forEach((f) => {
        const c = f.getWorldPosition(new THREE.Vector3()), half = f.userData.len / 2;
        [1, -1].forEach((sgn) => {
          dir.set(0, sgn, 0).transformDirection(f.matrixWorld); // towards this tip
          rc.set(c.clone().addScaledVector(dir, half - 0.1), dir.clone().negate()); rc.far = 2 * half - 0.2;
          const hit = rc.intersectObjects(targets, false).find((x) => x.face && n.copy(x.face.normal).transformDirection(x.object.matrixWorld).dot(dir) > 0.2);
          if (!hit) return;
          const h = new THREE.Mesh(holeGeo, M.hole);
          h.scale.setScalar(f.userData.r * 1.15);
          h.position.copy(hit.point).addScaledVector(n, 0.04);
          h.quaternion.setFromUnitVectors(Z_AXIS, n);
          hit.object.attach(h);
          b.holes.push({ h, f, home: f.position.clone() });
        });
      });
      // placed cam locks: the bore in the panel face, shown in the steps before the cam is pushed in (face at y = 0, body -y)
      const cams = []; b.root.traverse((o) => { if (o.userData.fitting === "cam" && o.userData.home && o.userData.r) cams.push(o); });
      // placed plugs and clips: the hole they are pushed into (v120). A pin seated in a wider plug (RAST 151705 in 151706)
      // goes into the plug, not the part: the plug's hole serves both
      const plugs = []; b.root.traverse((o) => { if (o.userData.fitting === "plug" && o.userData.home && o.userData.r) plugs.push(o); });
      const at = (o) => o.getWorldPosition(new THREE.Vector3());
      plugs.forEach((f) => (f.userData.inPlug = plugs.some((o) => o !== f && o.userData.r > f.userData.r && at(o).distanceTo(at(f)) < o.userData.r)));
      cams.push(...plugs.filter((f) => !f.userData.inPlug));
      cams.forEach((f) => {
        // one bore per peg: a glide or pad with 2 pegs lists their local points in `bores` (v121); otherwise the origin
        (f.userData.bores || [[0, 0, 0]]).forEach((pt) => {
          head.fromArray(pt).applyMatrix4(f.matrixWorld); dir.set(0, -1, 0).transformDirection(f.matrixWorld);
          // r18: a deep cap (`capDepth`, K.plug) moves the search down to its underside
          rc.set(head.clone().addScaledVector(dir, Math.max(0, (f.userData.capDepth || 0.3) - 0.3) - 0.6), dir); rc.far = 1.2;
          const hit = rc.intersectObjects(targets, false).find((x) => x.face);
          if (!hit) return;
          n.copy(hit.face.normal).transformDirection(hit.object.matrixWorld); if (n.dot(dir) > 0) n.negate();
          const h = new THREE.Mesh(holeGeo, M.hole);
          h.scale.setScalar(f.userData.r * 1.08);
          h.position.copy(hit.point).addScaledVector(n, 0.03);
          h.quaternion.setFromUnitVectors(Z_AXIS, n);
          hit.object.attach(h);
          b.holes.push({ h, f, home: f.position.clone() });
        });
      });
      // r12 (E5): each hole's distance from its fitting in the assembled pose. syncHoles hides a hole only while its host
      // part is still there relative to the fitting: a seated dowel's hole in the part not yet put on (RAST 3's second
      // side, the LACK coffee leg end) stays shown
      b.root.updateMatrixWorld(true);
      const hw = new THREE.Vector3(), fw = new THREE.Vector3();
      b.holes.forEach((e) => (e.gap = hw.setFromMatrixPosition(e.h.matrixWorld).distanceTo(fw.setFromMatrixPosition(e.f.matrixWorld))));
      b.reset();
    }
    /**
     * r12 (E7): the bore of an open tube end (a TubeGeometry has none, so the background showed through the part): an
     * M.hole disc of radius `r` `inset` cm inside the end at `at` (parent space), facing out along `dir` (the way the
     * end opens). Tagged `userData.tubeEnd` for the audit's open-tube check. Returns the disc.
     */
    function tubeEnd(parent, at, dir, r, { inset = 0.3 } = {}) {
      const n = new THREE.Vector3(...dir).normalize(), d = new THREE.Mesh(holeGeo, M.hole);
      d.scale.setScalar(r); d.quaternion.setFromUnitVectors(Z_AXIS, n);
      d.position.set(...at).addScaledVector(n, -inset); d.userData.tubeEnd = true;
      parent.add(d); return d;
    }
    /** Visible within its product: the walk stops below the product root, which is hidden while another product is on stage. */
    const shownInWorld = (o, root) => { for (let p = o; p && p !== root; p = p.parent) if (!p.visible) return false; return true; };
    const SEATED_DIST_SQ = 0.2 ** 2;
    /** A hole shows unless its screw is visible and sitting at its assembled position. */
    function syncHoles() {
      if (!active || !active.holes) return;
      active.holes.forEach(({ h, f, home, gap }) => { h.visible = !madeLater(h, f) && !(shownInWorld(f, active.root) && f.position.distanceToSquared(home) < SEATED_DIST_SQ && hostHome(h, f, gap)); });
    }
    /** r12 (E5): the hole's part sits where it will be held against the fitting (within HOST_TOL cm of the assembled gap). */
    const HOST_TOL = 0.3, hostA = new THREE.Vector3(), hostB = new THREE.Vector3();
    function hostHome(h, f, gap) {
      if (gap === undefined) return true;
      return Math.abs(hostA.setFromMatrixPosition(h.matrixWorld).distanceTo(hostB.setFromMatrixPosition(f.matrixWorld)) - gap) < HOST_TOL;
    }
    /**
     * Holes made during a step (r8: LACK coffee's leg holes, pricked by the awl in step 3). `K.holeMadeIn(f, step, { part })`
     * at build time: fitting f's holes in `part` (any of them without it) are hidden in the steps before `step` (0-based)
     * and in that step until a `K.markHole(tl, f, at, { part })` opens them at time `at` (reversible sets, so a looping
     * timeline hides them again on each restart). Its holes in other parts (a fitting plate's own) stay as they are.
     */
    let curStep = null; // the guided step on stage, null for the demo and snapshots (every hole made)
    const holeGates = new Map();
    const inPart = (h, part) => { if (!part) return true; for (let p = h.parent; p; p = p.parent) if (p === part) return true; return false; };
    function holeMadeIn(f, step, { part = null } = {}) { f.userData.holeMade = { step, part }; }
    function markHole(tl, f, at, { part = null } = {}) {
      const gate = { open: false, part: part || (f.userData.holeMade && f.userData.holeMade.part) || null };
      holeGates.set(f, gate);
      tl.set(gate, { open: false }, 0).set(gate, { open: true }, at);
      return gate;
    }
    function madeLater(h, f) {
      const m = f.userData.holeMade, g = holeGates.get(f);
      if (g && inPart(h, g.part) && !g.open) return true;
      if (!m || curStep === null || !inPart(h, m.part)) return false;
      return curStep < m.step || (curStep === m.step && !(g && g.open));
    }
    function use(id) {
      ensureBuilt(id);
      Object.keys(built).forEach((k) => (built[k].root.visible = k === id));
      active = built[id];
      fitSun(active);
      return active;
    }
    /**
     * Points the sun's shadow frustum at the product: its size is the product's framing size (`view`). With `box`
     * (world space, r8): grown, in the sun's own frame, to hold the box too, never smaller than `view * 0.95` either side.
     * The map size stays fixed, so a bigger box only softens the shadows a little.
     */
    const sunLook = new THREE.Matrix4(), sunCorner = new THREE.Vector3();
    function fitSun(b, box = null) {
      b.root.updateMatrixWorld(true);
      const c = b.root.localToWorld(new THREE.Vector3(...b.center)), r = b.view * 0.95;
      let l = -r, rt = r, bt = -r, tp = r, toward = 0, away = r * 2.3; // along the sun ray: toward the sun, away past c
      if (box && !box.isEmpty()) {
        // the light's frame at c: x, y across the beam, z towards the sun
        sunLook.lookAt(SUN_DIR, new THREE.Vector3(), UP); const inv = sunLook.clone().invert();
        for (let k = 0; k < 8; k++) {
          sunCorner.set(k & 1 ? box.max.x : box.min.x, k & 2 ? box.max.y : box.min.y, k & 4 ? box.max.z : box.min.z).sub(c).applyMatrix4(inv);
          l = Math.min(l, sunCorner.x - 1); rt = Math.max(rt, sunCorner.x + 1); bt = Math.min(bt, sunCorner.y - 1); tp = Math.max(tp, sunCorner.y + 1);
          toward = Math.max(toward, sunCorner.z); away = Math.max(away, -sunCorner.z + 2);
        }
      }
      // the camera r * 2.2 up the sun ray, or further when a part reaches nearer the sun: a tight depth range keeps the bias (in cm) small
      const dist = Math.max(r * 2.2, toward + 3);
      sun.target.position.copy(c); sun.position.copy(c).addScaledVector(SUN_DIR, dist);
      Object.assign(sun.shadow.camera, { left: l, right: rt, top: tp, bottom: bt, near: 1, far: Math.max(r * 4.5, dist + away) });
      sun.shadow.camera.updateProjectionMatrix();
      catcher.visible = b.spot[1] <= 1;
      catcher.position.set(b.root.position.x, b.root.position.y + 0.02, b.root.position.z); catcher.scale.setScalar(b.view * 3);
    }
    /**
     * The world box of the shown, shadow-casting meshes of the active product, over its step (r8): now (the start), at
     * the end of every timeline on stage, and 4 poses between, so a part mid-turn is covered too. Seeks with callbacks
     * on, as the step plays (turnOver poses in onUpdate), then puts every pose, tool and timeline back as it was.
     */
    function castersBox(into = new THREE.Box3()) {
      active.root.updateMatrixWorld(true);
      const bb = new THREE.Box3();
      active.root.traverse((m) => {
        if (!m.isMesh || !m.castShadow || !shownInWorld(m, active.root)) return;
        if (!m.geometry.boundingBox) m.geometry.computeBoundingBox();
        into.union(bb.copy(m.geometry.boundingBox).applyMatrix4(m.matrixWorld));
      });
      return into;
    }
    /**
     * r18: the times (in `tl`'s own clock, first pass) the sun box samples besides the even ones: the start, middle and
     * end of every move of a whole part (a K.carry leg, so each carryPath waypoint, a K.turnOver, or a position or
     * rotation tween of 0.5 s or more: a slide or a push). Fitting drives are left out: each sample fires the tool
     * callbacks it crosses, and a step of 16 screws took 70 ms. Nested timelines are walked with their offsets. Rounded
     * to 0.02 s and capped at 40 (spread over the step).
     */
    function sunTimes(tl) {
      const set = new Set(), moves = (tw) => { const v = tw.vars || {}; if (v.data && (v.data.carry || v.data.turnOver)) return true; if (tw.duration() < 0.5) return false; const tg = tw.targets ? tw.targets() : []; return tg.some((x) => x && (x.isVector3 || x.isEuler || x.isQuaternion)); };
      const walk = (t, off) => t.getChildren(false, true, true).forEach((c) => {
        const s0 = off + c.startTime(), d = c.duration();
        if (c instanceof gsap.core.Timeline) { walk(c, s0); return; }
        if (!(d > 0) || !moves(c)) return;
        [s0, s0 + d / 2, s0 + d].forEach((x) => set.add(Math.round(x * 50) / 50));
      });
      walk(tl, 0);
      const all = [...set].sort((a, b) => a - b);
      if (all.length <= 40) return all;
      return Array.from({ length: 40 }, (_, i) => all[Math.round((i * (all.length - 1)) / 39)]);
    }
    function stepCastersBox() {
      // timelines, and loose tweens that move parts (K.dropIn layouts), still on stage: a cleared stage leaves killed ones in `live`
      const isTl = (t) => t instanceof gsap.core.Timeline;
      const box = castersBox(), tls = live.filter((t) => t.parent && t.duration() > 0 && (isTl(t) || (t.targets() || []).some((x) => x && (x.isVector3 || x.isEuler) && x !== cam)));
      if (!tls.length) return box;
      // the Euler triple, not the quaternion: a one-axis tween (rotation.y) needs the step's own triple back (MARIUS's frame B)
      const saved = new Map(); active.root.traverse((o) => saved.set(o, [o.position.clone(), o.rotation.clone(), o.scale.clone(), o.visible]));
      const camSaved = { ...cam }, noF = K.noFollow; K.noFollow = true;
      // the tools as built, put back afterwards: parkTools() here detached the wallFix marks and holes, which the step adds
      // to the root when built and only shows from its timeline (round 8 review: every wall step lost them)
      const toolSaved = [...Object.values(drivers), ...(fingerTip ? [fingerTip] : []), ...wallKit.all()].map((d) => [d, d.parent, d.visible]);
      const kitSaved = [wallKit.next, wallKit.last, fingerTip ? fingerTip.userData.on : null];
      // the start times too: setting a running timeline's time moves its start, and its delay (the built pose shown first) went
      const times = tls.map((t) => t.time()), starts = tls.map((t) => t.startTime()), labelsVis = labels.map((l) => l.el.style.visibility);
      try {
        [0.2, 0.4, 0.6, 0.8, 1].forEach((q) => {
          // never quite the end: a loose tween that completes leaves the global timeline and would never play again
          tls.forEach((t) => { t.time(0, true); t.time(Math.min(t.duration() * q, t.duration() - 1e-4), false); });
          castersBox(box);
        });
        // r18: and each timeline at the start and end of each of its moves, and half way through each carry (its lift
        // peaks there): a carryPath's waypoints are its legs' ends. The 5 even poses missed a wide swing mid-carry and a
        // far start (TORALD's turned panels, BILLY's pile)
        tls.forEach((t) => {
          if (!isTl(t)) return;
          const end = t.duration() - 1e-4;
          sunTimes(t).forEach((x) => { t.time(0, true); t.time(Math.max(0, Math.min(x, end)), false); castersBox(box); });
          t.time(0, true);
        });
      } finally {
        // rewound, then invalidated: the start values the samples recorded are dropped, so each tween reads its start
        // again when the step really plays it, from the poses put back below (rewinding alone left MARIUS's nut 30 cm off)
        // (a `from` tween keeps its values, loose or in a timeline: rendered at once when made, invalidated it would read
        // its start pose as its end)
        tls.forEach((t, i) => {
          t.time(times[i], true);
          if (isTl(t)) t.getChildren(true, true, false).forEach((c) => { if (!c.vars.runBackwards) c.invalidate(); });
          t.startTime(starts[i]);
        });
        saved.forEach(([p, e, sc, v], o) => { o.position.copy(p); o.rotation.copy(e); o.scale.copy(sc); o.visible = v; });
        toolSaved.forEach(([d, p, v]) => { if (d.parent !== p) { if (d.parent) d.parent.remove(d); if (p) p.add(d); } d.visible = v; });
        [wallKit.next, wallKit.last] = kitSaved; if (fingerTip) fingerTip.userData.on = kitSaved[2];
        Object.assign(cam, camSaved); K.noFollow = noF;
        labels.forEach((l, i) => (l.el.style.visibility = labelsVis[i]));
        active.root.updateMatrixWorld(true);
      }
      return box;
    }
    /** Refits the sun's shadow box to the step on stage (showStep; the dev audit calls it after building a step). */
    function fitStepSun() { if (active) fitSun(active, stepCastersBox()); }
    function setFinish(id, f) { const b = built[id] || use(id); b.mat.map.dispose(); b.mat.map = woodTexture(f.color, f.grain); b.mat.needsUpdate = true; }

    // ---------- part highlight (box list rows) ----------
    const hl = { meshes: [], timer: 0 };
    // drawn through other parts so a runner inside a chest is still findable
    const hlMat = toon(0xd9734d); hlMat.depthTest = false; hlMat.transparent = true; hlMat.opacity = 0.92;
    function clearHighlight() {
      clearTimeout(hl.timer);
      hl.meshes.forEach((m) => { m.material = m.userData.hlBase; m.renderOrder = 0; delete m.userData.hlBase; });
      hl.meshes = [];
    }
    /** Box row i of the product: its 3D objects, or null when the build doesn't map that row. */
    function boxParts(id, i) { const b = ensureBuilt(id); return (b.boxParts && b.boxParts[i]) || null; }
    /** Tints box row i's parts for a few seconds. Returns how many visible meshes lit up. */
    function highlight(id, i, ms = 2600) {
      clearHighlight();
      const objs = boxParts(id, i); if (!objs || !active || active.id !== id) return 0;
      const shown = (o) => { for (let p = o; p; p = p.parent) if (!p.visible) return false; return true; };
      objs.forEach((o) => o.traverse((m) => {
        if (!m.isMesh || !shown(m) || m.userData.hlBase || m.material === M.hole) return;
        m.userData.hlBase = m.material; m.material = hlMat; m.renderOrder = 10; hl.meshes.push(m);
      }));
      hl.timer = setTimeout(clearHighlight, ms);
      return hl.meshes.length;
    }
    function clearStage() {
      clearHighlight();
      demoUndo.forEach((f) => f()); demoUndo = [];
      live.forEach((t) => t.kill()); live = [];
      gsap.globalTimeline.timeScale(K.slow ? 0.5 : 1);
      pool.forEach((p) => { p.ring.visible = false; p.hit.visible = false; });
      arrow.visible = false; footArrows.forEach((a) => (a.visible = false)); shadow.visible = false; autoShade = false; setLabels([]);
      parkTools(); K.stepTools = []; holeGates.clear(); curStep = null; stepView = null;
    }

    /** Guided step. */
    function showStep(step) {
      clearUserZoom(); clearStage(); active.reset(); followOff = false; curStep = step;
      K.stepTools = (PRODUCTS[active.id].steps[step] || {}).tools || [];
      active.steps[step]({ st: S(), lang: state.lang });
      fitStepSun(); // r8: the shadow box holds the step's parts from its start to its end (RAST's drawer row, NISSAFORS's trays)
      finishBuild();
    }
    /**
     * A build's demo pieces as [object, entry or null, spin]: a `pieces()` entry is an object, or `[object, [dx, dy, dz]]`
     * to give that piece its own root-space entry direction (round 7), or `[object, entry or null, spin]` to scale its
     * spin too (0: it flies in square, for a wide flat part landing round others). Empty entries are dropped.
     */
    function demoPieces(b) {
      return (b.pieces ? b.pieces() : []).filter(Boolean).map((e) => (Array.isArray(e) ? [e[0], e[1] || null, e[2] ?? 1] : [e, null, 1])).filter(([o]) => o);
    }
    /**
     * Generic demo: parts fly in from an exploded layout, then the camera pulls back as the room furnishes itself.
     * Each piece comes in along its own entry when it has one; else from above when its box centre is at or above
     * `center[1]`, and level (radially out from the centre) when it is below, so legs and glides under a top don't
     * drop through it. A floor product's pieces never start under the floor. Each piece spins about its own box centre
     * as it flies, scaled by the build's `demoSpin` (default 1), and lands in its final pose.
     */
    function showDemo() {
      clearUserZoom(); clearStage(); active.reset(); active.final(true); fitSun(active);
      const c = active.center, k = active.explode, spin = active.demoSpin ?? 1, floor = active.spot[1] <= 1;
      const t = tl({ delay: 0.35 });
      active.root.updateMatrixWorld(true);
      // each piece once, and not one inside another piece (it flies with it: a second offset compounds); a piece listed
      // twice ended exploded, its second `from` taking the first's start as its end (review v124)
      const entries = new Map(); demoPieces(active).forEach(([o, d, sp]) => { if (!entries.has(o)) entries.set(o, [d, sp]); });
      const under = (o) => { for (let q = o.parent; q; q = q.parent) if (entries.has(q)) return true; return false; };
      const rootInv = new THREE.Matrix4().copy(active.root.matrixWorld).invert(), bx = new THREE.Box3(), mb = new THREE.Box3();
      const flying = [...entries].filter(([o]) => o.parent && !under(o));
      flying.forEach(([o, [entry, own]], i) => {
        // the piece's box in root space (shown meshes), its centre in the piece's own frame
        bx.makeEmpty();
        o.traverse((m) => { if (!m.isMesh || !m.visible) return; if (!m.geometry.boundingBox) m.geometry.computeBoundingBox(); bx.union(mb.copy(m.geometry.boundingBox).applyMatrix4(m.matrixWorld).applyMatrix4(rootInv)); });
        if (bx.isEmpty()) bx.setFromCenterAndSize(new THREE.Vector3().setFromMatrixPosition(o.matrixWorld).applyMatrix4(rootInv), new THREE.Vector3());
        const cr = bx.getCenter(new THREE.Vector3()), low = cr.y - bx.min.y;
        const toParent = new THREE.Matrix4().copy(o.parent.matrixWorld).invert().multiply(active.root.matrixWorld);
        const c1 = cr.clone().applyMatrix4(toParent); // the final centre in the parent's frame
        const q1 = o.quaternion.clone(), p1 = o.position.clone();
        const cl = c1.clone().sub(p1).applyQuaternion(q1.clone().invert()); // the centre in the piece's own frame (scale kept)
        // the start centre in root space
        const s0 = cr.clone();
        if (entry) s0.addScaledVector(new THREE.Vector3(...entry).normalize(), k);
        else if (cr.y >= c[1]) {
          const d = new THREE.Vector3(cr.x - c[0], cr.y - c[1], cr.z - c[2]); if (d.lengthSq() < 1e-3) d.set(0.3, 1, 0.4); d.normalize();
          s0.add(new THREE.Vector3(d.x * k, Math.abs(d.y) * k + k * 0.9, d.z * k));
        } else {
          const d = new THREE.Vector3(cr.x - c[0], 0, cr.z - c[2]); if (d.lengthSq() < 1e-3) d.set(0.6, 0, 0.8); d.normalize();
          s0.addScaledVector(d, k * 1.3);
        }
        if (floor) s0.y = Math.max(s0.y, low);
        const c0 = s0.applyMatrix4(toParent);
        const r = rng(i + 3);
        const w = spin * own, q0 = q1.clone().multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler((r() - 0.5) * 1.6 * w, (r() - 0.5) * 2.4 * w, (r() - 0.5) * 1.2 * w)));
        const st = { t: 0 }, cc = new THREE.Vector3(), off = new THREE.Vector3(), vw = new THREE.Vector3();
        // floor products: the piece's vertices (up to ~2000 a mesh) are kept above the floor on the way in, or as low as its
        // final pose goes (round 7: radial entries start low, and a long part tipped by its spin dipped 10-18 cm under)
        const verts = [];
        if (floor) o.traverse((m) => { if (!m.isMesh || !m.visible) return; const pos = m.geometry.attributes.position, step = Math.max(1, Math.floor(pos.count / 2000)); for (let v = 0; v < pos.count; v += step) verts.push([m, new THREE.Vector3().fromBufferAttribute(pos, v)]); });
        // a root-space up move mapped into the parent's frame, left unnormalised so a scaled parent's scale is folded in
        const upP = new THREE.Vector3(0, 1, 0).applyMatrix3(new THREE.Matrix3().setFromMatrix4(toParent));
        const lowNow = () => { o.updateWorldMatrix(false, true); let lo = Infinity; verts.forEach(([m, v]) => { lo = Math.min(lo, vw.copy(v).applyMatrix4(m.matrixWorld).applyMatrix4(rootInv).y); }); return lo; };
        const limit = verts.length ? Math.min(0.1, lowNow()) : 0; // measured in the final pose, before any apply()
        const apply = () => {
          o.quaternion.copy(q0).slerp(q1, st.t);
          cc.lerpVectors(c0, c1, st.t);
          o.position.copy(cc).sub(off.copy(cl).applyQuaternion(o.quaternion));
          if (!verts.length || st.t >= 1) return;
          const lo = lowNow(); if (lo < limit) o.position.addScaledVector(upP, limit - lo);
        };
        demoUndo.push(() => { o.position.copy(p1); o.quaternion.copy(q1); });
        apply(); // the start pose through the demo's delay and the piece's own wait
        // data: the dev audit's pass-through check finds the flying pieces
        t.fromTo(st, { t: 0 }, { t: 1, duration: 1.1, ease: "expo.out", onUpdate: apply, immediateRender: false, data: { demoPiece: o } }, i * 0.09);
      });
      const end = flying.length * 0.09 + 0.9;
      active.decor.forEach((o, i) => { o.visible = true; t.from(o.scale, { x: 0.001, y: 0.001, z: 0.001, duration: 0.6, ease: "back.out(1.8)" }, end + 1 + i * 0.12); });
      // camera starts tight on the parts, then eases back to frame the finished object on its own
      const w = toWorld(active.closeShot), z0 = active.closeShot[3] * (VIEW_H / active.view);
      cam.tx = w[0]; cam.ty = w[1]; cam.tz = w[2]; cam.zoom = z0 * 1.12; resetYaw();
      t.to(cam, { zoom: z0 * 0.86, duration: 2.2, ease: "expo.inOut" }, end);
      groundShadow();
      setLabels([{ html: esc(UI[state.lang].ready(UI[state.lang].about + " " + PRODUCTS[active.id].minutes + " " + UI[state.lang].min)), cls: "ok", at: active.badgeAt, dir: UI[state.lang].dir }]);
      labels[0].el.style.opacity = "0";
      t.to(labels[0].el, { opacity: 1, duration: 0.6 }, end + 1.6);
      finishBuild();
    }
    /** Soft contact shadow under free-standing objects (wall-mounted ones float, so they get none). */
    function groundShadow() {
      if (active.spot[1] > 1) return;
      const s = active.view * 0.75; setShadow(s, s * 0.7, active.center[0], active.center[2], 0.2);
    }
    function finishBuild() {
      if (REDUCED) live.forEach((t) => { if (t.repeat) t.repeat(0); t.progress(1); });
      if (K.paused) gsap.globalTimeline.pause();
    }

    /** Still image of a finished product in its room, for cards. */
    function snapshot(id, w, h, zoomBoost = 0.95) {
      use(id); clearUserZoom(); clearStage(); active.reset(); active.final(true); fitSun(active); groundShadow(); updateShade();
      const c = toWorld(active.closeShot);
      cam.tx = c[0]; cam.ty = c[1]; cam.tz = c[2]; cam.zoom = active.closeShot[3] * (VIEW_H / active.view) * zoomBoost; resetYaw();
      const pw = box.clientWidth, ph = box.clientHeight;
      renderer.setPixelRatio(1); renderer.setSize(w, h, false);
      fitFrustum(w / h);
      placeCamera(); renderer.render(scene, camera);
      const url = renderer.domElement.toDataURL("image/png"); // transparent: the card supplies the background
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      if (pw && ph) resize();
      return url;
    }

    // ---------- interaction: drag to orbit, click tasks ----------
    const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
    let drag = null;
    const cv = renderer.domElement;
    function pick(e) {
      const r = cv.getBoundingClientRect();
      ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
      ray.setFromCamera(ndc, camera);
      const hit = ray.intersectObjects(pool.map((p) => p.hit).filter((h) => h.visible), false)[0];
      return hit ? hit.object.userData.task : -1;
    }
    // two fingers pinch-zoom; one finger orbits, and a tap that didn't move picks a task ring
    const touches = new Map();
    let pinch = null;
    const spread = () => { const [a, b] = [...touches.values()]; return Math.hypot(a.x - b.x, a.y - b.y) || 1; };
    // a pinch measures the first two fingers; it re-bases whenever a finger joins or leaves, so the zoom never jumps
    const startPinch = () => { drag = null; gsap.killTweensOf(userView); pinch = { d: spread(), zoom: userView.zoom }; };
    cv.addEventListener("pointerdown", (e) => {
      if (e.pointerType === "mouse" && e.button !== 0) return; // a right-click's menu can swallow its pointerup
      touches.set(e.pointerId, { x: e.clientX, y: e.clientY }); cv.setPointerCapture(e.pointerId);
      if (yawTween) yawTween.kill(); followOff = true;
      if (touches.size >= 2) { startPinch(); return; }
      drag = { x: e.clientX, yaw: cam.yaw, moved: false };
    });
    cv.addEventListener("pointermove", (e) => {
      if (touches.has(e.pointerId)) touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pinch && touches.size >= 2) { userView.zoom = clampZoom(pinch.zoom * spread() / pinch.d); return; }
      if (!drag) { cv.style.cursor = pick(e) >= 0 ? "pointer" : ""; return; }
      const dx = e.clientX - drag.x;
      if (Math.abs(dx) > 4) drag.moved = true;
      if (drag.moved) cam.yaw = Math.max(stepYaw - 1.1, Math.min(stepYaw + 0.55, drag.yaw - dx * 0.006));
    });
    const lift = (e) => {
      if (!touches.delete(e.pointerId)) return; // pointerup is followed by lostpointercapture: count it once
      if (pinch) { if (!touches.size) pinch = null; else if (touches.size >= 2) startPinch(); return; } // the finger left after a pinch neither orbits nor taps
      if (drag && !drag.moved && e.type === "pointerup") { const i = pick(e); if (i >= 0) K.onTask(i); }
      drag = null;
    };
    cv.addEventListener("pointerup", lift);
    cv.addEventListener("pointercancel", lift);
    cv.addEventListener("lostpointercapture", lift); // capture lost without an up (the web view took the gesture)
    // a trackpad pinch arrives as a ctrl-wheel; a plain wheel still scrolls the page
    cv.addEventListener("wheel", (e) => {
      if (!e.ctrlKey) return;
      e.preventDefault(); gsap.killTweensOf(userView);
      const dy = e.deltaMode === 1 ? e.deltaY * 16 : e.deltaY; // lines to pixels
      userView.zoom = clampZoom(userView.zoom * Math.exp(-Math.max(-30, Math.min(30, dy)) * 0.01)); // a mouse notch is ~100: one capped step
    }, { passive: false });
    // Safari (desktop trackpad) reports a pinch as gesture events, and would otherwise zoom the whole page
    let gestureZoom = 1;
    cv.addEventListener("gesturestart", (e) => { e.preventDefault(); gsap.killTweensOf(userView); gestureZoom = userView.zoom; });
    cv.addEventListener("gesturechange", (e) => { e.preventDefault(); if (!pinch) userView.zoom = clampZoom(gestureZoom * e.scale); });
    cv.addEventListener("dblclick", () => resetView());
    // paused, the global timeline holds every tween still: the view then jumps instead of easing
    const easeView = (o, v) => (K.paused ? (Object.assign(o, Object.fromEntries(Object.entries(v).filter(([k]) => k in o))), null) : tw(o, v));
    /** Zooms the viewer's view by `factor`, eased, within USER_ZOOM. */
    function zoomBy(factor) { gsap.killTweensOf(userView); easeView(userView, { zoom: clampZoom(userView.zoom * factor), duration: 0.35, ease: "power2.out" }); }
    /** Back to the step's own framing: the viewer's zoom and turn undone. */
    function resetView() {
      gsap.killTweensOf(userView); easeView(userView, { zoom: 1, duration: 0.6, ease: "expo.out" });
      if (yawTween) yawTween.kill(); yawTween = easeView(cam, { yaw: stepYaw, duration: 0.9, ease: "expo.out" });
    }
    function clearUserZoom() { gsap.killTweensOf(userView); userView.zoom = 1; }

    /** Moves the single WebGL canvas (and its label layer) into another container: hero on the landing, stage on product pages. */
    function mount(el) {
      if (!el || el === box) return;
      ro.unobserve(box); io.unobserve(box);
      box = el; el.prepend(renderer.domElement); el.appendChild(labelLayer);
      ro.observe(el); io.observe(el); resize();
    }
    // tools cast shadows from the moment they are made: a tool added to a part after the build's castsShadow pass had none
    const shadowed = (make) => (...args) => { const g = make(...args); castsShadow(g); return g; };
    Object.assign(K, { THREE, M, PI, block, worldUVs, plain, pencilMark, wallFix, runner, knurled, camBolt, angleCap, withEdges, woodMat, dowel, woodDowel, camLock, plug, placedFitting, wallMount, tubeEnd, syncHoles, lockCams, holeMadeIn, markHole, screw, placedScrew, seatScrews, driveIn, handTurn, fingertip: fingerTipModel, follow, driveFollow, tighten, turnTool,
      allenKey: shadowed(allenKey), screwdriver: shadowed(screwdriver), nut, spanner: shadowed(spanner), hammer: shadowed(hammer), mallet: shadowed(mallet), awl: shadowed(awl), pencil: shadowed(pencil), drill: shadowed(drill), level: shadowed(level), tap, hammerIn, tw, from, fromTo, tl, camTo, yawToward, tasks, spinArrow, setShadow, restOnFloor, turnOver, turnChain, holesUp, carry, carryPath, fromFloor, laidPose, shownBox, rootPoint, stayOnFloor, levelFeet, poseOnFloor, inPose, poseDir, dropIn, setLabels, labelAnchors, labelAnchor, labelLayout, layOut, bagGrid, unLay,
      use, zoomBy, resetView, setFinish, fitStepSun, sun, boxParts, highlight, clearHighlight, showStep, showDemo, demoPieces, snapshot, parkTools, resize, mount, resetYaw, devFollowCamera: (tl, t) => {
        // the camera the last follow on `tl` landed on by time t, or null: built on a copy, the real view doesn't move
        const lands = (x) => x.call.startTime() + x.dur, f = (followLog.get(tl) || []).filter((x) => lands(x) <= t + 0.05).sort((x, y) => lands(y) - lands(x))[0];
        if (!f) return null;
        const saved = { ...cam }, [q, y] = f.aim(), w = toWorld(q);
        Object.assign(cam, { tx: w[0], ty: w[1], tz: w[2], zoom: f.zoom * (VIEW_H / active.view), yaw: y, up: f.up ?? 1 });
        placeCamera(); camera.updateMatrixWorld(); const c = camera.clone();
        Object.assign(cam, saved); placeCamera(); camera.updateMatrixWorld();
        return c;
      },
      // dev (r16): the camera moves on `tl` as the page plays them: each follow, and the restart's return to the step view
      // when it would fire on a later pass. [{ s, dur, close, state(o) }] by start time; state(o) fills o with cam params
      devMoves: (tl, { wrap = false } = {}) => {
        const st = (q, zoom, yaw, up) => (o) => { const w = toWorld(q); return Object.assign(o, { tx: w[0], ty: w[1], tz: w[2], zoom: zoom * (VIEW_H / active.view), yaw, up }); };
        // r17: on a later pass the hold (see addRestart) plays the glide back before the loop moves on: the pass then starts
        // with the camera landed, which the audit reads as a glide of no length
        const held = wrap && holds(tl), op = held && landsBy(tl, RESTART_LAND) ? openerOf(tl) : null;
        const moves = (followLog.get(tl) || []).map((x) => ({ s: x.call.startTime(), dur: x === op ? 1e-3 : x.dur, close: true, state: (o) => { const [q, y] = x.aim(); return st(q, x.zoom, y, x.up ?? 1)(o); } }));
        const r = restartLog.get(tl), v = stepView;
        if (wrap && r && v && !K.noRestart && !landsBy(tl, RESTART_LAND)) moves.push({ s: r.startTime(), dur: held ? 1e-3 : RESTART_DUR, close: false, restart: true, state: st(v.p, v.zoom, v.yaw, v.up) });
        return moves.sort((a, b) => a.s - b.s);
      },
      // dev (r16): the step view's cam params (its last camTo that is not a close-up), or null
      devStepView: (o = {}) => { const v = stepView; if (!v) return null; const w = toWorld(v.p); return Object.assign(o, { tx: w[0], ty: w[1], tz: w[2], zoom: v.zoom * (VIEW_H / active.view), yaw: v.yaw, up: v.up }); },
      // dev (r16): builds the camera for cam params `c` into `out` (a camera made once by the caller), the live view unmoved
      devCamBuild: (c, out) => {
        const saved = devSaved; Object.assign(saved, cam); Object.assign(cam, c);
        placeCamera(); camera.updateMatrixWorld(); out.copy(camera); out.updateMatrixWorld();
        Object.assign(cam, saved); placeCamera(); camera.updateMatrixWorld();
        return out;
      },
      // dev (E3, r10): puts the live view on the camera the last follow on `tl` landed on by time t, so a paused, seeked
      // loop shows the step's close-up in a screenshot. Returns false when no follow has landed by t (the overview stays)
      devFollow: (tl, t) => {
        const lands = (x) => x.call.startTime() + x.dur, f = (followLog.get(tl) || []).filter((x) => lands(x) <= t + 0.05).sort((x, y) => lands(y) - lands(x))[0];
        if (!f) return false;
        gsap.killTweensOf(cam, "tx,ty,tz,zoom,up,yaw"); if (yawTween) yawTween.kill();
        const [q, y] = f.aim(), w = toWorld(q);
        Object.assign(cam, { tx: w[0], ty: w[1], tz: w[2], zoom: f.zoom * (VIEW_H / active.view), yaw: y, up: f.up ?? 1 });
        placeCamera(); camera.updateMatrixWorld();
        return true;
      }, devCamera: () => { gsap.getTweensOf(cam).forEach((t) => t.progress(1)); resize(); placeCamera(); /* where the step's camTo lands, yaw included */ camera.updateMatrixWorld(); return camera; }, /* project() reads matrixWorldInverse; only render() refreshes it otherwise */ sway: false, zoomScale: 1, paused: false, slow: false, frames: 0, onTask: () => {} });

    const devSaved = {}; // devCamBuild's copy of cam, reused
    let visible = false;
    const io = new IntersectionObserver(([en]) => { visible = en.isIntersecting; }); io.observe(box);
    // r14 (E4): one frame, exported as K.drawFrame so the dev audit can draw in a background tab (no rAF there)
    // `force` (the audit's hand-driven frames) skips the on-screen gate: in a background tab K.frames stayed under 2 and
    // each audit waited out its 5 s
    function draw(force = false) {
      if ((!visible && !force) || !active) return;
      if (K.sway && !drag) cam.yaw = Math.sin(performance.now() / 5200) * 0.32;
      // task rings keep their overview size on screen in a close-up, where one sized for the overview covered the parts
      // (RAST step 2's runners at zoom 1.8, v117); never larger than placed, never under 0.3 of it
      const ringScale = stepZoom ? Math.min(1, Math.max(0.3, stepZoom / (cam.zoom * userView.zoom))) : 1;
      pool.forEach((p) => p.holder.scale.setScalar(ringScale));
      syncHoles(); updateShade(); placeCamera(); renderer.render(scene, camera); updateLabels(); K.frames++; // dev: the audit waits for a drawn frame (r13, A4)
    }
    K.drawFrame = () => draw(true);
    (function frame() { requestAnimationFrame(frame); draw(); })();
  }

  // =====================================================================
  // Product builds. Each returns: root, spot (room position), view (local scale), mat (finish material),
  // reset(), final(), pieces(), decor[], center, explode, closeShot, badgeAt, steps[]
  // =====================================================================
  function buildLack(K) {
    const { THREE, M, PI } = K;
    const mat = K.woodMat(PRODUCTS.lack.finishes[0]);
    const TOP = 55, SLAB = 5, LEG = 5, LEG_H = 40;
    const C = [[-25, -25], [25, -25], [-25, 25], [25, 25]];
    const root = new THREE.Group(), table = new THREE.Group(); root.add(table);
    const top = K.block(TOP, SLAB, TOP, mat); table.add(top);
    // the legs and double screws are threaded on by hand (manual 3–4, K.handTurn): each starts HALF up, the screw's
    // lower tip at the top's hole. addHoles drills the holes for the placed screws (top and leg ends, v123)
    // r9 merge: K.dowel is 115980 as p1 draws it (6.3 cm tip to tip, crests every 2.9 mm), so each half is HALF long
    const DOWEL = K.dowel(), HALF = DOWEL.userData.len / 2;
    const legs = C.map(([x, z]) => K.placedFitting(K.block(LEG, LEG_H, LEG, mat), table, [x, SLAB, z], [0, 0, 0], [0, HALF, 0]));
    const screws = C.map(([x, z], i) => K.placedFitting(i ? K.dowel() : DOWEL, table, [x, SLAB, z], [0, 0, 0], [0, HALF, 0]));
    const books = new THREE.Group();
    [[M.book1, 0, 0.1], [M.book2, 4, -0.15], [M.book3, 8, 0.05]].forEach(([m, y, r]) => { const b = K.block(24, 4, 17, m); b.position.y = y; b.rotation.y = r; books.add(b); });
    const vase = new THREE.Group();
    vase.add(K.withEdges(new THREE.CylinderGeometry(4, 5, 16, 20).translate(0, 8, 0), M.clayPot, 50));
    [[0, 26, 0], [-3, 22, 2], [3, 23, -2]].forEach(([x, y, z]) => { const l = K.plain(new THREE.IcosahedronGeometry(4, 0), M.leaf); l.position.set(x, y, z); l.scale.set(0.8, 1.5, 0.8); vase.add(l); });
    const decor = [books, vase]; decor.forEach((d) => table.add(d));
    // soft work surface: the manual's ✓ panel draws a rug (guided steps 2–4)
    const cardboard = K.block(80, 0.6, 80, M.book2); cardboard.position.y = -0.6; cardboard.visible = false; root.add(cardboard);
    const pts = C.map(([x, z]) => [x, SLAB, z]);
    // round 8: turns to thread one half in at the double screw's pitch, so the thread advances as it turns (r9: the
    // drawn 2.9 mm pitch over a 3.15 cm half, 11 turns; before, 7 turns over 2.7 cm and a 3.4 cm run)
    const THREAD_TURNS = Math.round(HALF / DOWEL.userData.pitch);
    const iScrew = (i) => { screws[i].visible = true; screws[i].position.set(C[i][0], SLAB, C[i][1]); screws[i].rotation.set(0, 0, 0); };
    const iLeg = (i) => { legs[i].visible = true; legs[i].position.set(C[i][0], SLAB, C[i][1]); legs[i].rotation.set(0, 0, 0); };
    // r13 (Yassir, 2026-11-06): parts waiting for a later step lie on the floor beside the top instead of hiding, the
    // legs side by side along z past its +x edge, the screws in a row along its +z edge; each is carried from there
    // when its turn comes. Root and table space match in steps 2-4 (the table group is not turned until step 5)
    const lie = (o, p) => { o.visible = true; o.position.set(...p); o.rotation.set(PI / 2, 0, 0); K.restOnFloor(o); return { p: o.position.toArray(), r: [PI / 2, 0, 0] }; };
    const LEGS_VIEW = [6, 6, 0], LEGS_ZOOM = 1.12; // steps 2 and 3: the rug and the legs waiting beside it
    const legFloor = (i) => lie(legs[i], [36 + i * 6.5, 0, -20]);
    const screwFloor = (i) => lie(screws[i], [-12 + i * 5, 0, 36]);

    function reset() {
      table.position.set(0, 0, 0); table.rotation.set(0, 0, 0); top.position.set(0, 0, 0); top.rotation.set(0, 0, 0);
      // home position too, not just hidden: a part left where step 1 or 4 put it reads as a reset leak (skill, v112)
      [...legs, ...screws].forEach((o, i) => { o.visible = false; o.position.set(C[i % 4][0], SLAB, C[i % 4][1]); o.rotation.set(0, 0, 0); o.scale.set(1, 1, 1); });
      cardboard.visible = false;
      decor.forEach((d) => { d.visible = false; d.scale.setScalar(1); });
      books.position.set(-10, 0, 6); books.rotation.set(PI, 0.2, 0);
      vase.position.set(14, 0, -12); vase.rotation.set(PI, 0, 0);
    }
    function final() {
      C.forEach((_, i) => { iScrew(i); iLeg(i); });
      table.rotation.x = PI; table.position.y = SLAB + LEG_H;
    }
    const steps = [
      () => {
        top.rotation.x = PI; top.position.set(-22, SLAB, -14);
        // r14: the legs and screws lie where steps 2-4 keep them waiting, so nothing jumps between steps 1 and 2 (the legs
        // stood on end here and fell flat in step 2)
        C.forEach((_, i) => { legFloor(i); screwFloor(i); });
        K.dropIn([top, ...legs, ...screws], { lift: 50, gap: 0.06 });
        K.setShadow(120, 90, 0, 4);
        K.setLabels([{ html: "1x", at: [-22, 14, -14] }, { html: "4x", at: [46, 9, -20] }, { html: "4x<small>115980</small>", at: [-4.5, 5, 36] }]);
        K.camTo([4, 12, 4], 0.92); // r16 merge (audit: cut by the frame edge): at [0, 12, 4] and 1.0 the legs ran off a 390 px phone's right edge
      },
      ({ lang }) => {
        const t = K.tl({ repeat: -1, repeatDelay: 1.8, delay: 0.5 });
        // turned over on the floor, not flipped in the air. Round 7: it starts where step 1 laid it, face up, and slides
        // onto the rug as it turns (it jumped to the centre, and showed holes up for the 0.5 s start delay)
        top.rotation.set(PI, 0, 0); top.position.set(-22, SLAB, -14);
        t.set(top.rotation, { x: PI }).set(top.position, { x: -22, y: SLAB, z: -14 });
        const end = K.turnOver(t, top, [PI, 0, 0], [0, 0, 0], { at: 0.3, duration: 1.3, end: [0, 0] });
        C.forEach((_, i) => { legFloor(i); screwFloor(i); }); // waiting for steps 3 and 4, beside the rug's work
        K.setShadow(80, 80);
        // round 7 review: the tick only once the holes are up
        K.setLabels([{ html: ({ ar: "✓ التقوب لفوق", fr: "✓ Trous vers le haut", en: "✓ Holes facing up" })[lang], cls: "ok", at: [38, 2, 40], dir: UI[lang].dir, after: [t, end] }]);
        // r17 merge (audit: waiting parts cut by the step view): 6 cm toward the legs and 1.12, not [0, 6, 0] at 1.25,
        // which cut the outer leg waiting past the +x edge. Nearer, the legs swung through the top on their carry
        K.camTo(LEGS_VIEW, LEGS_ZOOM);
      },
      ({ st }) => {
        const done = st.tasks[2];
        const a = nextIndex(done);
        C.forEach((_, i) => { legFloor(i); if (done[i]) iScrew(i); else if (i !== a) screwFloor(i); });
        K.tasks(pts, done, a, 7); K.setShadow(80, 80);
        if (a >= 0) {
          const [x, z] = C[a], s = screws[a]; iScrew(a);
          const t = K.tl({ repeat: -1, repeatDelay: 0.6, delay: 0.6 });
          K.handTurn(t, [s], { at: 1.1, turns: THREAD_TURNS }); // manual 3: screwed in by hand
          // r13: picked up from the row on the floor and stood on its hole (handTurn reads the upright pose first)
          const from = screwFloor(a); s.position.set(x, SLAB + HALF, z); s.rotation.set(0, 0, 0);
          K.carry(t, s, from, { at: 0.1, duration: 0.9, lift: 12 }); s.visible = true; t.set(s, { visible: true }, 0);
          K.spinArrow([x, SLAB + 9, z], 1, { after: [t, 1.0] }); // r13: once it stands on its hole
          // 1.5 cropped the top's far corner 4 % (phone pass). r17 merge (audit: waiting parts cut by the step view): the
          // step 2 view, not a corner close-up at [x, z] * 0.6 and 1.42, which cut the legs waiting past the +x edge
          K.camTo(LEGS_VIEW, LEGS_ZOOM);
        } else K.camTo(LEGS_VIEW, LEGS_ZOOM);
      },
      ({ st }) => {
        C.forEach((_, i) => iScrew(i));
        const done = st.tasks[3];
        const a = nextIndex(done);
        C.forEach((_, i) => { if (done[i]) iLeg(i); else if (i !== a) legFloor(i); });
        K.tasks(pts, done, a, 7); K.setShadow(85, 85);
        if (a >= 0) {
          const [x, z] = C[a], l = legs[a]; iLeg(a);
          const t = K.tl({ repeat: -1, repeatDelay: 0.7, delay: 0.5 });
          // manual 4: the leg is lowered onto its screw, then turned on by hand
          K.handTurn(t, [l], { at: 1.9, turns: THREAD_TURNS, grip: "near" });
          // r13: picked up from the floor beside the top, stood over its screw, then lowered onto it
          const from = legFloor(a); l.position.set(x, SLAB + 22, z); l.rotation.set(0, 0, 0);
          K.carry(t, l, from, { at: 0.1, duration: 1.1, lift: 10 }); l.visible = true; t.set(l, { visible: true }, 0);
          t.to(l.position, { y: SLAB + HALF, duration: 0.6, ease: "power3.out" }, 1.25);
          K.spinArrow([x, SLAB + 24, z], 1.7, { after: [t, 1.85] }); // r13: once it sits on its screw
        }
        K.camTo([0, 22, 0], 1.0);
      },
      () => {
        C.forEach((_, i) => { iScrew(i); iLeg(i); });
        const t = K.tl({ delay: 0.4 });
        K.turnOver(t, table, [0, 0, 0], [PI, 0, 0], { at: 0, duration: 1.6, end: [0, 0] });
        K.setShadow(90, 90);
        K.camTo([0, 24, 0], 1.0);
      },
    ];
    return {
      root, spot: [0, 0.8, 18], view: 120, mat, reset, final, steps, decor, workSurface: (i) => { cardboard.visible = i >= 1 && i <= 3; },
      // the manual's order: the top, its double screws, then the legs. Upright in the demo, so the screws and legs come in
      // level from their corners under the top (round 7: from above, each leg cut through the top's corner)
      pieces: () => [top, ...screws.map((s, i) => [s, [C[i][0], 0, C[i][1]]]), ...legs], center: [0, 22, 0], explode: 40,
      boxParts: [[top], legs, screws],
      closeShot: [0, 24, 0, 1.0], badgeAt: [0, 70, 0], demoShadow: null,
    };
  }

  function buildBekvam(K) {
    const { THREE, M, PI } = K;
    const mat = K.woodMat(PRODUCTS.bekvam.finishes[0]);
    // Local origin: on the wall face (z = 0) at worktop height (y = 0). The worktop extends towards +z.
    const W = 40, D = 10, H = 9, T = 1.6, SX = W / 2 - T / 2, BENCH_Z = 32, HANG_Y = 40, SLOT_Y = 6.2;
    const root = new THREE.Group();
    const marks = [-1, 1].map((s) => {
      const g = K.pencilMark(1.8);
      g.position.set(s * SX, HANG_Y + SLOT_Y, 0.05); root.add(g); return g;
    });
    // the wall contact points: each side's keyhole slot, with the rack hung (no wall drawn: object only, Yassir 2026-11-05)
    const WALL_PTS = [-1, 1].map((s) => [s * SX, HANG_Y + SLOT_Y, 0]);
    // manual 4: the head stays about 5 mm proud of the wall, so the slot can drop over it
    // r9 review: sized to the hanger's keyhole (head through the 0.66 cm round part, shank up the 0.3 cm slot). The manual
    // draws the wall screw dotted and gives no size, so this is our estimate, not a drawn size
    const wallScrews = WALL_PTS.map(([x, y]) => { const sc = K.screw(3.6, 0.12, "cross", { head: "pan", headR: 0.3 }); sc.userData.wall = true; /* goes into the wall: no hole in the product */ sc.rotation.x = PI / 2; sc.position.set(x, y, 0.95); sc.userData.home = [x, y, 0.95]; sc.userData.out = [0, 0, 5]; root.add(sc); return sc; });
    const rack = new THREE.Group(); root.add(rack);
    const base = K.block(W, T, D, mat); rack.add(base);
    const panels = [-1, 1].map((s) => {
      const p = K.block(T, H - T, D, mat); p.position.set(s * SX, T, 0); rack.add(p);
      // round 9, manual p5 (step 1) and p6: the hanger is a metal plate set in each side's back edge, an oblong with a
      // small round hole at each end and the keyhole between them, its wide part low and the narrow slot rising to where
      // the wall screw's head catches (SLOT_Y). Sizes read off the p5 drawing against the 1.6 cm edge. Before: a plain slot
      const plate = new THREE.Group(); plate.rotation.y = PI; plate.position.set(0, SLOT_Y - T - 1.1, -D / 2 - 0.03); p.add(plate);
      const plateShape = new THREE.Shape(); plateShape.absarc(0, 1.5, 0.55, 0, PI, false); plateShape.absarc(0, -1.5, 0.55, PI, PI * 2, false);
      plate.add(K.plain(new THREE.ShapeGeometry(plateShape, 10), M.metal));
      // the keyhole: the head goes in the round part, the shank rides up the slot; the slot's top end is at SLOT_Y
      const wide = K.plain(new THREE.CircleGeometry(0.33, 18), M.hole); wide.position.set(0, -0.25, 0.01); plate.add(wide);
      const slot = K.plain(new THREE.PlaneGeometry(0.3, 1.4), M.hole); slot.position.set(0, 0.4, 0.01); plate.add(slot);
      [-1.7, 1.7].forEach((y) => { const d = K.plain(new THREE.CircleGeometry(0.15, 12), M.hole); d.position.set(0, y, 0.01); plate.add(d); });
      // manual 1: the rail's hole in the inner face, sized for the rail's stepped-down end; the rail covers it once fitted
      const bore = K.plain(new THREE.CircleGeometry(0.4, 20), M.hole); bore.userData.mark = true; bore.rotation.y = -s * PI / 2; bore.position.set(-s * (T / 2 + 0.02), H - 1.9 - T, D / 2 - 2.2); p.add(bore);
      return p;
    });
    // manual 1 (p5): each end of the rail steps down to a narrower spigot that goes into the side's hole (round 9: it was
    // one plain cylinder). Spigot about 0.6 of the rail's width and 0.6 cm long, read off the drawing
    const rail = new THREE.Group();
    rail.add(K.withEdges(new THREE.CylinderGeometry(0.6, 0.6, W - T * 2, 24), mat, 50));
    [-1, 1].forEach((e) => { const sp = K.withEdges(new THREE.CylinderGeometry(0.36, 0.36, 0.6, 16), mat, 50); sp.position.y = e * ((W - T * 2) / 2 + 0.3); rail.add(sp); });
    rail.rotation.z = PI / 2; rail.position.set(0, H - 1.9, D / 2 - 2.2); rack.add(rail);
    const SP = [[-SX, -2.6], [SX, -2.6], [-SX, 2.6], [SX, 2.6]];
    // round 9, parts page p5 (1:1): 100224 is 42 mm overall with a 7.4 mm countersunk hex-socket head. K.screw(3.8)
    // is 4.2 cm head to tip. r9 merge, the p5 drawing: a smooth upper shank, the thread on the lower 27 of the 39 mm under
    // the head (0.7), its core 3.2 mm (r 0.16); the head is set by headR, no longer by the shank
    const screws = SP.map(() => { const s = K.screw(3.8, 0.16, "hex", { headR: 0.37, thread: 0.7, drawn: { headD: 0.74, src: "p5" } }); rack.add(s); return s; });
    // key 100006 (r9 merge): KNARREVIK's p6 draws it upright, the long arm 4.8 cm and the short 1.9, 3 mm across flats
    // (hex radius 0.3 / √3). This p5 and GLADOM's p4 draw the same key lying at a slant, about 0.85 of that (4.0 and 1.3).
    // One part, one size: the KNARREVIK reading, here and in driverFor (keySize)
    const KEY = [4.8, 1.9, 0.17];
    const key = K.allenKey(1, M.charcoal, false, { size: KEY });
    const jars = [[-13, M.lidRed], [-4.4, M.lidOchre], [4.4, M.lidGreen], [13, M.lidCream]].map(([x, lid]) => {
      const g = new THREE.Group();
      g.add(K.withEdges(new THREE.CylinderGeometry(1.9, 1.9, 5.6, 28).translate(0, 2.8, 0), M.glass, 50));
      g.add(K.withEdges(new THREE.CylinderGeometry(2, 2, 1.2, 28).translate(0, 6.2, 0), lid, 50));
      g.position.set(x, T, -0.6); rack.add(g); return g;
    });
    // round 9: manual 1 and 2 (p5, p6) are drawn from behind, the keyhole edges towards the reader. r10: from behind-right
    // as the manual stands, the near side panel on the left and the rail rising to the right (from behind-left, yaw PI,
    // was its mirror image). The parts layout (step 1) looks from the same side, so the view no longer swings 180°
    // between steps 1 and 2
    const BEHIND = 1.9;
    const all = [rack, base, ...panels, rail, ...screws, ...jars, ...marks, ...wallScrews];
    const homes = new Map(all.map((o) => [o, { p: o.position.clone(), r: o.rotation.clone() }]));

    function reset() {
      all.forEach((o) => { const h = homes.get(o); o.position.copy(h.p); o.rotation.copy(h.r); o.scale.set(1, 1, 1); o.visible = true; });
      if (key.parent) key.parent.remove(key);
      [...marks, ...wallScrews, ...jars, ...screws].forEach((o) => (o.visible = false));
      rack.userData.aside = false;
      rack.position.set(0, 0, BENCH_Z);
    }
    const iScrew = (i) => { const s = screws[i]; s.visible = true; s.position.set(SP[i][0], 0, SP[i][1]); s.rotation.set(PI, 0, 0); };
    // r13 (Yassir, 2026-11-06): the bottom waits flat on the worktop in front of the upside-down frame (step 2) instead
    // of hiding, and is carried from there in step 3. Posed in root space, then handed back to the rack (attach keeps the
    // world pose), so call it with the rack posed as the step plays it. The screws stay hidden until their turn: a wall
    // product has no floor for the audit (spot y 90), so screw 1 waiting on the worktop while the bottom is laid reads
    // as a mid-air wait (A-spec in the r13 report)
    const lie = (o, p, r) => { o.visible = true; root.attach(o); o.position.set(...p); o.rotation.set(...r); K.restOnFloor(o); const from = { p: o.position.toArray(), r }; rack.attach(o); return from; };
    // turned as it goes on the upside-down frame (the face that ends down lies down), so the carry only lifts it across
    const baseFloor = () => lie(base, [3, 0, BENCH_Z - 15], [0, 0, PI]);
    function final() {
      SP.forEach((_, i) => iScrew(i));
      // no wall in the object-only view, so its screws would poke out of the back; the hanging step still shows them
      rack.position.set(0, HANG_Y, D / 2);
    }
    const steps = [
      () => {
        panels[0].position.set(-16, 0, 6); panels[0].rotation.set(0, 0, PI / 2);
        panels[1].position.set(-6, 0, 9); panels[1].rotation.set(0, 0, PI / 2);
        rail.position.set(4, 0.6, 16);
        // side by side (round 9: 2.2 apart along their own axis, the screws lay end to end in one line)
        screws.forEach((s, i) => { s.visible = true; s.rotation.set(0, 0, PI / 2); s.position.set(10, 0.5, 3.5 + i * 1.2); });
        rack.add(key); key.visible = true; key.position.set(16, 0.2, 10); key.rotation.set(PI / 2, 0, 0.3);
        K.restOnFloor(...panels, rail); // r13 (audit A2): the rail lay 0.8 cm over the worktop, touching nothing
        // r14: the bottom lies where step 2 keeps it waiting (holes up), so it no longer flips and shifts 6 cm between steps
        baseFloor();
        K.dropIn([base, ...panels, rail, ...screws, key], { lift: 26, gap: 0.06 });
        K.setShadow(60, 40, 0, BENCH_Z + 3, 0.3);
        // r15 (audit: the key's row now counts as a box group): the rail had no tag
        K.setLabels([{ html: "1x", at: [3, 4, BENCH_Z - 15] }, { html: "2x", at: [-11, 4, BENCH_Z + 9] }, { html: "1x", on: rail }, { html: "4x<small>100224</small>", at: [13, 4, BENCH_Z + 1] }, { html: "1x<small>100006</small>", at: [25, 1, BENCH_Z + 11] }]);
        K.camTo([0, 3, BENCH_Z + 3], 1.15, { yaw: BEHIND });
      },
      () => {
        // manual 1: sides and rail first, the sides already upside down (the bottom's screw holes up), so manual 2 lays
        // the bottom straight on; the bottom goes on in step 3 (round 4: they stood upright and step 3 jumped to upside down)
        rack.rotation.z = PI; rack.position.set(0, H, BENCH_Z);
        baseFloor(); // r13: waiting for step 3 on the worktop
        const t = K.tl({ repeat: -1, repeatDelay: 1.4, delay: 0.4 });
        panels[0].position.x = -SX - 9; panels[1].position.x = SX + 9; // round 7: also through the start delay
        t.set(panels[0].position, { x: -SX - 9 }).set(panels[1].position, { x: SX + 9 })
          .to(panels[0].position, { x: -SX, duration: 1.4, ease: "expo.inOut" }, 0.2)
          .to(panels[1].position, { x: SX, duration: 1.4, ease: "expo.inOut" }, 0.5); // manual 1 draws no turn on the rail (round 3)
        K.setShadow(60, 24, 0, BENCH_Z, 0.3);
        K.camTo([0, 5, BENCH_Z], 1.1, { yaw: BEHIND });
      },
      ({ st }) => {
        rack.rotation.z = PI; rack.position.set(0, H, BENCH_Z);
        const done = st.tasks[2];
        const a = nextIndex(done);
        // ticked out of order: while the bottom is still to come (task 1), later screws have nothing to sit in (v124)
        done.forEach((d, i) => d && a !== 0 && iScrew(i));
        const pts = SP.map(([x, z]) => [-x, H, BENCH_Z + z]);
        K.setShadow(56, 24, 0, BENCH_Z, 0.3);
        if (a >= 0) {
          K.tasks(pts, done, a, 2.6);
          const s = screws[a]; iScrew(a);
          s.userData.home = s.position.toArray(); s.userData.out = [0, -6, 0];
          const t = K.tl({ repeat: -1, repeatDelay: 0.6, delay: 0.5 });
          let at = 0.2;
          if (a === 0) { // manual 2: the bottom is laid on the upside-down frame first (rack-local -y is world up here)
            // r13: picked up from the worktop, held over the frame, then laid on (round 7: it sat on the frame through the
            // start delay, then jumped up)
            const from = baseFloor(); base.position.set(0, -10, 0); base.rotation.set(0, 0, 0);
            K.carry(t, base, from, { at: 0.1, duration: 1.0, lift: 4 });
            t.to(base.position, { y: 0, duration: 0.6, ease: "power2.out" }, 1.15);
            at = 1.8;
          }
          K.driveIn(t, [s], at, 2.0); // the shared key
          K.spinArrow([pts[a][0], H + 7.5, pts[a][2]], 0.55, { after: [t, at] }); // r13: once the screw comes in
          K.camTo([pts[a][0] * 0.6, H + 2, pts[a][2]], 1.15, { yaw: BEHIND });
        } else {
          const t = K.tl({ delay: 0.3 });
          const end = K.turnOver(t, rack, [0, 0, PI], [0, 0, 0], { at: 0, duration: 1.3, end: [0, BENCH_Z] });
          // round 7 review: the screw heads face the bench under the upright rack, so the done rings sit on the base's
          // top face right above them (inside the 1.6 cm base they were hidden), shown once it has turned
          K.tasks(SP.map(([x, z]) => [x, 1.7, BENCH_Z + z]), done, a, 2.6, { after: [t, end] });
          K.camTo([0, 5, BENCH_Z], 1.25, { yaw: BEHIND });
        }
      },
      ({ lang }) => {
        // manual 3: the rack held against the wall while the pencil marks the wall at the top of each side, behind it
        // (round 4: we marked the slot centres with the rack taken down). Held 3 cm under its hanging height, so the
        // marks land where the slots catch the screw heads in step 6 (K.wallFix)
        SP.forEach((_, i) => iScrew(i));
        const MARK_Y = HANG_Y - (H - SLOT_Y) - 0.2; // the top 0.2 under the marks
        const t = K.tl({ repeat: -1, repeatDelay: 1.2, delay: 0.3 });
        // round 7: it starts where step 3 left it, upright on the worktop, and is lifted to the wall (it jumped there)
        rack.position.set(0, 0, BENCH_Z); rack.rotation.z = 0;
        t.set(rack, { visible: true }, 0).set(rack.position, { x: 0, y: 0, z: BENCH_Z }, 0).set(rack.rotation, { z: 0 }, 0)
          .to(rack.position, { y: MARK_Y + 3, z: 16, duration: 1.1, ease: "power2.inOut" }, 0.1)
          .to(rack.position, { y: MARK_Y, z: D / 2, duration: 1, ease: "expo.out" }, 1.2);
        const marked = K.wallFix(t, WALL_PTS, { normal: [0, 0, 1], at: 2.4, drill: false, level: false });
        // taken down to show the marks; it hangs again in step 6. Hidden by design: manual 4 draws the wall with no rack,
        // and the worktop is out of the wall camera's frame (the carry-over audit flags its 4 bottom screws, round 5)
        t.to(rack.position, { z: 16, duration: 0.5, ease: "power2.in" }, marked + 0.3)
          .set(rack, { visible: false });
        rack.userData.aside = true;
        // manual 3 draws the pencil and the hand holding the rack, no level and no level line (round 5: an "↔ level"
        // label claimed one)
        K.setLabels([{ html: ({ ar: "علم فوق كل جنب", fr: "Repère en haut de chaque côté", en: "Mark at the top of each side" })[lang], at: [0, HANG_Y + SLOT_Y + 12, 0], dir: UI[lang].dir, after: [t, 2.2] }]);
        // the worktop and the wall in view while it is carried up, then in on the marks
        K.camTo([0, HANG_Y / 2 + 2, 18], 0.62);
        K.follow(t, 1.9, [0, HANG_Y + 2, 8], 1.0);
      },
      ({ lang }) => {
        // manual 4: drill at the marks, then the 2 wall screws in, heads left proud
        // aside: the carry-over audit skips parts set down on purpose (the rack is back on the wall in step 6)
        rack.visible = false; rack.userData.aside = true;
        marks.forEach((m) => (m.visible = true));
        const t = K.tl({ repeat: -1, repeatDelay: 1, delay: 0.3 }), at = 0.3;
        t.set(marks[0], { visible: true }, 0).set(marks[1], { visible: true }, 0);
        // `marks`: wallFix hides the kit's own pencil marks as it bores each hole over them
        const end = K.wallFix(t, WALL_PTS, { normal: [0, 0, 1], at, mark: false, marks });
        K.driveIn(t, wallScrews, end + 0.1, 0.9, "phillips");
        K.setLabels([{ html: ({ ar: "الفيسات ديال الحيط ما جاوش معاها", fr: "Vis murales non fournies", en: "Wall screws not included" })[lang], cls: "warn", at: [0, HANG_Y - 16, 6], dir: UI[lang].dir }]); // r14 (audit A4): below the drill's grip (on the phone's narrow stage the wide tag reached the drill)
        K.camTo([0, HANG_Y + 3, 8], 1.0);
      },
      ({ lang }) => {
        SP.forEach((_, i) => iScrew(i));
        wallScrews.forEach((s) => (s.visible = true));
        jars.forEach((j) => (j.visible = true));
        const t = K.tl({ repeat: -1, repeatDelay: 2, delay: 0.3 });
        // round 7: placed now too, or the rack stood on the worktop with its jars through the start delay
        // the jars wait out of sight until each is set in, rather than hovering over the rack as it is hung
        // r12: it goes onto the heads with each keyhole's round part centred on its head (SLOT_Y - KEY_DROP in the rack,
        // see the plate above), then drops down the slot. At 1.2 the 0.3 head met the 0.33 opening 0.15 off centre
        const KEY_DROP = 1.35;
        rack.position.set(0, HANG_Y + KEY_DROP, 18); jars.forEach((j) => { j.position.y = T + 30; j.visible = false; });
        t.set(rack.position, { x: 0, y: HANG_Y + KEY_DROP, z: 18 });
        jars.forEach((j) => t.set(j.position, { y: T + 30 }, 0).set(j, { visible: false }, 0));
        t.to(rack.position, { z: D / 2, duration: 1.2, ease: "expo.inOut" }, 0).to(rack.position, { y: HANG_Y, duration: 0.4, ease: "power2.in" }, 1.2);
        jars.forEach((j, i) => t.set(j, { visible: true }, 1.6 + i * 0.25).to(j.position, { y: T, duration: 0.7, ease: "power2.out" }, 1.6 + i * 0.25));
        K.setLabels([{ html: ({ ar: "✓ معلق", fr: "✓ Accrochée", en: "✓ Hung" })[lang], cls: "ok", at: [0, HANG_Y + H + 10, 4], dir: UI[lang].dir }]);
        K.camTo([0, HANG_Y + 4, 8], 1.1);
      },
    ];
    return {
      root, spot: [30, 90, -150], view: 64, mat, reset, final, steps, decor: jars, keepDecor: true, keySize: KEY,
      // the manual's order (1-2): a side, the rail slid in square along its axis, the other side onto its end, then the base and
      // its screws from below
      pieces: () => [panels[0], [rail, [1, 0, 0], 0], [panels[1], [1, 0, 0], 0], [base, [0, -1, 0]], ...screws.map((s) => [s, [0, -1, 0]])], center: [0, HANG_Y + 4, 5], explode: 18,
      boxParts: [panels, [base], [rail], screws, [key]], // the key is a tool: hidden in the demo (v124); r15: its row maps the step 1 model
      closeShot: [0, HANG_Y + 4, 6, 1.2], badgeAt: [0, HANG_Y + 22, 4], demoShadow: null,
    };
  }

  function buildMarius(K) {
    const { THREE, M, PI } = K;
    const mat = K.woodMat(PRODUCTS.marius.finishes[0]);
    // overall height 45 cm (product page; was 45.8)
    // r10: the hubs are pressed flat where the frames cross (manual 1, both side insets), HUB_T thick each, so the bolt
    // takes its drawn 30.6 mm (p2, 1:1): 27 mm under the head = 2 hubs + the 0.6 cm nut + 1 mm of thread. Frame B's
    // hub lies on frame A's, so B_Y = A_Y - HUB_T (they were round, 2.2 cm apart, and the bolt was 6 cm long).
    // SPC is the spacer under the tube at its saddle (p2, 1:1: 11.7 mm tall at the rim, the saddle about 5 mm deep).
    const SEAT_B = 42.8, SEAT_H = 2.2, A_Y = 40.6, HUB_T = 1.0, B_Y = A_Y - HUB_T, TR = 1.1, SPC = 0.66;
    const root = new THREE.Group(), stool = new THREE.Group(); root.add(stool);
    function frame(topY) {
      // round 8: 3 more points keep the top straight. Through only the 2 corners the spline bowed 1.3 cm up at the centre,
      // so the bolt's head sat buried in frame A and the nut hung 1.4 cm under frame B
      const pts = [[-19, 0], [-15.6, 28], [-13.2, topY - 3.6], [-10.5, topY], [-7, topY], [0, topY], [7, topY], [10.5, topY], [13.2, topY - 3.6], [15.6, 28], [19, 0]].map(([x, y]) => new THREE.Vector3(x, y, 0));
      const g = new THREE.Group();
      const tube = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 160, TR, 14), p = tube.attributes.position;
      // r10: the hub, pressed flat to HUB_T over the other frame's width (|x| < 1.8) and back to round by |x| = 3.6,
      // spreading sideways as it flattens (manual 1 insets draw it wider than the tube)
      for (let i = 0; i < p.count; i++) {
        const x = Math.abs(p.getX(i)), dy = p.getY(i) - topY; if (x > 3.6 || Math.abs(dy) > TR + 0.01) continue;
        const u = Math.min(1, (3.6 - x) / 1.8), w = u * u * (3 - 2 * u);
        p.setY(i, topY + dy * (1 - w * (1 - HUB_T / (2 * TR)))); p.setZ(i, p.getZ(i) * (1 + 0.45 * w));
      }
      tube.computeVertexNormals();
      g.add(K.plain(tube, mat));
      [-19, 19].forEach((x) => { const f = K.plain(new THREE.CylinderGeometry(TR * 1.1, TR * 1.1, 0.8, 14).translate(0, 0.4, 0), M.plastic); f.position.x = x; g.add(f); });
      return g;
    }
    const fA = frame(A_Y), fB = frame(B_Y); fB.rotation.y = PI / 2; stool.add(fA, fB);
    // round 8: the bolt's holes (manual 1 inset: a square hole on top of frame A for the square neck; it leaves frame B
    // underneath, where the nut covers it). addHoles drills the square one from the bolt's userData.bolt (r8); the exit
    // under frame B is a back face its ray can't hit, so that one stays a decal, covered by the nut
    const nutHole = K.plain(new THREE.CircleGeometry(0.48, 16), M.hole); nutHole.userData.mark = true;
    nutHole.rotation.x = PI / 2; nutHole.position.set(0, B_Y - HUB_T / 2 - 0.03, 0); fB.add(nutHole);
    const seat = K.withEdges(new THREE.CylinderGeometry(16, 16, SEAT_H, 48).translate(0, SEAT_H / 2, 0), mat, 40);
    seat.position.y = SEAT_B; stool.add(seat);
    // the cover draws 8 round holes on one ring and none in the centre (round 3: there were 7 in a loose pattern);
    // turned 22.5° so none sits over a seat screw
    const r0 = Array.from({ length: 8 }, (_, k) => { const a = PI / 8 + k * PI / 4; return [9.5 * Math.cos(a), 9.5 * Math.sin(a)]; });
    r0.forEach(([x, z]) => { const h = K.plain(new THREE.CircleGeometry(1.7, 24), M.hole); h.rotation.x = -PI / 2; h.position.set(x, SEAT_H + 0.03, z); seat.add(h); });
    // round 9, parts page p2 (1:1): 10004961 is a carriage bolt, a low 16 mm dome over a square neck, threaded about
    // 6 mm across (it was a 22 mm half sphere on a plain 8.4 mm shank). r10: 30.6 mm overall as drawn, a 3.6 mm dome,
    // the 4 mm neck and 23 mm of thread (it was 6.3 cm, for round hubs)
    const BOLT_UNDER = 0.4 + 2.3, bolt = new THREE.Group();
    bolt.add(K.withEdges(new THREE.SphereGeometry(0.8, 20, 8, 0, PI * 2, 0, PI / 2).scale(1, 0.45, 1), M.metal, 50));
    bolt.add(K.withEdges(new THREE.BoxGeometry(0.6, 0.4, 0.6).translate(0, -0.2, 0), M.metal, 50));
    bolt.add(K.withEdges(new THREE.CylinderGeometry(0.3, 0.3, 2.3, 10).translate(0, -0.4 - 1.15, 0), M.metal, 50));
    bolt.userData.screwLike = true; // a bolt through the hub: drawn, but not a K.screw
    // r8: addHoles drills its square neck hole on top of frame A (and frame B's top, hidden between the frames)
    bolt.userData.bolt = { len: BOLT_UNDER, r: 0.33, boreShape: "square" };
    stool.add(bolt);
    bolt.userData.home = [0, A_Y + HUB_T / 2, 0]; bolt.userData.rot = [0, 0, 0]; bolt.userData.out = [0, 10, 0]; // pushed down by hand (K.driveIn)
    // round 9, parts page p2 (1:1): 104875 is a flange nut, the hex about 10 mm across with an 11.5 mm flange on the face
    // that bears on frame B (it was a plain 17 mm hex)
    const nut = K.nut(0.5, 0.6); stool.add(nut);
    nut.add(K.withEdges(new THREE.CylinderGeometry(0.58, 0.58, 0.12, 20).translate(0, -0.08, 0), M.steel, 40)); // 0.02 under the hex top: coplanar faces z-fight
    // round 8: threaded on by hand from the bolt's tip (K.handTurn), then the spanner's 4 strokes (0.57 of a turn) take it
    // the last NUT_LAST cm. One pitch for both, NUT_PITCH cm a turn: before, 3 turns ran it 6 cm up from mid-air and the
    // spanner's half turn 2 cm, a coarse thread no bolt has
    const NUT_PITCH = 0.19, NUT_LAST = +(NUT_PITCH * (4 * 0.9) / (2 * PI)).toFixed(2), NUT_RUN = B_Y - HUB_T / 2 - NUT_LAST - (A_Y + HUB_T / 2 - BOLT_UNDER);
    nut.userData.home = [0, B_Y - HUB_T / 2 - NUT_LAST, 0]; nut.userData.rot = [0, 0, 0]; nut.userData.out = [0, -NUT_RUN, 0];
    // round 9, parts page p2 (1:1): spanner 108184 is 5.3 cm long (it was 12 cm), its ring 1.6 cm across outside and the
    // handle about 0.5 wide. r9 merge (K.spanner tube / width): ring radius 0.69 with a 0.11 tube, 1.6 across outside and
    // 1.16 inside, clear of the nut's 11.5 mm flange; the handle runs from 0.9 r to 5.3 - 0.8 cm overall
    const SPAN_R = 0.69, SPAN_T = 0.11;
    const wrench = K.spanner(SPAN_R, 5.3 - (SPAN_R + SPAN_T) - 0.9 * SPAN_R, { tube: SPAN_T, width: 0.5 }); nut.add(wrench);
    const SP = [[10, 0, A_Y], [-10, 0, A_Y], [0, 10, B_Y], [0, -10, B_Y]];           // order 1–4 crosswise like the manual
    // manual 2 inset: screw, then the spacer (10123077) saddled on the tube, then the tube, then the seat. The seat's posts
    // fill the tube-to-seat gap (round 4: the spacer sat in that gap and the frame B screws stopped 2 cm short of the seat).
    // r10: each post ends in a boss down into the tube through its top hole, where the 19 mm screw (p2, 1:1) bites: the
    // screw reaches only 1.3 cm past the spacer's saddle, so it can't cross the 2.2 cm tube to the seat itself.
    // The boss is inferred: the manual never shows the seat's underside. r10 review: it ended 0.35 under the tube's centre
    // and the screw tip (0.16 over the centre) bit about 5 mm; it now reaches 0.9 under the centre, just clear of the
    // tube's lower wall, so the screw takes about 1 cm of it
    SP.forEach(([x, z, y]) => {
      const g = SEAT_B - (y + TR), d = SEAT_B - (y - 0.9);
      const b = K.plain(new THREE.CylinderGeometry(0.9, 1.0, g, 14).translate(0, -g / 2, 0), mat); b.position.set(x, 0, z); seat.add(b);
      const boss = K.plain(new THREE.CylinderGeometry(0.42, 0.42, d - g, 12).translate(0, -(g + d) / 2, 0), mat); boss.position.set(x, 0, z); seat.add(boss);
    });
    // manual p2 parts list and the step 2 inset: the spacer has a saddle notch across one end, and that end sits on the
    // tube (round 5: it was a plain cylinder, so the copy's "notch" had nothing to point at). The notch takes the tube's
    // lower half, so its top is at the tube's centre; pushed on by hand along the screw axis.
    function notchedSpacer(r, h, alongZ) {
      // polar grid for the notched top (y = h minus the tube's depth across it), a wall, a flat bottom; tube along x
      const RINGS = 6, SEG = 28, pos = [], depth = (c) => Math.sqrt(Math.max(0, TR * TR - c * c));
      const top = (k, j) => { const rr = (r * k) / RINGS, a = (j / SEG) * PI * 2, x = rr * Math.cos(a), z = rr * Math.sin(a); return [x, h - depth(z), z]; };
      const tri = (a, b, c) => pos.push(...a, ...b, ...c);
      for (let j = 0; j < SEG; j++) {
        for (let k = 0; k < RINGS; k++) {
          const a = top(k, j), b = top(k + 1, j), c = top(k + 1, j + 1), d = top(k, j + 1);
          tri(a, c, b); if (k) tri(a, d, c);
        }
        const t0 = top(RINGS, j), t1 = top(RINGS, j + 1), b0 = [t0[0], 0, t0[2]], b1 = [t1[0], 0, t1[2]];
        tri(b0, t0, t1); tri(b0, t1, b1); tri([0, 0, 0], b0, b1);
      }
      const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
      if (alongZ) g.rotateY(PI / 2); // frame B's tube runs along z
      g.computeVertexNormals(); return g;
    }
    // round 9, parts page p2 (1:1): the spacer is 18.5 mm across (it was 27 mm); r 0.93 on the 1.1 tube gives a 1.31 cm
    // rim. r10: TR + SPC tall (1.76 cm), so the rim is 1.17 cm and the saddle 0.5 cm deep, as drawn on p2 (was 1.9)
    const spacers = SP.map(([x, z, y], i) => { const h = TR + SPC; const s = K.withEdges(notchedSpacer(0.93, h, i >= 2), M.plastic, 40); return K.placedFitting(s, stool, [x, y - h, z], [0, 0, 0], [0, -6, 0]); });
    // one length for all 4 (109566): through the spacer and tube into the seat (frame A) or the seat's post (frame B)
    // round 9, parts page p2 (1:1): 109566 has a pan head 8.8 mm across (it had a countersunk cone). r10: its shank is
    // 19 mm as drawn (len + 0.4 under a pan head; it was 5.6 cm), the head 3.5 mm tall
    const screws = SP.map(() => { const s = K.screw(1.52, 0.2, "cross", { head: "pan", headR: 0.44, headH: 0.35, drawn: { headD: 0.88, len: 1.92, src: "p2" } }); stool.add(s); return s; });
    const headY = (y) => y - TR - SPC; // the pan head stands on the spacer's face
    const FLIP_Y = SEAT_B + SEAT_H;
    // the seat's step 1 spot, holes up; step 2 carries it from here. r13: 20 cm further back than before, clear of where
    // frame A's foot stands in step 2 (the seat lay over it and rose out of it)
    const SEAT_LAID = [-24, 0, -30];
    /**
     * Round 7: manual 2 draws the frames upside down on the seat, which lies face down; step 2 ends with them standing.
     * The frames go over, lifted clear of the seat mid-way, and land on its posts while the seat stays on the floor
     * (K.turnOver `hold`). Ends exactly in step 3's pose (stool upside down at FLIP_Y). Returns the end.
     */
    function turnOnSeat(t, at, duration = 1.6) {
      stool.rotation.set(0, 0, 0); stool.position.set(0, 0, 0);
      // turnOver measures the end pose now: the screws K.driveIn shows after the turn must not count in it
      const shown = screws.map((s) => s.visible); screws.forEach((s) => (s.visible = false));
      const end = K.turnOver(t, stool, [0, 0, 0], [PI, 0, 0], { at, duration, end: [0, 0], hold: [seat], lift: 9 });
      screws.forEach((s, i) => (s.visible = shown[i]));
      return end;
    }

    function reset() {
      stool.position.set(0, 0, 0); stool.rotation.set(0, 0, 0);
      fA.position.set(0, 0, 0); fA.rotation.set(0, 0, 0); fB.position.set(0, 0, 0); fB.rotation.set(0, PI / 2, 0);
      seat.position.set(0, SEAT_B, 0); seat.rotation.set(0, 0, 0); seat.visible = true;
      bolt.position.set(0, A_Y + HUB_T / 2, 0); bolt.rotation.set(0, 0, 0); bolt.visible = true;
      nut.position.set(0, B_Y - HUB_T / 2, 0); nut.rotation.set(0, 0, 0); nut.visible = true;
      wrench.visible = false; wrench.rotation.set(0, 0, 0); wrench.position.set(0, -0.3, 0); // step 1 lays it beside the nut; the ring at the nut's mid-height (round 8; r9: the nut is 0.6 tall)
      spacers.forEach((s, i) => { s.visible = true; s.scale.set(1, 1, 1); s.position.fromArray(s.userData.home); s.rotation.set(0, 0, 0); }); // step 1 lays them on the floor
      screws.forEach((s, i) => { s.visible = false; s.position.set(SP[i][0], SEAT_B, SP[i][1]); s.rotation.set(0, 0, 0); });
    }
    // Screws come from under the tube up into the seat: head on the spacer, shank up (+y).
    const iScrew = (i) => { const s = screws[i]; s.visible = true; s.position.set(SP[i][0], headY(SP[i][2]), SP[i][1]); s.rotation.set(PI, 0, 0); };
    function final() { screws.forEach((_, i) => iScrew(i)); }
    const steps = [
      () => {
        seat.position.set(...SEAT_LAID); fA.position.set(16, 0, -8); fA.rotation.set(-PI / 2, 0, 0); fB.position.set(20, 0, 34); fB.rotation.set(-PI / 2, 0, 0); // r11: flat like frame A, in front of it (Ry after Rx stood it on edge)
        bolt.position.set(-30, 1.2, 22); bolt.rotation.set(0, 0, PI / 2); nut.position.set(-35, 0.8, 26);
        spacers.forEach((s, i) => { s.position.set(-16 + i * 3.5, 0, 26); });
        K.holesUp(spacers); // r10: the bore side up, as the parts page draws them (2 lay bore down)
        // side by side across the floor: each lies along x and the row steps 1.6 along z, across them
        screws.forEach((s, i) => { s.visible = true; s.position.set(-3, 0.5, 23.5 + i * 1.6); s.rotation.set(0, 0, PI / 2); });
        wrench.visible = true; wrench.position.set(5, 0, 9); wrench.rotation.set(0, PI / 2, 0); // round 6: manual p2 draws the spanner (108184) with the parts
        K.restOnFloor(seat, fA, fB, bolt, nut, wrench, ...spacers); // splayed legs lying flat reach below their origin
        K.dropIn([seat, fA, fB, bolt, nut, ...spacers, ...screws], { lift: 40, gap: 0.05 });
        K.setShadow(110, 90, 0, 6);
        // r10 review: each label on its parts (they named spots the screws, nut and spanner had left). The spanner rides on
        // the nut (nut.add(wrench)), so its (5, 0, 9) is nut-local: it lies at about (-28, 0, 35) here. "2x" on frame A's hub
        K.setLabels([{ html: "1x", at: [SEAT_LAID[0], 6, SEAT_LAID[2]] }, { html: "2x", at: [16, 4, -47] }, { html: "4x<small>109566</small>", at: [-1, 0.5, 26], side: "right" }, { html: "4x<small>10123077</small>", at: [-10.8, 1, 26], side: "above" }, { html: "1x<small>10004961</small>", at: [-30, 1.5, 22], side: "above" }, { html: "1x<small>104875</small>", at: [-35.5, 0.8, 26], side: "left" }, { html: "1x<small>108184</small>", on: wrench, side: "below" }]); // r16 (audit: tags over their parts): each hardware tag beside its part, not centred on it
        K.camTo([-2, 6, 6], 0.95);
      },
      ({ lang }) => {
        // r13 (Yassir, 2026-11-06): the seat waits face down on the floor between the legs, where step 3's frames go over
        // onto it (its held pose there), rather than hiding. The spacers and screws stay hidden: they ride the stool group
        // that step 3 turns over, so laying them on the floor would need a re-parent around the turn
        // r13: carried there from its step 1 spot (holes up beside the frames) at the start of each loop, turned face down
        // on the way, high enough (the seat is 32 across) that its rim clears the floor and frame A's legs
        // Its path: up and over (turned face down) in front of frame A, down to the floor, then in along z between frame A's
        // feet (38 apart, the seat 32 across), under frame B's feet waiting 10 cm up
        seat.rotation.set(0, 0, 0); seat.position.set(...SEAT_LAID); K.restOnFloor(seat); const seatFrom = { p: seat.position.toArray(), r: [0, 0, 0] };
        seat.rotation.set(PI, 0, 0); seat.position.set(0, SEAT_H, 0); spacers.forEach((s) => (s.visible = false));
        const t = K.tl({ repeat: -1, repeatDelay: 1.4, delay: 0.3 });
        const C = K.carryPath(t, seat, [seatFrom, { p: [SEAT_LAID[0], 20, SEAT_LAID[2]] }, { p: [0, 22, -32], r: [PI, 0, 0] }, { p: [0, SEAT_H + 0.3, -32] }], { at: 0.02, durations: [0.4, 0.7, 0.4, 0.8], ease: "power1.inOut" }) + 0.1; // the frames' work starts once it lies there
        fB.rotation.y = PI / 2 + 0.9; fB.position.set(6, 10, 0); // round 7: it sat home through the start delay, then jumped up
        t.set(fB.rotation, { y: PI / 2 + 0.9 }, 0).set(fB.position, { y: 10, x: 6 }, 0) /* lowered over frame A: from below it rose through the floor */.set(nut.rotation, { y: 0 }, 0).set(wrench, { visible: false }, 0)
          .to(fB.position, { y: 0, x: 0, duration: 1.1, ease: "expo.out" }, C)
          .to(fB.rotation, { y: PI / 2, duration: 1.1, ease: "expo.out" }, "<");
        // manual 1: the bolt pushed down through both hubs, the nut threaded on by hand under them, then the spanner
        K.driveIn(t, [bolt], C + 1.2, 0.4, null);
        // r17: the seated head is held a moment from above with its tag before the camera goes under (the tag came up 0.25 s
        // before the glide, over the hub, and then named a neck the view from below can't show)
        const HOLD = 1.4;
        const threaded = K.handTurn(t, [nut], { at: C + 2.0 + HOLD, turns: Math.round(NUT_RUN / NUT_PITCH) });
        t.set(wrench, { visible: true }, threaded);
        // manual 1: the spanner (108184) turns the nut on, not fully tight (manual 3 tightens it). It rides on the nut
        // +y is clockwise seen from below, the side the nut goes on, the same way K.handTurn spins it (round 3: it turned
        // the loosening way)
        // absolute targets: each stroke turns 0.9 rad and threads it NUT_LAST / 4 cm on, home at the last
        for (let k = 1; k <= 4; k++) t.to(nut.rotation, { y: 0.9 * k, duration: 0.45, ease: "power2.out" }).to(nut.position, { y: B_Y - HUB_T / 2 - NUT_LAST * (1 - k / 4), duration: 0.45, ease: "power2.out" }, "<").to({}, { duration: 0.15 });
        t.set(wrench, { visible: false }, "+=0.3");
        // r16: from the overview (above) the hubs hid the nut, the hand and the spanner. Manual 1's lower inset draws them
        // from below, so the camera goes down under the hubs once the bolt is in, and back up as each loop starts
        K.follow(t, C + 1.95 + HOLD, [0, B_Y - 1.5, 0], 3.2, { up: -0.7 });
        K.follow(t, 0.62, [0, 34, 0], 1.25);
        // no spinArrow: seen from above it would have to turn anticlockwise (`cw: false`), and the view here is from the side
        K.setShadow(70, 70);
        // shown once the bolt is home, so it doesn't cover the push; r14 (audit A4): beside the hub, off the hand's path.
        // r17: its edge beside the hub (centred 6 cm off, it lay over the bolt head), hidden as the camera goes under; up once the
        // pressing hand has left (on a phone it crossed the hand)
        K.setLabels([{ html: ({ ar: "الراس المربع فالثقبة المربعة", fr: "Tête carrée dans le trou carré", en: "Square neck in the square hole" })[lang], at: [-2, A_Y + 1, 0], side: "left", dir: UI[lang].dir, after: [t, C + 2.3], away: [t, C + 1.95 + HOLD] }]);
        K.camTo([0, 34, 0], 1.25);
      },
      ({ st }) => {
        stool.rotation.x = PI; stool.position.y = FLIP_Y;
        const done = st.tasks[2];
        const a = nextIndex(done);
        // ticked out of order: while task 1 (the frames going over) is open, later screws and spacers have no seat yet
        done.forEach((d, i) => d && a !== 0 && iScrew(i));
        const pts = SP.map(([x, z, y]) => [x, FLIP_Y - (y - TR - SPC), -z]); // the spacer's face
        K.setShadow(48, 48);
        // manual 2: each spacer (10123077) goes under its tube with its screw; the later ones are still in the box
        spacers.forEach((sp, i) => (sp.visible = !!done[i] && a !== 0));
        if (a >= 0) {
          const s = screws[a]; iScrew(a);
          s.userData.home = s.position.toArray(); s.userData.out = [0, -6, 0];
          const t = K.tl({ repeat: -1, repeatDelay: 0.6, delay: 0.5 });
          // the first screw opens on the frames going over onto the seat (round 7: they jumped from standing in step 2)
          const at = a === 0 ? turnOnSeat(t, 0) + 0.2 : 0;
          const after = a === 0 ? { after: [t, at] } : {};
          K.tasks(pts, done, a, 3.4, after);
          K.driveIn(t, [spacers[a]], at + 0.1, 0.4, null); // pushed onto the tube by hand
          K.driveIn(t, [s], at + 1.0, 2.0, "phillips"); // the step's screwdriver
          K.spinArrow([pts[a][0], pts[a][1] + 16, pts[a][2]], 0.7, after); // not in mid-air while the frames turn
          const close = [pts[a][0] * 0.5, pts[a][1] + 2, pts[a][2] * 0.5];
          if (a === 0) { K.camTo([0, 24, 0], 1.0); K.follow(t, at, close, 1.7); } else K.camTo(close, 1.7);
          // r14 (audit A4): beside each spacer at its height, sideways on screen (the hand and screwdriver come in along the
          // screw). Frame A's spacers (x = ±10) take theirs outward along x; frame B's (x = 0) lie on the line of view, where
          // an outward label sat behind them, so theirs go a fixed distance to the side
          const LABEL_OUT = 1.5, LABEL_SIDE_X = -5;
          K.setLabels(SP.map(([x, z, y], i) => ({ html: String(i + 1), at: x ? [x * LABEL_OUT, y, z] : [LABEL_SIDE_X, y, z], parent: stool, ...after })));
        } else { K.tasks(pts, done, a, 3.4); K.camTo([0, 20, 0], 1.2); }
      },
      () => {
        final(); stool.rotation.x = PI; stool.position.y = FLIP_Y;
        wrench.visible = true;
        const t = K.tl({ repeat: -1, repeatDelay: 0.2, delay: 0.4 });
        // r8: each 0.9 rad stroke stays in the gap between 2 of frame B's spacers (10 cm out, 90° apart): the spanner is
        // put back on the nut 0.9 rad back between strokes. Turning on round with the nut, its handle swept through them
        const r0 = nut.rotation.y, GRIP = PI / 4 - 0.45; // the stroke's start, centred in the gap (animation constant)
        wrench.rotation.y = GRIP;
        for (let k = 0; k < 4; k++) t.set(wrench.rotation, { y: GRIP - 0.9 * k }).to(nut.rotation, { y: r0 + 0.9 * (k + 1), duration: 0.45, ease: "power2.out" }) /* the spanner rides on the nut */.to({}, { duration: 0.15 });
        K.spinArrow([0, FLIP_Y - (B_Y - HUB_T / 2) + 4, 0], 0.8);
        K.setShadow(48, 48);
        K.setLabels([{ html: "1x<small>108184</small>", at: [-5, B_Y - 4, -15], parent: stool }]); // r9: clear of the shorter spanner
        K.camTo([0, 10, 0], 1.6);
      },
      () => {
        final(); stool.rotation.x = PI; stool.position.y = FLIP_Y; // round 7: it stood upright through the start delay
        const t = K.tl({ delay: 0.3 });
        t.set(stool.rotation, { x: PI }).set(stool.position, { y: FLIP_Y });
        K.turnOver(t, stool, [PI, 0, 0], [0, 0, 0], { at: 0, duration: 1.4, end: [0, 0] });
        K.setShadow(60, 60);
        K.camTo([0, 24, 0], 1.0);
      },
    ];
    return {
      root, spot: [-40, 0, -45], view: 110, mat, reset, final, steps, decor: [],
      // the manual's order: the seat, the frames (each across the other's plane), the bolt and nut slanting in under
      // the hubs, then each spacer and screw from below
      pieces: () => [seat, [fA, [0, 0, 1]], [fB, [1, 0, 0]], [bolt, [1, 0, 1]], [nut, [-1, 0, 1]], ...spacers.map((s) => [s, [0, -1, 0]]), ...screws.map((s) => [s, [0, -1, 0]])], center: [0, 25, 0], explode: 30,
      boxParts: [[seat], [fA, fB], screws, spacers, [bolt], [nut], [wrench]], // the spanner is a tool: hidden in the demo (v124); r15: its row maps the step 1 model
      closeShot: [0, 24, 0, 1.0], badgeAt: [0, 66, 0], demoShadow: null,
    };
  }

  function buildKnagglig(K) {
    const { THREE, M, PI } = K;
    const mat = K.woodMat(PRODUCTS.knagglig.finishes[0]);
    // AA-1159332-6: the 2 frames are the long sides (31 cm, along x) and the 4 boards close the short ends (23 cm,
    // along z); each end's upper board has the handle notch (the cover). v103: it was built turned 90° the other way
    // r11: the cover draws the cleat ends standing FOOT below the sides (about 0.4 cm against the 15 cm height), so the
    // box stands on them: the sides are H = 15 - FOOT tall and the whole box is lifted FOOT (product page: 15 cm high)
    const FOOT = 0.4, W = 31, D = 23, H = 15 - FOOT, ET = 1.8, ST = 1, SH = H / 2 - 0.3, NOTCH = 9, ND = 2.2;
    // manual 2 and 4: the long screws go in at the corners, through each frame's end post (PX). The cleats reach out
    // under the posts so the screws bite (round 3: they were at the battens' centres; r11: cleats)
    const PX = W / 2 - ST - 1.2;
    const root = new THREE.Group(), boxG = new THREE.Group(); root.add(boxG);
    const EZ = D / 2 - ET / 2;
    // round 6: the cover and manual 3 draw each long side's outer face as 2 flush boards running the full length, the
    // posts only on the inner face (manual 1, 3), and manual 2's inset sets the post on the batten. Before, the posts
    // stood in the board plane, proud of both faces, between 3 bands. Local +z is the outer face.
    const FB = 1.0, FP = ET - FB, POST_Y = 1.4;
    function frame() {
      const g = new THREE.Group();
      [-1, 1].forEach((s) => { const p = K.block(2.4, H - POST_Y, FP, mat); p.position.set(s * (W / 2 - ST - 1.2), POST_Y, -ET / 2 + FP / 2); g.add(p); });
      [[0, H / 2 - 0.05], [H / 2 + 0.05, H / 2 - 0.05]].forEach(([y, h]) => { const r = K.block(W - 2 * ST, h, FB, mat); r.position.set(0, y, ET / 2 - FB / 2); g.add(r); });
      return g;
    }
    /** An end board; the upper one is notched in the middle of its top edge, the handle. */
    function board(notched) {
      if (!notched) return K.block(ST, SH, D, mat);
      // round 9: the cover and manual 6 / 8 draw the handle cut with sloping ends, wider at the edge than at its floor
      // (it was a square slot). The floor is about 0.6 of the opening, read off the cover
      const run = NOTCH * 0.2, prof = new THREE.Shape([[-D / 2, 0], [D / 2, 0], [D / 2, SH], [NOTCH / 2, SH], [NOTCH / 2 - run, SH - ND], [-NOTCH / 2 + run, SH - ND], [-NOTCH / 2, SH], [-D / 2, SH]].map(([z, y]) => new THREE.Vector2(z, y)));
      const geo = new THREE.ExtrudeGeometry(prof, { depth: ST, bevelEnabled: false }).rotateY(PI / 2).translate(-ST / 2, 0, 0);
      return K.withEdges(K.worldUVs(geo), mat);
    }
    const ends = [-1, 1].map((s) => { const e = frame(); e.rotation.y = s > 0 ? 0 : PI; e.position.z = s * EZ; boxG.add(e); return e; });
    // r11: the bottom is one panel, 3 boards along x on 2 cleats across its short ends (manual 1-2 stand it on edge,
    // cleats towards the reader, a hole at each cleat end; manual 3 turns it over with frame 1 as one unit; the cover
    // shows the cleat ends under the box). It was 2 wide battens. The cleats run under both frames' posts, up to the
    // frame boards' inner faces (manual 2 inset); the boards lie on them between the posts and the end boards
    // CLW (cleat width) and BBT (board thickness) are estimates read off the cover and the p2 inset: no printed size
    const CLW = 2.8, CLX = PX - 0.25, BBT = 1.0, BBZ = EZ - ET / 2 - 0.1, BBX = W / 2 - ST - 0.1;
    const bottom = new THREE.Group(); boxG.add(bottom);
    [-1, 1].forEach((s) => { const c = K.block(CLW, POST_Y + FOOT, 2 * (EZ - 0.1), mat); c.position.set(s * CLX, -FOOT, 0); bottom.add(c); }); // up to the posts' feet (POST_Y)
    [-1, 0, 1].forEach((k) => { const w = (2 * BBZ - 0.4) / 3, b = K.block(2 * BBX, BBT, w, mat); b.position.set(0, POST_Y, k * (w + 0.2)); bottom.add(b); });
    const SL = [[-1, 0], [-1, 1], [1, 0], [1, 1]]; // [x end, upper]
    const slatHome = (i) => [SL[i][0] * (W / 2 - ST / 2), SL[i][1] ? H / 2 + 0.15 : 0, 0];
    const slats = SL.map(([, lvl], i) => { const l = board(lvl === 1); l.position.set(...slatHome(i)); boxG.add(l); return l; });
    const LONG = [[-1, -1], [1, -1], [-1, 1], [1, 1]];     // [x side, frame]: the first two belong to frame 1 (z−)
    // all 4 are one joint, up into the post's end from the cleat underside (review v103, round 6). r10: frame 1's too.
    // Manual 2 lays frame 1 flat and stands the bottom on edge, the cleats towards the reader, and drives each screw
    // level through a cleat's lower end into a post's end, the joint manual 4 drives down for frame 2 (they went in
    // level through the frame's outer face, which no post backs). Round 9: on the cleat's underside (y -FOOT), since a
    // pan head stands proud of its home
    // r9 merge: pages 3-4 draw each head down in a counterbore, so it sits SUNK cm inside that surface (K.screw `sunk`)
    const SUNK = 0.25;
    const longPos = (i) => { const [sx, e] = LONG[i]; return [sx * PX, -FOOT + SUNK, e * (EZ - 0.5)]; };
    // round 9, parts page p2 (1:1): 108363 is a pan-head Pozidriv screw, 8 mm head, about 45 mm under the head (it was a
    // 5 cm countersunk screw). r 0.18 gives the 8 mm pan head (K.screw pan: 2.2 r)
    const longScrews = LONG.map((_, i) => { const s = K.screw(4.1, 0.18, "cross", { head: "pan", sunk: SUNK, drawn: { headD: 0.8, src: "p2" } }); boxG.add(s); s.userData.home = longPos(i); s.userData.out = [0, -6, 0]; return s; }); // K.driveIn
    const shortHeads = slats.map((l, i) => {
      const g = new THREE.Group(), s = SL[i][0];
      [[-1, 0.3], [-1, 0.7], [1, 0.3], [1, 0.7]].forEach(([e, f]) => {
        // head on the board's outer face, shaft in through the board into the frame post. r11 (16 = 4 boards x 4): the cover
        // draws 2 heads per board at each side, near the corners, and the p5-p8 insets drive each pair down into the grey
        // post end; none goes into the bottom's cleats (the lowest, y 0.3 SH, is above the cleat top at POST_Y)
        // round 9, parts page p2 (1:1): 108560 is 18.6 mm overall with a 4.7 mm countersunk head (was 2.4 cm, 7.7 mm head)
        const sc = K.screw(1.4, 0.1); sc.rotation.z = s > 0 ? -PI / 2 : PI / 2; sc.position.set(s * (ST / 2 + 0.04), SH * f, e * (EZ - 0.5)); g.add(sc); /* into the post, inner face (round 6) */
        sc.userData.home = sc.position.toArray(); sc.userData.rot = sc.rotation.toArray().slice(0, 3); sc.userData.out = [s * 4, 0, 0]; // K.driveIn: comes in from outside the board
      });
      g.userData.kids = [...g.children]; l.add(g); return g;
    });
    const blanket = new THREE.Group();
    [[0, M.throwFab, 0], [5, M.sageFab, 0.15]].forEach(([y, m, r]) => { const b = K.block(W - 9, 5, D - 8, m); b.position.y = POST_Y + BBT + 0.05 + y; /* r11: on the bottom boards */ b.rotation.y = r; blanket.add(b); }); // rotated 0.15, it must clear the frames

    function iLong(i) { const s = longScrews[i]; s.visible = true; s.position.set(...longPos(i)); s.rotation.set(PI, 0, 0); }
    function reset() {
      boxG.position.set(0, FOOT, 0); boxG.rotation.set(0, 0, 0); // standing on the cleats
      ends.forEach((e, i) => { e.visible = true; e.position.set(0, 0, (i ? 1 : -1) * EZ); e.rotation.set(0, i ? 0 : PI, 0); });
      bottom.visible = true; bottom.position.set(0, 0, 0); bottom.rotation.set(0, 0, 0);
      slats.forEach((l, i) => { l.visible = true; l.position.set(...slatHome(i)); l.rotation.set(0, 0, 0); });
      // step 1 lays them out on root: back onto their board (round 6)
      shortHeads.forEach((g) => { g.visible = false; g.userData.kids.forEach((sc) => { g.add(sc); sc.visible = true; sc.position.fromArray(sc.userData.home); sc.rotation.set(...sc.userData.rot); }); }); // driveIn turns them
      longScrews.forEach((s, i) => { boxG.add(s); iLong(i); s.scale.set(1, 1, 1); s.visible = false; }); /* step 1 lays them on root */ // home pose too: the demo flies them in
      blanket.visible = false; blanket.position.set(0, 0, 0); blanket.scale.setScalar(1);
    }
    function final() { LONG.forEach((_, i) => iLong(i)); shortHeads.forEach((g) => (g.visible = true)); }
    boxG.add(blanket);
    const upsideDown = () => K.poseOnFloor(boxG, [0, 0, PI]);
    // camera yaw onto the cleats' underside in the frame-1 pose (it faces root z−): from behind-right, the frame lying
    // off to the left as manual 2 draws it (r10; from behind-left, PI, it lay off to the right)
    const BACK = 1.9;
    /** r10, manual 1-2: frame 1 flat on the floor (outer face down), the bottom on edge, the cleats' underside towards the reader. */
    const FLAT1 = [-PI / 2, 0, PI];
    const frameFlat = () => K.poseOnFloor(boxG, FLAT1, { around: [ends[0]] });
    /** Manual 5-7: stood on an end, the end being closed on top. s = -1 has the x− end up, +1 the x+ end. */
    const onEnd = (s) => K.poseOnFloor(boxG, [0, 0, s * PI / 2]);
    const steps = [
      () => {
        boxG.position.y = 0; // the layout lies on the floor, not on the cleats
        ends.forEach((e, i) => { e.rotation.set(-PI / 2, 0, 0); e.position.set(-6, ET / 2, i ? -20 : -3); }); // lying flat
        bottom.position.set(-10, 0, 10); K.restOnFloor(bottom); // on its cleats, the way up it ends in
        slats.forEach((l, i) => { l.rotation.set(0, 0, PI / 2); l.position.set(19 + (i % 2) * 8.5, ST / 2, i < 2 ? -13 : 12); });
        // round 6: the screw labels pointed at nothing; lay the 4 long and 16 short screws out like the manual's parts page
        const lying = [...longScrews, ...shortHeads.flatMap((g) => g.userData.kids)];
        lying.forEach((sc, k) => {
          root.attach(sc); sc.visible = true; sc.rotation.set(0, 0, PI / 2);
          if (k < 4) sc.position.set(-17, 0.4, 26 + k * 1.6); else sc.position.set(2 + ((k - 4) % 4) * 3, 0.4, 25.5 + Math.floor((k - 4) / 4) * 1.4);
        });
        shortHeads.forEach((g) => (g.visible = true));
        K.restOnFloor(...lying);
        K.dropIn([...ends, bottom, ...slats, ...lying], { lift: 30, gap: 0.04 });
        K.setShadow(85, 80, 3, -6);
        // r12: the panel labels on their parts (fixed points floated 2-9 cm over the 2.8 cm panel and between the boards);
        // the screw labels stay beside their rows, where they don't cover them
        K.setLabels([{ html: "2x", on: ends[0] }, { html: "1x", on: bottom, face: "top" }, { html: "4x", on: slats[0] }, { html: "4x<small>108363</small>", at: [-17, 4, 31] }, { html: "16x<small>108560</small>", at: [6.5, 4, 31] }]);
        K.camTo([3, 4, -6], 0.85);
      },
      () => {
        // manual 1: frame 1 lies flat and the bottom panel goes onto its posts as one unit (r10: it stood up)
        ends[1].visible = false; slats.forEach((l) => (l.visible = false));
        frameFlat();
        const t = K.tl({ repeat: -1, repeatDelay: 1.2, delay: 0.3 });
        bottom.position.z = 22; // round 7: it sat home through the start delay, then jumped out
        t.set(bottom.position, { z: 22 }, 0).to(bottom.position, { z: 0, duration: 1.2, ease: "expo.inOut" }, 0.2); // r11: one panel
        K.setShadow(50, 50);
        K.camTo(K.rootPoint(boxG, [0, H / 2, 0]), 1.3, { yaw: BACK });
      },
      ({ st }) => {
        // manual 2: 2 long screws level through the cleats into frame 1's posts, the frame flat (r10). The camera goes
        // round to the cleats' side (the manual's view)
        ends[1].visible = false; slats.forEach((l) => (l.visible = false));
        frameFlat();
        const done = st.tasks[2];
        done.forEach((d, i) => d && iLong(i));
        const a = nextIndex(done);
        const pts = [0, 1].map((i) => K.rootPoint(boxG, longPos(i)));
        // r17 merge (audit: ring buried in its part): on the cleats' end face, which faces boxG's -y with the frame flat; it
        // lay flat on the floor, half inside the cleat
        const o = K.rootPoint(boxG, [0, 0, 0]), face = K.rootPoint(boxG, [0, -1, 0]).map((v, k) => v - o[k]);
        K.tasks(pts, done, a, 2.6, { face }); K.setShadow(50, 50);
        if (a >= 0) {
          const s = longScrews[a]; iLong(a);
          K.driveIn(K.tl({ repeat: -1, repeatDelay: 0.6, delay: 0.5 }), [s], 0.2, 2.0, undefined, { bit: true }); // the step's screwdriver, its bit sized to 108363 (r11: p2's info panel draws a bigger bit for it than for 108560)
          K.camTo(K.rootPoint(boxG, [longPos(a)[0], -3, longPos(a)[2] + 4]), 1.4, { yaw: BACK });
        } else K.camTo(K.rootPoint(boxG, [0, H / 2, 0]), 1.3, { yaw: BACK });
      },
      ({ st }) => {
        // manual 3-4: turned upside down, the second frame slid on, 2 long screws driven down through the cleats
        slats.forEach((l) => (l.visible = false));
        [0, 1].forEach((i) => iLong(i));
        const done = st.tasks[3];
        const a = nextIndex(done);
        // ticked out of order: while the second frame is still to come (task 1), its later screw has nothing to sit in (round 7 review)
        done.forEach((d, i) => d && a !== 0 && iLong(i + 2));
        upsideDown();
        const pts = [2, 3].map((i) => K.rootPoint(boxG, longPos(i))), endXZ = [boxG.position.x, boxG.position.z];
        // camera targets in the upside-down pose the step ends in, read before a turn resets the start pose
        const whole = K.rootPoint(boxG, [0, H / 2, 0]), look = a >= 0 ? K.rootPoint(boxG, [longPos(a + 2)[0], 0, EZ]) : whole;
        const tl = K.tl({ repeat: -1, repeatDelay: 0.6, delay: 0.4 });
        let at = 0.2;
        if (a === 0) { // manual 3: turned upside down on the floor, then the second frame slid onto the cleats
          ends[1].visible = false; tl.set(ends[1], { visible: false }, 0); // hidden during the 0.4 s start delay too
          // r10: from manual 2's pose (frame 1 flat) a quarter turn about x, frame 1 standing again
          frameFlat();
          const te = K.turnOver(tl, boxG, FLAT1, [0, 0, PI], { at: 0, duration: 1.2, end: endXZ });
          tl.set(ends[1], { visible: true }, te + 0.1).fromTo(ends[1].position, { z: EZ + 18 }, { z: EZ, duration: 1, ease: "expo.out", immediateRender: false }, te + 0.1);
          at = te + 1.3;
          // the whole box in view while it turns and the frame slides on, then close on the screw
          K.follow(tl, 0.62, whole, 1.1);
          K.follow(tl, at, look, 1.4);
        }
        K.tasks(pts, done, a, 2.6, a === 0 ? { after: [tl, at] } : {}); K.setShadow(50, 50);
        if (a >= 0) {
          const s = longScrews[a + 2]; iLong(a + 2);
          K.driveIn(tl, [s], at, 2.0, undefined, { bit: true }); // after the frame slides on (bit: p2's bigger one for 108363)
        }
        if (a === 0) K.camTo(whole, 1.1); else K.camTo(look, a >= 0 ? 1.4 : 1.3);
      },
      ({ st }) => {
        // manual 5-8: stood on one end, each board laid on top and screwed down, then turned over for the other end
        LONG.forEach((_, i) => iLong(i));
        const done = st.tasks[4];
        slats.forEach((l, i) => { l.visible = !!done[i]; shortHeads[i].visible = !!done[i]; });
        const a = nextIndex(done), s = a >= 0 ? SL[a][0] : 1;
        onEnd(s); // rings and camera for the pose the step ends in
        const rings = SL.map(([x, up]) => K.rootPoint(boxG, [x * (W / 2 + 0.1), up ? H / 2 + 0.15 + SH / 2 : SH / 2, 0]));
        const look = K.rootPoint(boxG, [s * W / 4, H / 2, 0]);
        const tl = K.tl({ repeat: -1, repeatDelay: 0.8, delay: 0.4 });
        let at = 0;
        if (a === 0) { // manual 4 ends by turning the box from upside down onto its end
          const endXZ = [boxG.position.x, boxG.position.z];
          upsideDown();
          at = K.turnOver(tl, boxG, [0, 0, PI], [0, 0, -PI / 2], { at: 0, duration: 1, end: endXZ }) + 0.2;
        }
        if (a === 2) { // the first x+ board: turned over through upright, resting on its long side half way
          onEnd(-1);
          const t = K.turnOver(tl, boxG, [0, 0, -PI / 2], [0, 0, 0], { at: 0, duration: 0.8, ease: "power2.in" });
          at = K.turnOver(tl, boxG, [0, 0, 0], [0, 0, PI / 2], { at: t, duration: 0.8, ease: "power2.out" }) + 0.2;
        }
        // r14 (audit A5): tasks 2 and 4 too, once the board has slid most of the way in (its ring showed on its spot first)
        K.tasks(rings, done, a, 4, a === 0 || a === 2 ? { after: [tl, at] } : a >= 0 ? { after: [tl, 0.3] } : {});
        K.setShadow(40, 45);
        if (a >= 0) {
          const l = slats[a], hd = shortHeads[a], x = slatHome(a)[0];
          // hidden until it's brought, so it doesn't ride the turn; its screws show once it lies in place (round 7: they
          // rode in 4 cm over the sliding board)
          l.visible = false; hd.visible = false;
          tl.set(hd, { visible: false }, 0).set(hd, { visible: true }, at + 1);
          tl.set(l, { visible: true }, at).fromTo(l.position, { x: x + SL[a][0] * 14 }, { x, duration: 1, ease: "expo.out", immediateRender: false }, at);
          K.driveIn(tl, hd.children, at + 1.1, 0.7, undefined, { bit: true }); // the smaller bit p2 draws for 108560; each screw driven down with the step's screwdriver, as the manual draws it
        }
        // r11: manual 5-8 draw the bottom panel on the right-hand face for both ends. With the x− end up it faces x−, so
        // the view goes round behind-left (from the default view the open top faced the reader, the bottom hidden)
        K.camTo(look, 1.2, { yaw: s < 0 ? PI : 0 });
      },
      () => {
        // stood back on its cleats and filled
        final(); onEnd(1);
        const t = K.tl({ delay: 0.3 });
        const e = K.turnOver(t, boxG, [0, 0, PI / 2], [0, 0, 0], { at: 0, duration: 1, end: [0, 0] });
        t.set(blanket, { visible: true }, e + 0.1).fromTo(blanket.position, { y: 30 }, { y: 0, duration: 0.9, ease: "power2.out", immediateRender: false }, e + 0.1);
        K.setShadow(50, 55);
        K.camTo([0, 10, 0], 1.2);
      },
    ];
    return {
      root, spot: [55, 0.8, 105], view: 70, mat, reset, final, steps, decor: [blanket], keepDecor: true,
      // the manual's order: frame 1 and the bottom panel, its 2 long screws, frame 2 and its screws, then the end boards,
      // both lower ones before the upper ones (round 7: an upper board flown right after its lower one cut through it)
      pieces: () => [ends[0], bottom, longScrews[0], longScrews[1], ends[1], longScrews[2], longScrews[3], slats[0], slats[2], slats[1], slats[3]], center: [0, 7, 0], explode: 18,
      boxParts: [ends, [bottom], slats, longScrews, shortHeads.flatMap((g) => g.userData.kids)], // r11: the screws, not their groups (step 1 lays the screws out on root)
      closeShot: [0, 8, 0, 1.2], badgeAt: [0, 26, 0], demoShadow: null,
    };
  }
  PRODUCTS.lack.build = buildLack; PRODUCTS.bekvam.build = buildBekvam; PRODUCTS.marius.build = buildMarius; PRODUCTS.knagglig.build = buildKnagglig;

