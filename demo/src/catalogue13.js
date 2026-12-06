  // =====================================================================
  // Catalogue batch 13: LINNMON / ADILS desk (English-first).
  // Price and specs: IKEA Maroc product page (combination s29416094). Manual: the official IKEA PDF
  // AA-844478-7 for the ADILS leg, hosted by IKEA Maroc; the LINNMON top has no manual of its own.
  // Read November 2026. Copy check (v126): 100 x 60 x 74 cm, 749 DH and both box numbers from the product page. ADILS
  // manual: re-tighten note p2, soft surface p4, plate and 5 screws p5, 25 mm / 24 mm insets p6, leg by hand and levelling foot p7.
  // =====================================================================
  Object.assign(PRODUCTS, {
    linnmon: {
      name: "LINNMON / ADILS", ref: "AA-844478-7", article: "294.160.94", room: "chambre", price: 749, minutes: 16,
      url: "https://www.ikea.com/ma/fr/p/linnmon-adils-bureau-gris-fonce-noir-s29416094/",
      pdf: "https://www.ikea.com/ma/fr/assembly_instructions/adils-pied-noir__AA-844478-7-101.pdf",
      // a combination: each box carries its own article number (IKEA Maroc page, package list)
      boxArticles: [["404.902.09", "LINNMON top"], ["702.179.73", "ADILS leg"]],
      en: { kind: "Desk", dims: "100 × 60 × 74 cm", level: "Easy", chips: ["Where do the plates go?", "The desk rocks", "Do I need a drill?"] },
      tools: ["phillips"],
      finishes: [{ id: "grisfonce", color: "#6a6966", grain: 0, en: "Dark grey, black legs" }],
      box: { en: [["1x", "Table top 100 × 60 cm", ""], ["4x", "ADILS leg", ""], ["4x", "Mounting plate", "104217"], ["20x", "Screw", "108443"]] },
      context: "IKEA LINNMON / ADILS desk: LINNMON table top 100 x 60 cm in dark grey, 4 black ADILS legs, 74 cm high. Each ADILS leg comes with 1 mounting plate 104217 and 5 screws 108443 (20 screws for the desk). Tool shown in the manual: Phillips screwdriver (not included). ADILS manual AA-844478-7: work on a soft surface; 1) screw a mounting plate to the underside of the top with 5 screws (the drawing shows them for a 25 mm top; on a 24 mm top they come through); 2) screw the leg into the centre of the plate by hand; the foot at the bottom of each leg turns to level the table. The manual says: for increased stability, re-tighten the screws two weeks after assembly, and check them a couple of times per year.",
      partNames: { top: { en: "Table top" }, leg: { en: "ADILS leg" }, plate: { en: "Mounting plate" }, screw: { en: "Screw" } },
      steps: [
        { min: 2, parts: [], tools: ["hand"],
          en: { label: "Parts", title: "Lay the top face down on a soft surface", body: "The table top, 4 legs, 4 mounting plates and 20 screws: each leg comes with its own plate and 5 screws.", subs: ["Top face down on a soft surface", "One plate and 5 screws per leg"] } },
        { min: 8, tasks: 4, parts: [["4x", "plate", "104217"], ["20x", "screw", "108443"]], tools: ["phillips"],
          en: { label: "Plates", title: "Screw a mounting plate to each corner", body: "Set a plate near each corner of the underside and fix it with 5 screws.", subs: ["Front left", "Front right", "Back left", "Back right"], tip: "The manual draws these screws for a top 25 mm thick. On a 24 mm top they come through the surface." } },
        { min: 4, tasks: 4, parts: [["4x", "leg"]], tools: ["hand"],
          en: { label: "Legs", title: "Screw a leg into each plate", body: "Turn each leg into the centre of its plate by hand.", subs: ["Front left", "Front right", "Back left", "Back right"] } },
        { min: 2, parts: [], tools: ["hand"],
          en: { label: "Level", title: "Stand the desk up and level it", body: "Stand the desk on its legs. Turn the foot at the bottom of a leg to level it.", subs: ["Stand it on its legs", "Level it with the feet"], tip: "Re-tighten the screws two weeks after assembly, then check them a couple of times a year." } },
      ],
    },
  });
  ORDER.push("linnmon");
