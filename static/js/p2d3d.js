/* Shared clay-3D toolkit for the hero story and the method cards (three.js r128, no build step).
   Loads one real clip once: static/hero/hero.{json,bin} (the kept physics rollout, full-res hands) and
   static/hero/cands.{json,bin} (every candidate: proposal, rollout, camera, agreement with the video, low-poly hands,
   the video estimate of the hands, the video's object-mask outline). MuJoCo world, z up, metres, desk top at z = 0. */
window.P2D = (function () {
  "use strict";
  var T = window.THREE;
  if (!T) return null;
  var root = document.documentElement;

  function arr(buf, L) {
    var n = L.shape.reduce(function (a, b) { return a * b; }, 1);
    var C = { int16: Int16Array, uint8: Uint8Array, uint16: Uint16Array, uint32: Uint32Array, float32: Float32Array }[L.dtype];
    return new C(buf, L.offset, n);
  }
  function get(url, kind) {
    return fetch(url).then(function (r) { if (!r.ok) throw new Error(url + " " + r.status); return r[kind](); });
  }

  var loading = null;
  function load() {
    if (loading) return loading;
    var V = "?v=920008s";                    /* bump when static/hero changes, so cached copies are not reused */
    loading = Promise.all([get("static/hero/hero.json" + V, "json"), get("static/hero/hero.bin" + V, "arrayBuffer"),
                           get("static/hero/cands.json" + V, "json"), get("static/hero/cands.bin" + V, "arrayBuffer")])
      .then(function (r) {
        var J = r[0], B = r[1], C = r[2], CB = r[3], L = J.layout, M = C.layout;
        return {
          J: J, C: C, n: J.n, fps: J.fps, unit: J.unit, K: J.K, image: J.image, chosen: J.chosen, nc: J.n_cand,
          hands: arr(B, L.hands), faces: [arr(B, L.faces_l), arr(B, L.faces_r)], obj: arr(B, L.obj), cam: arr(B, L.cam),
          mesh: { v: arr(B, L.mesh_v), f: arr(B, L.mesh_f) }, ghost: { v: arr(B, L.ghost_v), f: arr(B, L.ghost_f) },
          cobj: arr(CB, M.obj), cprop: arr(CB, M.prop), ccam: arr(CB, M.cam), cF: arr(CB, M.F),
          low: [{ v: arr(CB, M.hl), f: arr(CB, M.hl_f), nv: M.hl.shape[2] }, { v: arr(CB, M.hr), f: arr(CB, M.hr_f), nv: M.hr.shape[2] }],
          kf: C.keyframes, est: arr(CB, M.est), estValid: arr(CB, M.est_valid), ef: C.est_frames,
          cinfo: C.candidates, outline: C.mask_outline, maskSize: C.mask_size, rule: C.rule, object: J.object,
          /* the real image inside the square view (a non-square video is placed on a square around the principal point) */
          valid: C.valid || [0, 0, C.mask_size[1], C.mask_size[0]]
        };
      });
    return loading;
  }

  function lin(hex) { return new T.Color(hex).convertSRGBToLinear(); }
  function isDark() {
    var t = root.getAttribute("data-theme");
    if (t) return t === "dark";
    return !!(window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches);
  }
  function onTheme(fn) {
    new MutationObserver(fn).observe(root, { attributes: true, attributeFilter: ["data-theme"] });
    if (window.matchMedia) {
      var mq = window.matchMedia("(prefers-color-scheme: dark)");
      if (mq.addEventListener) mq.addEventListener("change", fn);
    }
  }

  /* Bilkent palette: blue = kept / ours, red = rejected */
  var PAL = {
    light: { hand: 0xd2bfae, est: 0xb9c9e4, obj: 0xd9d2c7, kept: 0x1f4fa2, keptObj: 0x2d5fbf, bad: 0xd7192a,
             path: 0x9aa3b2, ghost: 0x8a94a8, desk: 0xe8ebf2, shadow: 0.17, frustum: 0x8a94a8 },
    dark:  { hand: 0xd8c6b5, est: 0x9fb5dc, obj: 0xcfc8bd, kept: 0x7ea7ff, keptObj: 0x5b8cf0, bad: 0xff6b72,
             path: 0x8b98b8, ghost: 0x8e9ab2, desk: 0x182036, shadow: 0.5, frustum: 0x6f7a94 }
  };
  function pal() { return PAL[isDark() ? "dark" : "light"]; }

  function lights(scene) {
    var hemi = new T.HemisphereLight(0xffffff, 0xc9cdd6, 0.62);
    var key = new T.DirectionalLight(0xffffff, 0.95);
    key.castShadow = true;
    key.shadow.mapSize.set(1536, 1536);
    key.shadow.radius = 5;
    key.shadow.bias = -0.0005;
    var sc = key.shadow.camera;
    sc.left = -0.6; sc.right = 0.6; sc.top = 0.6; sc.bottom = -0.6; sc.near = 0.05; sc.far = 4;
    var rim = new T.DirectionalLight(0xf1f4ff, 0.36);
    scene.add(hemi, key, key.target, rim);
    return { hemi: hemi, key: key, rim: rim, aim: function (target, eye) {
      key.position.copy(target).add(new T.Vector3(0.5, 1.6, 0.35));
      key.target.position.copy(target);
      rim.position.copy(target).sub(eye.clone().sub(target)).add(new T.Vector3(0, 0.6, 0));
    } };
  }

  function clay(color, extra) {
    var o = { color: lin(color), roughness: 0.52, metalness: 0.02 };
    for (var k in extra || {}) o[k] = extra[k];
    return new T.MeshStandardMaterial(o);
  }

  /* hands: full MANO (778 vertices) from hands / est, or the low-poly candidate hands (keyframes, interpolated) */
  function handMesh(D, side, mat) {
    var g = new T.BufferGeometry();
    g.setAttribute("position", new T.BufferAttribute(new Float32Array(778 * 3), 3));
    g.setIndex(new T.BufferAttribute(D.faces[side], 1));
    var m = new T.Mesh(g, mat);
    m.castShadow = true; m.receiveShadow = true; m.frustumCulled = false;
    return m;
  }
  function setHand(m, D, src, f, side) {
    var a = m.geometry.attributes.position.array, u = D.unit, o = (f * 2 + side) * 778 * 3, S = D[src];
    for (var i = 0; i < 778 * 3; i++) a[i] = S[o + i] * u;
    m.geometry.attributes.position.needsUpdate = true;
    m.geometry.computeVertexNormals();
  }
  function setEstHand(m, D, fr, side) {           /* fr: frame index into the clip; nearest estimate keyframe */
    var k = Math.min(D.ef.length - 1, Math.round(fr / (D.ef[1] - D.ef[0])));
    var ok = D.estValid[k * 2 + side];
    m.visible = !!ok;
    if (ok) setHand(m, D, "est", k, side);
  }
  function lowHandMesh(D, side, mat) {
    var L = D.low[side], g = new T.BufferGeometry();
    g.setAttribute("position", new T.BufferAttribute(new Float32Array(L.nv * 3), 3));
    g.setIndex(new T.BufferAttribute(L.f, 1));
    var m = new T.Mesh(g, mat);
    m.castShadow = true; m.frustumCulled = false;
    return m;
  }
  function setLowHand(m, D, c, fr, side) {
    var L = D.low[side], kf = D.kf, nk = kf.length, k = 0;
    while (k < nk - 2 && kf[k + 1] <= fr) k++;
    var t = Math.max(0, Math.min(1, (fr - kf[k]) / (kf[k + 1] - kf[k])));
    var a = m.geometry.attributes.position.array, u = D.unit, nv = L.nv;
    var o0 = ((c * nk + k) * nv) * 3, o1 = ((c * nk + k + 1) * nv) * 3;
    for (var i = 0; i < nv * 3; i++) a[i] = (L.v[o0 + i] * (1 - t) + L.v[o1 + i] * t) * u;
    m.geometry.attributes.position.needsUpdate = true;
    m.geometry.computeVertexNormals();
  }

  function meshGeom(M) {
    var g = new T.BufferGeometry();
    g.setAttribute("position", new T.BufferAttribute(M.v, 3));
    g.setIndex(new T.BufferAttribute(M.f, 1));
    g.computeVertexNormals();
    return g;
  }
  var geomCache = {};
  function objGeom(D, lod) {
    if (!geomCache[lod]) geomCache[lod] = meshGeom(lod === "ghost" ? D.ghost : D.mesh);
    return geomCache[lod];
  }
  function setPose(o, A, b) {
    o.position.set(A[b], A[b + 1], A[b + 2]);
    o.quaternion.set(A[b + 3], A[b + 4], A[b + 5], A[b + 6]);
  }
  /* pose arrays: obj (n,7) for the kept rollout; cobj / cprop / ccam (nc,n,7) per candidate */
  function at(D, key, c, f) { return key === "obj" || key === "cam" ? f * 7 : (c * D.n + f) * 7; }

  function pathPoints(D, key, c, every) {
    var pts = [], A = D[key];
    for (var f = 0; f < D.n; f += every || 1) { var b = at(D, key, c, f); pts.push(new T.Vector3(A[b], A[b + 1], A[b + 2])); }
    return pts;
  }
  function pathLine(D, key, c, mat) {
    var P = pathPoints(D, key, c, 1), a = new Float32Array(P.length * 3);
    P.forEach(function (p, i) { a[i * 3] = p.x; a[i * 3 + 1] = p.y; a[i * 3 + 2] = p.z; });
    var g = new T.BufferGeometry();
    g.setAttribute("position", new T.BufferAttribute(a, 3));
    return new T.Line(g, mat);
  }
  function pathTube(D, key, c, radius, mat) {
    var tube = new T.TubeGeometry(new T.CatmullRomCurve3(pathPoints(D, key, c, 1)), D.n * 2, radius, 8, false);
    var m = new T.Mesh(tube, mat);
    m.userData.count = tube.index.count;
    return m;
  }
  function revealTube(m, frac) {
    var c = m.userData.count;
    m.geometry.setDrawRange(0, Math.max(6, Math.floor((c / 6) * Math.max(0, Math.min(1, frac))) * 6));
  }

  /* camera pose (OpenCV: x right, y down, z forward) in the root frame -> three.js camera in world */
  var flipX = new T.Quaternion().setFromAxisAngle(new T.Vector3(1, 0, 0), Math.PI);
  function camWorld(D, key, c, f, rootObj, out) {
    var A = D[key], b = at(D, key, c, f);
    var p = new T.Vector3(A[b], A[b + 1], A[b + 2]).applyMatrix4(rootObj.matrixWorld);
    var q = new T.Quaternion(A[b + 3], A[b + 4], A[b + 5], A[b + 6]);
    var rq = new T.Quaternion(); rootObj.getWorldQuaternion(rq);
    out.position.copy(p);
    out.quaternion.copy(rq).multiply(q).multiply(flipX);
    return out;
  }
  /* a square crop window {x, y, s} (pixels of the square view) moved inside the real image where it fits */
  function clampCrop(D, x, y, s) {
    var v = D.valid, w = v[2] - v[0], h = v[3] - v[1];
    if (s <= w) x = Math.max(v[0], Math.min(v[2] - s, x));
    if (s <= h) y = Math.max(v[1], Math.min(v[3] - s, y));
    return { x: x, y: y, s: s };
  }
  function vfov(D) { return 2 * Math.atan(D.image[1] / 2 / D.K[1][1]) * 180 / Math.PI; }

  function shadowGround(mat) {
    var g = new T.Mesh(new T.PlaneGeometry(4, 4), mat);
    g.receiveShadow = true;
    return g;
  }
  var discTex = null;
  function deskDisc(radius) {
    if (!discTex) {
      var c = document.createElement("canvas"); c.width = c.height = 256;
      var x = c.getContext("2d"), gr = x.createRadialGradient(128, 128, 0, 128, 128, 128);
      gr.addColorStop(0, "rgba(255,255,255,1)"); gr.addColorStop(0.6, "rgba(255,255,255,.6)"); gr.addColorStop(1, "rgba(255,255,255,0)");
      x.fillStyle = gr; x.fillRect(0, 0, 256, 256);
      discTex = new T.CanvasTexture(c);
    }
    var m = new T.Mesh(new T.CircleGeometry(radius, 64), new T.MeshBasicMaterial({ map: discTex, transparent: true, depthWrite: false }));
    m.position.z = -0.0008;
    m.renderOrder = -1;
    return m;
  }

  /* bounding sphere of the action (root frame): kept object path + both hands, sampled */
  function actionSphere(D, extra) {
    /* the object path and the hand vertices near it: a hand the retargeter parks away from the scene (one-handed clips)
       is left out, so it does not shrink the view */
    var P = [], v;
    for (var f = 0; f < D.n; f += 3) {
      var op = new T.Vector3(D.obj[f * 7], D.obj[f * 7 + 1], D.obj[f * 7 + 2]);
      P.push(op);
      for (var s = 0; s < 2; s++) for (var j = 0; j < 778; j += 61) {
        var o = ((f * 2 + s) * 778 + j) * 3;
        var hp = new T.Vector3(D.hands[o] * D.unit, D.hands[o + 1] * D.unit, D.hands[o + 2] * D.unit);
        if (hp.distanceTo(op) < 0.35) P.push(hp);
      }
    }
    (extra || []).forEach(function (p) { P.push(p); });
    var box = new T.Box3().setFromPoints(P), c = box.getCenter(new T.Vector3()), R = 0;
    P.forEach(function (p) { R = Math.max(R, p.distanceTo(c)); });
    return { center: c, radius: R, box: box };
  }
  function camAzimuth(D, c) {                     /* direction of the recording camera seen from the action */
    var m = new T.Vector3(), k = 0;
    for (var f = 0; f < D.n; f += 10) { m.add(new T.Vector3(D.cam[f * 7], D.cam[f * 7 + 1], D.cam[f * 7 + 2])); k++; }
    m.multiplyScalar(1 / k).sub(c);
    return { az: Math.atan2(m.y, m.x), el: Math.atan2(m.z, Math.hypot(m.x, m.y)) };
  }

  function renderer(canvas, opts) {
    var r = new T.WebGLRenderer(Object.assign({ canvas: canvas, antialias: true, alpha: true, powerPreference: "high-performance" }, opts || {}));
    r.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    r.outputEncoding = T.sRGBEncoding;
    r.shadowMap.enabled = true;
    r.shadowMap.type = T.PCFSoftShadowMap;
    return r;
  }

  return {
    T: T, load: load, lin: lin, isDark: isDark, onTheme: onTheme, pal: pal, lights: lights, clay: clay,
    handMesh: handMesh, setHand: setHand, setEstHand: setEstHand, lowHandMesh: lowHandMesh, setLowHand: setLowHand,
    objGeom: objGeom, setPose: setPose, at: at, pathPoints: pathPoints, pathLine: pathLine, pathTube: pathTube,
    revealTube: revealTube, camWorld: camWorld, vfov: vfov, clampCrop: clampCrop, shadowGround: shadowGround, deskDisc: deskDisc,
    actionSphere: actionSphere, camAzimuth: camAzimuth, renderer: renderer,
    reduced: !!(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches)
  };
})();
