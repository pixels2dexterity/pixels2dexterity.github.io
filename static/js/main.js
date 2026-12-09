/* Project page (pixels2dexterity.github.io): theme toggle, video slots, paired playback, BibTeX copy. */
(function () {
  "use strict";
  var root = document.documentElement;
  var THEME_KEY = "p2d-theme";
  var reduceMotion = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  /* ---------- toast ---------- */
  var toastEl = document.querySelector(".toast");
  var toastTimer = null;
  function toast(msg) {
    if (!toastEl) return;
    toastEl.textContent = msg;
    toastEl.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { toastEl.classList.remove("show"); }, 1800);
  }

  /* ---------- theme ---------- */
  function effectiveTheme() {
    var t = root.getAttribute("data-theme");
    if (t === "light" || t === "dark") return t;
    return window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
  }
  var themeBtn = document.querySelector(".theme-toggle");
  if (themeBtn) {
    themeBtn.addEventListener("click", function () {
      var next = effectiveTheme() === "dark" ? "light" : "dark";
      root.setAttribute("data-theme", next);
      try { localStorage.setItem(THEME_KEY, next); } catch (e) {}
    });
  }

  /* ---------- "coming soon" links ---------- */
  document.querySelectorAll('a[aria-disabled="true"]').forEach(function (a) {
    a.addEventListener("click", function (e) {
      e.preventDefault();
      toast(a.getAttribute("data-soon") || "Coming soon");
    });
  });
  document.querySelectorAll('.authors a[href="#"]').forEach(function (a) {
    a.addEventListener("click", function (e) { e.preventDefault(); });
  });

  /* ---------- video slots ---------- */
  var slots = Array.prototype.slice.call(document.querySelectorAll(".media"));
  function playIt(v) { var p = v.play(); if (p && p.catch) p.catch(function () {}); }
  var io = ("IntersectionObserver" in window) ? new IntersectionObserver(function (entries) {
    entries.forEach(function (en) {
      en.target._in = en.isIntersecting;
      var v = en.target.querySelector("video");
      if (!v || !en.target.classList.contains("is-loaded") || v.dataset.userPaused === "1" || reduceMotion) return;
      if (en.isIntersecting) playIt(v);
      else v.pause();
    });
  }, { threshold: 0.15 }) : null;

  slots.forEach(function (slot) {
    var v = slot.querySelector("video");
    if (!v) return;
    var chipText = slot.getAttribute("data-chip");
    if (chipText) {
      var chip = document.createElement("span");
      chip.className = "chip";
      chip.textContent = chipText;
      slot.appendChild(chip);
    }
    function loaded() {
      if (slot.classList.contains("is-loaded")) return;
      slot.classList.add("is-loaded");
      slot.classList.remove("is-missing");
      if (reduceMotion) { v.pause(); v.controls = true; }
      else if (slot._in && v.dataset.userPaused !== "1" && !slot.closest("[data-sync]")) playIt(v);
      syncPair(slot);
    }
    function missing() { slot.classList.add("is-missing"); }
    v.addEventListener("loadeddata", loaded);
    v.addEventListener("error", missing);
    var srcs = v.querySelectorAll("source");
    if (srcs.length) srcs[srcs.length - 1].addEventListener("error", missing);
    if (v.readyState >= 2) loaded();
    if (reduceMotion) v.removeAttribute("autoplay");

    v.addEventListener("click", function () {
      if (v.controls) return;
      if (v.paused) { v.dataset.userPaused = "0"; v.play(); }
      else { v.dataset.userPaused = "1"; v.pause(); }
    });
    if (io) io.observe(slot);
  });

  /* ---------- synced video groups ([data-sync]) ----------
     Videos carry data-src, or data-pat with {clip} filled from the group's data-clip (a [data-clip] button inside the
     group switches it). Nothing loads until the group is near the viewport; then all start together, the first video
     leads, and the others are pulled back when they drift. Posters: static/videos/poster/<name>.jpg. */
  function posterOf(src) { return src.replace("static/videos/", "static/videos/poster/").replace(/\.mp4$/, ".jpg"); }
  Array.prototype.slice.call(document.querySelectorAll("[data-sync]")).forEach(function (g) {
    var vids = Array.prototype.slice.call(g.querySelectorAll("video[data-src], video[data-pat]"));
    if (!vids.length) return;
    var near = false, token = 0;
    function srcOf(v) { return v.dataset.pat ? v.dataset.pat.replace(/\{clip\}/g, g.getAttribute("data-clip") || "") : v.dataset.src; }
    vids.forEach(function (v) { v.poster = posterOf(srcOf(v)); });
    function load() {
      var my = ++token, ready = 0;
      vids.forEach(function (v) {
        var slot = v.closest(".media");
        if (slot) slot.classList.remove("is-loaded");
        v.preload = "auto";
        v.poster = posterOf(srcOf(v));
        v.src = srcOf(v);
        v.addEventListener("canplay", function once() {
          v.removeEventListener("canplay", once);
          if (my === token && ++ready === vids.length) start();
        });
        v.load();
      });
    }
    function start() {
      vids.forEach(function (v) { try { v.currentTime = 0; } catch (e) {} });
      if (reduceMotion) return;
      var inView = vids.some(function (v) { var s = v.closest(".media"); return s && s._in; });
      if (inView) vids.forEach(function (v) { if (v.dataset.userPaused !== "1") playIt(v); });
    }
    var lead = vids[0];
    lead.addEventListener("timeupdate", function () {
      vids.forEach(function (v) {
        if (v === lead || v.paused || v.readyState < 2) return;
        if (Math.abs(v.currentTime - lead.currentTime) > 0.1) v.currentTime = lead.currentTime;
      });
    });
    lead.addEventListener("play", function () { vids.forEach(function (v) { if (v !== lead && v.paused && v.readyState >= 2) { v.currentTime = lead.currentTime; playIt(v); } }); });
    if ("IntersectionObserver" in window) {
      var nio = new IntersectionObserver(function (es) {
        if (es[0].isIntersecting && !near) { near = true; load(); nio.disconnect(); }
      }, { rootMargin: "300px 0px" });
      nio.observe(g);
    } else { near = true; load(); }
    Array.prototype.slice.call(g.querySelectorAll("button[data-clip]")).forEach(function (b) {
      b.addEventListener("click", function () {
        var c = b.getAttribute("data-clip");
        if (c === g.getAttribute("data-clip")) return;
        g.setAttribute("data-clip", c);
        g.querySelectorAll("button[data-clip]").forEach(function (x) { x.setAttribute("aria-pressed", x === b ? "true" : "false"); });
        Array.prototype.slice.call(g.querySelectorAll("[data-for-clip]")).forEach(function (e) { e.hidden = e.getAttribute("data-for-clip") !== c; });
        if (near) load(); else vids.forEach(function (v) { v.poster = posterOf(srcOf(v)); });
      });
    });
  });

  /* Keep the two videos of a pair (input | simulation) on the same frame. */
  function syncPair(slot) {
    var pair = slot.closest(".pair-media");
    if (!pair) return;
    var vids = pair.querySelectorAll(".media.is-loaded video");
    if (vids.length !== 2 || pair.dataset.synced) return;
    pair.dataset.synced = "1";
    var lead = vids[0], follow = vids[1];
    follow.currentTime = lead.currentTime;
    lead.addEventListener("timeupdate", function () {
      if (follow.paused || lead.paused) return;
      if (Math.abs(follow.duration - lead.duration) > 0.5) return; /* different lengths: leave them free */
      if (Math.abs(follow.currentTime - lead.currentTime) > 0.12) follow.currentTime = lead.currentTime;
    });
    lead.addEventListener("play", function () { var p = follow.play(); if (p && p.catch) p.catch(function () {}); });
    lead.addEventListener("pause", function () { follow.pause(); });
  }

  /* ---------- BibTeX copy ---------- */
  var copyBtn = document.querySelector(".copy");
  if (copyBtn) {
    copyBtn.addEventListener("click", function () {
      var code = document.querySelector(".bib code");
      var text = code ? code.textContent : "";
      function done() { copyBtn.textContent = "Copied"; setTimeout(function () { copyBtn.textContent = "Copy"; }, 1500); }
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text).then(done, fallback);
      } else fallback();
      function fallback() {
        var ta = document.createElement("textarea");
        ta.value = text; ta.setAttribute("readonly", ""); ta.style.position = "fixed"; ta.style.opacity = "0";
        document.body.appendChild(ta); ta.select();
        try { document.execCommand("copy"); done(); } catch (e) { toast("Select the text to copy"); }
        document.body.removeChild(ta);
      }
    });
  }
})();
