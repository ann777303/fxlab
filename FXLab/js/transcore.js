/*
 * FX Lab — 1.11「轉場」與「疊加」的資料與計算
 * 面板預覽和 AE 端（jsx/trans.jsx）用同一份結果，所以看到的就是套上去的。
 * 時間都是 0～1（0.5 是剪接點）。座標：b = 畫面半寬／半高的倍數，r = 對角線一半的倍數，i = 從畫面邊緣往內縮。
 */
(function (root) {
  "use strict";
  var M = root.FXLabMotionCore || (typeof require !== "undefined" ? require("./motioncore.js") : null);
  var clamp = M.clamp, num = M.num;
  // 加速離開、減速進來：兩邊在剪接點的速度一樣，才會像同一個動作
  var EASE = { a: [0.6, 0, 0.9, 0.35], d: [0.1, 0.65, 0.4, 1], s: [0.7, 0, 0.3, 1], l: [0, 0, 1, 1], o: [0.16, 1, 0.3, 1] }, SEG = {};
  Object.keys(EASE).forEach(function (k) { SEG[k] = M.curveSegs(EASE[k]); });
  var KEYS = {}; Object.keys(SEG).forEach(function (k) { KEYS[k] = M.toKeys(SEG[k]); });

  // [[t, 值, 到這一點的曲線], …]；h = 停住再跳；同一個時間寫兩次 = 直接換值
  function track(ks) {
    var out = [];
    for (var i = 1; i < ks.length; i++) if (ks[i][0] > ks[i - 1][0]) out.push({ t0: ks[i - 1][0], t1: ks[i][0], a: ks[i - 1][1], b: ks[i][1], c: ks[i][2] || "l" });
    return out;
  }
  function mix(a, b, k) { return a instanceof Array ? a.map(function (v, i) { return v + (b[i] - v) * k; }) : a + (b - a) * k; }
  function at(tr, t) {
    var s = tr[0];
    if (t <= s.t0) return s.a;
    for (var i = 0; i < tr.length; i++) if (t >= tr[i].t0) s = tr[i];
    if (t >= s.t1) return s.b;
    return s.c === "h" ? s.a : mix(s.a, s.b, M.evalSegs(SEG[s.c], (t - s.t0) / (s.t1 - s.t0)));
  }

  // ---- 形狀 ----
  function box(x0, y0, x1, y1, u) { return { u: u || "b", pts: [[x0, y0], [x1, y0], [x1, y1], [x0, y1]] }; }
  var FULL = box(-1.02, -1.02, 1.02, 1.02);
  function circle(r) { var k = 0.5523 * r; return { u: "r", pts: [[0, -r], [r, 0], [0, r], [-r, 0]], i: [[-k, 0], [0, -k], [k, 0], [0, k]], o: [[k, 0], [0, k], [-k, 0], [0, -k]] }; }
  function oval(r) { var c = circle(r); c.u = "b"; return c; }
  function star(r, n, q) { var p = []; for (var i = 0; i < n * 2; i++) { var a = i * Math.PI / n - Math.PI / 2, d = i % 2 ? r * q : r; p.push([Math.cos(a) * d, Math.sin(a) * d]); } return { u: "r", pts: p }; }
  function heart(r) {
    function s(l) { return l.map(function (p) { return [p[0] * r, p[1] * r]; }); }
    return { u: "r", pts: s([[0, -0.5], [1, -0.35], [0, 1], [-1, -0.35]]), i: s([[-0.15, -0.45], [0, -0.55], [0.35, -0.35], [0, 0.55]]), o: s([[0.15, -0.45], [0, 0.55], [-0.35, -0.35], [0, -0.55]]) };
  }
  function inset(a, b, c, d) { return { u: "i", pts: [[-1, -1, a, b], [1, -1, a, b], [1, 1, c, d], [-1, 1, c, d]] }; }

  // ---- 轉場 ----
  // adj：調整圖層的軌；groups：色塊；masks：露出後一段的形狀；move／fade：直接動圖層
  var L = [];
  function cam(id, name, adj, o) { L.push(Object.assign({ id: id, cat: "cam", name: name, dur: 0.8, adj: adj, tile: true, amt: true }, o)); }
  function half(v, w, rest) { return [[0, rest], [0.5, v, "a"], [0.5, w], [1, rest, "d"]]; }
  var Z = 1, P0 = [0, 0];
  cam("zoom-in", "推進", { zoom: half(2.4, 0.42, Z) });
  cam("zoom-out", "拉遠", { zoom: half(0.42, 2.4, Z) });
  cam("pan-left", "往左甩", { pos: half([-1, 0], [1, 0], P0) }, { dur: 0.7 });
  cam("pan-right", "往右甩", { pos: half([1, 0], [-1, 0], P0) }, { dur: 0.7 });
  cam("pan-up", "往上甩", { pos: half([0, -1], [0, 1], P0) }, { dur: 0.7 });
  cam("pan-down", "往下甩", { pos: half([0, 1], [0, -1], P0) }, { dur: 0.7 });
  cam("pan-diag", "斜角甩", { pos: half([-0.8, -0.8], [0.8, 0.8], P0) }, { dur: 0.7 });
  cam("roll-r", "順時針轉", { rot: half(70, -70, 0), zoom: half(1.4, 1.4, 1) });
  cam("roll-l", "逆時針轉", { rot: half(-70, 70, 0), zoom: half(1.4, 1.4, 1) });
  cam("spin-in", "旋轉推進", { rot: half(50, -50, 0), zoom: half(2.4, 0.5, 1) }, { dur: 0.9 });
  cam("lens", "魚眼推進", { lens: [[0, 0], [0.5, 130, "a"], [1, 0, "d"]], zoom: half(1.7, 0.7, 1) }, { dur: 0.9 });
  cam("shake", "撞擊震動", { pos: [[0, P0], [0.4, P0, "l"], [0.5, [0.05, -0.05], "l"], [0.57, [-0.045, 0.05], "l"], [0.64, [0.035, 0.03], "l"], [0.72, [-0.025, -0.03], "l"], [0.8, [0.015, 0.01], "l"], [1, P0, "d"]], zoom: [[0, 1], [0.4, 1.03, "a"], [0.5, 1.16, "a"], [1, 1, "d"]] }, { dur: 0.8 });

  function blur(id, name, adj, o) { L.push(Object.assign({ id: id, cat: "blur", name: name, dur: 0.7, adj: adj, amt: true }, o)); }
  blur("blur", "失焦", { blur: [[0, 0], [0.5, 70, "a"], [1, 0, "d"]] });
  blur("speed", "速度模糊", { dir: [[0, 0], [0.5, 160, "a"], [1, 0, "d"]], pos: half([-0.35, 0], [0.35, 0], P0) }, { tile: true, dur: 0.6 });
  blur("mosaic", "馬賽克", { mosaic: [[0, 0], [0.1, 0.25], [0.2, 0.5], [0.3, 0.72], [0.4, 0.9], [0.5, 1], [0.6, 0.9], [0.7, 0.72], [0.8, 0.5], [0.9, 0.25], [1, 0]] });

  function reveal(id, name, masks, o) { L.push(Object.assign({ id: id, cat: "mask", name: name, dur: 0.8, pair: true, masks: masks, feather: true }, o)); }
  function m(a, b, t0, t1) { return { a: a, b: b, t0: t0 || 0, t1: t1 || 1 }; }
  L.push({ id: "dissolve", cat: "mask", name: "交叉淡化", dur: 0.8, pair: true, fade: true });
  reveal("wipe-right", "往右擦", [m(box(-1.05, -1.05, -1.04, 1.05), box(-1.05, -1.05, 1.05, 1.05))]);
  reveal("wipe-left", "往左擦", [m(box(1.04, -1.05, 1.05, 1.05), box(-1.05, -1.05, 1.05, 1.05))]);
  reveal("wipe-up", "往上擦", [m(box(-1.05, 1.04, 1.05, 1.05), box(-1.05, -1.05, 1.05, 1.05))]);
  reveal("wipe-diag", "斜擦", [m({ u: "b", pts: [[-2.2, -1.05], [-1.05, -1.05], [-2.1, 1.05], [-2.2, 1.05]] }, { u: "b", pts: [[-2.2, -1.05], [2.1, -1.05], [1.05, 1.05], [-2.2, 1.05]] })]);
  reveal("split-h", "左右打開", [m(box(-0.002, -1.05, 0.002, 1.05), box(-1.05, -1.05, 1.05, 1.05))]);
  reveal("split-v", "上下打開", [m(box(-1.05, -0.002, 1.05, 0.002), box(-1.05, -1.05, 1.05, 1.05))]);
  reveal("iris", "圓形展開", [m(circle(0.002), circle(1.04))]);
  reveal("diamond", "菱形展開", [m(star(0.002, 2, 0.7071), star(1.75, 2, 0.7071))]);
  reveal("star", "星形展開", [m(star(0.002, 5, 0.45), star(2.9, 5, 0.45))], { dur: 1 });
  reveal("heart", "愛心展開", [m(heart(0.002), heart(2.6))], { dur: 1 });
  reveal("blinds", "百葉窗", seq(8, function (i) { var x = -1.02 + i * 0.255; return m(box(x, -1.05, x + 0.001, 1.05), box(x, -1.05, x + 0.258, 1.05), i * 0.05, 0.6 + i * 0.05); }));
  reveal("weave", "交錯條紋", seq(6, function (i) { var y = -1.02 + i * 0.34, L0 = i % 2 === 0; return m(L0 ? box(-1.05, y, -1.04, y + 0.343) : box(1.04, y, 1.05, y + 0.343), box(-1.05, y, 1.05, y + 0.343), i * 0.05, 0.7 + i * 0.06); }));
  function seq(n, f) { var a = []; for (var i = 0; i < n; i++) a.push(f(i)); return a; }

  function push(id, name, dir, both) { L.push({ id: id, cat: "push", name: name, dur: 0.7, pair: true, move: dir, both: both }); }
  push("push-left", "往左推", [-1, 0], true); push("push-right", "往右推", [1, 0], true); push("push-up", "往上推", [0, -1], true); push("push-down", "往下推", [0, 1], true);
  push("over-left", "蓋上來（左）", [-1, 0], false); push("over-up", "蓋上來（上）", [0, -1], false);

  function cover(id, name, cols, groups, o) { L.push(Object.assign({ id: id, cat: "cover", name: name, dur: 1, colors: cols, groups: groups }, o)); }
  var PAL = ["#e4572e", "#f3efe4", "#1d3557"];
  // 三片依序進來蓋住，再依序離開；最後進來的在最上面，也最先走
  function panels(path, from, to) { return seq(3, function (k) { var i = 2 - k; return { path: [path], c: i, pos: [[i * 0.08, from], [0.3 + i * 0.08, P0, "o"], [0.7 - i * 0.08, P0, "h"], [1 - i * 0.08, to, "s"]] }; }); }
  cover("panel-right", "色塊橫掃", PAL, panels(FULL, [-2.1, 0], [2.1, 0]));
  cover("panel-up", "色塊往上", PAL, panels(FULL, [0, 2.1], [0, -2.1]));
  cover("panel-diag", "斜角色塊", PAL, panels({ u: "b", pts: [[-1.04, -1.04], [1.55, -1.04], [1.04, 1.04], [-1.55, 1.04]] }, [-2.7, 0], [2.7, 0]));
  cover("curtain", "拉上布幕", [PAL[2], PAL[0]], [-1, 1].reduce(function (a, d) { return a.concat([0, 1].map(function (i) {
    return { path: [box(d < 0 ? -1.04 : -0.01, -1.04, d < 0 ? 0.01 : 1.04, 1.04)], c: i, pos: [[i ? 0 : 0.08, [d * 1.1, 0]], [i ? 0.36 : 0.44, P0, "o"], [i ? 0.6 : 0.52, P0, "h"], [i ? 1 : 0.9, [d * 1.1, 0], "s"]] };
  })); }, []));
  cover("stripes", "條紋穿過", PAL.slice(0, 2), seq(7, function (i) { var h = 2 / 7, d = i % 2 ? 1 : -1; return { path: [box(-1.04, -h / 2 - 0.01, 1.04, h / 2 + 0.01)], c: i % 2, pos: [[i * 0.03, [d * 2.1, -1 + h * (i + 0.5)]], [0.3 + i * 0.03, [0, -1 + h * (i + 0.5)], "o"], [0.52 + i * 0.03, [0, -1 + h * (i + 0.5)], "h"], [0.82 + i * 0.03, [-d * 2.1, -1 + h * (i + 0.5)], "s"]] }; }));
  cover("slats", "直條翻面", PAL.slice(0, 1), seq(10, function (i) { return { path: [box(-0.103, -1.04, 0.103, 1.04)], c: 0, at: [-0.9 + i * 0.2, 0], scale: [[i * 0.025, [0, 1]], [0.25 + i * 0.025, [1, 1], "s"], [0.52 + i * 0.025, [1, 1], "h"], [0.77 + i * 0.025, [0, 1], "s"]] }; }));
  cover("tiles", "格子拼滿", PAL.slice(0, 2), seq(24, function (i) { var x = i % 6, y = Math.floor(i / 6), q = (x + y) / 8 * 0.18; return { path: [box(-0.17, -0.255, 0.17, 0.255)], c: (x + y) % 2, at: [-1 + (x + 0.5) / 3, -1 + (y + 0.5) / 2], scale: [[q, P0], [0.26 + q, [1, 1], "o"], [0.54 + q, [1, 1], "h"], [0.8 + q, P0, "s"]] }; }));
  cover("circles", "圓形爆開", PAL, seq(3, function (k) { var i = 2 - k; return { path: [circle(1.05)], c: i, scale: [[i * 0.08, P0], [0.32 + i * 0.08, [1, 1], "s"], [0.68 - i * 0.08, [1, 1], "h"], [1 - i * 0.08, P0, "s"]] }; }));
  cover("brush", "斜刷", PAL.slice(0, 2), seq(5, function (i) {
    var a = -20 * Math.PI / 180, off = (i - 2) * 0.42, d = i % 2 ? 1 : -1, c = [-Math.sin(a) * off, Math.cos(a) * off], f = [c[0] + Math.cos(a) * 2.3 * d, c[1] + Math.sin(a) * 2.3 * d], g = [c[0] - Math.cos(a) * 2.3 * d, c[1] - Math.sin(a) * 2.3 * d];
    return { path: [box(-1.15, -0.22, 1.15, 0.22, "r")], pu: "r", c: i % 2, rot: -20, pos: [[i * 0.04, f], [0.32 + i * 0.03, c, "o"], [0.54 + i * 0.02, c, "h"], [0.84 + i * 0.04, g, "s"]] };
  }));

  function light(id, name, o) { L.push(Object.assign({ id: id, cat: "light", name: name, dur: 0.6 }, o)); }
  light("flash", "白閃", { colors: ["#ffffff"], groups: [{ path: [FULL], c: 0 }], op: [[0, 0], [0.5, 100, "a"], [1, 0, "d"]] });
  light("dip", "黑場", { dur: 1, colors: ["#000000"], groups: [{ path: [FULL], c: 0 }], op: [[0, 0], [0.45, 100, "s"], [0.55, 100, "h"], [1, 0, "s"]] });
  light("burn", "過曝", { amt: true, adj: { expo: [[0, 0], [0.5, 5, "a"], [1, 0, "d"]], blur: [[0, 0], [0.5, 30, "a"], [1, 0, "d"]] } });
  light("leak", "漏光", { dur: 1.1, colors: ["#ff7a1a", "#ffd166", "#e63946"], blend: "SCREEN", soft: 0.16, adj: { expo: [[0, 0], [0.5, 2.5, "a"], [1, 0, "d"]] }, op: [[0, 0], [0.4, 100, "s"], [0.6, 100, "h"], [1, 0, "s"]],
    groups: [{ path: [circle(0.45)], c: 1, pos: [[0, [-1.2, 0.3]], [1, [1, -0.2], "s"]] }, { path: [circle(0.7)], c: 0, pos: [[0, [-1.8, -0.4]], [1, [1.2, 0.4], "s"]] }, { path: [circle(0.8)], c: 2, pos: [[0, [1.8, 0.8]], [1, [-1, -0.6], "s"]] }] });

  function glitch(id, name, o) { L.push(Object.assign({ id: id, cat: "glitch", name: name, dur: 0.6 }, o)); }
  glitch("glitch", "訊號故障", { amt: true, tile: true, colors: ["#19e3ff", "#ff2e63", "#f7f7f7"],
    adj: { warp: [[0, 0], [0.18, 45, "h"], [0.28, 10, "h"], [0.38, 130, "h"], [0.5, 220, "h"], [0.6, 60, "h"], [0.68, 140, "h"], [0.78, 0, "h"], [1, 0, "h"]], pos: [[0, P0], [0.18, [0.03, 0], "h"], [0.28, [-0.02, 0.01], "h"], [0.38, [0.06, -0.03], "h"], [0.5, [-0.08, 0.04], "h"], [0.6, [0.04, 0], "h"], [0.68, [-0.03, 0], "h"], [0.78, P0, "h"], [1, P0, "h"]] },
    groups: seq(5, function (i) { var on = 0.2 + i * 0.09, y = [-0.55, 0.32, -0.1, 0.7, -0.8][i]; return { path: [box(-0.3 - i * 0.14, -0.03, 0.3 + i * 0.14, 0.03)], c: i % 3, at: [[-0.5, 0.4, 0.1, -0.2, 0.6][i], y], op: [[0, 0], [on, 100, "h"], [on + 0.08, 0, "h"], [on + 0.2, 100, "h"], [on + 0.26, 0, "h"], [1, 0, "h"]] }; }) });
  glitch("crt", "電視關機", { dur: 0.7, tile: false, adj: { sy: [[0, 1], [0.32, 0.012, "a"], [0.5, 0.012, "l"], [0.68, 0.012, "l"], [1, 1, "o"]], sx: [[0, 1], [0.32, 1, "l"], [0.5, 0.02, "a"], [0.68, 1, "d"], [1, 1, "l"]], expo: [[0, 0], [0.32, 3, "a"], [0.68, 3, "l"], [1, 0, "d"]] } });
  glitch("static", "雜訊畫面", { colors: ["#808080"], noise: 100, groups: [{ path: [FULL], c: 0 }], op: [[0, 0], [0.22, 60, "h"], [0.3, 0, "h"], [0.38, 100, "h"], [0.62, 0, "h"], [0.7, 50, "h"], [0.76, 0, "h"], [1, 0, "h"]] });

  // ---- 疊加：蓋在整段上面 ----
  var RND = "posterizeTime(12);seedRandom(index*100+SEED,false);", V = [];
  function over(id, name, o) { V.push(Object.assign({ id: id, name: name, dur: 3, over: true }, o)); }
  var INK = ["#000000"];
  over("grain", "底片顆粒", { still: { noise: 9 }, amt: true });
  over("scratch", "刮痕", { colors: ["#ffffff"], op1: 45, groups: seq(3, function (i) { return { path: [box(-0.0012, -1.02, 0.0012, 1.02)], c: 0, rnd: "scratch", seed: i + 1 }; }) });
  over("dust", "灰塵", { colors: ["#ffffff"], op1: 70, groups: seq(6, function (i) { return { path: [star(0.004 + i % 3 * 0.003, 3 + i % 3, 0.4)], c: 0, rnd: "dust", seed: i + 10 }; }) });
  over("leaks", "漏光", { colors: ["#ff7a1a", "#ffb347", "#c1272d"], blend: "SCREEN", soft: 0.2, op1: 70, groups: seq(3, function (i) { return { path: [circle(0.5)], c: i, at: [[-1, 0.8], [1.05, -0.5], [-0.6, -1.1]][i], rnd: "drift", seed: i + 20 }; }) });
  over("vignette", "暗角", { colors: INK, soft: 0.42, op1: 80, amt: true, groups: [{ path: [box(-1.8, -1.8, 1.8, 1.8), oval(1.12)], c: 0 }] });
  over("bars", "電影黑邊", { colors: INK, groups: [{ bars: 2.39, c: 0 }] });
  over("frame", "白框", { colors: ["#f6f3ec"], groups: [{ path: [box(-1.02, -1.02, 1.02, 1.02), inset(0.05, 0.05, 0.05, 0.05)], c: 0 }] });
  over("polaroid", "拍立得", { colors: ["#f6f3ec"], groups: [{ path: [box(-1.02, -1.02, 1.02, 1.02), inset(0.07, 0.07, 0.07, 0.24)], c: 0 }] });
  over("finder", "攝影機取景", { colors: ["#ffffff", "#ff3b30"], groups: [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(function (s) {
    var a = 0.07, w = 0.006, l = 0.1; return { path: [{ u: "i", pts: [[s[0], s[1], a, a], [s[0], s[1], a + l, a], [s[0], s[1], a + l, a + w], [s[0], s[1], a + w, a + w], [s[0], s[1], a + w, a + l], [s[0], s[1], a, a + l]] }], c: 0 };
  }).concat([{ path: [circle(0.014)], c: 1, at: [-0.84, -0.74], rnd: "blink", seed: 1 }]) });
  function tone(id, name, k, w, amt, expo) { over(id, name, { still: { tint: [k, w, amt], expo: expo }, amt: true, tone: true }); }
  tone("bw", "黑白", "#000000", "#ffffff", 100); tone("sepia", "老照片", "#1d120a", "#f7e2bd", 85); tone("warm", "暖調", "#2a0f08", "#ffe3b0", 38);
  tone("cool", "冷調", "#03183a", "#bcdcff", 58); tone("fade", "褪色", "#33333d", "#efe9dc", 45); tone("night", "夜色", "#020618", "#7fa6e6", 65, -0.8);

  var EXPR = {
    scratch: { pos: RND + "x=random(-0.95,0.95)*thisComp.width/2;[x,value[1]]", op: RND + "random()<0.35?random(30,100):0" },
    dust: { pos: RND + "[random(-0.95,0.95)*thisComp.width/2,random(-0.95,0.95)*thisComp.height/2]", op: RND + "random()<0.4?100:0" },
    drift: { pos: "s=SEED;value+[Math.sin(time*0.7+s)*thisComp.width*0.12,Math.cos(time*0.5+s*2)*thisComp.height*0.12]", op: "55+45*Math.sin(time*0.9+SEED)" },
    blink: { op: "(time%1)<0.55?100:0" }
  };

  var CATS = [["cam", "鏡頭"], ["mask", "露出"], ["push", "推移"], ["cover", "色塊"], ["blur", "模糊"], ["light", "光"], ["glitch", "故障"]];
  function find(id) { id = String(id).replace(/^(trans|over):/, ""); return L.concat(V).filter(function (x) { return x.id === id; })[0] || null; }
  function hex(c, d) { return /^#[0-9a-f]{6}$/i.test(c) ? c : d; }
  function rgb(h) { var n = parseInt(h.slice(1), 16); return [(n >> 16 & 255) / 255, (n >> 8 & 255) / 255, (n & 255) / 255]; }
  var REST = { zoom: 1, sx: 1, sy: 1, pos: [0, 0] };

  // 強度：把離開原狀的量放大或縮小
  function scaleTrack(p, ks, k) {
    var r = REST[p] || 0;
    return ks.map(function (q) {
      var v = q[1];
      if (p === "pos") v = [clamp(v[0] * k, -1, 1), clamp(v[1] * k, -1, 1)];
      else if (p === "zoom") v = clamp(Math.pow(v, k), 0.4, 6);
      else if (p === "rot") v = clamp(v * k, -90, 90);
      else if (p === "lens") v = clamp(v * k, 0, 150);
      else if (p === "mosaic") v = clamp(v * k, 0, 1.5);
      else v = r + (v - r) * k;
      return [q[0], v, q[2]];
    });
  }

  function build(id, o) {
    var d = typeof id === "string" ? find(id) : id;
    if (!d) return null;
    o = o || {};
    var k = d.amt ? clamp(num(o.amount, 100), 20, 200) / 100 : 1, cols = (d.colors || []).map(function (c, i) { return hex((o.colors || [])[i], c); });
    var s = { id: d.id, name: d.name, over: !!d.over, pair: !!d.pair, dur: clamp(num(o.dur, d.dur), 0.1, 6) };
    if (d.adj) { s.adj = {}; s.tile = !!d.tile; Object.keys(d.adj).forEach(function (p) { s.adj[p] = track(scaleTrack(p, d.adj[p], k)); }); }
    if (d.still) { s.still = {}; if (d.still.noise) s.still.noise = d.still.noise * k; if (d.still.tint) s.still.tint = [d.still.tint[0], d.still.tint[1], Math.min(100, d.still.tint[2] * k)]; if (d.still.expo) s.still.expo = d.still.expo * k; }
    if (d.groups) {
      s.blend = d.blend; s.soft = d.soft; s.noise = d.noise; if (d.op) s.op = track(d.op);
      s.op1 = d.op1 === undefined ? 100 : Math.min(100, d.op1 * k);
      s.groups = d.groups.map(function (g) {
        var q = { c: cols[g.c], path: g.path, bars: g.bars, pu: g.pu || "b", at: g.at, rot: g.rot, rnd: g.rnd, seed: g.seed };
        ["pos", "scale", "op"].forEach(function (p) { if (g[p]) q[p] = track(g[p]); });
        return q;
      });
    }
    if (d.masks) { s.masks = d.masks; s.feather = clamp(num(o.feather, 0), 0, 500); }
    if (d.fade) s.fade = true;
    if (d.move) { s.move = d.move; s.both = d.both; }
    return s;
  }
  // 主機端：附上關鍵影格和表達式
  function hostSpec(s) {
    var h = JSON.parse(JSON.stringify(s)); h.ease = KEYS;
    if (h.still && h.still.tint) h.still.tint = [rgb(h.still.tint[0]), rgb(h.still.tint[1]), h.still.tint[2]];
    (h.groups || []).forEach(function (g) {
      g.c = rgb(g.c);
      if (g.rnd) { g.ex = {}; Object.keys(EXPR[g.rnd]).forEach(function (p) { g.ex[p] = EXPR[g.rnd][p].replace(/SEED/g, String(g.seed)); }); }
    });
    return h;
  }

  // 座標換算（AE 端有一份一樣的）
  function pt(u, p, W, H) {
    if (u === "r") { var R = Math.sqrt(W * W + H * H) / 2; return [p[0] * R, p[1] * R]; }
    if (u === "i") { var m0 = Math.min(W, H); return [p[0] * (W / 2 - p[2] * m0), p[1] * (H / 2 - p[3] * m0)]; }
    return [p[0] * W / 2, p[1] * H / 2];
  }

  var api = { TRANS: L, OVERS: V, CATS: CATS, find: find, build: build, hostSpec: hostSpec, at: at, pt: pt, mix: mix, SEG: SEG };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  root.FXLabTransCore = api;
})(typeof window !== "undefined" ? window : this);
