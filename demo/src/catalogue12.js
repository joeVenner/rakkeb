  // =====================================================================
  // Catalogue batch 12: VITTSJÖ laptop table (English-first).
  // Price and specs: IKEA Maroc product page. Manual: the official IKEA PDF AA-2535083-1, hosted by IKEA Maroc.
  // Read November 2026. Copy check (v126): dims, price and 15 kg from the product page; 15 kg and "delicate table, do not
  // sit on it" also on manual p2 and p4 (max 15 kg box). Feet: manual 1 (p5); uprights: 2 (p5); top frame: 3 (p6); 6 bumpers, glass, levelling feet: 4 (p7).
  // =====================================================================
  Object.assign(PRODUCTS, {
    vittsjo: {
      name: "VITTSJÖ", ref: "AA-2535083-1", article: "002.502.49", room: "salon", price: 319, minutes: 20,
      url: "https://www.ikea.com/ma/fr/p/vittsjoe-table-pour-ordinateur-portable-brun-noir-verre-00250249/",
      pdf: "https://www.ikea.com/ma/fr/assembly_instructions/vittsjoe-table-pour-ordinateur-portable-brun-noir-verre__AA-2535083-1-101.pdf",
      en: { kind: "Laptop table", dims: "35 × 55 × 65 cm", level: "Easy", chips: ["Which screw goes where?", "The table wobbles", "How do the bumpers go on?"] },
      tools: ["phillips"],
      finishes: [{ id: "brunnoir", color: "#4a4844", grain: 0, en: "Black-brown, glass" }],
      box: { en: [["1x", "Base frame", ""], ["4x", "Upright", ""], ["1x", "Top frame", ""], ["1x", "Glass top", "138025"], ["4x", "Adjustable foot", "122158"], ["16x", "Screw", "107616"], ["3x", "Bumper sheet", "123741"]] },
      context: "IKEA VITTSJÖ laptop table, black-brown steel and glass, 35 x 55 cm, 65 cm high, max load 15 kg. Parts: base frame, 4 upright tubes, top frame with 4 stubs, glass top 138025, 4 adjustable feet 122158, 16 screws 107616, 3 sheets of 2 bumpers 123741. Tool: Phillips screwdriver (not included). Manual: 1) screw the 4 feet into the ends of the base tubes; 2) turn the base over, push the 4 uprights onto the base sockets and fix each with 2 screws 107616; 3) push the 4 stubs of the top frame into the uprights and fix each with 2 screws; 4) stick the 6 bumpers on the top frame, lay the glass top on them, and turn the feet to level the table. Max load 15 kg.",
      partNames: { base: { en: "Base frame" }, upright: { en: "Upright" }, topframe: { en: "Top frame" }, glass: { en: "Glass top" }, foot: { en: "Adjustable foot" }, screw: { en: "Screw" }, bumper: { en: "Bumper sheet" } },
      steps: [
        { min: 2, parts: [], tools: ["hand"],
          en: { label: "Parts", title: "Lay out the parts", body: "The base frame, 4 uprights, the top frame, the glass top, 4 feet, 16 screws and 3 sheets of bumpers.", subs: ["Check the parts", "Phillips screwdriver ready"] } },
        { min: 3, tasks: 4, parts: [["4x", "foot", "122158"]], tools: ["hand"],
          en: { label: "Feet", title: "Screw the 4 feet into the base", body: "Stand the base on end and screw a foot by hand into the hole near each of the 4 tube ends, clockwise.", subs: ["Left back", "Right back", "Left front", "Right front"] } },
        { min: 6, tasks: 4, parts: [["4x", "upright"], ["8x", "screw", "107616"]], tools: ["phillips"],
          en: { label: "Uprights", title: "Fit the 4 uprights on the base", body: "Turn the base over. Push each upright onto its socket and fix it with 2 screws.", subs: ["Left back", "Left front", "Right back", "Right front"] } },
        { min: 6, tasks: 4, parts: [["1x", "topframe"], ["8x", "screw", "107616"]], tools: ["phillips"],
          en: { label: "Top", title: "Fit the top frame", body: "Push the 4 stubs of the top frame into the uprights and fix each one with 2 screws.", subs: ["Left back", "Left front", "Right back", "Right front"] } },
        { min: 3, parts: [["3x", "bumper", "123741"], ["1x", "glass", "138025"]], tools: ["hand"],
          en: { label: "Glass", title: "Add the bumpers and the glass top", body: "Stick the 6 bumpers on the top frame and lay the glass top on them. Turn the feet to level the table.", subs: ["Stick on the 6 bumpers", "Lay the glass top", "Level it with the feet"], warn: "Delicate table: don't sit on it or put heavy things on it. Max 15 kg." } },
      ],
    },
  });
  ORDER.push("vittsjo");
