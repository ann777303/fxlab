/*
 * FX Lab — 「運鏡」分頁
 * 一鍵建立「FXLab · 運鏡控制」Null ＋「FXLab · 攝影機」（攝影機的父層是 Null），用表達式做出運鏡。
 * 參數會變成控制 Null 上的滑桿，之後可以在效果控制項調整或打關鍵影格。
 * 同一個屬性的舊運鏡會被取代，不同屬性的運鏡會疊加（例如推軌＋手持晃動）。
 * 運鏡內容整理自「AE 特效圖鑑 › 攝影機運鏡」。
 */
(function () {
  "use strict";
  var UI = window.FXLabUI;
  if (!UI) return;
  var el = UI.el;

  function P(key, label, min, max, step, value) {
    return { key: key, label: label, min: min, max: max, step: step, value: value };
  }
  function C(key, label, labels, values) {
    return { key: key, label: label, type: "choice", labels: labels, values: values };
  }

  var DOLLY = String.raw`t = time - inPoint;
k = ({{dir}} > 0) ? ease(t, 0, {{dur}}, 1, 0) : ease(t, 0, {{dur}}, 0, 1);
v = value.slice();
v[2] -= {{dist}} * k;
v`;

  var IMPACT = function (amp, freq) {
    return String.raw`n = 0;
if (marker.numKeys > 0) {
  n = marker.nearestKey(time).index;
  if (marker.key(n).time > time) n--;
}
t = (n > 0) ? time - marker.key(n).time : 100;
wiggle(` + freq + `, ` + amp + ` * Math.exp(-t * {{decay}}))`;
  };

  var CAMS = [
    { name: "推軌", en: "Dolly In / Out",
      desc: "攝影機真的往前推或往後拉，前景變大得比背景快，比單純放大更有空間感。",
      params: [C("dir", "方向", ["推近", "拉遠"], ["1", "-1"]), P("dist", "距離", 100, 3000, 10, 800), P("dur", "秒數", 0.5, 10, 0.5, 3)],
      exprs: { "cam.position": DOLLY } },

    { name: "滑動變焦", en: "Dolly Zoom (Vertigo)",
      desc: "攝影機往後退、同時變焦拉近，主體大小不變、背景被拉扯，製造震驚或暈眩感。",
      params: [P("dist", "後退距離", 100, 3000, 10, 1000), P("dur", "秒數", 0.5, 10, 0.5, 3)],
      exprs: {
        "cam.position": String.raw`t = time - inPoint;
v = value.slice();
v[2] -= ease(t, 0, {{dur}}, 0, {{dist}});
v`,
        "cam.zoom": String.raw`d0 = Math.abs(transform.position.valueAtTime(inPoint)[2]);
d = Math.abs(transform.position[2]);
value * d / Math.max(d0, 1)` } },

    { name: "橫移視差", en: "Truck / Parallax",
      desc: "攝影機左右來回平移，近的東西移得快、遠的慢，平面插畫立刻有 2.5D 立體感。",
      params: [P("amp", "移動幅度", 50, 1500, 10, 400), P("sp", "速度", 0.1, 3, 0.05, 0.6)],
      exprs: { "ctrl.position": String.raw`v = value.slice();
v[0] += Math.sin(time * {{sp}}) * {{amp}};
v` } },

    { name: "環繞", en: "Orbit",
      desc: "攝影機繞著畫面中心轉，主體保持在中央、背景在後面滑動。產品展示、角色登場常用。",
      params: [C("mode", "模式", ["來回擺動", "持續繞圈"], ["0", "1"]), P("ang", "擺動角度", 5, 90, 1, 35), P("sp", "速度", 0.1, 3, 0.05, 0.6)],
      exprs: { "ctrl.rotY": String.raw`({{mode}} > 0) ? value + time * {{sp}} * 30 : value + Math.sin(time * {{sp}}) * {{ang}}` } },

    { name: "手持晃動", en: "Handheld",
      desc: "模擬手拿攝影機的自然晃動與微小旋轉，讓畫面有實拍、紀錄片的呼吸感。",
      params: [P("f", "頻率", 0.3, 4, 0.1, 1.2), P("amp", "晃動幅度", 0, 80, 1, 18), P("rot", "旋轉幅度 °", 0, 5, 0.1, 0.8)],
      exprs: {
        "ctrl.position": String.raw`wiggle({{f}}, {{amp}}, 3, 0.5)`,
        "ctrl.rotZ": String.raw`wiggle({{f}} * 0.8, {{rot}}, 2, 0.5)` } },

    { name: "撞擊震動", en: "Impact Shake",
      desc: "在撞擊、落地、重拍的瞬間猛烈震動再快速停下。會在目前時間打一個標記；其他時間點對「FXLab · 運鏡控制」按數字鍵盤 * 加標記即可。",
      params: [P("amp", "震幅", 5, 150, 1, 40), P("rot", "旋轉震幅 °", 0, 10, 0.1, 2), P("decay", "停下速度", 2, 15, 0.5, 7)],
      marker: true,
      exprs: { "ctrl.position": IMPACT("{{amp}}", 18), "ctrl.rotZ": IMPACT("{{rot}}", 14) } },

    { name: "升降俯仰", en: "Crane",
      desc: "攝影機從平視慢慢升高變成俯拍（或反過來），開場揭示整個場景時常用。",
      params: [C("dir", "方向", ["升起俯拍", "降下平視"], ["1", "-1"]), P("ang", "角度", 5, 80, 1, 35), P("dur", "秒數", 0.5, 10, 0.5, 3)],
      exprs: { "ctrl.rotX": String.raw`t = time - inPoint;
value + (({{dir}} > 0) ? ease(t, 0, {{dur}}, 0, {{ang}}) : ease(t, 0, {{dur}}, {{ang}}, 0))` } },

    { name: "拉焦", en: "Rack Focus",
      desc: "開啟景深，焦點從近處轉到遠處，一邊清楚另一邊模糊，引導觀眾視線。圖層之間要拉開 Z 距離才看得出來。",
      params: [P("near", "起始焦距", 100, 3000, 10, 600), P("far", "結束焦距", 100, 5000, 10, 2000),
               P("dur", "轉焦秒數", 0.5, 8, 0.25, 1.5), P("ap", "模糊強度", 5, 200, 1, 60)],
      dof: true,
      exprs: {
        "cam.focus": String.raw`t = time - inPoint;
ease(t, 0, {{dur}}, {{near}}, {{far}})`,
        "cam.aperture": String.raw`{{ap}}` } },

    { name: "旋轉推進", en: "Spiral Dolly",
      desc: "一邊往前推一邊旋轉畫面，很有衝擊力的開場或轉場運鏡。",
      params: [P("dist", "推進距離", 100, 3000, 10, 600), P("rot", "旋轉角度", 0, 360, 5, 90), P("dur", "秒數", 0.5, 8, 0.5, 2)],
      exprs: {
        "cam.position": DOLLY.replace(/\{\{dir\}\}/g, "1"),
        "cam.rotZ": String.raw`t = time - inPoint;
value + ease(t, 0, {{dur}}, {{rot}}, 0)` } },

    { name: "穿越飛行", en: "Fly-through",
      desc: "攝影機持續往前飛，3D 圖層一張張從身邊掠過。做照片隧道、回憶牆、資料流。",
      params: [P("sp", "速度", 50, 2000, 10, 400)],
      exprs: { "ctrl.position": String.raw`v = value.slice();
v[2] += (time - inPoint) * {{sp}};
v` } }
  ];

  // 哪些運鏡會互相取代（動到同一個屬性）
  var TARGET_LABEL = {
    "ctrl.position": "控制 Null 位置", "ctrl.rotX": "控制 Null X 旋轉", "ctrl.rotY": "控制 Null Y 旋轉",
    "ctrl.rotZ": "控制 Null Z 旋轉", "cam.position": "攝影機位置", "cam.rotZ": "攝影機 Z 旋轉",
    "cam.zoom": "攝影機縮放", "cam.focus": "焦距", "cam.aperture": "光圈"
  };

  if (window.FXLabCatalog) CAMS.forEach(function (x) {
    function vals(v) { return x.params.map(function (c) { return c.type === "choice" ? { key: c.key, label: c.label, literal: c.values[v[c.key]] } : { key: c.key, label: c.label, value: v[c.key] }; }); }
    window.FXLabCatalog.add({ id: "cam:" + x.en.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, ""), group: "運鏡", name: x.name, desc: x.desc, params: x.params,
      run: function (v) { return UI.evalHost("FXLab.makeCamera(" + JSON.stringify({ name: x.name, params: vals(v), exprs: x.exprs, dof: !!x.dof, marker: !!x.marker, make3D: true }) + ")"); },
      update: function (v) { return UI.evalHost("FXLab.updateCamera(" + JSON.stringify(x.name) + "," + JSON.stringify(vals(v).filter(function (p) { return p.literal === undefined; })) + ")"); } });
  });

  var list = document.getElementById("camList");
  var opt3D = document.getElementById("optMake3D");

  function fmt(c, v) { return c.step < 1 ? String(+(+v).toFixed(2)) : String(v); }

  CAMS.forEach(function (x) {
    var card = el("div", "card");
    var head = el("div", "card-head");
    var tb = el("div");
    tb.appendChild(el("div", "card-title", x.name));
    tb.appendChild(el("div", "expr-en", x.en));
    head.appendChild(tb);
    head.appendChild(el("div", "chev", "▸"));
    card.appendChild(head);

    var body = el("div", "card-body");
    body.appendChild(el("div", "expr-desc", x.desc));
    var inputs = {};
    x.params.forEach(function (c) {
      var row = el("div", "ctrl");
      row.appendChild(el("label", null, c.label));
      if (c.type === "choice") {
        var s = el("select");
        c.labels.forEach(function (lb, i) { var o = el("option", null, lb); o.value = i; s.appendChild(o); });
        row.appendChild(s);
        inputs[c.key] = s;
      } else {
        var input = el("input");
        input.type = "range"; input.min = c.min; input.max = c.max; input.step = c.step; input.value = c.value;
        var out = el("output", null, fmt(c, c.value));
        input.addEventListener("input", function () { out.textContent = fmt(c, input.value); });
        input.addEventListener("dblclick", function () {
          input.value = c.value;
          input.dispatchEvent(new Event("input", { bubbles: true }));
        });
        row.appendChild(input);
        row.appendChild(out);
        inputs[c.key] = input;
      }
      body.appendChild(row);
    });
    body.appendChild(el("div", "expr-tip", "動到：" + Object.keys(x.exprs).map(function (k) { return TARGET_LABEL[k]; }).join("、")));

    var btn = el("button", null, "套用「" + x.name + "」");
    body.appendChild(btn);
    card.appendChild(body);

    head.addEventListener("click", function () { card.classList.toggle("open"); });

    function readParams() {
      return x.params.map(function (c) {
        if (c.type === "choice") return { key: c.key, label: c.label, literal: c.values[+inputs[c.key].value] };
        return { key: c.key, label: c.label, value: parseFloat(inputs[c.key].value) };
      });
    }

    btn.addEventListener("click", function () {
      var spec = { name: x.name, params: readParams(), exprs: x.exprs, dof: !!x.dof, marker: !!x.marker, make3D: opt3D.checked };
      UI.evalHost("FXLab.makeCamera(" + JSON.stringify(spec) + ")").then(UI.showResult);
    });

    var timer;
    body.addEventListener("input", function (ev) {
      if (!UI.isLive() || ev.target.type !== "range") return;
      clearTimeout(timer);
      timer = setTimeout(function () {
        var nums = readParams().filter(function (p) { return p.literal === undefined; })
                               .map(function (p) { return { label: p.label, value: p.value }; });
        UI.evalHost("FXLab.updateCamera(" + JSON.stringify(x.name) + "," + JSON.stringify(nums) + ")");
      }, 150);
    });

    list.appendChild(card);
  });

  document.getElementById("btnRemoveCam").addEventListener("click", function () {
    UI.evalHost("FXLab.removeCamera()").then(UI.showResult);
  });
})();
