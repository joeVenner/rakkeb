  // =====================================================================
  // iOS build mode (IOS=1 builds only; concatenated before app.js, whose renderProduct calls renderBuildMode)
  // The guided build on a phone: the 3D stage fills the screen, with play / pause instead of ticking checklists,
  // a step-level "Mark done", and the step's text in a sheet opened on demand. State is the same as the web's:
  // marking a step done ticks its subs and tasks, so the app's progress summary and resume card need no change.
  // =====================================================================
  const BM = {
    exit: "Product", details: "Details", close: "Close", markDone: "Mark done", nextStep: "Next step", finished: "Back to product",
    prev: "Previous step", next: "Next step", replay: "Replay step", play: "Play", pause: "Pause",
    allDone: "All steps done.", steps: "Steps", todo: "What to do", startOver: "Start over",
    ringHint: (n) => n > 1 ? "Tap each red ring when that part is done" : "Tap the red ring when that part is done",
  };
  /** Pauses or resumes every animation on stage (the same switch as the web's play button). */
  function setPaused(on) {
    K.paused = on;
    if (on) gsap.globalTimeline.pause(); else gsap.globalTimeline.resume();
  }
  /** A step change always lands playing: a paused timeline would show the new step frozen at its first frame. */
  function bmGo(i) { if (K.paused) setPaused(false); goStep(i); }
  function markStepDone() {
    const st = S(), i = st.step;
    st.subs[i] = st.subs[i].map(() => true);
    if (st.tasks[i]) st.tasks[i] = st.tasks[i].map(() => true);
    if (i < P().steps.length - 1) { bmGo(i + 1); return; }
    persist(); renderProduct(); stage(); // the last step stays on screen, its finished pose shown
  }
  function sheetHtml() {
    const u = ui(), p = P(), st = S(), lang = state.lang, i = st.step, step = p.steps[i], c = loc(step);
    const parts = step.parts.map(([q, k, ref]) => `<span class="chip"><span class="q">${esc(q)}</span>${esc(p.partNames[k][lang] || p.partNames[k].en)}${ref ? ` <span class="ref">${esc(ref)}</span>` : ""}</span>`).join("");
    const dots = p.steps.map((s, k) => `<li><button type="button" data-bm-step="${k}" class="${stepComplete(view.product, k) ? "done" : ""}"${k === i ? ' aria-current="step"' : ""} aria-label="${esc(u.stepOf(k + 1, p.steps.length))}: ${esc(loc(s).label)}">${stepComplete(view.product, k) ? "✓" : k + 1}</button></li>`).join("");
    return `<div class="blk"><h3>${esc(BM.steps)}</h3><ol class="stepper">${dots}</ol></div>
      <div class="g-head"><div class="meta"><span>${esc(u.stepOf(i + 1, p.steps.length))}</span><span aria-hidden="true">·</span><span>${esc(u.about)} ${step.min} ${esc(u.min)}</span></div><h2>${esc(c.title)}</h2><p>${esc(c.body)}</p></div>
      ${parts ? `<div class="blk"><h3>${esc(u.partsStep)}</h3><div class="chips">${parts}</div></div>` : ""}
      <div class="blk"><h3>${esc(u.tools)}</h3><div class="chips">${step.tools.map((k) => toolChip(k, lang)).join("")}</div></div>
      <div class="blk"><h3>${esc(BM.todo)}</h3><ol class="bm-todo">${c.subs.map((s) => `<li>${esc(s)}</li>`).join("")}</ol></div>
      ${c.do || c.dont ? `<div class="dd">${c.do ? `<div class="do"><b>✓ ${esc(u.doL)}</b>${esc(c.do)}</div>` : ""}${c.dont ? `<div class="dont"><b>✕ ${esc(u.dontL)}</b>${esc(c.dont)}</div>` : ""}</div>` : ""}
      ${c.warn ? `<div class="note warn"><b>${esc(u.warn)}:</b> ${esc(c.warn)}</div>` : ""}
      ${c.tip ? `<div class="note tip"><b>${esc(u.tip)}:</b> ${esc(c.tip)}</div>` : ""}
      ${doneSteps(view.product) === p.steps.length ? `<button class="ghost" type="button" data-bm-act="restart">${esc(BM.startOver)}</button>` : ""}`;
  }
  function setText(el, t) { if (el.textContent !== t) el.textContent = t; }
  function sheetOpen() { return !$("bm-sheet").hidden; }
  function openSheet() {
    clearTimeout(openSheet.t);
    $("bm-sheet-body").innerHTML = sheetHtml();
    $("bm-sheet-body").scrollTop = 0;
    $("bm-scrim").hidden = false; $("bm-sheet").hidden = false;
    $("bm").inert = true; // the bars under the sheet are out of reach (Tab, VoiceOver) while it is open
    void $("bm-sheet").offsetHeight; // a style flush, so the slide-in runs from the hidden pose
    document.documentElement.classList.add("bm-sheet-on");
    $("bm-close").focus();
  }
  /** Slides the sheet out; `now` skips the animation (leaving build mode). */
  function closeSheet(now) {
    if (!sheetOpen()) return;
    document.documentElement.classList.remove("bm-sheet-on");
    $("bm").inert = false;
    const hide = () => { if (!document.documentElement.classList.contains("bm-sheet-on")) { $("bm-scrim").hidden = true; $("bm-sheet").hidden = true; } };
    clearTimeout(openSheet.t);
    if (now === true || REDUCED) hide(); else openSheet.t = setTimeout(hide, 320);
    if (now !== true) $("bm-details").focus();
  }
  /** Called at the end of every renderProduct: shows build mode in guide mode and keeps its bars in step. */
  function renderBuildMode() {
    const on = view.route === "product" && view.mode === "guide";
    document.documentElement.classList.toggle("building", on);
    $("bm").hidden = !on;
    // the zoom bar joins the build-mode layer while building (above the stage, between its top and bottom bars)
    const zoom = $("zoombar"), home = on ? $("bm") : document.querySelector(".stage");
    if (zoom && home && zoom.parentElement !== home) home.appendChild(zoom);
    if (!on) { closeSheet(true); return; }
    const u = ui(), p = P(), st = S(), i = st.step, n = p.steps.length, c = loc(p.steps[i]);
    const done = stepComplete(view.product, i), last = i === n - 1, tasks = st.tasks[i];
    $("bm-exit-t").textContent = BM.exit;
    $("bm-details-t").textContent = BM.details;
    $("bm-close").textContent = BM.close;
    $("bm-sheet-h").textContent = c.title;
    // the caption is a live region: rewrite it only when it changes, not on every play/pause or ring tap
    setText($("bm-meta"), `${u.stepOf(i + 1, n)} · ${u.about} ${p.steps[i].min} ${u.min}`);
    setText($("bm-title"), last && done ? BM.allDone : c.title);
    $("bm-bar").style.width = `${Math.round((doneSteps(view.product) / n) * 100)}%`;
    // a step with repeated actions (four screws, two cams) keeps its count; tapping a ring on stage ticks one
    $("bm-count").hidden = !tasks;
    if (tasks) $("bm-count").textContent = u.count(tasks.filter(Boolean).length, tasks.length);
    // until the first ring of the step is tapped, say what the rings are for; it needs no memory: a ticked ring ends it
    const showHint = !!tasks && !tasks.some(Boolean);
    $("bm-hint").hidden = !showHint;
    if (showHint) setText($("bm-hint-t"), BM.ringHint(tasks.length));
    $("bm-prev").disabled = i === 0; $("bm-prev").setAttribute("aria-label", BM.prev);
    $("bm-next").disabled = last; $("bm-next").setAttribute("aria-label", BM.next);
    $("bm-replay").setAttribute("aria-label", BM.replay);
    $("bm-play").setAttribute("aria-label", K.paused ? BM.play : BM.pause);
    $("bm-play").setAttribute("aria-pressed", String(!!K.paused));
    $("bm-play-i").textContent = K.paused ? "▶" : "❚❚";
    const main = $("bm-main");
    main.textContent = !done ? BM.markDone : last ? BM.finished : BM.nextStep;
    main.dataset.act = !done ? "mark" : last ? "exit" : "next";
    main.classList.toggle("done", done);
    if (sheetOpen()) $("bm-sheet-body").innerHTML = sheetHtml();
  }

  $("bm-exit").addEventListener("click", () => { if (K.paused) setPaused(false); setMode("demo"); window.scrollTo(0, 0); });
  $("bm-details").addEventListener("click", openSheet);
  $("bm-close").addEventListener("click", closeSheet);
  $("bm-scrim").addEventListener("click", closeSheet);
  $("bm-prev").addEventListener("click", () => bmGo(S().step - 1));
  $("bm-next").addEventListener("click", () => bmGo(S().step + 1));
  $("bm-replay").addEventListener("click", () => { if (K.paused) setPaused(false); stage(); renderProduct(); });
  $("bm-play").addEventListener("click", () => { setPaused(!K.paused); renderProduct(); });
  $("bm-main").addEventListener("click", () => {
    const act = $("bm-main").dataset.act;
    if (act === "mark") markStepDone();
    else if (act === "next") bmGo(S().step + 1);
    else $("bm-exit").click();
  });
  $("bm-sheet-body").addEventListener("click", (e) => {
    if (e.target.closest('[data-bm-act="restart"]')) {
      const f = S().finish; state.by[view.product] = Object.assign(fresh(view.product), { finish: f });
      closeSheet(); bmGo(0); return;
    }
    const b = e.target.closest("button[data-bm-step]"); if (!b) return;
    closeSheet(); bmGo(Number(b.dataset.bmStep));
  });
  // capture phase: with the sheet open, keys belong to it (app.js's arrow keys would change step underneath)
  document.addEventListener("keydown", (e) => {
    if (!sheetOpen()) return;
    if (e.key === "Escape") closeSheet();
    if (e.key.startsWith("Arrow")) e.stopPropagation();
  }, true);
