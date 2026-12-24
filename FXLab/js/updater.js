/*
 * FX Lab 更新
 * 面板閒下來後去 GitHub 看有沒有新版，只提示、不自動安裝。你按了「更新」才會下載。
 * 下載的每個檔案都要跟 version.json 裡的 SHA-256 相符、副檔名在白名單內，全部通過才寫入。
 */
(function () {
  "use strict";

  // ---- 更新來源：GitHub 的「帳號/儲存庫」，要是公開的儲存庫 ----
  var REPO = "ann777303/fxlab";   // 格式：帳號/儲存庫；留空就不檢查更新
  var BRANCH = "main";
  var BASE = "https://raw.githubusercontent.com/" + REPO + "/" + BRANCH + "/FXLab/";

  var cep = window.__adobe_cep__, fs = window.cep && window.cep.fs, pending = null, busy = false;
  var label = document.getElementById("verLabel"), btn = document.getElementById("btnUpdate");

  function notify(msg, bad) { if (window.FXLabToast) window.FXLabToast(msg, bad); }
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
  function fetchBytes(rel) {
    // 加時間參數，避開 GitHub 的快取；不跟著轉址走
    return fetch(BASE + rel + "?t=" + Date.now(), { cache: "no-store", redirect: "error", credentials: "omit", referrerPolicy: "no-referrer" }).then(function (r) {
      if (!r.ok) throw new Error("下載失敗（" + r.status + "）：" + rel);
      return r.arrayBuffer();
    }).then(function (buf) {
      if (buf.byteLength > 2097152) throw new Error("檔案太大：" + rel);
      return buf;
    });
  }
  function text(buf) { return new TextDecoder("utf-8", { fatal: true }).decode(buf).replace(/^\uFEFF/, ""); }
  function sha256(buf) {
    return crypto.subtle.digest("SHA-256", buf).then(function (h) {
      return Array.prototype.map.call(new Uint8Array(h), function (b) { return ("0" + b.toString(16)).slice(-2); }).join("");
    });
  }
  // 只允許面板自己的檔案：固定幾個資料夾、固定副檔名
  var SAFE = /^(index\.html|version\.json|css\/[\w-]+\.css|js\/[\w-]+\.js|jsx\/[\w-]+\.jsx|CSXS\/manifest\.xml)$/;
  function localVersion() { try { return JSON.parse(readLocal("version.json")).version; } catch (e) { return "0.0.0"; } }

  function check(manual) {
    if (!REPO) { if (manual) notify("還沒設定更新來源（js/updater.js 的 REPO）", true); return; }
    if (!cep || !fs) { if (manual) notify("要在 After Effects 裡才能更新", true); return; }
    var current = localVersion();
    fetchBytes("version.json").then(function (buf) {
      var remote = JSON.parse(text(buf));
      if (!/^\d+(\.\d+){1,3}$/.test(remote.version)) throw new Error("版本號格式不正確");
      if (compareVersion(remote.version, current) <= 0) { if (manual) notify("已經是最新版 v" + current); return; }
      if (!(remote.files instanceof Array) || !remote.files.every(function (f) { return typeof f === "string" && SAFE.test(f); })) throw new Error("更新清單裡有不該出現的檔案，已停止");
      if (!remote.sha256 || !remote.files.every(function (f) { return f === "version.json" || /^[0-9a-f]{64}$/.test(remote.sha256[f]); })) throw new Error("新版沒有附檢查碼，已停止");
      pending = remote;
      btn.textContent = "更新到 v" + remote.version; btn.className = "new";
      if (manual) notify("有新版 v" + remote.version + "，再按一次就會更新");
    }).catch(function (e) {
      if (manual) notify("檢查更新失敗：" + e.message, true);
      if (window.console) console.warn("[FX Lab 更新]", e);
    });
  }

  function install() {
    if (busy) return;
    busy = true; notify("下載 v" + pending.version + "…");
    // version.json 最後寫：中途失敗的話版本號不變，下次可以重來
    var files = pending.files.filter(function (f) { return f !== "version.json"; });
    Promise.all(files.map(function (f) {
      return fetchBytes(f).then(function (buf) {
        return sha256(buf).then(function (h) {
          if (h !== pending.sha256[f]) throw new Error("檔案跟檢查碼不符：" + f);
          return [f, text(buf)];
        });
      });
    })).then(function (pairs) {
      var root = extRoot(), oldManifest = readLocal("CSXS/manifest.xml"), restart = false;
      pairs.push(["version.json", JSON.stringify(pending, null, 2)]);
      pairs.forEach(function (pair) {
        var rel = pair[0], data = pair[1], full = root + "/" + rel;
        if (rel === "CSXS/manifest.xml" && data !== oldManifest) restart = true;
        if (rel.indexOf("/") > 0) fs.makedir(full.substring(0, full.lastIndexOf("/")));
        if (/\.jsx$/.test(rel)) data = "\uFEFF" + data;           // ExtendScript 檔加 BOM，中文才不會亂碼
        var r = fs.writeFile(full, data, window.cep.encoding.UTF8);
        if (r.err) throw new Error("寫入失敗（錯誤碼 " + r.err + "）：" + rel);
      });
      sessionStorage.setItem("fxlab.updated", pending.version + (restart ? "|restart" : ""));
      location.reload();
    }).catch(function (e) { busy = false; notify("更新失敗，舊版還在：" + e.message, true); });
  }

  // 剛更新完、重新載入後顯示提示
  var done = sessionStorage.getItem("fxlab.updated");
  if (done) {
    sessionStorage.removeItem("fxlab.updated");
    var parts = done.split("|");
    setTimeout(function () { notify("已更新到 v" + parts[0] + (parts[1] ? "，請重新啟動 AE 讓全部更新生效" : "")); }, 300);
  }
  // 舊版裝過的 .debug 會在本機開除錯埠（8088），別的程式可以從那裡控制 AE，看到就刪掉
  if (cep && fs) try { if (!fs.stat(extRoot() + "/.debug").err) fs.deleteFile(extRoot() + "/.debug"); } catch (e) {}
  label.textContent = "v" + (fs && cep ? localVersion() : "?");
  btn.addEventListener("click", function (e) { e.preventDefault(); if (pending) install(); else check(true); });
  window.FXLabUpdate = { check: check };
  if (!done) setTimeout(function () { check(false); }, 6000);
})();
