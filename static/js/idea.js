/* The idea, to watch: three acts on one screen (the input video; all twenty hypotheses executed in physics; the kept
   rollout drawn back onto the video). Each act plays its clip once, its bar fills with the clip, then the next act
   cross-fades in; the three loop. A click (or Enter) on an act jumps to it. Plays only while on screen. */
(function () {
  "use strict";
  var root = document.getElementById("idea");
  if (!root) return;
  var acts = Array.prototype.slice.call(root.querySelectorAll(".if-act"));
  var vids = Array.prototype.slice.call(root.querySelectorAll(".if-screen video"));
  var tag = root.querySelector(".if-tag");
  var TAGS = ["Input video", "20 hypotheses · in physics", "Kept rollout · over the video"];
  var reduce = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var cur = -1, inView = false, loaded = false;

  function poster(src) { return src.replace("static/videos/", "static/videos/poster/").replace(/\.mp4$/, ".jpg"); }
  vids.forEach(function (v) { v.poster = poster(v.dataset.src); });
  function load() {
    if (loaded) return;
    loaded = true;
    vids.forEach(function (v) { v.preload = "auto"; v.src = v.dataset.src; v.load(); });
  }
  function show(i) {
    cur = (i + acts.length) % acts.length;
    acts.forEach(function (a, k) { a.classList.toggle("is-on", k === cur); a.classList.toggle("is-past", k < cur); });
    vids.forEach(function (v, k) {
      v.classList.toggle("is-on", k === cur);
      if (k !== cur) v.pause();
    });
    if (tag) tag.textContent = TAGS[cur] || "";
    var v = vids[cur];
    try { v.currentTime = 0; } catch (e) {}
    if (inView && !reduce) { var p = v.play(); if (p && p.catch) p.catch(function () {}); }
  }
  vids.forEach(function (v, k) {
    v.addEventListener("ended", function () { if (k === cur) show(cur + 1); });
  });
  acts.forEach(function (a, k) {
    a.addEventListener("click", function () { show(k); });
    a.addEventListener("keydown", function (e) { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); show(k); } });
  });
  function tick() {
    var v = vids[cur];
    if (v) {
      var u = v.duration ? Math.min(1, v.currentTime / v.duration) : 0;
      var b = acts[cur].querySelector(".if-bar b");
      if (b) b.style.transform = "scaleX(" + u.toFixed(4) + ")";
    }
    requestAnimationFrame(tick);
  }
  requestAnimationFrame(tick);
  if ("IntersectionObserver" in window) {
    new IntersectionObserver(function (es) {
      inView = es[0].isIntersecting;
      if (inView) { load(); if (cur < 0) show(0); else if (!reduce) { var p = vids[cur].play(); if (p && p.catch) p.catch(function () {}); } }
      else vids.forEach(function (v) { v.pause(); });
    }, { threshold: .3 }).observe(root);
  } else { inView = true; load(); show(0); }
  document.addEventListener("visibilitychange", function () {
    if (document.hidden) vids.forEach(function (v) { v.pause(); });
    else if (inView && cur >= 0 && !reduce) { var p = vids[cur].play(); if (p && p.catch) p.catch(function () {}); }
  });
  if (reduce) vids.forEach(function (v) { v.controls = true; });
  /* the problem section's bars grow in when it comes into view */
  var pb = document.getElementById("problem");
  if (pb) {
    if (!("IntersectionObserver" in window) || reduce) pb.classList.add("is-in");
    else new IntersectionObserver(function (es, o) { if (es[0].isIntersecting) { pb.classList.add("is-in"); o.disconnect(); } }, { threshold: .3 }).observe(pb);
  }
})();
