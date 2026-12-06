  // =====================================================================
  // Catalogue batch 14: HYLLIS shelving unit (English-first).
  // Price and specs: IKEA Maroc product page. Manual: the official IKEA PDF AA-1001159-11, hosted by IKEA Maroc.
  // Read November 2026. Copy check (v126): 60 x 27 x 140 cm, galvanised steel, 25 kg per shelf, 379 DH from the product
  // page. Manual: tip-over warning and wall screws not included p2, Phillips and level p5, caps and 8 screws p6 (1-2),
  // 8 + 8 screws then the turn and 8 more p7 (3-4), stand up, 32x tighten, 2 wall screws under the top p8 (5). The drill
  // isn't drawn: the wall plug in p8's inset needs a hole.
  // =====================================================================
  Object.assign(PRODUCTS, {
    hyllis: { rev: 125, // rev: steps rebuilt in v125, so progress saved before means other work (state.js stepSig)
      name: "HYLLIS", ref: "AA-1001159-11", article: "002.785.78", room: "cuisine", price: 379, minutes: 30,
      url: "https://www.ikea.com/ma/fr/p/hyllis-etagere-interieur-exterieur-00278578/",
      pdf: "https://www.ikea.com/ma/fr/assembly_instructions/hyllis-etagere-interieur-exterieur__AA-1001159-11-101.pdf",
      en: { kind: "Shelving unit", dims: "60 × 27 × 140 cm", level: "Easy", chips: ["Which way do the shelves go?", "It wobbles", "Do I fix it to the wall?"] },
      tools: ["phillips", "pencil", "level", "drill"],
      finishes: [{ id: "galv", color: "#c3c7c9", grain: 0, en: "Galvanised steel" }],
      box: { en: [["4x", "Upright", ""], ["4x", "Shelf", ""], ["4x", "Foot cap", "157476"], ["32x", "Screw", "190018"]] },
      context: "IKEA HYLLIS shelving unit, galvanised steel, indoor and outdoor, 60 x 27 x 140 cm, max 25 kg per shelf. Parts: 4 angled uprights, 4 shelves, 4 foot caps 157476, 32 screws 190018. Tool shown in the manual: Phillips screwdriver. For the wall: a spirit level, a pencil, a drill, and 2 screws and plugs for your wall. Manual AA-1001159-11: 1) push a foot cap 157476 onto the end of each upright; 2) with the unit lying down, stand the 4 shelves between 2 uprights and fix them with 8 screws; 3) lay the other 2 uprights on top and fix them with screws; 4) turn the unit over and fix 8 more screws; 5) stand it up, tighten all 32 screws, and fix it to the wall: check it is upright with a spirit level against its side, mark the wall through the holes in the 2 back uprights just under the top shelf, drill, and screw through the uprights into the wall. The manual warns that furniture can tip over and must be attached to the wall; screws and plugs for the wall are not included, choose them for your wall material.",
      partNames: { upright: { en: "Upright" }, shelf: { en: "Shelf" }, cap: { en: "Foot cap" }, screw: { en: "Screw" } },
      steps: [
        { min: 2, parts: [], tools: ["hand"],
          en: { label: "Parts", title: "Lay out the parts", body: "4 uprights, 4 shelves, 4 foot caps and 32 screws.", subs: ["Check the parts", "Phillips screwdriver ready"] } },
        { min: 3, tasks: 4, parts: [["4x", "cap", "157476"]], tools: ["hand"],
          en: { label: "Caps", title: "Push a foot cap onto each upright", body: "Push a foot cap onto the end of each upright.", subs: ["First upright", "Second upright", "Third upright", "Fourth upright"] } },
        { min: 7, tasks: 4, parts: [["2x", "upright"], ["4x", "shelf"], ["8x", "screw", "190018"]], tools: ["phillips"],
          en: { label: "Back", title: "Fix the shelves between 2 uprights", body: "Lay 2 uprights on the floor and stand the 4 shelves on edge between them. Fix each shelf with 2 screws.", subs: ["Bottom shelf", "Second shelf", "Third shelf", "Top shelf"] } },
        { min: 9, tasks: 4, parts: [["2x", "upright"], ["16x", "screw", "190018"]], tools: ["phillips"],
          en: { label: "Front", title: "Fix the other 2 uprights on top", body: "Lay the other 2 uprights on the shelves and fix them with 16 screws.", subs: ["Bottom shelf", "Second shelf", "Third shelf", "Top shelf"] } },
        { min: 5, tasks: 4, parts: [["8x", "screw", "190018"]], tools: ["phillips"],
          en: { label: "Turn", title: "Turn it over and fix 8 more screws", body: "Turn the unit over and fix each shelf with 2 screws.", subs: ["Bottom shelf", "Second shelf", "Third shelf", "Top shelf"] } },
        { min: 4, tasks: 2, parts: [], tools: ["phillips", "pencil", "level", "drill"],
          en: { label: "Stand", title: "Stand it up and fix it to the wall", body: "Stand the unit up and tighten all 32 screws. Then hold a spirit level against its side, mark the wall through the 2 back uprights just under the top shelf, drill, and fix it with 2 screws through the uprights. Max 25 kg per shelf.", subs: ["Stand it up, tighten all 32 screws", "Fix it to the wall"], warn: "It can tip over. Fix it to the wall. Screws and plugs for the wall are not included: choose them for your wall material." } },
      ],
    },
  });
  ORDER.push("hyllis");
