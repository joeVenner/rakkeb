  // =====================================================================
  // Catalogue additions (English-first; FR / Darija to follow with the language switch).
  // Sources: IKEA Maroc product pages and assembly PDFs, read November 2026.
  // =====================================================================
  Object.assign(PRODUCTS, {
    // GLADOM copy sources (manual AA-2544925-1; product page): p2 "Delicate table, do not sit on it", max 10 kg; p4 parts
    // (Allen key 100006, 1x 123451, 3x 122202) and manual 1 (the long screw at the top crossing, the short one crossed out);
    // manual 2 bottom crossing; manual 3 ring, 2x 122202, tab flat vs tilted; manual 4 tray. Removable tray for serving and
    // "check the fixings regularly": product page. Minutes are our estimates.
    gladom: {
      name: "GLADOM", ref: "AA-2544925-1", article: "504.119.90", room: "chambre", price: 249, minutes: 10,
      url: "https://www.ikea.com/ma/fr/p/gladom-table-plateau-noir-50411990/",
      pdf: "https://www.ikea.com/ma/fr/assembly_instructions/gladom-table-plateau-noir__AA-2544925-1-101.pdf",
      en: { kind: "Tray table", dims: "Ø 45 × H 53 cm", level: "Easy", chips: ["Which screw goes on top?", "The table wobbles", "The ring won't sit flat"] },
      tools: ["allen"],
      finishes: [{ id: "noir", color: "#2b2a29", grain: 0, en: "Black" }],
      box: { en: [["2x", "Leg frame", ""], ["1x", "Ring", ""], ["1x", "Tray Ø 45 cm", ""], ["1x", "Screw, long", "123451"], ["3x", "Screw, short", "122202"], ["1x", "Allen key", "100006"]] },
      context: "IKEA GLADOM tray table, black steel, tray diameter 45 cm, height 53 cm, max load on the tray 10 kg. Parts: 2 leg frames that cross (each is 2 legs joined by a top and a bottom bar), 1 ring, 1 removable tray, 1 long screw (123451) for the top crossing, 3 short screws (122202): 1 for the bottom crossing and 2 to fix the ring, 1 Allen key (100006). The manual warns: use the long screw 123451 at the top, not a short one; the ring tabs must lie flat on the bars. Delicate table: do not sit on it.",
      partNames: { vlong: { en: "Long screw" }, vshort: { en: "Short screw" }, ring: { en: "Ring" }, tray: { en: "Tray" }, frame: { en: "Leg frame" } },
      steps: [
        { min: 1, parts: [], tools: ["allen"],
          en: { label: "Parts", title: "Unpack and sort the screws", body: "2 leg frames, the ring, the tray, 1 long screw, 3 short screws and the Allen key.", subs: ["Unpack every part", "Set the long screw 123451 apart", "Count 3 short screws 122202"], tip: "The long screw is the only one that goes at the top crossing." } },
        { min: 2, parts: [["2x", "frame"], ["1x", "vlong", "123451"]], tools: ["allen"],
          en: { label: "Top", title: "Cross the frames and screw the top", body: "Set the two frames across each other so the top bars cross, then drive the long screw through the top crossing with the Allen key.", subs: ["Cross the two frames", "Line up the holes at the top crossing", "Tighten the long screw 123451"], do: "Long screw 123451 at the top", dont: "A short screw 122202 here" } },
        { min: 2, parts: [["1x", "vshort", "122202"]], tools: ["allen"],
          en: { label: "Bottom", title: "Screw the bottom crossing", body: "Drive one short screw through the bottom crossing with the Allen key.", subs: ["Line up the bottom holes", "Tighten the short screw 122202"] } },
        { min: 4, tasks: 2, parts: [["1x", "ring"], ["2x", "vshort", "122202"]], tools: ["allen"],
          en: { label: "Ring", title: "Fix the ring on top", body: "Lower the ring onto the top bars and fix it with 2 short screws through its tabs.", subs: ["Lower the ring onto the frame", "Press each tab flat on its bar", "Tighten the 2 short screws"], do: "Tab lying flat on the bar", dont: "Tab tilted or caught on the edge" } },
        { min: 1, parts: [["1x", "tray"]], tools: ["hand"],
          en: { label: "Tray", title: "Drop the tray on", body: "Set the tray on the ring. It lifts off whenever you need it as a serving tray.", subs: ["Set the tray on the ring", "Check the screws now and then and tighten them if needed"], tip: "The tray is loose on purpose: lift it off to serve.", warn: "Delicate table: don't sit on it. Max 10 kg on the tray." } },
      ],
    },
    // LACK shelf copy sources (manual AA-24442-15; product page): p2 wall screws and plugs not included; p5 tools (Phillips
    // screwdriver, pencil, spirit level; no drill drawn); p6 rail 139394, 2x 109053/109054; p7 manual 1 level and 5 marks,
    // manual 2 five pan-head screws (countersunk crossed out); p8 manual 3 slide on, manual 4 two locking screws from
    // below. Max load 10 kg, 110 x 26 x 5 cm: product page. The drill step is ours (plugs need holes); the owner decides.
    lackshelf: {
      name: "LACK", ref: "AA-24442-15", article: "902.821.80", room: "salon", price: 229, minutes: 20,
      url: "https://www.ikea.com/ma/fr/p/lack-etagere-murale-blanc-90282180/",
      pdf: "https://www.ikea.com/ma/fr/assembly_instructions/lack-etagere-murale-blanc__AA-24442-15-101.pdf",
      en: { kind: "Wall shelf", dims: "110 × 26 × 5 cm", level: "Moderate", chips: ["Which wall screws do I need?", "The shelf tilts forward", "The rods won't go in"] },
      tools: ["phillips", "pencil", "level", "drill"],
      finishes: [{ id: "blanc", color: "#f2efe8", grain: 0, en: "White" }],
      box: { en: [["1x", "Shelf 110 × 26 cm", ""], ["1x", "Mounting rail with rods", "139394"], ["2x", "Locking screw", "109053"]] },
      context: "IKEA LACK wall shelf, white, 110 x 26 cm, 5 cm thick, hidden mounting. Parts: 1 shelf, 1 metal mounting rail with 2 rods (139394), 2 locking screws (109053 or 109054). Wall screws and plugs are NOT included: 5 are needed, pan-head (the manual crosses out countersunk heads), chosen for the wall type. Max load 10 kg (product page). Tools drawn in the manual: screwdriver, pencil, spirit level. The manual draws no drill, but the wall plugs it mentions go into drilled holes.",
      partNames: { rail: { en: "Mounting rail" }, shelf: { en: "Shelf" }, lock: { en: "Locking screw" }, wall: { en: "Wall screw" } },
      steps: [
        { min: 2, parts: [], tools: ["phillips", "pencil", "level", "drill"], // r11: the p5 tools page draws the Phillips screwdriver too
          en: { label: "Parts", title: "Check the parts and your wall", body: "1 shelf, 1 mounting rail with 2 rods and 2 locking screws. You also need 5 wall screws with plugs that suit your wall.", subs: ["Unpack the shelf and rail", "Find the 2 locking screws", "Get 5 pan-head wall screws and plugs"], warn: "Wall screws and plugs are not included." } },
        { min: 4, parts: [["1x", "rail", "139394"]], tools: ["level", "pencil"],
          en: { label: "Mark", title: "Level the rail and mark 5 holes", body: "Hold the rail against the wall with the rods pointing out, set the spirit level on it and mark the 5 holes with a pencil.", subs: ["Hold the rail at the height you want", "Check it's level", "Mark the 5 holes"] } },
        { min: 9, tasks: 5, parts: [["1x", "rail", "139394"], ["5x", "wall"]], tools: ["drill", "phillips"],
          en: { label: "Rail", title: "Drill and screw the rail to the wall", body: "Drill the 5 marks, fit the plugs and screw the rail on through its 5 holes.", subs: ["Drill the 5 holes", "Fit the plugs", "Screw the rail on, 5 screws"], do: "Pan-head screws", dont: "Countersunk screws" } },
        { min: 2, parts: [["1x", "shelf"]], tools: ["hand"],
          en: { label: "Slide", title: "Slide the shelf onto the rods", body: "Line the two holes in the back of the shelf up with the rods and push it all the way to the wall.", subs: ["Line up the holes with the rods", "Push until it touches the wall"] } },
        { min: 3, tasks: 2, parts: [["2x", "lock", "109053"]], tools: ["phillips"],
          en: { label: "Lock", title: "Lock it with 2 screws from below", body: "Drive the 2 locking screws up through the underside into the rods.", subs: ["Find the 2 holes underneath", "Drive both locking screws"], warn: "Max load 10 kg." } },
      ],
    },
  });
  ORDER.push("gladom", "lackshelf");
