/*
 * FX Lab — 「文字」分頁
 * LRC 匯入歌詞、文字底暈、文字內暗角、Multiply 底影。
 * 主機端程式在 jsx/texttools.jsx，第一次使用時才載入（不用改 host.jsx）。
 */
(function () {
  "use strict";
  var UI = window.FXLabUI;
  if (!UI) return;
  var el = UI.el;
  var cep = window.__adobe_cep__;

  // ---- 這個分頁自己的樣式（不動 style.css，避免被自動更新蓋掉）----
  var css = document.createElement("style");
  css.textContent =
    ".tt-select{font:inherit;color:var(--text);background:var(--bg);border:1px solid var(--line);border-radius:4px;padding:4px 6px;width:100%}" +
    ".tt-row{display:grid;grid-template-columns:64px 1fr;align-items:center;gap:8px;margin:7px 0}" +
    ".tt-row label{color:var(--muted)}" +
    ".tt-swatches{display:flex;gap:4px;margin:-2px 0 6px 72px}" +
    ".tt-swatches button{width:auto;margin:0;padding:2px 8px;font-size:11px;font-weight:400}" +
    ".tt-btns{display:flex;gap:6px}.tt-btns button{margin-top:6px}" +
    ".tt-note{color:var(--muted);font-size:11px;margin:4px 0 2px}" +
    ".tt-area{font:inherit;font-size:12px;line-height:1.5;color:var(--text);background:var(--bg);border:1px solid var(--line);border-radius:4px;padding:6px 8px;width:100%;min-height:170px;resize:vertical;box-sizing:border-box;user-select:text;outline:none}" +
    ".tt-area:focus{border-color:var(--accent)}";
  document.head.appendChild(css);

  // ---- 載入主機端 texttools.jsx ----
  function hostFile() {
    var p = decodeURI(cep.getSystemPath("extension"));
    p = /^file:\/\/\/[A-Za-z]:/.test(p) ? p.replace("file:///", "") : p.replace("file://", "");
    return p + "/jsx/texttools.jsx";
  }
  var loaded = false;
  function ensureHost() {
    if (loaded) return Promise.resolve(true);
    if (!cep) return Promise.resolve(false);
    var script = "(function(){try{if(typeof FXLabText==='undefined'){$.evalFile(File(" + JSON.stringify(hostFile()) + "));}" +
      "return (typeof FXLabText!=='undefined')?'ok|loaded':'error|載入後找不到 FXLabText';}" +
      "catch(e){return 'error|texttools.jsx 第 '+e.line+' 行：'+e.toString();}})()";
    return UI.evalHost(script).then(function (res) {
      var r = UI.parse(res);
      if (!r.ok) { UI.toast(r.msg, true); return false; }
      loaded = true;
      return true;
    });
  }
  function call(fn, args) {
    return ensureHost().then(function (okHost) {
      if (!okHost) { if (!cep) UI.toast("要在 After Effects 裡才能用", true); return; }
      var a = args.map(function (x) { return JSON.stringify(x); }).join(",");
      return UI.evalHost("FXLabText." + fn + "(" + a + ")").then(UI.showResult);
    });
  }

  function hexToRgb01(hex) {
    var n = parseInt(hex.slice(1), 16);
    return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
  }

  // ---- 表單元件 ----
  function range(body, key, label, min, max, step, value, unit) {
    var row = el("div", "ctrl");
    row.innerHTML = '<label>' + label + '</label><input type="range" data-key="' + key + '" min="' + min +
      '" max="' + max + '" step="' + step + '" value="' + value + '"><output>' + value + (unit || "") + '</output>';
    var input = row.querySelector("input"), out = row.querySelector("output");
    input.addEventListener("input", function () { out.textContent = input.value + (unit || ""); });
    input.addEventListener("dblclick", function () { input.value = value; out.textContent = value + (unit || ""); });
    body.appendChild(row);
  }
  function select(body, key, label, opts, value) {
    var row = el("div", "tt-row"), lab = el("label", null, label), s = document.createElement("select");
    s.className = "tt-select"; s.setAttribute("data-key", key);
    opts.forEach(function (o) {
      var op = document.createElement("option"); op.value = o[0]; op.textContent = o[1];
      if (o[0] === value) op.selected = true; s.appendChild(op);
    });
    row.appendChild(lab); row.appendChild(s); body.appendChild(row);
  }
  function color(body, key, label, value, presets) {
    var row = el("div", "ctrl");
    row.innerHTML = '<label>' + label + '</label><input type="color" data-key="' + key + '" value="' + value + '"><span></span>';
    body.appendChild(row);
    if (presets) {
      var sw = el("div", "tt-swatches"), input = row.querySelector("input");
      presets.forEach(function (p) {
        var b = el("button", "ghost", p[0]);
        b.addEventListener("click", function () { input.value = p[1]; });
        sw.appendChild(b);
      });
      body.appendChild(sw);
    }
  }
  function check(body, key, label, value) {
    var l = el("label", "toggle"), i = document.createElement("input");
    i.type = "checkbox"; i.checked = value; i.setAttribute("data-key", key);
    l.appendChild(i); l.appendChild(document.createTextNode(" " + label));
    body.appendChild(l);
  }
  function read(body) {
    var out = {};
    Array.prototype.forEach.call(body.querySelectorAll("[data-key]"), function (x) {
      var k = x.getAttribute("data-key");
      if (x.tagName === "TEXTAREA") out[k] = x.value;
      else if (x.type === "checkbox") out[k] = x.checked;
      else if (x.type === "color") out[k] = hexToRgb01(x.value);
      else if (x.tagName === "SELECT") out[k] = isNaN(parseFloat(x.value)) ? x.value : parseFloat(x.value);
      else out[k] = parseFloat(x.value);
    });
    return out;
  }
  var SCOPES = [["recursive", "目前合成＋所有預合成"], ["all", "目前合成的所有文字"], ["selected", "只套用選取的文字圖層"]];

  function card(title, desc, swatch, build) {
    var c = el("div", "card");
    c.innerHTML = '<div class="card-head"><div class="swatch" style="background:' + swatch + '"></div>' +
      '<div><div class="card-title"></div><div class="card-desc"></div></div><div class="chev">▸</div></div>' +
      '<div class="card-body"></div>';
    c.querySelector(".card-title").textContent = title;
    c.querySelector(".card-desc").textContent = desc;
    c.querySelector(".card-head").addEventListener("click", function () { c.classList.toggle("open"); });
    build(c.querySelector(".card-body"));
    return c;
  }
  function buttons(body, applyText, onApply, onRemove) {
    var row = el("div", "tt-btns"), a = el("button", null, applyText);
    a.addEventListener("click", onApply); row.appendChild(a);
    if (onRemove) { var r = el("button", "ghost", "移除"); r.addEventListener("click", onRemove); row.appendChild(r); }
    body.appendChild(row);
  }

  // ---- 分頁內容 ----
  var list = document.getElementById("textList");

  list.appendChild(card("LRC 匯入歌詞", "每句歌詞一個文字圖層，時間自動對好",
    "repeating-linear-gradient(180deg,#2a2a30 0 9px,#f2ede4 9px 11px,#2a2a30 11px 18px)", function (b) {
      b.appendChild(el("div", "tt-note", "先選取一個設好字型、大小、顏色的文字圖層當樣板（沒選就用預設的米白 60 號字）。"));
      range(b, "shift", "音樂起點", 0, 30, 0.1, 0, "s");
      range(b, "maxDur", "最長停留", 3, 20, 0.5, 10, "s");
      check(b, "fade", "自動淡入、往上浮（Expression）", true);
      // 在面板裡讀檔（不靠 AE 的開檔對話框），也自動判斷 UTF-8 / Big5 / GBK 編碼
      var picker = document.createElement("input");
      picker.type = "file"; picker.accept = ".lrc,.txt"; picker.style.display = "none";
      b.appendChild(picker);
      function decode(buf) {
        var bytes = new Uint8Array(buf), encs = ["utf-8", "big5", "gbk"];
        for (var i = 0; i < encs.length; i++) {
          try { return new TextDecoder(encs[i], { fatal: true }).decode(bytes).replace(/^\uFEFF/, ""); } catch (e) {}
        }
        return new TextDecoder("utf-8").decode(bytes);
      }
      picker.addEventListener("change", function () {
        var file = picker.files && picker.files[0];
        if (!file) return;
        var fr = new FileReader();
        fr.onload = function () {
          var text = decode(fr.result);
          if (!/\[\d+:\d+/.test(text)) { UI.toast("這個檔案裡找不到 [00:00.00] 這種時間碼，確定是 LRC 嗎？", true); return; }
          var p = read(b); p.text = text;
          UI.toast("讀到「" + file.name + "」，匯入中…");
          call("lrcImport", [p]);
        };
        fr.onerror = function () { UI.toast("讀不到這個檔案", true); };
        fr.readAsArrayBuffer(file);
        picker.value = "";
      });
      buttons(b, "選擇 LRC 檔並匯入", function () { picker.click(); });
      b.appendChild(el("div", "tt-note", "編碼會自動判斷（UTF-8、Big5、GBK）。按下去沒反應的話，先點一下主合成的時間軸再按。"));
    }));

  list.appendChild(card("文字底暈", "字的底部加一層深色微暈，淺色畫面上也看得清楚",
    "radial-gradient(ellipse at center,#f2ede4 0 18%,#1b2427 45%,#3a3f42 100%)", function (b) {
      select(b, "scope", "範圍", SCOPES, "recursive");
      color(b, "color", "顏色", "#1b2427", [["墨青", "#1b2427"], ["墨褐", "#2a1e1b"], ["黑", "#000000"]]);
      range(b, "op1", "貼合強度", 0, 100, 1, 45, "%");
      range(b, "soft1", "貼合柔焦", 0, 30, 0.5, 4);
      range(b, "op2", "擴散強度", 0, 100, 1, 30, "%");
      range(b, "soft2", "擴散柔焦", 0, 150, 1, 35);
      check(b, "link", "建立「文字底暈控制」，之後改一處全部同步", false);
      buttons(b, "套用底暈",
        function () { call("glow", [read(b)]); },
        function () { call("remove", ["glow", read(b).scope]); });
    }));

  list.appendChild(card("文字內暗角", "字的內部中間亮、邊緣暗，顏色自動取自文字本身",
    "radial-gradient(circle,#fef7ef 0 30%,#b3aca2 100%)", function (b) {
      select(b, "scope", "範圍", SCOPES, "recursive");
      select(b, "mode", "樣式", [["1", "放射暗角（中間亮、四周暗）"], ["2", "上亮下暗"], ["3", "下亮上暗"]], "1");
      range(b, "dark", "邊緣暗度", 0, 80, 1, 30, "%");
      range(b, "spread", "漸層範圍", 50, 200, 5, 110, "%");
      check(b, "link", "建立「文字內暗角控制」，之後改一處全部同步", false);
      buttons(b, "套用內暗角",
        function () { var p = read(b); p.mode = parseInt(p.mode, 10); call("inner", [p]); },
        function () { call("remove", ["inner", read(b).scope]); });
    }));

  list.appendChild(card("Multiply 底影", "複製文字到正下方，Multiply 混合的雙層擴散陰影",
    "linear-gradient(135deg,#13222c,#4a5a63 60%,#c9d3d6)", function (b) {
      select(b, "scope", "範圍", SCOPES, "all");
      color(b, "color", "顏色", "#13222c", [["深普魯士藍", "#13222c"], ["深墨褐", "#241b19"]]);
      range(b, "op1", "貼合強度", 1, 100, 1, 55, "%");
      range(b, "soft1", "貼合柔焦", 0, 40, 0.5, 8);
      range(b, "op2", "擴散強度", 0, 100, 1, 30, "%");
      range(b, "soft2", "擴散柔焦", 0, 150, 1, 55);
      check(b, "ink", "加宣紙微暈邊緣", false);
      check(b, "link", "同步文字內容與變形（混排字級請取消）", true);
      buttons(b, "套用底影",
        function () { call("shadow", [read(b)]); },
        function () { call("remove", ["shadow", read(b).scope]); });
      b.appendChild(el("div", "tt-note", "和「文字底暈」擇一使用就好，兩個一起會太黑。"));
    }));

  // ---- 片尾名單 ----
  var CREDITS_KEY = "fxlab.creditsText";
  var CREDITS_SAMPLE = "# 花骨朵\n\n原唱：\n作詞：\n作曲：\n編曲：\n混音：歪歪Mixing\nA&R：百方\n\n插畫：\n動態／後製：\n\n感謝觀看";
  list.appendChild(card("片尾名單", "貼上名單，自動排成兩欄，捲動或一頁一頁淡入",
    "linear-gradient(180deg,#15151a 0 20%,#f2ede4 20% 24%,#15151a 24% 40%,#f2ede4 40% 44%,#15151a 44% 60%,#f2ede4 60% 64%,#15151a 64%)", function (b) {
      b.appendChild(el("div", "tt-note", "一行一筆：「職稱：名字」分兩欄，多個名字用頓號；# 開頭是大標題；空一行是間隔（翻頁模式下是換頁）。先選一句歌詞的文字圖層，名單會沿用它的字型和顏色。"));
      var ta = document.createElement("textarea");
      ta.className = "tt-area"; ta.setAttribute("data-key", "text"); ta.spellcheck = false;
      try { ta.value = localStorage.getItem(CREDITS_KEY) || CREDITS_SAMPLE; } catch (e) { ta.value = CREDITS_SAMPLE; }
      ta.addEventListener("input", function () { try { localStorage.setItem(CREDITS_KEY, ta.value); } catch (e) {} });
      b.appendChild(ta);
      select(b, "mode", "樣式", [["scroll", "由下往上捲動（電影片尾）"], ["page", "一頁一頁淡入淡出"]], "scroll");
      range(b, "dur", "總長度", 5, 60, 0.5, 15, "s");
      range(b, "size", "名字字級", 16, 72, 1, 34);
      range(b, "gap", "兩欄間距", 10, 200, 2, 48);
      range(b, "lead", "行距倍數", 1.2, 2.6, 0.1, 1.7);
      check(b, "atTime", "放在主合成目前時間指標的位置", true);
      buttons(b, "建立片尾名單", function () { call("credits", [read(b)]); });
      var reset = el("button", "ghost", "恢復範本");
      reset.style.marginTop = "6px";
      reset.addEventListener("click", function () { ta.value = CREDITS_SAMPLE; try { localStorage.setItem(CREDITS_KEY, ta.value); } catch (e) {} });
      b.appendChild(reset);
      b.appendChild(el("div", "tt-note", "建好之後可以用上面的「文字底暈」，範圍選含預合成，名單也會套上底暈。"));
    }));
})();
