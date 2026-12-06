  // =====================================================================
  // Catalogue batch 11: LACK coffee table 90 × 55 (English-first). Id "lackcoffee": "lack" is the side table.
  // Price and specs: IKEA Maroc product page. Manual: the official IKEA PDF AA-472482-3 for the same
  // article, served from IKEA France because IKEA Maroc doesn't host it. Read November 2026.
  // Copy check (v126): 90 x 55 x 45 cm, 399 DH from the product page. Manual: tools p2 (screwdriver, hammer, awl), soft
  // surface p2, parts p3, 1-2 p4 (by hand), 3 p5 (jig, awl, jig lifted off), 4 and 6 p6-7 (108530, 109041 crossed out),
  // 5 p6 (turn over), 7 p7 (shelf tipped in), 8 p8 (upper 2 then lower 2). The legs sit flat on the top on the cover (p1).
  // =====================================================================
  TOOLS.awl = { en: "Awl", fr: "Pointe à tracer", ar: "مخرز", nf: true };
  Object.assign(PRODUCTS, {
    lackcoffee: {
      name: "LACK", ref: "AA-472482-3", article: "503.190.29", room: "salon", price: 399, minutes: 22,
      url: "https://www.ikea.com/ma/fr/p/lack-table-basse-effet-chene-blanchi-50319029/",
      pdf: "https://www.ikea.com/fr/fr/assembly_instructions/lack-table-basse-effet-chene-blanchi__AA-472482-3-2.pdf",
      en: { kind: "Coffee table", dims: "90 × 55 × 45 cm", level: "Easy", chips: ["How do I use the plastic jig?", "The shelf doesn't fit", "The legs won't screw in straight"] },
      tools: ["phillips", "hammer", "awl"],
      finishes: [{ id: "chene", color: "#d8cdbb", grain: 0.7, en: "White stained oak effect" }],
      box: { en: [["1x", "Table top 90 × 55 cm", ""], ["4x", "Leg", ""], ["1x", "Shelf", ""], ["4x", "Double-threaded screw", "115980"], ["4x", "Shelf fitting", "120298"], ["4x", "Screw", "108530"], ["4x", "Short screw", "109041"], ["1x", "Marking jig", "120938"]] },
      context: "IKEA LACK coffee table, white stained oak effect, 90 x 55 cm, 45 cm high, with a shelf under the top. Parts: table top, 4 legs, shelf, 4 double-threaded screws 115980, 4 shelf fittings 120298, 4 screws 108530, 4 short screws 109041 and the plastic marking jig 120938. Tools the manual shows: Phillips screwdriver, hammer, awl. Manual: work on a soft surface; 1) screw the 4 double-threaded screws into the holes of the top by hand; 2) screw a leg onto each one; 3) lay the table on its long side, hook the jig over the foot of each lower leg and push the awl through its mark to make a pilot hole; 4) screw a shelf fitting on each of those legs with the screws 108530 (not the short 109041); 5) and 6) turn the table onto its other long side and do the same on the other 2 legs; 7) put the shelf in between the front and back legs, leaning towards the top, and tip it over onto the 4 fittings (it runs the full length); 8) fix the shelf to the 4 fittings with the short screws 109041.",
      partNames: { top: { en: "Table top" }, leg: { en: "Leg" }, shelf: { en: "Shelf" }, dts: { en: "Double-threaded screw" }, fitting: { en: "Shelf fitting" }, screw: { en: "Screw" }, short: { en: "Short screw" }, jig: { en: "Marking jig" } },
      steps: [
        { min: 2, parts: [], tools: ["hand"],
          en: { label: "Parts", title: "Lay out the parts on a soft surface", body: "The top, 4 legs, the shelf, the plastic jig and the screws. Keep the screws 108530 and the short screws 109041 apart: each goes in a different step.", subs: ["Work on a soft surface", "Sort the two kinds of screw"] } },
        { min: 6, tasks: 4, parts: [["4x", "leg"], ["4x", "dts", "115980"]], tools: ["hand"],
          en: { label: "Legs", title: "Screw the 4 legs onto the top", body: "Screw a double-threaded screw into each corner hole of the top by hand, then turn a leg onto it until it sits flat.", subs: ["Front left", "Front right", "Back left", "Back right"], do: "Leg flat on the top", tip: "The double-threaded screws go in by hand, no tool." } },
        { min: 7, tasks: 4, parts: [["4x", "fitting", "120298"], ["4x", "screw", "108530"], ["1x", "jig", "120938"]], tools: ["awl", "phillips"],
          en: { label: "Fittings", title: "Mark each leg and screw a shelf fitting on", body: "Lay the table on its long side. Hook the jig over the foot of a lower leg and push the awl through its mark. Lift the jig off and screw a shelf fitting on with a screw 108530.", subs: ["First leg", "Second leg", "Third leg", "Fourth leg"], do: "Screw 108530 in the fitting", dont: "The short screw 109041 here", tip: "The jig sets where the fitting goes. Do the 2 legs on the floor, turn the table over onto its other long side, then do the other 2." } },
        { min: 3, parts: [["1x", "shelf"]], tools: ["hand"],
          en: { label: "Shelf", title: "Tip the shelf in onto the fittings", body: "With the table still on its side, put the shelf in between the front and back legs, leaning towards the top, then tip it over until it rests on all 4 fittings.", subs: ["Put the shelf in, leaning towards the top", "Tip it onto the 4 fittings"], tip: "The shelf runs the full length of the table, between the front and back legs." } },
        { min: 4, parts: [["4x", "short", "109041"]], tools: ["phillips"],
          en: { label: "Fix", title: "Screw the shelf to the fittings", body: "Drive a short screw 109041 through each fitting into the shelf.", subs: ["2 screws in the upper legs", "2 screws in the lower legs"], tip: "These are the short screws the manual crosses out in the fitting step." } },
      ],
    },
  });
  ORDER.push("lackcoffee");
