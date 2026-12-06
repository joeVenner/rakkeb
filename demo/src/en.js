  // =====================================================================
  // English layer. English is the default language; FR and Darija stay in the data for a later switch.
  // =====================================================================
  UI.en = {
    dir: "ltr", tagline: "Guided 3D assembly", search: "Search furniture", rooms: { all: "All", salon: "Living room", cuisine: "Kitchen", chambre: "Bedroom" },
    hEyebrow: "Assembly guides for IKEA furniture", hTitle: "Every part, in the right order.",
    hText: "Enter the article number from the box. Watch the piece assemble in 3D, then build it step by step with an assistant beside you.",
    hCta: "Try it with LACK", hMore: "Browse the catalogue",
    stats: [["4", "animated guides"], ["38", "parts mapped"], ["≈ 14 min", "average build"]],
    refLabel: "IKEA article number or name", refPh: "e.g. 304.499.08, LACK or table basse", refGo: "Find my guide",
    resumeEyebrow: "Pick up where you left off", resumeStep: (a, b) => `Step ${a} of ${b}`,
    refHint: "The 8-digit number is printed on the product label and on page 1 of the paper manual.",
    refFound: "Animated guide available", refOpen: "Open guide",
    refMissTitle: (r) => `No animated guide for ${r} yet`,
    refMissText: "You can still read IKEA's official instructions, and the assistant can help you through them step by step.",
    refIkea: "Find it on ikea.com", refAsk: "Ask the assistant", refMore: (n) => `Show ${n} more`, refViaBox: (n, part) => `Box ${n} (${part}) · part of this set`, refBad: "Article numbers have 8 digits, like 304.499.08.",
    scT: "Live assembly", scS: "Recreated from the official manual",
    cEyebrow: "Catalogue", cTitle: "Pieces with a 3D guide", cNote: "IKEA Morocco prices, November 2026. For reference only.",
    hwEyebrow: "How it works", hwTitle: "From the box to the last screw",
    how: [["Enter your reference", "Type the number from the box. We match it to an animated guide."], ["Follow the guide", "Each step shows the parts, the tools and the right move, animated in 3D."], ["Ask as you go", "Stuck on a screw? Ask the assistant, or send a photo of your build."]],
    quotesEyebrow: "Notes from the bench",
    quotes: [
      ["Measure twice, cut once.", "Carpenter's proverb"],
      ["The details are not the details. They make the design.", "Charles Eames"],
      ["Patience is the key to relief.", "Arabic proverb"],
      ["Slow and steady wins the race.", "Aesop"],
    ],
    card: "Assemble", badge: "3D", min: "min", none: "Nothing matches that search.", moreTitle: "Not listed yet?", moreBody: "The assistant can talk you through any IKEA piece from its manual. Animated guides cover the pieces above.", moreGo: "Ask the assistant",
    crumbsShop: "Catalogue", demo: "Demo", guide: "Guided build", hint: "Drag to rotate · pinch to zoom · double-click to reset", ringHint: "Click a red ring when that part is done",
    play: "Play", pause: "Pause", slow: "Slow motion", replay: "Replay", zoomIn: "Zoom in", zoomOut: "Zoom out", zoomReset: "Reset view",
    price: "IKEA Morocco price, Nov 2026", seeIkea: "View on ikea.com", pdf: "Official PDF manual",
    specs: { dims: "Dimensions", time: "Assembly time", tools: "Tools", level: "Difficulty" },
    finish: "Finish", inBox: "In the box", boxHint: "Click a part to find it in the 3D view.", boxHidden: "Not visible at this point. Try the demo or another step.", start: "Start the guided build", resume: "Resume at step",
    backInfo: "← Product details", stepOf: (a, n) => `Step ${a} of ${n}`, about: "≈", partsStep: "Parts for this step", tools: "Tools",
    todo: "To do", doL: "Do", dontL: "Don't", tip: "Tip", warn: "Careful", prev: "← Back", next: "Next step", finish2: "Finish",
    restart: "Start over", stepDone: "Step done", allDone: "All steps done.",
    mark: "Done ✓", count: (d, n) => `${d}/${n}`,
    aiTitle: "Rakkeb assistant", live: "Online", off: "Offline", ask: "Send", placeholder: "Ask about this step…",
    askGeneral: "Ask anything about assembling furniture…",
    hello: "I'm here for the whole build. Ask anything, or send a photo of where you are.",
    helloGeneral: "Tell me what you're building. With the article number, I can point you to the right guide.",
    offText: "Live answers turn on when this page is opened in Claude. Meanwhile, here is what this step says:",
    offGeneral: "Live answers turn on when this page is opened in Claude. Meanwhile, open a guide from the catalogue.",
    photo: "Send a photo", photoHint: "JPEG or PNG", thinking: "Thinking…", you: "You", bot: "Rakkeb",
    openChat: "Assistant", closeChat: "Close", askStep: "Ask about this step",
    denied: "The assistant isn't allowed on this page.", busy: "Too many requests. Try again in a moment.",
    failed: "Couldn't get an answer. Try again.", badImage: "That image couldn't be read. Try a JPEG or PNG.",
    noGl: "Your browser can't display 3D. The written steps still work.",
    ready: (m) => `✓ Ready in ${m}`, footL: "Rakkeb · guided assembly demo. Not affiliated with IKEA; illustrations recreated from the official manuals.",
    footR: "Prices and manuals link to ikea.com/ma.", langName: "English",
  };
  const TOOL_EN = { hand: "By hand", allen: "Allen key", phillips: "Phillips screwdriver", flat: "Flat screwdriver", wrench: "Spanner", drill: "Drill", pencil: "Pencil", level: "Spirit level" };
  Object.entries(TOOL_EN).forEach(([k, v]) => { TOOLS[k].en = v; });
  NF.en = "not included";

  /** Article numbers as printed on the box (xxx.xxx.xx) — used by the reference lookup. */
  const ARTICLES = { lack: "304.499.08", bekvam: "204.871.75", marius: "901.840.47", knagglig: "102.923.57" };

  const EN = {
    lack: {
      p: { kind: "Side table", dims: "55 × 55 × 45 cm", level: "Very easy", chips: ["The screw spins freely", "A leg isn't straight", "I'm missing a part"] },
      box: [["1x", "Tabletop 55 × 55 cm", ""], ["4x", "Leg 40 cm", ""], ["4x", "Double-ended screw", "115980"]],
      finishes: ["White", "White-stained oak effect", "Black-brown"],
      parts: { plateau: "Tabletop", vis: "Double-ended screw", pied: "Leg" },
      steps: [
        { label: "Parts", title: "Unpack and check the parts", body: "Take out the tabletop, the 4 legs and the bag of 4 screws. Everything goes together by hand.", subs: ["Unpack every part", "Count 4 legs and 4 screws"] },
        { label: "Protect", title: "Turn the top over onto something soft", body: "Lay the tabletop upside down on a rug, holes facing up.", subs: ["Put a rug down", "Flip the top so the holes show"], do: "On a rug", dont: "On tiles or a hard floor: the corners get crushed" },
        { label: "Screws", title: "Screw a double screw into each corner", body: "Turn each screw clockwise by hand until its collar touches the top.", subs: ["Start the screw straight", "Turn until the collar touches"] },
        { label: "Legs", title: "Screw on the 4 legs", body: "Set a leg on each screw and turn the leg itself until it's tight.", subs: ["Centre the leg on the screw", "Turn the leg until it meets the top", "Repeat at each corner"] /* manual p1 draws the hand turn only, no stop cue (round 5) */ },
        { label: "Done", title: "Turn the table over and place it", body: "Flip the table with both hands and stand it on its legs.", subs: ["Flip it with both hands", "Stand it on its legs"], warn: "Light-duty table: don't sit on it. Maximum load 10 kg." },
      ],
    },
    bekvam: {
      p: { kind: "Spice rack, aspen", dims: "40 × 10 × 9 cm", level: "Easy", chips: ["The wood is splitting", "Which wall plug do I need?", "The rack is tilted"] },
      box: [["2x", "Side", ""], ["1x", "Bottom", ""], ["1x", "Round rail", ""], ["4x", "Screw", "100224"], ["1x", "Allen key", "100006"]],
      finishes: ["Natural aspen", "Painted sage", "Painted ochre"],
      parts: { cote: "Side", barre: "Round rail", fond: "Bottom", vis: "Screw" },
      steps: [
        { label: "Parts", title: "Check the parts and plan the wall", body: "2 sides, 1 bottom, 1 round rail, 4 screws and the Allen key. You'll also need a pencil, a drill and 2 wall screws with plugs.", subs: ["Lay the parts on the worktop", "Pick the spot on the wall", "Get screws and plugs that suit your wall"] },
        { label: "Rail", title: "Fit the rail into the sides", body: "Lay both sides upside down, screw holes up, and push both ends of the round rail into their holes.", subs: ["Lay the sides upside down", "Push the rail in on both sides"] },
        { label: "Screws", title: "Screw the bottom on with the Allen key", body: "Lay the bottom on the upside-down frame, tighten the 4 screws with the Allen key, then turn the rack over.", subs: ["Lay the bottom on, holes lined up", "Tighten the 4 screws", "Turn the rack over"] },
        { label: "Mark", title: "Mark the wall", body: "Hold the rack against the wall and pencil a mark on the wall at the top of each side.", subs: ["Hold the rack on the wall", "Mark the top of both sides", "Take the rack down"] } /* manual 3: pencil and hand, no level (round 5) */,
        { label: "Drill", title: "Drill and fit 2 wall screws", body: "Drill at the marks, push in the plugs and drive 2 screws, leaving the heads standing out from the wall.", subs: ["Drill both holes", "Fit the plugs", "Leave the heads standing out"], do: "Round-head wall screws", dont: "Countersunk screws", warn: "Wall screws and plugs aren't included: choose them for your wall (brick, concrete, plasterboard)." },
        { label: "Hang", title: "Hang the rack", body: "Slip both slots over the screw heads and slide the rack down.", subs: ["Line up both slots", "Slide it down", "Fill it with spices"], tip: "Each side has a metal keyhole plate on its back: the screw head goes into the round opening, then the rack drops and the head sits in the slot behind the plate." },
      ],
    },
    marius: {
      p: { kind: "Stool", dims: "Ø 32 cm · H 45 cm", level: "Easy", chips: ["The stool wobbles", "The nut spins freely", "I only have a flat screwdriver"] },
      box: [["1x", "Seat Ø 32 cm", ""], ["2x", "Leg frame", ""], ["4x", "Screw", "109566"], ["4x", "Spacer", "10123077"], ["1x", "Bolt", "10004961"], ["1x", "Nut", "104875"], ["1x", "Spanner", "108184"]],
      finishes: ["White", "Black"],
      parts: { boulon: "Bolt", ecrou: "Nut", vis: "Screw", cale: "Spacer" },
      steps: [
        { label: "Parts", title: "Check the parts", body: "1 seat, 2 leg frames, 1 bolt, 1 nut, 4 screws, 4 spacers and the spanner. You'll also need a Phillips screwdriver.", subs: ["Unpack every part", "Count 4 screws and 4 spacers", "Have a Phillips screwdriver ready"], tip: "The plastic spacers have a notch: that's what sits on the tube." } /* manual p2 parts list and step 2 inset */,
        { label: "Legs", title: "Cross the frames and bolt them", body: "Cross the two frames, push the bolt through from the top and turn the nut on with the spanner, not fully tight.", subs: ["Cross the two frames", "Push the bolt through from the top", "Turn the nut on with the spanner"], do: "Square neck seated in the square hole", dont: "Bolt crooked, not seated", tip: "Don't tighten yet: that comes last." },
        { label: "Seat", title: "Screw on the seat, in order 1 to 4", body: "Lay the seat upside down, set the legs on it, put a spacer on the tube at each screw, then drive the 4 screws through them in order.", subs: ["Seat upside down", "A spacer on the tube at each screw", "Screw in order 1, 2, 3, 4"], do: "Hand screwdriver", dont: "Power drill" },
        { label: "Tighten", title: "Tighten the centre nut", body: "Tighten the middle nut firmly with the spanner in the box.", subs: ["Fit the spanner on the nut", "Tighten until the legs stop moving"], tip: "If the stool wobbles, tighten this nut again." } /* manual p4 (i) box: wobbly legs, spanner on the nut */,
        { label: "Done", title: "Turn the stool over", body: "Flip the stool and stand it on its feet.", subs: ["Flip the stool", "Check it's steady"], warn: "Tested for 110 kg. Don't stand on it." } /* manual p2: 110 kg pictogram, standing on it crossed out */,
      ],
    },
    knagglig: {
      p: { kind: "Box, pine", dims: "23 × 31 × 15 cm", level: "Moderate", chips: ["The screw won't bite", "A board sticks out", "Which bit should I use?"] },
      box: [["2x", "Side frame", ""], ["1x", "Bottom panel", ""], ["4x", "End board", ""], ["4x", "Long screw", "108363"], ["16x", "Short screw", "108560"]],
      finishes: ["Natural pine", "Walnut stain", "Chalk paint"],
      parts: { fond: "Bottom panel", montant: "Side frame", vlongue: "Long screw", latte: "End board", vcourte: "Short screw" },
      steps: [
        { label: "Parts", title: "Check the parts", body: "2 side frames, 1 bottom panel, 4 end boards, 4 long screws and 16 short ones. You need a Phillips screwdriver.", subs: ["Separate long and short screws", "Count 4 end boards", "Have the Phillips screwdriver ready"], do: "Phillips bit that fits the screw", dont: "Bit too small or too large" },
        { label: "Bottom", title: "Fit the bottom to a side frame", body: "Lay the first side frame flat and fit the bottom panel against its end posts, cleats facing out." /* r10: manual 1 lays the frame flat */, subs: ["Lay the side frame flat", "Fit the bottom panel"] },
        { label: "Frame 1", title: "Screw on the first frame", body: "Drive 2 long screws through the ends of the cleats into the frame's end posts." /* r10: manual 2 */, subs: ["Screw into the first end post", "Screw into the second end post"], do: "Phillips bit that fits the screw", dont: "Bit too small or too large" },
        { label: "Frame 2", title: "Turn it over and add the second frame", body: "Turn the box upside down, slide the second frame onto the bottom and drive 2 long screws down through the cleats into it.", subs: ["Turn the box upside down", "Fit the second frame", "Drive the 2 long screws"] },
        { label: "Ends", title: "Screw on the 4 end boards", body: "Stand the box on one end, lay each board on top and fix it with 4 short screws. The notched board goes at the top: it is the handle. Turn the box over for the other end.", subs: ["Stand the box on one end", "Drive the 4 short screws per board", "Turn it over for the other end"], do: "Board flush with the edge", dont: "Board overhanging the frame" },
        { label: "Done", title: "Fill it", body: "Stand the box on its cleats. It is ready to use." /* round 5: the uses were not in the manual */, subs: ["Stand it on its cleats", "Don't climb into the box", "Put the box away"], warn: "Don't climb on or stand in the box." },
      ],
    },
  };
  Object.entries(EN).forEach(([id, e]) => {
    const p = PRODUCTS[id];
    p.en = e.p;
    p.box.en = e.box;
    p.finishes.forEach((f, i) => { f.en = e.finishes[i]; });
    Object.entries(e.parts).forEach(([k, v]) => { p.partNames[k].en = v; });
    p.steps.forEach((s, i) => { s.en = e.steps[i]; });
    p.article = ARTICLES[id];
  });
