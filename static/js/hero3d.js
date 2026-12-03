/* Teaser: the input video (left) and, in sync with it, the trajectory our system keeps for that video, executed by
   simulated hands in MuJoCo (right, clay 3D, drag to rotate). Over the video (default, "trials"): the simulated pot of
   each trial that passes the start rule, drawn as its mesh from the video camera (each trial in its own simulated world,
   brought into the kept trial's camera through that trial's own camera), against the pot in the video (its mask
   outline, dashed). Below: the system's score for the trials that pass the start rule, and the ruled-out trials grouped
   by reason. The switch can instead draw the kept trial's simulated hands and pot over the video, or nothing.
   One real HOT3D test clip (static/hero, written by export_hero.py). Needs three.js r128 and p2d3d.js. */
(function () {
  "use strict";
  var pair = document.getElementById("pair3d");
  var canvas = document.getElementById("heroGL");
  var video = document.getElementById("heroVideo");
  if (!pair || !canvas) return;
  var P = window.P2D;
  if (!P) { pair.classList.add("no-gl"); return; }
  var T = P.T;
  var renderer;
  try { renderer = P.renderer(canvas); } catch (e) { pair.classList.add("no-gl"); return; }

  var ovCanvas = document.getElementById("heroOverlay");
  var trCanvas = document.getElementById("heroTrials");
  var segBtns = Array.prototype.slice.call(document.querySelectorAll(".ov-seg button"));
  var scoreBox = document.getElementById("trialScore");
  var info = scoreBox ? scoreBox.querySelector(".ts-info") : null;
  var playBtn = document.getElementById("heroPlay");
  var track = document.getElementById("scrubTrack");
  var mark = document.getElementById("scrubMark");
  var fill = track ? track.querySelector(".scrub-fill") : null;
  var head = track ? track.querySelector(".scrub-head") : null;
  var RATE = 0.85;

  var scene = new T.Scene(), cam = new T.PerspectiveCamera(24, 1, 0.01, 30), root = new T.Group();
  root.rotation.x = -Math.PI / 2;
  scene.add(root);
  var L = P.lights(scene);
  var D = null, mat = {}, o = {};

  /* ---------------------------------------------------------------- materials (theme aware) */
  function applyTheme() {
    if (!mat.hand) return;
    var p = P.pal(), dark = P.isDark();
    mat.hand.color = P.lin(p.hand);
    mat.kept.color = P.lin(p.keptObj);
    mat.tube.color = P.lin(p.kept);
    if (o.slab) { o.slab.material.color = P.lin(dark ? 0x1c2538 : 0xe3e8f0); o.slab.material.opacity = 1; }
    mat.shadow.opacity = dark ? 0.45 : 0.16;
    L.hemi.intensity = dark ? 0.56 : 0.64;
  }
  P.onTheme(applyTheme);

  P.load().then(build).catch(function (e) { console.error(e); pair.classList.add("no-gl"); });

  var rig = { az0: 0, el0: 0.5, userAz: 0, userEl: 0, target: new T.Vector3(), radius: 0.4 };
  function build(data) {
    D = data;
    mat.hand = P.clay(0xd2bfae);
    mat.kept = P.clay(0x2d5fbf, { roughness: 0.4 });
    mat.tube = new T.MeshBasicMaterial({ color: P.lin(0x1f4fa2) });
    mat.shadow = new T.ShadowMaterial({ opacity: 0.16 });
    o.hand = [P.handMesh(D, 0, mat.hand), P.handMesh(D, 1, mat.hand)];
    o.obj = new T.Mesh(P.objGeom(D, "hero"), mat.kept);
    o.obj.castShadow = true; o.obj.receiveShadow = true;
    o.tube = P.pathTube(D, "obj", 0, 0.0024, mat.tube);
    root.add(o.hand[0], o.hand[1], o.obj, o.tube);

    var S = P.actionSphere(D);
    var ext = Math.max(S.box.max.x - S.box.min.x, S.box.max.y - S.box.min.y, 0.3);
    /* the table: a soft disc that fades out, so it never ends in a hard edge at the panel border */
    o.slab = P.deskDisc(ext * 0.75);
    o.slab.position.x = S.center.x; o.slab.position.y = S.center.y;
    root.add(o.slab);
    root.add(P.shadowGround(mat.shadow));
    rig.target = S.center; rig.radius = S.radius;
    var ca = P.camAzimuth(D, S.center);
    /* start close to the recording camera's side, turned a little so the depth reads */
    rig.az0 = ca.az + 0.6; rig.el0 = Math.max(0.5, Math.min(0.9, ca.el * 0.85));

    /* when the pot leaves the table in the kept rollout (first frame 5 mm above its resting height) */
    var z0 = D.obj[2], lift = -1;
    for (var f = 0; f < D.n; f++) if (D.obj[f * 7 + 2] > z0 + 0.005) { lift = f; break; }
    if (mark && lift > 0) { mark.style.left = (lift / (D.n - 1) * 100) + "%"; mark.hidden = false; }

    crop = computeCrop();
    buildScores();
    setMode(mode);
    applyTheme();
    layout();
    pair.classList.add("is-ready");
    if (video) { video.playbackRate = RATE; var pr = video.play(); if (pr && pr.catch) pr.catch(function () {}); }
    kick();
  }

  /* ---------------------------------------------------------------- overlay on the video (built on first use) */
  var ov = null, ovOn = false;
  function buildOverlay() {
    var r;
    try { r = P.renderer(ovCanvas); } catch (e) { return null; }
    r.shadowMap.enabled = false;
    var sc = new T.Scene(), rt = new T.Group();
    rt.rotation.x = -Math.PI / 2; sc.add(rt);
    var lt = P.lights(sc);
    var hm = P.clay(0xf4f1ec, { transparent: true, opacity: 0.6, depthWrite: true });
    var om = P.clay(0x3b74e0, { transparent: true, opacity: 0.78 });
    var hands = [new T.Mesh(o.hand[0].geometry, hm), new T.Mesh(o.hand[1].geometry, hm)];
    hands.forEach(function (m) { m.frustumCulled = false; });
    var obj = new T.Mesh(o.obj.geometry, om);
    rt.add(hands[0], hands[1], obj);
    var c = new T.PerspectiveCamera(P.vfov(D), 1, 0.01, 30);
    /* trials: one pot mesh per trial, placed by hand (matrixAutoUpdate off) */
    var ts = new T.Scene(), tl = P.lights(ts);
    var tm = {
      ghost: P.clay(0xf4f1ec, { transparent: true, opacity: 0.5, depthWrite: false }),
      ghostDim: P.clay(0xf4f1ec, { transparent: true, opacity: 0.16, depthWrite: false }),
      kept: P.clay(0x3b74e0, { transparent: true, opacity: 0.88 }),
      keptDim: P.clay(0x3b74e0, { transparent: true, opacity: 0.25, depthWrite: false }),
      hl: P.clay(0xffffff, { transparent: true, opacity: 0.92 }),
      bad: P.clay(0xf0343f, { transparent: true, opacity: 0.88 })
    };
    var meshes = [];
    for (var k = 0; k < D.nc; k++) {
      var m = new T.Mesh(o.obj.geometry, tm.ghost);
      m.matrixAutoUpdate = false; m.visible = false; m.frustumCulled = false;
      ts.add(m); meshes.push(m);
    }
    var tr = new T.Group(), dummy = new T.Object3D();
    tr.rotation.x = -Math.PI / 2; tr.add(dummy); tr.updateMatrixWorld(true);
    return { r: r, scene: sc, root: rt, L: lt, obj: obj, cam: c,
             ts: ts, tl: tl, tm: tm, meshes: meshes, tr: tr, dummy: dummy, kc: new T.PerspectiveCamera(P.vfov(D), 1, 0.01, 30) };
  }
  var mode = "trials";
  function setMode(m) {
    mode = m;
    segBtns.forEach(function (b) { b.setAttribute("aria-pressed", b.getAttribute("data-ov") === m ? "true" : "false"); });
    if (m !== "none" && !ov && D) ov = buildOverlay();
    ovOn = m !== "none" && !!ov;
    zoomed = !!D && m !== "none";
    applyZoom();
    pair.classList.toggle("show-ov", ovOn);
    pair.classList.toggle("show-trials", m === "trials");
    kick();
  }
  segBtns.forEach(function (b) { b.addEventListener("click", function () { setMode(b.getAttribute("data-ov")); }); });

  /* ---------------------------------------------------------------- the trials over the video */
  var hl = -1, crop = { x: 0, y: 0, s: 1 }, zoomed = false;
  function computeCrop() {
    var M = D.maskSize[1], U = [M, M, 0, 0];
    (D.outline || []).forEach(function (polys) {
      (polys || []).forEach(function (pl) {
        for (var q = 0; q < pl.length; q += 2) { U[0] = Math.min(U[0], pl[q]); U[1] = Math.min(U[1], pl[q + 1]); U[2] = Math.max(U[2], pl[q]); U[3] = Math.max(U[3], pl[q + 1]); }
      });
    });
    if (!(U[2] > U[0])) return { x: 0, y: 0, s: 1 };
    var cw = Math.min(M, Math.max(0.6 * M, 1.2 * Math.max(U[2] - U[0], U[3] - U[1])));
    return { x: Math.max(0, Math.min(M - cw, (U[0] + U[2]) / 2 - cw / 2)) / M, y: Math.max(0, Math.min(M - cw, (U[1] + U[3]) / 2 - cw / 2)) / M, s: cw / M };
  }
  function applyZoom() {
    var vb = video && video.parentNode;
    if (!vb) return;
    vb.style.setProperty("--zk", (1 / crop.s).toFixed(4));
    vb.style.setProperty("--zx", (-crop.x * 100).toFixed(3) + "%");
    vb.style.setProperty("--zy", (-crop.y * 100).toFixed(3) + "%");
    pair.classList.toggle("zoomed", zoomed);
  }
  function trialKind(k) { return k === D.chosen ? "kept" : (D.cinfo[k].allowed ? "ok" : "no"); }
  /* each trial's pot, as seen by the video camera: its pose relative to its own camera, put in front of the kept
     trial's camera (every trial is simulated in its own world, aligned to the same video) */
  function placeTrials(f) {
    var rc = ov.cam, T0 = ov.tm, any = hl >= 0;
    for (var k = 0; k < D.nc; k++) {
      var m = ov.meshes[k], kind = trialKind(k), show = kind !== "no" || k === hl;
      m.visible = show;
      if (!show) continue;
      P.setPose(ov.dummy, D.cobj, P.at(D, "cobj", k, f)); ov.dummy.updateMatrixWorld(true);
      P.camWorld(D, "ccam", k, f, ov.tr, ov.kc); ov.kc.updateMatrixWorld(true);
      m.matrix.multiplyMatrices(rc.matrixWorld, ov.kc.matrixWorldInverse).multiply(ov.dummy.matrixWorld);
      m.matrixWorldNeedsUpdate = true;
      if (k === hl) { m.material = kind === "no" ? T0.bad : kind === "kept" ? T0.kept : T0.hl; m.renderOrder = 3; }
      else if (kind === "kept") { m.material = any ? T0.keptDim : T0.kept; m.renderOrder = 2; }
      else { m.material = any ? T0.ghostDim : T0.ghost; m.renderOrder = 1; }
    }
  }
  /* the pot in the video at this frame: its mask outline, dashed, drawn above the meshes */
  function drawOutline(f) {
    if (!trCanvas) return;
    var d = Math.min(window.devicePixelRatio || 1, 2), w = trCanvas.clientWidth, h = trCanvas.clientHeight;
    if (!w || !h) return;
    var W = Math.round(w * d), H = Math.round(h * d);
    if (trCanvas.width !== W || trCanvas.height !== H) { trCanvas.width = W; trCanvas.height = H; }
    var ctx = trCanvas.getContext("2d");
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, W, H);
    var cs = zoomed ? crop.s : 1, ox = zoomed ? crop.x : 0, oy = zoomed ? crop.y : 0;
    var sx = W / D.maskSize[1] / cs, sy = H / D.maskSize[0] / cs, tx = -ox * W / cs, ty = -oy * H / cs;
    ctx.setLineDash([6 * d, 4 * d]); ctx.lineJoin = "round";
    (D.outline[f] || []).forEach(function (pl) {
      ctx.beginPath();
      for (var j = 0; j < pl.length; j += 2) { var X = pl[j] * sx + tx, Y = pl[j + 1] * sy + ty; if (j) ctx.lineTo(X, Y); else ctx.moveTo(X, Y); }
      ctx.closePath();
      ctx.strokeStyle = "rgba(10,14,24,.5)"; ctx.lineWidth = 3.6 * d; ctx.stroke();
      ctx.strokeStyle = "#ffffff"; ctx.lineWidth = 1.8 * d; ctx.stroke();
    });
    ctx.setLineDash([]);
  }

  /* ---------------------------------------------------------------- score per trial (the system's score and start rule) */
  var TAU = [-16, -8, 0, 8];
  function specText(k) {
    var ci = D.cinfo[k], held = ci.mode === "H", v = (k >> 3) & 1, t = TAU.indexOf(ci.tau);
    return (held ? "starts in the hand" : "starts on the table") + " · " +
      (held ? (v ? "grip turned 180°" : "grip fitted to the fingers") : (v ? "second most stable pose" : "most stable pose")) + " · " +
      (["grasp 0.5 s early", "grasp 0.3 s early", "grasp as estimated", "grasp 0.3 s late"][t < 0 ? 2 : t]) + " · " +
      (ci.open ? "fingers open at release" : "release as in the video");
  }
  function groups() {
    var G = { ok: [], push: [], hand: [] };
    D.cinfo.forEach(function (ci, k) { G[ci.allowed ? "ok" : (ci.mode === "H" ? "hand" : "push")].push(k); });
    G.ok.sort(function (a, b) { return D.cinfo[b].score - D.cinfo[a].score; });
    return G;
  }
  function defaultInfo() {
    var G = groups();
    return "On the video: the pot of each of the " + G.ok.length + " trials that pass the start rule. In the video the pot " +
      "rests on the table until the hand reaches it, so the " + G.hand.length + " trials that start with it in the hand and the " +
      G.push.length + " that push it early are ruled out before scoring. Point at a bar or a box to see that trial's pot.";
  }
  function setInfo(k) {
    if (!info) return;
    if (k < 0) { info.textContent = defaultInfo(); return; }
    var ci = D.cinfo[k], kind = trialKind(k);
    info.innerHTML = "<b>Trial " + (k + 1) + " of " + D.nc + "</b> · " + specText(k) +
      (kind === "no" ? " · <b>ruled out</b>: " + ci.why + ", so its score is not used"
        : " · score " + ci.score.toFixed(2) + (kind === "kept" ? " · <b>kept</b>: the best score among the trials that pass the start rule" : ""));
  }
  function buildScores() {
    if (!scoreBox) return;
    var G = groups(), all = [];
    var grid = scoreBox.querySelector(".ts-groups");
    if (grid) grid.style.gridTemplateColumns = G.ok.length + "fr " + G.push.length + "fr " + G.hand.length + "fr";
    var lo = 0, hi = 0;
    G.ok.forEach(function (k) { lo = Math.min(lo, D.cinfo[k].score); hi = Math.max(hi, D.cinfo[k].score); });
    var R = Math.max(1e-6, hi - lo), z = -lo / R;
    function hover(k) { hl = k; all.forEach(function (e) { e.classList.toggle("hl", e._k === k); }); setInfo(k); if (mode !== "trials") setMode("trials"); kick(); }
    ["ok", "push", "hand"].forEach(function (g) {
      var box = scoreBox.querySelector('.ts-g[data-g="' + g + '"] .ts-bars');
      if (!box) return;
      box.style.gridTemplateColumns = "repeat(" + Math.max(1, G[g].length) + ", minmax(0, 1fr))";
      if (g === "ok") { var zero = document.createElement("span"); zero.className = "ts-zero"; zero.style.bottom = (z * 100) + "%"; box.appendChild(zero); }
      G[g].forEach(function (k) {
        var ci = D.cinfo[k], kind = trialKind(k), e = document.createElement("i");
        e._k = k;
        e.setAttribute("role", "listitem");
        if (g === "ok") {
          e.className = kind === "kept" ? "kept" : "";
          if (ci.score < 0) e.classList.add("neg");
          e.style.setProperty("--z", z.toFixed(4));
          e.style.setProperty("--h", (Math.abs(ci.score) / R).toFixed(4));
          e.setAttribute("aria-label", "Trial " + (k + 1) + ", score " + ci.score.toFixed(2) + (kind === "kept" ? ", kept" : ""));
        } else {
          e.className = "no";
          e.setAttribute("aria-label", "Trial " + (k + 1) + ", ruled out: " + ci.why);
        }
        e.addEventListener("pointerenter", function () { hover(k); });
        e.addEventListener("click", function () { hover(k); });
        box.appendChild(e); all.push(e);
      });
    });
    var wrap = scoreBox.querySelector(".ts-groups");
    if (wrap) wrap.addEventListener("pointerleave", function () { hl = -1; all.forEach(function (e) { e.classList.remove("hl"); }); setInfo(-1); kick(); });
    setInfo(-1);
  }

  /* ---------------------------------------------------------------- layout */
  function layout() {
    var w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    cam.aspect = w / h; cam.updateProjectionMatrix();
    if (ov && ovCanvas) ov.r.setSize(ovCanvas.clientWidth || 1, ovCanvas.clientHeight || 1, false);
  }
  if ("ResizeObserver" in window) new ResizeObserver(function () { layout(); kick(); }).observe(pair);
  else window.addEventListener("resize", layout);

  /* ---------------------------------------------------------------- time: the video drives both views */
  var clock0 = performance.now();
  function frameNow() {
    if (video && video.readyState >= 2 && video.duration) return Math.min(D.n - 1, Math.floor(video.currentTime / video.duration * D.n));
    return Math.floor(((performance.now() - clock0) / 1000 * D.fps * RATE) % D.n);
  }
  var userPaused = false;
  function setPlayUI() {
    if (!playBtn) return;
    var paused = !video || video.paused;
    playBtn.classList.toggle("is-paused", paused);
    playBtn.setAttribute("aria-label", paused ? "Play" : "Pause");
  }
  if (playBtn) playBtn.addEventListener("click", function () {
    if (!video) return;
    if (video.paused) { userPaused = false; video.playbackRate = RATE; var p = video.play(); if (p && p.catch) p.catch(function () {}); }
    else { userPaused = true; video.pause(); }
    kick();
  });
  if (video) ["play", "pause"].forEach(function (ev) { video.addEventListener(ev, function () { setPlayUI(); kick(); }); });

  /* scrubbing */
  var scrubbing = false, wasPlaying = false;
  function seekFrac(e) {
    var r = track.getBoundingClientRect(), u = Math.max(0, Math.min(1, (e.clientX - r.left) / r.width));
    if (video && video.duration) { try { video.currentTime = Math.min(video.duration - 0.01, u * video.duration); } catch (x) {} }
    kick();
  }
  if (track) {
    track.addEventListener("pointerdown", function (e) {
      scrubbing = true; wasPlaying = video && !video.paused; if (video) video.pause();
      track.setPointerCapture(e.pointerId); seekFrac(e);
    });
    track.addEventListener("pointermove", function (e) { if (scrubbing) seekFrac(e); });
    var end = function () {
      if (!scrubbing) return;
      scrubbing = false;
      if (wasPlaying && video) { var p = video.play(); if (p && p.catch) p.catch(function () {}); }
    };
    track.addEventListener("pointerup", end); track.addEventListener("pointercancel", end);
    track.addEventListener("keydown", function (e) {
      if (!video || !video.duration || !D) return;
      var step = e.key === "ArrowRight" ? 5 : e.key === "ArrowLeft" ? -5 : 0;
      if (!step) return;
      e.preventDefault(); video.pause(); userPaused = true;
      video.currentTime = Math.max(0, Math.min(video.duration - 0.01, video.currentTime + step / D.fps));
      kick();
    });
  }

  /* ---------------------------------------------------------------- orbit */
  var dragging = false, px = 0, py = 0, lastUser = -1e9;
  canvas.addEventListener("pointerdown", function (e) {
    dragging = true; px = e.clientX; py = e.clientY; lastUser = performance.now();
    canvas.setPointerCapture(e.pointerId); pair.classList.add("is-dragging", "touched");
  });
  canvas.addEventListener("pointermove", function (e) {
    if (!dragging) return;
    rig.userAz -= (e.clientX - px) * 0.0065;
    rig.userEl = Math.max(-0.3, Math.min(0.75, rig.userEl + (e.clientY - py) * 0.004));
    px = e.clientX; py = e.clientY; lastUser = performance.now();
  });
  function endDrag() { dragging = false; pair.classList.remove("is-dragging"); }
  canvas.addEventListener("pointerup", endDrag);
  canvas.addEventListener("pointercancel", endDrag);

  /* ---------------------------------------------------------------- draw */
  function render() {
    var f = frameNow();
    for (var s = 0; s < 2; s++) P.setHand(o.hand[s], D, "hands", f, s);
    P.setPose(o.obj, D.obj, f * 7);
    P.revealTube(o.tube, (f + 1) / D.n);

    var nowMs = performance.now(), idle = nowMs - lastUser > 4000;
    var sway = (P.reduced || !idle) ? 0 : 0.32 * Math.sin(nowMs / 1000 * 0.22);
    if (idle && !P.reduced) { rig.userAz *= 0.985; rig.userEl *= 0.985; }
    var az = rig.az0 + rig.userAz + sway, el = Math.max(0.08, Math.min(1.3, rig.el0 + rig.userEl));
    var half = Math.min(12, Math.atan(Math.tan(12 * Math.PI / 180) * cam.aspect) * 180 / Math.PI);
    var dist = rig.radius / Math.sin(half * Math.PI / 180) * 0.92, t = rig.target;
    var eye = new T.Vector3(t.x + dist * Math.cos(el) * Math.cos(az), t.y + dist * Math.cos(el) * Math.sin(az), t.z + dist * Math.sin(el));
    root.updateMatrixWorld(true);
    var eW = eye.applyMatrix4(root.matrixWorld), tW = t.clone().applyMatrix4(root.matrixWorld);
    cam.position.copy(eW); cam.up.set(0, 1, 0); cam.lookAt(tW);
    L.aim(tW, eW);
    renderer.setClearColor(0x000000, 0);
    renderer.render(scene, cam);

    if (mode === "trials") drawOutline(f);
    if (ov && ovOn) {
      P.setPose(ov.obj, D.obj, f * 7);
      ov.root.updateMatrixWorld(true);
      P.camWorld(D, "cam", 0, f, ov.root, ov.cam);
      ov.cam.updateMatrixWorld(true);
      if (mode === "trials") placeTrials(f);
      ov.cam.aspect = 1;
      var ow = ovCanvas.clientWidth || 1, oh = ovCanvas.clientHeight || 1;
      if (zoomed) { var full = ow / crop.s; ov.cam.setViewOffset(full, full, crop.x * full, crop.y * full, ow, oh); }
      else ov.cam.clearViewOffset();
      ov.cam.updateProjectionMatrix();
      ov.L.aim(ov.obj.getWorldPosition(new T.Vector3()), ov.cam.position.clone());
      if (mode === "trials") ov.tl.aim(ov.obj.getWorldPosition(new T.Vector3()), ov.cam.position.clone());
      var w = ovCanvas.clientWidth, h = ovCanvas.clientHeight, sz = ov.r.getSize(new T.Vector2());
      if (sz.x !== w || sz.y !== h) ov.r.setSize(w, h, false);
      ov.r.setClearColor(0x000000, 0);
      ov.r.render(mode === "trials" ? ov.ts : ov.scene, ov.cam);
    }

    var u = f / (D.n - 1);
    if (fill) fill.style.width = (u * 100) + "%";
    if (head) head.style.left = (u * 100) + "%";
    if (track) track.setAttribute("aria-valuenow", String(Math.round(u * 100)));
  }

  var visible = true, running = false;
  function kick() { if (!running && D && visible) { running = true; requestAnimationFrame(loop); } }
  if ("IntersectionObserver" in window) {
    new IntersectionObserver(function (es) {
      visible = es[0].isIntersecting;
      if (video) {
        if (!visible) video.pause();
        else if (!userPaused) { video.playbackRate = RATE; var p = video.play(); if (p && p.catch) p.catch(function () {}); }
      }
      kick();
    }, { threshold: 0.05 }).observe(pair);
  }
  document.addEventListener("visibilitychange", function () { if (document.hidden && video) video.pause(); });

  function loop() {
    if (!D || !visible) { running = false; return; }
    render();
    requestAnimationFrame(loop);
  }
})();
