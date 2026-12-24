/*
 * FX Lab — 1.7「素材庫效果」：加在「內建效果」分頁最上面
 * 類比掃描線、網點、RGB 分離、立體書翻開、剪紙風、水面倒影、衝擊環、360° 全景取景。
 * 主機端在 jsx/extra.jsx，第一次使用時才載入（不用改 host.jsx）。
 */
(function () {
  "use strict";
  var UI = window.FXLabUI;
  if (!UI) return;
  var el = UI.el, cep = window.__adobe_cep__;

  var css = document.createElement("style");
  css.textContent =
    ".ex-head{margin:2px 0 8px}.ex-head .block-title{margin-bottom:4px}" +
    ".ex-tag{display:inline-block;font-size:10px;padding:0 6px;border-radius:8px;border:1px solid var(--line);color:var(--muted);margin-left:6px;font-weight:400}" +
    ".ex-row{display:grid;grid-template-columns:64px 1fr;align-items:center;gap:8px;margin:7px 0}.ex-row label{color:var(--muted)}" +
    ".ex-sel{font:inherit;color:var(--text);background:var(--bg);border:1px solid var(--line);border-radius:4px;padding:4px 6px;width:100%}" +
    ".ex-btns{display:flex;gap:6px}.ex-btns button{margin-top:6px}" +
    ".ex-note{color:var(--muted);font-size:11px;margin:4px 0 2px}" +
    ".ex-steps{margin:4px 0 4px 18px;padding:0;color:var(--text);font-size:12px}.ex-steps li{margin:3px 0}";
  document.head.appendChild(css);

  // ---- 載入主機端 ----
  function hostFile() {
    var p = decodeURI(cep.getSystemPath("extension"));
    p = /^file:\/\/\/[A-Za-z]:/.test(p) ? p.replace("file:///", "") : p.replace("file://", "");
    return p + "/jsx/extra.jsx";
  }
  var loaded = false;
  function ensureHost() {
    if (loaded) return Promise.resolve(true);
    if (!cep) { UI.toast("要在 After Effects 裡才能用", true); return Promise.resolve(false); }
    var s = "(function(){try{$.evalFile(File(" + JSON.stringify(hostFile()) + "));" +
      "return (typeof FXLabExtra!=='undefined')?'ok|loaded':'error|載入後找不到 FXLabExtra';}" +
      "catch(e){return 'error|extra.jsx 第 '+e.line+' 行：'+e.toString();}})()";
    return UI.evalHost(s).then(function (res) {
      var r = UI.parse(res);
      if (!r.ok) { UI.toast(r.msg, true); return false; }
      loaded = true; return true;
    });
  }
  function call(fn, args, quiet) {
    return ensureHost().then(function (ok) {
      if (!ok) return;
      var a = args.map(function (x) { return JSON.stringify(x); }).join(",");
      return UI.evalHost("FXLabExtra." + fn + "(" + a + ")").then(function (res) {
        var r = UI.parse(res);
        if (!quiet || !r.ok) UI.toast(r.msg, !r.ok);
        return r;
      });
    });
  }
  window.FXLabExtraCall = call;   // 給 recommend.js 共用

  function hex01(h) { var n = parseInt(h.slice(1), 16); return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255]; }

  // ---- 表單元件 ----
  function R(key, label, min, max, step, value, unit) { return { t: "range", key: key, label: label, min: min, max: max, step: step, value: value, unit: unit || "" }; }
  function C(key, label, value) { return { t: "color", key: key, label: label, value: value }; }
  function B(key, label, value) { return { t: "check", key: key, label: label, value: value }; }
  function S(key, label, opts, value) { return { t: "select", key: key, label: label, opts: opts, value: value }; }

  function control(body, c) {
    var row;
    if (c.t === "range") {
      row = el("div", "ctrl");
      row.innerHTML = '<label></label><input type="range" data-key="' + c.key + '" min="' + c.min + '" max="' + c.max +
        '" step="' + c.step + '" value="' + c.value + '"><output></output>';
      row.querySelector("label").textContent = c.label;
      var inp = row.querySelector("input"), out = row.querySelector("output");
      out.textContent = c.value + c.unit;
      inp.addEventListener("input", function () { out.textContent = inp.value + c.unit; });
      inp.addEventListener("dblclick", function () { inp.value = c.value; inp.dispatchEvent(new Event("input", { bubbles: true })); });
    } else if (c.t === "color") {
      row = el("div", "ctrl");
      row.innerHTML = '<label></label><input type="color" data-key="' + c.key + '" value="' + c.value + '"><span></span>';
      row.querySelector("label").textContent = c.label;
    } else if (c.t === "check") {
      row = el("label", "toggle");
      var cb = document.createElement("input"); cb.type = "checkbox"; cb.checked = c.value; cb.setAttribute("data-key", c.key);
      row.appendChild(cb); row.appendChild(document.createTextNode(" " + c.label));
    } else {
      row = el("div", "ex-row");
      row.appendChild(el("label", null, c.label));
      var s = document.createElement("select"); s.className = "ex-sel"; s.setAttribute("data-key", c.key);
      c.opts.forEach(function (o) { var op = document.createElement("option"); op.value = o[0]; op.textContent = o[1]; if (o[0] === c.value) op.selected = true; s.appendChild(op); });
      row.appendChild(s);
    }
    body.appendChild(row);
  }
  function read(body) {
    var o = {};
    Array.prototype.forEach.call(body.querySelectorAll("[data-key]"), function (x) {
      var k = x.getAttribute("data-key");
      if (x.type === "checkbox") o[k] = x.checked;
      else if (x.type === "color") o[k] = hex01(x.value);
      else if (x.tagName === "SELECT") o[k] = x.value;
      else o[k] = parseFloat(x.value);
    });
    return o;
  }

  // ---- 效果定義 ----
  var FX = [
    { id: "analog", name: "類比掃描線", src: "Blender 類比掃描線教學",
      desc: "舊螢幕、監視器、夜視鏡頭的質感：顆粒、鏡頭變形、暗角、柔光、會捲動的掃描線",
      swatch: "repeating-linear-gradient(0deg,#1d2a24 0 2px,#5f7d6a 2px 4px),radial-gradient(circle,#9fc3a8,#0d1210)",
      live: true, remove: "analog", ctrls: [R("grain", "顆粒", 0, 30, 0.5, 8, "%"), R("sharp", "銳利", 0, 100, 1, 25), R("distort", "鏡頭變形", 0, 60, 1, 12),
        R("vig", "暗角", 0, 100, 1, 45), R("bloom", "柔光", 0, 2, 0.05, 0.4), R("spacing", "線距", 2, 12, 1, 3),
        R("lineOp", "線條深淺", 0, 100, 1, 35, "%"), R("angle", "線條角度", 0, 180, 90, 90, "°"), R("roll", "捲動速度", 0, 120, 1, 20)],
      note: "會建立「類比畫面」調整圖層和「掃描線」圖層，不用先選圖層。線條變成直的，就把「線條角度」改成 0。" },
    { id: "halftone", name: "網點", src: "CaveEcho Dot Lab、omino halftone",
      desc: "把畫面變成大小不一的圓點，印刷、漫畫、普普藝術感（CC Ball Action）",
      swatch: "radial-gradient(circle,#f72585 0 35%,transparent 38%) 0 0/9px 9px,#1b1420",
      live: true, adjust: true, ctrls: [R("spacing", "點距", 1, 50, 1, 6), R("size", "點大小", 1, 100, 1, 22), B("mono", "單色印刷（先轉黑白）", false)],
      note: "圓點之間是透明的，會露出下面的圖層。建議套在預合成上，想要紙色底就在下面墊一層純色。" },
    { id: "rgb", name: "RGB 色彩分離", src: "珊瑚 Sango 字型",
      desc: "紅綠藍三色錯開，像舊螢幕的次像素或故障畫面，可加抖動",
      swatch: "linear-gradient(90deg,#ff2a55 0 33%,#29ff8a 33% 66%,#2a7bff 66%)",
      live: true, remove: "rgb", ctrls: [R("dist", "錯開距離", 0, 60, 0.5, 8, "px"), R("angle", "錯開角度", 0, 360, 1, 0, "°"), R("jitter", "抖動", 0, 20, 0.5, 0, "px")],
      note: "會在原圖層上方多兩層（紅、藍），原圖層只留綠，三層用 Add 疊回原色。之後選原圖層，滑桿就能即時調。" },
    { id: "popup", name: "立體書翻開", src: "unfold",
      desc: "紙片從平躺立起來，或像書頁一樣翻開；多選會照順序一片一片錯開",
      swatch: "linear-gradient(160deg,#f2ede4 0 45%,#c9b89a 45% 55%,#8a7a62 55%)",
      live: false, ctrls: [S("mode", "翻開方式", [["stand", "立起來（底邊當摺線）"], ["page", "翻頁（左邊當摺線）"]], "stand"),
        R("dur", "翻開時間", 0.2, 3, 0.05, 0.8, "s"), R("delay", "每片間隔", 0, 1, 0.01, 0.15, "s"), R("angle", "起始角度", 30, 120, 1, 90, "°"), R("over", "回彈", 0, 3, 0.1, 1.2)],
      note: "從目前時間指標的位置開始。會把圖層設成 3D、錨點移到摺線上。改參數要重新按套用。" },
    { id: "papercut", name: "剪紙風", src: "svg-scene-maker",
      desc: "撕紙邊緣、一層層的立體陰影、紙紋顆粒，可加定格抖動",
      swatch: "linear-gradient(135deg,#c94f4f 0 40%,#7a2c2c 40% 46%,#e9d8b8 46%)",
      live: true, adjust: false, ctrls: [R("rough", "撕邊", 0, 12, 0.5, 3), R("depth", "陰影距離", 0, 30, 1, 8), R("shadow", "陰影深淺", 0, 100, 1, 55, "%"),
        R("grain", "紙紋", 0, 15, 0.5, 4, "%"), R("jitter", "定格抖動", 0, 15, 1, 0, "fps")],
      note: "每個紙片一個圖層效果最好。「定格抖動」設 8～12 會像停格動畫，0 是不抖。" },
    { id: "reflect", name: "水面倒影", src: "像素水面倒影技巧",
      desc: "在圖層下方產生會波動的倒影，可染水色、漸淡，或做成像素風",
      swatch: "linear-gradient(180deg,#e9d8b8 0 48%,#2d5f78 48% 52%,#5d8fa8 52%,#1d3c4f)",
      live: true, remove: "reflect", ctrls: [R("wave", "波浪", 0, 40, 0.5, 6), R("speed", "波速", 0, 5, 0.1, 1), R("blur", "模糊", 0, 30, 0.5, 3),
        R("opacity", "倒影濃度", 0, 100, 1, 45, "%"), R("squash", "壓扁", 30, 100, 1, 80, "%"), R("length", "倒影長度", 20, 100, 1, 70, "%"),
        R("fade", "遠端漸淡", 0, 100, 1, 60, "%"), C("color", "水色", "#7fb0c9"), R("tint", "染色", 0, 100, 1, 35, "%"),
        R("gap", "離水面", -50, 50, 1, 0, "px"), R("pixel", "像素格數", 0, 200, 5, 0)],
      note: "倒影會跟著原圖層移動和縮放。建立後倒影是選取狀態，拖滑桿就能即時調；「像素格數」0 是不像素化。" },
    { id: "shock", name: "衝擊環", src: "AnyVFX",
      desc: "圓環從中心向外擴散、變細、淡出，加光暈；適合重拍、轉場、角色登場",
      swatch: "radial-gradient(circle,transparent 30%,#ffe9b0 34%,#ffb347 38%,transparent 44%),#140d06",
      live: false, remove: "shock", ctrls: [C("color", "顏色", "#ffe9b0"), R("size", "擴散大小", 100, 3000, 10, 900, "%"), R("dur", "持續時間", 0.2, 3, 0.05, 0.9, "s"),
        R("width", "線寬", 1, 60, 1, 14), R("count", "圈數", 1, 3, 1, 2), R("gap", "每圈間隔", 0, 0.5, 0.01, 0.12, "s"), R("glow", "光暈", 0, 4, 0.1, 1.5)],
      note: "在目前時間建立。有選圖層的話，圓環會在那個圖層的位置；沒選就在畫面中央。" }
  ];

  if (window.FXLabCatalog) FX.forEach(function (fx) {
    function host(fn, args) {
      return ensureHost().then(function (ok) {
        return ok ? UI.evalHost("FXLabExtra." + fn + "(" + args.map(function (a) { return JSON.stringify(a); }).join(",") + ")") : "error|extra.jsx 載入失敗";
      });
    }
    window.FXLabCatalog.add({ id: "extra:" + fx.id, group: "素材庫效果", name: fx.name, desc: fx.desc + "。" + fx.note, params: fx.ctrls, adjust: !!fx.adjust,
      run: function (v, o) { return host("apply", [fx.id, v, fx.adjust ? !!o.adjustment : false]); },
      update: fx.live ? function (v) { return host("update", [fx.id, v]); } : null });
  });

  function buildCard(fx) {
    var card = el("div", "card");
    card.innerHTML = '<div class="card-head"><div class="swatch"></div><div><div class="card-title"></div><div class="card-desc"></div></div><div class="chev">▸</div></div><div class="card-body"></div>';
    card.querySelector(".swatch").style.background = fx.swatch;
    var title = card.querySelector(".card-title");
    title.textContent = fx.name;
    title.title = "來自素材庫";
    card.querySelector(".card-desc").textContent = fx.desc;
    var body = card.querySelector(".card-body");
    fx.ctrls.forEach(function (c) { control(body, c); });
    var row = el("div", "ex-btns"), btn = el("button", null, "套用「" + fx.name + "」");
    row.appendChild(btn);
    if (fx.remove) {
      var rm = el("button", "ghost", "移除");
      rm.title = "刪掉這個合成裡所有 FX Lab 建立的「" + fx.name + "」圖層";
      rm.addEventListener("click", function () { call("remove", [fx.remove]); });
      row.appendChild(rm);
    }
    body.appendChild(row);
    body.appendChild(el("div", "ex-note", fx.note + "（來源：素材庫「" + fx.src + "」）"));
    card.querySelector(".card-head").addEventListener("click", function () { card.classList.toggle("open"); });
    btn.addEventListener("click", function () { call("apply", [fx.id, read(body), fx.adjust ? UI.useAdjust() : false]); });
    if (fx.live) {
      var timer;
      body.addEventListener("input", function () {
        if (!UI.isLive()) return;
        clearTimeout(timer);
        timer = setTimeout(function () { call("update", [fx.id, read(body)], true); }, 150);
      });
    }
    return card;
  }

  function vrCard() {
    var card = el("div", "card");
    card.innerHTML = '<div class="card-head"><div class="swatch"></div><div><div class="card-title"></div><div class="card-desc"></div></div><div class="chev">▸</div></div><div class="card-body"></div>';
    card.querySelector(".swatch").style.background = "conic-gradient(from 90deg,#2b4a6f,#7fb0c9,#e9d8b8,#2b4a6f)";
    var t = card.querySelector(".card-title"); t.textContent = "360° 全景取景";
    card.querySelector(".card-desc").textContent = "把一張 2:1 全景圖當場景，從裡面取任意角度的透視畫面，還能讓鏡頭在場景裡轉";
    var body = card.querySelector(".card-body");
    var ol = el("ol", "ex-steps");
    ["把 2:1 全景圖（等距長方投影）匯入，拖進一個新合成",
     "打開 VR Comp Editor（AE 內建，你的 Window 選單裡已經有）",
     "選這個全景合成，按「Add 2D Edit」，AE 會建一個能轉鏡頭的取景合成",
     "在取景合成裡轉動 VR 攝影機、調視角，就像在場景裡拍照；也能打關鍵影格做環視",
     "要截靜態背景：Composition › Save Frame As › File"].forEach(function (s) { ol.appendChild(el("li", null, s)); });
    body.appendChild(ol);
    var row = el("div", "ex-btns"), b = el("button", null, "打開 VR Comp Editor");
    b.addEventListener("click", function () { call("openVR", []); });
    row.appendChild(b); body.appendChild(row);
    body.appendChild(el("div", "ex-note", "全景圖可以用 AI 繪圖工具生成，接縫和天頂、地面常會變形，取景時避開那些角度。（來源：素材庫「PanoFrame」）"));
    card.querySelector(".card-head").addEventListener("click", function () { card.classList.toggle("open"); });
    return card;
  }

  // ---- 放進「內建效果」分頁最上面 ----
  var list = document.getElementById("presets");
  if (!list) return;
  var wrap = el("div"), head = el("div", "ex-head");
  var ht = el("div", "block-title", "素材庫效果");
  head.appendChild(ht);
  wrap.appendChild(head);
  FX.forEach(function (fx) { wrap.appendChild(buildCard(fx)); });
  wrap.appendChild(vrCard());
  var sep = el("div", "ex-head");
  sep.appendChild(el("div", "block-title", "內建效果"));
  wrap.appendChild(sep);
  list.insertBefore(wrap, list.firstChild);
})();
