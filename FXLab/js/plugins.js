/*
 * FX Lab — 外掛介紹
 * 偵測方式：特效清單（app.effects）裡的名稱 + 掃描這個 AE 的外掛資料夾（抓得到 FX Console 這類不在特效清單的工具）。
 * guess: true 的說明是依外掛名稱推測，官方資料查不到，會在畫面上標示。
 */
(function () {
  "use strict";
  var UI = window.FXLabUI;
  if (!UI) return;
  var el = UI.el, TAU = Math.PI * 2;

  // ---------- 小工具 ----------
  function dot(c, x, y, r, col) { if (r <= 0) return; c.fillStyle = col; c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill(); }
  function bg(c, col) { c.fillStyle = col || "#15151a"; c.fillRect(0, 0, 96, 60); }
  function hash(n) { n = Math.sin(n * 127.1 + 311.7) * 43758.5453; return n - Math.floor(n); }
  function wave(x, t, ph, amp) { return 30 + Math.sin(x / 14 + t * 1.6 + ph) * amp; }
  var PAL = ["#9a8cff", "#4cc9f0", "#f72585", "#ffd166", "#06d6a0", "#ff8a5b"];

  // ---------- 外掛資料 ----------
  var KB = [
    { id: "volna", keys: ["volna"], name: "Volna 2", vendor: "irrealix", price: "付費",
      desc: "進階描邊外掛：沿著遮色片畫線，還能在兩條遮色片之間自動補出很多條漸變的線，做出等高線、線條藝術。支援漸層、粗細漸變、箭頭、雜訊扭曲。",
      where: "純色圖層上畫 1~2 條遮色片 → 效果選單套用 Volna → 調線條數（Iterations）與漸層",
      draw: function (c, t) {
        bg(c); var n = 9;
        for (var i = 0; i < n; i++) {
          var k = i / (n - 1);
          c.strokeStyle = "hsl(" + (260 - k * 150) + ",85%,65%)"; c.lineWidth = 1;
          c.beginPath();
          for (var x = 0; x <= 96; x += 3) {
            var y = (wave(x, t, 0, 8) - 18) * (1 - k) + (wave(x, t, 2.5, 6) + 16) * k;
            x ? c.lineTo(x, y) : c.moveTo(x, y);
          }
          c.stroke();
        }
      } },

    { id: "boa", keys: ["bao_boa", "bao boa", "boa"], name: "BAO Boa", vendor: "BAO Plugins", price: "付費",
      desc: "沿著遮色片路徑彎曲、變形整個圖層：讓文字、圖片、緞帶順著曲線走，像蛇一樣蜿蜒，還能沿路徑滑動。",
      where: "在要彎曲的圖層畫一條遮色片路徑 → 套用 Boa → 選擇路徑，調位移讓圖層沿路徑移動",
      draw: function (c, t) {
        bg(c); c.lineCap = "butt";
        function path() { c.beginPath(); for (var x = -4; x <= 100; x += 2) { var y = 30 + Math.sin(x / 13 + 0.6) * 14; x > -4 ? c.lineTo(x, y) : c.moveTo(x, y); } }
        c.lineWidth = 10; c.strokeStyle = "#2a2440"; path(); c.stroke();
        c.setLineDash([7, 7]); c.lineDashOffset = -t * 18;
        c.strokeStyle = PAL[2]; path(); c.stroke();
        c.lineDashOffset = -t * 18 + 7; c.strokeStyle = PAL[3]; path(); c.stroke();
        c.setLineDash([]);
      } },

    { id: "polyline", keys: ["polyline"], name: "Polyline Pro", vendor: "Motion Boutique", price: "付費",
      desc: "產生由多段直線組成的彩色折線，可以在 AE 的真實 3D 空間裡做動畫，顏色、粗細都能控制。只做直線段，不做平滑曲線。",
      where: "純色圖層套用 Polyline → 設定點數與分佈 → 打開 3D 攝影機繞著拍",
      draw: function (c, t) {
        bg(c); var pts = [];
        for (var i = 0; i < 14; i++) {
          var a = i * 0.9 + t * 0.7, x = Math.cos(a) * 30, z = Math.sin(a) * 30, y = (hash(i) - 0.5) * 36;
          var s = 70 / (z + 90); pts.push([48 + x * s * 1.4, 30 + y * s * 1.4]);
        }
        for (var j = 1; j < pts.length; j++) {
          c.strokeStyle = "hsl(" + (190 + j * 12) + ",85%,62%)"; c.lineWidth = 1.4;
          c.beginPath(); c.moveTo(pts[j - 1][0], pts[j - 1][1]); c.lineTo(pts[j][0], pts[j][1]); c.stroke();
        }
        pts.forEach(function (p) { dot(c, p[0], p[1], 1.4, "#fff"); });
      } },

    { id: "omino_halftone", keys: ["omino_halftone"], name: "omino halftone", vendor: "omino（免費）", price: "免費",
      desc: "把畫面轉成大小不一的圓點（半色調網點），做出印刷、漫畫、普普藝術的質感。",
      where: "效果選單 › omino 分類 › omino halftone",
      draw: function (c, t) {
        bg(c, "#141220");
        for (var y = 3; y < 60; y += 6) for (var x = 3; x < 96; x += 6) {
          var d = Math.hypot(x - 48 - Math.cos(t) * 20, y - 30);
          dot(c, x, y, 2.8 * (0.5 + 0.5 * Math.sin(d / 7 - t * 3)), PAL[2]);
        }
      } },

    { id: "omino_kaleidoscope", keys: ["omino_kaleidoscope"], name: "omino kaleidoscope", vendor: "omino（免費）", price: "免費",
      desc: "萬花筒：把畫面切成多個鏡像扇形，任何素材都能變成對稱的萬花筒圖樣。",
      where: "效果選單 › omino 分類 › omino kaleidoscope",
      draw: function (c, t) {
        bg(c, "#0e0e16"); var n = 8, w = TAU / n;
        for (var i = 0; i < n; i++) {
          c.save(); c.translate(48, 30); c.rotate(i * w + t * 0.2); if (i % 2) c.scale(1, -1);
          c.beginPath(); c.moveTo(0, 0); c.arc(0, 0, 60, 0, w + 0.01); c.closePath(); c.clip();
          for (var k = 0; k < 4; k++) {
            var r = 6 + k * 7 + Math.sin(t * 1.3 + k) * 3, a = w * (0.5 + 0.4 * Math.sin(t + k * 1.7));
            dot(c, Math.cos(a) * r, Math.sin(a) * r, 2 + k * 0.8, PAL[k]);
          }
          c.restore();
        }
      } },

    { id: "omino_snake", keys: ["omino_snake"], name: "omino snake", vendor: "omino（免費）", price: "免費",
      desc: "把圖層沿著遮色片路徑捲動、包覆，像一條蛇順著路徑爬。它把圖像切成細三角形貼上去，所以效果會有點粗獷。",
      where: "在圖層上畫遮色片路徑 → 效果選單 › omino 分類 › omino snake",
      draw: function (c, t) {
        bg(c);
        for (var i = 0; i < 22; i++) {
          var u = i / 21, x = 6 + u * 84, y = 30 + Math.sin(u * 6 + t * 2) * 15;
          var x2 = 6 + (u + 1 / 21) * 84, y2 = 30 + Math.sin((u + 1 / 21) * 6 + t * 2) * 15;
          var ang = Math.atan2(y2 - y, x2 - x);
          c.save(); c.translate(x, y); c.rotate(ang);
          c.fillStyle = i % 2 ? PAL[0] : PAL[1]; c.beginPath(); c.moveTo(0, -5); c.lineTo(4.4, 0); c.lineTo(0, 5); c.closePath(); c.fill();
          c.restore();
        }
      } },

    { id: "omino_diffusion", keys: ["omino_diffusion"], name: "omino diffusion", vendor: "omino（免費）", price: "免費", guess: true,
      desc: "擴散類效果，可能是柔光擴散或抖色擴散。官方沒有詳細說明，建議套用後調參數看看。另外有使用者回報：這個效果在 AE 裡看得到，算圖輸出後卻消失，用之前先試算一小段。",
      where: "效果選單 › omino 分類 › omino diffusion",
      draw: function (c, t) {
        bg(c, "#0c0c12");
        c.shadowColor = "#ffb3d9"; c.shadowBlur = 10 + Math.sin(t * 2) * 4;
        dot(c, 48, 30, 12, "#ffe6f2"); c.shadowBlur = 0;
        c.globalAlpha = 0.25; dot(c, 48, 30, 20 + Math.sin(t * 2) * 3, "#ff6fb5"); c.globalAlpha = 1;
      } },

    { id: "omino_squares", keys: ["omino_squares"], name: "omino squares", vendor: "omino（免費）", price: "免費", guess: true,
      desc: "把畫面轉成方格、方塊組成的圖樣。官方沒有詳細說明，請套用後實際看效果。",
      where: "效果選單 › omino 分類 › omino squares",
      draw: function (c, t) {
        bg(c);
        for (var y = 0; y < 60; y += 10) for (var x = 0; x < 96; x += 10) {
          var s = 3 + 6 * (0.5 + 0.5 * Math.sin(t * 2 + x * 0.08 + y * 0.12));
          c.fillStyle = PAL[((x + y) / 10) % 4]; c.fillRect(x + 5 - s / 2, y + 5 - s / 2, s, s);
        }
      } },

    { id: "omino_sphere_map", keys: ["omino_sphere_map"], name: "omino sphere map", vendor: "omino（免費）", price: "免費", guess: true,
      desc: "把平面圖層包到球體上，做出地球儀、旋轉星球之類的效果。官方沒有詳細說明，請套用後實際看效果。",
      where: "效果選單 › omino 分類 › omino sphere map",
      draw: function (c, t) {
        bg(c, "#0b0d14"); c.save(); c.beginPath(); c.arc(48, 30, 24, 0, TAU); c.clip();
        c.fillStyle = "#1d4e89"; c.fillRect(0, 0, 96, 60);
        for (var i = -6; i < 8; i++) {
          var x = ((i * 8 + t * 10) % 112) - 8;
          for (var y = 8; y < 56; y += 6) {
            var dx = (x - 48) / 24; if (Math.abs(dx) >= 1) continue;
            var px = 48 + Math.sin(dx * Math.PI / 2) * 24;
            dot(c, px, y, 1.6 * Math.cos(dx * Math.PI / 2) + 0.3, i % 2 ? PAL[4] : PAL[3]);
          }
        }
        var g = c.createRadialGradient(40, 22, 2, 48, 30, 26); g.addColorStop(0, "rgba(255,255,255,.25)"); g.addColorStop(1, "rgba(0,0,0,.45)");
        c.fillStyle = g; c.fillRect(0, 0, 96, 60); c.restore();
      } },

    { id: "omino_color_extract", keys: ["omino_color_extract"], name: "omino color extract", vendor: "omino（免費）", price: "免費", guess: true,
      desc: "從畫面中擷取、分離出特定的顏色。官方沒有詳細說明，請套用後實際看效果。",
      where: "效果選單 › omino 分類 › omino color extract",
      draw: function (c, t) {
        bg(c);
        for (var i = 0; i < 6; i++) {
          var keep = i === Math.floor(t) % 6;
          var g = Math.round(90 + i * 20);
          dot(c, 10 + i * 15.2, 30 + Math.sin(t * 2 + i) * 6, 6, keep ? PAL[i] : "rgb(" + g + "," + g + "," + g + ")");
        }
      } },

    { id: "omino_test", keys: ["omino_test"], name: "omino test", vendor: "omino（免費）", price: "免費",
      desc: "開發者用的測試效果，套件裡附帶的，一般製作用不到。",
      where: "效果選單 › omino 分類",
      draw: function (c) {
        var cols = ["#c0c0c0", "#c0c000", "#00c0c0", "#00c000", "#c000c0", "#c00000", "#0000c0"];
        for (var i = 0; i < 7; i++) { c.fillStyle = cols[i]; c.fillRect(i * 96 / 7, 0, 96 / 7 + 1, 44); }
        c.fillStyle = "#111"; c.fillRect(0, 44, 96, 16);
      } },

    { id: "fxconsole", keys: ["fxconsole", "fx console"], name: "FX Console", vendor: "Video Copilot", price: "免費", tool: true,
      desc: "免費的工作流程工具，不是特效：按 Ctrl+Space 跳出搜尋框，打幾個字就能快速套用任何特效或預設。還有快照功能，可以存下畫面、四張並排比較、匯出 PNG。",
      where: "在合成視窗按 Ctrl+Space 搜尋；快照在 視窗 › FX Console",
      draw: function (c, t) {
        bg(c, "#1b1c22");
        c.fillStyle = "#2c2d36"; c.fillRect(10, 8, 76, 12);
        var word = "glow", n = Math.min(4, Math.floor((t % 3) * 3));
        c.fillStyle = "#fff"; c.font = "8px Consolas, monospace"; c.textBaseline = "middle"; c.fillText(word.slice(0, n), 14, 14.5);
        if (Math.floor(t * 3) % 2) c.fillRect(14 + n * 4.5, 10, 1, 9);
        var items = ["Glow", "Deep Glow", "Glow (Legacy)"];
        for (var i = 0; i < 3; i++) {
          if (n < 2) break;
          c.fillStyle = i === 0 ? "#4f8cff" : "#24252d"; c.fillRect(10, 23 + i * 11, 76, 10);
          c.fillStyle = "#ddd"; c.fillText(items[i], 14, 28.5 + i * 11);
        }
      } },

    { id: "animcomposer", keys: ["animationcomposer", "animation composer"], name: "Animation Composer", vendor: "Mister Horse", price: "免費（另有付費素材包）", tool: true,
      desc: "免費的動畫預設庫面板：可以瀏覽上千種文字動畫、轉場、形狀元素、疊加層（顆粒、光漏），拖到圖層上就套用。第 4 版的預覽速度快很多。",
      where: "視窗 › 擴充功能 › Animation Composer",
      draw: function (c, t) {
        bg(c, "#17171d");
        for (var i = 0; i < 6; i++) {
          var x = 6 + (i % 3) * 30, y = 6 + Math.floor(i / 3) * 26, hot = i === Math.floor(t * 0.8) % 6;
          c.fillStyle = hot ? "#2f3350" : "#22232b"; c.fillRect(x, y, 26, 22);
          var k = (t * 1.5 + i * 0.4) % 1;
          if (i % 3 === 0) dot(c, x + 4 + k * 18, y + 11, 3, PAL[i % 6]);
          else if (i % 3 === 1) { c.fillStyle = PAL[i % 6]; c.fillRect(x + 4, y + 9, 18 * k, 4); }
          else { c.save(); c.translate(x + 13, y + 11); c.rotate(k * TAU); c.fillStyle = PAL[i % 6]; c.fillRect(-4, -4, 8, 8); c.restore(); }
          if (hot) { c.strokeStyle = "#4f8cff"; c.lineWidth = 1; c.strokeRect(x + 0.5, y + 0.5, 25, 21); }
        }
      } },

    { id: "mhpc", keys: ["mhpc"], name: "Premiere Composer 輔助元件", vendor: "Mister Horse", price: "免費", tool: true,
      desc: "Mister Horse 的 Premiere Composer 附帶的背景元件，負責讓 AE 幫 Premiere 算出動畫。會自動運作，不用手動操作。",
      where: "不需要操作",
      draw: function (c, t) {
        bg(c);
        c.fillStyle = "#2a1a4a"; c.fillRect(10, 18, 24, 24); c.fillStyle = "#00005b"; c.fillRect(62, 18, 24, 24);
        c.fillStyle = "#e2b3ff"; c.font = "bold 10px sans-serif"; c.textBaseline = "middle"; c.textAlign = "center";
        c.fillText("Pr", 22, 30); c.fillStyle = "#9999ff"; c.fillText("Ae", 74, 30); c.textAlign = "left";
        var k = (t % 1.5) / 1.5; dot(c, 36 + k * 24, 30, 2, "#fff");
      } }
  ];

  function lc(s) { return String(s || "").toLowerCase(); }
  function matchKB(names) {
    for (var i = 0; i < KB.length; i++) {
      for (var j = 0; j < KB[i].keys.length; j++) {
        for (var k = 0; k < names.length; k++) {
          if (lc(names[k]).indexOf(KB[i].keys[j]) >= 0) return KB[i];
        }
      }
    }
    return null;
  }

  // 給「已安裝的特效」清單用：認得的外掛回傳一行說明
  window.FXLabPluginInfo = function (e) {
    var k = matchKB([e.match, e.name]);
    if (!k) return null;
    return (k.guess ? "（推測）" : "") + k.desc.split("。")[0];
  };

  // ---------- 偵測與畫面 ----------
  var found = {}, guide = document.getElementById("pluginGuide"), canvases = [];

  function render() {
    guide.innerHTML = "";
    canvases = [];
    var list = KB.filter(function (k) { return found[k.id]; });
    document.getElementById("guideCount").textContent = list.length ? list.length + " 個" : "";
    if (!list.length) {
      guide.appendChild(el("div", "empty", "還沒偵測到認得的第三方外掛（要在 AE 裡開啟面板）。"));
      return;
    }
    list.forEach(function (k) {
      var card = el("div", "pg-card");
      var cv = document.createElement("canvas"); cv.width = 192; cv.height = 120;
      card.appendChild(cv);
      var box = el("div");
      box.appendChild(el("div", "pg-name", k.name));
      box.appendChild(el("div", "pg-meta", k.vendor + " · " + k.price + (k.tool ? " · 工具（不在效果選單）" : "")));
      box.appendChild(el("div", "pg-desc", k.desc));
      if (k.guess) box.appendChild(el("div", "pg-guess", "※ 依名稱推測，官方資料不足"));
      box.appendChild(el("div", "pg-where", "▸ " + k.where));
      card.appendChild(box);
      guide.appendChild(card);
      canvases.push({ ctx: cv.getContext("2d"), kb: k });
    });
  }

  function markFound(names) {
    var changed = false;
    KB.forEach(function (k) {
      if (found[k.id]) return;
      for (var i = 0; i < names.length; i++) {
        var n = lc(names[i]);
        if (k.keys.some(function (key) { return n.indexOf(key) >= 0; })) { found[k.id] = true; changed = true; return; }
      }
    });
    if (changed) render();
  }

  document.addEventListener("fxlab:effects", function (ev) {
    var names = [];
    (ev.detail || []).forEach(function (e) { names.push(e.match, e.name); });
    markFound(names);
  });

  // 掃資料夾很慢，兩個區塊共用一次結果
  function loadPlugins(force) { UI.scan("plugins", force).then(function (list) { if (list) markFound(list); }); }
  loadPlugins(false);
  document.addEventListener("fxlab:rescan", function () { loadPlugins(true); });

  render();

  // 示意動畫：只在「我的外掛」分頁看得到時才畫
  var page = document.getElementById("tab-mine"), t0 = performance.now(), running = true, drawn = 0;
  function wake() { if (!running && !page.hidden && !document.hidden) { running = true; requestAnimationFrame(frame); } }
  document.querySelector('.tabs [data-tab="mine"]').addEventListener("click", wake);
  document.addEventListener("visibilitychange", wake);
  function frame(now) {
    if (page.hidden || document.hidden) { running = false; return; }
    if (canvases.length && now - drawn > 32) {
      drawn = now;
      var t = (now - t0) / 1000;
      canvases.forEach(function (cv) {
        var c = cv.ctx;
        c.setTransform(2, 0, 0, 2, 0, 0);
        c.globalAlpha = 1; c.shadowBlur = 0; c.setLineDash([]);
        try { cv.kb.draw(c, t); } catch (e) {}
      });
    }
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
})();
