/* Teaser: a deck of clips (static/videos/manifest.json, the same clips as the gallery). The front card plays the input
   video and our physics rollout side by side on one clock; the neighbours peek out behind it. A shared scrubber with a
   time readout, arrows, dots, a click on a side card or the arrow keys move through the deck; when a clip ends the next
   one comes forward. "draw on the video" swaps the left video for our rollout drawn over it from the estimated camera. */
(function () {
  "use strict";
  var deck = document.getElementById("tdeck");
  if (!deck) return;
  var stage = deck.querySelector(".td-stage"), dotsBox = deck.querySelector(".td-dots");
  var playBtn = deck.querySelector(".td-play"), track = deck.querySelector(".td-track");
  var fill = deck.querySelector(".td-fill"), head = deck.querySelector(".td-head"), timeEl = deck.querySelector(".td-time");
  var ovBtn = deck.querySelector(".td-ov");
  var reduce = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var clips = [], cards = [], dots = [], cur = 0, overlay = false, userPaused = reduce, inView = false, dragging = false;

  function el(tag, cls, txt) { var e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; }
  function poster(src) { return src.replace("static/videos/", "static/videos/poster/").replace(/\.mp4$/, ".jpg"); }
  function fmt(s) { s = Math.max(0, s || 0); return (s < 10 ? "0" : "") + s.toFixed(1); }

  fetch(deck.getAttribute("data-src"), { cache: "no-cache" }).then(function (r) { return r.json(); }).then(function (m) {
    clips = (m && m.clips) || [];
    if (!clips.length) return;
    clips.forEach(build);
    deck.classList.add("is-ready");
    place();
    if ("IntersectionObserver" in window) {
      new IntersectionObserver(function (es) { inView = es[0].isIntersecting; if (inView) activate(); else pauseAll(); }, { threshold: .25 }).observe(deck);
    } else { inView = true; activate(); }
  }).catch(function (e) { console.warn(e); });

  function pane(label, src, extra) {
    var p = el("div", "td-pane" + (extra ? " " + extra : ""));
    p.appendChild(el("span", "td-l", label));
    var v = el("video");
    v.muted = true; v.playsInline = true; v.preload = "none";
    v.setAttribute("muted", ""); v.setAttribute("playsinline", "");
    v.poster = poster(src);
    v.dataset.src = src;
    p.appendChild(v);
    return { p: p, v: v };
  }
  function build(c, i) {
    var card = el("article", "td-card");
    card.setAttribute("aria-label", c.object + ", " + c.dataset);
    var a = pane("Input video", c.files.input), b = pane("Pix2Dex · in physics", c.files.ours, "is-ours");
    card.appendChild(a.p); card.appendChild(b.p);
    var meta = el("p", "td-meta");
    meta.appendChild(el("b", null, c.object));
    meta.appendChild(el("span", null, c.dataset + " · " + c.start));
    card.appendChild(meta);
    card._a = a; card._b = b; card._c = c;
    card.addEventListener("click", function () { if (i !== cur) go(i); });
    stage.appendChild(card);
    cards.push(card);
    var d = el("button", "td-dot");
    d.type = "button"; d.setAttribute("role", "tab"); d.setAttribute("aria-label", c.object);
    d.addEventListener("click", function () { go(i); });
    dotsBox.appendChild(d);
    dots.push(d);
  }
  function place() {
    var n = cards.length;
    cards.forEach(function (card, i) {
      var off = (i - cur + n) % n;
      if (off > n / 2) off -= n;
      card.classList.toggle("is-front", off === 0);
      card.classList.toggle("is-prev", off === -1);
      card.classList.toggle("is-next", off === 1);
      card.classList.toggle("is-away", Math.abs(off) > 1);
      card.setAttribute("aria-hidden", off === 0 ? "false" : "true");
    });
    dots.forEach(function (d, i) { d.setAttribute("aria-selected", i === cur ? "true" : "false"); });
  }
  function vids(card) { return [card._a.v, card._b.v]; }
  function src(card, v) { return v === card._a.v && overlay ? card._c.files.overlay : v.dataset.src; }
  function pauseAll() { cards.forEach(function (c) { vids(c).forEach(function (v) { v.pause(); }); }); }

  function activate() {
    var card = cards[cur];
    if (!card) return;
    cards.forEach(function (c, i) { if (i !== cur) vids(c).forEach(function (v) { v.pause(); }); });
    var vs = vids(card), ready = 0;
    vs.forEach(function (v) {
      var want = src(card, v);
      if (v.getAttribute("src") !== want) { v.poster = poster(want); v.src = want; v.preload = "auto"; v.load(); }
    });
    vs.forEach(function (v) {
      function ok() { v.removeEventListener("loadeddata", ok); if (++ready === 2) start(card); }
      if (v.readyState >= 2) ok(); else v.addEventListener("loadeddata", ok);
    });
    /* warm the next card */
    var nx = cards[(cur + 1) % cards.length];
    if (nx && nx !== card) vids(nx).forEach(function (v) { if (!v.getAttribute("src")) { v.preload = "metadata"; v.src = src(nx, v); } });
  }
  function start(card) {
    if (card !== cards[cur]) return;
    var vs = vids(card);
    vs.forEach(function (v) { try { v.currentTime = 0; } catch (e) {} });
    play();
  }
  function play() {
    var card = cards[cur];
    if (!card || userPaused || !inView || document.hidden) { ui(); return; }
    vids(card).forEach(function (v) { var p = v.play(); if (p && p.catch) p.catch(function () {}); });
    ui();
  }
  function go(i) {
    cur = (i + cards.length) % cards.length;
    place();
    if (inView) activate();
  }
  function ui() {
    var lead = cards[cur] && cards[cur]._a.v;
    var paused = !lead || lead.paused;
    playBtn.classList.toggle("is-paused", paused);
    playBtn.setAttribute("aria-label", paused ? "Play" : "Pause");
  }

  /* one clock: the right video follows the left; the scrubber shows and sets the time; at the end the next clip comes */
  function tick() {
    var card = cards[cur];
    if (card) {
      var a = card._a.v, b = card._b.v, d = a.duration || 5, t = a.currentTime || 0;
      if (!dragging && b.readyState >= 2 && !a.paused && Math.abs(b.currentTime - t) > .08) b.currentTime = t;
      var u = Math.min(1, t / d);
      fill.style.width = (u * 100) + "%";
      head.style.left = (u * 100) + "%";
      track.setAttribute("aria-valuenow", String(Math.round(u * 100)));
      timeEl.textContent = fmt(t) + " / " + fmt(d) + " s";
    }
    requestAnimationFrame(tick);
  }
  requestAnimationFrame(tick);
  function next() { go(cur + 1); }
  document.addEventListener("ended", function (e) {
    var card = cards[cur];
    if (card && e.target === card._a.v && !userPaused) next();
  }, true);

  playBtn.addEventListener("click", function () {
    var card = cards[cur];
    if (!card) return;
    var a = card._a.v;
    if (a.paused) { userPaused = false; if (a.ended) { try { a.currentTime = 0; card._b.v.currentTime = 0; } catch (e) {} } play(); }
    else { userPaused = true; vids(card).forEach(function (v) { v.pause(); }); ui(); }
  });
  function seekAt(x) {
    var r = track.getBoundingClientRect(), u = Math.max(0, Math.min(1, (x - r.left) / r.width));
    var card = cards[cur]; if (!card) return;
    vids(card).forEach(function (v) { if (v.duration) v.currentTime = u * v.duration * .999; });
  }
  track.addEventListener("pointerdown", function (e) { dragging = true; track.setPointerCapture(e.pointerId); seekAt(e.clientX); });
  track.addEventListener("pointermove", function (e) { if (dragging) seekAt(e.clientX); });
  track.addEventListener("pointerup", function () { dragging = false; });
  track.addEventListener("keydown", function (e) {
    var card = cards[cur]; if (!card) return;
    var a = card._a.v, step = e.key === "ArrowRight" ? .5 : e.key === "ArrowLeft" ? -.5 : 0;
    if (!step) return;
    e.preventDefault();
    vids(card).forEach(function (v) { v.currentTime = Math.max(0, Math.min((v.duration || 5) - .01, a.currentTime + step)); });
  });
  deck.querySelectorAll(".td-arrow").forEach(function (b) { b.addEventListener("click", function () { go(cur + parseInt(b.getAttribute("data-dir"), 10)); }); });
  deck.addEventListener("keydown", function (e) {
    if (e.target === track) return;
    if (e.key === "ArrowRight") { e.preventDefault(); go(cur + 1); }
    if (e.key === "ArrowLeft") { e.preventDefault(); go(cur - 1); }
  });
  ovBtn.addEventListener("click", function () {
    overlay = !overlay;
    ovBtn.setAttribute("aria-pressed", overlay ? "true" : "false");
    cards.forEach(function (c) { c._a.p.querySelector(".td-l").textContent = overlay ? "Pix2Dex · over the video" : "Input video"; });
    var card = cards[cur]; if (!card) return;
    var a = card._a.v, t = a.currentTime;
    a.src = src(card, a); a.load();
    a.addEventListener("loadeddata", function once() { a.removeEventListener("loadeddata", once); try { a.currentTime = t; } catch (e) {} play(); });
  });
  document.addEventListener("visibilitychange", function () { if (document.hidden) pauseAll(); else play(); });
})();
