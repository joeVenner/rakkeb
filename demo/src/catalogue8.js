  // =====================================================================
  // Catalogue batch 8: BEKVÄM step stool (English-first). Id "bekvamstep" because "bekvam" is the spice rack.
  // Price and specs: IKEA Maroc product page. Manual: the official IKEA PDF AA-498351-9 for the same
  // article, served from IKEA France because IKEA Maroc doesn't host it. Read November 2026.
  // Copy sources (r5): parts p3-4 (12 short screws: 4 + 8); key extension p3; steps, flush heads and the rounded
  // edge (hand-marked inset) p5 step 1; hinges p6 step 2; top and its label p6 step 3; back legs p7 step 4; stays L/R,
  // washers and back-off p8 step 5; sleeve lock p9; wall hook min 70 cm p10, wall screws not included p2.
  // 44 x 63 cm, folds to 21 cm, max 100 kg, wall hook included, retighten screws when needed: product page.
  // =====================================================================
  Object.assign(PRODUCTS, {
    bekvamstep: { rev: 125, // rev: steps rebuilt in v125, so progress saved before means other work (state.js stepSig)
      name: "BEKVÄM", ref: "AA-498351-9", article: "902.198.29", room: "cuisine", price: 499, minutes: 30,
      url: "https://www.ikea.com/ma/fr/p/bekvaem-marchepied-noir-90219829/",
      pdf: "https://www.ikea.com/fr/fr/assembly_instructions/bekvaem-marchepied-noir__AA-498351-9-101.pdf",
      en: { kind: "Step stool", dims: "44 × 63 cm · folds to 21 cm", level: "Moderate", chips: ["Which stay is L and which is R?", "It won't fold", "How tight are the stay screws?"] },
      tools: ["allenD"],
      finishes: [{ id: "noir", color: "#4a4744", grain: 0.5, en: "Black" }],
      box: { en: [["1x", "Front leg frame", ""], ["2x", "Step", ""], ["1x", "Top", ""], ["1x", "Back leg frame", ""], ["2x", "Hinge", "122127"], ["1x", "Stay L", "122128"], ["1x", "Stay R", "122148"], ["4x", "Long screw", "100215"], ["4x", "Screw", "122824"], ["12x", "Short screw", "109180"], ["4x", "Washer", "110097"], ["1x", "Key extension", "121030"], ["1x", "Allen key", "100092"], ["1x", "Wall hook", "122132"]] },
      context: "IKEA BEKVÄM step stool, black stained beech, 44 cm wide, 63 cm high, folds to 21 cm deep, max load 100 kg. Parts: front leg frame (2 legs, each ending in a side rail that runs back under the top), 2 steps, top, back leg frame with cross braces, 2 hinges 122127, stays L 122128 and R 122148, 4 long screws 100215, 4 screws 122824, 12 short screws 109180, 4 washers 110097, key extension 121030 (slot the Allen key 100092 into it for more leverage), wall hook 122132. Manual: 1) with the front frame face down, screw the 2 steps between the front legs with the 4 long screws, heads flush, using the key in its extension; 2) with the frame still face down, screw a hinge to the back of each front leg just under its side rail, 2 short screws each; the hinge runs up the inside of the rail; 3) stand the top against the rails and fix it with the 4 screws 122824 through the rails; 4) turn the stool upside down onto its top and fix the back legs to the hinge leaves, 2 short screws each side; 5) fit the stays (L on the left, R on the right, as marked) on the outside of the front and back legs, with a washer between stay and leg and a short screw at each end; tighten until snug, then back off a little so the stool still folds; with the stool open, push each stay's sleeve down over its joint to lock it; 6) optional: hang it folded on the wall hook, at least 70 cm from the floor (wall screws not included). Care (product page): tighten the screws again when needed.",
      partNames: { front: { en: "Front leg frame" }, step: { en: "Step" }, top: { en: "Top" }, back: { en: "Back leg frame" }, hinge: { en: "Hinge" }, stay: { en: "Stay" }, long: { en: "Long screw" }, screw: { en: "Screw" }, short: { en: "Short screw" }, washer: { en: "Washer" } },
      steps: [
        { min: 3, parts: [], tools: ["hand"],
          en: { label: "Parts", title: "Lay the parts out", body: "The front and back leg frames, 2 steps, the top, 2 hinges, 2 stays and the screw bags. Slot the Allen key into the key extension.", subs: ["Lay the parts out", "Find the stays marked L and R", "Slot the Allen key into the extension"] } },
        { min: 8, tasks: 2, parts: [["2x", "step"], ["4x", "long", "100215"]], tools: ["allenD"],
          en: { label: "Steps", title: "Screw the 2 steps between the front legs", body: "Lay the front frame flat. Fit each step between the legs and drive a long screw through each leg into it.", subs: ["Lower step, 2 long screws", "Upper step, 2 long screws"], do: "Screw head flush with the leg", dont: "Screw head standing out", tip: "Rounded edge of each step faces up and out." } },
        { min: 4, parts: [["2x", "hinge", "122127"], ["4x", "short", "109180"]], tools: ["allenD"],
          en: { label: "Hinges", title: "Fix a hinge at the top of each front leg", body: "Keep the frame face down. Screw each hinge to the back of a front leg, just under its side rail, with 2 short screws. The hinge runs up the inside of the rail.", subs: ["Left hinge, 2 screws", "Right hinge, 2 screws"] } },
        { min: 4, parts: [["1x", "top"], ["4x", "screw", "122824"]], tools: ["allenD"],
          en: { label: "Top", title: "Screw the top to the side rails", body: "Stand the top against the side rails and fix it with the 4 screws 122824, 2 through each rail.", subs: ["Centre the top", "Drive the 4 screws"], tip: "The label on the top goes underneath, facing the rails." } },
        { min: 5, parts: [["1x", "back"], ["4x", "short", "109180"]], tools: ["allenD"],
          en: { label: "Back", title: "Add the back leg frame", body: "Turn the stool upside down onto its top, fit the back legs inside the hinge leaves and fix each leaf with 2 short screws.", subs: ["Turn the stool upside down", "Fit the back legs inside the hinge leaves", "Drive the 4 short screws"] } },
        { min: 6, tasks: 2, parts: [["1x", "stay", "122128"], ["1x", "stay", "122148"], ["4x", "washer", "110097"], ["4x", "short", "109180"]], tools: ["allenD"],
          en: { label: "Stays", title: "Fit the folding stays", body: "Stay L goes on the left, stay R on the right, on the outside of the legs. Put a washer between stay and leg and drive a short screw at each end. With the stool open, push the stay's sleeve down over its joint to lock it.", subs: ["Left stay, marked L", "Right stay, marked R"], do: "Tighten, then back off a touch", dont: "Screwed in as far as it goes", tip: "Folded, it hangs on the wall hook at least 70 cm up. Wall screws not included.", warn: "Max 100 kg." } },
      ],
    },
  });
  ORDER.push("bekvamstep");
