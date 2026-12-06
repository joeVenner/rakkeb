  // =====================================================================
  // Catalogue batch 15: KVISTBRO storage table (English-first).
  // Price and specs: IKEA Maroc product page. Manual: the official IKEA PDF AA-2545142-3, hosted by IKEA Maroc.
  // The pad numbers 148984 / 148985 / 153289 are printed together in the manual (one manual covers several sizes),
  // so the box row carries no single number. Read November 2026. Copy check (v126): Ø 44 x 42 cm, 10 kg, 459 DH from the
  // product page; warnings (delicate table, don't sit, max 10 kg) manual p2; 2 sheets p5; 4 pads upside down p6; lid p7.
  // =====================================================================
  Object.assign(PRODUCTS, {
    kvistbro: {
      name: "KVISTBRO", ref: "AA-2545142-3", article: "904.804.01", room: "salon", price: 459, minutes: 5,
      url: "https://www.ikea.com/ma/fr/p/kvistbro-table-de-rangement-noir-90480401/",
      pdf: "https://www.ikea.com/ma/fr/assembly_instructions/kvistbro-table-de-rangement-noir__AA-2545142-3-101.pdf",
      en: { kind: "Storage table", dims: "Ø 44 × 42 cm", level: "Very easy", chips: ["Where do the pads go?", "How much can it hold?", "Can I sit on it?"] },
      tools: ["hand"],
      finishes: [{ id: "noir", color: "#3b3936", grain: 0, en: "Black" }],
      box: { en: [["1x", "Wire basket", ""], ["1x", "Lid", ""], ["2x", "Sheet of pads", ""]] },
      context: "IKEA KVISTBRO storage table, black wire basket with a lid, diameter 44 cm, height 42 cm, max load 10 kg. Parts: the wire basket, the lid, 2 sheets of pads. No tools are drawn. Manual AA-2545142-3: 1) turn the basket upside down and stick 4 pads onto its bottom ring; 2) turn it back over and lay the lid on top. The manual warns: delicate table, do not sit on the product, do not place heavy objects on it, maximum load 10 kg.",
      partNames: { basket: { en: "Wire basket" }, lid: { en: "Lid" }, pad: { en: "Pad" } },
      steps: [
        { min: 1, parts: [], tools: ["hand"],
          en: { label: "Parts", title: "Unpack the parts", body: "The wire basket, the lid and 2 sheets of pads.", subs: ["Check the parts"] } },
        { min: 3, tasks: 4, parts: [["4x", "pad"]], tools: ["hand"],
          en: { label: "Pads", title: "Stick 4 pads under the basket", body: "Turn the basket upside down and stick 4 pads onto its bottom ring.", subs: ["First pad", "Second pad", "Third pad", "Fourth pad"] } },
        { min: 1, parts: [["1x", "lid"]], tools: ["hand"],
          en: { label: "Lid", title: "Turn it over and add the lid", body: "Stand the basket on its pads and lay the lid on top.", subs: ["Stand it on its pads", "Lay the lid on top"], warn: "Delicate table: don't sit on it or put heavy things on it. Max 10 kg." } },
      ],
    },
  });
  ORDER.push("kvistbro");
