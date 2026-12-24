/*
 * FX Lab — 1.8「動態」核心（純計算，不碰 AE 也不碰畫面）
 * 曲線、動態庫、場景模板，以及把它們換算成 AE 關鍵影格的數學。
 * 預覽和套用用的是同一份資料，所以預覽看到什麼、AE 裡就是什麼。
 *
 * 曲線 = 一串貝茲線段 [t0,v0, c1t,c1v, c2t,c2v, t1,v1]，時間和數值都是 0～1。
 * AE 的速度圖表表達不了「一段裡面衝過頭再回來」的位置動畫，所以衝過頭的曲線會在最高／最低點切開，
 * 切開後的形狀和原本完全一樣。
 */
(function (root) {
  "use strict";

  function clamp(v, a, b) { return Math.min(b, Math.max(a, v)); }
  function num(v, d) { v = parseFloat(v); return isFinite(v) ? v : d; }
  function lerp(a, b, k) { return a + (b - a) * k; }

  // ================= 曲線 =================
  function bez(a, b, c, d, u) { var m = 1 - u; return m * m * m * a + 3 * m * m * u * b + 3 * m * u * u * c + u * u * u * d; }

  function splitSeg(s, u) {
    function l(i, j) { return [lerp(s[i], s[j], u), lerp(s[i + 1], s[j + 1], u)]; }
    function m(p, q) { return [lerp(p[0], q[0], u), lerp(p[1], q[1], u)]; }
    var a = l(0, 2), b = l(2, 4), c = l(4, 6), d = m(a, b), e = m(b, c), f = m(d, e);
    return [[s[0], s[1], a[0], a[1], d[0], d[1], f[0], f[1]], [f[0], f[1], e[0], e[1], c[0], c[1], s[6], s[7]]];
  }

  // 數值方向改變的地方（導數 = 0）切開
  function splitExtrema(s) {
    var p0 = s[1], p1 = s[3], p2 = s[5], p3 = s[7];
    var a = -p0 + 3 * p1 - 3 * p2 + p3, b = 2 * (p0 - 2 * p1 + p2), c = p1 - p0, us = [];
    // 3a·u² + 3b·u + 3c = 0
    if (Math.abs(a) < 1e-9) { if (Math.abs(b) > 1e-9) us.push(-c / b); }
    else {
      var D = b * b - 4 * a * c;
      if (D > 1e-12) { D = Math.sqrt(D); us.push((-b - D) / (2 * a), (-b + D) / (2 * a)); }
    }
    us = us.filter(function (u) { return u > 0.001 && u < 0.999; }).sort(function (x, y) { return x - y; });
    var out = [], cur = s, done = 0;
    us.forEach(function (u) {
      var r = splitSeg(cur, (u - done) / (1 - done));
      out.push(r[0]); cur = r[1]; done = u;
    });
    out.push(cur);
    return out;
  }

  function fromBezier(p) {
    return splitExtrema([0, 0, clamp(p[0], 0, 1), p[1], clamp(p[2], 0, 1), p[3], 1, 1]);
  }

  function smooth(pts, k) {        // 幾個極值點之間用平順曲線連起來
    var out = [];
    for (var i = 1; i < pts.length; i++) {
      var a = pts[i - 1], b = pts[i], w = (b[0] - a[0]) * (k || 0.4);
      out.push([a[0], a[1], a[0] + w, a[1], b[0] - w, b[1], b[0], b[1]]);
    }
    return out;
  }
  function springSegs() {
    var s = smooth([[0, 0], [0.26, 1.2], [0.45, 0.93], [0.63, 1.03], [0.81, 0.99], [1, 1]], 0.38);
    s[0][2] = 0.05; s[0][3] = 0.42;   // 一開始就衝出去
    return s;
  }
  function bounceSegs() {
    var out = [[0, 0, 0.36 / 3, 0, 0.24, 1 / 3, 0.36, 1]];
    [[0.36, 0.73, 0.76], [0.73, 0.91, 0.94], [0.91, 1, 0.985]].forEach(function (b) {
      var t0 = b[0], t1 = b[1], mid = (t0 + t1) / 2, h = mid - t0, d = 1 - b[2];
      out.push([t0, 1, t0 + h / 3, 1 - d * 2 / 3, t0 + h * 2 / 3, b[2], mid, b[2]]);
      out.push([mid, b[2], mid + h / 3, b[2], mid + h * 2 / 3, b[2] + d / 3, t1, 1]);
    });
    return out;
  }

  var CURVES = [
    { id: "out", name: "急停", bz: [0.16, 1, 0.3, 1], use: "進場最常用，衝出來再穩穩停下" },
    { id: "soft", name: "柔和停下", bz: [0.22, 0.75, 0.36, 1], use: "比急停溫和" },
    { id: "ease", name: "平順", bz: [0.33, 0, 0.67, 1], use: "等於 Easy Ease（F9）" },
    { id: "inout", name: "慢快慢", bz: [0.83, 0, 0.17, 1], use: "中段很快，適合轉場" },
    { id: "in", name: "加速離開", bz: [0.7, 0, 0.84, 0], use: "退場用，越走越快" },
    { id: "back", name: "衝過頭", bz: [0.34, 1.56, 0.64, 1], use: "超過一點再回來" },
    { id: "wind", name: "先退再衝", bz: [0.68, -0.45, 0.27, 1.45], use: "動之前先往後縮" },
    { id: "spring", name: "彈簧", segs: springSegs(), use: "來回晃幾下才停" },
    { id: "bounce", name: "落地彈跳", segs: bounceSegs(), use: "像球落地" },
    { id: "linear", name: "等速", bz: [0, 0, 1, 1], use: "沒有加減速" }
  ];

  // 接受：曲線 id、[x1,y1,x2,y2]、"0.3, 1.5, 0.6, 1"
  function curveSegs(c) {
    if (typeof c === "string") {
      for (var i = 0; i < CURVES.length; i++) {
        if (CURVES[i].id === c || CURVES[i].name === c) return CURVES[i].segs || fromBezier(CURVES[i].bz);
      }
      c = c.split(/[,\s]+/).map(parseFloat);
    }
    if (c instanceof Array && c.length === 4 && c.every(function (x) { return typeof x === "number" && isFinite(x); })) {
      return fromBezier([c[0], clamp(c[1], -3, 4), c[2], clamp(c[3], -3, 4)]);
    }
    return null;
  }

  function evalSegs(segs, t) {
    if (t <= segs[0][0]) return segs[0][1];
    var s = segs[segs.length - 1];
    if (t >= s[6]) return s[7];
    for (var i = 0; i < segs.length; i++) if (t <= segs[i][6]) { s = segs[i]; break; }
    var lo = 0, hi = 1, u = 0.5;
    for (var k = 0; k < 24; k++) {
      u = (lo + hi) / 2;
      if (bez(s[0], s[2], s[4], s[6], u) < t) lo = u; else hi = u;
    }
    return bez(s[1], s[3], s[5], s[7], u);
  }

  // 換成 AE 關鍵影格：t、v，前後的影響力（%）與斜率（數值/時間，都是正規化的）
  function toKeys(segs) {
    var MIN = 0.1;
    function side(dt, dv, span) {
      var inf = dt / span * 100;
      if (inf < MIN) { inf = MIN; dt = span * MIN / 100; }
      return [Math.min(100, inf), Math.abs(dv) < 1e-9 ? 0 : dv / dt];
    }
    var keys = [{ t: segs[0][0], v: segs[0][1], ii: 33.33, is: 0, oi: 33.33, os: 0 }];
    segs.forEach(function (s) {
      var span = s[6] - s[0], o = side(s[2] - s[0], s[3] - s[1], span), n = side(s[6] - s[4], s[7] - s[5], span);
      var last = keys[keys.length - 1];
      last.oi = o[0]; last.os = o[1];
      keys.push({ t: s[6], v: s[7], ii: n[0], is: n[1], oi: 33.33, os: 0 });
    });
    return keys;
  }

  // ================= 動態庫 =================
  // tracks：p 屬性、off 位移／旋轉／特效的起始量（乘上「程度」參數，除非 fix）、f 縮放或不透明度的起始比例、
  //         span 只在這段時間比例內動、curve 固定用哪條曲線、keys 自訂走勢（強調用）
  function A(label, min, max, step, value, unit) { return { label: label, min: min, max: max, step: step, value: value, unit: unit || "" }; }
  var FADE = { p: "opacity", f: 0, span: [0, 0.45], curve: "ease" };
  var FADEOUT = { p: "opacity", f: 0, span: [0.55, 1], curve: "ease" };
  var PX = function (v) { return A("距離", 0, 1500, 10, v, "px"); };

  var MOTIONS = [
    { id: "fade", kind: "in", name: "淡入", curve: "ease", dur: 0.5, tracks: [{ p: "opacity", f: 0 }] },
    { id: "up", kind: "in", name: "上滑", curve: "out", dur: 0.7, amt: PX(120), tracks: [{ p: "position", off: [0, 1] }, FADE] },
    { id: "down", kind: "in", name: "落下", curve: "bounce", dur: 1, amt: PX(500), tracks: [{ p: "position", off: [0, -1] }, { p: "opacity", f: 0, span: [0, 0.15], curve: "linear" }] },
    { id: "left", kind: "in", name: "左邊滑入", curve: "out", dur: 0.7, amt: PX(300), tracks: [{ p: "position", off: [-1, 0] }, FADE] },
    { id: "right", kind: "in", name: "右邊滑入", curve: "out", dur: 0.7, amt: PX(300), tracks: [{ p: "position", off: [1, 0] }, FADE] },
    { id: "pop", kind: "in", name: "彈出", curve: "back", dur: 0.6, amt: A("起始大小", 0, 90, 1, 0, "%"), tracks: [{ p: "scale", pct: [1, 1] }] },
    { id: "shrink", kind: "in", name: "由大落定", curve: "out", dur: 0.6, amt: A("起始大小", 110, 500, 5, 260, "%"), tracks: [{ p: "scale", pct: [1, 1] }, FADE] },
    { id: "spin", kind: "in", name: "旋轉彈入", curve: "back", dur: 0.8, amt: A("角度", -360, 360, 5, -120, "°"), tracks: [{ p: "rotation", off: 1 }, { p: "scale", f: [0, 0] }] },
    { id: "swing", kind: "in", name: "甩入", curve: "spring", dur: 1.1, amt: A("角度", -90, 90, 1, -28, "°"), tracks: [{ p: "rotation", off: 1 }, { p: "position", off: [0, -90], fix: true, curve: "out", span: [0, 0.4] }, { p: "opacity", f: 0, span: [0, 0.15], curve: "linear" }] },
    { id: "flat", kind: "in", name: "橫向展開", curve: "out", dur: 0.6, tracks: [{ p: "scale", f: [0, 1] }] },
    { id: "tall", kind: "in", name: "直向展開", curve: "out", dur: 0.6, tracks: [{ p: "scale", f: [1, 0] }] },
    { id: "wipe", kind: "in", name: "擦除登場", curve: "inout", dur: 0.8, amt: A("方向", -180, 180, 5, -90, "°"), tracks: [{ p: "wipe", off: 100, fix: true, angle: true }] },
    { id: "blur", kind: "in", name: "對焦浮現", curve: "soft", dur: 0.8, amt: A("模糊", 5, 200, 5, 50), tracks: [{ p: "blur", off: 1 }, { p: "opacity", f: 0, span: [0, 0.6], curve: "ease" }] },
    { id: "jelly", kind: "in", name: "果凍", curve: "spring", dur: 1, tracks: [{ p: "scale", f: [1.6, 0.2] }, { p: "opacity", f: 0, span: [0, 0.12], curve: "linear" }] },

    { id: "corner", kind: "in", name: "斜角滑入", curve: "out", dur: 0.7, amt: PX(260), tracks: [{ p: "position", off: [-1, 1] }, FADE] },
    { id: "flip", kind: "in", name: "翻面登場", curve: "soft", dur: 0.8, tracks: [{ p: "scale", f: [-1, 1] }, FADE] },
    { id: "roll", kind: "in", name: "滾進來", curve: "out", dur: 1, amt: PX(700), tracks: [{ p: "position", off: [-1, 0] }, { p: "rotation", off: -270, fix: true }, FADE] },
    { id: "rush", kind: "in", name: "衝到眼前", curve: "out", dur: 0.6, amt: A("起始大小", 5, 90, 5, 20, "%"), tracks: [{ p: "scale", pct: [1, 1] }, { p: "blur", off: 60, fix: true }, FADE] },
    { id: "stretch", kind: "in", name: "拉長落下", curve: "out", dur: 0.7, amt: PX(400), tracks: [{ p: "position", off: [0, -1] }, { p: "scale", f: [0.6, 2.2], curve: "back" }, FADE] },
    { id: "ball", kind: "in", name: "彈跳變大", curve: "bounce", dur: 0.9, tracks: [{ p: "scale", f: [0, 0] }] },
    { id: "stamp", kind: "in", name: "蓋章", curve: "in", dur: 0.35, amt: A("起始大小", 120, 600, 10, 320, "%"), tracks: [{ p: "scale", pct: [1, 1] }, { p: "rotation", off: 14, fix: true }, { p: "opacity", f: 0, span: [0, 0.5], curve: "linear" }] },
    { id: "rise", kind: "in", name: "慢慢浮起", curve: "soft", dur: 1.6, amt: PX(60), tracks: [{ p: "position", off: [0, 1] }, { p: "opacity", f: 0, curve: "ease" }] },

    { id: "o-corner", kind: "out", name: "斜角滑出", curve: "in", dur: 0.5, amt: PX(400), tracks: [{ p: "position", off: [1, -1] }, FADEOUT] },
    { id: "o-flip", kind: "out", name: "翻面消失", curve: "in", dur: 0.5, tracks: [{ p: "scale", f: [-1, 1] }, FADEOUT] },
    { id: "o-roll", kind: "out", name: "滾出去", curve: "in", dur: 0.8, amt: PX(900), tracks: [{ p: "position", off: [1, 0] }, { p: "rotation", off: 270, fix: true }, FADEOUT] },
    { id: "o-burst", kind: "out", name: "放大散掉", curve: "in", dur: 0.5, amt: A("結束大小", 110, 600, 10, 280, "%"), tracks: [{ p: "scale", pct: [1, 1] }, { p: "blur", off: 60, fix: true }, FADEOUT] },
    { id: "o-spin", kind: "out", name: "旋轉縮小", curve: "in", dur: 0.6, amt: A("角度", -720, 720, 10, 180, "°"), tracks: [{ p: "rotation", off: 1 }, { p: "scale", f: [0, 0] }] },
    { id: "o-tall", kind: "out", name: "直向收合", curve: "in", dur: 0.4, tracks: [{ p: "scale", f: [1, 0] }] },
    { id: "o-fade", kind: "out", name: "淡出", curve: "ease", dur: 0.5, tracks: [{ p: "opacity", f: 0 }] },
    { id: "o-up", kind: "out", name: "往上離開", curve: "in", dur: 0.5, amt: PX(200), tracks: [{ p: "position", off: [0, -1] }, FADEOUT] },
    { id: "o-down", kind: "out", name: "掉下去", curve: "in", dur: 0.6, amt: PX(600), tracks: [{ p: "position", off: [0, 1] }, FADEOUT] },
    { id: "o-left", kind: "out", name: "左邊滑出", curve: "in", dur: 0.5, amt: PX(400), tracks: [{ p: "position", off: [-1, 0] }, FADEOUT] },
    { id: "o-right", kind: "out", name: "右邊滑出", curve: "in", dur: 0.5, amt: PX(400), tracks: [{ p: "position", off: [1, 0] }, FADEOUT] },
    { id: "o-shrink", kind: "out", name: "縮到不見", curve: "0.6, -0.45, 0.74, 0.05", dur: 0.6, tracks: [{ p: "scale", f: [0, 0] }] },
    { id: "o-flat", kind: "out", name: "橫向收合", curve: "in", dur: 0.4, tracks: [{ p: "scale", f: [0, 1] }] },
    { id: "o-wipe", kind: "out", name: "擦除消失", curve: "inout", dur: 0.7, amt: A("方向", -180, 180, 5, 90, "°"), tracks: [{ p: "wipe", off: 100, fix: true, angle: true }] },
    { id: "o-blur", kind: "out", name: "失焦消失", curve: "in", dur: 0.6, amt: A("模糊", 5, 200, 5, 60), tracks: [{ p: "blur", off: 1 }, FADEOUT] },

    { id: "e-pulse", kind: "hit", name: "心跳", dur: 0.9, amt: A("放大", 1, 100, 1, 18, "%"), tracks: [{ p: "scale", grow: 1, keys: [[0, 0], [0.18, 1], [0.38, 0], [0.55, 0.7], [1, 0]] }] },
    { id: "e-jump", kind: "hit", name: "跳一下", dur: 0.8, amt: PX(120), tracks: [{ p: "position", off: [0, -1], keys: [[0, 0], [0.32, 1], [0.6, 0], [0.76, 0.22], [0.9, 0], [1, 0]] }] },
    { id: "e-shake", kind: "hit", name: "搖頭", dur: 0.6, amt: PX(24), tracks: [{ p: "position", off: [1, 0], keys: [[0, 0], [0.12, 1], [0.3, -1], [0.48, 0.7], [0.66, -0.45], [0.84, 0.2], [1, 0]] }] },
    { id: "e-tilt", kind: "hit", name: "晃一晃", dur: 1, amt: A("角度", 1, 60, 1, 12, "°"), tracks: [{ p: "rotation", off: 1, keys: [[0, 0], [0.15, 1], [0.38, -0.8], [0.6, 0.5], [0.8, -0.25], [1, 0]] }] },
    { id: "e-turn", kind: "hit", name: "轉一圈", dur: 0.9, curve: "inout", amt: A("圈數", -3, 3, 1, 1), tracks: [{ p: "rotation", off: 360 }] },
    { id: "e-blink", kind: "hit", name: "閃兩下", dur: 0.6, tracks: [{ p: "opacity", f: 0.1, keys: [[0, 0], [0.2, 1], [0.45, 0], [0.7, 1], [1, 0]] }] },
    { id: "e-wobble", kind: "hit", name: "果凍晃", dur: 1, tracks: [{ p: "scale", f: [1.22, 0.8], keys: [[0, 0], [0.14, 1], [0.32, -0.8], [0.5, 0.5], [0.68, -0.3], [0.84, 0.12], [1, 0]] }] },
    { id: "e-breath", kind: "hit", name: "呼吸", dur: 2.4, amt: A("放大", 1, 40, 1, 6, "%"), tracks: [{ p: "scale", grow: 1, keys: [[0, 0], [0.5, 1], [1, 0]] }] },
    { id: "e-float", kind: "hit", name: "漂浮", dur: 3, amt: PX(24), tracks: [{ p: "position", off: [0, -1], keys: [[0, 0], [0.25, 1], [0.75, -1], [1, 0]] }] },
    { id: "e-pendulum", kind: "hit", name: "鐘擺", dur: 2, amt: A("角度", 1, 60, 1, 15, "°"), tracks: [{ p: "rotation", off: 1, keys: [[0, 0], [0.25, 1], [0.75, -1], [1, 0]] }] },
    { id: "e-jitter", kind: "hit", name: "發抖", dur: 0.6, amt: PX(10), tracks: [{ p: "position", off: [1, 0.6], keys: [[0, 0], [0.08, 1], [0.16, -1], [0.24, 0.9], [0.32, -0.9], [0.4, 0.8], [0.48, -0.8], [0.56, 0.7], [0.64, -0.6], [0.72, 0.5], [0.8, -0.4], [0.9, 0.2], [1, 0]] }] },
    { id: "e-nod", kind: "hit", name: "點頭", dur: 0.8, amt: PX(40), tracks: [{ p: "position", off: [0, 1], keys: [[0, 0], [0.2, 1], [0.42, 0], [0.62, 0.8], [1, 0]] }] }
  ];
  var KIND = { "in": "進場", out: "退場", hit: "強調" };

  function find(list, id) {
    for (var i = 0; i < list.length; i++) if (list[i].id === id || list[i].name === id) return list[i];
    return null;
  }

  // 把「動態＋參數」變成主機端可以直接寫關鍵影格的工作
  function makeJob(motion, o) {
    o = o || {};
    var m = typeof motion === "string" ? find(MOTIONS, motion) : motion;
    if (!m) return null;
    var amt = m.amt ? clamp(num(o.amount, m.amt.value), m.amt.min, m.amt.max) : 1;
    var main = curveSegs(o.curve || m.curve || "ease") || curveSegs(m.curve || "ease");
    var job = { id: m.id, name: m.name, kind: m.kind, dur: clamp(num(o.dur, m.dur), 0.05, 20), tracks: [] };
    m.tracks.forEach(function (tr) {
      var segs = tr.keys ? smooth(tr.keys, 0.4) : (tr.curve ? curveSegs(tr.curve) : main);
      // 不透明度、特效、縮到 0 的退場不能超過範圍（超過會變負值或翻面），把曲線夾住
      if (tr.p === "opacity" || tr.p === "wipe" || tr.p === "blur" || (tr.p === "scale" && m.kind === "out")) {
        var lo = tr.p === "scale" ? -9 : 0;
        segs = segs.map(function (g) { return g.map(function (v, i) { return i % 2 ? clamp(v, lo, 1) : v; }); });
      }
      var out = { p: tr.p, t0: tr.span ? tr.span[0] : 0, t1: tr.span ? tr.span[1] : 1, keys: toKeys(segs), segs: segs };
      var k = tr.fix ? 1 : amt;
      if (tr.pct) out.f = [amt / 100, amt / 100];
      else if (tr.grow) out.f = [1 + amt / 100, 1 + amt / 100];
      else if (tr.f !== undefined) out.f = tr.f;
      if (tr.off !== undefined) out.off = tr.off instanceof Array ? [tr.off[0] * k, tr.off[1] * k] : tr.off * k;
      if (tr.angle) out.angle = amt;
      job.tracks.push(out);
    });
    return job;
  }

  // 主機端不需要 segs，送出前拿掉
  function slim(job) {
    if (!job) return null;
    return { id: job.id, name: job.name, kind: job.kind, dur: job.dur, tracks: job.tracks.map(function (t) {
      var o = {}; Object.keys(t).forEach(function (k) { if (k !== "segs") o[k] = t[k]; }); return o;
    }) };
  }

  // 預覽用：t 秒（從動態開始算）時的狀態
  function stateAt(job, t, st) {
    st = st || { x: 0, y: 0, sx: 1, sy: 1, r: 0, o: 1, wipe: 0, angle: 0, blur: 0 };
    job.tracks.forEach(function (tr) {
      var k = evalSegs(tr.segs, clamp((t / job.dur - tr.t0) / (tr.t1 - tr.t0), 0, 1));
      var q = job.kind === "in" ? 1 - k : k;       // q = 離「原本的樣子」多遠
      if (tr.p === "position") { st.x += tr.off[0] * q; st.y += tr.off[1] * q; }
      else if (tr.p === "rotation") st.r += tr.off * q;
      else if (tr.p === "scale") { st.sx *= 1 + (tr.f[0] - 1) * q; st.sy *= 1 + (tr.f[1] - 1) * q; }
      else if (tr.p === "opacity") st.o *= clamp(1 + (tr.f - 1) * q, 0, 1);
      else if (tr.p === "wipe") { st.wipe = clamp(tr.off * q, 0, 100); st.angle = tr.angle; }
      else if (tr.p === "blur") st.blur = Math.max(0, tr.off * q);
    });
    return st;
  }

  // ================= 場景模板 =================
  // 設計座標：中心是 (0,0)，box 是內容大小，套用時等比例放進合成
  function T(key, label, value) { return { type: "text", key: key, label: label, value: value }; }
  function K(key, label, value) { return { type: "color", key: key, label: label, value: value }; }
  function D(value, min) { return { key: "dur", label: "長度", min: min || 1.5, max: 15, step: 0.5, value: value, unit: "s" }; }
  function mo(id, t, o) { o = o || {}; return { id: id, t: t || 0, dur: o.dur, curve: o.curve, amount: o.amount }; }

  var SCENES = [
    { id: "title", name: "標題卡", desc: "主標、色條、副標依序登場", ctrls: [T("a", "主標", "春日花見"), T("b", "副標", "第一章"), K("c1", "文字", "#f4efe6"), K("c2", "色條", "#e4572e"), D(4)],
      build: function (p) { return { box: [1300, 620], layers: [
        { type: "rect", name: "色條", x: 0, y: 70, w: 520, h: 10, color: p.c2, "in": mo("flat", 0.15, { dur: 0.6 }), out: mo("o-flat", 0, { dur: 0.4 }) },
        { type: "text", name: "主標", text: p.a, x: 0, y: 20, size: 170, color: p.c1, "in": mo("up", 0.3, { amount: 90 }), out: mo("o-up", 0, { amount: 80 }) },
        { type: "text", name: "副標", text: p.b, x: 0, y: 170, size: 64, color: p.c1, "in": mo("up", 0.5, { amount: 50 }), out: mo("o-fade", 0) }] }; } },

    { id: "lower", name: "人名條", desc: "左下角的姓名與身分", ctrls: [T("a", "姓名", "米吉先生"), T("b", "身分", "動態設計"), K("c1", "底色", "#1f3a34"), K("c2", "文字", "#f4efe6"), D(5)],
      build: function (p) { return { box: [1920, 1080], layers: [
        { type: "rect", name: "底條", x: -840, y: 350, w: 640, h: 190, ax: 0, color: p.c1, "in": mo("flat", 0, { dur: 0.6 }), out: mo("o-flat", 0, { dur: 0.45 }) },
        { type: "rect", name: "側邊", x: -840, y: 350, w: 14, h: 190, ax: 0, color: p.c2, "in": mo("tall", 0.1, { dur: 0.5 }), out: mo("o-fade", 0, { dur: 0.3 }) },
        { type: "text", name: "姓名", text: p.a, x: -780, y: 348, size: 78, align: "left", color: p.c2, "in": mo("left", 0.3, { amount: 80 }), out: mo("o-fade", 0, { dur: 0.25 }) },
        { type: "text", name: "身分", text: p.b, x: -780, y: 414, size: 40, align: "left", color: p.c2, "in": mo("left", 0.42, { amount: 80 }), out: mo("o-fade", 0, { dur: 0.25 }) }] }; } },

    { id: "count", name: "倒數", desc: "3、2、1，每秒一下", ctrls: [T("a", "內容（逗號分開）", "3,2,1"), K("c1", "文字", "#fff8ea"), K("c2", "圓形", "#c8442b"), { key: "each", label: "每個", min: 0.4, max: 3, step: 0.1, value: 1, unit: "s" }],
      build: function (p) {
        var L = [], items = String(p.a).split(/[,，、]/).map(function (s) { return s.trim(); }).filter(Boolean).slice(0, 20);
        L.push({ type: "ellipse", name: "圓", x: 0, y: 0, w: 640, h: 640, color: p.c2, "in": mo("pop", 0, { dur: 0.5 }), out: mo("o-shrink", 0, { dur: 0.35 }) });
        items.forEach(function (s, i) { L.push({ type: "text", name: s, text: s, x: 0, y: 130, size: s.length > 2 ? 200 : 380, color: p.c1, t: i * p.each, d: p.each, "in": mo("shrink", 0, { dur: Math.min(0.35, p.each / 2), amount: 220 }), out: mo("o-fade", 0, { dur: Math.min(0.15, p.each / 4) }) }); });
        return { box: [900, 900], dur: Math.max(0.4, items.length * p.each), layers: L }; } },

    { id: "quote", name: "引言", desc: "一句話，左邊一條直線", ctrls: [T("a", "第一行", "把一件小事"), T("b", "第二行", "認真做完"), T("c", "出處", "練習筆記"), K("c1", "文字", "#efe9dc"), K("c2", "直線", "#d9a441"), D(5)],
      build: function (p) { return { box: [1500, 760], layers: [
        { type: "rect", name: "直線", x: -560, y: 0, w: 12, h: 460, color: p.c2, "in": mo("tall", 0, { dur: 0.7 }), out: mo("o-fade", 0) },
        { type: "text", name: "第一行", text: p.a, x: -500, y: -70, size: 124, align: "left", color: p.c1, "in": mo("left", 0.3, { amount: 90 }), out: mo("o-fade", 0) },
        { type: "text", name: "第二行", text: p.b, x: -500, y: 90, size: 124, align: "left", color: p.c1, "in": mo("left", 0.5, { amount: 90 }), out: mo("o-fade", 0) },
        { type: "text", name: "出處", text: p.c, x: -496, y: 210, size: 48, align: "left", color: p.c2, "in": mo("fade", 1), out: mo("o-fade", 0) }] }; } },

    { id: "list", name: "條列重點", desc: "最多 6 點，一條一條出現", ctrls: [T("t", "標題", "今天的三件事"), T("a", "項目（逗號分開）", "先畫草稿,再對節奏,最後上色"), K("c1", "文字", "#f2efe8"), K("c2", "標記", "#3fa796"), D(6)],
      build: function (p) {
        var items = String(p.a).split(/[,，、]/).map(function (s) { return s.trim(); }).filter(Boolean).slice(0, 6), top = -((items.length - 1) * 60) + 60;
        var L = [{ type: "text", name: "標題", text: p.t, x: -520, y: top - 150, size: 100, align: "left", color: p.c1, "in": mo("up", 0, { amount: 60 }), out: mo("o-fade", 0) }];
        items.forEach(function (s, i) {
          var y = top + i * 120;
          L.push({ type: "rect", name: "標記 " + (i + 1), x: -505, y: y - 22, w: 30, h: 30, color: p.c2, "in": mo("pop", 0.4 + i * 0.18, { dur: 0.4 }), out: mo("o-fade", 0) });
          L.push({ type: "text", name: s, text: s, x: -450, y: y, size: 68, align: "left", color: p.c1, "in": mo("left", 0.45 + i * 0.18, { amount: 60 }), out: mo("o-fade", 0) });
        });
        return { box: [1300, 420 + items.length * 120], layers: L }; } },

    { id: "number", name: "數字重點", desc: "一個大數字加說明", ctrls: [T("a", "數字", "72%"), T("b", "說明", "的人先看標題"), K("c1", "數字", "#f0b429"), K("c2", "說明", "#efeae0"), D(4)],
      build: function (p) { return { box: [1200, 760], layers: [
        { type: "text", name: "數字", text: p.a, x: 0, y: 60, size: 360, color: p.c1, "in": mo("pop", 0, { dur: 0.7 }), out: mo("o-shrink", 0) },
        { type: "rect", name: "底線", x: 0, y: 130, w: 420, h: 8, color: p.c2, "in": mo("flat", 0.35, { dur: 0.5 }), out: mo("o-flat", 0, { dur: 0.35 }) },
        { type: "text", name: "說明", text: p.b, x: 0, y: 240, size: 76, color: p.c2, "in": mo("up", 0.5, { amount: 50 }), out: mo("o-fade", 0) }] }; } },

    { id: "blocks", name: "色塊轉場", desc: "三片色塊掃過整個畫面，放在兩個鏡頭中間", ctrls: [K("c1", "第一片", "#e4572e"), K("c2", "第二片", "#f0b429"), K("c3", "第三片", "#1f3a34"), { key: "dur", label: "長度", min: 0.8, max: 4, step: 0.1, value: 1.4, unit: "s" }],
      build: function (p) {
        var half = p.dur / 2;
        return { box: [1920, 1080], fill: true, layers: [p.c1, p.c2, p.c3].map(function (c, i) {
          // 從左邊長出來、往右邊收掉：退場時錨點在右側，所以拆成兩個圖層
          return [
            { type: "rect", name: "進 " + (i + 1), x: "left", y: 0, w: "full", h: "full", ax: 0, color: c, t: i * 0.08, d: half - i * 0.08, "in": mo("flat", 0, { dur: half * 0.7, curve: "inout" }) },
            { type: "rect", name: "出 " + (i + 1), x: "right", y: 0, w: "full", h: "full", ax: 1, color: c, t: half, d: half - i * 0.08, out: mo("o-flat", 0, { dur: half * 0.7, curve: "inout" }) }];
        }).reduce(function (a, b) { return a.concat(b); }, []) }; } },

    { id: "end", name: "片尾帳號", desc: "圓形圖示、帳號名稱、一句話", ctrls: [T("a", "帳號", "@米吉先生"), T("b", "一句話", "下一支影片見"), T("g", "圖示字", "米"), K("c1", "圖示底色", "#3a6ea5"), K("c2", "文字", "#f4efe6"), D(5)],
      build: function (p) { return { box: [1200, 900], layers: [
        { type: "ellipse", name: "圖示底", x: 0, y: -170, w: 300, h: 300, color: p.c1, "in": mo("pop", 0, { dur: 0.6 }), out: mo("o-shrink", 0) },
        { type: "text", name: "圖示字", text: p.g, x: 0, y: -115, size: 160, color: p.c2, "in": mo("pop", 0.15, { dur: 0.6 }), out: mo("o-shrink", 0) },
        { type: "text", name: "帳號", text: p.a, x: 0, y: 130, size: 104, color: p.c2, "in": mo("up", 0.35, { amount: 70 }), out: mo("o-fade", 0) },
        { type: "text", name: "一句話", text: p.b, x: 0, y: 230, size: 56, color: p.c2, "in": mo("fade", 0.6), out: mo("o-fade", 0) }] }; } },

    { id: "photos", name: "照片輪播", desc: "把選取的圖層一張接一張播，自動縮放到同樣大小", needsSelection: true, ctrls: [{ key: "each", label: "每張", min: 0.5, max: 8, step: 0.1, value: 2, unit: "s" }, { key: "fit", label: "大小", min: 30, max: 100, step: 1, value: 80, unit: "%" }],
      build: function (p) { return { box: [1920, 1080], photos: { each: p.each, fit: p.fit / 100, "in": mo("right", 0, { dur: Math.min(0.7, p.each * 0.35), amount: 500 }), out: mo("o-left", 0, { dur: Math.min(0.5, p.each * 0.25), amount: 500 }) }, dur: p.each * 3, layers: [] }; } }
  ];

  function hex(c, d) { return /^#[0-9a-f]{6}$/i.test(c) ? c : d; }
  function rgb01(h) { var n = parseInt(h.slice(1), 16); return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255]; }

  // 檢查並補齊一個場景（內建模板和 Claude 自己排的都走這裡）
  function normalizeScene(s, dur) {
    s = s || {};
    var out = { name: String(s.name || "場景").slice(0, 60), box: [clamp(num(s.box && s.box[0], 1920), 50, 8000), clamp(num(s.box && s.box[1], 1080), 50, 8000)],
      dur: clamp(num(dur, num(s.dur, 4)), 0.2, 600), fill: !!s.fill, layers: [] };
    function m(x, kind) {
      if (!x) return null;
      if (typeof x === "string") x = { id: x };
      var def = find(MOTIONS, x.id);
      if (!def) throw new Error("沒有這個動態：" + x.id);
      if (kind === "in" && def.kind === "out" || kind === "out" && def.kind !== "out") throw new Error("「" + def.name + "」不能當" + KIND[kind]);
      if (x.curve && !curveSegs(x.curve)) throw new Error("看不懂的曲線：" + x.curve);
      var j = makeJob(def, x); j.t = Math.max(0, num(x.t, 0)); return j;
    }
    (s.layers || []).slice(0, 60).forEach(function (L) {
      if (["text", "rect", "ellipse"].indexOf(L.type) < 0) throw new Error("圖層類型只能是 text、rect、ellipse");
      var t = clamp(num(L.t, 0), 0, out.dur), o = { type: L.type, name: String(L.name || L.text || L.type).slice(0, 60), t: t,
        d: clamp(num(L.d, out.dur - t), 0.04, Math.max(0.04, out.dur - t)),
        x: L.x === "left" || L.x === "right" ? L.x : num(L.x, 0), y: num(L.y, 0), color: hex(L.color, "#ffffff"), opacity: clamp(num(L.opacity, 100), 0, 100), rotation: num(L.rotation, 0) };
      if (L.type === "text") {
        o.text = String(L.text === undefined ? "" : L.text).slice(0, 2000); o.size = clamp(num(L.size, 80), 4, 1200);
        o.align = ["left", "center", "right"].indexOf(L.align) < 0 ? "center" : L.align; o.tracking = clamp(num(L.tracking, 0), -200, 1000);
        if (L.font) o.font = String(L.font).slice(0, 80);
      } else {
        o.w = L.w === "full" ? "full" : clamp(num(L.w, 200), 1, 10000); o.h = L.h === "full" ? "full" : clamp(num(L.h, 200), 1, 10000);
        o.ax = clamp(num(L.ax, 0.5), 0, 1); o.ay = clamp(num(L.ay, 0.5), 0, 1); o.radius = Math.max(0, num(L.radius, 0));
      }
      o["in"] = m(L["in"], "in"); o.hit = m(L.hit, "in"); o.out = m(L.out, "out");
      out.layers.push(o);
    });
    if (s.photos) out.photos = { each: clamp(num(s.photos.each, 2), 0.2, 60), fit: clamp(num(s.photos.fit, 0.8), 0.05, 1), "in": m(s.photos["in"], "in"), out: m(s.photos.out, "out") };
    if (!out.layers.length && !out.photos) throw new Error("場景裡沒有圖層");
    return out;
  }

  function buildScene(id, params) {
    var S = find(SCENES, id);
    if (!S) throw new Error("沒有這個場景模板：" + id);
    var p = {};
    S.ctrls.forEach(function (c) {
      var v = params && params[c.key] !== undefined ? params[c.key] : c.value;
      p[c.key] = c.type === "text" ? String(v) : c.type === "color" ? hex(v, c.value) : clamp(num(v, c.value), c.min, c.max);
    });
    var raw = S.build(p); raw.name = S.name;
    return normalizeScene(raw, raw.dur || p.dur);
  }

  function hostScene(sc) {
    var o = JSON.parse(JSON.stringify(sc, function (k, v) { return k === "segs" ? undefined : v; }));
    o.layers.forEach(function (L) { L.color = rgb01(L.color); });
    return o;
  }

  var api = { CURVES: CURVES, MOTIONS: MOTIONS, SCENES: SCENES, KIND: KIND, find: find, curveSegs: curveSegs, evalSegs: evalSegs, toKeys: toKeys,
    makeJob: makeJob, slim: slim, stateAt: stateAt, normalizeScene: normalizeScene, buildScene: buildScene, hostScene: hostScene, clamp: clamp, num: num };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  root.FXLabMotionCore = api;
})(typeof window !== "undefined" ? window : this);
