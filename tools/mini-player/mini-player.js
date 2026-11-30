// Mini player for conformance (Appendix A 1A; handoff #121 item 1).
//
// It plays the slides and parts of an Egatari file using only what this specification defines:
// the slides (§8.0), the parts and their registry (§6.1), and the component contract (§8.4).
// It has no `DECK`, does not read the bundled player's script, and gives parts nothing but `ctx`.
// It is a test instrument, not a player for people: no audio, no timeline, no presenter's view.
//
// Use: load the file's slides, styles and parts into a page, then load this script and call
//   MiniPlayer.start() → Promise of the state
//   MiniPlayer.go(i, K)          slide index i, slide step K (0 … max, or "concl")
//   MiniPlayer.seek(i, K, t)     as go, at time t (seconds; Infinity for the final state)
//   MiniPlayer.state()           {slide, step, slides, components, reports, errors, registry}
// Every exception a part throws while the player calls it is caught and recorded (§6.1 Containment).
(function () {
  "use strict";
  var STAGE_W = 1280, STAGE_H = 720;
  var reports = [], errors = [], visitedSet = Object.create(null), failedEls = new Set();
  var slides = [], cur = { i: 0, K: 0 }, started = false;

  // §8.0 Structure: slides are <section class="slide"> inside #stage, in document order
  function slideElements() {
    var stage = document.getElementById("stage");
    return stage ? Array.prototype.filter.call(stage.children, function (e) { return e.localName === "section" && e.classList.contains("slide"); }) : [];
  }
  function lang() {
    var meta = document.getElementById("deck-meta");
    try { var m = meta ? JSON.parse(meta.textContent) : null; if (m && typeof m.lang === "string") return m.lang; } catch (e) { /* fall back */ }
    return document.documentElement.lang || "und";
  }
  // §8.4: a component is a custom element whose class has render(); it is defined only if its part was defined (§6.1)
  function isComponent(e) {
    if (e.localName.indexOf("-") < 0) return false;
    var C = customElements.get(e.localName);
    return !!C && typeof C.prototype.render === "function";
  }
  function stepsOf(c) {
    // §8.4 Steps of a component: the steps attribute wins; otherwise the declared number (read before mount)
    var a = c.getAttribute("steps");
    if (a !== null && /^\d+$/.test(a)) return +a;
    var n = safe(c, "steps", function () { return c.steps; });
    return typeof n === "number" && n >= 0 && isFinite(n) ? Math.floor(n) : 0;
  }
  function fromOf(c) {
    var a = c.getAttribute("data-from");
    return a !== null && /^\d+$/.test(a) ? +a : 1;
  }
  function safe(c, what, fn) {
    try { return fn(); } catch (e) {
      errors.push({ element: c.localName, call: what, message: String(e && e.message || e) });
      return undefined;
    }
  }
  // §8.0 Steps: data-step, automatic list steps, components' ranges, and the conclusion line
  function analyse(s, i) {
    var comps = Array.prototype.filter.call(s.querySelectorAll("*"), isComponent);
    var max = 0, auto = false;
    var stepped = s.querySelectorAll("[data-step]");
    Array.prototype.forEach.call(stepped, function (e) { var k = +e.getAttribute("data-step"); if (k > max) max = k; });
    var isStatic = s.classList.contains("static"), noStep = s.classList.contains("nostep");
    if (!isStatic && !noStep && !stepped.length && !s.querySelector("[data-from]")) {
      var items = s.querySelectorAll(".body > ul > li, .body > ol > li");
      Array.prototype.forEach.call(items, function (li, j) { li.setAttribute("data-mini-step", String(j + 1)); });
      if (items.length) { max = Math.max(max, items.length); auto = true; }
    }
    var info = comps.map(function (c) { var n = stepsOf(c), f = fromOf(c); if (n > 0) max = Math.max(max, f + n - 1); return { el: c, steps: n, from: f, mounted: false }; });
    var concl = s.querySelector(":scope > .concl");
    var h = s.querySelector("h1, h2");
    return { el: s, key: s.id || String(i), title: h ? (h.getAttribute("data-title") || h.textContent.trim()) : "", max: max, concl: !!concl && !isStatic && !s.classList.contains("noconcl"), comps: info, auto: auto };
  }
  function ctxFor(sl, extra, el) {
    return Object.assign({
      mode: "talk", preview: false, slide: sl.key, instant: false, reset: false, entered: false, lang: lang(),
      slides: slides.map(function (x) { return Object.freeze({ key: x.key, title: x.title, steps: x.max, concl: x.concl }); }),
      go: function (key, step) { var j = slides.findIndex(function (x) { return x.key === key; }); if (j >= 0) go(j, step === undefined ? 0 : step); },
      report: function (code, message) {
        reports.push({ slide: sl.key, element: el ? el.localName + (el.id ? '#' + el.id : '') : null, code: String(code), message: String(message) });
        if (el && String(code) === 'error') failedEls.add(el);   // a contained failure: the part shows its fallback from now on (§6.1)
      },
      visited: function (key) { return !!visitedSet[key]; },
      extend: function () { return 0; },
      answer: function () {},
      live: null
    }, extra || {});
  }
  // §8.0 visibility of numbered steps (the player's own styling; themes may animate, this instrument does not)
  function showSteps(sl, K) {
    var kNum = K === "concl" ? sl.max + 1 : K;
    Array.prototype.forEach.call(sl.el.querySelectorAll("[data-step], [data-mini-step]"), function (e) {
      var k = +(e.getAttribute("data-step") || e.getAttribute("data-mini-step"));
      e.style.visibility = k <= kNum ? "" : "hidden";
    });
    var concl = sl.el.querySelector(":scope > .concl");
    if (concl && sl.concl) concl.style.visibility = K === "concl" ? "" : "hidden";
  }
  function renderAt(sl, K, t, flags) {
    var kNum = K === "concl" ? sl.max + 1 : K;
    sl.comps.forEach(function (c) {
      if (!c.mounted) return;
      var rel = kNum - c.from + 1, k = Math.max(0, Math.min(c.steps, rel));
      var tt = rel >= 1 && rel <= c.steps ? t : Infinity;   // §8.4: outside its range the component is at (k, ∞)
      var ctx = ctxFor(sl, flags, c.el);
      safe(c.el, "render", function () { c.el.render(k, tt, ctx); });
    });
  }
  function mountSlide(sl) {
    sl.comps.forEach(function (c) {
      if (c.mounted) return;
      var ctx = ctxFor(sl, { instant: true }, c.el);
      safe(c.el, "mount", function () { c.el.mount(ctx); });
      c.mounted = true;   // a part that threw is contained; it still counts as mounted so the player does not retry
    });
  }
  function show(i) {
    slides.forEach(function (x, j) { x.el.style.display = j === i ? "" : "none"; });
  }
  function seek(i, K, t) {
    if (!started) throw new Error("MiniPlayer.start() first");
    var sl = slides[i];
    if (!sl) throw new RangeError("no slide " + i);
    var entered = i !== cur.i || !visitedSet[sl.key];
    show(i);
    visitedSet[sl.key] = true;
    mountSlide(sl);
    if (entered) sl.comps.forEach(function (c) { if (typeof c.el.layout === "function") { var ctx = ctxFor(sl, { instant: true, entered: false }, c.el); safe(c.el, "layout", function () { c.el.layout(ctx); }); } });
    showSteps(sl, K);
    renderAt(sl, K, t, { entered: entered, instant: t === Infinity });
    cur = { i: i, K: K };
    return state();
  }
  function go(i, K) { return seek(i, K, Infinity); }
  function state() {
    var reg = globalThis.egatariParts && typeof globalThis.egatariParts.status === "function" ? globalThis.egatariParts.status() : null;
    return {
      slide: cur.i, step: cur.K,
      slides: slides.map(function (x) { return { key: x.key, max: x.max, concl: x.concl, components: x.comps.map(function (c) { return { element: c.el.localName, steps: c.steps, from: c.from, mounted: c.mounted }; }) }; }),
      reports: reports.slice(), errors: errors.slice(), registry: reg
    };
  }
  function start() {
    // §8.4: mount only after the stage is laid out and the fonts in use have loaded
    var stage = document.getElementById("stage");
    if (stage) { stage.style.width = STAGE_W + "px"; stage.style.height = STAGE_H + "px"; }
    return (document.fonts ? document.fonts.ready : Promise.resolve()).then(function () {
      return new Promise(function (r) { requestAnimationFrame(function () { requestAnimationFrame(r); }); });
    }).then(function () {
      slides = slideElements().map(analyse);
      started = true;
      return slides.length ? go(0, 0) : state();
    });
  }
  // whether a component has reported a contained failure (code error): its later renderings are its fallback, not a function of (k, t)
  function failed(el) { return failedEls.has(el); }
  globalThis.MiniPlayer = Object.freeze({ start: start, go: go, seek: seek, state: state, failed: failed });
})();
