  // =====================================================================
  // Catalogue batch 6: NISSAFORS utility cart (English-first).
  // Price and specs: IKEA Maroc product page. Manual: the official IKEA PDF AA-2556125-2 for the same
  // article, served from IKEA France because IKEA Maroc doesn't host it. Read November 2026.
  // Copy sources (r5): size, 4 kg per tray and 12 kg in total from the IKEA Maroc page; p2 rug and parts, p3 the 3 trays
  // (the bottom one deep), p4 manual 1-3 and p5 manual 4 ("Click!"), p5 manual 5 (8x, heads left proud), p6 manual 6
  // (turn, 8x), p7 manual 7 (16x, heads flat), p8 manual 8 (castors click in).
  // r12: page 2 prints 2 numbers under the screw and each click part (190419 / 10051663, 10050916 / 10005471,
  // 10050917 / 10005485), the castor 1 (10123135); the box list and the context give both, as KNARREVIK does.
  // r13: p3's inset draws each end rim as an L, its lip under the base's edge; the click sleeve goes through both. The lip
  // is hidden under the base, so it isn't modelled (Yassir's decision 3): step 2's copy names it instead.
  // =====================================================================
  TOOLS.allenN = { en: "Allen key", fr: "Clé Allen", ar: "مفتاح ألن", ref: "190094" };
  Object.assign(PRODUCTS, {
    nissafors: { rev: 125, // rev: steps rebuilt in v125, so progress saved before means other work (state.js stepSig)
      name: "NISSAFORS", ref: "AA-2556125-2", article: "106.029.82", room: "cuisine", price: 299, minutes: 30,
      url: "https://www.ikea.com/ma/fr/p/nissafors-desserte-noir-10602982/",
      pdf: "https://www.ikea.com/fr/fr/assembly_instructions/nissafors-desserte-noir__AA-2556125-2-101.pdf",
      en: { kind: "Utility cart", dims: "50.5 × 19 × 67 cm", level: "Easy", chips: ["The clips won't click", "Which way do the trays go?", "The wheels won't go in"] },
      tools: ["allenN"],
      finishes: [{ id: "noir", color: "#4d4c49", grain: 0, en: "Black" }],
      box: { en: [["2x", "End frame", ""], ["3x", "Tray base", ""], ["12x", "Tray rim", ""], ["2x", "Castor", "10123135"], ["16x", "Screw", "190419 / 10051663"], ["18x", "Click fastener", "10050916 / 10005471"], ["18x", "Click cap", "10050917 / 10005485"], ["1x", "Allen key", "190094"]] },
      context: "IKEA NISSAFORS utility cart, black steel, 50.5 x 19 x 67 cm, max 4 kg per tray, 12 kg in total. Parts: 2 end frames (one with the handle, the other takes the castors), 3 tray bases with their rims (the top tray's base is perforated, the bottom tray is a deep box), 2 castors 10123135, 16 screws 190419 (or 10051663), 18 two-part click fasteners (sleeve 10050916 or 10005471, cap 10050917 or 10005485), Allen key 190094. Manual: 1) build each tray: slide the 2 end rims onto the base, push the 2 side rims on and fix the rims with click fasteners, 2 for the end rims and 4 for the side rims, each a sleeve 10050916 pushed through the base into the rim's lip under the base's edge (p3 inset), and a cap 10050917 pressed into the sleeve until it clicks; 2) lay the end frame without the handle flat on the floor and stand the 3 trays on end on it, the deep one, the middle one, then the perforated one, 8 screws from inside the trays into the frame, not fully tight; 3) turn the cart over onto the handle frame laid on the floor, 8 more screws, then tighten all 16 with the Allen key; 4) turn the cart upside down and push the 2 castors into the legs at the end without the handle until they click. Work on a rug or the carton so the paint doesn't scratch.",
      partNames: { frame: { en: "End frame" }, tray: { en: "Tray" }, castor: { en: "Castor" }, screw: { en: "Screw" }, clip: { en: "Click fastener" }, cap: { en: "Click cap" } },
      steps: [
        { min: 3, parts: [], tools: ["hand"],
          en: { label: "Parts", title: "Lay the parts out on the carton", body: "2 end frames, 3 tray bases and their rims, 2 castors, 16 screws, 18 click fasteners and the Allen key.", subs: ["Flatten the carton as a work mat", "Sort the rims next to each tray base", "Count 16 screws and 18 click fasteners"], tip: "The deep rims belong to the bottom tray." } },
        { min: 12, tasks: 3, parts: [["3x", "tray"], ["18x", "clip", "10050916"], ["18x", "cap", "10050917"]], tools: ["hand"],
          en: { label: "Trays", title: "Build the 3 trays", body: "Slide the end rims onto each base and fix them with 2 click fasteners, then push the side rims on and fix them with 4. Each fastener is a sleeve pushed through the base into the rim's lip under it, then a cap pressed into the sleeve until it clicks.", subs: ["Top tray", "Middle tray", "Bottom tray (the deep one)"], do: "You hear the click" } },
        { min: 6, parts: [["1x", "frame"], ["8x", "screw", "190419"]], tools: ["allenN"],
          en: { label: "Side", title: "Screw the trays to the first frame", body: "Lay the end frame without the handle flat, stand the 3 trays on end on it in order and drive 8 screws from inside the trays. Leave them a little loose.", subs: ["Lay the frame without the handle flat", "Stand the deep, middle and top trays on end on it", "Drive the 8 screws, not fully tight"], do: "Screw heads not fully down", dont: "Screw heads tightened flat" } },
        { min: 6, parts: [["1x", "frame"], ["8x", "screw", "190419"]], tools: ["allenN"],
          en: { label: "Close", title: "Add the second frame and tighten all 16", body: "Turn the cart over onto the handle frame, drive 8 more screws, then tighten all 16.", subs: ["Turn the cart over onto the handle frame", "Drive the 8 screws", "Tighten all 16"], do: "Screw heads tightened flat", dont: "A screw head left standing out" } },
        { min: 3, tasks: 2, parts: [["2x", "castor", "10123135"]], tools: ["hand"],
          en: { label: "Castors", title: "Turn it over and click the castors in", body: "Turn the cart upside down and push a castor into each leg at the end without the handle until it clicks.", subs: ["Turn the cart upside down", "First castor", "Second castor"], warn: "Max 4 kg per tray, 12 kg in total." } },
      ],
    },
  });
  ORDER.push("nissafors");
