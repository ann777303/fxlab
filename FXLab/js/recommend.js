/*
 * FX Lab — 1.7「推薦外掛」：加在「我的外掛」分頁
 * Skill 素材庫收錄的 AE 外掛：偵測有沒有裝、官方下載頁、FX Lab 內建的免費替代。
 * 只提供連結，不會自動下載或安裝任何東西。
 */
(function () {
  "use strict";
  var UI = window.FXLabUI;
  if (!UI) return;
  var el = UI.el;

  var css = document.createElement("style");
  css.textContent =
    ".rc-group{font-size:11px;color:var(--muted);margin:10px 0 4px;font-weight:600}" +
    ".rc-item{border:1px solid var(--line);border-radius:6px;padding:7px 8px;margin-bottom:6px;background:var(--bg)}" +
    ".rc-top{display:flex;align-items:center;gap:6px}.rc-name{font-weight:600}" +
    ".rc-badge{font-size:10px;padding:0 6px;border-radius:8px;border:1px solid var(--line);color:var(--muted)}" +
    ".rc-badge.on{color:#06d6a0;border-color:#06d6a0}" +
    ".rc-top button{width:auto;margin:0 0 0 auto;padding:2px 8px;font-size:11px}" +
    ".rc-meta{color:var(--muted);font-size:11px;margin-top:2px}.rc-desc{font-size:12px;margin-top:3px}" +
    ".rc-alt{font-size:11px;margin-top:3px;color:var(--accent)}";
  document.head.appendChild(css);

  var ITEMS = [
    // ---- 免費 ----
    { g: "free", name: "Duik Ángela", keys: ["duik"], type: "腳本面板", price: "免費開源",
      desc: "角色綁定：骨骼、IK、控制器，還能自動眨眼、彈簧、走跑循環。手書角色動起來最該先學的。",
      url: "https://github.com/RxLaboratory/Duik" },
    { g: "free", name: "Ease and Wizz", keys: ["easeandwizz", "ease and wizz", "ease_and_wizz", "ease & wizz"], type: "腳本面板", price: "自由出價（可填 0）",
      desc: "比 Easy Ease 多很多種緩動曲線，一鍵套到關鍵影格。",
      alt: "FX Lab 替代：圖鑑 › 一鍵緩動曲線", url: "https://aescripts.com/ease-and-wizz/" },
    { g: "free", name: "BOUNCr", keys: ["bouncr"], type: "腳本面板", price: "免費",
      desc: "一鍵套用 Overshoot（衝過頭再回來）和 Bounce Back（撞到彈回）表達式，附控制器。",
      alt: "FX Lab 替代：表達式 › 慣性回彈、落地彈跳（官方下載頁查不到，建議直接用這兩個）" },
    { g: "free", name: "Saber", keys: ["saber"], type: "特效", price: "免費",
      desc: "Video Copilot 的能量光：光劍、雷射、霓虹、電流，也能沿文字外框或遮色片發光。",
      alt: "FX Lab 相近：閃電、圖鑑 › 電流能量字、自發光霓虹字",
      url: "https://videocopilot.net/blog/2016/03/new-plug-in-saber-now-available-100-free" },
    { g: "free", name: "Crate's Glow", keys: ["productioncrate", "crate's glow", "crates glow", "crate glow"], type: "腳本", price: "免費",
      desc: "漸層衰減的寫實發光，比內建 Glow 自然。",
      alt: "FX Lab 替代：圖鑑 › 物理光暈（替代 Deep Glow）",
      url: "https://productioncrate.com/archives/ae-scripts/productioncrate-glow" },
    { g: "free", name: "Not-So-Deep Glow", keys: ["not-so-deep", "notsodeep", "not so deep"], type: "預設", price: "自由出價（$0+）",
      desc: "免費的 Deep Glow 平替設定。",
      alt: "FX Lab 替代：圖鑑 › 物理光暈", url: "https://jigedits.gumroad.com/l/Not-So-DeepGlow" },
    { g: "free", name: "FX Console", keys: ["fxconsole", "fx console"], type: "工具（不在效果選單）", price: "免費",
      desc: "按 Ctrl＋Space 跳出搜尋框，打字就能加效果，另有畫面快照。",
      url: "https://www.videocopilot.net/blog/?s=free" },
    { g: "free", name: "ColorPick", keys: ["colorpick"], type: "特效", price: "免費",
      desc: "在畫面上連點要保留的顏色，其他顏色一鍵去掉；抽線稿、色塊做合成很好用（台灣作者做的）。",
      alt: "FX Lab 相近：內建效果 › 保留單一顏色（只能留一種色）。注意：外掛沒有程式碼簽章，作者說還在測試",
      url: "https://drive.google.com/drive/folders/1CJqu-KEoTNjAq60mXW6evTh4HrcrUv7q" },
    { g: "free", name: "Animation Composer", keys: ["animationcomposer", "animation composer"], type: "面板", price: "免費（另有付費素材包）",
      desc: "拖放式轉場、特效、音效庫。", url: "https://misterhorse.com/animation-composer" },
    { g: "free", name: "Motion Bro", keys: ["motionbro", "motion bro"], type: "面板", price: "免費版",
      desc: "預設、範本、下標題、轉場，可以加購擴充包。", url: "https://motionbro.com" },
    { g: "free", name: "AEJuice Starter Pack", keys: ["aejuice"], type: "面板（Pack Manager）", price: "免費",
      desc: "100 多個拖放式轉場、元素和音效，裝 Pack Manager 之後在 Window 選單打開。", url: "https://aejuice.com/free-plugins" },
    { g: "free", name: "MoBar", keys: ["mobar"], type: "面板", price: "免費版（有每日使用次數限制）",
      desc: "自訂工具列，收了一百多個加速工作的小工具。", url: "https://aescripts.com/mobar/" },
    // ---- 付費 ----
    { g: "paid", name: "Deep Glow 2", keys: ["deep glow", "deepglow"], not: ["not-so", "notso", "not so"], type: "特效", price: "付費（有試用）",
      desc: "最受歡迎的物理光暈，吃 GPU。", alt: "FX Lab 替代：圖鑑 › 物理光暈", url: "https://aescripts.com/deep-glow/" },
    { g: "paid", name: "Trapcode Particular", keys: ["particular"], type: "特效", price: "訂閱制",
      desc: "3D 粒子：煙、火花、飄散的花瓣。", alt: "FX Lab 替代：圖鑑 › 流動粒子", url: "https://www.maxon.net" },
    { g: "paid", name: "Plexus 3", keys: ["plexus"], type: "特效", price: "付費（有試用）",
      desc: "連點成線的程序化粒子。", alt: "FX Lab 替代：圖鑑 › 點線網路", url: "https://rowbyte.com" },
    { g: "paid", name: "Newton 4", keys: ["newton"], type: "面板", price: "付費（有試用）",
      desc: "2D 物理：重力、碰撞、彈跳，算完轉成關鍵影格。", alt: "FX Lab 替代：圖鑑 › 重力掉落彈跳", url: "https://motionboutique.com" },
    { g: "paid", name: "Element 3D", keys: ["=element", "element 3d", "element3d"], type: "特效", price: "付費（有試用）",
      desc: "在 AE 裡即時算 3D 模型和立體字。", alt: "FX Lab 替代：圖鑑 › 3D 擠出文字", url: "https://www.videocopilot.net/products/element2/" },
    { g: "paid", name: "RubberHose 2", keys: ["rubberhose"], type: "腳本面板", price: "付費（沒有試用）",
      desc: "像橡皮管一樣彎的卡通四肢自動綁定。", url: "https://battleaxe.co" }
  ];

  // ---- 偵測 ----
  var names = [], installed = {};
  function norm(n) { return String(n || "").toLowerCase(); }
  function bare(n) { return norm(n).replace(/\.(aex|plugin|jsxbin|jsx|ffx|zxp)$/, ""); }
  function hit(item, n) {
    if (item.not && item.not.some(function (x) { return n.indexOf(x) >= 0; })) return false;
    return item.keys.some(function (k) { return k.charAt(0) === "=" ? bare(n) === k.slice(1) : n.indexOf(k) >= 0; });
  }
  function addNames(list) {
    list.forEach(function (n) { names.push(norm(n)); });
    ITEMS.forEach(function (it) { if (!installed[it.name] && names.some(function (n) { return hit(it, n); })) installed[it.name] = true; });
    render();
  }

  // ---- 畫面 ----
  var block = el("div", "block"), title = el("div", "block-title", "推薦外掛（素材庫收錄）"), count = el("span", "count");
  title.appendChild(count);
  block.appendChild(title);
  block.appendChild(el("div", "hint", "做手書、角色動畫、MV 常用的外掛。綠色是這台 AE 已經裝了；沒裝的按「官方頁面」自己下載，FX Lab 不會自動安裝。藍字是 FX Lab 裡現成的免費替代。"));
  var onlyMissing = document.createElement("input"); onlyMissing.type = "checkbox";
  var lab = el("label", "toggle"); lab.appendChild(onlyMissing); lab.appendChild(document.createTextNode(" 只看還沒裝的"));
  block.appendChild(lab);
  var box = el("div");
  block.appendChild(box);
  onlyMissing.addEventListener("change", render);

  function openURL(url) {
    if (!/^https:\/\//.test(url)) return;   // 只開 https 網址
    try {
      if (window.cep && window.cep.util && window.cep.util.openURLInDefaultBrowser) { window.cep.util.openURLInDefaultBrowser(url); return; }
    } catch (e) {}
    try { navigator.clipboard.writeText(url); UI.toast("已複製網址，貼到瀏覽器打開"); } catch (e2) { UI.toast(url); }
  }

  function render() {
    box.innerHTML = "";
    var n = ITEMS.filter(function (it) { return installed[it.name]; }).length;
    count.textContent = "已裝 " + n + " / " + ITEMS.length;
    [["free", "免費"], ["paid", "付費（大多有試用，FX Lab 有免費替代）"]].forEach(function (grp) {
      var list = ITEMS.filter(function (it) { return it.g === grp[0] && !(onlyMissing.checked && installed[it.name]); });
      if (!list.length) return;
      box.appendChild(el("div", "rc-group", grp[1]));
      list.forEach(function (it) {
        var row = el("div", "rc-item"), top = el("div", "rc-top");
        top.appendChild(el("span", "rc-name", it.name));
        var on = !!installed[it.name];
        top.appendChild(el("span", "rc-badge" + (on ? " on" : ""), on ? "已安裝" : "未偵測到"));
        if (it.url) {
          var b = el("button", "ghost", "官方頁面 ↗");
          b.addEventListener("click", function () { openURL(it.url); });
          top.appendChild(b);
        }
        row.appendChild(top);
        row.appendChild(el("div", "rc-meta", it.type + " · " + it.price));
        row.appendChild(el("div", "rc-desc", it.desc));
        if (it.alt) row.appendChild(el("div", "rc-alt", it.alt));
        box.appendChild(row);
      });
    });
  }

  var page = document.getElementById("tab-mine");
  if (!page) return;
  var first = page.querySelector(".block");
  if (first && first.nextSibling) page.insertBefore(block, first.nextSibling); else page.appendChild(block);
  render();

  document.addEventListener("fxlab:effects", function (ev) {
    var list = [];
    (ev.detail || []).forEach(function (e) { list.push(e.match, e.name); });
    addNames(list);
  });
  // 外掛資料夾和腳本、預設、CEP 面板資料夾（不在特效清單裡）：
  // 打開「我的外掛」分頁時才掃描，結果有快取（見 main.js 的 scan）
  function loadScans(force) {
    UI.scan("plugins", force).then(function (list) { if (list) addNames(list); });
    UI.scan("scripts", force).then(function (list) { if (list) addNames(list); });
  }
  UI.onTabOpen("mine", function () { loadScans(false); });
  document.addEventListener("fxlab:rescan", function () { loadScans(true); });
})();
