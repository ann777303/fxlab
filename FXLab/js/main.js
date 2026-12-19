/* FX Lab — 面板端（在 AE 內建的 Chromium 裡執行） */
(function () {
  "use strict";

  // CEP 會注入 window.__adobe_cep__；不用另外下載 CSInterface.js
  var cep = window.__adobe_cep__;

  function evalHost(script) {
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

  function loadEffects() {
    return evalHost("FXLab.listEffects()").then(function (res) {
      var r = parse(res);
      if (r.ok) {
        try {
          allEffects = JSON.parse(r.msg).map(function (a) {
            return { name: a[0], cat: a[1], match: a[2], third: isThirdParty(a[2]) };
          });
          allEffects.sort(function (a, b) { return a.cat.localeCompare(b.cat) || a.name.localeCompare(b.name); });
        } catch (e) { allEffects = []; }
      }
      renderEffects();
      // 通知外掛介紹區（plugins.js）
      document.dispatchEvent(new CustomEvent("fxlab:effects", { detail: allEffects }));
      return r;
    });
  }

  fxSearch.addEventListener("input", renderEffects);
  optThird.addEventListener("change", renderEffects);
  document.getElementById("btnRefresh").addEventListener("click", function () {
    loadEffects().then(function (r) {
      if (r.ok) toast("已重新讀取，共 " + allEffects.length + " 個特效");
      else toast(r.msg, true);
    });
  });

  renderMine();

  // 給 exprtab.js 等其他分頁共用
  window.FXLabUI = {
    evalHost: evalHost, parse: parse, toast: toast, el: el, showResult: showResult,
    isLive: function () { return optLive.checked; },
    useAdjust: function () { return optAdjust.checked; }
  };

  // ================= 啟動 =================
  evalHost("FXLab.ping()").then(function (res) {
    var r = parse(res);
    if (r.ok) setStatus("AE " + r.msg.split("x")[0], "ok");
    else setStatus(cep ? "主機腳本未載入" : "預覽模式", "bad");
    loadEffects();
  });
})();
