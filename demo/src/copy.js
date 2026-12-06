  "use strict";
  const $ = (id) => document.getElementById(id);
  const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const REDUCED = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const PI = Math.PI;

  // =====================================================================
  // Copy
  // =====================================================================
  const UI = {
    fr: {
      dir: "ltr", tagline: "Montage guidé en 3D", search: "Rechercher un meuble", rooms: { all: "Tout", salon: "Salon", cuisine: "Cuisine", chambre: "Chambre" },
      hEyebrow: "Montage assisté par IA", hTitle: "Regardez-le se monter. Puis montez-le vous-même.",
      hText: "Chaque meuble a sa démo 3D, une notice animée pas à pas en français ou en darija, et un assistant qui vérifie votre montage en photo.",
      hCta: "Essayer avec LACK", hMore: "Voir le catalogue", stats: [["4", "meubles animés"], ["2", "langues"], ["≈ 10 min", "en moyenne"]],
      scT: "Démo 3D", scS: "Montage et mise en place en 5 secondes",
      cEyebrow: "Catalogue", cTitle: "Meubles à monter soi-même", cNote: "Prix IKEA Maroc relevés en novembre 2026, à titre indicatif.",
      hwEyebrow: "Comment ça marche", hwTitle: "Trois étapes, zéro notice illisible",
      how: [["Regardez la démo", "Le meuble se monte sous vos yeux puis se place dans sa pièce."], ["Suivez le guide", "Chaque étape montre les pièces, les outils et le bon geste, en animation."], ["Demandez à l'IA", "Une question, ou une photo de votre montage : l'assistant vous répond."]],
      card: "Assembler", badge: "Démo 3D", min: "min", none: "Aucun résultat pour cette recherche.",
      crumbsShop: "Catalogue", demo: "Démo", guide: "Montage guidé", hint: "Glissez pour tourner · double-clic pour recentrer",
      play: "Lecture", pause: "Pause", slow: "Ralenti", replay: "Rejouer", zoomIn: "Zoom avant", zoomOut: "Zoom arrière", zoomReset: "Recentrer la vue",
      price: "Prix IKEA Maroc, nov. 2026", seeIkea: "Voir sur ikea.com", pdf: "Notice PDF officielle",
      specs: { dims: "Dimensions", time: "Durée de montage", tools: "Outils", level: "Difficulté" },
      finish: "Finition", inBox: "Dans le carton", start: "Commencer le montage guidé", resume: "Reprendre à l'étape",
      backInfo: "← Fiche produit", stepOf: (a, n) => `Étape ${a} sur ${n}`, about: "≈", partsStep: "Pièces de cette étape", tools: "Outils",
      todo: "À faire", doL: "Le bon geste", dontL: "À éviter", tip: "Astuce", warn: "Attention", prev: "← Précédente", next: "Étape suivante", finish2: "Terminer",
      restart: "Recommencer le montage", stepDone: "Étape terminée", allDone: "Montage terminé. Bravo.",
      mark: "C'est fait ✓", count: (d, n) => `${d}/${n}`,
      aiTitle: "Assistant Rakkeb", live: "En ligne", off: "Hors ligne", ask: "Demander", placeholder: "Une question sur cette étape ?",
      liveText: "Posez une question ou envoyez une photo de votre montage : l'IA vérifie l'étape en cours.",
      offText: "L'assistant IA s'active quand cette page est ouverte dans Claude. En attendant, voici ce que dit cette étape :",
      photo: "Vérifier ma photo", photoHint: "JPEG ou PNG", thinking: "Réflexion…",
      denied: "L'assistant n'a pas été autorisé pour cette page.", busy: "Trop de demandes. Réessayez dans un instant.",
      failed: "La réponse n'a pas pu être obtenue. Réessayez.", badImage: "Cette image n'est pas lisible. Essayez une photo JPEG ou PNG.",
      noGl: "Votre navigateur ne peut pas afficher la 3D. Les instructions restent disponibles.",
      ready: (m) => `✓ Prêt en ${m}`, footL: "Rakkeb · démo de montage guidé. Non affilié à IKEA ; illustrations recréées d'après les notices officielles.",
      footR: "Les prix et notices renvoient vers ikea.com/ma.", langName: "French",
    },
    ar: {
      dir: "rtl", tagline: "التركيب بالـ 3D", search: "قلب على شي فورنيتير", rooms: { all: "كلشي", salon: "الصالون", cuisine: "الكوزينة", chambre: "البيت د النعاس" },
      hEyebrow: "تركيب بمساعدة الذكاء الاصطناعي", hTitle: "شوفو كيتركب. ومن بعد ركبو بيديك.",
      hText: "كل فورنيتير عندو ديمو 3D، نوتيس متحركة مرحلة بمرحلة بالفرنسية ولا بالدارجة، ومساعد كيشوف التركيب ديالك من التصويرة.",
      hCta: "جرب مع LACK", hMore: "شوف الكاتالوگ", stats: [["4", "فورنيتير متحرك"], ["2", "لغات"], ["≈ 10 دقايق", "فالمعدل"]],
      scT: "ديمو 3D", scS: "التركيب والبلاصة ف5 ثواني",
      cEyebrow: "الكاتالوگ", cTitle: "فورنيتير كتركبو بيدك", cNote: "الأثمنة ديال IKEA المغرب، نونبر 2026، غير للمعلومة.",
      hwEyebrow: "كيفاش خدام", hwTitle: "ثلاث مراحل، بلا نوتيس ما مفهوماش",
      how: [["شوف الديمو", "الفورنيتير كيتركب قدامك وكيتحط فالبلاصة ديالو."], ["تبع المراحل", "كل مرحلة كتوريك القطع، الآلات والحركة الصحيحة."], ["سول الذكاء الاصطناعي", "سؤال ولا تصويرة: المساعد كيجاوبك."]],
      card: "ركب", badge: "ديمو 3D", min: "د", none: "ما لقينا والو.",
      crumbsShop: "الكاتالوگ", demo: "ديمو", guide: "التركيب خطوة بخطوة", hint: "جر باش تدور · دوبل كليك باش ترجع",
      play: "شغل", pause: "وقف", slow: "بشوية", replay: "عاود", zoomIn: "قرب", zoomOut: "بعد", zoomReset: "رجع الشوفة",
      price: "ثمن IKEA المغرب، نونبر 2026", seeIkea: "شوف ف ikea.com", pdf: "النوتيس الرسمية PDF",
      specs: { dims: "القياسات", time: "وقت التركيب", tools: "الآلات", level: "الصعوبة" },
      finish: "اللون", inBox: "فالكرطونة", start: "بدا التركيب خطوة بخطوة", resume: "كمل من المرحلة",
      backInfo: "→ الفيشة ديال المنتوج", stepOf: (a, n) => `المرحلة ${a} من ${n}`, about: "≈", partsStep: "القطع ديال هاد المرحلة", tools: "الآلات",
      todo: "شنو تدير", doL: "الحركة الصحيحة", dontL: "ما تديرش", tip: "نصيحة", warn: "رد البال", prev: "→ اللور", next: "المرحلة الجاية", finish2: "سالي",
      restart: "عاود التركيب", stepDone: "المرحلة سالات", allDone: "سالا التركيب. برافو.",
      mark: "سالات ✓", count: (d, n) => `${d}/${n}`,
      aiTitle: "المساعد ديال ركّب", live: "خدام", off: "طافي", ask: "سول", placeholder: "عندك سؤال على هاد المرحلة؟",
      liveText: "سول ولا صيفط تصويرة ديال التركيب ديالك، والذكاء الاصطناعي يشوف المرحلة.",
      offText: "المساعد كيخدم ملي كتحل هاد الصفحة فClaude. دابا، ها شنو كتقول هاد المرحلة:",
      photo: "شوف التصويرة ديالي", photoHint: "JPEG ولا PNG", thinking: "كنفكر…",
      denied: "المساعد ما تسمحش ليه فهاد الصفحة.", busy: "بزاف ديال الطلبات. عاود من بعد شوية.",
      failed: "ما قدرناش نجيبو الجواب. عاود.", badImage: "هاد التصويرة ما مقرياش. جرب JPEG ولا PNG.",
      noGl: "البراوزر ديالك ما كيقدرش يبين 3D. التعليمات باقية.",
      ready: (m) => `✓ واجد ف${m}`, footL: "ركّب · ديمو ديال التركيب. ماشي تابعين لـ IKEA؛ الرسومات معاودة على حساب النوتيسات الرسمية.",
      footR: "الأثمنة والنوتيسات كيوديو لـ ikea.com/ma.", langName: "Moroccan Darija written in Arabic script",
    },
  };

  const TOOLS = {
    hand: { fr: "À la main", ar: "باليد" },
    allen: { fr: "Clé Allen", ar: "مفتاح ألن", ref: "100006" },
    phillips: { fr: "Tournevis cruciforme", ar: "تورنوفيس صليب", nf: true },
    flat: { fr: "Tournevis plat", ar: "تورنوفيس مسطّح", nf: true },
    wrench: { fr: "Clé plate", ar: "لاكلي", ref: "108184" },
    drill: { fr: "Perceuse", ar: "صاروخ", nf: true },
    pencil: { fr: "Crayon", ar: "قلم", nf: true },
    level: { fr: "Niveau", ar: "ميزان", nf: true },
  };
  const NF = { fr: "non fourni", ar: "ما جاش معاها" };

