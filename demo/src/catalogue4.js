  // =====================================================================
  // Catalogue batch 4: DALFRED bar stool (English-first).
  // Price and specs: IKEA Maroc product page. Manual: the official IKEA PDF AA-399492-11 for the same
  // article, served from IKEA France because IKEA Maroc doesn't host it. Read November 2026.
  // Copy sources (r5): seat, heights, 100 kg and the retightening tip from the IKEA Maroc page (Mesures, Soins);
  // parts, numbers and tools from the manual: p3 parts, p4 manual 1-2 (105251 kept, 100212 crossed out), p5 manual 3-4
  // (started by hand, key crossed out, then the key), p6 manual 5-6, p7 manual 7-8 (hammer, rubber mallet), p8 manual 9.
  // =====================================================================
  TOOLS.mallet = { en: "Rubber mallet", fr: "Maillet en caoutchouc", ar: "مطرقة ديال الكاوتشو", nf: true };
  // The Allen key reference differs per product: show the one this box contains.
  TOOLS.allenD = { en: "Allen key", fr: "Clé Allen", ar: "مفتاح ألن", ref: "100092" };
  Object.assign(PRODUCTS, {
    dalfred: {
      name: "DALFRED", ref: "AA-399492-11", article: "601.556.02", room: "cuisine", price: 799, minutes: 25,
      url: "https://www.ikea.com/ma/fr/p/dalfred-tabouret-de-bar-noir-60155602/",
      pdf: "https://www.ikea.com/fr/fr/assembly_instructions/dalfred-tabouret-de-bar-noir__AA-399492-11-2.pdf",
      en: { kind: "Bar stool", dims: "Seat Ø 30 cm · H 63–74 cm", level: "Moderate", chips: ["Which screws go into the legs?", "The stool wobbles", "How do I change the height?"] },
      tools: ["allenD", "phillips", "hammer", "mallet"],
      finishes: [{ id: "noir", color: "#2a2826", grain: 1, en: "Black" }],
      box: { en: [["4x", "Leg", ""], ["1x", "Top hub", ""], ["1x", "Foot ring", ""], ["1x", "Seat Ø 30 cm", ""], ["1x", "Seat plate", ""], ["1x", "Sleeve", ""], ["1x", "Threaded spindle", ""], ["8x", "Screw, long", "105251"], ["4x", "Screw, short", "100212"], ["5x", "Wood screw", "108443"], ["4x", "Wood screw", "105298"], ["1x", "Plug", "107675"], ["1x", "Allen key", "100092"]] },
      context: "IKEA DALFRED bar stool, black, seat diameter 30 cm, seat height adjustable 63 to 74 cm by turning the seat, tested for 100 kg, footprint 50 x 50 cm. Parts: 4 legs, a top hub, a foot ring, the seat, a metal seat plate, a sleeve, a threaded spindle, 8 long screws 105251 (legs to the hub, 2 per leg), 4 short screws 100212 (legs to the foot ring), 5 wood screws 108443 (seat plate to the seat), 4 wood screws 105298 in a separate bag (sleeve into the hub), 1 plug 107675, Allen key 100092. Tools: Phillips screwdriver, hammer, rubber mallet. Manual order: 1-2 with the hub on its side, fix the legs to the hub with the long screws (not the short ones), one pair of opposite legs, then the base turned for the other pair; 3-4 with the base upside down on its hub, lower the foot ring in between the legs, start the short screws by hand from inside the ring, then tighten them with the Allen key; 5 screw the plate under the seat, 6 fix the sleeve in the hub, 7 tap the spindle into the seat plate with a hammer, 8 tap the plug onto the spindle end with a rubber mallet, 9 screw the seat into the base and turn it to set the height. Work on a soft surface.",
      partNames: { leg: { en: "Leg" }, hub: { en: "Top hub" }, ring: { en: "Foot ring" }, seat: { en: "Seat" }, plate: { en: "Seat plate" }, sleeve: { en: "Sleeve" }, spindle: { en: "Spindle" }, long: { en: "Long screw" }, short: { en: "Short screw" }, wood: { en: "Wood screw" }, plug: { en: "Plug" } },
      steps: [
        { min: 3, parts: [], tools: ["hand"],
          en: { label: "Parts", title: "Sort the parts on a soft surface", body: "4 legs, the hub, the foot ring, the seat with its plate, the sleeve and the spindle, plus 4 kinds of screws and the plug.", subs: ["Lay a blanket or the carton down", "Separate the 8 long and 4 short Allen screws", "Keep the bag of 4 wood screws 105298 apart"], tip: "The long screws 105251 go into the hub, the short 100212 into the ring. The manual crosses out the short one for the hub." } },
        { min: 6, tasks: 4, parts: [["4x", "leg"], ["1x", "hub"], ["8x", "long", "105251"]], tools: ["allenD"],
          en: { label: "Legs", title: "Fix the 4 legs to the hub", body: "Lay the hub on its side. Hold each leg against it and drive 2 long screws through the leg with the Allen key. Fix one pair of opposite legs, then give the base a quarter turn to fix the other pair.", subs: ["Hub on its side, leg against it, holes lined up", "Drive 2 long screws 105251 per leg", "Opposite legs first, then the other pair"], do: "Long screw 105251 in the hub", dont: "Short screw 100212 here" } },
        { min: 5, tasks: 4, parts: [["1x", "ring"], ["4x", "short", "100212"]], tools: ["hand", "allenD"],
          en: { label: "Ring", title: "Fit the foot ring", body: "Stand the base upside down on its hub and lower the ring in between the legs. Start a short screw by hand from inside the ring into each leg, then tighten it with the Allen key.", subs: ["Base upside down, ring lowered in", "Start 1 short screw 100212 per leg by hand", "Tighten it with the Allen key"] } },
        { min: 4, parts: [["1x", "seat"], ["1x", "plate"], ["5x", "wood", "108443"]], tools: ["phillips"],
          en: { label: "Plate", title: "Screw the plate under the seat", body: "Lay the seat face down, centre the metal plate on it and drive the 5 wood screws.", subs: ["Seat face down on the soft surface", "Centre the plate", "Drive the 5 screws 108443"] } },
        { min: 4, parts: [["1x", "sleeve"], ["4x", "wood", "105298"], ["1x", "spindle"], ["1x", "plug", "107675"]], tools: ["phillips", "hammer", "mallet"],
          en: { label: "Spindle", title: "Sleeve in the hub, spindle in the seat", body: "Fix the sleeve in the hub with the 4 wood screws from the bag. Tap the spindle into the seat plate, then tap the plug onto its end.", subs: ["Fix the sleeve, 4 screws 105298", "Tap the spindle into the seat plate", "Tap the plug onto the spindle end"], tip: "Use the rubber mallet on the plug." } },
        { min: 3, parts: [], tools: ["hand"],
          en: { label: "Seat", title: "Screw the seat on and set the height", body: "Lower the spindle into the sleeve and turn the seat clockwise. Turn it further to raise or lower the seat between 63 and 74 cm.", subs: ["Lower the spindle into the sleeve", "Turn the seat to screw it in", "Turn to your height"], tip: "Tighten the screws again two weeks after assembly, and whenever needed.", warn: "Tested for 100 kg." } },
      ],
    },
  });
  ORDER.push("dalfred");
