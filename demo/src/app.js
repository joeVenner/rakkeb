  // =====================================================================
  // Helpers
  // =====================================================================
  const thumbs = {};
  const ui = () => UI[state.lang];
  const loc = (p) => p[state.lang] || p.en;
  const qty = (s) => parseInt(s, 10) || 0;
  const fold = (t) => String(t).normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
  const digitsOf = (t) => String(t).replace(/\D/g, "");
  /** The French product type from the IKEA Maroc URL slug ("lack-table-basse-effet-chene-blanchi-50319029" ->
   *  "lack table basse effet chene blanchi"), so French searches like "table basse" or "tabouret" find a product. */
  const frenchName = (p) => (String(p.url || "").split(/[?#]/)[0].split("/p/")[1] || "").replace(/-\d{6,}\/?$/, "").replace(/[-/]/g, " ");
  const FINE_POINTER = window.matchMedia("(hover: hover) and (pointer: fine)").matches;

  // =====================================================================
  // Header + landing
  // =====================================================================
  function renderHeader() {
    const u = ui();
    $("top").dir = u.dir;
    $("tagline").textContent = u.tagline;
    $("search").placeholder = u.search; $("search-label").textContent = u.search;
    $("cats").innerHTML = ["all", "salon", "cuisine", "chambre"].map((r) => `<button type="button" data-room="${r}" aria-pressed="${view.route === "shop" && view.room === r}">${esc(u.rooms[r])}</button>`).join("");
    $("chat-top-t").textContent = u.openChat;
    $("fab-t").textContent = u.openChat;
    $("foot-l").textContent = u.footL; $("foot-r").textContent = u.footR;
    document.querySelector("footer").dir = u.dir;
  }

  function renderLanding() {
    const u = ui();
    $("view-shop").dir = u.dir;
    $("h-eyebrow").textContent = u.hEyebrow;
    // last sentence of the title in italic serif
    const [a, ...rest] = u.hTitle.split(". ");
    $("h-title").innerHTML = rest.length ? `${esc(a)}.<br><em>${esc(rest.join(". "))}</em>` : esc(u.hTitle);
    $("h-text").textContent = u.hText;
    $("ref-label").textContent = u.refLabel; $("ref").placeholder = u.refPh; $("ref-go").textContent = u.refGo; $("ref-hint").textContent = u.refHint;
    const parts = ORDER.reduce((n, id) => n + PRODUCTS[id].box.en.reduce((m, r) => m + qty(r[0]), 0), 0);
    const avg = Math.round(ORDER.reduce((n, id) => n + PRODUCTS[id].minutes, 0) / ORDER.length);
    const stats = [[String(ORDER.length), u.stats[0][1]], [String(parts), u.stats[1][1]], [`${u.about} ${avg} ${u.min}`, u.stats[2][1]]];
    $("h-stats").innerHTML = stats.map(([v, l]) => `<div><b>${esc(v)}</b><span>${esc(l)}</span></div>`).join("");
    $("live-t").textContent = u.scT; $("cap-go-t").textContent = u.card;
    $("q-eyebrow").textContent = u.quotesEyebrow;
    $("quote-stack").innerHTML = u.quotes.map(([q, by], i) => `<blockquote class="quote${i === quotes.i ? " on" : ""}" style="margin:0"><span>${esc(q)}</span><cite>${esc(by)}</cite></blockquote>`).join("");
    $("quote-nav").innerHTML = u.quotes.map((_, i) => `<button type="button" data-q="${i}" aria-label="${i + 1}" aria-current="${i === quotes.i}"></button>`).join("");
    $("c-eyebrow").textContent = u.cEyebrow; $("c-title").textContent = u.cTitle; $("c-note").textContent = u.cNote;
    $("hw-eyebrow").textContent = u.hwEyebrow; $("hw-title").textContent = u.hwTitle;
    $("how").innerHTML = u.how.map(([t, d], i) => `<div class="reveal" style="--i:${i}"><b><span>${i + 1}</span>${esc(t)}</b><p>${esc(d)}</p></div>`).join("");
    renderResume();
    renderGrid();
    renderHeroCaption();
    observeReveals();
  }

  /** Hero shortcut back into the last build that is started but not finished. */
  function renderResume() {
    const u = ui(), el = $("resume");
    const open = (k) => k && isStarted(k) && doneSteps(k) < PRODUCTS[k].steps.length;
    const id = open(state.last) ? state.last : ORDER.find(open);
    const total = id ? PRODUCTS[id].steps.length : 0;
    if (!id) { el.hidden = true; return; }
    const p = PRODUCTS[id], st = state.by[id];
    el.hidden = false; el.href = "#" + id;
    el.innerHTML = `<span class="t"><small>${esc(u.resumeEyebrow)}</small><b>${esc(p.name)} · ${esc(loc(p).kind)}</b><span class="mono">${esc(u.resumeStep(st.step + 1, total))}</span></span>
      <span class="bar" aria-hidden="true"><i style="width:${progressPct(id)}%"></i></span><span class="ic" aria-hidden="true">→</span>`;
  }

  function renderGrid() {
    const u = ui(), q = fold(view.query.trim());
    const list = ORDER.filter((id) => {
      const p = PRODUCTS[id];
      if (view.room !== "all" && p.room !== view.room) return false;
      if (!q) return true;
      return fold([p.name, p.en.kind, p.fr?.kind || "", frenchName(p), u.rooms[p.room], p.article].join(" ")).includes(q) || (/^[\d\s.\-]+$/.test(q) && digitsOf(q).length > 2 && [p.article, ...(p.boxArticles || []).map(([n]) => n)].some((a) => digitsOf(a).includes(digitsOf(q))));
    });
    $("grid").innerHTML = list.length ? list.map((id, i) => {
      const p = PRODUCTS[id], c = loc(p), st = state.by[id];
      const started = isStarted(id), pct = progressPct(id);
      const img = thumbs[id] ? `<img src="${thumbs[id]}" alt="${esc(p.name)}, ${esc(c.kind)}" loading="lazy">` : `<div class="ph">3D</div>`;
      return `<a class="card reveal" style="--i:${i}" href="#${id}">
        <div class="img">${img}${started ? `<span class="prog" aria-hidden="true"><i style="width:${pct}%"></i></span>` : ""}<span class="badge"><i></i>${esc(u.badge)}</span></div>
        <div class="body">
          <div class="name"><b>${esc(p.name)}</b><span class="price">${esc(fmtPrice(p.price))}</span></div>
          <div class="kind">${esc(c.kind)} · <span class="ref-no">${esc(p.article)}</span></div>
          <div class="meta"><span class="chip">${esc(u.rooms[p.room])}</span><span class="chip">${esc(u.about)} ${p.minutes} ${esc(u.min)}</span><span class="chip">${esc(c.level)}</span></div>
          <div class="go"><span>${esc(started ? u.resume + " " + (st.step + 1) : u.card)}</span><span class="ic" aria-hidden="true">→</span></div>
        </div></a>`;
    }).join("") + (u.moreTitle ? `<button type="button" class="card card-more reveal" data-more>
        <span class="more-t">${esc(u.moreTitle)}</span><span class="more-b">${esc(u.moreBody)}</span>
        <span class="go"><span>${esc(u.moreGo)}</span><span class="ic" aria-hidden="true">→</span></span></button>` : "") : `<div class="empty">${esc(u.none)}</div>`;
    fitMore();
    observeReveals();
  }
  /** The closing tile spans whatever is left of the last row, so the grid never ends half empty. */
  function fitMore() {
    const grid = $("grid"), more = grid.querySelector(".card-more"); if (!more) return;
    const cols = getComputedStyle(grid).gridTemplateColumns.split(" ").filter(Boolean).length || 1;
    const rest = (grid.children.length - 1) % cols;
    more.style.gridColumn = `span ${rest ? cols - rest : cols}`;
  }

  // ---------- reference lookup ----------
  /** Resolves what the visitor typed (article number or name) to a catalogue id, or a structured miss. */
  function lookupRef(raw) {
    const text = raw.trim();
    if (!text) return { kind: "empty" };
    const d = digitsOf(text);
    if (d.length >= 6 || (d.length > 0 && d.length === text.replace(/[\s.\-]/g, "").length)) {
      if (d.length !== 8) return { kind: "bad" };
      const id = ORDER.find((k) => digitsOf(PRODUCTS[k].article) === d);
      if (id) return { kind: "hit", id };
      // combinations ship in several boxes, each with its own number: match those too
      const viaBox = ORDER.find((k) => (PRODUCTS[k].boxArticles || []).some(([n]) => digitsOf(n) === d));
      if (viaBox) return { kind: "hit", id: viaBox, box: PRODUCTS[viaBox].boxArticles.find(([n]) => digitsOf(n) === d) };
      return { kind: "miss", label: `${d.slice(0, 3)}.${d.slice(3, 6)}.${d.slice(6)}`, q: d };
    }
    // score every product by how many query words appear in its name + kind, so "lack shelf" reaches the wall shelf
    // words under 3 letters ("de", "a") would match inside almost every name, so they don't count
    const words = fold(text).split(/[\s,'’]+/).filter((w) => w.length >= 3);
    if (!words.length) return { kind: "miss", label: `“${text.slice(0, 40)}”`, q: text.slice(0, 60) };
    const scored = ORDER.map((k) => {
      const hay = fold(`${PRODUCTS[k].name} ${PRODUCTS[k].en.kind} ${frenchName(PRODUCTS[k])}`);
      return { k, n: words.filter((w) => hay.includes(w)).length };
    }).filter((c) => c.n > 0).sort((a, b) => b.n - a.n);
    if (!scored.length) return { kind: "miss", label: `“${text.slice(0, 40)}”`, q: text.slice(0, 60) };
    // equally good matches (two BEKVÄM products) are all offered rather than silently picking the first
    const ties = scored.filter((c) => c.n === scored[0].n).map((c) => c.k);
    return ties.length > 1 ? { kind: "many", ids: ties } : { kind: "hit", id: ties[0] };
  }
  function renderLookup(res) {
    const u = ui(), out = $("ref-out");
    if (res.kind === "empty") { out.innerHTML = ""; return; }
    if (res.kind === "bad") { out.innerHTML = `<div class="ref-result miss"><span class="t"><span>${esc(u.refBad)}</span></span></div>`; return; }
    const hitRow = (id, box) => {
      const p = PRODUCTS[id], c = loc(p);
      return `<a class="ref-result" href="#${id}" style="text-decoration:none">${thumbs[id] ? `<img src="${thumbs[id]}" alt="">` : ""}
        <span class="t"><span class="ok">✓ ${esc(u.refFound)}</span><b>${esc(p.name)} · ${esc(c.kind)}</b><span class="mono">${box ? esc((u.refViaBox || UI.en.refViaBox)(box[0], box[1])) : `${esc(p.article)} · ${esc(fmtPrice(p.price))}`}</span></span>
        <span class="cta" style="padding:5px 5px 5px 14px;font-size:13px"><span>${esc(u.refOpen)}</span><span class="ic" aria-hidden="true" style="width:28px;height:28px">→</span></span></a>`;
    };
    if (res.kind === "hit") { out.innerHTML = hitRow(res.id, res.box); return; }
    if (res.kind === "many") {
      // 4 rows keep the hero compact; the rest stay one click away instead of being dropped
      const more = res.ids.length - 4;
      out.innerHTML = `<div class="ref-many">${res.ids.slice(0, 4).map((id) => hitRow(id)).join("")}${more > 0 ? `<div class="ref-rest" hidden>${res.ids.slice(4).map((id) => hitRow(id)).join("")}</div>
        <button class="ghost ref-more" type="button" data-more-refs>${esc((u.refMore || UI.en.refMore)(more))}</button>` : ""}</div>`;
      return;
    }
    out.innerHTML = `<div class="ref-result miss"><span class="t"><b>${esc(u.refMissTitle(res.label))}</b><span>${esc(u.refMissText)}</span></span>
      <div class="row"><a class="ghost" target="_blank" rel="noopener" href="https://www.ikea.com/ma/fr/search/?q=${encodeURIComponent(res.q)}">${esc(u.refIkea)} ↗</a>
      <button class="ghost" type="button" data-ask-ref="${esc(res.label)}">${esc(u.refAsk)}</button></div></div>`;
  }

  // ---------- quotes ----------
  const quotes = { i: 0, timer: 0 };
  function showQuote(i) {
    const n = ui().quotes.length;
    quotes.i = (i + n) % n;
    document.querySelectorAll("#quote-stack .quote").forEach((el, k) => el.classList.toggle("on", k === quotes.i));
    document.querySelectorAll("#quote-nav button").forEach((el, k) => el.setAttribute("aria-current", String(k === quotes.i)));
    clearTimeout(quotes.timer);
    if (!REDUCED && view.route === "shop" && !document.hidden) quotes.timer = setTimeout(() => showQuote(quotes.i + 1), 6500);
  }

  // ---------- scroll reveal ----------
  const revealIO = "IntersectionObserver" in window ? new IntersectionObserver((ents) => ents.forEach((en) => { if (en.isIntersecting) { en.target.classList.add("in"); revealIO.unobserve(en.target); } }), { rootMargin: "0px 0px -8% 0px" }) : null;
  function observeReveals() {
    // re-renders replace .reveal nodes; drop the old targets so detached nodes aren't kept alive
    if (revealIO) revealIO.disconnect();
    document.querySelectorAll(".reveal:not(.in)").forEach((el) => { if (revealIO && !REDUCED) revealIO.observe(el); else el.classList.add("in"); });
  }

  // ---------- 3D tilt (fine pointers only) ----------
  function tilt(el, max) {
    if (!FINE_POINTER || REDUCED) return;
    el.addEventListener("pointermove", (e) => {
      const t = e.target.closest(el.dataset.tilt || "*"); if (!t || !el.contains(t)) return;
      const r = t.getBoundingClientRect(), x = (e.clientX - r.left) / r.width - 0.5, y = (e.clientY - r.top) / r.height - 0.5;
      t.style.setProperty("--ry", (x * max).toFixed(2) + "deg"); t.style.setProperty("--rx", (-y * max).toFixed(2) + "deg");
    });
    el.addEventListener("pointerout", (e) => { const t = e.target.closest(el.dataset.tilt || "*"); if (t && !t.contains(e.relatedTarget)) { t.style.removeProperty("--rx"); t.style.removeProperty("--ry"); } });
  }

  // ---------- live hero: cycles through every product's assemble-and-place demo ----------
  const hero = { i: 0, timer: 0, on: false, visible: true };
  const HERO_HOLD = 9500;
  function renderHeroCaption() {
    const u = ui(), id = ORDER[hero.i], p = PRODUCTS[id];
    $("cap-t").textContent = `${p.name} · ${loc(p).kind}`;
    $("cap-s").textContent = `${p.article} · ${u.about} ${p.minutes} ${u.min} · ${u.rooms[p.room]}`;
    $("cap-go").href = "#" + id;
    $("hero-dots").innerHTML = ORDER.map((k, i) => `<button type="button" data-hero="${i}" aria-label="${esc(PRODUCTS[k].name)}" aria-current="${i === hero.i}"></button>`).join("");
  }
  function playHero(i) {
    hero.i = (i + ORDER.length) % ORDER.length;
    renderHeroCaption();
    clearTimeout(hero.timer);
    if (!K.ok) return;
    const id = ORDER[hero.i];
    K.use(id); K.setFinish(id, PRODUCTS[id].finishes.find((f) => f.id === state.by[id].finish));
    K.showDemo();
    scheduleHero();
  }
  /** Advances the hero only while it is on screen and the tab is visible. */
  function scheduleHero() {
    clearTimeout(hero.timer);
    if (REDUCED || !hero.on || !hero.visible || document.hidden) return;
    hero.timer = setTimeout(() => playHero(hero.i + 1), HERO_HOLD);
  }
  function startHero() {
    if (hero.on) return;
    hero.on = true;
    if (!K.ok) {
      renderHeroCaption();
      if (!$("hero-stage").querySelector(".fallback")) { const fb = document.createElement("div"); fb.className = "fallback"; fb.textContent = ui().noGl; $("hero-stage").appendChild(fb); }
      return;
    }
    if (K.paused) { K.paused = false; gsap.globalTimeline.resume(); }
    if (K.slow) { K.slow = false; gsap.globalTimeline.timeScale(1); }
    K.mount($("hero-stage")); K.sway = !REDUCED; K.zoomScale = 0.78;
    playHero(hero.i);
  }
  function stopHero() { hero.on = false; clearTimeout(hero.timer); if (K.ok) { K.sway = false; K.zoomScale = 1; K.resetYaw(); } }

  // =====================================================================
  // Product page
  // =====================================================================
  function toolChip(k, lang) {
    const t = TOOLS[k];
    return `<span class="chip tool${t.nf ? " nf" : ""}">${esc(t[lang] || t.en)}${t.ref ? ` <span class="ref">${t.ref}</span>` : ""}${t.nf ? ` <small style="font-weight:500;color:var(--muted)">· ${esc(NF[lang] || NF.en)}</small>` : ""}</span>`;
  }
  /** "In the box" list. Rows the 3D build maps (boxParts) become buttons that light the part up on the stage. */
  function boxRows(p, lang, u) {
    const rows = p.box[lang] || p.box.en;
    let mapped = rows.map(() => false);
    // building the product here must never take the page down with it
    try { mapped = rows.map((_, i) => K.ok && !!K.boxParts(view.product, i)); } catch (err) { console.error("boxParts", err); }
    const hintText = u.boxHint || UI.en.boxHint;
    const hint = mapped.some(Boolean) ? `<p class="box-hint">${esc(hintText)}</p><p class="box-status" id="box-status" role="status"></p>` : "";
    return hint + `<ul class="box-list">${rows.map(([q, n, r], i) => {
      const inner = `<span class="q">${esc(q)}</span><span>${esc(n)}</span>${r ? `<span class="ref">${esc(r)}</span>` : ""}`;
      return mapped[i] ? `<li><button type="button" class="part" data-part="${i}" aria-pressed="false">${inner}<span class="dot" aria-hidden="true"></span></button></li>` : `<li>${inner}</li>`;
    }).join("")}</ul>`;
  }
  function renderProduct() {
    if (K.ok) K.clearHighlight(); // the box list is rebuilt below, so its lit row would vanish mid-highlight
    const u = ui(), p = P(), st = S();
    $("view-product").dir = u.dir;
    $("crumbs").innerHTML = `<a href="#">${esc(u.crumbsShop)}</a><span aria-hidden="true">/</span><a href="#" data-room="${p.room}">${esc(u.rooms[p.room])}</a><span aria-hidden="true">/</span><b>${esc(p.name)}</b>`;
    $("m-demo").textContent = u.demo; $("m-guide").textContent = u.guide;
    $("m-demo").setAttribute("aria-pressed", String(view.mode === "demo"));
    $("m-guide").setAttribute("aria-pressed", String(view.mode === "guide"));
    // in the guide, until a ring of this step is ticked, the stage hint says what the red rings are for
    const ringsWaiting = view.mode === "guide" && (st.tasks[st.step] || []).length > 0 && !st.tasks[st.step].some(Boolean);
    $("c-hint").textContent = ringsWaiting ? (u.ringHint || UI.en.ringHint) : u.hint;
    $("c-play").setAttribute("aria-label", K.paused ? u.play : u.pause); $("c-play").firstElementChild.textContent = K.paused ? "▶" : "❚❚"; $("c-play").setAttribute("aria-pressed", String(!!K.paused));
    $("c-slow").setAttribute("aria-label", u.slow); $("c-slow").setAttribute("aria-pressed", String(!!K.slow));
    $("c-replay").setAttribute("aria-label", u.replay);
    [["z-in", "zoomIn"], ["z-out", "zoomOut"], ["z-reset", "zoomReset"]].forEach(([id, k]) => $(id).setAttribute("aria-label", u[k] || UI.en[k]));
    const guide = view.mode === "guide";
    const arr = guide ? st.tasks[st.step] : null;
    $("taskbar").hidden = !arr;
    if (arr) { $("count").textContent = u.count(arr.filter(Boolean).length, arr.length); $("mark").textContent = u.mark; $("mark").disabled = nextIndex(arr) < 0; }
    $("bignum").hidden = !guide;
    $("bignum").innerHTML = `${st.step + 1}<small>/${p.steps.length}</small>`;
    $("panel").dir = u.dir;
    $("panel").innerHTML = guide ? guideHtml() : infoHtml();
    renderChatContext();
    if (IOS) renderBuildMode(); // ios.js, IOS=1 builds only
  }
  function infoHtml() {
    const u = ui(), p = P(), c = loc(p), st = S(), lang = state.lang;
    const started = st.step > 0 || st.subs.some((s) => s.some(Boolean));
    return `<div class="fade" style="display:grid;gap:18px">
      <span class="eyebrow">${esc(u.rooms[p.room])} · <span class="mono">${esc(p.article)}</span></span>
      <h1 dir="ltr" style="text-align:${u.dir === "rtl" ? "right" : "left"}">${esc(p.name)}</h1>
      <p class="sub">${esc(c.kind)}</p>
      <div class="price-row"><b>${esc(fmtPrice(p.price))}</b><span>${esc(u.price)}</span></div>
      <dl class="specs">
        <div><dt>${esc(u.specs.dims)}</dt><dd>${esc(c.dims)}</dd></div>
        <div><dt>${esc(u.specs.time)}</dt><dd>${esc(u.about)} ${p.minutes} ${esc(u.min)}</dd></div>
        <div><dt>${esc(u.specs.level)}</dt><dd>${esc(c.level)}</dd></div>
        <div><dt>${esc(u.specs.tools)}</dt><dd>${p.tools.map((k) => esc(TOOLS[k][lang] || TOOLS[k].en)).join(", ")}</dd></div>
      </dl>
      <div class="blk"><h3>${esc(u.finish)}</h3><div class="swatches">${p.finishes.map((f) => `<button type="button" class="sw" data-finish="${f.id}" aria-pressed="${f.id === st.finish}"><i style="background:${f.color}"></i>${esc(f[lang] || f.en)}${f.diy ? " <em>DIY</em>" : ""}</button>`).join("")}</div></div>
      <button class="cta" type="button" data-act="start"><span>${esc(started ? u.resume + " " + (st.step + 1) : u.start)}</span><span class="ic" aria-hidden="true">→</span></button>
      <div class="blk"><h3>${esc(u.inBox)}</h3>${boxRows(p, lang, u)}</div>
      <div class="links"><a class="ghost" href="${p.url}" target="_blank" rel="noopener">${esc(u.seeIkea)} ↗</a><a class="ghost" href="${p.pdf}" target="_blank" rel="noopener">${esc(u.pdf)} ↗</a></div>
    </div>`;
  }
  function guideHtml() {
    const u = ui(), p = P(), st = S(), lang = state.lang, i = st.step, step = p.steps[i], c = loc(step);
    const pct = Math.round((doneSteps(view.product) / p.steps.length) * 100);
    const parts = step.parts.map(([q, k, ref]) => `<span class="chip"><span class="q">${esc(q)}</span>${esc(p.partNames[k][lang] || p.partNames[k].en)}${ref ? ` <span class="ref">${esc(ref)}</span>` : ""}</span>`).join("");
    const last = i === p.steps.length - 1;
    const complete = stepComplete(view.product, i);
    return `<div class="g-top"><button class="back" type="button" data-act="info">${esc(u.backInfo)}</button><span class="mono" style="font-size:12px;color:var(--muted)">${doneSteps(view.product)}/${p.steps.length}</span></div>
      <div class="bar" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${pct}"><i style="width:${pct}%"></i></div>
      <ol class="stepper">${p.steps.map((s, k) => `<li><button type="button" data-step="${k}" class="${stepComplete(view.product, k) ? "done" : ""}"${k === i ? ' aria-current="step"' : ""} aria-label="${esc(u.stepOf(k + 1, p.steps.length))}: ${esc(loc(s).label)}">${stepComplete(view.product, k) ? "✓" : k + 1}</button></li>`).join("")}</ol>
      <div class="fade" style="display:grid;gap:16px">
        <div class="g-head"><div class="meta"><span>${esc(u.stepOf(i + 1, p.steps.length))}</span><span aria-hidden="true">·</span><span>${esc(u.about)} ${step.min} ${esc(u.min)}</span></div><h2>${esc(c.title)}</h2><p>${esc(c.body)}</p></div>
        ${parts ? `<div class="blk"><h3>${esc(u.partsStep)}</h3><div class="chips">${parts}</div></div>` : ""}
        <div class="blk"><h3>${esc(u.tools)}</h3><div class="chips">${step.tools.map((k) => toolChip(k, lang)).join("")}</div></div>
        <div class="blk"><h3>${esc(u.todo)}</h3><ul class="subs">${c.subs.map((s, k) => `<li><label><input type="checkbox" data-sub="${k}"${st.subs[i][k] ? " checked" : ""}><span>${esc(s)}</span></label></li>`).join("")}</ul></div>
        ${c.do || c.dont ? `<div class="dd">${c.do ? `<div class="do"><b>✓ ${esc(u.doL)}</b>${esc(c.do)}</div>` : ""}${c.dont ? `<div class="dont"><b>✕ ${esc(u.dontL)}</b>${esc(c.dont)}</div>` : ""}</div>` : ""}
        ${c.warn ? `<div class="note warn"><b>${esc(u.warn)}:</b> ${esc(c.warn)}</div>` : ""}
        ${c.tip ? `<div class="note tip"><b>${esc(u.tip)}:</b> ${esc(c.tip)}</div>` : ""}
        ${complete ? `<div class="done-msg">✓ ${esc(last ? u.allDone : u.stepDone)}</div>` : ""}
        <button class="ask-step" type="button" data-act="ask"><i aria-hidden="true"></i>${esc(u.askStep)}</button>
      </div>
      <div class="g-nav">
        <button class="ghost" type="button" data-act="prev"${i === 0 ? " disabled" : ""}>${esc(u.prev)}</button>
        <button class="cta" type="button" data-act="${last ? "restart" : "next"}"><span>${esc(last ? u.restart : u.next)}</span><span class="ic" aria-hidden="true">${last ? "↺" : "→"}</span></button>
      </div>`;
  }

  // =====================================================================
  // Assistant: one conversation, aware of the product and step the visitor is on
  // =====================================================================
  let sample = null, canImages = false, ctl = null;
  const chat = { open: false, msgs: [], busy: false, lastCtx: "" };
  const onProduct = () => view.route === "product";
  function ctxKey() { return onProduct() ? `${view.product}:${view.mode}:${S().step}` : "general"; }
  function ctxLabel() {
    const u = ui();
    if (!onProduct()) return "";
    const p = P();
    return view.mode === "guide" ? `${p.name} · ${u.stepOf(S().step + 1, p.steps.length)}` : `${p.name} · ${loc(p).kind}`;
  }
  function renderChatContext() {
    const u = ui();
    $("chat").dir = u.dir;
    $("chat").classList.toggle("live", !!sample);
    $("ai-title").textContent = u.aiTitle; $("ai-state").textContent = sample ? u.live : u.off;
    $("ask-t").textContent = u.ask;
    $("ask-input").placeholder = onProduct() ? u.placeholder : u.askGeneral;
    $("photo-t").textContent = u.photo;
    $("photo-btn").hidden = !(sample && canImages);
    $("chat-close").setAttribute("aria-label", u.closeChat);
    const label = ctxLabel();
    $("ctx").innerHTML = label ? `<b>${esc(label)}</b>` : "";
    const chips = onProduct() ? loc(P()).chips : GENERAL_CHIPS;
    $("qchips").innerHTML = chips.map((c) => `<button type="button">${esc(c)}</button>`).join("");
    // mark context switches in the thread so the history stays readable
    const key = ctxKey();
    if (chat.msgs.length && key !== chat.lastCtx && label && !chat.busy) { pushMsg({ role: "note", text: label }); if (chat.open) renderThread(); }
    chat.lastCtx = key;
  }
  const MAX_MSGS = 40;
  /** Appends a message and trims old history, releasing photo previews that scroll out. */
  function pushMsg(m) {
    chat.msgs.push(m);
    while (chat.msgs.length > MAX_MSGS) { const old = chat.msgs.shift(); if (old.img) URL.revokeObjectURL(old.img); }
    return m;
  }
  const GENERAL_CHIPS = ["How do I read an IKEA manual?", "Which screwdriver do I need?", "I'm missing a part"];
  function renderThread() {
    const u = ui(), th = $("thread");
    if (!chat.msgs.length) chat.msgs.push({ role: "assistant", text: onProduct() ? u.hello : u.helloGeneral });
    th.innerHTML = chat.msgs.map((m) => {
      if (m.role === "note") return `<div class="msg note">${esc(m.text)}</div>`;
      const img = m.img ? `<img src="${m.img}" alt="">` : "";
      const body = m.pending && !m.text ? `<span class="typing" aria-label="${esc(u.thinking)}"><i></i><i></i><i></i></span>` : esc(m.text);
      return `<div class="msg ${m.role === "user" ? "me" : "bot"}"${m.pending ? ' data-live="1"' : ""}>${img}${body}</div>`;
    }).join("");
    th.scrollTop = th.scrollHeight;
  }
  function openChat(prefill) {
    chat.open = true;
    $("chat").classList.add("open"); $("chat").setAttribute("aria-hidden", "false");
    renderChatContext(); renderThread();
    if (prefill) $("ask-input").value = prefill;
    setTimeout(() => $("ask-input").focus({ preventScroll: true }), 350);
  }
  function closeChat() {
    chat.open = false;
    if (ctl) ctl.abort();
    $("chat").classList.remove("open"); $("chat").setAttribute("aria-hidden", "true");
    $("fab").focus({ preventScroll: true });
  }
  function buildPrompt(withPhoto) {
    const u = ui(), lines = [
      "You are Rakkeb, a calm, friendly furniture-assembly assistant for people in Morocco building IKEA flat-pack furniture at home.",
      `Catalogue with animated guides: ${ORDER.map((id) => `${PRODUCTS[id].name} (${PRODUCTS[id].en.kind}, article ${PRODUCTS[id].article})`).join("; ")}.`,
    ];
    if (onProduct()) {
      const p = P(), i = S().step, arr = S().tasks[i];
      lines.push("Product: " + p.context);
      lines.push("Official steps:\n" + p.steps.map((s, k) => `${k + 1}. ${s.en.title}: ${s.en.body}`).join("\n"));
      lines.push(`The user is ${view.mode === "guide" ? "on" : "looking at"} step ${i + 1}: "${p.steps[i].en.title}".` + (arr ? ` Done in this step: ${arr.filter(Boolean).length}/${arr.length}.` : ""));
    } else {
      lines.push("The user is on the home page and may not have chosen a product yet. If they mention an article number that is not in the catalogue, give general flat-pack advice and suggest the official IKEA PDF manual.");
    }
    const convo = chat.msgs.filter((m) => m.role !== "note" && !m.pending).slice(-10).map((m) => `${m.role === "user" ? "User" : "Rakkeb"}: ${m.text || "(photo)"}`).join("\n");
    lines.push("Conversation so far:\n" + convo);
    if (withPhoto) lines.push("The user just attached a photo of their assembly. Say whether it matches the current step, point out any visible mistake, and what to do next.");
    lines.push(`Reply to the user's last message in ${u.langName}. Be concrete and short: at most 4 sentences, plain text, no markdown, no headings. If the question has nothing to do with assembling furniture, say briefly that you only help with assembly.`);
    return lines.join("\n\n");
  }
  function errCopy(code) {
    const u = ui();
    if (["not_granted", "sampling_disabled", "capability_disabled", "not_declared"].includes(code)) return u.denied;
    if (code === "rate_limited") return u.busy;
    if (code === "image_rejected" || code === "images_unavailable") return u.badImage;
    return u.failed;
  }
  const REPLY_TIMEOUT = 45000;
  async function send(text, images) {
    if (chat.busy) return;
    const u = ui();
    const mine = { role: "user", text };
    if (images) mine.img = URL.createObjectURL(images[0]);
    pushMsg(mine);
    const reply = pushMsg({ role: "assistant", text: "", pending: true });
    renderThread();
    if (!sample) {
      reply.pending = false;
      // offline, repeat what the current step itself says: many steps carry no tip, so the tip alone could be empty
      const st = onProduct() ? loc(P().steps[S().step]) : null;
      reply.text = st ? [u.offText, `${st.title}. ${st.body}`, st.tip, st.warn].filter(Boolean).join("\n\n") : u.offGeneral;
      renderThread(); return;
    }
    chat.busy = true; $("ask-btn").disabled = true;
    ctl = new AbortController();
    const guard = setTimeout(() => ctl.abort(), REPLY_TIMEOUT);
    const prompt = buildPrompt(!!images);
    const bubble = () => $("thread").querySelector('[data-live="1"]');
    try {
      const opts = { signal: ctl.signal, onText: ({ text: t }) => { reply.text = t; const b = bubble(); if (b) b.textContent = t; $("thread").scrollTop = $("thread").scrollHeight; } };
      if (images) { opts.images = images; opts.cache = false; } else { opts.modelTier = "quick"; opts.cache = false; }
      const res = await sample(prompt, opts);
      reply.text = (res && res.text) || reply.text;
    } catch (e) {
      if (e && e.code === "cancelled") { reply.text = reply.text || u.failed; }
      else {
        reply.text = (e && e.text ? e.text + "\n\n" : "") + errCopy(e && e.code);
        if (e && (e.code === "not_granted" || e.code === "sampling_disabled")) sample = null;
      }
    } finally {
      clearTimeout(guard); ctl = null;
      reply.pending = false; chat.busy = false; $("ask-btn").disabled = false;
      renderThread(); renderChatContext();
    }
  }
  async function initAi() {
    try { sample = window.claude ? await window.claude.use("sample") : null; } catch (e) { console.warn("[Rakkeb] assistant unavailable", e); sample = null; }
    if (sample) { try { const l = await sample.limits(); canImages = !!(l && l.images); } catch (e) { canImages = false; } }
    renderChatContext();
  }

  // =====================================================================
  // Stage orchestration + routing
  // =====================================================================
  function stage() {
    if (!K.ok) return;
    K.mount($("canvas-box"));
    K.use(view.product);
    K.setFinish(view.product, P().finishes.find((f) => f.id === S().finish));
    K.resize();
    if (view.mode === "demo") K.showDemo(); else K.showStep(S().step);
  }
  function route() {
    const h = (location.hash || "").replace("#", "");
    if (ORDER.includes(h)) {
      const changed = view.route !== "product" || view.product !== h;
      if (view.route !== "product") stopHero();
      view.route = "product"; view.product = h;
      if (changed) persist();
      if (changed) view.mode = "demo";
      $("view-shop").hidden = true; $("view-product").hidden = false;
      renderHeader(); renderProduct();
      if (changed) { window.scrollTo(0, 0); stage(); }
    } else if (IOS) {
      // the app opens the guide on a product hash; there is no shop page in the web view
      return;
    } else {
      view.route = "shop";
      $("view-shop").hidden = false; $("view-product").hidden = true;
      renderHeader(); renderLanding(); renderChatContext(); startHero(); showQuote(quotes.i);
      if (h === "catalogue") $("catalogue").scrollIntoView();
    }
  }
  function setMode(m) { view.mode = m; renderProduct(); stage(); }
  function goStep(i) {
    const n = P().steps.length;
    S().step = Math.min(Math.max(i, 0), n - 1);
    persist(); renderProduct(); stage();
    // the app has no stacked panel to scroll to: its build mode is one full-screen stage (ios.js)
    if (!IOS && window.innerWidth < 960) $("panel").scrollIntoView({ block: "start", behavior: REDUCED ? "auto" : "smooth" });
  }
  function toggleTask(i) {
    if (view.mode !== "guide") return;
    const arr = S().tasks[S().step];
    if (!arr || i < 0 || i >= arr.length) return;
    arr[i] = !arr[i];
    // finishing every repeated action ticks the step's checklist too
    if (arr.every(Boolean)) S().subs[S().step] = S().subs[S().step].map(() => true);
    persist(); renderProduct(); stage();
  }
  K.onTask = toggleTask;
  function goShop(room) {
    view.room = room || "all";
    history.replaceState(null, "", location.pathname + location.search);
    route();
  }

  // ---------- events ----------
  window.addEventListener("hashchange", route);
  $("home-link").addEventListener("click", (e) => { e.preventDefault(); goShop("all"); window.scrollTo(0, 0); });
  $("cats").addEventListener("click", (e) => {
    const b = e.target.closest("button[data-room]"); if (!b) return;
    view.room = b.dataset.room;
    if (view.route !== "shop") goShop(view.room); else { renderHeader(); renderGrid(); }
    $("catalogue").scrollIntoView({ behavior: REDUCED ? "auto" : "smooth" });
  });
  $("crumbs").addEventListener("click", (e) => {
    const a = e.target.closest("a"); if (!a) return;
    e.preventDefault(); goShop(a.dataset.room);
    if (a.dataset.room) $("catalogue").scrollIntoView();
  });
  $("search").addEventListener("input", (e) => {
    view.query = e.target.value;
    if (view.route !== "shop") goShop(view.room);
    renderGrid();
    if (view.query) $("catalogue").scrollIntoView({ behavior: REDUCED ? "auto" : "smooth", block: "start" });
  });
  $("lookup").addEventListener("submit", (e) => {
    e.preventDefault();
    const res = lookupRef($("ref").value);
    if (res.kind === "hit" && $("ref-out").querySelector(`a[href="#${res.id}"]`)) { location.hash = res.id; return; }
    renderLookup(res);
    if (res.kind === "hit") { const k = ORDER.indexOf(res.id); if (k !== hero.i && hero.on) playHero(k); }
  });
  $("ref").addEventListener("input", () => { if (!$("ref").value.trim()) $("ref-out").innerHTML = ""; });
  $("ref-out").addEventListener("click", (e) => {
    const more = e.target.closest("[data-more-refs]");
    if (more) { const rest = more.previousElementSibling; rest.hidden = false; more.remove(); rest.querySelector("a")?.focus(); return; }
    const b = e.target.closest("[data-ask-ref]"); if (b) openChat(`I'm assembling IKEA article ${b.dataset.askRef}. Where do I start?`); });
  $("hero-dots").addEventListener("click", (e) => { const b = e.target.closest("[data-hero]"); if (b) playHero(Number(b.dataset.hero)); });
  $("quote-nav").addEventListener("click", (e) => { const b = e.target.closest("[data-q]"); if (b) showQuote(Number(b.dataset.q)); });
  $("m-demo").addEventListener("click", () => setMode("demo"));
  $("m-guide").addEventListener("click", () => setMode("guide"));
  $("mark").addEventListener("click", () => { const a = nextIndex(S().tasks[S().step]); if (a >= 0) toggleTask(a); });
  $("z-in").addEventListener("click", () => K.zoomBy(1.25));
  $("z-out").addEventListener("click", () => K.zoomBy(0.8));
  $("z-reset").addEventListener("click", () => K.resetView());
  $("c-play").addEventListener("click", () => { K.paused = !K.paused; K.paused ? gsap.globalTimeline.pause() : gsap.globalTimeline.resume(); renderProduct(); });
  $("c-slow").addEventListener("click", () => { K.slow = !K.slow; gsap.globalTimeline.timeScale(K.slow ? 0.5 : 1); renderProduct(); });
  $("c-replay").addEventListener("click", () => { if (K.paused) { K.paused = false; gsap.globalTimeline.resume(); renderProduct(); } stage(); });
  $("panel").addEventListener("click", (e) => {
    const sw = e.target.closest("button[data-finish]");
    if (sw) { S().finish = sw.dataset.finish; persist(); renderProduct(); if (K.ok) K.setFinish(view.product, P().finishes.find((f) => f.id === S().finish)); return; }
    const st = e.target.closest("button[data-step]");
    if (st) { goStep(Number(st.dataset.step)); return; }
    const part = e.target.closest("button[data-part]");
    if (part) {
      const lit = K.ok ? K.highlight(view.product, Number(part.dataset.part)) : 0;
      document.querySelectorAll("button[data-part]").forEach((x) => { const on = x === part && lit > 0; x.classList.toggle("on", on); x.setAttribute("aria-pressed", String(on)); });
      part.classList.toggle("hidden-now", !lit);
      const status = $("box-status"); if (status) status.textContent = lit ? "" : ui().boxHidden || UI.en.boxHidden;
      // stacked layout: bring the stage into view so the tap has a visible result
      if (lit && matchMedia("(max-width: 960px)").matches) document.querySelector(".stage").scrollIntoView({ behavior: REDUCED ? "auto" : "smooth", block: "center" });
      clearTimeout(part._t); part._t = setTimeout(() => { part.classList.remove("on", "hidden-now"); part.setAttribute("aria-pressed", "false"); if (status) status.textContent = ""; }, 2600);
      return;
    }
    const b = e.target.closest("[data-act]"); if (!b) return;
    const act = b.dataset.act;
    if (act === "start") setMode("guide");
    else if (act === "info") setMode("demo");
    else if (act === "ask") openChat();
    else if (act === "prev") goStep(S().step - 1);
    else if (act === "next") { S().subs[S().step] = S().subs[S().step].map(() => true); goStep(S().step + 1); }
    else if (act === "restart") { const f = S().finish; state.by[view.product] = Object.assign(fresh(view.product), { finish: f }); persist(); goStep(0); }
  });
  $("panel").addEventListener("change", (e) => {
    const k = Number(e.target.dataset.sub); if (!Number.isInteger(k)) return;
    S().subs[S().step][k] = e.target.checked; persist();
    const wasDone = !!$("panel").querySelector(".done-msg");
    if (stepComplete(view.product, S().step) !== wasDone) renderProduct();
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && chat.open) { closeChat(); return; }
    if (view.route !== "product" || view.mode !== "guide" || e.target.closest("input, textarea")) return;
    const fwd = ui().dir === "rtl" ? "ArrowLeft" : "ArrowRight", back = ui().dir === "rtl" ? "ArrowRight" : "ArrowLeft";
    if (e.key === fwd && S().step < P().steps.length - 1) goStep(S().step + 1);
    if (e.key === back && S().step > 0) goStep(S().step - 1);
  });
  $("fab").addEventListener("click", () => openChat());
  $("chat-top").addEventListener("click", () => (chat.open ? closeChat() : openChat()));
  $("chat-close").addEventListener("click", closeChat);
  $("ask-form").addEventListener("submit", (e) => { e.preventDefault(); const q = $("ask-input").value.trim(); if (!q) return; $("ask-input").value = ""; send(q); });
  $("qchips").addEventListener("click", (e) => { const c = e.target.closest("button"); if (c) send(c.textContent); });
  $("photo-input").addEventListener("change", (e) => { const f = e.target.files && e.target.files[0]; if (f) send(ui().photo, [f]); e.target.value = ""; });
  $("grid").addEventListener("click", (e) => { if (e.target.closest("[data-more]")) openChat(); });
  if ("ResizeObserver" in window) new ResizeObserver(fitMore).observe($("grid"));
  tilt($("grid"), 6); $("grid").dataset.tilt = ".card";
  tilt(document.querySelector(".stage3d"), 5); document.querySelector(".stage3d").dataset.tilt = ".hero-stage";

  document.addEventListener("visibilitychange", () => { scheduleHero(); if (!document.hidden && view.route === "shop") showQuote(quotes.i); });
  if ("IntersectionObserver" in window) new IntersectionObserver(([en]) => { hero.visible = en.isIntersecting; scheduleHero(); }).observe($("hero-stage"));

  // ---------- boot ----------
  const fb = $("fallback"); if (fb) fb.textContent = UI[state.lang].noGl;
  // the app's catalogue has its own thumbnails, so the guide skips rendering 22 of them at boot
  if (K.ok && !IOS) {
    try {
      ORDER.forEach((id) => { K.use(id); K.setFinish(id, PRODUCTS[id].finishes.find((f) => f.id === state.by[id].finish)); thumbs[id] = K.snapshot(id, 720, 540); });
    } catch (err) { console.error("[Rakkeb] thumbnails failed", err); }
  }
  route();
  if (!IOS) { showQuote(0); initAi(); }
