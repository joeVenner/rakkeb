  // =====================================================================
  // Catalogue batch 18: BILLY bookcase 40 × 28 × 106 cm (English-first).
  // Price and specs: IKEA Maroc product page (read 2026-11-09: 699 DH, 40 x 28 x 106 cm, 14 kg per shelf, article
  // 105.220.37, white). Manual: the official IKEA PDF AA-2287622-4, hosted by IKEA Maroc.
  // Copy sources: p2 tip-over warning, wall screws and plugs not included; p6 tools (flat and Phillips screwdrivers,
  // pencil, hammer; no step draws the hammer, so no step lists it); p7 parts; p8 manual 1 (12 dowels into 3 boards) and
  // 2 (8 cam bolts, Phillips); p9 manual 3 (boards onto one side, insets: which way round each board goes) and 4 (4 cam
  // locks, flat screwdriver); p10 manual 5-6 (second side, 4 cam locks); p11 manual 7 (back slid in from the bottom end,
  // 2 plugs 151706 then 2 pins 151705, then the stand-up arrow); p12 tip-over panel, manual 8 (pencil line on the wall
  // through the back's 2 notches) and 9 (2 brackets 106989 to the wall, a washer each); p13 manual 10 (pushed back, the
  // bracket arm under the top) and 11 (screw 109041 and a washer up into the top, Phillips); p14 manual 12 (8 shelf
  // supports 131372 by hand) and 13 (2 shelves onto them). The step 9 inset prints the washer as 101823; the parts page
  // (p7) prints 100823 for the 4 washers, and the box row keeps the parts page's number. Minutes are our estimates (the
  // manual gives none). No do / don't is given: manual 3's crossed-out insets are named in step 3's tip instead.
  // =====================================================================
  Object.assign(PRODUCTS, {
    billy40: {
      name: "BILLY", ref: "AA-2287622-4", article: "105.220.37", room: "salon", price: 699, minutes: 40,
      url: "https://www.ikea.com/ma/fr/p/billy-bibliotheque-blanc-10522037/",
      pdf: "https://www.ikea.com/ma/fr/assembly_instructions/billy-bibliotheque-blanc__AA-2287622-4-101.pdf",
      en: { kind: "Bookcase", dims: "40 × 28 × 106 cm", level: "Easy", chips: ["Which way round do the boards go?", "How do I fix it to the wall?", "How much can a shelf hold?"] },
      tools: ["flat", "phillips", "pencil", "hammer"],
      finishes: [{ id: "blanc", color: "#f2efe8", grain: 0, en: "White" }],
      box: { en: [["2x", "Side", ""], ["1x", "Top", ""], ["1x", "Bottom shelf", ""], ["1x", "Plinth", ""], ["1x", "Back panel", ""], ["2x", "Shelf", ""],
        ["8x", "Cam bolt", "118331"], ["12x", "Dowel", "101351"], ["2x", "Pin", "151705"], ["2x", "Plug", "151706"], ["8x", "Cam lock", "119081"],
        ["8x", "Shelf support", "131372"], ["2x", "Screw", "109041"], ["4x", "Washer", "100823"], ["2x", "Wall bracket", "106989"]] },
      context: "IKEA BILLY bookcase, white, 40 x 28 x 106 cm (W x D x H), max 14 kg per shelf, 699 DH. Parts: 2 sides, the top, the bottom shelf, the plinth, the hardboard back panel, 2 loose shelves, 8 cam bolts 118331, 12 dowels 101351, 2 plugs 151706, 2 pins 151705, 8 cam locks 119081, 8 shelf supports 131372, 2 screws 109041, 4 washers 100823, 2 wall brackets 106989. Tools the manual draws: flat and Phillips screwdrivers, pencil, hammer. Manual AA-2287622-4: 1) push 12 dowels into the ends of the top, the bottom shelf and the plinth; 2) screw 8 cam bolts into the 2 sides with a Phillips screwdriver; 3) lay one side flat and push the bottom shelf, the plinth and the top onto it (the insets show which way round each board goes); 4) push in 4 cam locks and turn them with a flat screwdriver; 5) put the second side on top; 6) 4 more cam locks; 7) with the bookcase on its front, slide the back panel into the grooves from the bottom end, push in 2 plugs and then a pin into each, and stand the bookcase up; 8) stand it against the wall and draw a pencil line on the wall through the 2 notches at the top of the back; 9) move it away and screw the 2 wall brackets to the wall at the lines, each with a washer; 10) push it back so the bracket arms go under the top; 11) screw each bracket to the top with a screw 109041 and a washer, Phillips; 12) push in 8 shelf supports by hand; 13) lay the 2 shelves on them. The manual warns that furniture can tip over and cause serious or fatal crushing injuries, so it must be fixed to the wall. Wall screws and plugs are not included: use ones suited to your wall, and ask a specialist if unsure.",
      partNames: { side: { en: "Side" }, top: { en: "Top" }, bottom: { en: "Bottom shelf" }, plinth: { en: "Plinth" }, back: { en: "Back panel" }, shelf: { en: "Shelf" }, cbolt: { en: "Cam bolt" }, dowel: { en: "Dowel" }, pin: { en: "Pin" }, plug: { en: "Plug" }, clock: { en: "Cam lock" }, support: { en: "Shelf support" }, screw: { en: "Screw" }, washer: { en: "Washer" }, bracket: { en: "Wall bracket" } },
      steps: [
        { min: 3, parts: [], tools: ["hand"],
          en: { label: "Parts", title: "Unpack the parts", body: "2 sides, the top, the bottom shelf, the plinth, the back panel, 2 shelves and the fittings.", subs: ["Check the panels", "Count the fittings"] } },
        { min: 7, tasks: 2, parts: [["12x", "dowel", "101351"], ["8x", "cbolt", "118331"]], tools: ["phillips"],
          en: { label: "Fittings", title: "Dowels and cam bolts", body: "Push 12 dowels into the ends of the top, the bottom shelf and the plinth. Then screw 8 cam bolts into the 2 sides.", subs: ["12 dowels into the 3 boards", "8 cam bolts into the sides"] } },
        { min: 6, parts: [["1x", "top"], ["1x", "bottom"], ["1x", "plinth"], ["4x", "clock", "119081"]], tools: ["flat"],
          en: { label: "First side", title: "Fit the boards to one side", body: "Lay one side flat. Push the bottom shelf, the plinth and the top onto it, then push in 4 cam locks and turn them with a flat screwdriver.", subs: ["Bottom shelf, plinth and top onto the side", "4 cam locks"], tip: "The insets in the manual show which way round each board goes. Check the holes against them before you push a board on." } },
        { min: 5, parts: [["1x", "side"], ["4x", "clock", "119081"]], tools: ["flat"],
          en: { label: "Second side", title: "Put the second side on", body: "Lay the second side on top, then push in 4 more cam locks and turn them with a flat screwdriver.", subs: ["Second side on top", "4 cam locks"] } },
        { min: 5, parts: [["1x", "back"], ["2x", "plug", "151706"], ["2x", "pin", "151705"]], tools: ["hand"],
          en: { label: "Back", title: "Slide the back panel in", body: "Turn the bookcase onto its front. Slide the back panel into the grooves from the bottom end, push in 2 plugs, then a pin into each.", subs: ["Onto its front", "Back panel into the grooves", "2 plugs, then 2 pins"] } },
        { min: 10, tasks: 2, parts: [["2x", "bracket", "106989"], ["2x", "screw", "109041"], ["4x", "washer", "100823"]], tools: ["pencil", "phillips"],
          en: { label: "Wall", title: "Fix it to the wall", body: "Stand the bookcase up against the wall and draw a line on the wall through the 2 notches at the top of the back. Move it away and screw the 2 brackets to the wall at the lines, each with a washer. Push the bookcase back so the bracket arms go under the top, then screw each one to the top with a screw and a washer.", subs: ["Stand it up, mark the wall, 2 brackets to the wall", "Push it back, 2 screws into the top"], tip: "Wall screws and plugs are not included. Use ones suited to your wall.", warn: "Furniture that tips over can cause serious or fatal crushing injuries. Always fix it to the wall." } },
        { min: 4, tasks: 2, parts: [["8x", "support", "131372"], ["2x", "shelf"]], tools: ["hand"],
          en: { label: "Shelves", title: "Put the shelves in", body: "Push 4 shelf supports into the holes for each shelf, then lay the 2 shelves on them.", subs: ["8 shelf supports", "2 shelves"], tip: "Max 14 kg per shelf." } },
      ],
    },
  });
  ORDER.push("billy40");
