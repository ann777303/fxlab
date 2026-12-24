/*
 * FX Lab — 共用目錄：每個分頁把自己的效果登記進來，Claude 連線（bridge.js）從這裡查詢和套用。
 * 參數在這裡統一檢查：超出範圍會夾回範圍內，不認得的參數會回報，不會默默忽略。
 */
(function () {
  "use strict";
  var items = [], byId = {}, last = {};

  function rgb01(h) { var n = parseInt(h.slice(1), 16); return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255]; }
  function kind(c) { return c.t || c.type || "range"; }

  function add(it) { if (byId[it.id]) return; byId[it.id] = it; items.push(it); }
  function get(id) {
    if (byId[id]) return byId[id];
    var hit = items.filter(function (i) { return i.name === id; });
    return hit.length === 1 ? hit[0] : null;
  }

  function describe(it, full) {
    var o = { id: it.id, name: it.name, group: it.group, desc: it.desc };
    if (!full) return o;
    o.params = it.params.map(function (c) {
      var k = kind(c), p = { key: c.key, label: c.label, type: k === "range" ? "number" : k === "check" ? "boolean" : k };
      if (k === "range") { p.min = c.min; p.max = c.max; p.unit = c.unit || undefined; }
      if (k === "choice") p.options = c.labels;
      if (k === "select") p.options = c.opts.map(function (x) { return x[0] + " " + x[1]; });
      p["default"] = k === "choice" ? c.labels[c.value || 0] : c.value;
      return p;
    });
    if (it.targets) o.targets = it.targets;
    o.canUpdate = !!it.update;
    o.canUseAdjustmentLayer = !!it.adjust;
    return o;
  }

  function search(q, group) {
    var ws = String(q || "").toLowerCase().split(/\s+/).filter(Boolean);
    return items.filter(function (i) {
      if (group && i.group !== group) return false;
      var hay = (i.id + " " + i.name + " " + i.desc + " " + i.group).toLowerCase();
      return ws.every(function (w) { return hay.indexOf(w) >= 0; });
    });
  }

  // base：更新時沒給的參數沿用上次的值，不會被打回預設
  function values(it, given, base) {
    var out = {}, notes = [];
    given = given || {};
    Object.keys(given).forEach(function (k) {
      if (!it.params.some(function (c) { return c.key === k; })) throw new Error("「" + it.name + "」沒有參數 " + k + "，可用的有：" + it.params.map(function (c) { return c.key; }).join("、"));
    });
    it.params.forEach(function (c) {
      var k = kind(c), v = given[c.key];
      if (v === undefined) { out[c.key] = base && base[c.key] !== undefined ? base[c.key] : k === "color" ? rgb01(c.value) : k === "choice" ? (c.value || 0) : c.value; return; }
      if (k === "color") {
        if (!/^#[0-9a-f]{6}$/i.test(v)) throw new Error(c.key + " 要用 #rrggbb 格式的顏色");
        out[c.key] = rgb01(v);
      } else if (k === "choice") {
        var i = typeof v === "number" ? v : c.labels.indexOf(v);
        if (i < 0 || i >= c.labels.length || i % 1) throw new Error(c.key + " 只能是：" + c.labels.join("、"));
        out[c.key] = i;
      } else if (k === "select") {
        if (!c.opts.some(function (o) { return o[0] === v; })) throw new Error(c.key + " 只能是：" + c.opts.map(function (o) { return o[0]; }).join("、"));
        out[c.key] = v;
      } else if (k === "check") out[c.key] = v === true || v === "true";
      else {
        var n = parseFloat(v);
        if (!isFinite(n)) throw new Error(c.key + " 要是數字");
        out[c.key] = Math.min(c.max, Math.max(c.min, n));
        if (out[c.key] !== n) notes.push(c.key + " 超出範圍，改用 " + out[c.key]);
      }
    });
    return { values: out, notes: notes };
  }

  function apply(id, given, opt) {
    var it = get(id);
    if (!it) throw new Error("沒有這個效果：" + id + "。先用 fxlab_list_effects 查 id");
    opt = opt || {};
    if (opt.target && (!it.targets || it.targets.indexOf(opt.target) < 0)) throw new Error("target 只能是：" + (it.targets ? it.targets.join("、") : "（這個效果不用指定）"));
    var v = values(it, given);
    last[it.id] = v.values;
    return Promise.resolve(it.run(v.values, opt)).then(function (r) { return note(r, v.notes); });
  }
  function update(id, given) {
    var it = get(id);
    if (!it) throw new Error("沒有這個效果：" + id);
    if (!it.update) throw new Error("「" + it.name + "」不能只改參數，請移除後重新套用");
    var v = values(it, given, last[it.id]);
    last[it.id] = v.values;
    return Promise.resolve(it.update(v.values)).then(function (r) {
      if (r === "ok|skip") return "error|選取的圖層上沒有「" + it.name + "」，請先套用";
      return note(r, v.notes);
    });
  }
  function note(r, notes) { return notes.length ? r + "（" + notes.join("；") + "）" : r; }

  window.FXLabCatalog = { add: add, get: get, search: search, describe: describe, apply: apply, update: update, items: items,
    groups: function () { var g = {}; items.forEach(function (i) { g[i.group] = (g[i.group] || 0) + 1; }); return g; } };
})();
