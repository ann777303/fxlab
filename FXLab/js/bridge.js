/*
 * FX Lab — 1.8 Claude 連線
 * Claude 端的「FX Lab」擴充功能把要求寫進面板資料夾的 bridge/in，面板處理後把結果寫到 bridge/out。
 * 只走本機檔案，不開網路連接埠。只接受下面 TOOLS 列出的動作，不能執行任意腳本。
 * 預設關閉，要在面板右上角打開。
 */
(function () {
  "use strict";
  var UI = window.FXLabUI, CAT = window.FXLabCatalog, core = null, cep = window.__adobe_cep__;
  if (!UI) return;
  var el = UI.el, fs = window.cep && window.cep.fs, KEY = "fxlab.claude";

  function root() {
    var p = decodeURI(cep.getSystemPath("extension"));
    return /^file:\/\/\/[A-Za-z]:/.test(p) ? p.replace("file:///", "") : p.replace("file://", "");
  }

  // ---- 載入主機端（動態分頁也用這個）----
  var loaded = null;
  function ensure() {
    if (loaded) return loaded;
    if (!cep) return Promise.reject(new Error("要在 After Effects 裡才能用"));
    // 每次開面板都重新載入，更新後才會用到新版
    var s = "(function(){try{$.evalFile(File(" + JSON.stringify(root() + "/jsx/motion.jsx") + "));$.evalFile(File(" + JSON.stringify(root() + "/jsx/trans.jsx") + "));return FXLabMotion.ping();}" +
      "catch(e){return 'error|'+(e.fileName||'motion.jsx')+' 第 '+e.line+' 行：'+e.toString();}})()";
    loaded = UI.evalHost(s).then(function (r) { var p = UI.parse(r); if (!p.ok) { loaded = null; throw new Error(p.msg); } });
    return loaded;
  }
  function lit(v) { return JSON.stringify(v === undefined ? null : v).replace(/\u2028/g, "\\u2028").replace(/\u2029/g, "\\u2029"); }
  function host(fn) { return callHost("FXLabMotion", fn, Array.prototype.slice.call(arguments, 1)); }
  function callHost(obj, fn, args) {
    var a = args.map(lit).join(",");
    return ensure().then(function () { return UI.evalHost("(function(){try{return " + obj + "." + fn + "(" + a + ");}catch(e){return 'error|'+e.toString()+'（第 '+e.line+' 行）';}})()"); }, function (e) { return "error|" + e.message; });
  }
  window.FXLabMotionHost = host;
  window.FXLabTransHost = function (fn) { return callHost("FXLabTrans", fn, Array.prototype.slice.call(arguments, 1)); };

  // ---- Claude 能做的事 ----
  function need(v, name) { if (v === undefined || v === null || v === "") throw new Error("缺少 " + name); return v; }
  function pick(a) {                       // 有指定圖層就先選起來
    if (!a.layers || !a.layers.length) return Promise.resolve(null);
    return host("select", a.layers).then(function (r) { if (r.indexOf("ok|") !== 0) throw new Error(r.slice(r.indexOf("|") + 1)); });
  }
  function curve(c) {
    if (c === undefined || c === null || c === "") return undefined;
    if (!core.curveSegs(c)) throw new Error("看不懂的曲線：" + c + "。用內建 id（" + core.CURVES.map(function (x) { return x.id; }).join("、") + "）或 [x1,y1,x2,y2]");
    return c;
  }

  var TOOLS = {
    info: function () { return host("info", 80); },
    list_effects: function (a) {
      var hit = CAT.search(a.query, a.group);
      return "ok|" + JSON.stringify({ groups: CAT.groups(), count: hit.length, effects: hit.map(function (i) { return CAT.describe(i, hit.length <= 12); }),
        note: hit.length > 12 ? "結果超過 12 個，只列名稱。縮小搜尋就會列出參數" : undefined });
    },
    list_motions: function () {
      return "ok|" + JSON.stringify({
        motions: core.MOTIONS.map(function (m) { return { id: m.id, name: m.name, kind: core.KIND[m.kind], dur: m.dur, curve: m.curve, amount: m.amt }; }),
        transitions: { note: "Pass these ids to fxlab_apply_motion. Select 2+ clips to hit every cut between them; without a selection the transition lands on the current time (not for needsTwoLayers). trans:remove / over:remove take them off. amount is a percentage, default 100.",
          items: window.FXLabTransCore.TRANS.map(function (t) { return { id: "trans:" + t.id, name: t.name, dur: t.dur, needsTwoLayers: t.pair || undefined }; }) },
        overlays: window.FXLabTransCore.OVERS.map(function (t) { return { id: "over:" + t.id, name: t.name }; }),
        curves: core.CURVES.map(function (c) { return { id: c.id, name: c.name, use: c.use }; }),
        scenes: core.SCENES.map(function (s) { return { id: s.id, name: s.name, desc: s.desc, params: s.ctrls }; }) });
    },
    select: function (a) { return host("select", need(a.layers, "layers")); },
    set_time: function (a) { return host("setTime", core.num(need(a.time, "time"), 0)); },
    apply_effect: function (a) { return pick(a).then(function () { return CAT.apply(need(a.id, "id"), a.params, { adjustment: a.adjustment, target: a.target }); }); },
    update_effect: function (a) { return pick(a).then(function () { return CAT.update(need(a.id, "id"), a.params); }); },
    remove_effects: function (a) { return pick(a).then(function () { return UI.evalHost("FXLab.removeAll()"); }); },
    apply_motion: function (a) {
      var tid = /^(trans|over):(.+)$/.exec(String(need(a.id, "id"))), TC = window.FXLabTransCore;
      if (tid) {
        var isT = tid[1] === "trans", d = tid[2] === "remove" ? null : TC.find(tid[2]);
        if (tid[2] !== "remove" && (!d || !!d.over === isT)) throw new Error("沒有這個" + (isT ? "轉場" : "疊加") + "：" + a.id);
        return pick(a).then(function () {
          if (!d) return window.FXLabTransHost(isT ? "remove" : "removeOverlay");
          return window.FXLabTransHost(isT ? "apply" : "overlay", TC.hostSpec(TC.build(d, { dur: a.duration, amount: a.amount })));
        });
      }
      var m = core.find(core.MOTIONS, need(a.id, "id"));
      if (!m) throw new Error("沒有這個動態：" + a.id);
      var job = core.slim(core.makeJob(m, { amount: a.amount, dur: a.duration, curve: curve(a.curve) }));
      return pick(a).then(function () {
        return host("apply", job, { start: a.start === "layer_edge" ? "edge" : "cti", stagger: core.clamp(core.num(a.stagger_frames, 0), 0, 300),
          order: ["layer", "reverse", "left", "top", "random"].indexOf(a.order) < 0 ? "layer" : a.order, blur: !!a.motion_blur });
      });
    },
    remove_motion: function (a) { return pick(a).then(function () { return host("remove", { "in": "in", out: "out", emphasis: "hit" }[a.kind] || ""); }); },
    set_keyframes: function (a) {
      var p = need(a.property, "property"), ks = need(a.keys, "keys");
      if (["position", "scale", "rotation", "opacity"].indexOf(p) < 0) throw new Error("property 只能是 position、scale、rotation、opacity");
      if (!(ks instanceof Array) || !ks.length || ks.length > 200) throw new Error("keys 要有 1～200 個");
      ks = ks.map(function (k) {
        var v = k.value instanceof Array ? k.value.map(Number) : Number(k.value), t = Number(k.time);
        if (!isFinite(t) || !(v instanceof Array ? v.length && v.every(isFinite) : isFinite(v))) throw new Error("每個 key 都要有 time（秒）和 value（數字或 [x,y]）");
        return { t: t, v: v };
      }).sort(function (x, y) { return x.t - y.t; });
      for (var i = 1; i < ks.length; i++) if (ks[i].t - ks[i - 1].t < 0.001) throw new Error("有兩個 key 的時間一樣");
      var segs = core.toKeys(core.curveSegs(curve(a.curve) || "ease"));
      return pick(a).then(function () { return host("setKeys", p, ks, segs); });
    },
    apply_curve: function (a) { var c = need(curve(a.curve), "curve"); return host("curve", core.toKeys(core.curveSegs(c)), String(c)); },
    build_scene: function (a) {
      var sc = a.template ? core.buildScene(a.template, a.params) : core.normalizeScene(a.scene, a.scene && a.scene.dur);
      var n = a.new_comp, o = {};
      if (n) o.newComp = [Math.round(core.clamp(core.num(n.width, 1920), 16, 8192)), Math.round(core.clamp(core.num(n.height, 1080), 16, 8192)), core.clamp(core.num(n.fps, 30), 1, 120)];
      return pick(a).then(function () { return host("scene", core.hostScene(sc), o); });
    },
    screenshot: function (a) { return shot(a.time === undefined || a.time === null ? null : core.num(a.time, 0), core.clamp(core.num(a.width, 960), 200, 1920)); },
    undo: function () { return host("undo"); }
  };

  // 存一格畫面 → 縮小成 JPEG → 刪掉原圖
  function shot(time, width) {
    var file = root() + "/bridge/shot.png";
    return host("shot", file, time).then(function (r) {
      if (r.indexOf("ok|") !== 0) return r;
      return new Promise(function (resolve) {
        var tries = 0, size = -1;
        retry();
        function retry() {
          if (++tries > 100) return resolve("error|AE 沒有在時間內算完這格畫面");
          setTimeout(function () {
            var d = fs.readFile(file, window.cep.encoding.Base64), len = d.err ? 0 : d.data.length;
            if (len > 100 && len === size) return done(d.data);
            size = len; retry();
          }, 250);
        }
        function done(data) {
          var img = new Image();
          img.onload = function () {
            var k = Math.min(1, width / img.width), cv = document.createElement("canvas");
            cv.width = Math.round(img.width * k); cv.height = Math.round(img.height * k);
            var x = cv.getContext("2d");
            x.fillStyle = "#000"; x.fillRect(0, 0, cv.width, cv.height);
            x.drawImage(img, 0, 0, cv.width, cv.height);
            fs.deleteFile(file);
            resolve({ image: cv.toDataURL("image/jpeg", 0.85).split(",")[1], msg: "畫面 " + img.width + "×" + img.height });
          };
          img.onerror = retry;
          img.src = "data:image/png;base64," + data;
        }
      });
    });
  }

  // 用到才載入：查效果要全部分頁的目錄，其他只要動態核心
  function ready(tool) {
    return (/_effect/.test(tool) ? window.FXLabLoad.all() : window.FXLabLoad.core()).then(function () { core = window.FXLabMotionCore; });
  }
  function handle(req) {
    return Promise.resolve().then(function () {
      if (!Object.prototype.hasOwnProperty.call(TOOLS, req.tool)) throw new Error("沒有這個動作：" + req.tool);
      return ready(req.tool);
    }).then(function () {
      return TOOLS[req.tool](req.args && typeof req.args === "object" ? req.args : {});
    }).then(function (r) {
      if (r && r.image) return { ok: true, msg: r.msg, image: r.image };
      var p = UI.parse(String(r));
      return { ok: p.ok, msg: p.msg };
    }, function (e) { return { ok: false, msg: e && e.message ? e.message : String(e) }; });
  }
  window.FXLabBridge = { handle: handle, tools: Object.keys(TOOLS) };

  // ================= 開關與紀錄 =================
  var css = document.createElement("style");
  css.textContent =
    ".cl-btn{width:auto;min-height:24px;margin:0;padding:0 8px;font-size:11px;background:transparent;border:1px solid var(--line);color:var(--muted)}" +
    ".cl-btn[aria-expanded=true]{color:var(--text);border-color:var(--muted)}.cl-btn.on{color:var(--ok);border-color:var(--ok)}" +
    ".head-r{display:flex;gap:8px;align-items:center;min-width:0}" +
    ".cl-panel{padding:12px;border-bottom:1px solid var(--line);background:var(--panel)}.cl-panel[hidden]{display:none}" +
    ".cl-panel p{margin:8px 0 0;color:var(--muted);font-size:11px}" +
    ".cl-log{margin:8px 0 0;padding:0;list-style:none;font-size:11px;max-height:120px;overflow-y:auto}.cl-log li{padding:4px 0;border-top:1px solid var(--line)}.cl-log .bad{color:var(--bad)}";
  document.head.appendChild(css);

  var status = document.getElementById("status"), wrap = el("div", "head-r"), btn = el("button", "cl-btn", "Claude");
  btn.setAttribute("aria-expanded", "false");
  status.parentNode.insertBefore(wrap, status);
  wrap.appendChild(btn); wrap.appendChild(status);
  var panel = el("div", "cl-panel"); panel.hidden = true;
  var lab = el("label", "toggle"), cb = el("input"); cb.type = "checkbox";
  lab.appendChild(cb); lab.appendChild(document.createTextNode("允許 Claude 操作這個 AE"));
  var log = el("ul", "cl-log");
  panel.appendChild(lab);
  panel.appendChild(el("p", null, "Claude 只能用 FX Lab 的功能：看合成資訊、選圖層、套效果和動態、打關鍵影格、截畫面。每一步都能用 Ctrl+Z 復原。面板要保持開著。"));
  panel.appendChild(log);
  wrap.parentNode.parentNode.insertBefore(panel, wrap.parentNode.nextSibling);
  btn.addEventListener("click", function () { panel.hidden = !panel.hidden; btn.setAttribute("aria-expanded", String(!panel.hidden)); });

  var NAMES = { info: "看合成資訊", list_effects: "查效果", list_motions: "查動態", select: "選圖層", set_time: "移動時間", apply_effect: "套效果", update_effect: "調參數", remove_effects: "移除效果",
    apply_motion: "套動態", remove_motion: "移除動態", set_keyframes: "打關鍵影格", apply_curve: "套曲線", build_scene: "建場景", screenshot: "截畫面", undo: "復原" };
  function addLog(req, res) {
    var li = el("li", res.ok ? "" : "bad", (NAMES[req.tool] || req.tool) + (res.ok && /^[\[{]/.test(res.msg) ? "" : "：" + res.msg));
    log.insertBefore(li, log.firstChild);
    while (log.children.length > 30) log.removeChild(log.lastChild);
  }

  // ================= 收發 =================
  var on = false, busy = false, timer = null, beat = 0, bad = "", last = 0;
  function dir(d) { return root() + "/bridge" + (d ? "/" + d : ""); }
  function write(path, obj) { return fs.writeFile(path, JSON.stringify(obj), window.cep.encoding.UTF8); }
  function names() { var r = fs.readdir(dir("in")); return r.err ? [] : r.data.filter(function (n) { return /^[a-z0-9-]{1,60}\.json$/i.test(n); }).sort(); }

  function tick() {
    if (!on) return;
    var now = Date.now();
    if (now - beat > 3000) { beat = now; write(dir() + "/status.json", { at: now, on: true, ae: status.textContent }); }
    if (!busy) {
      var n = names()[0];
      if (n) {
        var path = dir("in") + "/" + n, r = fs.readFile(path, window.cep.encoding.UTF8), req = null;
        // 太大或格式不對的檔案直接丟掉
        var big = !r.err && r.data.length > 500000;
        try { req = big ? null : JSON.parse(r.data); } catch (e) {}
        if (!req || typeof req !== "object" || typeof req.tool !== "string") { bad = bad === n ? "" : n; if (bad && !big) { timer = setTimeout(tick, 200); return; } req = null; }
        {
          fs.deleteFile(path);
          if (req && now - req.at < 60000) {        // 過期的要求不做，避免重開面板時突然執行舊動作
            busy = true; last = now;
            handle(req).then(function (res) {
              addLog(req, res);
              write(dir("out") + "/" + n, res);
              busy = false;
            });
          }
        }
      }
    }
    timer = setTimeout(tick, now - last < 60000 ? 200 : 700);      // 閒置時放慢，少吃一點效能
  }
  function set(v) {
    on = !!v && !!cep && !!fs;
    cb.checked = on;
    btn.className = "cl-btn" + (on ? " on" : "");
    btn.textContent = on ? "Claude 可操作" : "Claude";
    localStorage.setItem(KEY, on ? "1" : "");
    clearTimeout(timer);
    if (on) {
      fs.makedir(dir()); fs.makedir(dir("in")); fs.makedir(dir("out"));
      names().forEach(function (n) { fs.deleteFile(dir("in") + "/" + n); });
      beat = 0; tick();
    } else if (fs && cep) write(dir() + "/status.json", { at: Date.now(), on: false });
  }
  cb.addEventListener("change", function () {
    if (cb.checked && !cep) { cb.checked = false; UI.toast("要在 After Effects 裡才能開", true); return; }
    set(cb.checked);
  });
  set(localStorage.getItem(KEY) === "1");
})();
