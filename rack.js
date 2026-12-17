/* Rack de servidores en 3D para la sección "Lo que hago".
   Carga three.js solo al acercarse a la sección. Sin WebGL o con
   movimiento reducido, la sección queda como una lista normal. */
(function () {
  "use strict";
  var sec = document.getElementById("stack");
  var ghost = document.querySelector(".ghost");
  var reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (!sec) return;
  var cv = sec.querySelector(".rack-gl");
  var items = Array.prototype.slice.call(sec.querySelectorAll(".rack-layers li"));
  var clamp = function (v, a, b) { return Math.min(b, Math.max(a, v)); };
  var ease = function (t) { return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; };

  /* Texto gigante de la portada: se desliza con el scroll */
  if (ghost && !reduce) {
    var gTick = false;
    window.addEventListener("scroll", function () {
      if (gTick) return; gTick = true;
      requestAnimationFrame(function () {
        gTick = false;
        if (window.scrollY < window.innerHeight * 1.5) ghost.style.transform = "translate3d(" + (-window.scrollY * 0.35) + "px,0,0)";
      });
    }, { passive: true });
  }

  if (reduce || !cv) return;
  var probe = document.createElement("canvas");
  if (!(probe.getContext("webgl2") || probe.getContext("webgl"))) return;

  var started = false;
  var io = new IntersectionObserver(function (es) {
    if (!es[0].isIntersecting || started) return;
    started = true; io.disconnect();
    var s = document.createElement("script");
    s.src = "vendor/three.min.js";
    s.onload = init;
    document.head.appendChild(s);
  }, { rootMargin: "100% 0px" });
  io.observe(sec);

  function init() {
    var T = window.THREE; if (!T) return;
    var renderer;
    try { renderer = new T.WebGLRenderer({ canvas: cv, antialias: true, alpha: true }); } catch (e) { return; }
    sec.classList.add("rack-on");
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.outputEncoding = T.sRGBEncoding;
    var scene = new T.Scene();
    var cam = new T.PerspectiveCamera(30, 1, 0.1, 100);
    var hemi = new T.HemisphereLight(0xbcd2ff, 0x0a0f20, 0.6); scene.add(hemi);
    var key = new T.DirectionalLight(0xffffff, 1.5); key.position.set(-4, 6, 6); scene.add(key);
    var rim = new T.PointLight(0x4c8dff, 3.2, 20); rim.position.set(4, 1, -3); scene.add(rim);

    var rack = new T.Group(); scene.add(rack);
    var metal = new T.MeshStandardMaterial({ metalness: 0.75, roughness: 0.38 });
    var dark = new T.MeshStandardMaterial({ metalness: 0.6, roughness: 0.5 });
    var face = new T.MeshStandardMaterial({ metalness: 0.85, roughness: 0.28 });
    var vent = new T.MeshStandardMaterial({ color: 0x070a12, metalness: 0.2, roughness: 0.9 });
    function box(w, h, d, m) { return new T.Mesh(new T.BoxGeometry(w, h, d), m); }
    function paint() {
      var light = document.documentElement.getAttribute("data-theme") === "light";
      metal.color.set(light ? 0x8a94a8 : 0x1b2233);
      dark.color.set(light ? 0x4a5468 : 0x0c111c);
      face.color.set(light ? 0x9aa6bd : 0x2a3449);
      hemi.intensity = light ? 0.9 : 0.6;
    }
    paint();
    new MutationObserver(paint).observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });

    var H = 4.2, W = 2.5, D = 2;
    [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(function (c) { var p = box(0.1, H, 0.1, metal); p.position.set(c[0] * W / 2, 0, c[1] * D / 2); rack.add(p); });
    [-1, 1].forEach(function (sy) { var t = box(W + 0.1, 0.1, D + 0.1, metal); t.position.y = sy * H / 2; rack.add(t); });

    var cols = [0x38f2a8, 0x4c8dff, 0x38f2a8, 0xffb020, 0x4c8dff, 0x38f2a8];
    var blades = [], leds = [], n = 6, bh = 0.5, gap = 0.1;
    for (var i = 0; i < n; i++) {
      var g = new T.Group();
      g.add(box(2.2, bh, 1.8, dark));
      var f = box(2.24, bh - 0.04, 0.06, face); f.position.z = 0.92; g.add(f);
      for (var v = 0; v < 9; v++) { var sl = box(0.05, bh * 0.55, 0.02, vent); sl.position.set(-0.25 + v * 0.1, 0, 0.96); g.add(sl); }
      for (var l = 0; l < 4; l++) {
        var m = new T.MeshBasicMaterial({ color: cols[(i + l) % cols.length] });
        var led = box(0.07, 0.05, 0.02, m); led.position.set(-0.9 + l * 0.14, 0.08, 0.96); g.add(led);
        leds.push({ m: m, base: m.color.clone(), ph: Math.random() * 6.28, sp: 1 + Math.random() * 3 });
      }
      for (var p2 = 0; p2 < 4; p2++) { var port = box(0.12, 0.08, 0.02, vent); port.position.set(0.45 + p2 * 0.17, -0.08, 0.96); g.add(port); }
      var hd = box(0.06, bh * 0.7, 0.08, metal); hd.position.set(1.02, 0, 0.98); g.add(hd);
      var y0 = (n - 1) / 2 * (bh + gap) - i * (bh + gap);
      g.position.y = y0; g.userData = { y0: y0, f: 0 };
      rack.add(g); blades.push(g);
    }

    var mouse = { x: 0, tx: 0 };
    window.addEventListener("pointermove", function (e) { mouse.tx = e.clientX / window.innerWidth - 0.5; }, { passive: true });

    function size() {
      var w = cv.clientWidth, h = cv.clientHeight;
      if (!w || !h) return;
      renderer.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix();
    }
    window.addEventListener("resize", size);
    size();

    var visible = true;
    new IntersectionObserver(function (es) { visible = es[0].isIntersecting; }).observe(sec);

    var lastW = 0, lastH = 0;
    function frame(time) {
      requestAnimationFrame(frame);
      if (!visible) return;
      if (cv.clientWidth !== lastW || cv.clientHeight !== lastH) { lastW = cv.clientWidth; lastH = cv.clientHeight; size(); }
      var r = sec.getBoundingClientRect();
      var p = clamp(-r.top / (r.height - window.innerHeight), 0, 1);
      var stage = clamp(Math.floor(p / 0.15), 0, items.length - 1);
      for (var k = 0; k < items.length; k++) items[k].classList.toggle("on", k === stage);
      mouse.x += (mouse.tx - mouse.x) * 0.06;
      var e = ease(clamp(p / 0.4, 0, 1)) * (1 - ease(clamp((p - 0.88) / 0.12, 0, 1)));
      rack.rotation.y = -0.55 + p * Math.PI * 1.1 + mouse.x * 0.5 + Math.sin(time / 1600) * 0.06;
      rack.rotation.x = 0.12;
      blades.forEach(function (b, i) {
        var side = i % 2 ? 1 : -1;
        b.userData.f += ((i === stage ? 1 : 0) - b.userData.f) * 0.12;
        b.position.y = b.userData.y0 * (1 + e * 0.38);
        b.position.x = side * e * 0.55;
        b.position.z = e * (0.25 + b.userData.f * 1.1);
        b.rotation.y = side * e * 0.18;
      });
      leds.forEach(function (o) { o.m.color.copy(o.base).multiplyScalar(0.55 + 0.45 * Math.sin(time / 1000 * o.sp + o.ph)); });
      var narrow = window.innerWidth < 760;
      cam.position.set(0, 1.2 + e * 0.5, (narrow ? 13 : 13.2) - e * 1.2);
      cam.lookAt(0, 0, 0);
      renderer.render(scene, cam);
    }
    requestAnimationFrame(frame);
  }
})();
