  // =====================================================================
  // Catalogue batch 16: TEODORES chair (English-first).
  // Price and specs: IKEA Maroc product page (903.509.37, white), read 2026-11-09: 499 DH; 46 x 54 x 80 cm; seat 40 cm
  // wide, 37 cm deep, 45 cm high; steel frame (legs, crossbars), polypropylene seat and backrest. The Maroc page links no
  // assembly PDF: the manual is the ikea.com/fr PDF of the same article, AA-1968887-18.
  // Copy sources: tools p2 (Phillips screwdriver, scissors); parts p3; manual 1 p4 (2 strips cut apart with scissors,
  // square and circle marks, click); manual 2 p5 (4x 10117292, key 108490); manual 3-4 p6 (backrest onto the posts);
  // manual 5 p7 and 6 p8 (2x 100104 each, turned in by hand, the head left with a gap, flush crossed out); manual 7 p8
  // (2x 109544 with a Phillips screwdriver; 121760 and a drill crossed out); manual 8 p9 (4x 100104 tightened with key
  // 100001, head flush; info panel: the chair standing on all 4 feet, one foot off the floor crossed out); manual 9-10 p10
  // (seat hooked on at the front, pressed down, 4 pegs); manual 11 p11 (4x 139369 + 121760, Phillips, drill crossed
  // out). Product page: stack up to 6, indoor use only, tighten the screws again 2 weeks after assembly and when needed.
  // Step minutes are our estimates.
  // =====================================================================
  TOOLS.allenT = { en: "Allen key", fr: "Clé Allen", ar: "مفتاح ألن", ref: "108490" };
  TOOLS.scissors = { en: "Scissors", fr: "Ciseaux", ar: "مقص", nf: true };
  Object.assign(PRODUCTS, {
    teodores: {
      name: "TEODORES", ref: "AA-1968887-18", article: "903.509.37", room: "cuisine", price: 499, minutes: 30,
      url: "https://www.ikea.com/ma/fr/p/teodores-chaise-blanc-90350937/",
      pdf: "https://www.ikea.com/fr/fr/assembly_instructions/teodores-chaise-blanc__AA-1968887-18-101.pdf",
      en: { kind: "Chair", dims: "46 × 54 × 80 cm · seat 45 cm high", level: "Easy", chips: ["Which strip goes on which frame?", "The chair rocks", "Can I stack them?"] },
      tools: ["allenT", "allenK", "phillips", "scissors"],
      finishes: [{ id: "blanc", color: "#f1efea", grain: 0, en: "White" }],
      box: { en: [["2x", "Side frame", ""], ["2x", "Back leg", ""], ["1x", "Backrest", ""], ["1x", "Seat", ""], ["1x", "Rear crossbar", ""], ["1x", "Front crossbar", ""], ["2x", "Plastic strip", ""],
        ["4x", "Bolt", "100104"], ["4x", "Connector bolt", "10117292"], ["4x", "Screw", "121760"], ["2x", "Screw", "109544"], ["4x", "Spacer", "139369"], ["1x", "Allen key", "108490"], ["1x", "Allen key", "100001"]] },
      context: "IKEA TEODORES chair, white: powder-coated steel frame, polypropylene seat and backrest. 46 cm wide, 54 cm deep, 80 cm high; the seat is 40 cm wide, 37 cm deep and 45 cm high. Stacks up to 6 chairs; indoor use only. Parts: 2 side frames (front leg, seat rail and a short post in one bent tube), 2 back legs, the backrest, the seat, a curved rear crossbar, a straight front crossbar, 2 plastic strips joined together, 4 bolts 100104, 4 connector bolts 10117292, 4 screws 121760, 2 screws 109544, 4 spacers 139369, Allen keys 108490 and 100001. Tools: a Phillips screwdriver and scissors (not included). Manual AA-1968887-18: 1) cut the 2 strips apart with scissors and click one onto the holes at the top end of each side frame, the strip marked with a square on one frame and the strip marked with a circle on the other; 2) fix a back leg to the outside of each frame's top end with 2 connector bolts 10117292, using Allen key 108490; 3) slide the backrest down onto the first back post; 4) fit the second back post into the backrest's other channel; 5) push the rear crossbar up between the seat rails and turn a bolt 100104 in by hand through each rail, leaving a gap under the head; 6) the same for the front crossbar; 7) fix the backrest to the back posts with 2 screws 109544 and a Phillips screwdriver (not the screws 121760, no drill); 8) tighten the 4 bolts flush with Allen key 100001; the manual shows the chair standing on all 4 feet on the floor, and a chair with one foot off the floor crossed out; 9) hook the seat's front edge onto the front crossbar; 10) press the seat down at the back until its 4 pegs go into the holes in the rails; 11) with the chair upside down, drive 4 screws 121760, each through a spacer 139369, into the seat with a Phillips screwdriver (no drill). The manual turns the chair over on a table; here it lies upside down on the floor. Care (product page): tighten the screws again 2 weeks after assembly, and when needed.",
      partNames: { frame: { en: "Side frame" }, leg: { en: "Back leg" }, back: { en: "Backrest" }, seat: { en: "Seat" }, rearbar: { en: "Rear crossbar" }, frontbar: { en: "Front crossbar" }, strip: { en: "Plastic strip" },
        bolt: { en: "Bolt" }, connector: { en: "Connector bolt" }, screw: { en: "Screw" }, spacer: { en: "Spacer" } },
      steps: [
        { min: 2, parts: [], tools: ["hand"],
          en: { label: "Parts", title: "Lay the parts out", body: "2 side frames, 2 back legs, the backrest, the seat, 2 crossbars, the 2 plastic strips, the fittings and the 2 Allen keys.", subs: ["Lay the parts out", "Keep the 2 Allen keys apart: each one has its own step"] } },
        { min: 3, tasks: 2, parts: [["2x", "strip"]], tools: ["scissors", "hand"],
          en: { label: "Strips", title: "Click a strip onto each side frame", body: "Cut the 2 strips apart with scissors. Lay the side frames flat and press a strip onto the holes at the top end of each frame until it clicks: the strip marked with a square on one frame, the strip marked with a circle on the other.", subs: ["Strip with the square", "Strip with the circle"], tip: "The strips come joined: cut them apart first." } },
        { min: 6, tasks: 2, parts: [["2x", "leg"], ["4x", "connector", "10117292"]], tools: ["allenT"],
          en: { label: "Back legs", title: "Fix a back leg to each side frame", body: "Stand each side frame up and set a back leg against the outside of its top end. Drive 2 connector bolts 10117292 through the frame into the back leg with Allen key 108490.", subs: ["First side, 2 connector bolts", "Second side, 2 connector bolts"] } },
        { min: 3, parts: [["1x", "back"]], tools: ["hand"],
          en: { label: "Backrest", title: "Slide the backrest onto the back posts", body: "The backrest has a channel at each side. Slide it down over the tops of the 2 back legs until it stops.", subs: ["Line the channels up over the posts", "Push the backrest down to the end"] } },
        { min: 3, parts: [["1x", "rearbar"], ["2x", "bolt", "100104"]], tools: ["hand"],
          en: { label: "Rear crossbar", title: "Fit the rear crossbar", body: "Push the curved crossbar up between the seat rails, near the back legs. Turn a bolt 100104 by hand through each rail into the crossbar's end. Don't tighten yet.", subs: ["Push the crossbar up between the rails", "Turn a bolt in on each side"], do: "A gap left under the head", dont: "Head screwed in flush" } },
        { min: 3, parts: [["1x", "frontbar"], ["2x", "bolt", "100104"]], tools: ["hand"],
          en: { label: "Front crossbar", title: "Fit the front crossbar", body: "Push the straight crossbar up between the seat rails, near the front legs, and turn a bolt 100104 by hand through each rail into its end. Don't tighten yet.", subs: ["Push the crossbar up between the rails", "Turn a bolt in on each side"], do: "A gap left under the head", dont: "Head screwed in flush" } },
        { min: 2, parts: [["2x", "screw", "109544"]], tools: ["phillips"],
          en: { label: "Back screws", title: "Screw the backrest to the back posts", body: "Drive a screw 109544 through the back of the backrest into each back post with a Phillips screwdriver.", subs: ["Left post", "Right post"], do: "Screw 109544, countersunk head", dont: "Screw 121760 or a drill" } },
        { min: 2, parts: [["4x", "bolt", "100104"]], tools: ["allenK"],
          en: { label: "Tighten", title: "Tighten the 4 crossbar bolts", body: "With the chair standing on its 4 feet, tighten the 4 bolts 100104 with Allen key 100001.", subs: ["Left side, 2 bolts", "Right side, 2 bolts"], do: "Head flush with the rail", dont: "Head left standing out", tip: "The manual draws the chair standing on all 4 feet on the floor; a chair with one foot off the floor is crossed out." } },
        { min: 2, parts: [["1x", "seat"]], tools: ["hand"],
          en: { label: "Seat", title: "Hook the seat on and press it down", body: "Hook the front edge of the seat onto the front crossbar, then lower the back of the seat and press it down until its 4 pegs go into the holes in the seat rails.", subs: ["Hook the front edge onto the front crossbar", "Press the back down: 4 pegs in their holes"] } },
        { min: 4, parts: [["4x", "spacer", "139369"], ["4x", "screw", "121760"]], tools: ["phillips"],
          en: { label: "Seat screws", title: "Screw the seat on from underneath", body: "Turn the chair upside down. Put a spacer 139369 in each of the 4 holes under the seat rails and drive a screw 121760 through each one into the seat with a Phillips screwdriver.", subs: ["Turn the chair upside down", "4 spacers in the holes", "4 screws, one through each spacer"], dont: "A drill", tip: "Tighten the screws again 2 weeks after assembly, and when needed (product page)." } },
      ],
    },
  });
  ORDER.push("teodores");
