/*
 * FX Lab — 1.11 轉場與疊加的預覽繪圖
 */
(function () {
  "use strict";
  var T = window.FXLabTransCore, M = window.FXLabMotionCore, W = 1920, H = 1080, S = 480 / W;
  function canvas() { var c = document.createElement("canvas"); c.width = 480; c.height = 270; return c; }
  // 前後兩段的示意畫面：構圖和明暗差很多，才看得出剪接點在哪
  function sample(sky, land, sun, letter, right) {
    var c = canvas(), x = c.getContext("2d");
    x.fillStyle = sky; x.fillRect(0, 0, 480, 270);
    x.fillStyle = sun; x.beginPath(); x.arc(right ? 350 : 130, 96, 44, 0, 7); x.fill();
    x.fillStyle = land; x.beginPath(); x.moveTo(0, 270);
    (right ? [[0, 190], [90, 120], [190, 200], [300, 150], [480, 215]] : [[0, 210], [150, 170], [270, 205], [380, 110], [480, 180]]).forEach(function (p) { x.lineTo(p[0], p[1]); });
    x.lineTo(480, 270); x.fill();
    x.fillStyle = "rgba(255,255,255,.92)"; x.font = "600 84px 'Segoe UI',sans-serif"; x.textAlign = "center"; x.fillText(letter, 240, 165);
    return c;
  }
  var A = sample("#d9a05b", "#6b4a3a", "#f6e3bd", "A", false), B = sample("#27506b", "#12293a", "#9cc7d8", "B", true);
  var pool = [canvas(), canvas(), canvas()], grainCv = null;

  function polygon(x, path) {
    var p = path.pts.map(function (q) { return T.pt(path.u, q, W, H); }), n = p.length;
    x.moveTo(p[0][0], p[0][1]);
    for (var i = 1; i <= n; i++) {
      var a = p[i - 1], b = p[i % n];
      if (path.o) { var o = T.pt(path.u, path.o[i - 1], W, H), q = T.pt(path.u, path.i[i % n], W, H); x.bezierCurveTo(a[0] + o[0], a[1] + o[1], b[0] + q[0], b[1] + q[1], b[0], b[1]); }
      else x.lineTo(b[0], b[1]);
    }
    x.closePath();
  }
  function centre(x) { x.setTransform(S, 0, 0, S, 240, 135); }
  function clear(c) { var x = c.getContext("2d"); x.setTransform(1, 0, 0, 1, 0, 0); x.globalAlpha = 1; x.globalCompositeOperation = "source-over"; x.filter = "none"; x.clearRect(0, 0, 480, 270); return x; }
  function lerpPath(m, k) { var f = function (n) { return m.a[n] ? m.a[n].map(function (p, i) { return T.mix(p, m.b[n][i], k); }) : undefined; }; return { u: m.a.u, pts: f("pts"), i: f("i"), o: f("o") }; }
  function noise() {
    if (grainCv) return grainCv;
    grainCv = canvas(); var x = grainCv.getContext("2d"), d = x.createImageData(480, 270), i;
    for (i = 0; i < d.data.length; i += 4) { d.data[i] = d.data[i + 1] = d.data[i + 2] = Math.random() * 255; d.data[i + 3] = 255; }
    x.putImageData(d, 0, 0); return grainCv;
  }
  function rand(seed, t) { var v = Math.sin(seed * 91.7 + Math.floor(t * 12) * 47.3) * 43758.5; return v - Math.floor(v); }

  function adjust(dst, src, v, tile, motion) {
    // 動態模糊：動得快的時候多疊幾張
    var n = motion ? 5 : 1, x = clear(dst), i, a, b;
    for (i = 0; i < n; i++) {
      var q = v(i / n);
      x.globalAlpha = 1 / (i + 1);
      var f = "";
      if (q.blur > 0.5) f += "blur(" + (q.blur * S * 0.5).toFixed(1) + "px) ";
      if (q.expo) f += "brightness(" + Math.pow(2, q.expo * 0.6).toFixed(2) + ") ";
      x.filter = f || "none";
      var z = q.zoom === undefined ? 1 : q.zoom, sx = z * (q.sx === undefined ? 1 : q.sx), sy = z * (q.sy === undefined ? 1 : q.sy), p = q.pos || [0, 0];
      var c = Math.cos((q.rot || 0) * Math.PI / 180), s = Math.sin((q.rot || 0) * Math.PI / 180);
      x.setTransform(c * sx, s * sx, -s * sy, c * sy, 240 + p[0] * 480, 135 + p[1] * 270);
      if (tile) for (a = -1; a <= 1; a++) for (b = -1; b <= 1; b++) { x.save(); x.translate(a * 480, b * 270); x.scale(a ? -1 : 1, b ? -1 : 1); x.drawImage(src, -240, -135); x.restore(); }
      else x.drawImage(src, -240, -135);
    }
    x.filter = "none"; x.globalAlpha = 1; x.setTransform(1, 0, 0, 1, 0, 0);
    var e = v(0);
    if (e.dir > 1) { var w = e.dir * S, tmp = clear(pool[2]); tmp.drawImage(dst, 0, 0); for (i = 1; i < 9; i++) { x.globalAlpha = 1 / (i + 1); x.drawImage(pool[2], (i % 2 ? 1 : -1) * Math.ceil(i / 2) / 4 * w, 0); } x.globalAlpha = 1; }
    if (e.mosaic > 0.03) { var bl = Math.max(4, Math.round(480 / (1 + e.mosaic * 34))), bh = Math.max(3, Math.round(bl * 0.5625)); tmp = clear(pool[2]); tmp.drawImage(dst, 0, 0, bl, bh); x.imageSmoothingEnabled = false; x.drawImage(pool[2], 0, 0, bl, bh, 0, 0, 480, 270); x.imageSmoothingEnabled = true; }
    if (e.warp > 1) { tmp = clear(pool[2]); tmp.drawImage(dst, 0, 0); for (i = 0; i < 270; i += 15) x.drawImage(pool[2], 0, i, 480, 15, ((i / 15) % 2 ? 1 : -1) * e.warp * S * 0.5, i, 480, 15); }
  }

  function shapes(x, s, t, sec) {
    var c = clear(pool[1]);
    s.groups.forEach(function (g, gi) {
      g = s.groups[s.groups.length - 1 - gi];                       // 陣列前面的在上面
      var pos = g.pos ? T.at(g.pos, t) : g.at || [0, 0], p = T.pt(g.pu, pos, W, H), sc = g.scale ? T.at(g.scale, t) : [1, 1], op = g.op ? T.at(g.op, t) / 100 : 1;
      if (g.rnd === "scratch") { p = [(rand(g.seed, sec) * 1.9 - 0.95) * W / 2, 0]; op = rand(g.seed + 5, sec) < 0.35 ? 0.8 : 0; }
      if (g.rnd === "dust") { p = [(rand(g.seed, sec) * 1.9 - 0.95) * W / 2, (rand(g.seed + 3, sec) * 1.9 - 0.95) * H / 2]; op = rand(g.seed + 7, sec) < 0.4 ? 1 : 0; }
      if (g.rnd === "drift") { p = [p[0] + Math.sin(sec * 0.7 + g.seed) * W * 0.12, p[1] + Math.cos(sec * 0.5 + g.seed * 2) * H * 0.12]; op = 0.55 + 0.45 * Math.sin(sec * 0.9 + g.seed); }
      if (g.rnd === "blink") op = sec % 1 < 0.55 ? 1 : 0;
      if (op <= 0 || !sc[0] || !sc[1]) return;
      centre(c); c.globalAlpha = Math.max(0, op); c.fillStyle = g.c;
      c.translate(p[0], p[1]); c.rotate((g.rot || 0) * Math.PI / 180); c.scale(sc[0], sc[1]);
      c.beginPath();
      if (g.bars) { var h = (H - W / g.bars) / 2; c.rect(-W / 2 - 9, -H / 2 - 9, W + 18, h + 9); c.rect(-W / 2 - 9, H / 2 - h, W + 18, h + 9); }
      else g.path.forEach(function (q) { polygon(c, q); });
      c.fill("evenodd");
    });
    if (s.noise) { c.setTransform(1, 0, 0, 1, 0, 0); c.globalAlpha = 1; c.globalCompositeOperation = "source-atop"; c.drawImage(noise(), -Math.random() * 60, -Math.random() * 40, 560, 320); }
    x.save(); x.globalAlpha = (s.op ? T.at(s.op, t) : s.op1) / 100;
    if (s.blend) x.globalCompositeOperation = "screen";
    if (s.soft) x.filter = "blur(" + (s.soft * H * S * 0.5).toFixed(1) + "px)";
    x.drawImage(pool[1], 0, 0); x.restore();
  }

  var out = canvas();
  // t：0～1；sec：疊加用的秒數
  function draw(x, w, h, s, t, sec) {
    var base = pool[0], b = clear(base), p;
    if (s.over) b.drawImage(A, 0, 0);
    else if (!s.pair) b.drawImage(t < 0.5 ? A : B, 0, 0);
    else {
      var k = M.evalSegs(T.SEG.s, M.clamp(t, 0, 1)), dx = s.move ? s.move[0] * 480 : 0, dy = s.move ? s.move[1] * 270 : 0;
      b.drawImage(A, s.both ? dx * k : 0, s.both ? dy * k : 0);
      if (s.fade) { b.globalAlpha = k; b.drawImage(B, 0, 0); b.globalAlpha = 1; }
      else if (s.move) b.drawImage(B, dx * (k - 1), dy * (k - 1));
      else {
        var m = clear(pool[1]); centre(m); if (s.feather) m.filter = "blur(" + (s.feather * S * 0.5).toFixed(1) + "px)";
        m.beginPath(); s.masks.forEach(function (q) { var j = M.evalSegs(T.SEG.s, M.clamp((t - q.t0) / (Math.min(1, q.t1) - q.t0), 0, 1)); if (j > 0) polygon(m, lerpPath(q, j)); }); m.fill();
        m.setTransform(1, 0, 0, 1, 0, 0); m.filter = "none"; m.globalCompositeOperation = "source-in"; m.drawImage(B, 0, 0); b.drawImage(pool[1], 0, 0);
      }
    }
    var o = clear(out);
    if (s.adj) {
      var moving = !!(s.adj.pos || s.adj.zoom || s.adj.rot) && !s.adj.warp;
      adjust(out, base, function (f) { var v = {}, q = M.clamp(t + f * 0.02 / s.dur, t < 0.5 ? 0 : 0.5, t < 0.5 ? 0.4999 : 1); for (p in s.adj) v[p] = T.at(s.adj[p], q); return v; }, s.tile, moving);
      o = out.getContext("2d"); o.setTransform(1, 0, 0, 1, 0, 0);
    } else o.drawImage(base, 0, 0);
    if (s.still) {
      if (s.still.tint) {
        var c = clear(pool[1]); c.filter = "grayscale(1)"; c.drawImage(out, 0, 0); c.filter = "none";
        // 黑色端用 lighten、白色端用 multiply，接近 Tint 的兩點對應
        c.globalCompositeOperation = "multiply"; c.fillStyle = s.still.tint[1]; c.fillRect(0, 0, 480, 270); c.globalCompositeOperation = "lighten"; c.fillStyle = s.still.tint[0]; c.fillRect(0, 0, 480, 270);
        o.globalAlpha = s.still.tint[2] / 100; o.drawImage(pool[1], 0, 0); o.globalAlpha = 1;
      }
      if (s.still.expo < 0) { o.globalAlpha = 1 - Math.pow(2, s.still.expo); o.fillStyle = "#000"; o.fillRect(0, 0, 480, 270); o.globalAlpha = 1; }
      if (s.still.noise) { o.globalAlpha = Math.min(0.6, s.still.noise / 45); o.globalCompositeOperation = "overlay"; o.drawImage(noise(), -Math.random() * 60, -Math.random() * 40, 560, 320); o.globalAlpha = 1; o.globalCompositeOperation = "source-over"; }
    }
    if (s.groups) shapes(o, s, t, sec || 0);
    x.fillStyle = "#000"; x.fillRect(0, 0, w, h);
    x.drawImage(out, 0, 0, w, h);
  }
  window.FXLabTransView = { draw: draw };
})();
