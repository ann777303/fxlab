/*
 * FX Lab — 1.8「動態」分頁：動態庫、場景模板、即時預覽、曲線編輯、一鍵套用
 * 計算都在 js/motioncore.js，AE 端在 jsx/motion.jsx。
 */
(function () {
  "use strict";
  var UI = window.FXLabUI, C = window.FXLabMotionCore, host = window.FXLabMotionHost, TC = window.FXLabTransCore, TV = window.FXLabTransView, thost = window.FXLabTransHost, page = document.getElementById("tab-motion");
  if (!UI || !C || !TC || !page) return;
  var el = UI.el, DPR = Math.min(2, window.devicePixelRatio || 1), still = window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;

  var css = document.createElement("style");
  css.textContent =
    ".mt-seg{display:flex;gap:4px;margin-bottom:8px}.mt-seg button{flex:1;margin:0;padding:4px 0;white-space:nowrap;background:transparent;color:var(--muted);border:1px solid var(--line)}" +
    ".mt-seg button[aria-pressed=true]{background:var(--panel-2);color:var(--text);border-color:var(--muted)}" +
    ".mt-stage{position:sticky;top:-8px;z-index:2;background:var(--bg);padding:8px 0;margin:-8px 0 0}" +
    ".mt-stage canvas{display:block;width:100%;border-radius:4px}.mt-stage .mt-view{cursor:pointer}.mt-stage .mt-line{margin-top:4px}" +
    ".mt-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(68px,1fr));gap:4px;margin-bottom:12px}" +
    ".mt-grid.wide{grid-template-columns:repeat(auto-fill,minmax(92px,1fr))}" +
    ".mt-tile{margin:0;padding:4px;background:transparent;border:1px solid transparent;color:var(--muted);font-size:11px;min-width:0}" +
    ".mt-tile canvas{display:block;width:100%;border-radius:3px;margin-bottom:4px}.mt-tile span{display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}" +
    ".mt-tile:hover{color:var(--text)}.mt-tile[aria-pressed=true]{border-color:var(--accent);color:var(--text)}" +
    ".mt-set{border-top:1px solid var(--line);padding:8px 0}.mt-set h3{margin:0 0 8px;font-size:12px;font-weight:600}" +
    ".mt-set .ctrl{grid-template-columns:64px minmax(0,1fr) 44px}.mt-set .ctrl input[type=text]{grid-column:2/4}.mt-set .ctrl input[type=color]{grid-column:2/4;height:24px}" +
    ".mt-cats{display:flex;flex-wrap:wrap;gap:0 4px;margin:0 0 8px}.mt-cats button{width:auto;margin:0;min-height:28px;padding:0 6px;background:transparent;color:var(--muted)}.mt-cats button:hover{color:var(--text)}.mt-cats button[aria-pressed=true]{color:var(--text);background:var(--panel-2)}" +
    ".mt-cols .mt-two{grid-column:2/4}.mt-set .mt-cols input[type=color]{margin:0;flex:1}" +
    ".mt-hint{color:var(--muted);font-size:11px;margin:4px 0}" +
    ".mt-curves{display:grid;grid-template-columns:repeat(auto-fill,minmax(52px,1fr));gap:4px;margin:8px 0}" +
    ".mt-editor{display:block;width:100%;border-radius:4px;touch-action:none;cursor:default}" +
    ".mt-two{display:flex;gap:8px}.mt-two>*{flex:1;margin-top:8px}" +
    ".mt-bar{position:sticky;bottom:-8px;background:var(--bg);padding:8px 0;margin-bottom:-8px;border-top:1px solid var(--line);display:flex;gap:8px;z-index:2}.mt-bar button{margin:0}.mt-bar .ghost{width:auto;flex:none}" +
    "button:focus-visible,input:focus-visible,select:focus-visible,canvas:focus-visible{outline:2px solid var(--accent);outline-offset:1px}";
  document.head.appendChild(css);

  var root = getComputedStyle(document.documentElement);
  function tok(n) { return root.getPropertyValue(n).trim(); }
  var COL = { bg: "#17181a", line: tok("--line"), text: tok("--text"), muted: tok("--muted"), accent: tok("--accent"), ink: "#ece7dc", key: "#e5b94e" };

  // ---- 狀態 ----
  var STORE = "fxlab.motion";
  var S = { kind: "in", id: { "in": "up", out: "o-up", hit: "e-pulse", scene: "title", trans: "zoom-in", over: "grain" }, tcat: "cam", set: {}, stagger: 3, order: "layer", start: "cti", blur: false, scene: {}, newComp: "", mine: [] };
  try { var sv = JSON.parse(localStorage.getItem(STORE)); if (sv) Object.keys(S).forEach(function (k) { if (sv[k] !== undefined) S[k] = k === "id" ? Object.assign(S.id, sv.id) : sv[k]; }); } catch (e) {}
  function save() { localStorage.setItem(STORE, JSON.stringify(S)); }

  function alt() { return S.kind === "trans" || S.kind === "over"; }
  function cur() { if (alt()) return TC.find(S.id[S.kind]); return S.kind === "scene" ? C.find(C.SCENES, S.id.scene) : C.find(C.MOTIONS, S.id[S.kind]); }
  function setOf(m) {
    if (alt()) return S.set["t:" + m.id] || (S.set["t:" + m.id] = { dur: m.dur, amount: 100, feather: 0, colors: (m.colors || []).slice() });
    if (!S.set[m.id]) S.set[m.id] = { dur: m.dur, amount: m.amt ? m.amt.value : undefined, curve: m.curve };
    return S.set[m.id];
  }
  var job = null, sceneSpec = null, trans = null, t0 = 0, playing = !still;
  function rebuild() {
    var m = cur(); trans = null;
    if (alt()) { trans = TC.build(m, setOf(m)); job = null; sceneSpec = null; }
    else if (S.kind === "scene") { sceneSpec = specFor(m, S.scene[m.id]); job = null; }
    else { var v = setOf(m); job = C.makeJob(m, { dur: v.dur, amount: v.amount, curve: v.curve }); sceneSpec = null; }
    save(); dirty = true;
  }
  // 照片輪播在預覽裡用三張假照片
  function specFor(m, p) {
    var s = C.buildScene(m.id, p);
    if (s.photos) {
      s.layers = [["#3f6f63", 0], ["#c98b3a", 1], ["#5a7f9e", 2]].map(function (c) {
        return { type: "rect", photo: true, name: "", x: 0, y: 0, w: 1500 * s.photos.fit, h: 1000 * s.photos.fit, ax: 0.5, ay: 0.5, color: c[0], opacity: 100, rotation: 0, t: c[1] * s.photos.each, d: s.photos.each, "in": s.photos["in"], out: s.photos.out };
      });
      s.dur = s.photos.each * 3;
    }
    return s;
  }

  // ================= 畫圖 =================
  function fit(cv, ratio) {
    var w = cv.clientWidth, h = Math.round(w * ratio);
    if (!w) return null;
    if (cv.width !== Math.round(w * DPR) || cv.height !== Math.round(h * DPR)) { cv.width = Math.round(w * DPR); cv.height = Math.round(h * DPR); }
    var x = cv.getContext("2d");
    x.setTransform(DPR, 0, 0, DPR, 0, 0); x.clearRect(0, 0, w, h);
    return { x: x, w: w, h: h };
  }
  function rrect(x, a, b, w, h, r) {
    r = Math.max(0, Math.min(r, Math.abs(w) / 2, Math.abs(h) / 2));
    x.beginPath(); x.moveTo(a + r, b); x.arcTo(a + w, b, a + w, b + h, r); x.arcTo(a + w, b + h, a, b + h, r); x.arcTo(a, b + h, a, b, r); x.arcTo(a, b, a + w, b, r); x.closePath();
  }
  // 擦除：和 AE 的 Linear Wipe 同一個方向定義（0° 往上、90° 往右）
  function wipeClip(x, c, deg, l, t, w, h) {
    var a = deg * Math.PI / 180, dx = Math.sin(a), dy = -Math.cos(a), ps = [[l, t], [l + w, t], [l + w, t + h], [l, t + h]].map(function (p) { return p[0] * dx + p[1] * dy; });
    var mn = Math.min.apply(null, ps), mx = Math.max.apply(null, ps), cut = mn + (mx - mn) * c / 100, R = 1e4;
    x.beginPath();
    x.moveTo(dx * cut - dy * R, dy * cut + dx * R); x.lineTo(dx * cut + dy * R, dy * cut - dx * R);
    x.lineTo(dx * (cut + R) + dy * R, dy * (cut + R) - dx * R); x.lineTo(dx * (cut + R) - dy * R, dy * (cut + R) + dx * R); x.closePath(); x.clip();
  }
  function withState(x, st, px, py, unit, box, draw) {
    if (st.o <= 0.001 || Math.abs(st.sx) < 1e-4 || Math.abs(st.sy) < 1e-4) return;
    x.save();
    x.globalAlpha *= C.clamp(st.o, 0, 1);
    x.translate(px + st.x * unit, py + st.y * unit); x.rotate(st.r * Math.PI / 180); x.scale(st.sx, st.sy);
    if (st.blur > 0.3) x.filter = "blur(" + (st.blur * unit * DPR * 0.5).toFixed(1) + "px)";
    if (st.wipe > 0) wipeClip(x, st.wipe, st.angle, box[0], box[1], box[2], box[3]);
    draw(); x.restore();
  }
  var REST = { x: 0, y: 0, sx: 1, sy: 1, r: 0, o: 1, wipe: 0, angle: 0, blur: 0 };
  function fresh() { var o = {}; for (var k in REST) o[k] = REST[k]; return o; }

  function block(x, st, px, py, size, unit, color, glyph) {
    withState(x, st, px, py, unit, [-size / 2, -size / 2, size, size], function () {
      x.fillStyle = color; rrect(x, -size / 2, -size / 2, size, size, size * 0.12); x.fill();
      if (glyph) { x.fillStyle = COL.bg; x.font = "600 " + Math.round(size * 0.5) + "px 'Segoe UI','Microsoft JhengHei',sans-serif"; x.textAlign = "center"; x.textBaseline = "middle"; x.fillText(glyph, 0, size * 0.04); }
    });
  }
  var MARK = ["動", "態", "庫"];
  var LEAD = 0.45;                                  // 轉場前後各留一點原本的畫面
  function total() { return trans ? (trans.over ? 3 : trans.dur + LEAD * 2) : sceneSpec ? sceneSpec.dur : job.dur + 2 * step(); }
  function step() { return S.stagger / 24; }

  function drawScene(x, w, h, spec, t) {
    var W = 1920, H = W * h / w, u = w / W, s = spec.fill ? 1 : Math.min(1, W / spec.box[0], H / spec.box[1]);
    if (spec.box[1] >= 1080) s = Math.min(W / spec.box[0], H / spec.box[1]);
    x.save(); x.beginPath(); x.rect(0, 0, w, h); x.clip();
    spec.layers.forEach(function (L) {
      var q = t - L.t;
      if (q < 0 || q > L.d + 1e-4) return;
      var st = fresh();
      if (L["in"]) C.stateAt(L["in"], q - L["in"].t, st);
      if (L.hit) C.stateAt(L.hit, q - L.hit.t, st);
      if (L.out) C.stateAt(L.out, q - (L.d - L.out.dur - L.out.t), st);
      st.o *= L.opacity / 100; st.r += L.rotation;
      var k = s * u, px = L.x === "left" ? 0 : L.x === "right" ? w : w / 2 + L.x * k, py = h / 2 + L.y * k;
      if (L.type === "text") {
        var fs = L.size * k;
        x.font = "600 " + fs + "px 'Segoe UI','Microsoft JhengHei',sans-serif";
        var tw = x.measureText(L.text).width, ox = L.align === "left" ? tw / 2 : L.align === "right" ? -tw / 2 : 0, oy = -fs * 0.36;
        withState(x, st, px + ox, py + oy, k, [-tw / 2, -fs * 0.6, tw, fs * 1.2], function () {
          x.font = "600 " + fs + "px 'Segoe UI','Microsoft JhengHei',sans-serif"; x.textAlign = "center"; x.textBaseline = "alphabetic"; x.fillStyle = L.color; x.fillText(L.text, 0, -oy);
        });
      } else {
        var bw = L.w === "full" ? w : L.w * k, bh = L.h === "full" ? h : L.h * k, l = -L.ax * bw, tp = -L.ay * bh;
        withState(x, st, px, py, k, [l, tp, bw, bh], function () {
          x.fillStyle = L.color;
          if (L.type === "ellipse") { x.beginPath(); x.ellipse(l + bw / 2, tp + bh / 2, bw / 2, bh / 2, 0, 0, 7); x.fill(); }
          else { rrect(x, l, tp, bw, bh, (L.radius || 0) * k); x.fill(); }
          if (L.photo) { x.fillStyle = "rgba(255,255,255,.28)"; x.beginPath(); x.moveTo(l, tp + bh); x.lineTo(l + bw * 0.36, tp + bh * 0.45); x.lineTo(l + bw * 0.62, tp + bh * 0.8); x.lineTo(l + bw * 0.76, tp + bh * 0.62); x.lineTo(l + bw, tp + bh); x.fill(); }
        });
      }
    });
    x.restore();
  }

  function drawStage(t) {
    var g = fit(view, trans ? 0.5625 : 0.5); if (!g) return;
    var x = g.x;
    line.hidden = !!(trans && trans.over);
    if (trans) { TV.draw(x, g.w, g.h, trans, C.clamp((t - LEAD) / trans.dur, 0, 1), t); drawCut(t); return; }
    x.fillStyle = COL.bg; x.fillRect(0, 0, g.w, g.h);
    if (sceneSpec) drawScene(x, g.w, g.h, sceneSpec, t);
    else {
      var z = Math.min(g.w * 0.17, g.h * 0.4), gap = z * 1.35, unit = g.w / 1920 * 1.6;
      x.save(); x.beginPath(); x.rect(0, 0, g.w, g.h); x.clip();
      for (var i = 0; i < 3; i++) block(x, C.stateAt(job, t - i * step(), fresh()), g.w / 2 + (i - 1) * gap, g.h / 2, z, unit, i === 1 ? COL.accent : COL.ink, MARK[i]);
      x.restore();
    }
    drawLine(t);
  }

  // 轉場的時間軸：前一段、後一段、轉場
  function drawCut(t) {
    var w = line.clientWidth; if (!w || trans.over) return;
    var g = fit(line, 33 / w), x = g.x, T = total(), X = function (s) { return 6 + s / T * (w - 12); }, a = LEAD, b = LEAD + trans.dur, m = LEAD + trans.dur / 2;
    x.fillStyle = COL.line;
    x.fillRect(X(0), 14, X(trans.pair ? b : m) - X(0) - 1, 5); x.fillRect(X(trans.pair ? a : m) + 1, trans.pair ? 23 : 14, X(T) - X(trans.pair ? a : m), 5);
    x.fillStyle = COL.key; x.fillRect(X(a), 5, X(b) - X(a), 5);
    x.fillStyle = COL.accent; x.fillRect(X(Math.min(t, T)) - 0.75, 0, 1.5, g.h);
  }

  // 預覽下方的小時間軸：真的會寫進 AE 的關鍵影格位置
  function drawLine(t) {
    var rows = [];
    if (sceneSpec) sceneSpec.layers.forEach(function (L) {
      var ks = [];
      function put(j, s) { if (j) j.tracks.forEach(function (tr) { tr.keys.forEach(function (k) { ks.push(s + (tr.t0 + k.t * (tr.t1 - tr.t0)) * j.dur); }); }); }
      put(L["in"], L.t + (L["in"] ? L["in"].t : 0)); put(L.hit, L.t + (L.hit ? L.hit.t : 0)); if (L.out) put(L.out, L.t + L.d - L.out.dur - L.out.t);
      rows.unshift({ a: L.t, b: L.t + L.d, k: ks });
    });
    else for (var i = 0; i < 3; i++) {
      var ks = [];
      job.tracks.forEach(function (tr) { tr.keys.forEach(function (k) { ks.push(i * step() + (tr.t0 + k.t * (tr.t1 - tr.t0)) * job.dur); }); });
      rows.push({ a: job.kind === "in" ? i * step() : 0, b: job.kind === "out" ? i * step() + job.dur : total(), k: ks });
    }
    rows = rows.slice(0, 10);
    var rh = 9, w = line.clientWidth; if (!w) return;
    var g = fit(line, (rows.length * rh + 6) / w), x = g.x, T = total(), pad = 6, X = function (s) { return pad + s / T * (w - pad * 2); };
    rows.forEach(function (r, i) {
      var y = 3 + i * rh + rh / 2;
      x.fillStyle = COL.line; x.fillRect(X(r.a), y - 2.5, Math.max(1, X(r.b) - X(r.a)), 5);
      x.fillStyle = COL.key;
      r.k.forEach(function (k) { var a = X(k); x.beginPath(); x.moveTo(a, y - 3.5); x.lineTo(a + 3.5, y); x.lineTo(a, y + 3.5); x.lineTo(a - 3.5, y); x.fill(); });
    });
    x.fillStyle = COL.accent; x.fillRect(X(Math.min(t, T)) - 0.75, 0, 1.5, g.h);
  }

  function drawTile(tl, t) {
    var g = fit(tl.cv, tl.scene || tl.trans ? 0.5625 : 0.7); if (!g) return;
    g.x.fillStyle = COL.bg; g.x.fillRect(0, 0, g.w, g.h);
    if (tl.trans) { var q = tl.trans, L0 = q.over ? 0 : 0.25, s0 = t === null ? 0 : t % (q.over ? 3 : q.dur + 0.5); TV.draw(g.x, g.w, g.h, q, t === null ? tl.poseAt : C.clamp((s0 - L0) / q.dur, 0, 1), t === null ? 0.4 : s0); return; }
    if (tl.scene) { drawScene(g.x, g.w, g.h, tl.spec, t === null ? tl.spec.dur * (tl.id === "blocks" ? 0.36 : 0.5) : t % tl.spec.dur); return; }
    var z = Math.min(g.w, g.h) * 0.42, u = g.w / 900, cx = g.w / 2, cy = g.h / 2;
    g.x.save(); g.x.beginPath(); g.x.rect(0, 0, g.w, g.h); g.x.clip();
    if (t === null) {
      // 淡淡的是原位，實心的是動到一半的樣子
      g.x.globalAlpha = 0.22; block(g.x, fresh(), cx, cy, z, u, COL.ink); g.x.globalAlpha = 1;
      var j = tl.pose || (tl.pose = C.makeJob(tl.id, { curve: "linear" })), hit = j.kind === "hit";
      var st = C.stateAt(j, j.dur * (hit ? 0.17 : 0.5), fresh());
      if (st.o < 0.45) st.o = 0.45;
      block(g.x, st, cx, cy, z, u, COL.ink);
    } else block(g.x, C.stateAt(tl.job, (t % (tl.job.dur + 0.7)), fresh()), cx, cy, z, u, COL.ink);
    g.x.restore();
  }

  // ================= 版面 =================
  var seg = el("div", "mt-seg"), KINDS = [["in", "進場"], ["out", "退場"], ["hit", "強調"], ["trans", "轉場"], ["over", "疊加"], ["scene", "場景"]];
  KINDS.forEach(function (k) {
    var b = el("button", null, k[1]); b._k = k[0];
    b.addEventListener("click", function () { S.kind = k[0]; refresh(); });
    seg.appendChild(b);
  });
  var stage = el("div", "mt-stage"), view = el("canvas", "mt-view"), line = el("canvas", "mt-line");
  view.title = "點一下暫停或播放"; view.tabIndex = 0; view.setAttribute("role", "button"); view.setAttribute("aria-label", "預覽，點一下暫停或播放");
  function toggle() { playing = !playing; if (playing) t0 = performance.now(); else dirty = true; }
  view.addEventListener("click", toggle);
  view.addEventListener("keydown", function (e) { if (e.key === " " || e.key === "Enter") { e.preventDefault(); toggle(); } });
  stage.appendChild(view); stage.appendChild(line);
  var grid = el("div", "mt-grid"), sets = el("div"), bar = el("div", "mt-bar"), btnGo = el("button"), btnRm = el("button", "ghost", "移除動態");
  bar.appendChild(btnGo); bar.appendChild(btnRm);
  [seg, stage, grid, sets, bar].forEach(function (n) { page.appendChild(n); });

  // 轉場分類
  var cats = el("div", "mt-cats"); cats.setAttribute("role", "group"); cats.setAttribute("aria-label", "轉場分類");
  TC.CATS.forEach(function (c) {
    var b = el("button", null, c[1]); b._c = c[0];
    b.addEventListener("click", function () { S.tcat = c[0]; S.id.trans = TC.TRANS.filter(function (t) { return t.cat === c[0]; })[0].id; refresh(); });
    cats.appendChild(b);
  });
  page.insertBefore(cats, grid);

  var tiles = [], hover = null, dirty = true;
  function buildGrid() {
    grid.innerHTML = ""; tiles = []; hover = null;
    var scene = S.kind === "scene";
    grid.className = "mt-grid" + (scene || alt() ? " wide" : "");
    (S.kind === "trans" ? TC.TRANS.filter(function (t) { return t.cat === S.tcat; }) : S.kind === "over" ? TC.OVERS : scene ? C.SCENES : C.MOTIONS.filter(function (m) { return m.kind === S.kind; })).forEach(function (m) {
      var b = el("button", "mt-tile"), cv = el("canvas"), tl = { id: m.id, cv: cv, scene: scene };
      if (alt()) { tl.trans = TC.build(m); tl.poseAt = /iris|diamond|star|heart/.test(m.id) ? 0.34 : { cover: 0.22, cam: 0.38, light: 0.36, blur: 0.4, glitch: 0.42 }[m.cat] || 0.45; } else if (scene) tl.spec = specFor(m); else tl.job = C.makeJob(m);
      b.appendChild(cv); b.appendChild(el("span", null, m.name));
      b.title = m.desc || m.name; b._id = m.id;
      b.addEventListener("click", function () { S.id[S.kind] = m.id; t0 = performance.now(); refresh(true); });
      b.addEventListener("mouseenter", function () { tl.start = performance.now(); hover = tl; });
      b.addEventListener("mouseleave", function () { if (hover === tl) hover = null; drawTile(tl, null); });
      grid.appendChild(b); tiles.push(tl);
    });
    requestAnimationFrame(function () { tiles.forEach(function (t) { drawTile(t, null); }); });
  }

  // ---- 設定列 ----
  function range(box, label, o, get, set) {
    var row = el("div", "ctrl"), i = el("input"), out = el("output");
    var id = "mt" + Math.random().toString(36).slice(2, 8), lb = el("label", null, label); lb.htmlFor = id;
    i.id = id; i.type = "range"; i.min = o.min; i.max = o.max; i.step = o.step; i.value = get();
    function show() { out.textContent = (+(+i.value).toFixed(2)) + (o.unit || ""); }
    show();
    i.addEventListener("input", function () { set(parseFloat(i.value)); show(); rebuild(); });
    i.addEventListener("dblclick", function () { i.value = o.value; i.dispatchEvent(new Event("input", { bubbles: true })); });
    row.appendChild(lb); row.appendChild(i); row.appendChild(out); box.appendChild(row);
  }
  function choose(box, label, opts, get, set) {
    var row = el("div", "ctrl"), s = el("select"), id = "mt" + Math.random().toString(36).slice(2, 8), lb = el("label", null, label); lb.htmlFor = id; s.id = id;
    opts.forEach(function (o) { var p = el("option", null, o[1]); p.value = o[0]; s.appendChild(p); });
    s.value = get(); s.addEventListener("change", function () { set(s.value); rebuild(); });
    row.appendChild(lb); row.appendChild(s); box.appendChild(row);
  }
  function check(box, label, get, set) {
    var l = el("label", "toggle"), c = el("input"); c.type = "checkbox"; c.checked = get();
    c.addEventListener("change", function () { set(c.checked); save(); });
    l.appendChild(c); l.appendChild(document.createTextNode(label)); box.appendChild(l);
  }
  function group(title) { var g = el("div", "mt-set"); if (title) g.appendChild(el("h3", null, title)); sets.appendChild(g); return g; }

  function buildSets() {
    sets.innerHTML = "";
    var m = cur();
    if (alt()) {
      var tv = setOf(m), tg = group(m.name), isT = S.kind === "trans";
      tg.appendChild(el("div", "mt-hint", !isT ? "有選圖層就對齊它的長度，沒選就蓋住整個合成。" : m.pair ? "選取前後兩個圖層再加入，會自動重疊這一小段。" : "選取前後兩個圖層會對準剪接點；沒選就加在時間指標。"));
      if (isT) range(tg, "時間", { min: 0.2, max: 3, step: 0.05, value: m.dur, unit: "s" }, function () { return tv.dur; }, function (x) { tv.dur = x; });
      if (m.amt) range(tg, "強度", { min: 20, max: 200, step: 5, value: 100, unit: "%" }, function () { return tv.amount; }, function (x) { tv.amount = x; });
      if (m.feather) range(tg, "羽化", { min: 0, max: 300, step: 5, value: 0, unit: "px" }, function () { return tv.feather; }, function (x) { tv.feather = x; });
      if (m.colors) {
        var cr = el("div", "ctrl mt-cols"); cr.appendChild(el("label", null, "顏色")); var cb = el("div", "mt-two"); cr.appendChild(cb);
        m.colors.forEach(function (c, i) { var ci = el("input"); ci.type = "color"; ci.value = tv.colors[i] || c; ci.setAttribute("aria-label", "顏色 " + (i + 1)); ci.addEventListener("input", function () { tv.colors[i] = ci.value; rebuild(); }); cb.appendChild(ci); });
        tg.appendChild(cr);
      }
      btnGo.textContent = (isT ? "加入「" : "疊上「") + m.name + "」"; btnRm.hidden = false; btnRm.textContent = isT ? "移除轉場" : "移除疊加";
      return;
    }
    btnRm.textContent = "移除動態";
    if (S.kind === "scene") {
      var g = group(m.name), p = S.scene[m.id] || (S.scene[m.id] = {});
      g.appendChild(el("div", "mt-hint", m.desc));
      m.ctrls.forEach(function (c) {
        function get() { return p[c.key] !== undefined ? p[c.key] : c.value; }
        if (c.type) {
          var row = el("div", "ctrl"), i = el("input"), lb = el("label", null, c.label); i.type = c.type; i.value = get(); i.setAttribute("aria-label", c.label);
          i.addEventListener("input", function () { p[c.key] = i.value; rebuild(); });
          row.appendChild(lb); row.appendChild(i); g.appendChild(row);
        } else range(g, c.label, c, get, function (v) { p[c.key] = v; });
      });
      if (!m.needsSelection) choose(g, "放到", [["", "目前的合成"], ["1920x1080", "新合成 1920×1080"], ["1080x1920", "新合成 1080×1920（直式）"], ["1080x1080", "新合成 1080×1080"]], function () { return S.newComp; }, function (v) { S.newComp = v; });
      btnGo.textContent = m.needsSelection ? "用選取的圖層做輪播" : "建立「" + m.name + "」";
      btnRm.hidden = true;
      return;
    }
    var v = setOf(m), a = group(m.name);
    if (m.amt) range(a, m.amt.label, m.amt, function () { return v.amount; }, function (x) { v.amount = x; });
    range(a, "時間", { min: 0.1, max: 4, step: 0.05, value: m.dur, unit: "s" }, function () { return v.dur; }, function (x) { v.dur = x; });
    if (m.id === "wipe" || m.id === "o-wipe") a.appendChild(el("div", "mt-hint", "文字和形狀圖層的擦除範圍以整個合成計算。想要剛好擦過文字，先把它預合成並裁到內容大小。"));
    if (m.curve) curveBox(v, m);

    var s = group("多個圖層");
    range(s, "錯開", { min: 0, max: 30, step: 1, value: 3, unit: " 格" }, function () { return S.stagger; }, function (x) { S.stagger = x; });
    choose(s, "順序", [["layer", "由上到下"], ["reverse", "由下到上"], ["left", "畫面左到右"], ["top", "畫面上到下"], ["random", "隨機"]], function () { return S.order; }, function (x) { S.order = x; });
    choose(s, "開始於", [["cti", "時間指標"], ["edge", S.kind === "out" ? "圖層結尾" : "圖層開頭"]], function () { return S.start; }, function (x) { S.start = x; });
    check(s, "打開 Motion Blur", function () { return S.blur; }, function (x) { S.blur = x; });
    btnGo.textContent = "套用「" + m.name + "」到選取圖層";
    btnRm.hidden = false;
  }

  // ---- 曲線編輯器 ----
  function curveBox(v, m) {
    var g = group("曲線"), ed = el("canvas", "mt-editor"), info = el("div", "mt-hint"), strip = el("div", "mt-curves"), txt = el("input"), drag = null;
    ed.tabIndex = 0; ed.setAttribute("aria-label", "曲線編輯器，拖曳兩個把手");
    txt.type = "text"; txt.setAttribute("aria-label", "貝茲數值");
    function def() { return typeof v.curve === "string" ? C.find(C.CURVES, v.curve) : null; }
    function bz() { var d = def(); return d ? d.bz : v.curve instanceof Array ? v.curve : (v.curve || "").split(",").map(parseFloat); }
    var LO = -0.6, HI = 1.6;
    function map(w, h) { return { X: function (t) { return 12 + t * (w - 24); }, Y: function (y) { return 8 + (HI - y) / (HI - LO) * (h - 16); } }; }
    function draw() {
      var q = fit(ed, 0.62); if (!q) return;
      var x = q.x, M = map(q.w, q.h), segs = C.curveSegs(v.curve), b = bz(), i;
      x.fillStyle = COL.bg; x.fillRect(0, 0, q.w, q.h);
      x.strokeStyle = COL.line; x.lineWidth = 1;
      [0, 1].forEach(function (y) { x.beginPath(); x.moveTo(M.X(0), M.Y(y)); x.lineTo(M.X(1), M.Y(y)); x.stroke(); });
      x.strokeStyle = COL.accent; x.lineWidth = 2; x.beginPath();
      for (i = 0; i <= 120; i++) x[i ? "lineTo" : "moveTo"](M.X(i / 120), M.Y(C.evalSegs(segs, i / 120)));
      x.stroke();
      x.fillStyle = COL.key;
      C.toKeys(segs).forEach(function (k) { var a = M.X(k.t), c = M.Y(k.v); x.beginPath(); x.moveTo(a, c - 5); x.lineTo(a + 5, c); x.lineTo(a, c + 5); x.lineTo(a - 5, c); x.fill(); });
      if (b) {
        x.strokeStyle = COL.muted; x.lineWidth = 1;
        [[0, 0, b[0], b[1]], [1, 1, b[2], b[3]]].forEach(function (p) {
          x.beginPath(); x.moveTo(M.X(p[0]), M.Y(p[1])); x.lineTo(M.X(p[2]), M.Y(p[3])); x.stroke();
          x.fillStyle = COL.text; x.beginPath(); x.arc(M.X(p[2]), M.Y(p[3]), 5, 0, 7); x.fill();
        });
      }
      var d = def();
      info.textContent = d ? d.name + "：" + d.use + (b ? "" : "。這條由好幾段組成，不能拉把手") : "自訂曲線";
      if (document.activeElement !== txt) txt.value = b ? b.map(function (n) { return +n.toFixed(2); }).join(", ") : "";
      txt.disabled = !b;
      Array.prototype.forEach.call(strip.children, function (c) { c.setAttribute("aria-pressed", String(JSON.stringify(c._c) === JSON.stringify(v.curve))); });
    }
    function put(c) { v.curve = c; rebuild(); draw(); wake(); }
    function at(e) {
      var r = ed.getBoundingClientRect(), M = map(r.width, r.height);
      return { px: e.clientX - r.left, py: e.clientY - r.top, M: M, t: C.clamp((e.clientX - r.left - 12) / (r.width - 24), 0, 1), y: C.clamp(HI - (e.clientY - r.top - 8) / (r.height - 16) * (HI - LO), LO, HI) };
    }
    ed.addEventListener("mousedown", function (e) {
      var b = bz(); if (!b) return;
      var p = at(e), d1 = Math.hypot(p.px - p.M.X(b[0]), p.py - p.M.Y(b[1])), d2 = Math.hypot(p.px - p.M.X(b[2]), p.py - p.M.Y(b[3]));
      drag = d1 < d2 ? 0 : 2; move(e); e.preventDefault(); ed.focus();
      document.addEventListener("mousemove", move); document.addEventListener("mouseup", up);
    });
    function move(e) {
      if (drag === null) return;
      var p = at(e), b = bz().slice(), y = p.y;
      if (Math.abs(y) < 0.03) y = 0; if (Math.abs(y - 1) < 0.03) y = 1;      // 靠近 0 和 1 時吸住
      b[drag] = +p.t.toFixed(3); b[drag + 1] = +y.toFixed(3); put(b);
    }
    function up() { drag = null; document.removeEventListener("mousemove", move); document.removeEventListener("mouseup", up); }
    txt.addEventListener("change", function () { if (C.curveSegs(txt.value) && !C.find(C.CURVES, txt.value)) put(txt.value.split(/[,\s]+/).map(parseFloat)); else { UI.toast("格式是四個數字，例如 0.34, 1.56, 0.64, 1", true); draw(); } });

    function chip(c, name, title, mine) {
      var b = el("button", "mt-tile"), cv = el("canvas"); b._c = c; b.title = title || name;
      b.appendChild(cv); b.appendChild(el("span", null, name)); strip.appendChild(b);
      b.addEventListener("click", function () { put(c); });
      if (mine) b.addEventListener("contextmenu", function (e) { e.preventDefault(); S.mine = S.mine.filter(function (x) { return x !== mine; }); save(); b.remove(); UI.toast("已刪除曲線「" + name + "」"); });
      requestAnimationFrame(function () {
        var q = fit(cv, 0.7); if (!q) return; var x = q.x, segs = C.curveSegs(c);
        x.fillStyle = COL.bg; x.fillRect(0, 0, q.w, q.h); x.strokeStyle = COL.text; x.lineWidth = 1.5; x.beginPath();
        for (var i = 0; i <= 40; i++) x[i ? "lineTo" : "moveTo"](5 + i / 40 * (q.w - 10), q.h * 0.8 - C.evalSegs(segs, i / 40) * q.h * 0.55);
        x.stroke();
      });
    }
    C.CURVES.forEach(function (c) { chip(c.id, c.name, c.name + "：" + c.use); });
    S.mine.forEach(function (c) { chip(c.bz, c.name, c.name + "（按右鍵刪除）", c); });

    g.appendChild(ed); g.appendChild(info); g.appendChild(strip);
    var row = el("div", "ctrl"); row.appendChild(el("label", null, "數值")); row.appendChild(txt); g.appendChild(row);
    var two = el("div", "mt-two"), keep = el("button", "ghost", "存成我的曲線"), use = el("button", "ghost", "套到選取的關鍵影格");
    use.title = "不加新的動態，只把這條曲線套到時間軸上選取的關鍵影格";
    keep.addEventListener("click", function () {
      var b = bz(); if (!b) return UI.toast("內建的彈簧和彈跳不用另外存", true);
      var c = { name: "我的 " + (S.mine.length + 1), bz: b.slice() }; S.mine.push(c); save(); chip(c.bz, c.name, c.name + "（按右鍵刪除）", c); v.curve = c.bz; draw();
    });
    use.addEventListener("click", function () { var d = def(); host("curve", C.toKeys(C.curveSegs(v.curve)), d ? d.name : "自訂").then(UI.showResult); });
    two.appendChild(keep); two.appendChild(use); g.appendChild(two);
    requestAnimationFrame(draw); redrawCurve = draw;
  }
  var redrawCurve = null;

  // ---- 套用 ----
  btnGo.addEventListener("click", function () {
    var m = cur();
    if (alt()) thost(S.kind === "trans" ? "apply" : "overlay", TC.hostSpec(trans)).then(UI.showResult);
    else if (S.kind === "scene") {
      var o = {}, sc;
      try { sc = C.hostScene(C.buildScene(m.id, S.scene[m.id])); } catch (e) { return UI.toast(e.message, true); }
      if (S.newComp && !m.needsSelection) o.newComp = S.newComp.split("x").map(Number).concat([30]);
      host("scene", sc, o).then(UI.showResult);
    } else host("apply", C.slim(job), { start: S.start, stagger: S.stagger, order: S.order, seed: Math.floor(Math.random() * 60000) + 1, blur: S.blur }).then(UI.showResult);
  });
  btnRm.addEventListener("click", function () { (S.kind === "trans" ? thost("remove") : S.kind === "over" ? thost("removeOverlay") : host("remove", "")).then(UI.showResult); });

  // ================= 更新與播放 =================
  function refresh(same) {
    Array.prototype.forEach.call(seg.children, function (b) { b.setAttribute("aria-pressed", String(b._k === S.kind)); });
    cats.hidden = S.kind !== "trans";
    if (S.kind === "trans" && cur()) S.tcat = cur().cat;
    Array.prototype.forEach.call(cats.children, function (b) { b.setAttribute("aria-pressed", String(b._c === S.tcat)); });
    if (!same) buildGrid();
    Array.prototype.forEach.call(grid.children, function (b) { b.setAttribute("aria-pressed", String(b._id === S.id[S.kind])); });
    if (!cur()) S.id[S.kind] = tiles[0].id;
    redrawCurve = null; rebuild(); buildSets(); t0 = performance.now();
  }
  var running = true, drawn = 0;
  function wake() { if (!running && !page.hidden && !document.hidden) { running = true; requestAnimationFrame(frame); } }
  document.addEventListener("visibilitychange", wake);
  page.addEventListener("click", wake); page.addEventListener("input", wake); page.addEventListener("mouseover", wake); page.addEventListener("keydown", wake);
  function frame(now) {
    if (page.hidden || document.hidden || (!playing && !dirty && !hover)) { running = false; return; }
    requestAnimationFrame(frame);
    if (now - drawn < 30 && !dirty) return;          // 30fps 就夠看，省下一半的運算
    drawn = now;
    var T = total(), t = ((now - t0) / 1000) % (T + 0.8);
    if (playing) drawStage(Math.min(t, T)); else if (dirty) drawStage(trans ? T / 2 - 0.05 : job && job.kind === "out" ? 0 : sceneSpec ? T / 2 : T);
    dirty = false;
    if (hover) drawTile(hover, (now - hover.start) / 1000);
  }
  function redrawAll() { dirty = true; wake(); tiles.forEach(function (t) { drawTile(t, null); }); if (redrawCurve) redrawCurve(); }
  window.addEventListener("resize", redrawAll);
  document.querySelector('.tabs [data-tab="motion"]').addEventListener("click", function () { requestAnimationFrame(redrawAll); });

  refresh(); requestAnimationFrame(frame);
})();
