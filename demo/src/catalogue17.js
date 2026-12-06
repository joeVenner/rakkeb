  // =====================================================================
  // Catalogue batch 17: TORALD desk (English-first).
  // Price and specs: IKEA Maroc product page (read November 2026: 329 DH, 65 x 40 cm, 75 cm high, 65 cm under the
  // desk, max load 50 kg, 5 kg on the shelf, particleboard with melamine foil, 1 package). Manual: the official IKEA
  // PDF AA-2292844-5 for the same article, served from IKEA France because IKEA Maroc doesn't host it.
  // Copy sources: p2 the Phillips screwdriver (not included) and the soft surface (a rug, the bare floor crossed out);
  // p3 the parts: 10x 100214, 8x 101350, 4x 107716, 2x 108098, 4x 153549, 1x Allen key 100001, 2x brace 10085337;
  // p4 manual 1 (8 dowels, the inset: pushed in to the bottom of the hole, a gap left at the bottom crossed out); p5
  // manual 2 (a side pushed onto the dowels of the top and the shelf, both standing on their front edges); p6 manual
  // 3-4 (5 screws per side, Allen key); p7 manual 5 (2 braces, 4x 107716) and 6 (2x 108098, Phillips); p8 manual 7
  // (4 glides, then the desk stood up and turned round). The panels carry no part numbers in the manual.
  // Step minutes are our estimates.
  // =====================================================================
  Object.assign(PRODUCTS, {
    torald: {
      name: "TORALD", ref: "AA-2292844-5", article: "904.939.55", room: "chambre", price: 329, minutes: 25,
      url: "https://www.ikea.com/ma/fr/p/torald-bureau-blanc-90493955/",
      pdf: "https://www.ikea.com/fr/fr/assembly_instructions/torald-bureau-blanc__AA-2292844-5-101.pdf",
      en: { kind: "Desk", dims: "65 × 40 × 75 cm", level: "Easy", chips: ["Which way do the braces go?", "How much can it hold?", "Which tools do I need?"] },
      tools: ["allenK", "phillips"],
      finishes: [{ id: "blanc", color: "#f1efea", grain: 0, en: "White" }],
      box: { en: [["2x", "Side", ""], ["1x", "Top", ""], ["1x", "Shelf", ""], ["2x", "Metal brace", "10085337"], ["10x", "Connector screw", "100214"], ["8x", "Dowel", "101350"], ["4x", "Brace screw", "107716"], ["2x", "Shelf screw", "108098"], ["4x", "Glide", "153549"], ["1x", "Allen key", "100001"]] },
      context: "IKEA TORALD desk, white, 65 x 40 cm, 75 cm high, 65 cm of space under the desk, max load 50 kg, max load on the shelf 5 kg, particleboard with melamine foil (IKEA Maroc page). Parts: 2 sides, the top, the shelf under it, 2 metal braces 10085337, 10 connector screws 100214, 8 dowels 101350, 4 screws 107716, 2 screws 108098, 4 glides 153549 and the Allen key 100001 (included). Tool shown in the manual: a Phillips screwdriver (not included). The manual shows assembly on a soft surface such as a rug, not on the bare floor. Manual AA-2292844-5: 1) lay the top and the shelf flat and push 2 dowels into each end, all the way to the bottom of the hole; 2) stand the top and the shelf on their front edges and push one side onto their dowels; 3) fix it with 5 connector screws 100214 and the Allen key; 4) push the other side on and fix it with 5 more; 5) lay the 2 metal braces across the back: their top ends side by side under the top, their lower ends against the inside of each side, 4 screws 107716 (Phillips); 6) screw each brace to the back edge of the shelf with a screw 108098 (Phillips); 7) press 2 glides into the bottom edge of each side, then stand the desk on its glides and turn it round.",
      partNames: { side: { en: "Side" }, top: { en: "Top" }, shelf: { en: "Shelf" }, brace: { en: "Metal brace" }, conn: { en: "Connector screw" }, dowel: { en: "Dowel" }, bscrew: { en: "Brace screw" }, sscrew: { en: "Shelf screw" }, glide: { en: "Glide" } },
      steps: [
        { min: 3, parts: [], tools: ["hand"],
          en: { label: "Parts", title: "Unpack the parts", body: "2 sides, the top, the shelf, 2 metal braces, and the fittings: 10 connector screws, 8 dowels, 4 brace screws, 2 shelf screws, 4 glides and the Allen key. You also need a Phillips screwdriver.", subs: ["Check the panels and braces", "Check the fittings"], do: "Work on a soft surface such as a rug", dont: "Assemble the panels on the bare floor" } },
        { min: 3, parts: [["8x", "dowel", "101350"]], tools: ["hand"],
          en: { label: "Dowels", title: "Push 8 dowels into the top and the shelf", body: "Lay the top and the shelf flat and push 2 dowels into each end.", subs: ["2 dowels in each end of the top", "2 dowels in each end of the shelf"], do: "Push each dowel in to the bottom of its hole", dont: "A dowel stopped short, with a gap left at the bottom of the hole" } },
        { min: 5, parts: [["1x", "side"], ["5x", "conn", "100214"]], tools: ["allenK"],
          en: { label: "First side", title: "Fit the first side", body: "Stand the top and the shelf on their front edges. Push a side onto their dowels, then fix it with 5 connector screws and the Allen key.", subs: ["Top and shelf on their front edges", "Side onto the dowels", "5 screws with the Allen key"] } },
        { min: 4, parts: [["1x", "side"], ["5x", "conn", "100214"]], tools: ["allenK"],
          en: { label: "Second side", title: "Fit the second side", body: "Push the other side onto the dowels at the free ends and fix it with 5 connector screws.", subs: ["Side onto the dowels", "5 screws with the Allen key"] } },
        { min: 5, parts: [["2x", "brace", "10085337"], ["4x", "bscrew", "107716"]], tools: ["phillips"],
          en: { label: "Braces", title: "Screw on the 2 metal braces", body: "Lay the braces across the back. Screw their top ends side by side under the top, and their lower ends to the inside of each side: 4 screws.", subs: ["Braces across the back", "2 screws under the top", "1 screw into each side"] } },
        { min: 2, parts: [["2x", "sscrew", "108098"]], tools: ["phillips"],
          en: { label: "Shelf screws", title: "Screw the braces to the shelf", body: "Drive a screw through each brace into the back edge of the shelf.", subs: ["1 screw through each brace"] } },
        { min: 3, parts: [["4x", "glide", "153549"]], tools: ["hand"],
          en: { label: "Glides", title: "Press on the glides and stand it up", body: "Press 2 glides into the bottom edge of each side. Then stand the desk on its glides and turn it round.", subs: ["2 glides in each side", "Stand it up and turn it round"], warn: "Max load 50 kg on the desk and 5 kg on the shelf." } },
      ],
    },
  });
  ORDER.push("torald");
