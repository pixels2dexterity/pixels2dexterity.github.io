/* Hypothesis explorer (Method section): the visitor picks where the object starts and when the hand takes it; the page
   plays that hypothesis drawn over the input video (from its own camera) and in physics (one fixed view for all 20),
   with its score (the paper's gain), its rank among the 20 and how it ends. A strip shows all 20 scores; any dot can be
   picked. Data: the JSON named by data-src (written by site_media_build_b/make_explore_json.py from the system's own
   results, nothing typed by hand). */
(function () {
  "use strict";
  var root = document.getElementById("explore");
  if (!root) return;
  var $ = function (r) { return root.querySelector('[data-role="' + r + '"]'); };
  var vid = $("exvid"), phy = $("exphy"), startBox = $("exstart"), tauBox = $("extau"), strip = $("exstrip");
  var reduce = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var D = null, cur = null, all20 = false, inView = false, token = 0;

  /* where the object starts: grouped as the paper groups them */
  var GROUPS = [
    { label: "on the table", keys: [["rest", "stable pose"]] },
    { label: "in the hand", keys: [["held", "as fitted"], ["held180", "turned 180°"], ["nearer", "2–4 cm nearer"], ["farther", "2–4 cm farther"]] }
  ];
  var TAUS = [[-16, "16 frames early"], [-8, "8 frames early"], [0, "as estimated"], [8, "8 frames late"]];
  /* how each hypothesis ends (measured on its last simulated frame), in words; {o} is the object */
  var OUT = {
    "set down upright": "The {o} is carried and set down upright.",
    "tips over": "The {o} tips over and ends on its side.",
    "left hanging in the air": "The {o} is left hanging in the air.",
    "left hanging in the air, tilted": "The {o} is left hanging in the air, tilted.",
    "stands": "The {o} ends upright.",
    "falls over": "The {o} falls over.",
    "left in the air": "The {o} is left hanging in the air."
  };
  function ord(n) { var s = ["th", "st", "nd", "rd"], v = n % 100; return n + (s[(v - 20) % 10] || s[v] || s[0]); }
  function poster(src) { return src.replace("static/videos/", "static/videos/poster/").replace(/\.mp4$/, ".jpg"); }
  function el(tag, cls, txt) { var e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; }
  function find(start, tau) { for (var i = 0; i < D.hyps.length; i++) if (D.hyps[i].start === start && D.hyps[i].tau === tau) return D.hyps[i]; return null; }
  function byTag(t) { for (var i = 0; i < D.hyps.length; i++) if (D.hyps[i].tag === t) return D.hyps[i]; return null; }

  fetch(root.getAttribute("data-src"), { cache: "no-cache" }).then(function (r) { return r.json(); }).then(function (data) {
    D = data;
    build();
    select((D.start_with && byTag(D.start_with)) || find("rest", 0) || D.hyps[0], true);   /* open on a guess that fails */
  }).catch(function (e) { console.warn(e); root.classList.add("is-empty"); });

  function radio(box, label, on, pick) {
    var b = el("button", "ex-opt", label);
    b.type = "button";
    b.setAttribute("role", "radio");
    b.addEventListener("click", pick);
    b._on = on;
    box.appendChild(b);
    return b;
  }
  var startBtns = [], tauBtns = [], dots = [];
  function build() {
    GROUPS.forEach(function (g) {
      var row = el("div", "ex-grp");
      row.appendChild(el("span", "ex-gl", g.label));
      var opts = el("div", "ex-gopts");
      g.keys.forEach(function (k) {
        startBtns.push(radio(opts, k[1], k[0], function () { select(find(k[0], cur.tau)); }));
      });
      row.appendChild(opts);
      startBox.appendChild(row);
    });
    TAUS.forEach(function (t) { tauBtns.push(radio(tauBox, t[1], t[0], function () { select(find(cur.start, t[0])); })); });
    /* the strip: every hypothesis at its score */
    var lo = Infinity, hi = -Infinity;
    D.hyps.forEach(function (h) { lo = Math.min(lo, h.score); hi = Math.max(hi, h.score); });
    var pad = (hi - lo) * 0.06;
    lo -= pad; hi += pad;
    $("exmin").textContent = (lo + pad).toFixed(2);
    $("exmax").textContent = (hi - pad).toFixed(2);
    D.hyps.slice().sort(function (a, b) { return a.score - b.score; }).forEach(function (h, i) {
      var d = el("button", "ex-dot" + (h.tag === D.kept ? " is-kept" : ""));
      d.type = "button";
      d.style.left = ((h.score - lo) / (hi - lo) * 100).toFixed(2) + "%";
      d.style.setProperty("--row", String(i % 2));
      d.setAttribute("aria-label", D.starts[h.start] + ", " + D.taus[String(h.tau)] + ": score " + h.score.toFixed(2));
      d.title = D.starts[h.start] + " · " + D.taus[String(h.tau)] + " · " + h.score.toFixed(2);
      d.addEventListener("click", function () { select(h); });
      d._h = h;
      strip.appendChild(d);
      dots.push(d);
    });
    $("exbest").addEventListener("click", function () { select(byTag(D.kept)); });
    $("exrand").addEventListener("click", function () {
      var pool = D.hyps.filter(function (h) { return h !== cur; });
      select(pool[Math.floor(Math.random() * pool.length)]);
    });
    $("exall").addEventListener("click", function () {
      all20 = !all20;
      this.setAttribute("aria-pressed", all20 ? "true" : "false");
      load();
    });
    if ("IntersectionObserver" in window) {
      new IntersectionObserver(function (es) {
        inView = es[0].isIntersecting;
        if (inView) play(); else { vid.pause(); phy.pause(); }
      }, { threshold: 0.2 }).observe(root);
    } else inView = true;
    document.addEventListener("visibilitychange", function () { if (document.hidden) { vid.pause(); phy.pause(); } else play(); });
    vid.addEventListener("timeupdate", function () {
      if (phy.readyState >= 2 && !phy.paused && Math.abs(phy.currentTime - vid.currentTime) > 0.1) phy.currentTime = vid.currentTime;
    });
  }

  function select(h, first) {
    if (!h) return;
    var same = cur === h;
    cur = h;
    startBtns.forEach(function (b) { b.setAttribute("aria-checked", b._on === h.start ? "true" : "false"); });
    tauBtns.forEach(function (b) { b.setAttribute("aria-checked", b._on === h.tau ? "true" : "false"); });
    dots.forEach(function (d) { d.classList.toggle("is-on", d._h === h); });
    var kept = h.tag === D.kept;
    root.classList.toggle("is-kept", kept);
    $("exnum").textContent = h.score.toFixed(2);
    $("exrank").textContent = ord(h.rank) + " of " + D.hyps.length;
    $("exkept").hidden = !kept;
    $("exout").textContent = (OUT[h.outcome] || h.outcome).replace("{o}", D.object || "object");
    $("exbest").disabled = kept;
    if (!same || first) load();
  }

  function load() {
    var my = ++token;
    var a = cur.video, b = all20 ? (D.all20 || cur.physics) : cur.physics;
    root.classList.add("is-loading");
    [[vid, a], [phy, b]].forEach(function (p) {
      var v = p[0], src = p[1];
      v.closest(".media").classList.remove("is-missing");
      if (v.getAttribute("src") === src) return;
      v.poster = poster(src);
      v.src = src;
      v.load();
    });
    var ready = 0;
    [vid, phy].forEach(function (v) {
      function ok() {
        v.removeEventListener("loadeddata", ok);
        if (my !== token) return;
        if (++ready === 2) { root.classList.remove("is-loading"); restart(); }
      }
      function bad() { v.removeEventListener("error", bad); v.closest(".media").classList.add("is-missing"); if (my === token && ++ready === 2) root.classList.remove("is-loading"); }
      if (v.readyState >= 2) ok(); else { v.addEventListener("loadeddata", ok); v.addEventListener("error", bad); }
    });
  }
  function restart() {
    try { vid.currentTime = 0; phy.currentTime = 0; } catch (e) {}
    play();
  }
  function play() {
    if (reduce || !inView || document.hidden || !cur) return;
    [vid, phy].forEach(function (v) { var p = v.play(); if (p && p.catch) p.catch(function () {}); });
  }
})();
