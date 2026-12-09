/* Method deck: six stacked cards, one per step, all drawn from the same real clip as the teaser (static/hero).
   The front card plays; when its time is up it sinks to the bottom of the stack and the next one rises.
     1 Input     the video and the object's mesh
     2 Estimate  hands and object pose estimated from the video, drawn over it from the camera
     3 Propose   one hypothesis at a time: the object's path it proposes; the two open questions it answers
                 (where the object starts: 5 starts x when the hand takes it: 4 grasp shifts = 20)
     4 Simulate  three hypotheses executed in physics, drawn over the video: carried, pushed away, dropped
     5 Check     video vs hypothesis, side by side: ruled out because of the start (in hand), ruled out because the object
                 moves before the grasp, the rest scored by gain over an object that never moves
     6 Keep      the kept rollout, and the same rollout drawn over the video from the camera
   One shared off-screen WebGL renderer draws the front card. Needs three.js r128 and p2d3d.js. */
(function () {
  "use strict";
  var deck = document.getElementById("methodDeck");
  if (!deck) return;
  var cards = Array.prototype.slice.call(deck.querySelectorAll(".dcard"));
  var tabs = Array.prototype.slice.call(deck.querySelectorAll(".deck-tabs li"));
  var playBtn = document.getElementById("deckPlay");
  var nextBtn = document.getElementById("deckNext");
  var N = cards.length;
  var DUR = cards.map(function (c) { return parseFloat(c.getAttribute("data-dur")) || 8; });
  var P = window.P2D, reduced = P ? P.reduced : false;

  /* ---------------------------------------------------------------- stack */
  var front = 0, playing = !reduced, elapsed = 0, visible = false;
  function place() {
    for (var i = 0; i < N; i++) cards[(front + i) % N].setAttribute("data-pos", String(i));
    tabs.forEach(function (li, k) {
      li.classList.toggle("is-on", k === front);
      li.classList.toggle("is-done", k < front);
      var b = li.querySelector("button"); if (b) b.setAttribute("aria-selected", k === front ? "true" : "false");
      var bar = li.querySelector(".bar"); if (bar) bar.style.transform = "scaleX(0)";
    });
  }
  function show(j) {
    if (j === front) { elapsed = 0; clock = 0; if (scenes[j] && scenes[j].enter) scenes[j].enter(); return; }
    var prev = front, seq = j === (prev + 1) % N;
    front = j; elapsed = 0; clock = 0;
    if (seq && !reduced) {
      cards[prev].classList.remove("is-sinking"); cards[j].classList.remove("is-rising");
      void cards[prev].offsetWidth;
      cards[prev].classList.add("is-sinking"); cards[j].classList.add("is-rising");
      setTimeout(function () { cards[prev].classList.remove("is-sinking"); cards[j].classList.remove("is-rising"); }, 900);
    }
    place();
    if (scenes[j] && scenes[j].enter) scenes[j].enter();
    stills();
  }
  tabs.forEach(function (li, k) {
    var b = li.querySelector("button");
    if (b) b.addEventListener("click", function () { show(k); });
  });
  function setPlaying(on) {
    playing = on;
    if (playBtn) { playBtn.classList.toggle("is-paused", !on); playBtn.setAttribute("aria-label", on ? "Pause the steps" : "Play the steps"); }
  }
  if (playBtn) playBtn.addEventListener("click", function () { setPlaying(!playing); });
  if (nextBtn) nextBtn.addEventListener("click", function () { show((front + 1) % N); });
  var looping = false, last = 0, clock = 0;
  /* deep link to one step, paused: ?step=3 (optionally &t=6 seconds into it) */
  var deep = /[?&]step=(\d+)/.exec(location.search);
  if (deep) {
    front = Math.max(0, Math.min(N - 1, parseInt(deep[1], 10) - 1));
    playing = false;
    var dt0 = /[?&]t=([\d.]+)/.exec(location.search);
    if (dt0) clock = parseFloat(dt0[1]);
  }
  setPlaying(playing);
  place();
  if ("IntersectionObserver" in window) {
    new IntersectionObserver(function (es) {
      visible = es[0].isIntersecting;
      var v = document.getElementById("deckVideo");
      if (v) { if (visible) { var p = v.play(); if (p && p.catch) p.catch(function () {}); } else v.pause(); }
      if (visible && !looping) { looping = true; last = performance.now(); requestAnimationFrame(loop); }
    }, { threshold: 0.2 }).observe(deck);
  } else visible = true;

  /* ---------------------------------------------------------------- 3D */
  if (!P) deck.classList.add("no-gl");
  var T = P ? P.T : null, R = null, D = null, mat = {}, scenes = [], deckTex = null;
  if (P) {
    try { R = P.renderer(document.createElement("canvas"), { preserveDrawingBuffer: true }); } catch (e) { R = null; deck.classList.add("no-gl"); }
  }
  if (R) P.load().then(build).catch(function (e) { console.error(e); deck.classList.add("no-gl"); });

  function makeMaterials() {
    mat.hand = P.clay(0xd2bfae);
    mat.est = P.clay(0xb9c9e4);
    mat.estFaint = P.clay(0xb9c9e4, { transparent: true, opacity: 0.55 });
    mat.obj = P.clay(0xd9d2c7);
    mat.objGhost = P.clay(0xd9d2c7, { transparent: true, opacity: 0.32, depthWrite: false });
    mat.kept = P.clay(0x2d5fbf, { roughness: 0.42 });
    mat.tube = new T.MeshBasicMaterial({ color: P.lin(0x1f4fa2) });
    mat.ink = new T.MeshBasicMaterial({ color: P.lin(0x4a5468) });
    mat.dash = new T.LineDashedMaterial({ color: P.lin(0x8b94a7), dashSize: 0.012, gapSize: 0.009 });
    mat.pathOk = new T.LineBasicMaterial({ color: P.lin(0x8b94a7), transparent: true, opacity: 0.55 });
    mat.pathBad = new T.LineBasicMaterial({ color: P.lin(0xd7192a), transparent: true, opacity: 0.3 });
    mat.shadow = new T.ShadowMaterial({ opacity: 0.16 });
    mat.ovHand = P.clay(0xf4f1ec, { transparent: true, opacity: 0.62 });
    mat.ovBad = P.clay(0xe0303a, { transparent: true, opacity: 0.85 });
    mat.ovKept = P.clay(0x3b74e0, { transparent: true, opacity: 0.85 });
    mat.ovTrial = P.clay(0xf2a93b, { transparent: true, opacity: 0.88 });
    mat.ovTrail = new T.MeshBasicMaterial({ color: P.lin(0xf7b84a) });
    mat.ax = [new T.MeshBasicMaterial({ color: P.lin(0xd7192a) }), new T.MeshBasicMaterial({ color: P.lin(0x2e9e5b) }), new T.MeshBasicMaterial({ color: P.lin(0x1f4fa2) })];
  }
  function applyTheme() {
    if (!mat.hand) return;
    var p = P.pal(), dark = P.isDark();
    mat.hand.color = P.lin(p.hand); mat.est.color = P.lin(p.est); mat.estFaint.color = P.lin(p.est);
    mat.obj.color = P.lin(p.obj); mat.objGhost.color = P.lin(p.obj);
    mat.kept.color = P.lin(p.keptObj); mat.tube.color = P.lin(p.kept);
    mat.ink.color = P.lin(dark ? 0xc3cbe0 : 0x4a5468);
    mat.dash.color = P.lin(dark ? 0x8f9ab3 : 0x8b94a7);
    mat.pathOk.color = P.lin(dark ? 0x8f9ab3 : 0x8b94a7); mat.pathBad.color = P.lin(p.bad);
    mat.shadow.opacity = dark ? 0.45 : 0.16;
    scenes.forEach(function (s) { if (s.disc) { s.disc.material.color = P.lin(p.desk); s.disc.material.opacity = dark ? 0.95 : 0.9; } if (s.L) s.L.hemi.intensity = dark ? 0.56 : 0.62; });
    stills();
  }
  if (P) P.onTheme(applyTheme);

  function videoTex() {
    var v = document.getElementById("deckVideo");
    if (v && !deckTex) { deckTex = new T.VideoTexture(v); deckTex.encoding = T.sRGBEncoding; deckTex.minFilter = T.LinearFilter; }
    return deckTex;
  }
  function vidFrame(t) {
    var v = document.getElementById("deckVideo");
    if (v && v.readyState >= 2 && v.duration) return Math.min(D.n - 1, Math.floor(v.currentTime / v.duration * D.n));
    return Math.floor((t * D.fps) % D.n);
  }
  function restartVideo() {
    var v = document.getElementById("deckVideo");
    if (v) { v.loop = true; try { v.currentTime = 0; } catch (e) {} var p = v.play(); if (p && p.catch) p.catch(function () {}); }
  }

  function base(card, sphere) {
    var s = { card: card, canvas: card.querySelector(".dcard-vis > canvas"), scene: new T.Scene(), cam: new T.PerspectiveCamera(26, 1, 0.01, 30), root: new T.Group() };
    if (s.canvas) s.ctx = s.canvas.getContext("2d");
    s.root.rotation.x = -Math.PI / 2;
    s.scene.add(s.root);
    s.L = P.lights(s.scene);
    if (sphere) {
      s.disc = P.deskDisc(Math.max(sphere.box.max.x - sphere.box.min.x, sphere.box.max.y - sphere.box.min.y, 0.3) * 0.8);
      s.disc.position.x = sphere.center.x; s.disc.position.y = sphere.center.y;
      s.root.add(s.disc);
      s.root.add(P.shadowGround(mat.shadow));
      s.target = sphere.center.clone(); s.radius = sphere.radius;
    }
    return s;
  }
  function aim(s, az, el, zoom, shiftX) {
    var w = s.canvas.clientWidth || 1, h = s.canvas.clientHeight || 1;
    s.cam.aspect = w / h;
    if (shiftX) s.cam.setViewOffset(w, h, -w * shiftX, 0, w, h); else s.cam.clearViewOffset();
    s.cam.updateProjectionMatrix();
    var half = Math.min(13, Math.atan(Math.tan(13 * Math.PI / 180) * s.cam.aspect) * 180 / Math.PI);
    var dist = s.radius / Math.sin(half * Math.PI / 180) * (zoom || 1), t = s.target;
    var eye = new T.Vector3(t.x + dist * Math.cos(el) * Math.cos(az), t.y + dist * Math.cos(el) * Math.sin(az), t.z + dist * Math.sin(el));
    s.root.updateMatrixWorld(true);
    var eW = eye.applyMatrix4(s.root.matrixWorld), tW = t.clone().applyMatrix4(s.root.matrixWorld);
    s.cam.position.copy(eW); s.cam.up.set(0, 1, 0); s.cam.lookAt(tW);
    s.L.aim(tW, eW);
  }
  var DPR = function () { return Math.min(window.devicePixelRatio || 1, 2); };
  function sizeCanvas(c) {
    var w = c.clientWidth, h = c.clientHeight, d = DPR(), W = Math.round(w * d), H = Math.round(h * d);
    if (c.width !== W || c.height !== H) { c.width = W; c.height = H; }
    return { w: w, h: h, W: W, H: H, d: d };
  }
  function renderTo(scene, cam, w, h) {
    var sz = R.getSize(new T.Vector2());
    if (sz.x !== w || sz.y !== h) R.setSize(w, h, false);
    R.setClearColor(0x000000, 0);
    R.render(scene, cam);
    return R.domElement;
  }
  function roundClip(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
  }
  function outline(ctx, f, x, y, side) {
    var polys = D.outline[f] || [], sx = side / D.maskSize[1], sy = side / D.maskSize[0];
    ctx.save();
    ctx.setLineDash([6, 5]);
    polys.forEach(function (pl) {
      ctx.beginPath();
      for (var i = 0; i < pl.length; i += 2) { var px = x + pl[i] * sx, py = y + pl[i + 1] * sy; if (i) ctx.lineTo(px, py); else ctx.moveTo(px, py); }
      ctx.closePath();
      ctx.strokeStyle = "rgba(0,0,0,.6)"; ctx.lineWidth = 4; ctx.stroke();
      ctx.strokeStyle = "#ffffff"; ctx.lineWidth = 2; ctx.stroke();
    });
    ctx.restore();
  }
  function draw(s) {
    if (!s.canvas) return;
    var g = sizeCanvas(s.canvas);
    if (!g.w || !g.h) return;
    var rw = g.w, rh = g.h;
    var top = s.square ? (s.padTop ? s.padTop(g) : 20) : 0;
    if (s.square) rw = rh = Math.max(80, Math.min(g.w - 40, g.h - 20 - top));
    var img = s.square && s.crop ? null : renderTo(s.scene, s.cam, rw, rh);
    var ctx = s.ctx;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, g.W, g.H);
    if (s.square) {
      var side = rw * g.d, x = (g.W - side) / 2, y = (top + (g.h - 20 - top - rw) / 2) * g.d;
      ctx.save(); roundClip(ctx, x, y, side, side, 16 * g.d); ctx.clip();
      if (s.crop) {
        /* render the whole camera view larger and show only the part where the hands and the object are */
        var cs = s.crop, rs = Math.min(Math.floor(2048 / g.d), Math.round(rw / cs.s));
        var big = renderTo(s.scene, s.cam, rs, rs), q = big.width;
        ctx.drawImage(big, cs.x * q, cs.y * q, cs.s * q, cs.s * q, x, y, side, side);
      } else ctx.drawImage(img, x, y, side, side);
      ctx.restore();
    } else ctx.drawImage(img, 0, 0, g.W, g.H);
    if (s.after) s.after(ctx, g);
  }
  function stills() {
    if (!D) return;
    scenes.forEach(function (s, k) { if (k !== front && s.tick && s.canvas) { s.tick(s.still || 0, true); draw(s); } });
  }

  /* hypothesis k -> its answers to the two open questions (5 starts x 4 grasp shifts) */
  var TAU = [-16, -8, 0, 8];
  var STARTS = ["rest", "nearer", "farther", "held", "held180"];
  var START_TXT = ["on the table", "on the table, 2–4 cm nearer", "on the table, 2–4 cm farther", "in the hand, fitted grip", "in the hand, grip turned 180°"];
  function startTexts() {
    var T2 = START_TXT.slice();
    ["nearer", "farther"].forEach(function (key) {
      var i = STARTS.indexOf(key), m = null;
      D.cinfo.forEach(function (ci) { if (ci.start === key && m === null) m = ci.mode; });
      if (m === "H") T2[i] = "in the hand, 2–4 cm " + key;
    });
    return T2;
  }
  function spec(k) {
    var ci = D.cinfo[k];
    return { start: Math.max(0, STARTS.indexOf(ci.start)), tau: Math.max(0, TAU.indexOf(ci.tau)) };
  }
  function tauText(t) { return t === 0 ? "grasp as estimated" : "grasp " + Math.abs(t) + " frames " + (t < 0 ? "early" : "late"); }
  function specText(k) { var sp = spec(k); return "starts " + startTexts()[sp.start] + " · " + tauText(TAU[sp.tau]); }
  /* the object's short name for the text, set on the teaser stage (data-noun) */
  function noun() { var e = document.getElementById("pair3d"); return (e && e.getAttribute("data-noun")) || "object"; }
  function byTag(tag, fb) { for (var i = 0; i < D.nc; i++) if (D.cinfo[i].tag === tag) return i; return fb; }
  /* what each shown rollout did in physics (seen in its render; "carried" is the paper's criterion) */
  var OUTCOME = { H2D1: "carried", B2c2: "tips over", B2c30: "held up, tilted" };

  function build(data) {
    D = data;
    makeMaterials();
    var V3 = T.Vector3, estPts = [], propPts = [], rollPts = [], c, f, k;
    for (k = 0; k < D.ef.length; k += 3) for (var sd = 0; sd < 2; sd++) {
      if (!D.estValid[k * 2 + sd]) continue;
      for (var j = 0; j < 778; j += 97) { var oe = ((k * 2 + sd) * 778 + j) * 3; estPts.push(new V3(D.est[oe] * D.unit, D.est[oe + 1] * D.unit, D.est[oe + 2] * D.unit)); }
    }
    for (c = 0; c < D.nc; c++) for (f = 0; f < D.n; f += 10) {
      var bp = P.at(D, "cprop", c, f), br = P.at(D, "cobj", c, f);
      propPts.push(new V3(D.cprop[bp], D.cprop[bp + 1], D.cprop[bp + 2]));
      rollPts.push(new V3(D.cobj[br], D.cobj[br + 1], D.cobj[br + 2]));
    }
    var S = P.actionSphere(D);
    var ca = P.camAzimuth(D, S.center);
    var AZ = ca.az + 1.0, EL = Math.max(0.42, Math.min(0.85, ca.el * 0.75));
    scenes = [input(), estimate(),
              propose(P.actionSphere(D, estPts.concat(propPts)), AZ, EL),
              simulate(),
              check(),
              keep(P.actionSphere(D, rollPts), AZ, EL)];
    applyTheme();
    deck.classList.add("is-ready");
    if (scenes[front].enter) scenes[front].enter();
    stills();
    if (visible && !looping) { looping = true; last = performance.now(); requestAnimationFrame(loop); }
  }

  /* 1 Input: the video on a card, the object's mesh turning beside it */
  function input() {
    var s = base(cards[0]);
    var tex = videoTex();
    var panel = new T.Mesh(new T.PlaneGeometry(0.34, 0.34), new T.MeshBasicMaterial({ map: tex, toneMapped: false }));
    panel.position.set(-0.2, 0.2, 0); panel.rotation.y = 0.32;
    var frame = new T.Mesh(new T.PlaneGeometry(0.356, 0.356), new T.MeshBasicMaterial({ color: 0x0e1424 }));
    frame.position.set(-0.2, 0.2, -0.002); frame.rotation.y = 0.32;
    s.scene.add(frame, panel);
    var obj = new T.Mesh(P.objGeom(D, "hero"), mat.obj);
    obj.castShadow = true;
    P.setPose(obj, D.obj, 0);
    obj.position.set(0, 0, D.obj[2]);
    var zup = new T.Group(); zup.rotation.x = -Math.PI / 2; zup.add(obj);
    var holder = new T.Group(); holder.position.set(0.2, 0.035, 0); holder.add(zup);
    s.scene.add(holder);
    var ground = new T.Mesh(new T.PlaneGeometry(2, 2), mat.shadow);
    ground.rotation.x = -Math.PI / 2; ground.position.y = 0.035; ground.receiveShadow = true;
    s.scene.add(ground);
    var plus = new T.Mesh(new T.PlaneGeometry(0.03, 0.006), new T.MeshBasicMaterial({ color: 0x8a94a8 }));
    var plus2 = plus.clone(); plus2.rotation.z = Math.PI / 2;
    var pg = new T.Group(); pg.add(plus, plus2); pg.position.set(0.0, 0.2, 0.05); s.scene.add(pg);
    s.cam.fov = 30;
    s.tick = function (t) {
      holder.rotation.y = t * 0.6;
      var w = s.canvas.clientWidth || 1, h = s.canvas.clientHeight || 1;
      s.cam.aspect = w / h; s.cam.updateProjectionMatrix();
      var d = Math.max(1.1, 0.47 / (Math.tan(15 * Math.PI / 180) * s.cam.aspect));
      s.cam.position.set(0.05, 0.34, d); s.cam.lookAt(0.02, 0.18, 0);
      s.L.aim(new T.Vector3(0, 0.15, 0), s.cam.position.clone());
    };
    s.enter = restartVideo;
    s.still = 1.2;
    return s;
  }

  /* 2 Estimate: seen from the camera, the hands (MANO) and the object's 6D pose estimated from the video, over it */
  function estimate() {
    var s = base(cards[1]);
    s.square = true;
    s.scene.background = videoTex();
    var hm = P.clay(0xb9c9e4, { transparent: true, opacity: 0.82 });
    var om = P.clay(0xe9e3d8, { transparent: true, opacity: 0.88 });
    var hands = [P.handMesh(D, 0, hm), P.handMesh(D, 1, hm)];
    hands.forEach(function (m) { m.castShadow = false; s.root.add(m); });
    var obj = new T.Mesh(P.objGeom(D, "hero"), om);
    s.root.add(obj);
    var axes = new T.Group();
    [[1, 0, 0], [0, 1, 0], [0, 0, 1]].forEach(function (d, i) {
      var cyl = new T.Mesh(new T.CylinderGeometry(0.003, 0.003, 0.08, 8), mat.ax[i]);
      cyl.position.set(d[0] * 0.04, d[1] * 0.04, d[2] * 0.04);
      if (i === 0) cyl.rotation.z = -Math.PI / 2;
      if (i === 2) cyl.rotation.x = Math.PI / 2;
      axes.add(cyl);
    });
    s.root.add(axes);
    s.cam.fov = P.vfov(D);
    s.tick = function (t) {
      var f = vidFrame(t);
      for (var k = 0; k < 2; k++) P.setEstHand(hands[k], D, f, k);
      P.setPose(obj, D.cprop, P.at(D, "cprop", D.chosen, f));
      axes.position.copy(obj.position); axes.quaternion.copy(obj.quaternion);
      s.root.updateMatrixWorld(true);
      P.camWorld(D, "ccam", D.chosen, f, s.root, s.cam);
      s.cam.aspect = 1; s.cam.updateProjectionMatrix();
      s.L.aim(obj.getWorldPosition(new T.Vector3()), s.cam.position.clone());
    };
    s.enter = restartVideo;
    s.still = 3.0;
    return s;
  }

  /* 3 Propose: one hypothesis at a time (each differs from the previous one in one answer); the object follows the path
     that hypothesis proposes, over the hands estimated from the video; its start pose stays as a faint copy */
  function propose(S, AZ, EL) {
    var s = base(cards[2], S);
    var SEQ = [D.chosen, byTag("B2c0", 0), byTag("H2D4", 16), byTag("B2c16", 4), byTag("B2c24", 8), byTag("B2c28", 10)]
      .filter(function (k, i, a) { return k < D.nc && a.indexOf(k) === i; });
    var hands = [P.handMesh(D, 0, mat.estFaint), P.handMesh(D, 1, mat.estFaint)];
    hands.forEach(function (m) { s.root.add(m); });
    var obj = new T.Mesh(P.objGeom(D, "hero"), mat.obj); obj.castShadow = true; s.root.add(obj);
    var start = new T.Mesh(P.objGeom(D, "hero"), mat.objGhost); s.root.add(start);
    var tubes = SEQ.map(function (k) { var tb = P.pathTube(D, "cprop", k, 0.0022, mat.ink); tb.visible = false; s.root.add(tb); return tb; });
    var chip = cards[2].querySelector('[data-role="propchip"]');
    var fq = Array.prototype.slice.call(cards[2].querySelectorAll(".fq"));
    var st2 = startTexts();
    fq.forEach(function (q) { if (q.getAttribute("data-q") === "start") q.querySelectorAll("dd span").forEach(function (sn, j) { if (st2[j]) sn.textContent = st2[j]; }); });
    var PER = (DUR[2] - 1) / SEQ.length, lastI = -1;
    function mark(i) {
      var k = SEQ[i], sp = spec(k), pv = i > 0 ? spec(SEQ[i - 1]) : null;
      fq.forEach(function (q) {
        var key = q.getAttribute("data-q"), spans = q.querySelectorAll("dd span");
        spans.forEach(function (sn, j) { sn.classList.toggle("on", j === sp[key]); });
        q.classList.toggle("changed", !!pv && pv[key] !== sp[key]);
      });
      if (chip) chip.innerHTML = "<b>Hypothesis " + (k + 1) + " of " + D.nc + "</b>: the " + noun() + "'s path it proposes";
    }
    s.tick = function (t, isStill) {
      var i = Math.min(SEQ.length - 1, Math.floor(t / PER)), k = SEQ[i];
      var u = Math.min(1, ((t - i * PER) / PER) * 1.15), f = Math.min(D.n - 1, Math.floor(u * (D.n - 1)));
      if (i !== lastI && !isStill) { mark(i); lastI = i; }
      for (var h = 0; h < 2; h++) P.setEstHand(hands[h], D, f, h);
      P.setPose(obj, D.cprop, P.at(D, "cprop", k, f));
      P.setPose(start, D.cprop, P.at(D, "cprop", k, 0));
      start.visible = f > 6;
      tubes.forEach(function (tb, j) { tb.visible = j === i; });
      P.revealTube(tubes[i], (f + 1) / D.n);
      aim(s, AZ + 0.2 * Math.sin(t * 0.2), EL, 0.8);
    };
    s.enter = function () { lastI = -1; };
    s.still = 2.0;
    return s;
  }

  /* 4 Simulate: hypotheses executed in physics, one after another, each drawn over the video from that hypothesis's
     camera: the simulated hands, and the object where physics put it (it is never scripted), with the path it took.
     Each rollout plays the video once from the start, so the overlay and the video show the same frame. */
  function simulate() {
    var s = base(cards[3]);
    s.square = true;
    s.scene.background = videoTex();
    var SEQ = [byTag("B2c30", 11), byTag("B2c2", 1), D.chosen].filter(function (k, i, a) { return k < D.nc && a.indexOf(k) === i; });
    var hands = [P.lowHandMesh(D, 0, mat.ovHand), P.lowHandMesh(D, 1, mat.ovHand)];
    hands.forEach(function (m) { m.castShadow = false; s.root.add(m); });
    var obj = new T.Mesh(P.objGeom(D, "hero"), mat.ovTrial); s.root.add(obj);
    var trails = SEQ.map(function (k) { var tb = P.pathTube(D, "cobj", k, 0.0016, mat.ovTrail); tb.visible = false; s.root.add(tb); return tb; });
    var chip = cards[3].querySelector('[data-role="simchip"]'), lastI = -1;
    var PER = DUR[3] / SEQ.length;
    s.cam.fov = P.vfov(D);
    /* a fixed crop around where the object is seen in the video over the whole clip (union of its mask outlines) */
    var M = D.maskSize[1], U = [M, M, 0, 0];
    (D.outline || []).forEach(function (polys) {
      (polys || []).forEach(function (pl) {
        for (var q = 0; q < pl.length; q += 2) { U[0] = Math.min(U[0], pl[q]); U[1] = Math.min(U[1], pl[q + 1]); U[2] = Math.max(U[2], pl[q]); U[3] = Math.max(U[3], pl[q + 1]); }
      });
    });
    if (U[2] > U[0]) {
      var cw = Math.min(M, Math.max(0.55 * M, 1.2 * Math.max(U[2] - U[0], U[3] - U[1])));
      var cc = P.clampCrop(D, Math.max(0, Math.min(M - cw, (U[0] + U[2]) / 2 - cw / 2)), Math.max(0, Math.min(M - cw, (U[1] + U[3]) / 2 - cw / 2)), cw);
      s.crop = { x: cc.x / M, y: cc.y / M, s: cc.s / M };
    }
    s.padTop = function (g) { return chip && chip.offsetHeight ? chip.offsetTop + chip.offsetHeight + 10 : 20; };
    function startTrial() {
      var v = document.getElementById("deckVideo");
      if (!v) return;
      v.loop = false;
      try { v.currentTime = 0; } catch (e) {}
      var p = v.play(); if (p && p.catch) p.catch(function () {});
    }
    function frameAt(local) {
      var v = document.getElementById("deckVideo");
      if (v && v.readyState >= 2 && v.duration) return Math.min(D.n - 1, Math.floor(v.currentTime / v.duration * D.n));
      return Math.min(D.n - 1, Math.floor(local * D.fps));
    }
    s.tick = function (t, isStill) {
      var i = Math.min(SEQ.length - 1, Math.floor(t / PER)), k = SEQ[i];
      if (i !== lastI && !isStill) {
        lastI = i; startTrial();
        var out = OUTCOME[D.cinfo[k].tag];
        if (chip) chip.innerHTML = "<b>Hypothesis " + (k + 1) + " of " + D.nc + (out ? " · in physics: " + out : "") + "</b><br>" + specText(k);
      }
      var f = frameAt(t - i * PER);
      for (var h = 0; h < 2; h++) P.setLowHand(hands[h], D, k, f, h);
      P.setPose(obj, D.cobj, P.at(D, "cobj", k, f));
      trails.forEach(function (tb, j) { tb.visible = j === i; });
      P.revealTube(trails[i], (f + 1) / D.n);
      s.root.updateMatrixWorld(true);
      P.camWorld(D, "ccam", k, f, s.root, s.cam);
      s.cam.aspect = 1; s.cam.updateProjectionMatrix();
      s.L.aim(obj.getWorldPosition(new T.Vector3()), s.cam.position.clone());
    };
    s.enter = function () { lastI = -1; };
    s.still = 1.0;
    return s;
  }

  /* 5 Check: video vs hypothesis at the moment that decides, then the verdict for every hypothesis */
  function check() {
    var card = cards[4];
    var cA = card.querySelector(".chk-a"), cB = card.querySelector(".chk-b");
    var capA = card.querySelector('[data-role="capA"]'), capB = card.querySelector('[data-role="capB"]');
    var beats = Array.prototype.slice.call(card.querySelectorAll(".beats li"));
    var grpEl = {};
    Array.prototype.slice.call(card.querySelectorAll(".grp")).forEach(function (g) { grpEl[g.getAttribute("data-g")] = g; });
    /* When the start rule fires (the fingertips start far from a resting object), the groups are: ruled out for starting in
       the hand, ruled out for moving the object early, and scored. When it does not fire, nothing is ruled out and the
       groups are the starts: in the hand (hand) and on the table (ok), all scored. */
    var noRule = !(D.C && D.C.rest_only);
    var G = { hand: [], push: [], ok: [] };
    D.cinfo.forEach(function (ci, k) { G[noRule ? (ci.mode === "H" ? "hand" : "ok") : (ci.allowed ? "ok" : (ci.mode === "H" ? "hand" : "push"))].push(k); });
    function byScore(a, b) { return D.cinfo[b].score - D.cinfo[a].score; }
    G.ok.sort(byScore);
    if (noRule) G.hand.sort(byScore);
    var scored = noRule ? G.hand.concat(G.ok) : G.ok;
    var smin = Math.min.apply(null, scored.map(function (k) { return D.cinfo[k].score; }));
    var smax = Math.max.apply(null, scored.map(function (k) { return D.cinfo[k].score; }));
    if (noRule) {
      card.classList.add("no-rule");
      if (grpEl.push) grpEl.push.hidden = true;
      var gl = function (g, t) { var e = grpEl[g] && grpEl[g].querySelector(".gl"); if (e) e.textContent = t; };
      gl("hand", "start in the hand"); gl("ok", "start on the table");
      var fill = function (role, v) { var e = card.querySelector('[data-role="' + role + '"]'); if (e) e.textContent = v; };
      var g2 = function (k) { return D.cinfo[k].score.toFixed(2).replace("-", "\u2212"); };
      if (G.hand.length) { fill("handmax", g2(G.hand[0])); fill("handmin", g2(G.hand[G.hand.length - 1])); }
      if (G.ok.length) { fill("okmax", g2(G.ok[0])); fill("okmin", g2(G.ok[G.ok.length - 1])); }
    }
    var sq = {};
    Object.keys(G).forEach(function (g) {
      var box = grpEl[g] && grpEl[g].querySelector(".sqs");
      sq[g] = G[g].map(function (k) {
        var e = document.createElement("i"); e.className = "sq";
        if (box) box.appendChild(e);
        return e;
      });
    });
    Object.keys(G).forEach(function (g) { if (grpEl[g] && G[g].length) grpEl[g].style.flex = G[g].length + " 1 0"; });
    var pcm = card.querySelector('[data-role="pushcm"]');
    if (pcm && G.push.length) pcm.textContent = Math.min.apply(null, G.push.map(function (k) { return D.cinfo[k].pre_cm; })).toFixed(1);
    [["nhand", G.hand], ["npush", G.push], ["nok", G.ok]].forEach(function (p) {
      var e = card.querySelector('[data-role="' + p[0] + '"]'); if (e) e.textContent = String(p[1].length);
    });

    /* the decisive frames, from the system's own per-frame agreement with the video's object mask (cF, -1 = no mask):
       before the object leaves the table (kept rollout), the frame where the kept candidate agrees and this one disagrees
       most; for the kept one, its best frame after the lift */
    /* without the rule: the lowest-gain hypothesis of each start group (never the kept one) against the kept one */
    function lowest(a) { var b = a.filter(function (k) { return k !== D.chosen; }); return b.length ? b[b.length - 1] : a[0]; }
    var cH = noRule ? lowest(G.hand) : G.hand[0], cP = noRule ? lowest(G.ok) : G.push[0], cK = D.chosen, F = D.cF, n = D.n;
    var lift = n - 1;
    for (var f0 = 0; f0 < n; f0++) if (D.obj[f0 * 7 + 2] > D.obj[2] + 0.005) { lift = f0; break; }
    function worst(c, upTo) {
      var end = upTo || lift, best = -2, at = Math.min(end, n - 1);
      for (var f = 0; f < end; f++) {
        var a = F[cK * n + f], b = F[c * n + f];
        if (a >= 0 && b >= 0 && a - b > best) { best = a - b; at = f; }
      }
      return at;
    }
    var fS = lift, bs = -1;
    for (var f1 = lift; f1 < n; f1++) if (F[cK * n + f1] > bs) { bs = F[cK * n + f1]; fS = f1; }
    var NOUN = noun();
    function gtx(k) { return "gain " + D.cinfo[k].score.toFixed(2).replace("-", "\u2212"); }
    var BEATS = noRule ? [
      { c: cH, f: worst(cH, n), A: "<b>Video</b>: the " + NOUN + ", outlined",
        B: "<b>Hypothesis " + (cH + 1) + "</b>, starts in the hand: " + gtx(cH), bad: false },
      { c: cP, f: worst(cP, n), A: "<b>Video</b>: the " + NOUN + ", outlined",
        B: "<b>Hypothesis " + (cP + 1) + "</b>, starts on the table: " + gtx(cP), bad: false },
      { c: cK, f: fS, A: "<b>Video</b>: the " + NOUN + ", outlined",
        B: "<b>Highest gain of the " + D.nc + "</b>: " + gtx(cK) + " <span class=\"ok\">✓</span>", bad: false, kept: true }
    ] : [
      { c: cH, f: worst(cH), A: "<b>Video</b>: the " + NOUN + " is still on the table",
        B: "<b>Hypothesis " + (cH + 1) + "</b>: the " + NOUN + " is already in the hand <span class=\"no\">✕</span>", bad: true },
      { c: cP, f: worst(cP), A: "<b>Video</b>: the " + NOUN + " is still on the table",
        B: "<b>Hypothesis " + (cP + 1) + "</b>: the " + NOUN + " moved before the grasp <span class=\"no\">✕</span>", bad: true },
      { c: cK, f: fS, A: "<b>Video</b>: the " + NOUN + ", outlined",
        B: "<b>Highest gain of the " + G.ok.length + "</b>: its " + NOUN + " covers the outline <span class=\"ok\">✓</span>", bad: false, kept: true }
    ];

    /* overlay scene: the candidate's object and simulated hands, seen from the candidate's camera */
    var sc = new T.Scene(), rt = new T.Group(); rt.rotation.x = -Math.PI / 2; sc.add(rt);
    var L2 = P.lights(sc);
    var hands = [P.lowHandMesh(D, 0, mat.ovHand), P.lowHandMesh(D, 1, mat.ovHand)];
    var obj = new T.Mesh(P.objGeom(D, "hero"), mat.ovBad);
    rt.add(hands[0], hands[1], obj);
    var cam = new T.PerspectiveCamera(P.vfov(D), 1, 0.01, 30);

    var stillsImg = null;
    grabFrames(BEATS.map(function (x) { return x.f; })).then(function (m) { stillsImg = m; paint(curBeat); }).catch(function (e) { console.warn(e); });

    function paint(i) {
      if (i < 0) return;
      var B = BEATS[i];
      if (capA) capA.innerHTML = B.A;
      if (capB) capB.innerHTML = B.B;
      /* the candidate, seen from its camera; and a square crop around the object in the video and the candidate's object */
      for (var h = 0; h < 2; h++) P.setLowHand(hands[h], D, B.c, B.f, h);
      P.setPose(obj, D.cobj, P.at(D, "cobj", B.c, B.f));
      obj.material = B.bad ? mat.ovBad : (B.kept ? mat.ovKept : mat.ovTrial);
      rt.updateMatrixWorld(true);
      P.camWorld(D, "ccam", B.c, B.f, rt, cam);
      cam.aspect = 1; cam.updateProjectionMatrix();
      L2.aim(obj.getWorldPosition(new T.Vector3()), cam.position.clone());
      var M = D.maskSize[1], box = [M, M, 0, 0];
      (D.outline[B.f] || []).forEach(function (pl) {
        for (var i = 0; i < pl.length; i += 2) { box[0] = Math.min(box[0], pl[i]); box[1] = Math.min(box[1], pl[i + 1]); box[2] = Math.max(box[2], pl[i]); box[3] = Math.max(box[3], pl[i + 1]); }
      });
      var pc = obj.getWorldPosition(new T.Vector3()).project(cam);
      var px = (pc.x + 1) / 2 * M, py = (1 - pc.y) / 2 * M, rr = 0.045 * M;
      if (pc.z < 1 && px > -rr && px < M + rr && py > -rr && py < M + rr) {
        box[0] = Math.min(box[0], px - rr); box[1] = Math.min(box[1], py - rr); box[2] = Math.max(box[2], px + rr); box[3] = Math.max(box[3], py + rr);
      }
      var crop = { x: 0, y: 0, s: M };
      if (box[2] > box[0]) {
        var s = Math.min(M, Math.max(0.26 * M, 2.1 * Math.max(box[2] - box[0], box[3] - box[1])));
        var cx = (box[0] + box[2]) / 2, cy = (box[1] + box[3]) / 2;
        crop = P.clampCrop(D, Math.max(0, Math.min(M - s, cx - s / 2)), Math.max(0, Math.min(M - s, cy - s / 2)), s);
      }
      var full = null;
      [cA, cB].forEach(function (cv, j) {
        var d = DPR(), side = Math.round(cv.clientWidth * d);
        if (cv.width !== side || cv.height !== side) { cv.width = side; cv.height = side; }
        var ctx = cv.getContext("2d");
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.clearRect(0, 0, side, side);
        var k = side / crop.s, img = stillsImg && stillsImg[B.f];
        if (img) { var r = img.width / M; ctx.drawImage(img, crop.x * r, crop.y * r, crop.s * r, crop.s * r, 0, 0, side, side); }
        if (j === 1) {
          var rs = Math.min(2048, Math.round(side / d * M / crop.s));
          full = renderTo(sc, cam, rs, rs);
          var q = full.width / M;
          ctx.drawImage(full, crop.x * q, crop.y * q, crop.s * q, crop.s * q, 0, 0, side, side);
        }
        ctx.save(); ctx.translate(-crop.x * k, -crop.y * k);
        outline(ctx, B.f, 0, 0, M * k);
        ctx.restore();
      });
    }
    var curBeat = -1, PER = 4.3;
    function setBoard(t) {
      var i = Math.min(2, Math.floor(t / PER)), local = t - i * PER;
      if (i !== curBeat) { curBeat = i; paint(i); }
      beats.forEach(function (li, j) { li.classList.toggle("on", j === i); li.classList.toggle("past", j < i); });
      if (noRule) {
        /* beat 0: the starts in the hand, beat 1: the starts on the table, beat 2: the kept one */
        ["hand", "ok"].forEach(function (g, j) {
          var done = j < i || (j === i && local > 1.4), hit = j === i && !done;
          if (grpEl[g]) grpEl[g].classList.toggle("done", done);
          sq[g].forEach(function (e, n) {
            var k = G[g][n];
            e.classList.toggle("hit", hit);
            e.classList.toggle("ok", done);
            e.classList.toggle("kept", i === 2 && k === D.chosen && local > 0.6);
            e.style.setProperty("--h", ((D.cinfo[k].score - smin) / Math.max(1e-6, smax - smin)).toFixed(3));
          });
        });
        return;
      }
      ["hand", "push", "ok"].forEach(function (g, j) {
        var done = j < i || (j === i && local > 1.4), hit = j === i && !done;
        if (grpEl[g]) grpEl[g].classList.toggle("done", done);
        sq[g].forEach(function (e, n) {
          e.classList.toggle("hit", hit);
          if (g === "ok") {
            var k = G.ok[n];
            e.classList.toggle("ok", done);
            e.classList.toggle("kept", done && j < 3 && k === D.chosen && (i > 2 || local > 2.4));
            e.style.setProperty("--h", ((D.cinfo[k].score - smin) / Math.max(1e-6, smax - smin)).toFixed(3));
          } else e.classList.toggle("no", done);
        });
      });
    }
    return {
      card: card, canvas: null,
      tick: function (t) { setBoard(t); },
      enter: function () { curBeat = -1; setBoard(0); },
      draw: function () {}
    };
  }

  /* video stills for the check card (a separate, hidden video element, seeked frame by frame) */
  function grabFrames(frames) {
    return new Promise(function (resolve, reject) {
      var src = (document.querySelector("#deckVideo source") || {}).src;
      if (!src) { reject(new Error("no video")); return; }
      var v = document.createElement("video"), out = {}, i = 0, uniq = [];
      frames.forEach(function (f) { if (uniq.indexOf(f) < 0) uniq.push(f); });
      v.muted = true; v.playsInline = true; v.preload = "auto"; v.src = src;
      function next() {
        if (i >= uniq.length) { resolve(out); return; }
        try { v.currentTime = Math.min(v.duration - 0.02, (uniq[i] + 0.5) / D.n * v.duration); } catch (e) { reject(e); }
      }
      v.addEventListener("seeked", function () {
        var c = document.createElement("canvas"); c.width = v.videoWidth; c.height = v.videoHeight;
        c.getContext("2d").drawImage(v, 0, 0);
        out[uniq[i]] = c; i++; next();
      });
      v.addEventListener("loadeddata", function () { v.pause(); next(); }, { once: true });
      v.addEventListener("error", function () { reject(new Error("video")); });
      var p = v.play(); if (p && p.catch) p.catch(function () {});
    });
  }

  /* 6 Keep: the kept rollout in blue with every other rollout's path; inset: the same rollout over the video */
  function keep(S, AZ, EL) {
    var s = base(cards[5], S);
    var hands = [P.handMesh(D, 0, mat.hand), P.handMesh(D, 1, mat.hand)];
    hands.forEach(function (m) { s.root.add(m); });
    var obj = new T.Mesh(P.objGeom(D, "hero"), mat.kept); obj.castShadow = true; s.root.add(obj);
    var tube = P.pathTube(D, "obj", 0, 0.0026, mat.tube); s.root.add(tube);
    /* inset scene */
    var sc = new T.Scene(), rt = new T.Group(); rt.rotation.x = -Math.PI / 2; sc.add(rt);
    var L2 = P.lights(sc);
    var ih = [new T.Mesh(hands[0].geometry, mat.ovHand), new T.Mesh(hands[1].geometry, mat.ovHand)];
    ih.forEach(function (m) { m.frustumCulled = false; });
    var io = new T.Mesh(obj.geometry, mat.ovKept);
    rt.add(ih[0], ih[1], io);
    var icam = new T.PerspectiveCamera(P.vfov(D), 1, 0.01, 30);
    var curF = 0;
    /* the inset is cropped around where the object is seen over the whole clip (as the Simulate card) */
    var M = D.maskSize[1], U = [M, M, 0, 0], icrop = { x: 0, y: 0, s: M };
    (D.outline || []).forEach(function (polys) {
      (polys || []).forEach(function (pl) {
        for (var q = 0; q < pl.length; q += 2) { U[0] = Math.min(U[0], pl[q]); U[1] = Math.min(U[1], pl[q + 1]); U[2] = Math.max(U[2], pl[q]); U[3] = Math.max(U[3], pl[q + 1]); }
      });
    });
    if (U[2] > U[0]) {
      var cw = Math.min(M, Math.max(0.6 * M, 1.3 * Math.max(U[2] - U[0], U[3] - U[1])));
      icrop = P.clampCrop(D, Math.max(0, Math.min(M - cw, (U[0] + U[2]) / 2 - cw / 2)), Math.max(0, Math.min(M - cw, (U[1] + U[3]) / 2 - cw / 2)), cw);
    }
    s.tick = function (t) {
      var f = vidFrame(t); curF = f;
      for (var h = 0; h < 2; h++) P.setHand(hands[h], D, "hands", f, h);
      P.setPose(obj, D.obj, f * 7);
      P.setPose(io, D.obj, f * 7);
      P.revealTube(tube, (f + 1) / D.n);
      aim(s, AZ + 0.2 * Math.sin(t * 0.2), EL, 1.0, 0.14);
    };
    s.after = function (ctx, g) {
      var side = Math.round(Math.min(g.w, g.h) * 0.36), x = 16, y = 56;
      if (g.w < 420) { side = Math.round(Math.min(g.w, g.h) * 0.34); y = 52; }
      sc.background = videoTex();
      rt.updateMatrixWorld(true);
      P.camWorld(D, "cam", 0, curF, rt, icam);
      icam.aspect = 1;
      var full = side * M / icrop.s;
      icam.setViewOffset(full, full, icrop.x / M * full, icrop.y / M * full, side, side);
      icam.updateProjectionMatrix();
      L2.aim(io.getWorldPosition(new T.Vector3()), icam.position.clone());
      var img = renderTo(sc, icam, side, side);
      var X = x * g.d, Y = y * g.d, Sd = side * g.d, kk = Sd / icrop.s;
      ctx.save();
      ctx.shadowColor = "rgba(10,20,45,.28)"; ctx.shadowBlur = 18 * g.d; ctx.shadowOffsetY = 6 * g.d;
      roundClip(ctx, X, Y, Sd, Sd, 12 * g.d); ctx.fillStyle = "#0b0f18"; ctx.fill();
      ctx.restore();
      ctx.save(); roundClip(ctx, X, Y, Sd, Sd, 12 * g.d); ctx.clip();
      ctx.drawImage(img, X, Y, Sd, Sd);
      ctx.translate(X - icrop.x * kk, Y - icrop.y * kk);
      outline(ctx, curF, 0, 0, M * kk);
      ctx.restore();
    };
    s.enter = restartVideo;
    s.still = 3.4;
    return s;
  }

  /* ---------------------------------------------------------------- loop */
  function loop(now) {
    if (!visible) { looping = false; return; }
    var dt = Math.min(0.1, (now - last) / 1000); last = now;
    if (playing) {
      elapsed += dt;
      var bar = tabs[front] && tabs[front].querySelector(".bar");
      if (bar) bar.style.transform = "scaleX(" + Math.min(1, elapsed / DUR[front]).toFixed(4) + ")";
      if (elapsed >= DUR[front]) show((front + 1) % N);
    }
    if (playing) clock += dt;
    var s = scenes[front];
    if (D && R && s) { s.tick(clock); if (s.canvas) draw(s); }
    requestAnimationFrame(loop);
  }
  window.addEventListener("resize", function () { stills(); if (scenes[front] && scenes[front].canvas === null && scenes[front].enter) { scenes[front].enter(); } });
})();
