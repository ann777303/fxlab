/*
 * FX Lab — 1.9「工具」分頁：每天都會按的小工具，一頁放完
 * 緩動、錨點、回彈、複製關鍵影格、錯開、形狀整理。AE 端在 jsx/tools.jsx。
 */
(function () {
  "use strict";
  var UI = window.FXLabUI, page = document.getElementById("tab-tools"), cep = window.__adobe_cep__;
  if (!UI || !page) return;
  var el = UI.el;

  // ---- 主機端 ----
  var loaded = null;
  function ensure() {
    if (loaded) return loaded;
    if (!cep) return Promise.resolve("error|要在 After Effects 裡才能用");
    var p = decodeURI(cep.getSystemPath("extension"));
    p = /^file:\/\/\/[A-Za-z]:/.test(p) ? p.replace("file:///", "") : p.replace("file://", "");
    loaded = UI.evalHost("(function(){try{$.evalFile(File(" + JSON.stringify(p + "/jsx/tools.jsx") + "));return $.global.FXLabTools.ping();}catch(e){return 'error|tools.jsx 第 '+e.line+' 行：'+e.toString();}})()")
      .then(function (r) { if (!UI.parse(r).ok) loaded = null; return r; });
    return loaded;
  }
  function host(fn) {
    var a = Array.prototype.slice.call(arguments, 1).map(function (x) { return JSON.stringify(x); }).join(",");
    return ensure().then(function (r) {
      if (!UI.parse(r).ok) return r;
      return UI.evalHost("(function(){try{return FXLabTools." + fn + "(" + a + ");}catch(e){return 'error|'+e.toString();}})()");
    });
  }
  function act() { return host.apply(null, arguments).then(UI.showResult); }

  // 回彈：對選取的屬性加表達式，參數變成圖層上的滑桿
  var ARRIVE = "n = 0;\nif (numKeys > 0) { n = nearestKey(time).index; if (key(n).time > time) n--; }\n";
  var SPRING = {
    elastic: { name: "彈性回彈", short: "彈性", params: [["a", "幅度", 5], ["f", "頻率", 3], ["d", "衰減", 5]],
      code: ARRIVE + "if (n > 1) {\n  t = time - key(n).time;\n  v = velocityAtTime(key(n).time - thisComp.frameDuration / 10);\n  add(value, mul(v, {{a}} / 100 * Math.sin({{f}} * t * 2 * Math.PI) / Math.exp({{d}} * t)));\n} else value;" },
    bounce: { name: "撞到彈回", short: "彈回", params: [["a", "彈起高度", 25], ["f", "次數", 3], ["d", "衰減", 5]],
      code: ARRIVE + "if (n > 1) {\n  t = time - key(n).time;\n  sub(value, mul(sub(key(n).value, key(n - 1).value), {{a}} / 100 * Math.abs(Math.sin({{f}} * t * Math.PI)) / Math.exp({{d}} * t)));\n} else value;" }
  };
  function spring(id) {
    var s = SPRING[id];
    return UI.evalHost("FXLab.applyExpr(" + JSON.stringify({ name: s.name, short: s.short, target: "selected", targetLabel: "選取的屬性", code: s.code, sliders: true, needsKeys: true,
      params: s.params.map(function (p) { return { key: p[0], label: p[1], value: p[2] }; }) }) + ")");
  }

  // ---- 樣式 ----
  var css = document.createElement("style");
  css.textContent =
    ".tl{padding:12px 4px;border-top:1px solid var(--line)}.tl:first-child{border-top:0;padding-top:4px}.tl h3{margin:0 0 8px;font-size:12px;font-weight:600}" +
    ".tl button{margin:0;background:var(--panel);border:1px solid var(--line);color:var(--text);min-height:32px;padding:4px 8px}.tl button:hover{background:var(--panel-2);filter:none}.tl button:active{background:var(--line)}" +
    ".tl-ease{display:grid;grid-template-columns:32px minmax(0,1fr) 48px;gap:8px;align-items:center;margin-bottom:8px}.tl-ease label{color:var(--muted)}.tl-ease input[type=range]{width:100%;accent-color:var(--accent)}" +
    ".tl input[type=number]{font:inherit;color:var(--text);background:var(--bg);border:1px solid var(--line);border-radius:4px;padding:4px;width:100%;height:28px;font-variant-numeric:tabular-nums}" +
    ".tl-row{display:grid;grid-auto-flow:column;grid-auto-columns:minmax(0,1fr);gap:4px}.tl-row+.tl-row{margin-top:4px}" +
    ".tl-row button{display:flex;align-items:center;justify-content:center;gap:8px}.tl-row svg{flex:none}" +
    ".tl-two{display:grid;grid-template-columns:104px minmax(0,1fr);gap:16px}" +
    ".tl-anchor{display:grid;grid-template-columns:repeat(3,32px);gap:4px}.tl-anchor button{width:32px;padding:0;display:grid;place-items:center}" +
    ".tl-anchor i{width:6px;height:6px;background:var(--muted)}.tl-anchor button:hover i{background:var(--accent)}" +
    ".tl-side{display:grid;gap:4px;align-content:stretch}" +
    ".tl-seq{display:grid;grid-template-columns:auto minmax(0,1fr) auto minmax(0,1fr);gap:8px;align-items:center;margin-bottom:8px;color:var(--muted)}.tl-seq select{grid-column:2/5;height:28px}";
  document.head.appendChild(css);

  function sec(title) { var s = el("section", "tl"); s.appendChild(el("h3", null, title)); page.appendChild(s); return s; }
  function btn(text, tip, fn, icon) {
    var b = el("button"); if (icon) b.innerHTML = icon;
    if (text) b.appendChild(document.createTextNode(text)); else b.setAttribute("aria-label", tip);
    b.title = tip; b.addEventListener("click", fn); return b;
  }
  function row(list) { var r = el("div", "tl-row"); list.forEach(function (b) { r.appendChild(b); }); return r; }
  function svg(d) { return '<svg width="14" height="14" viewBox="0 0 14 14" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><path d="' + d + '"/></svg>'; }

  // ---- 緩動 ----
  var s1 = sec("緩動"), st = { "in": 33, out: 33, both: 33 };
  try { var sv = JSON.parse(localStorage.getItem("fxlab.tools")); if (sv) Object.keys(sv).forEach(function (k) { st[k] = sv[k]; }); } catch (e) {}
  function save() { localStorage.setItem("fxlab.tools", JSON.stringify(st)); }
  [["in", "進入", "進入關鍵影格時多早開始減速"], ["out", "離開", "離開關鍵影格時多慢加速"], ["both", "兩邊", "進入和離開一起調"]].forEach(function (x) {
    var r = el("div", "tl-ease"), a = el("input"), n = el("input"), lb = el("label", null, x[1]);
    a.type = "range"; n.type = "number"; a.min = n.min = 0; a.max = n.max = 100; a.value = n.value = st[x[0]];
    a.id = "tl-" + x[0]; lb.htmlFor = a.id; n.setAttribute("aria-label", x[1] + "數值"); r.title = x[2] + "（33 等於 Easy Ease，70～90 很滑順）";
    a.addEventListener("input", function () { n.value = a.value; });
    function go(v) { v = Math.max(0, Math.min(100, parseFloat(v) || 0)); a.value = n.value = v; st[x[0]] = v; save(); act("ease", x[0], v); }   // 放開滑桿才套用，復原紀錄才不會塞滿
    a.addEventListener("change", function () { go(a.value); });
    n.addEventListener("change", function () { go(n.value); });
    r.appendChild(lb); r.appendChild(a); r.appendChild(n); s1.appendChild(r);
  });
  s1.appendChild(row([
    btn("Linear", "改成等速", function () { act("interp", "linear"); }, svg("M7 1.5 12.5 7 7 12.5 1.5 7Z")),
    btn("Auto", "改成 Auto Bezier", function () { act("interp", "bezier"); }, svg("M7 1.5a5.5 5.5 0 1 0 0 11 5.5 5.5 0 0 0 0-11Z")),
    btn("Hold", "改成 Hold，停住不動直到下一個", function () { act("interp", "hold"); }, svg("M2 2h10v10H2Z"))
  ]));

  // ---- 錨點 ＋ 關鍵影格 ----
  var s2 = el("section", "tl"), two = el("div", "tl-two"), left = el("div"), right = el("div"), grid = el("div", "tl-anchor"), side = el("div", "tl-side");
  left.appendChild(el("h3", null, "錨點")); right.appendChild(el("h3", null, "關鍵影格"));
  [["左上", "上", "右上"], ["左", "中央", "右"], ["左下", "下", "右下"]].forEach(function (r, y) {
    r.forEach(function (n, x) { grid.appendChild(btn("", "錨點移到" + n + "，圖層不會跑掉", function () { act("anchor", x / 2, y / 2); }, "<i></i>")); });
  });
  side.appendChild(btn("彈性回彈", "選取有關鍵影格的屬性：停下來時來回晃幾下", function () { spring("elastic").then(UI.showResult); }));
  side.appendChild(btn("撞到彈回", "選取有關鍵影格的屬性：像撞到牆一樣彈回來", function () { spring("bounce").then(UI.showResult); }));
  side.appendChild(btn("複製影格", "選取關鍵影格，把時間指標移到要貼的位置再按", function () { act("clone"); }));
  left.appendChild(grid); right.appendChild(side); two.appendChild(left); two.appendChild(right); s2.appendChild(two); page.appendChild(s2);

  // ---- 錯開 ----
  var s3 = sec("錯開"), g = el("div", "tl-seq"), ord = el("select");
  function numBox(key, label, def, min, tip) {
    var i = el("input"), l = el("label", null, label); i.type = "number"; i.min = min; i.id = "tl-" + key; l.htmlFor = i.id; l.title = i.title = tip;
    i.value = st[key] === undefined ? def : st[key]; st[key] = parseFloat(i.value);
    i.addEventListener("change", function () { st[key] = isFinite(parseFloat(i.value)) ? parseFloat(i.value) : def; i.value = st[key]; save(); });
    g.appendChild(l); g.appendChild(i);
  }
  numBox("offset", "每層隔", 3, -999, "錯開幾格（frame），負數是往前");
  numBox("step", "幾層一組", 1, 1, "每幾層一起動");
  [["layer", "由上到下"], ["reverse", "由下到上"], ["random", "隨機"]].forEach(function (o) { var p = el("option", null, o[1]); p.value = o[0]; ord.appendChild(p); });
  ord.value = st.order || "layer"; ord.id = "tl-ord"; ord.addEventListener("change", function () { st.order = ord.value; save(); });
  var ol = el("label", null, "順序"); ol.htmlFor = "tl-ord"; g.appendChild(ol); g.appendChild(ord);
  s3.appendChild(g);
  s3.appendChild(row([
    btn("錯開圖層", "移動選取的圖層，一層接一層出現", function () { act("sequence", "layers", st.offset, st.step, ord.value); }),
    btn("錯開關鍵影格", "只移動選取的關鍵影格，圖層長度不變", function () { act("sequence", "keys", st.offset, st.step, ord.value); })
  ]));

  // ---- 圖層與形狀 ----
  var s4 = sec("圖層與形狀");
  s4.appendChild(row([
    btn("加 Null", "建立一個 Null，讓選取的圖層跟著它動", function () { act("addNull"); }),
    btn("拆開形狀", "形狀圖層裡的每個群組變成獨立圖層", function () { act("extract"); }),
    btn("合併形狀", "選取的形狀圖層合成一層", function () { act("merge"); })
  ]));
  s4.appendChild(row([
    btn("AI 轉形狀", "把 Illustrator 圖層轉成形狀圖層", function () { act("toShape"); }),
    btn("清掉畫板", "刪掉 AI 帶進來、看不見的畫板框，錨點移到圖形中央", function () { act("cleanBoard"); })
  ]));

  // ---- 記住上次的分頁；沒用到的上下列藏起來 ----
  var tabs = document.querySelectorAll(".tabs button"), LAST = "fxlab.tab";
  function chrome(t) {
    var adjust = t === "builtin" || t === "guide" || t === "mine", live = t === "builtin" || t === "expr" || t === "cam" || t === "guide";
    document.querySelector(".options").hidden = !adjust && !live;
    document.getElementById("optAdjust").parentNode.hidden = !adjust;
    document.getElementById("liveWrap").hidden = !live;
    document.getElementById("btnRemove").hidden = !(adjust || t === "expr" || t === "text");
  }
  Array.prototype.forEach.call(tabs, function (b) { b.addEventListener("click", function () { var t = b.getAttribute("data-tab"); chrome(t); localStorage.setItem(LAST, t); }); });
  var want = document.querySelector('.tabs [data-tab="' + (localStorage.getItem(LAST) || "tools").replace(/\W/g, "") + '"]') || tabs[0];
  want.click();

  // ---- 讓 Claude 也能用 ----
  if (window.FXLabCatalog) {
    var N = function (key, label, min, max, step, value) { return { key: key, label: label, min: min, max: max, step: step, value: value }; };
    [
      ["anchor", "移動錨點", "x、y 是 0～1 的比例，0.5 是中央。圖層畫面不會跑掉", [N("x", "水平", 0, 1, 0.5, 0.5), N("y", "垂直", 0, 1, 0.5, 0.5)], function (v) { return host("anchor", v.x, v.y); }],
      ["sequence", "錯開圖層", "移動選取圖層的時間，依序錯開", [N("offset", "每層隔幾格", -999, 999, 1, 3), N("step", "幾層一組", 1, 50, 1, 1), { key: "order", label: "順序", t: "select", opts: [["layer", "由上到下"], ["reverse", "由下到上"], ["random", "隨機"]], value: "layer" }], function (v) { return host("sequence", "layers", v.offset, v.step, v.order); }],
      ["null", "加 Null", "建立 Null 並把選取的圖層設成它的子層", [], function () { return host("addNull"); }],
      ["extract", "拆開形狀", "形狀圖層的每個群組變成獨立圖層，原圖層關掉眼睛", [], function () { return host("extract"); }],
      ["merge", "合併形狀", "多個形狀圖層合成一層，原圖層關掉眼睛", [], function () { return host("merge"); }],
      ["to-shape", "AI 轉形狀", "Illustrator 圖層轉成形狀圖層", [], function () { return host("toShape"); }],
      ["clean-artboard", "清掉畫板", "刪掉看不見的畫板框並把錨點置中", [], function () { return host("cleanBoard"); }]
    ].forEach(function (t) { window.FXLabCatalog.add({ id: "tool:" + t[0], group: "工具", name: t[1], desc: t[2], params: t[3], run: t[4], update: null }); });
  }
})();
