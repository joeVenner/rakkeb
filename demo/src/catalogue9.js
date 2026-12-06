  // =====================================================================
  // Catalogue batch 9: KNARREVIK bedside table (English-first).
  // Source: IKEA Maroc product page and its assembly PDF AA-2547698-1, read November 2026.
  // do/don't: the panel beside manual 1-5 (pages 7-11). Order (pages 7-11): the shelf takes all 4 legs first, then the top.
  // do/don't panel: screw head flat on the leg vs head sunk into a dent.
  // Copy sources (r5): size from the IKEA Maroc page; the warning (delicate table, don't sit on it, max 10 kg) p2;
  // 16 screws and key p6; the square check and 16x p12.
  // =====================================================================
  TOOLS.allenS = { en: "Allen key", fr: "Clé Allen", ar: "مفتاح ألن", ref: "100006" };
  Object.assign(PRODUCTS, {
    knarrevik: {
      name: "KNARREVIK", ref: "AA-2547698-1", article: "205.699.77", room: "chambre", price: 229, minutes: 20,
      url: "https://www.ikea.com/ma/fr/p/knarrevik-table-chevet-noir-20569977/",
      pdf: "https://www.ikea.com/ma/fr/assembly_instructions/knarrevik-table-chevet-noir__AA-2547698-1-101.pdf",
      en: { kind: "Bedside table", dims: "42 × 33.5 × 52 cm", level: "Easy", chips: ["It wobbles", "The screw holes don't line up", "Can I sit on it?"] },
      tools: ["allenS"],
      finishes: [{ id: "noir", color: "#3b3a38", grain: 0, en: "Black" }],
      box: { en: [["1x", "Top", ""], ["1x", "Shelf", ""], ["4x", "Leg", ""], ["16x", "Screw", "10118490 / 10118469"], ["1x", "Allen key", "100006"]] },
      context: "IKEA KNARREVIK bedside table, black steel, 42 x 33.5 x 52 cm, max load 10 kg, not for sitting on. Parts: the top, the shelf, 4 angle-section legs with plastic foot caps already fitted, 16 screws 10118490 (or 10118469) and Allen key 100006. Built lying down, the legs level, and turned between steps so the joint being fixed is on top. Each joint takes 2 screws: one from above and one from the side. 1) Stand the shelf on a long edge and screw a leg across its upper corner; turn it onto its end. 2) Screw the second leg of the same long side to the shelf; turn it back onto that side, both legs underneath. 3) Screw the other 2 legs to the shelf, 4 screws. 4) Fit the top to the leg ends and screw it to the 2 upper legs, 4 screws; turn it over. 5) Screw the top to the other 2 legs, 4 screws; stand it upright. 6) Check that it stands square and that all 16 screws are tight. The screw head should sit flat on the leg, never sunk into a dent.",
      partNames: { top: { en: "Top" }, shelf: { en: "Shelf" }, leg: { en: "Leg" }, screw: { en: "Screw" } },
      steps: [
        { min: 2, parts: [], tools: ["hand"],
          en: { label: "Parts", title: "Lay the parts on the carton", body: "The top, the shelf, 4 legs, 16 screws and the Allen key. The table is built lying down.", subs: ["Lay the parts on the carton", "Count the 4 legs and 16 screws"] } },
        { min: 4, tasks: 2, parts: [["2x", "leg"], ["4x", "screw", "10118490"]], tools: ["allenS"],
          en: { label: "Legs", title: "Screw 2 legs to the shelf", body: "Stand the shelf on a long edge, hold a leg across its upper corner and drive 2 screws. Turn it onto its end and fit the second leg on the same long side.", subs: ["First leg, 2 screws", "Turn it, second leg, 2 screws"], do: "Screw head sitting flat on the leg", dont: "Head sunk into a dent in the metal" } },
        { min: 4, parts: [["2x", "leg"], ["4x", "screw", "10118490"]], tools: ["allenS"],
          en: { label: "Legs 3–4", title: "Fit the other 2 legs to the shelf", body: "Turn it back onto the long side, the first 2 legs underneath. Hold the last 2 legs across the upper corners and drive 2 screws into each.", subs: ["Turn it onto the long side", "Drive the 4 screws"] } },
        { min: 3, parts: [["1x", "top"], ["4x", "screw", "10118490"]], tools: ["allenS"],
          en: { label: "Top", title: "Fit the top to the upper legs", body: "Fit the top to the ends of the legs and drive 2 screws into each upper leg.", subs: ["Fit the top", "Drive the 4 screws"] } },
        { min: 4, parts: [["4x", "screw", "10118490"]], tools: ["allenS"],
          en: { label: "Turn", title: "Turn it over and fix the top", body: "Turn the table over so the other 2 legs are on top, then drive their 4 screws into the top.", subs: ["Turn it over", "Drive the 4 screws"] } },
        { min: 3, parts: [], tools: ["allenS"],
          en: { label: "Stand", title: "Turn it upright and tighten all 16", body: "Turn the table onto its feet, check that it stands square and that every screw is tight.", subs: ["Turn it upright", "Tighten all 16 screws"], tip: "Check that the frame stands square, as the manual shows.", warn: "Delicate table. Max 10 kg, and don't sit on it." } },
      ],
    },
  });
  ORDER.push("knarrevik");
