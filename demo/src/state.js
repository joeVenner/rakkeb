  // =====================================================================
  // State
  // =====================================================================
  const KEY = "rakkeb-atelier-v2";
  const webStore = {
    get() { try { return JSON.parse(localStorage.getItem(KEY) || "null"); } catch (e) { return null; } },
    set(v) { try { localStorage.setItem(KEY, JSON.stringify(v)); } catch (e) { /* storage blocked: state stays in memory */ } },
  };
  /**
   * iOS app: progress lives in the app, not in the web view's localStorage (which iOS may purge). The app injects the
   * saved state as `window.rakkebSaved` before this script runs (a document-start user script), and every save goes
   * back through the `progress` message handler with a per-product summary for the native catalogue.
   */
  const appStore = {
    get() { const v = window.rakkebSaved; return v && typeof v === "object" ? v : null; },
    set(v) {
      const h = window.webkit && window.webkit.messageHandlers && window.webkit.messageHandlers.progress;
      if (!h) return;
      const summary = {};
      ORDER.forEach((id) => { summary[id] = { step: v.by[id].step, done: doneSteps(id), pct: progressPct(id), started: isStarted(id) }; });
      try { h.postMessage({ state: v, summary }); } catch (e) { console.error("[Rakkeb] progress not saved", e); }
    },
  };
  const store = IOS ? appStore : webStore;
  /**
   * The steps' structure: saved progress from a different step list means other work, so it is dropped. Structure only
   * (tasks and subs per step), plus a product's `rev`: bump `rev` when steps are reordered with the same shape
   * (KNARREVIK, v124). Copy edits keep progress (review v125: titles in the signature wiped it on every wording fix).
   */
  const stepSig = (id) => `${PRODUCTS[id].rev || 0}:` + PRODUCTS[id].steps.map((s) => `${s.tasks || 0}|${s.en.subs.length}`).join("/");
  function fresh(id) {
    const p = PRODUCTS[id];
    return { sig: stepSig(id), step: 0, finish: p.finishes[0].id, tasks: p.steps.map((s) => (s.tasks ? Array(s.tasks).fill(false) : null)), subs: p.steps.map((s) => s.en.subs.map(() => false)) };
  }
  function load() {
    const s = store.get() || {};
    // English only for now; the FR / Darija copy stays in the data for a later language switch.
    const out = { lang: "en", by: {}, last: ORDER.includes(s.last) ? s.last : null };
    ORDER.forEach((id) => {
      const b = fresh(id), v = s.by && s.by[id];
      // a save with no sig predates v124 and is kept; one with a different sig is from another step list
      if (v && v.sig && v.sig !== b.sig) { if (PRODUCTS[id].finishes.some((f) => f.id === v.finish)) b.finish = v.finish; }
      else if (v) {
        if (Number.isInteger(v.step) && v.step >= 0 && v.step < PRODUCTS[id].steps.length) b.step = v.step;
        if (PRODUCTS[id].finishes.some((f) => f.id === v.finish)) b.finish = v.finish;
        if (Array.isArray(v.tasks)) b.tasks = b.tasks.map((t, i) => (t && Array.isArray(v.tasks[i]) && v.tasks[i].length === t.length ? v.tasks[i].map(Boolean) : t));
        if (Array.isArray(v.subs)) b.subs = b.subs.map((t, i) => (Array.isArray(v.subs[i]) && v.subs[i].length === t.length ? v.subs[i].map(Boolean) : t));
      }
      out.by[id] = b;
    });
    return out;
  }
  const state = load();
  const view = { route: "shop", product: "lack", mode: "demo", room: "all", query: "" };
  const P = () => PRODUCTS[view.product];
  const S = () => state.by[view.product];
  /** Every save happens on a product page, so the product being saved is also the latest build. */
  const persist = () => { state.last = view.product; store.set(state); };
  const nextIndex = (arr) => (arr ? arr.findIndex((v) => !v) : -1);
  const stepComplete = (id, i) => {
    const st = state.by[id];
    const t = st.tasks[i];
    return st.subs[i].every(Boolean) && (!t || t.every(Boolean));
  };
  /** Steps fully ticked off, for progress bars. */
  const doneSteps = (id) => PRODUCTS[id].steps.reduce((n, _, i) => n + (stepComplete(id, i) ? 1 : 0), 0);
  /** Share of the build behind you: the furthest of steps ticked off and the step you are on. */
  const progressPct = (id) => Math.round((Math.max(doneSteps(id), state.by[id].step) / PRODUCTS[id].steps.length) * 100);
  const isStarted = (id) => { const st = state.by[id]; return st.step > 0 || st.subs.some((s) => s.some(Boolean)) || st.tasks.some((t) => t && t.some(Boolean)); };
  const fmtPrice = (n) => (Number.isInteger(n) ? String(n) : n.toFixed(2).replace(".", ",")) + " MAD";

