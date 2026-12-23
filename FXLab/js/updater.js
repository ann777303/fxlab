/*
 * FX Lab 自動更新
 * 面板每次開啟時，去 GitHub 讀 FXLab/version.json。
 * 版本號比本機新，就把 files 清單裡的檔案全部下載下來覆蓋，然後重新載入面板。
 */
(function () {
  "use strict";

  // ---- 更新來源：GitHub 的「帳號/儲存庫」，要是公開的儲存庫 ----
  var REPO = "ann777303/fxlab";   // 格式：帳號/儲存庫；留空就不檢查更新
  var BRANCH = "main";
  var BASE = "https://raw.githubusercontent.com/" + REPO + "/" + BRANCH + "/FXLab/";

  var cep = window.__adobe_cep__;
  var fs = window.cep && window.cep.fs;

  function notify(msg, bad) {
    if (window.FXLabToast) window.FXLabToast(msg, bad);
  }

  function extRoot() {
    var p = decodeURI(cep.getSystemPath("extension"));
    // Windows: file:///C:/...  →  C:/...    Mac: file:///Users/...  →  /Users/...
    return /^file:\/\/\/[A-Za-z]:/.test(p) ? p.replace("file:///", "") : p.replace("file://", "");
  }

  function readLocal(rel) {
    var r = fs.readFile(extRoot() + "/" + rel, window.cep.encoding.UTF8);
    return r.err ? null : r.data.replace(/^\uFEFF/, "");
  }

  function compareVersion(a, b) {
    var x = String(a).split("."), y = String(b).split(".");
    for (var i = 0; i < Math.max(x.length, y.length); i++) {
      var d = (parseInt(x[i], 10) || 0) - (parseInt(y[i], 10) || 0);
      if (d) return d > 0 ? 1 : -1;
    }
    return 0;
  }

  function fetchText(rel) {
    // 加時間參數，避開 GitHub 的快取
    return fetch(BASE + rel + "?t=" + Date.now(), { cache: "no-store" }).then(function (r) {
      if (!r.ok) throw new Error("下載失敗（" + r.status + "）：" + rel);
      return r.text();
    }).then(function (t) {
      if (t.length > MAX_FILE) throw new Error("檔案太大，略過更新：" + rel);
      return t;
    });
  }

  // 只允許寫進面板自己的資料夾，而且只能是面板會用到的檔案類型
  // （不接受 .debug、.exe、.bat 之類的檔案，就算更新來源被人動過手腳也寫不進來）
  var ALLOWED = /^(?:[A-Za-z0-9_-]+\/)*[A-Za-z0-9_.-]+\.(?:html|css|js|jsx|json|xml)$/;
  function safePath(p) {
    return typeof p === "string" && p.length > 0 && p.length < 200 && p.indexOf("..") < 0 &&
      !/^[\\/]/.test(p) && p.indexOf(":") < 0 && p.indexOf("\\") < 0 && ALLOWED.test(p);
  }
  var MAX_FILE = 2 * 1024 * 1024;   // 單一檔案上限 2 MB

  // 舊版會裝一個 .debug 檔，它會在本機開一個除錯埠（8088），
  // 本機上其他程式可以透過它在 AE 裡執行任意腳本，所以更新時順手刪掉
  function removeDebugFile() {
    try {
      var f = extRoot() + "/.debug";
      if (fs.stat && !fs.stat(f).err) fs.deleteFile(f);
    } catch (e) {}
  }

  function localVersion() {
    try { return JSON.parse(readLocal("version.json")).version; } catch (e) { return "0.0.0"; }
  }

  function check(manual) {
    if (!REPO) { if (manual) notify("還沒設定更新來源（js/updater.js 的 REPO）", true); return; }
    if (!cep || !fs) { if (manual) notify("要在 After Effects 裡才能更新", true); return; }

    var current = localVersion();
    fetchText("version.json").then(function (txt) {
      var remote = JSON.parse(txt);
      if (!/^\d+\.\d+\.\d+$/.test(String(remote.version))) throw new Error("版本號格式不正確");
      if (compareVersion(remote.version, current) <= 0) {
        if (manual) notify("已經是最新版 v" + current);
        return;
      }
      if (!(remote.files instanceof Array) || !remote.files.every(safePath)) throw new Error("更新清單格式不正確");

      // version.json 最後寫：中途失敗的話版本號不變，下次開啟會再試
      var files = remote.files.filter(function (f) { return f !== "version.json"; }).concat(["version.json"]);
      notify("發現新版 v" + remote.version + "，下載中…");

      // 先全部下載完，才開始寫檔，避免只更新一半
      return Promise.all(files.map(function (f) {
        return fetchText(f).then(function (t) { return [f, t]; });
      })).then(function (pairs) {
        var root = extRoot();
        var oldManifest = readLocal("CSXS/manifest.xml");
        var needRestart = false;

        pairs.forEach(function (pair) {
          var rel = pair[0], data = pair[1], full = root + "/" + rel;
          if (rel === "CSXS/manifest.xml" && data !== oldManifest) needRestart = true;
          fs.makedir(full.substring(0, full.lastIndexOf("/")));     // 資料夾已存在也沒關係
          if (/\.jsx$/.test(rel)) data = "\uFEFF" + data;           // ExtendScript 檔加 BOM，中文才不會亂碼
          var r = fs.writeFile(full, data, window.cep.encoding.UTF8);
          if (r.err) throw new Error("寫入失敗（錯誤碼 " + r.err + "）：" + rel);
        });

        sessionStorage.setItem("fxlab.updated", remote.version + (needRestart ? "|restart" : ""));
        // 重新載入 AE 那邊的腳本，再重新載入面板
        cep.evalScript("$.evalFile(File(" + JSON.stringify(root + "/jsx/host.jsx") + "))", function () {
          location.reload();
        });
      });
    }).catch(function (e) {
      if (manual) notify("檢查更新失敗：" + e.message, true);
      if (window.console) console.warn("[FX Lab 更新]", e);
    });
  }

  // 剛更新完、重新載入後顯示提示
  var done = sessionStorage.getItem("fxlab.updated");
  if (done) {
    sessionStorage.removeItem("fxlab.updated");
    var parts = done.split("|");
    setTimeout(function () {
      notify("已更新到 v" + parts[0] + (parts[1] ? "，請重新啟動 AE 讓全部更新生效" : ""));
    }, 300);
  }

  // 頁尾顯示版本號、檢查更新按鈕
  var label = document.getElementById("verLabel");
  if (label) label.textContent = "v" + (fs && cep ? localVersion() : "?");
  var btn = document.getElementById("btnUpdate");
  if (btn) btn.addEventListener("click", function () { check(true); });

  if (cep && fs) removeDebugFile();

  window.FXLabUpdate = { check: check };
  // 開啟面板後自動檢查一次（剛更新完的這次不檢查，萬一出錯也不會一直重複更新）
  if (!done) setTimeout(function () { check(false); }, 1500);
})();
