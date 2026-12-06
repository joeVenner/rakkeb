  // =====================================================================
  // Catalogue batch 5: TERTIAL desk lamp (English-first).
  // Price and specs: IKEA Maroc product page. Manual: the official IKEA PDF AA-2550118-1 for the same
  // article, served from IKEA France because IKEA Maroc doesn't host it. Read November 2026.
  // The manual prints no part numbers for this lamp, so the box list has none.
  // Copy sources (r5): parts p4-5; clamp p5 step 1; wall option p5, p7 (screws dotted, not included); pin into bracket
  // p6 step 2; springs p9 step 3; shade p10 step 4; wing knobs p11; cord can't be replaced p2. Shade 17 cm, cord 1.5 m,
  // E27 max 13 W, bulb sold separately, clamp opening up to 60 mm: product page.
  // =====================================================================
  Object.assign(PRODUCTS, {
    tertial: {
      name: "TERTIAL", ref: "AA-2550118-1", article: "503.553.95", room: "chambre", price: 259, minutes: 10,
      url: "https://www.ikea.com/ma/fr/p/tertial-lampe-de-bureau-gris-fonce-50355395/",
      pdf: "https://www.ikea.com/fr/fr/assembly_instructions/tertial-lampe-de-bureau-gris-fonce__AA-2550118-1-101.pdf",
      en: { kind: "Desk lamp", dims: "Shade Ø 17 cm · cord 1.5 m", level: "Very easy", chips: ["How tight should the clamp be?", "The arm droops", "Which bulb do I need?"] },
      tools: ["hand"],
      finishes: [{ id: "gris", color: "#3d4043", grain: 0, en: "Dark grey" }],
      box: { en: [["1x", "Lamp with arm and cord", ""], ["1x", "Desk bracket", ""], ["1x", "Clamp with wing nut", ""], ["2x", "Spring", ""], ["1x", "Shade Ø 17 cm", ""]] },
      context: "IKEA TERTIAL desk lamp, dark grey, shade diameter 17 cm, 1.5 m cord, takes one E27 bulb, max 13 W, bulb sold separately. Parts: the lamp (arms, head and cord in one piece), a desk bracket, a clamp with its wing nut, 2 springs, the shade. Manual: 1) fit the clamp to the bracket and clamp it to the edge of the desk by turning the wing nut under it (or screw the bracket to a wall with 4 screws, not included); 2) push the lamp's pin down into the bracket; 3) hook the 2 springs on the arm; 4) push the shade onto the head and turn it to lock. The wing knobs at the shade joint and the base joint adjust those joints. A screwdriver is only needed for the wall option. The clamp opens up to 60 mm. The cord can't be replaced: if it is damaged, the lamp must be scrapped.",
      partNames: { lamp: { en: "Lamp" }, bracket: { en: "Desk bracket" }, clamp: { en: "Clamp" }, spring: { en: "Spring" }, shade: { en: "Shade" } },
      steps: [
        { min: 1, parts: [], tools: ["hand"],
          en: { label: "Parts", title: "Unpack the lamp and the small parts", body: "The lamp with its arm and cord, the desk bracket, the clamp, 2 springs and the shade.", subs: ["Unpack the lamp and lay it flat", "Find the bracket, the clamp and the 2 springs"], tip: "No tools needed for a desk. A screwdriver only if you fix it to a wall." } },
        { min: 3, parts: [["1x", "bracket"], ["1x", "clamp"]], tools: ["hand"],
          en: { label: "Clamp", title: "Clamp the bracket to the desk", body: "Slide the clamp onto the bracket, hook it over the desk edge and turn the wing nut until it holds firm.", subs: ["Fit the clamp to the bracket", "Hook it over the desk edge", "Turn the wing nut until it's firm"] } },
        { min: 1, parts: [["1x", "lamp"]], tools: ["hand"],
          en: { label: "Lamp", title: "Drop the lamp into the bracket", body: "Push the pin at the bottom of the arm straight down into the bracket.", subs: ["Line the pin up with the bracket", "Push it all the way down"] } },
        { min: 4, tasks: 2, parts: [["2x", "spring"]], tools: ["hand"],
          en: { label: "Springs", title: "Hook the 2 springs on the arm", body: "Each spring is hooked at the elbow. Pull its free end along the upper arm, past the stud, and hook it on.", subs: ["Hook the first spring", "Hook the second spring"] } },
        { min: 1, parts: [["1x", "shade"]], tools: ["hand"],
          en: { label: "Shade", title: "Twist the shade on and fit a bulb", body: "Push the shade onto the head and turn it until it locks. Screw in an E27 bulb of max 13 W.", subs: ["Push the shade onto the head", "Turn it to lock", "Fit an E27 bulb, max 13 W"], tip: "Turn the wing knobs at the shade and base joints to adjust them.", warn: "Bulb sold separately." } },
      ],
    },
  });
  ORDER.push("tertial");
