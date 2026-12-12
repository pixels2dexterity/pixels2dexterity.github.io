/* Title: the word "Pixels" filled with moving pixels. The word is rasterised once (same font, size, spacing and baseline
   as the real text, which stays in the page for selection and screen readers but turns transparent) and masks a grid of
   small square pixels, so the letters keep the font's exact shape and stay readable. On load the pixels fly in and
   settle inside the letters; every pixel has its own random colour (no gradient) and takes a new one at random moments,
   and a scan line sweeps the word every few seconds, flashing the pixels it passes and giving them new colours. The pointer ripples the pixels under it. Reduced
   motion: one still frame. No libraries. */
(function () {
  "use strict";
  var word = document.querySelector(".px-word");
  if (!word) return;
  var txt = word.querySelector(".px-txt"), cv = word.querySelector("canvas");
  var ctx = cv && cv.getContext && cv.getContext("2d");
  if (!ctx) return;
  var reduce = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var base = document.createElement("i");
  base.className = "px-base"; base.setAttribute("aria-hidden", "true");
  base.style.cssText = "display:inline-block;width:0;height:0;vertical-align:baseline;";
  word.appendChild(base);

  var cells = [], mask = null, W = 0, H = 0, dpr = 1, S = 6, G = 1, pad = 0, light = false, gapCol = "#000", t0 = 0, intro = !reduce, raf = 0, visible = true;
  var ptr = { x: -1e4, y: -1e4, on: false };

  function hash(i, j) { var h = Math.sin(i * 127.1 + j * 311.7) * 43758.5453; return h - Math.floor(h); }
  function rgb(c) { var m = c.match(/\d+(\.\d+)?/g); return m ? [+m[0], +m[1], +m[2]] : [225, 29, 42]; }
  function palette() {
    var bg = rgb(getComputedStyle(document.body).backgroundColor);
    light = (bg[0] + bg[1] + bg[2]) / 3 > 128;
    gapCol = light ? "rgba(10,10,11,.14)" : "rgba(244,244,245,.12)";
  }

  function build() {
    var cs = getComputedStyle(txt), fs = parseFloat(cs.fontSize) || 64;
    var r = word.getBoundingClientRect(), tr = txt.getBoundingClientRect(), br = base.getBoundingClientRect();
    if (!r.width || !tr.width) return false;
    dpr = Math.min(2, window.devicePixelRatio || 1);
    S = Math.max(4, Math.round(fs / 14));
    G = S >= 5 ? 1.2 : .8;
    pad = Math.round(fs * .9);
    W = tr.width + 2 * pad; H = tr.height + 2 * pad;
    cv.style.left = (tr.left - r.left - pad) + "px";
    cv.style.top = (tr.top - r.top - pad) + "px";
    cv.style.width = W + "px"; cv.style.height = H + "px";
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
    /* the word itself, at device resolution: it masks the pixels, so the letters keep the font's exact, crisp shape */
    mask = document.createElement("canvas"); mask.width = cv.width; mask.height = cv.height;
    var mc = mask.getContext("2d");
    mc.scale(dpr, dpr);
    mc.font = cs.fontStyle + " " + cs.fontWeight + " " + cs.fontSize + " " + cs.fontFamily;
    mc.fillStyle = "#000"; mc.textBaseline = "alphabetic";
    var ls = parseFloat(cs.letterSpacing) || 0, x = pad, y = pad + (br.top - tr.top), s = txt.textContent;
    if ("letterSpacing" in mc) { mc.letterSpacing = ls + "px"; mc.fillText(s, x, y); }
    else for (var i = 0; i < s.length; i++) mc.fillText(s[i], x + mc.measureText(s.slice(0, i)).width + ls * i, y);
    var data = mc.getImageData(0, 0, mask.width, mask.height).data, old = cells, mw = mask.width, mh = mask.height;
    function a(px, py) { px = Math.min(mw - 1, Math.max(0, Math.round(px * dpr))); py = Math.min(mh - 1, Math.max(0, Math.round(py * dpr))); return data[(py * mw + px) * 4 + 3]; }
    cells = [];
    for (var gy = 0; gy * S < H; gy++) for (var gx = 0; gx * S < W; gx++) {
      var x0 = gx * S, y0 = gy * S, mid = a(x0 + S / 2, y0 + S / 2);
      if (!(mid || a(x0, y0) || a(x0 + S, y0) || a(x0, y0 + S) || a(x0 + S, y0 + S))) continue;
      var h = hash(gx, gy), ang = h * 6.283, d = fs * (.25 + .6 * hash(gy, gx));
      cells.push({ i: gx, j: gy, x: x0, y: y0, h: h, inside: mid > 128, sx: Math.cos(ang) * d, sy: Math.sin(ang) * d - fs * .15,
                   delay: .3 * hash(gx + 7, gy + 3), ox: 0, oy: 0, roll: 360 * Math.random(), next: Math.random() * 2, seen: -1 });
    }
    if (old.length) intro = false;              /* a resize rebuilds without flying in again */
    return true;
  }

  function ease(k) { return 1 - Math.pow(1 - k, 3); }
  function frame(now) {
    raf = 0;
    if (!t0) t0 = now;
    var t = (now - t0) / 1000, R = S * 12, done = true;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.globalCompositeOperation = "source-over";
    ctx.clearRect(0, 0, W, H);
    if (!intro) { ctx.fillStyle = gapCol; ctx.fillRect(0, 0, W, H); }
    for (var n = 0; n < cells.length; n++) {
      var c = cells[n], k = 1;
      if (intro) {
        if (!c.inside) continue;
        k = Math.max(0, Math.min(1, (t - c.delay) / .65)); if (k < 1) done = false; k = ease(k);
      }
      /* the pointer pushes pixels aside; they spring back */
      var tx = 0, ty = 0;
      if (ptr.on && !reduce && !intro) {
        var dx = c.x + S / 2 - ptr.x, dy = c.y + S / 2 - ptr.y, d = Math.sqrt(dx * dx + dy * dy);
        if (d < R && d > .01) { var f = Math.pow(1 - d / R, 2) * S * 1.8; tx = dx / d * f; ty = dy / d * f; }
      }
      c.ox += (tx - c.ox) * .18; c.oy += (ty - c.oy) * .18;
      if (Math.abs(c.ox) > .05 || Math.abs(c.oy) > .05) done = false;
      /* colour: every pixel its own hue, drifting as a flowing field; a scan line sweeps the word every few seconds,
         flashing the pixels it passes and giving them new colours */
      var sweep = ((t * .3) % 1.6) * W - S * 6, near = Math.abs(c.x - sweep);
      if (near < S * .6 && c.seen !== Math.floor(t * .3 / 1.6)) { c.seen = Math.floor(t * .3 / 1.6); c.roll = Math.random() * 360; }
      if (!reduce && t > c.next) { c.roll = Math.random() * 360; c.next = t + .5 + Math.random() * 2.5; }   /* a new random colour now and then */
      var hue = c.roll;
      var lit = (light ? 47 : 62) + (reduce ? 0 : 9 * Math.sin(t * 2.6 + c.h * 40));
      var glow = near < S * 4 ? (1 - near / (S * 4)) : 0;
      ctx.globalAlpha = intro ? Math.min(1, k * 1.5) : 1;
      ctx.fillStyle = "hsl(" + hue.toFixed(0) + "," + (light ? 78 : 86) + "%," + Math.min(92, lit + glow * 26).toFixed(0) + "%)";
      ctx.fillRect(c.x + (1 - k) * c.sx + c.ox + G / 2, c.y + (1 - k) * c.sy + c.oy + G / 2, S - G, S - G);
    }
    ctx.globalAlpha = 1;
    if (!intro) { ctx.globalCompositeOperation = "destination-in"; ctx.drawImage(mask, 0, 0, W, H); ctx.globalCompositeOperation = "source-over"; }
    if (intro && done) intro = false;
    if (!reduce && visible) raf = requestAnimationFrame(frame);
  }
  function kick() { if (!raf && mask) raf = requestAnimationFrame(frame); }   /* nothing to draw until the word has been measured */

  function start() {
    palette();
    if (!build()) return;
    word.classList.add("px-on");
    kick();
  }
  /* if the word had no size yet when the fonts loaded (page opened hidden or still laying out), start once it does */
  (document.fonts && document.fonts.ready ? document.fonts.ready : Promise.resolve()).then(start);

  if ("ResizeObserver" in window) new ResizeObserver(function () { if (!mask) start(); else if (build()) kick(); }).observe(word);
  if ("IntersectionObserver" in window) new IntersectionObserver(function (es) { visible = es[0].isIntersecting; if (visible) kick(); }).observe(word);
  document.addEventListener("visibilitychange", function () { visible = !document.hidden; if (visible) kick(); });
  new MutationObserver(function () { palette(); kick(); }).observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
  if (window.matchMedia) { var mq = window.matchMedia("(prefers-color-scheme: dark)"); if (mq.addEventListener) mq.addEventListener("change", function () { palette(); kick(); }); }
  window.addEventListener("pointermove", function (e) {
    var b = cv.getBoundingClientRect();
    ptr.x = e.clientX - b.left; ptr.y = e.clientY - b.top;
    ptr.on = ptr.x > -S * 8 && ptr.y > -S * 8 && ptr.x < W + S * 8 && ptr.y < H + S * 8;
    if (ptr.on) kick();
  }, { passive: true });
})();
