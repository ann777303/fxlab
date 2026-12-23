/* FX Lab — 面板端（在 AE 內建的 Chromium 裡執行） */
(function () {
  "use strict";

  // CEP 會注入 window.__adobe_cep__；不用另外下載 CSInterface.js
  var cep = window.__adobe_cep__;

  function evalHost(script) {
    // JSON.stringify 不會跳脫 U+2028 / U+2029，但 ExtendScript（ES3）把它們當換行，
    // 外掛名稱或預設名稱裡有這兩個字元時腳本會壞掉，所以送出前統一跳脫
    script = String(script).replace(/\u2028/g, "\\u2028").replace(/\u2029/g, "\\u2029");
    return new Promise(function (resolve) {
      if (!cep) return resolve("error|瀏覽器預覽模式（未在 After Effects 中）");
      cep.evalScript(script, function (res) { resolve(res || "error|沒有回應"); });
    });
  }

  function parse(res) {
    var i = res.indexOf("|");
    if (i < 0) return { ok: false, msg: res };          // 例如 EvalScript error.
    return { ok: res.slice(0, i) === "ok", msg: res.slice(i + 1) };
  }

  // ---- 預設定義：key 要和 host.jsx 的 params 對應 ----
  var PRESETS = [
    { id: "glow", name: "夢幻光暈", desc: "柔和發光，適合霓虹、夜景",
      swatch: "radial-gradient(circle at 40% 40%, #fff6c8, #ff9a3c 45%, #2a1440)",
      controls: [
        { key: "threshold", label: "門檻", min: 0, max: 100, step: 1, value: 60, unit: "%" },
        { key: "radius", label: "半徑", min: 0, max: 300, step: 1, value: 40 },
        { key: "intensity", label: "強度", min: 0, max: 4, step: 0.1, value: 1.2 }
      ] },
    { id: "film", name: "復古底片", desc: "暖色調 + 單色顆粒",
      swatch: "linear-gradient(135deg, #3b2a1a, #c9a978 60%, #f3e6c8)",
      controls: [
        { key: "tint", label: "色調", min: 0, max: 100, step: 1, value: 45, unit: "%" },
        { key: "grain", label: "顆粒", min: 0, max: 30, step: 0.5, value: 8, unit: "%" }
      ] },
    { id: "duotone", name: "雙色調", desc: "暗部 / 亮部各換一種顏色",
      swatch: "linear-gradient(135deg, #1b1464, #ff4f8b)",
      controls: [
        { key: "shadow", label: "暗部", type: "color", value: "#1b1464" },
        { key: "highlight", label: "亮部", type: "color", value: "#ff4f8b" },
        { key: "amount", label: "混合", min: 0, max: 100, step: 1, value: 100, unit: "%" }
      ] },
    { id: "glitch", name: "數位故障", desc: "方波撕裂 + 雜訊，會自動動態",
      swatch: "repeating-linear-gradient(0deg, #0ff 0 3px, #111 3px 7px, #f0f 7px 9px, #111 9px 14px)",
      controls: [
        { key: "height", label: "撕裂幅度", min: 0, max: 100, step: 1, value: 18 },
        { key: "width", label: "條紋寬度", min: 1, max: 400, step: 1, value: 60 },
        { key: "speed", label: "速度", min: 0, max: 10, step: 0.1, value: 3 },
        { key: "noise", label: "雜訊", min: 0, max: 50, step: 1, value: 12, unit: "%" }
      ] },
    { id: "pixel", name: "像素化", desc: "馬賽克方塊",
      swatch: "conic-gradient(#5b7cfa 25%, #92e3a9 0 50%, #5b7cfa 0 75%, #92e3a9 0) 0 0/17px 17px",
      controls: [
        { key: "blocksH", label: "橫向格數", min: 2, max: 200, step: 1, value: 48 },
        { key: "blocksV", label: "縱向格數", min: 2, max: 200, step: 1, value: 27 }
      ] },
    { id: "poster", name: "色調分離", desc: "減少色階，海報 / 普普風",
      swatch: "linear-gradient(90deg, #f94144 0 25%, #f8961e 0 50%, #90be6d 0 75%, #277da1 0)",
      controls: [
        { key: "levels", label: "色階", min: 2, max: 32, step: 1, value: 5 }
      ] },
    { id: "soften", name: "柔焦", desc: "高斯模糊，邊緣不會變透明",
      swatch: "radial-gradient(circle, #cfe8ff, #6a8caf 70%)",
      controls: [
        { key: "blur", label: "模糊度", min: 0, max: 100, step: 0.5, value: 6 }
      ] },

    // ---------- 1.3.0 新增 ----------
    { id: "rain", name: "下雨", desc: "自動建立調整圖層，整個畫面下雨（CC Rainfall）",
      swatch: "repeating-linear-gradient(105deg, #1b2a44 0 6px, #9fb8e6 6px 7px, #1b2a44 7px 14px)",
      controls: [
        { key: "drops", label: "雨量", min: 500, max: 10000, step: 100, value: 4000 },
        { key: "speed", label: "速度", min: 500, max: 10000, step: 100, value: 4000 },
        { key: "wind", label: "風向", min: -2000, max: 2000, step: 50, value: 300 }
      ] },
    { id: "snow", name: "下雪", desc: "自動建立調整圖層，整個畫面下雪（CC Snowfall）",
      swatch: "radial-gradient(circle at 20% 30%, #fff 0 2px, transparent 3px), radial-gradient(circle at 70% 60%, #fff 0 2px, transparent 3px), radial-gradient(circle at 45% 80%, #fff 0 1.5px, transparent 2.5px), linear-gradient(#2a3550, #5d6f96)",
      controls: [
        { key: "flakes", label: "雪量", min: 500, max: 20000, step: 100, value: 6000 },
        { key: "size", label: "大小", min: 0.5, max: 12, step: 0.5, value: 3 },
        { key: "speed", label: "速度", min: 10, max: 300, step: 5, value: 80 },
        { key: "wind", label: "風向", min: -150, max: 150, step: 5, value: 20 }
      ] },
    { id: "sweep", name: "掃光", desc: "一道光帶斜斜掃過文字或 Logo，會自動重複（CC Light Sweep）",
      swatch: "linear-gradient(115deg, #6b4a12 0 40%, #fff6d8 48%, #b8862b 56%, #6b4a12 100%)",
      controls: [
        { key: "dir", label: "角度", min: -90, max: 90, step: 1, value: -25 },
        { key: "width", label: "光帶寬度", min: 5, max: 300, step: 1, value: 60 },
        { key: "intensity", label: "亮度", min: 0, max: 200, step: 1, value: 80 },
        { key: "period", label: "間隔秒數", min: 1, max: 6, step: 0.1, value: 2.6 }
      ] },
    { id: "lightning", name: "閃電", desc: "自動建立一層會不停變化的閃電，從畫面上方劈到下方（進階閃電）",
      swatch: "linear-gradient(160deg, transparent 45%, #dfe8ff 47%, transparent 50%), radial-gradient(circle at 50% 50%, #4458b8, #05060c 70%)",
      controls: [
        { key: "sway", label: "擺動範圍", min: 0, max: 600, step: 10, value: 150 },
        { key: "rate", label: "變化頻率", min: 2, max: 30, step: 1, value: 12 }
      ] },
    { id: "ripple", name: "漣漪水波", desc: "從中心不斷向外擴散的水波紋，會扭曲畫面（漣漪）",
      swatch: "repeating-radial-gradient(circle, #1d6fa5 0 4px, #7fd0f5 4px 6px)",
      controls: [
        { key: "radius", label: "範圍 %", min: 5, max: 100, step: 1, value: 60 },
        { key: "speed", label: "擴散速度", min: 0, max: 5, step: 0.1, value: 1.5 },
        { key: "width", label: "波紋間距", min: 5, max: 200, step: 1, value: 40 },
        { key: "height", label: "扭曲強度", min: 0, max: 200, step: 1, value: 40 }
      ] },
    { id: "flag", name: "旗幟波動", desc: "畫面像旗子、水面一樣持續波動。想固定一邊，到效果控制項把「固定」改成左邊緣（波形彎曲）",
      swatch: "repeating-linear-gradient(90deg, #c9302c 0 8px, #f2f2f2 8px 16px)",
      controls: [
        { key: "height", label: "波浪高度", min: 0, max: 60, step: 1, value: 12 },
        { key: "width", label: "波浪寬度", min: 20, max: 600, step: 5, value: 160 },
        { key: "speed", label: "速度", min: 0, max: 5, step: 0.1, value: 1 }
      ] },
    { id: "kaleida", name: "萬花筒", desc: "把畫面切成鏡像扇形，並緩慢旋轉（CC Kaleida）",
      swatch: "conic-gradient(#9a8cff, #f72585, #ffd166, #4cc9f0, #9a8cff, #f72585, #ffd166, #4cc9f0, #9a8cff)",
      controls: [
        { key: "size", label: "大小", min: 1, max: 100, step: 1, value: 30 },
        { key: "spin", label: "旋轉 °/秒", min: 0, max: 180, step: 1, value: 15 }
      ] },
    { id: "bulge", name: "凸出放大鏡", desc: "在畫面中央做出球面凸起（負值變凹陷），像放大鏡、水滴（凸出）",
      swatch: "radial-gradient(circle, #ffe9a8 0 20%, #6a5acd 60%, #1a1530 100%)",
      controls: [
        { key: "radius", label: "半徑", min: 20, max: 1500, step: 10, value: 300 },
        { key: "height", label: "凸出量", min: -4, max: 4, step: 0.1, value: 1 }
      ] },
    { id: "echo", name: "回音殘影", desc: "把前幾格畫面疊上來做出拖影。要套在有動畫的圖層或預合成上（回音）",
      swatch: "linear-gradient(90deg, rgba(76,201,240,.15), rgba(76,201,240,.4) 50%, #4cc9f0 85%, #9a8cff)",
      controls: [
        { key: "etime", label: "間隔秒數", min: -0.5, max: -0.01, step: 0.01, value: -0.05 },
        { key: "count", label: "殘影數", min: 1, max: 30, step: 1, value: 8 },
        { key: "intensity", label: "起始強度", min: 0, max: 1, step: 0.05, value: 1 },
        { key: "decay", label: "衰減", min: 0, max: 1, step: 0.05, value: 0.7 }
      ] },
    { id: "huerot", name: "色相旋轉", desc: "整個畫面的顏色持續繞色環轉動，做迷幻、霓虹彩虹循環（色相/飽和度）",
      swatch: "linear-gradient(90deg, #f00, #ff0, #0f0, #0ff, #00f, #f0f, #f00)",
      controls: [
        { key: "speed", label: "速度 °/秒", min: 0, max: 360, step: 5, value: 90 },
        { key: "sat", label: "飽和度", min: -100, max: 100, step: 1, value: 0 }
      ] },
    { id: "tritone", name: "三色調", desc: "依亮度把畫面換成你指定的三個顏色，品牌色、MV 風格常用（三色調）",
      swatch: "linear-gradient(90deg, #210d4d, #f2337f, #ffe073)",
      controls: [
        { key: "hi", label: "亮部", type: "color", value: "#ffe073" },
        { key: "mid", label: "中間調", type: "color", value: "#f2337f" },
        { key: "sh", label: "暗部", type: "color", value: "#210d4d" },
        { key: "blend", label: "保留原色 %", min: 0, max: 100, step: 1, value: 0 }
      ] },
    { id: "leave", name: "保留單一顏色", desc: "畫面變黑白，只留下你選的顏色，引導視線（保留顏色）",
      swatch: "radial-gradient(circle at 60% 50%, #e0313b 0 22%, transparent 23%), linear-gradient(90deg, #333, #aaa)",
      controls: [
        { key: "color", label: "保留顏色", type: "color", value: "#e0313b" },
        { key: "tol", label: "容許度", min: 0, max: 100, step: 1, value: 25 },
        { key: "soft", label: "邊緣柔化", min: 0, max: 100, step: 1, value: 10 }
      ] }
  ];

  function hexToRgb01(hex) {
    var n = parseInt(hex.slice(1), 16);
    return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
  }

  function readParams(card, preset) {
    var out = {};
    preset.controls.forEach(function (c) {
      var el = card.querySelector('[data-key="' + c.key + '"]');
      out[c.key] = c.type === "color" ? hexToRgb01(el.value) : parseFloat(el.value);
    });
    return out;
  }

  // ---- UI ----
  var toastEl = document.getElementById("toast"), toastTimer;
  function toast(msg, bad) {
    toastEl.textContent = msg;
    toastEl.className = "show" + (bad ? " bad" : "");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { toastEl.className = ""; }, 2600);
  }

  window.FXLabToast = toast;   // 給 updater.js 用

  function setStatus(text, cls) {
    var s = document.getElementById("status");
    s.textContent = text;
    s.className = "status " + cls;
  }

  var optAdjust = document.getElementById("optAdjust");
  var optLive = document.getElementById("optLive");

  function buildCard(preset) {
    var card = document.createElement("div");
    card.className = "card";
    card.innerHTML =
      '<div class="card-head">' +
        '<div class="swatch" style="background:' + preset.swatch + '"></div>' +
        '<div><div class="card-title">' + preset.name + '</div>' +
        '<div class="card-desc">' + preset.desc + '</div></div>' +
        '<div class="chev">▸</div>' +
      '</div><div class="card-body"></div>';

    var body = card.querySelector(".card-body");
    preset.controls.forEach(function (c) {
      var row = document.createElement("div");
      row.className = "ctrl";
      if (c.type === "color") {
        row.innerHTML = '<label>' + c.label + '</label><input type="color" data-key="' + c.key +
                        '" value="' + c.value + '"><span></span>';
      } else {
        row.innerHTML = '<label>' + c.label + '</label>' +
          '<input type="range" data-key="' + c.key + '" min="' + c.min + '" max="' + c.max +
          '" step="' + c.step + '" value="' + c.value + '"><output>' + c.value + (c.unit || "") + '</output>';
        var input = row.querySelector("input"), out = row.querySelector("output");
        input.addEventListener("input", function () { out.textContent = input.value + (c.unit || ""); });
        input.addEventListener("dblclick", function () {   // 雙擊滑桿回到預設值
          input.value = c.value; input.dispatchEvent(new Event("input", { bubbles: true }));
        });
      }
      body.appendChild(row);
    });

    var btn = document.createElement("button");
    btn.textContent = "套用「" + preset.name + "」";
    body.appendChild(btn);

    card.querySelector(".card-head").addEventListener("click", function () {
      card.classList.toggle("open");
    });

    btn.addEventListener("click", function () {
      var params = readParams(card, preset);
      var script = "FXLab.apply(" + JSON.stringify(preset.id) + "," + JSON.stringify(params) + "," +
                   optAdjust.checked + "," + JSON.stringify(preset.name) + ")";
      evalHost(script).then(function (res) {
        var r = parse(res);
        toast(r.msg, !r.ok);
      });
    });

    // 即時更新（節流，避免拖滑桿時塞爆 undo 歷史）
    var timer;
    body.addEventListener("input", function () {
      if (!optLive.checked) return;
      clearTimeout(timer);
      timer = setTimeout(function () {
        var script = "FXLab.update(" + JSON.stringify(preset.id) + "," + JSON.stringify(readParams(card, preset)) + ")";
        evalHost(script).then(function (res) {
          var r = parse(res);
          if (!r.ok) toast(r.msg, true);
        });
      }, 150);
    });

    return card;
  }

  var list = document.getElementById("presets");
  PRESETS.forEach(function (p) { list.appendChild(buildCard(p)); });
  list.firstChild.classList.add("open");

  document.getElementById("btnRemove").addEventListener("click", function () {
    evalHost("FXLab.removeAll()").then(function (res) {
      var r = parse(res);
      toast(r.msg, !r.ok);
    });
  });

  // ================= 分頁切換 =================
  var tabButtons = document.querySelectorAll(".tabs button");
  Array.prototype.forEach.call(tabButtons, function (b) {
    b.addEventListener("click", function () {
      var tab = b.getAttribute("data-tab");
      Array.prototype.forEach.call(tabButtons, function (x) { x.classList.toggle("active", x === b); });
      Array.prototype.forEach.call(document.querySelectorAll(".tab-page"), function (pg) {
        pg.hidden = pg.id !== "tab-" + tab;
      });
      // 「即時更新」只對有滑桿的分頁有用
      document.getElementById("liveWrap").style.visibility = (tab === "mine") ? "hidden" : "";
      openTab(tab);
    });
  });

  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;   // 用 textContent，外掛名稱裡有特殊符號也不會出錯
    return e;
  }

  function showResult(res) {
    var r = parse(res);
    toast(r.msg, !r.ok);
    return r;
  }

  // ================= 我的預設（存在面板裡，重開 AE 也會保留） =================
  var STORE = "fxlab.myPresets";
  function loadMine() {
    try { return JSON.parse(localStorage.getItem(STORE)) || []; } catch (e) { return []; }
  }
  function saveMine(arr) { localStorage.setItem(STORE, JSON.stringify(arr)); }

  function renderMine() {
    var box = document.getElementById("myPresets");
    box.innerHTML = "";
    var mine = loadMine();
    if (!mine.length) {
      box.appendChild(el("div", "empty", "還沒有自己的預設。"));
      return;
    }
    mine.forEach(function (p) {
      var card = el("div", "my-card"), top = el("div", "top");
      var applyBtn = el("button", null, "套用"), delBtn = el("button", "ghost", "刪除");
      top.appendChild(el("div", "name", p.name));
      top.appendChild(applyBtn);
      top.appendChild(delBtn);
      card.appendChild(top);
      card.appendChild(el("div", "sub", p.effects.length + " 個特效：" +
        p.effects.map(function (e) { return e.name; }).join("、")));

      applyBtn.addEventListener("click", function () {
        evalHost("FXLab.applyCustom(" + JSON.stringify(p.effects) + "," + optAdjust.checked + "," +
                 JSON.stringify(p.name) + ")").then(showResult);
      });

      // 按兩次才刪除，避免手滑
      var armed = false, armTimer;
      delBtn.addEventListener("click", function () {
        if (!armed) {
          armed = true; delBtn.textContent = "確定？";
          armTimer = setTimeout(function () { armed = false; delBtn.textContent = "刪除"; }, 2500);
          return;
        }
        clearTimeout(armTimer);
        saveMine(loadMine().filter(function (x) { return x.name !== p.name; }));
        renderMine();
        toast("已刪除「" + p.name + "」");
      });

      box.appendChild(card);
    });
  }

  document.getElementById("btnSave").addEventListener("click", function () {
    var input = document.getElementById("presetName");
    var name = input.value.trim();
    if (!name) { toast("請先輸入預設名稱", true); input.focus(); return; }
    evalHost("FXLab.capture()").then(function (res) {
      var r = parse(res);
      if (!r.ok) return toast(r.msg, true);
      var effects;
      try { effects = JSON.parse(r.msg); } catch (e) { return toast("讀取特效資料失敗", true); }
      var mine = loadMine().filter(function (x) { return x.name !== name; }); // 同名就覆蓋
      mine.push({ name: name, effects: effects, saved: Date.now() });
      saveMine(mine);
      renderMine();
      input.value = "";
      toast("已儲存「" + name + "」（" + effects.length + " 個特效）");
    });
  });

  // ================= 已安裝的特效（每次開面板都向 AE 重新讀取） =================
  var allEffects = [];
  var fxList = document.getElementById("fxList");
  var fxSearch = document.getElementById("fxSearch");
  var optThird = document.getElementById("optThird");

  // matchName 以這些開頭的，大多是 AE 內建（含隨附的 Cycore、Keylight、Mocha 等）
  var BUNDLED = ["adbe", "cc ", "apc ", "keylight", "isl ", "mettle", "cinema 4d", "cineware", "mocha", "pedg", "psl "];
  function isThirdParty(match) {
    var m = match.toLowerCase();
    return !BUNDLED.some(function (p) { return m.indexOf(p) === 0; });
  }

  function renderEffects() {
    var q = fxSearch.value.trim().toLowerCase();
    var shown = allEffects.filter(function (e) {
      if (optThird.checked && !e.third) return false;
      return !q || e.name.toLowerCase().indexOf(q) >= 0 || e.cat.toLowerCase().indexOf(q) >= 0;
    });
    document.getElementById("fxCount").textContent = allEffects.length ? shown.length + " / " + allEffects.length : "";
    fxList.innerHTML = "";
    if (!shown.length) {
      fxList.appendChild(el("div", "empty", allEffects.length ? "沒有符合的特效。" : "讀不到特效清單（要在 AE 裡開啟面板）。"));
      return;
    }
    var lastCat = null;
    shown.forEach(function (e) {
      if (e.cat !== lastCat) { fxList.appendChild(el("div", "fx-cat-head", e.cat)); lastCat = e.cat; }
      var item = el("div", "fx-item");
      item.title = "點一下加到選取的圖層（" + e.match + "）";
      var text = el("div", "fx-text");
      text.appendChild(el("span", null, e.name));
      // 認得的外掛顯示一行用途；不認得的第三方外掛至少顯示分類
      var info = window.FXLabPluginInfo ? window.FXLabPluginInfo(e) : null;
      if (info) text.appendChild(el("span", "fx-sub", info));
      else if (e.third) text.appendChild(el("span", "fx-sub", "第三方特效 · 分類：" + e.cat + " · 加到圖層後在效果控制項調整"));
      item.appendChild(text);
      item.appendChild(el("span", "plus", "＋"));
      item.addEventListener("click", function () {
        evalHost("FXLab.applyEffect(" + JSON.stringify(e.match) + "," + JSON.stringify(e.name) + "," +
                 optAdjust.checked + ")").then(showResult);
      });
      fxList.appendChild(item);
    });
  }

  function loadEffects(force) {
    return scan("effects", force).then(function (list) {
      allEffects = (list || []).map(function (a) {
        return { name: a[0], cat: a[1], match: a[2], third: isThirdParty(a[2]) };
      });
      allEffects.sort(function (a, b) { return a.cat.localeCompare(b.cat) || a.name.localeCompare(b.name); });
      renderEffects();
      // 通知外掛介紹區（plugins.js、recommend.js）
      document.dispatchEvent(new CustomEvent("fxlab:effects", { detail: allEffects }));
      return { ok: !!list };
    });
  }

  fxSearch.addEventListener("input", renderEffects);
  optThird.addEventListener("change", renderEffects);
  document.getElementById("btnRefresh").addEventListener("click", function () {
    toast("重新讀取中…");
    loadEffects(true).then(function (r) {
      document.dispatchEvent(new CustomEvent("fxlab:rescan"));
      if (r.ok) toast("已重新讀取，共 " + allEffects.length + " 個特效");
      else toast("讀不到特效清單（要在 AE 裡開啟面板）", true);
    });
  });

  // ================= 掃描結果快取 =================
  // 特效清單、外掛資料夾、腳本資料夾都要 AE 一個一個讀檔案，掃描時 AE 會卡住。
  // 結果存在 localStorage：同一版 AE、7 天內直接用；按「重新整理」才重新掃描。
  // 而且只有打開「我的外掛」分頁時才需要，所以啟動時完全不掃描。
  var CACHE_PREFIX = "fxlab.scan.", CACHE_DAYS = 7, aeVersion = "", scanning = {};
  var FETCH = {
    effects: function () { return evalHost("FXLab.listEffects()").then(parse); },
    plugins: function () { return evalHost("FXLab.scanPlugins()").then(parse); },
    scripts: function () {
      return window.FXLabExtraCall ? window.FXLabExtraCall("scanScripts", [], true) : Promise.resolve(null);
    }
  };
  function scan(kind, force) {
    if (!force) {
      try {
        var c = JSON.parse(localStorage.getItem(CACHE_PREFIX + kind));
        if (c && aeVersion && c.ae === aeVersion && Date.now() - c.t < CACHE_DAYS * 864e5) return Promise.resolve(c.data);
      } catch (e) {}
      if (scanning[kind]) return scanning[kind];
    } else if (scanning[kind] && scanning[kind].forced) {
      return scanning[kind];   // 同一次「重新整理」裡兩個地方都要外掛清單時只掃一次
    }
    if (!cep) return Promise.resolve(null);
    var p = FETCH[kind]().then(function (r) {
      delete scanning[kind];
      if (!r || !r.ok) return null;
      var data;
      try { data = JSON.parse(r.msg); } catch (e) { return null; }
      if (aeVersion) {
        try { localStorage.setItem(CACHE_PREFIX + kind, JSON.stringify({ ae: aeVersion, t: Date.now(), data: data })); } catch (e) {}
      }
      return data;
    });
    p.forced = !!force;
    scanning[kind] = p;
    return p;
  }

  // 分頁第一次打開時才執行（例如才去讀外掛清單）
  var currentTab = "builtin", tabHooks = {}, tabOpened = {}, hostReady = false;
  function onTabOpen(tab, fn) {
    (tabHooks[tab] = tabHooks[tab] || []).push(fn);
    if (tabOpened[tab]) fn();
  }
  function openTab(tab) {
    currentTab = tab;
    document.dispatchEvent(new CustomEvent("fxlab:tab", { detail: tab }));
    if (tabOpened[tab] || !hostReady) return;   // 主機還沒連上時先等，連上後再補跑
    tabOpened[tab] = true;
    (tabHooks[tab] || []).forEach(function (fn) { try { fn(); } catch (e) { if (window.console) console.error(e); } });
  }
  onTabOpen("mine", function () { loadEffects(); });

  renderMine();

  // 給 exprtab.js 等其他分頁共用
  window.FXLabUI = {
    evalHost: evalHost, parse: parse, toast: toast, el: el, showResult: showResult,
    isLive: function () { return optLive.checked; },
    useAdjust: function () { return optAdjust.checked; },
    scan: scan, onTabOpen: onTabOpen,
    currentTab: function () { return currentTab; }
  };

  // ================= 啟動 =================
  // 主機腳本沒載入時：自己重新載入一次 host.jsx，失敗就把 AE 回報的錯誤（第幾行、什麼錯）顯示出來
  function hostPath() {
    var p = decodeURI(cep.getSystemPath("extension"));
    p = /^file:\/\/\/[A-Za-z]:/.test(p) ? p.replace("file:///", "") : p.replace("file://", "");
    return p + "/jsx/host.jsx";
  }
  function reloadHost() {
    var script = "(function(){try{$.evalFile(File(" + JSON.stringify(hostPath()) + "));" +
      "return (typeof FXLab !== 'undefined') ? 'ok|' + FXLab.ping() : 'error|載入後找不到 FXLab';}" +
      "catch(e){return 'error|host.jsx 第 ' + e.line + ' 行：' + e.toString();}})()";
    return evalHost(script);
  }
  function startup(res) {
    var r = parse(res);
    if (r.ok) { aeVersion = r.msg; setStatus("AE " + r.msg.split("x")[0], "ok"); }
    else setStatus(cep ? "主機腳本未載入" : "預覽模式", "bad");
    hostReady = true;
    openTab(currentTab);
  }
  evalHost("FXLab.ping()").then(function (res) {
    if (!cep || parse(res).ok) return startup(res);
    reloadHost().then(function (res2) {
      var r2 = parse(res2);
      if (r2.ok) return evalHost("FXLab.ping()").then(startup);
      startup(res);
      setStatus("主機腳本載入失敗：" + r2.msg, "bad");
      document.getElementById("status").title = r2.msg;
      if (window.console) console.error("[FX Lab] host.jsx", r2.msg);
    });
  });
})();
