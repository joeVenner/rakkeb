  // =====================================================================
  // Catalogue batch 7: MULIG clothes rack (English-first).
  // Price and specs: IKEA Maroc product page. Manual: the official IKEA PDF AA-479081-4 for the same
  // article, served from IKEA France because IKEA Maroc doesn't host it. Read November 2026.
  // Copy sources (r5): hardware p2; tipping warning p2; tubes and buttons p3 step 1; small screws p3 step 2; feet p4
  // step 3; crossbar and Allen screws p4 step 4; built lying down p3-4. 99 x 46 x 152 cm, max 20 kg: product page.
  // =====================================================================
  TOOLS.allenM = { en: "Allen key", fr: "Clé Allen", ar: "مفتاح ألن", ref: "100002" };
  Object.assign(PRODUCTS, {
    mulig: { rev: 125, // rev: steps rebuilt in v125, so progress saved before means other work (state.js stepSig)
      name: "MULIG", ref: "AA-479081-4", article: "601.794.34", room: "chambre", price: 149, minutes: 15,
      url: "https://www.ikea.com/ma/fr/p/mulig-portant-blanc-60179434/",
      pdf: "https://www.ikea.com/fr/fr/assembly_instructions/mulig-portant-blanc__AA-479081-4-2.pdf",
      en: { kind: "Clothes rack", dims: "99 × 46 × 152 cm", level: "Very easy", chips: ["The tubes won't click in", "It wobbles", "How much can it hold?"] },
      tools: ["allenM", "phillips"],
      finishes: [{ id: "blanc", color: "#f1efea", grain: 0, en: "White" }],
      box: { en: [["1x", "Top rail (U shape)", ""], ["2x", "Upright tube", ""], ["2x", "Foot", ""], ["1x", "Crossbar", ""], ["2x", "Allen screw", "124682"], ["2x", "Small screw", "122006"], ["1x", "Allen key", "100002"]] },
      context: "IKEA MULIG clothes rack, white steel, 99 x 46 x 152 cm, max load 20 kg. Parts: 1 U-shaped top rail, 2 straight upright tubes, 2 feet, 1 oval crossbar (not on the parts page, drawn in step 4 and on the cover), 2 Allen screws 124682 (Allen key 100002 included), 2 small screws 122006 (Phillips screwdriver, not included). Manual, assembled lying on the floor: 1) push the 2 upright tubes into the ends of the top rail until the spring buttons click; 2) lock each joint with a small screw 122006, driven from the inner side of the frame; 3) push the spigot of each foot into the free end of a tube until its spring button clicks out through the hole; 4) hold the crossbar between the 2 tubes just above the feet and fix it with an Allen screw 124682 through the outer side of each tube and the foot's spigot into the crossbar's end. The warning at the start of the manual shows the rack tipping over when someone stands on its foot. Max load 20 kg (product page).",
      partNames: { rail: { en: "Top rail" }, tube: { en: "Upright tube" }, foot: { en: "Foot" }, cross: { en: "Crossbar" }, bolt: { en: "Allen screw" }, small: { en: "Small screw" } },
      steps: [
        { min: 2, parts: [], tools: ["hand"],
          en: { label: "Parts", title: "Lay the tubes out on the floor", body: "The U-shaped top rail, 2 upright tubes, 2 feet, the crossbar, 2 Allen screws, 2 small screws and the Allen key. Build it lying down.", subs: ["Lay the top rail flat", "Count 2 Allen screws and 2 small screws"] } },
        { min: 3, tasks: 2, parts: [["2x", "tube"]], tools: ["hand"],
          en: { label: "Tubes", title: "Click the upright tubes into the top rail", body: "Press the spring button on each tube and push it into the end of the top rail until the button clicks out through the hole.", subs: ["First tube", "Second tube"], do: "The button pops out through the hole", dont: "Button hidden inside the rail" } },
        { min: 2, parts: [["2x", "small", "122006"]], tools: ["phillips"],
          en: { label: "Lock", title: "Lock the joints with 2 small screws", body: "Drive a small screw 122006 into the pre-drilled hole at each joint, from the inner side of the frame.", subs: ["Left joint", "Right joint"] } },
        { min: 3, tasks: 2, parts: [["2x", "foot"]], tools: ["hand"],
          en: { label: "Feet", title: "Push the feet into the tubes", body: "Press the spring button on each foot's spigot and push it into the free end of a tube until the button clicks out through the hole.", subs: ["First foot", "Second foot"] } },
        { min: 4, parts: [["1x", "cross"], ["2x", "bolt", "124682"]], tools: ["allenM"],
          en: { label: "Crossbar", title: "Fix the crossbar with the Allen screws", body: "Hold the crossbar between the 2 tubes, just above the feet. Drive an Allen screw 124682 through the outer side of each tube and the foot's spigot into the crossbar's end, and tighten it with the Allen key.", subs: ["Crossbar between the tubes", "Left screw", "Right screw"] } },
        { min: 1, parts: [], tools: ["hand"],
          en: { label: "Stand", title: "Raise it upright", body: "Raise the rack onto its feet.", subs: ["Stand it on its feet"], warn: "Max 20 kg. Don't stand on it: it can tip over." } },
      ],
    },
  });
  ORDER.push("mulig");
