/* Project page: result charts (live HTML bars, every number from the paper's tables), the clip gallery and the
   active-section highlight in the top bar. No libraries. */
(function () {
  "use strict";
  var reduceMotion = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  /* ---------- data: Pix2Dex paper, Tables I-VI and Sec. VI-F (mean ± s.d. over physics seeds) ---------- */
  var M = { base: "base", ours: "ours", ref: "ref" };
  var CH = {
    sens: {
      max: 15, ticks: [0, 5, 10, 15], unit: "clips of 15",
      rows: [
        { l: "motion capture, as recorded", k: M.ref, v: 12 },
        { l: "1 cm error in hand depth", k: M.base, v: 9 },
        { l: "contact point moved by 2 cm", k: M.base, v: 7 },
        { l: "object delayed by five frames", k: M.base, v: 7 }
      ]
    },
    cover: {
      max: 100, ticks: [0, 25, 50, 75, 100], pct: true, unit: "% of development clips covered",
      rows: [
        { l: "3 starts × 4 onsets", s: "12 rollouts, kept", k: M.ours, v: 62 },
        { l: "without rest A", s: "8 rollouts", k: M.base, v: 44 },
        { l: "without held 180°", s: "8 rollouts", k: M.base, v: 57 },
        { l: "one onset only", s: "3 rollouts", k: M.base, v: 36 }
      ]
    },
    main: {
      metrics: {
        carried: { max: 30, ticks: [0, 10, 20, 30], foot: "Clips carried, of 30." },
        strict: { max: 30, ticks: [0, 10, 20, 30], foot: "Clips carried without the per-clip offset, of 30." },
        rest: { max: 9, ticks: [0, 3, 6, 9], foot: "Clips carried, of the 9 that start at rest." },
        held: { max: 21, ticks: [0, 7, 14, 21], foot: "Clips carried, of the 21 that start in the hand." }
      },
      rows: [
        { l: "RGB tracker", s: "one reference", k: M.base, v: { carried: [14.0, 1.7], strict: [8.0, 1.0], rest: [4.0, 1.0], held: [10.0, 1.0] } },
        { l: "+ 19 perturbations", s: "same 20-rollout budget", k: M.base, v: { carried: [17.0, 2.0], strict: [7.3, 1.5], rest: [5.0, 1.0], held: [12.0, 1.7] } },
        { l: "Pix2Dex", s: "ours", k: M.ours, v: { carried: [19.7, 1.5], strict: [10.3, 1.5], rest: [5.7, 0.6], held: [14.0, 1.7] } },
        { l: "motion-capture input", s: "reference", k: M.ref, v: { carried: [25.7, 1.5], strict: [24.7, 1.5], rest: [7.0, 0.0], held: [18.7, 1.5] } }
      ]
    },
    select: {
      max: 30, ticks: [0, 10, 20, 30], unit: "clips carried of 30",
      rows: [
        { l: "random hypothesis", k: M.base, v: [14.1, 0.4] },
        { l: "plan scored before physics", k: M.base, v: [15.3, 1.5] },
        { l: "Pix2Dex", s: "scored after physics", k: M.ours, v: [19.7, 1.5] },
        { l: "oracle", s: "any carrying rollout", k: M.ref, v: [25.3, 0.6] }
      ]
    },
    hset: {
      metrics: {
        correct: { max: 30, ticks: [0, 10, 20, 30], foot: "Clips carried from the correct start, of 30." },
        pick: { max: 9, ticks: [0, 3, 6, 9], foot: "True pickups, of the 9 clips that start at rest." }
      },
      rows: [
        { l: "resting starts only", k: M.base, v: { correct: [11.7, 0.6], pick: [5.0, 0.0] } },
        { l: "held starts only", k: M.base, v: { correct: [14.0, 2.0], pick: [0.0, 0.0] } },
        { l: "no depth variants", k: M.base, v: { correct: [14.7, 0.6], pick: [1.0, 1.0] } },
        { l: "all 20", s: "Pix2Dex", k: M.ours, v: { correct: [15.3, 2.1], pick: [1.3, 0.6] } }
      ]
    },
    pen: {
      max: 100, ticks: [0, 25, 50, 75, 100], pct: true, unit: "% of frames with penetration deeper than 5 mm",
      rows: [
        { l: "RGB tracker reference", s: "kinematic", k: M.base, v: 63 },
        { l: "motion-capture reference", s: "kinematic", k: M.ref, v: 56 },
        { l: "Pix2Dex rollout", s: "deepest contact 0.4 mm", k: M.ours, v: 0, txt: "0%" }
      ]
    },
    daid: {
      metrics: {
        carried: { max: 20, ticks: [0, 5, 10, 15, 20], foot: "Clips carried, of 20." },
        strict: { max: 20, ticks: [0, 5, 10, 15, 20], foot: "Clips carried without the per-clip offset, of 20." }
      },
      rows: [
        { l: "Do As I Do", s: "released code", k: M.base, v: { carried: [4, null], strict: [0, null] } },
        { l: "RGB tracker", k: M.base, v: { carried: [9.0, 1.0], strict: [6.3, 1.2] } },
        { l: "Pix2Dex", s: "ours", k: M.ours, v: { carried: [11.3, 0.6], strict: [6.7, 1.5] } },
        { l: "motion-capture input", s: "reference", k: M.ref, v: { carried: [17.7, 0.6], strict: [16.7, 0.6] } }
      ]
    },
    robots: {
      max: 30, ticks: [0, 10, 20, 30], unit: "clips carried of 30",
      groups: [
        { g: "Wuji 2.2", rows: [{ l: "tracker", k: M.base, v: 16 }, { l: "Pix2Dex", k: M.ours, v: 18 }, { l: "mocap", k: M.ref, v: 27 }] },
        { g: "Inspire", rows: [{ l: "tracker", k: M.base, v: 12 }, { l: "Pix2Dex", k: M.ours, v: 15 }, { l: "mocap", k: M.ref, v: 24 }] },
        { g: "Ruka", rows: [{ l: "tracker", k: M.base, v: 13 }, { l: "Pix2Dex", k: M.ours, v: 17 }, { l: "mocap", k: M.ref, v: 23 }] }
      ]
    }
  };

  /* ---------- helpers ---------- */
  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  }
  function fmt(v, pct) {
    var s = (Math.round(v * 10) / 10).toString();
    if (Math.abs(v - Math.round(v)) > 1e-9 && s.indexOf(".") < 0) s += ".0";
    return s + (pct ? "%" : "");
  }
  function valText(row, val, pct) {
    if (row.txt) return row.txt;
    if (Array.isArray(val)) {
      var m = val[0], sd = val[1];
      var ms = Number.isInteger(m) && sd == null ? String(m) : m.toFixed(1);
      return sd == null ? ms + (pct ? "%" : "") : ms + " ± " + sd.toFixed(1);
    }
    return fmt(val, pct);
  }
  function mean(val) { return Array.isArray(val) ? val[0] : val; }
  function sd(val) { return Array.isArray(val) ? val[1] : null; }

  /* ---------- horizontal bar chart ---------- */
  function buildChart(host, spec) {
    var rowsWrap = el("div", "hc-rows");
    var axis = el("div", "hc-axis");
    host.appendChild(rowsWrap);
    host.appendChild(axis);
    var items = [];

    function addRow(parent, r) {
      var row = el("div", "hc-row k-" + r.k);
      row.tabIndex = 0;
      var lab = el("div", "hc-lab");
      lab.appendChild(el("span", "hc-l", r.l));
      if (r.s) lab.appendChild(el("span", "hc-s", r.s));
      var track = el("div", "hc-track");
      var bar = el("i", "hc-bar");
      var whisk = el("i", "hc-sd");
      track.appendChild(bar);
      track.appendChild(whisk);
      var val = el("div", "hc-val");
      row.appendChild(lab);
      row.appendChild(track);
      row.appendChild(val);
      parent.appendChild(row);
      items.push({ r: r, row: row, bar: bar, whisk: whisk, val: val, track: track });
    }

    if (spec.groups) {
      spec.groups.forEach(function (g) {
        var gw = el("div", "hc-group");
        gw.appendChild(el("p", "hc-gh", g.g));
        g.rows.forEach(function (r) { r.group = g.g; addRow(gw, r); });
        rowsWrap.appendChild(gw);
      });
    } else spec.rows.forEach(function (r) { addRow(rowsWrap, r); });

    function draw(metric, instant) {
      var mspec = metric ? spec.metrics[metric] : spec;
      var max = mspec.max, pct = !!spec.pct;
      axis.textContent = "";
      axis.appendChild(el("span", "hc-axis-pad"));
      var ax = el("div", "hc-ticks");
      mspec.ticks.forEach(function (t) {
        var tk = el("span", "hc-tick", fmt(t, pct));
        tk.style.left = (t / max * 100) + "%";
        ax.appendChild(tk);
      });
      axis.appendChild(ax);
      axis.appendChild(el("span", "hc-axis-pad r"));
      items.forEach(function (it) {
        var v = metric ? it.r.v[metric] : it.r.v;
        var m = mean(v), s = sd(v);
        var w = Math.max(0, Math.min(1, m / max)) * 100;
        it.track.style.setProperty("--grid", (100 / (mspec.ticks.length - 1)) + "%");
        if (instant || reduceMotion) it.bar.style.transition = "none";
        it.bar.style.width = (host.classList.contains("is-in") ? w : 0) + "%";
        it.bar.dataset.w = w;
        if (instant || reduceMotion) { void it.bar.offsetWidth; it.bar.style.transition = ""; }
        if (s) {
          it.whisk.style.left = Math.max(0, (m - s) / max * 100) + "%";
          it.whisk.style.width = (Math.min(max, m + s) - Math.max(0, m - s)) / max * 100 + "%";
          it.whisk.hidden = false;
        } else it.whisk.hidden = true;
        it.val.textContent = valText(it.r, v, pct);
        it.row.classList.toggle("is-zero", m === 0);
        var name = (it.r.group ? it.r.group + ", " : "") + it.r.l + (it.r.s ? " (" + it.r.s + ")" : "");
        it.row.setAttribute("aria-label", name + ": " + valText(it.r, v, pct) + (mspec.foot ? ". " + mspec.foot : spec.unit ? " " + spec.unit : ""));
      });
      var foot = host.parentNode.querySelector("[data-foot]");
      if (foot && mspec.foot) foot.textContent = mspec.foot + " Error bars: ± s.d. over three physics seeds.";
    }

    function reveal() {
      host.classList.add("is-in");
      items.forEach(function (it) { it.bar.style.width = it.bar.dataset.w + "%"; });
    }
    return { draw: draw, reveal: reveal };
  }

  /* ---------- table view (the same numbers, always reachable) ---------- */
  function buildTable(host, spec) {
    var det = el("details", "tv");
    det.appendChild(el("summary", null, "Show as table"));
    var t = el("table", "tv-t");
    var thead = el("thead"), tr = el("tr");
    tr.appendChild(el("th", null, ""));
    var cols = spec.metrics ? Object.keys(spec.metrics) : null;
    var segLabels = {};
    var seg = host.closest(".chart-card") && host.closest(".chart-card").querySelector(".seg");
    if (seg) seg.querySelectorAll("button").forEach(function (b) { segLabels[b.dataset.k] = b.textContent; });
    if (cols) cols.forEach(function (c) { tr.appendChild(el("th", null, segLabels[c] || c)); });
    else tr.appendChild(el("th", null, spec.unit || "value"));
    thead.appendChild(tr);
    t.appendChild(thead);
    var tb = el("tbody");
    var rows = spec.groups ? [].concat.apply([], spec.groups.map(function (g) { return g.rows; })) : spec.rows;
    rows.forEach(function (r) {
      var row = el("tr", r.k === M.ours ? "is-ours" : null);
      row.appendChild(el("th", null, (r.group ? r.group + " · " : "") + r.l + (r.s ? " (" + r.s + ")" : "")));
      if (cols) cols.forEach(function (c) { row.appendChild(el("td", null, valText(r, r.v[c], spec.pct))); });
      else row.appendChild(el("td", null, valText(r, r.v, spec.pct)));
      tb.appendChild(row);
    });
    t.appendChild(tb);
    det.appendChild(t);
    (host.closest(".chart-card") || host.closest(".panel") || host.parentNode).appendChild(det);
  }

  /* ---------- wire charts ---------- */
  var charts = [];
  document.querySelectorAll(".hchart[data-chart]").forEach(function (host) {
    var key = host.getAttribute("data-chart");
    var spec = CH[key];
    if (!spec) return;
    var c = buildChart(host, spec);
    var card = host.closest(".chart-card");
    var seg = card ? card.querySelector('.seg[data-seg="' + key + '"]') : null;
    var metric = spec.metrics ? Object.keys(spec.metrics)[0] : null;
    c.draw(metric, true);
    if (seg) {
      seg.querySelectorAll("button").forEach(function (b) {
        b.addEventListener("click", function () {
          seg.querySelectorAll("button").forEach(function (x) { x.setAttribute("aria-pressed", x === b ? "true" : "false"); });
          c.draw(b.dataset.k, false);
        });
      });
    }
    buildTable(host, spec);
    charts.push({ host: host, c: c });
  });
  if ("IntersectionObserver" in window && !reduceMotion) {
    var cio = new IntersectionObserver(function (es) {
      es.forEach(function (e) {
        if (!e.isIntersecting) return;
        charts.forEach(function (x) { if (x.host === e.target) x.c.reveal(); });
        cio.unobserve(e.target);
      });
    }, { threshold: 0.3 });
    charts.forEach(function (x) { cio.observe(x.host); });
  } else charts.forEach(function (x) { x.c.reveal(); });

  /* ---------- flow bars in "where it fails": grow in on view ---------- */
  document.querySelectorAll(".flow, .cmp, .contrib-vis.cv-viz").forEach(function (f) {
    if (!("IntersectionObserver" in window) || reduceMotion) { f.classList.add("is-in"); return; }
    var o = new IntersectionObserver(function (es) {
      es.forEach(function (e) { if (e.isIntersecting) { f.classList.add("is-in"); o.disconnect(); } });
    }, { threshold: 0.3 });
    o.observe(f);
  });

  /* ---------- active section in the top bar ---------- */
  var links = Array.prototype.slice.call(document.querySelectorAll(".topnav-links a"));
  var secs = links.map(function (a) { return document.querySelector(a.getAttribute("href")); });
  function onScroll() {
    var y = window.scrollY + 120, on = -1;
    secs.forEach(function (s, i) { if (s && s.offsetTop <= y) on = i; });
    /* at the very bottom the last, short section (BibTeX) never reaches the top: mark it once the page ends */
    if (window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 4) on = links.length - 1;
    links.forEach(function (a, i) { a.classList.toggle("is-on", i === on); });
  }
  window.addEventListener("scroll", onScroll, { passive: true });
  onScroll();

  /* ---------- clip gallery: same clip, fixed columns, one clock ---------- */
  var view = document.getElementById("clipView");
  if (view) setupGallery(view);

  /* Four fixed columns (input | tracker | Pix2Dex | motion capture) for one clip at a time, on one clock (Pix2Dex leads).
     The input column can instead show our kept rollout drawn over the video from the estimated camera ("overlay").
     Nothing loads until the gallery comes near the viewport. */
  function setupGallery(view) {
    var picker = view.querySelector(".cv-picker");
    var note = view.querySelector("[data-role=cvnote]");
    var cols = Array.prototype.slice.call(view.querySelectorAll(".cv-col"));
    var ovBtn = view.querySelector("[data-role=cvov]");
    var KEYS = cols.map(function (c) { return c.getAttribute("data-k"); });
    var clips = [], cur = -1, overlay = false, near = false, group = null;
    fetch("static/videos/manifest.json", { cache: "no-cache" }).then(function (r) {
      if (!r.ok) throw new Error("no manifest");
      return r.json();
    }).then(function (man) {
      clips = (man && man.clips) || [];
      if (!clips.length) throw new Error("empty manifest");
      view.classList.add("has-clips");
      clips.forEach(function (c, i) {
        var b = el("button", "cv-pick");
        b.type = "button";
        b.setAttribute("role", "tab");
        if (c.thumb) {
          var im = el("img");
          im.src = c.thumb; im.alt = ""; im.loading = "lazy";
          b.appendChild(im);
        }
        var t = el("span", "cv-pick-t");
        t.appendChild(el("b", null, c.object || c.title || ""));
        t.appendChild(el("span", null, c.dataset));
        if (c.start) t.appendChild(el("span", "cv-pick-s", c.start));
        b.appendChild(t);
        b.addEventListener("click", function () { show(i); });
        picker.appendChild(b);
      });
      if ("IntersectionObserver" in window) {
        var nio = new IntersectionObserver(function (es) {
          if (es[0].isIntersecting && !near) { near = true; show(cur < 0 ? 0 : cur); nio.disconnect(); }
        }, { rootMargin: "400px 0px" });
        nio.observe(view);
        label(0);
      } else { near = true; show(0); }
    }).catch(function () {
      view.classList.add("is-empty");
    });

    if (ovBtn) ovBtn.addEventListener("click", function () {
      overlay = !overlay;
      ovBtn.setAttribute("aria-pressed", overlay ? "true" : "false");
      if (cur < 0 || !near) return;
      var col = cols[KEYS.indexOf("input")], c = clips[cur];
      if (!col || !c.files) return;
      var v = col.querySelector("video"), src = overlay ? c.files.overlay : c.files.input;
      if (!src) return;
      var lead = group && group.lead, t = lead ? lead.currentTime : 0;
      v.src = src; v.load();
      v.addEventListener("loadeddata", function () {
        try { v.currentTime = lead ? lead.currentTime : t; } catch (e) {}
        if (lead && !lead.paused) { var p = v.play(); if (p && p.catch) p.catch(function () {}); }
      }, { once: true });
      col.querySelector("figcaption .cv-k").textContent = overlay ? "Pix2Dex over the video" : "Input video";
    });

    /* captions, badges and the note, without loading any video */
    function label(i) {
      var c = clips[i];
      picker.querySelectorAll(".cv-pick").forEach(function (b, j) { b.setAttribute("aria-selected", j === i ? "true" : "false"); });
      cols.forEach(function (col) {
        var k = col.getAttribute("data-k");
        var badge = col.querySelector(".cv-badge");
        var o = c.outcome && c.outcome[k];
        if (badge) {
          badge.textContent = o || "";
          badge.className = "cv-badge" + (o ? (/^carried/.test(o) ? " ok" : " no") : "");
        }
        var v = col.querySelector("video");
        var pk = k === "input" && overlay ? null : (c.poster && c.poster[k]);
        if (pk) v.poster = pk; else v.removeAttribute("poster");
      });
      if (note) note.textContent = c.note || "";
    }

    function show(i) {
      cur = i;
      label(i);
      if (!near) return;
      var c = clips[i], vids = [];
      cols.forEach(function (col) {
        var k = col.getAttribute("data-k");
        var slot = col.querySelector(".media");
        var v = slot.querySelector("video");
        var src = c.files && (k === "input" && overlay ? c.files.overlay : c.files[k]);
        col.hidden = !src;
        if (!src) return;
        slot.classList.remove("is-loaded");
        v.preload = "auto";
        v.src = src;
        v.load();
        vids.push(v);
      });
      view.querySelector(".cv-cols").setAttribute("data-cols", String(vids.length));
      var li = KEYS.indexOf("ours");
      group = syncGroup(vids, li >= 0 ? cols[li].querySelector("video") : vids[0], group);
    }
  }

  /* All videos of one group follow the lead: they start together and are pulled back if they drift. */
  function syncGroup(vids, lead, old) {
    if (old && old.lead && old.fn) old.lead.removeEventListener("timeupdate", old.fn);
    if (!vids.length) return null;
    lead = lead || vids[0];
    var ready = 0, token = {};
    vids.forEach(function (v) {
      v._tok = token;
      v.addEventListener("canplay", function once() {
        v.removeEventListener("canplay", once);
        if (v._tok === token && ++ready === vids.length) start();
      });
    });
    function start() {
      vids.forEach(function (v) { try { v.currentTime = 0; } catch (e) {} });
      if (reduceMotion) return;
      vids.forEach(function (v) { var p = v.play(); if (p && p.catch) p.catch(function () {}); });
    }
    var fn = function () {
      vids.forEach(function (v) {
        if (v === lead || v.paused || v.readyState < 2) return;
        if (Math.abs(v.currentTime - lead.currentTime) > 0.08) v.currentTime = lead.currentTime;
      });
    };
    lead.addEventListener("timeupdate", fn);
    return { lead: lead, fn: fn };
  }
  window.P2DSync = syncGroup;
})();
