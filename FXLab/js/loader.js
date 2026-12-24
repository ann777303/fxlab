/*
 * FX Lab — 分頁延後載入：開面板只載入「工具」，其他分頁第一次點開才載入
 * 只會載入下面列出的檔案。
 */
(function () {
  "use strict";
  var FILES = {
    motion: ["motioncore", "transcore", "transview", "motiontab"], builtin: ["extratab"], expr: ["exprtab"], cam: ["camtab"], guide: ["guidetab"],
    text: ["texttab"], mine: ["extratab", "plugins", "recommend"], tools: []
  };
  var done = {}, UI = window.FXLabUI;

  function script(name) {
    if (done[name]) return done[name];
    done[name] = new Promise(function (resolve, reject) {
      var s = document.createElement("script");
      s.src = "js/" + name + ".js"; s.async = false;
      s.onload = resolve;
      s.onerror = function () { delete done[name]; reject(new Error("載入失敗：js/" + name + ".js")); };
      document.body.appendChild(s);
    });
    return done[name];
  }
  function files(list) { return Promise.all(list.map(script)); }
  function tab(t) {
    if (!FILES[t]) return Promise.resolve();
    if (t === "builtin") UI.buildPresets();
    return files(FILES[t]).then(function () { if (t === "mine") UI.openMine(); heads(); });
  }
  // Claude 連線要查得到全部效果
  function all() { return files(["motioncore", "transcore", "extratab", "exprtab", "camtab", "guidetab"]); }

  Array.prototype.forEach.call(document.querySelectorAll(".tabs button"), function (b) {
    b.addEventListener("click", function () { tab(b.getAttribute("data-tab")).catch(function (e) { UI.toast(e.message, true); }); });
  });
  // 卡片標題也能用鍵盤展開
  document.addEventListener("keydown", function (e) {
    if ((e.key === "Enter" || e.key === " ") && e.target.classList.contains("card-head")) { e.preventDefault(); e.target.click(); }
  });
  function heads() { Array.prototype.forEach.call(document.querySelectorAll(".card-head:not([tabindex])"), function (h) { h.tabIndex = 0; h.setAttribute("role", "button"); }); }
  window.FXLabLoad = { tab: tab, all: all, core: function () { return files(["motioncore", "transcore"]); } };
})();
