/*
 * FX Lab — 「表達式」分頁
 * 表達式內容整理自「AE 特效圖鑑」，只收不需要另外建立 Null / 控制圖層、可以直接套用的。
 * code 裡的 {{key}} 會在 AE 端換成滑桿參照 effect("…")(1)，或直接換成數字。
 */
(function () {
  "use strict";
  var UI = window.FXLabUI;
  if (!UI) return;

  var TLABEL = {
    position: "位置", scale: "縮放", rotation: "旋轉", opacity: "不透明度",
    sourceText: "來源文字", selected: "選取的屬性"
  };

  function P(key, label, min, max, step, value) {
    return { key: key, label: label, min: min, max: max, step: step, value: value };
  }
  function C(key, label, labels, values, value) {
    return { key: key, label: label, type: "choice", labels: labels, values: values, value: value || 0 };
  }

  var EXPR = [
    // ---------- 隨機與抖動 ----------
    { group: "隨機與抖動", id: "wiggle", short: "wiggle", name: "隨機抖動", en: "wiggle(freq, amp)",
      desc: "讓屬性自然地隨機晃動。手持鏡頭、漂浮物、緊張感抖字都靠它。",
      targets: ["position", "rotation", "scale", "opacity", "selected"],
      params: [P("f", "頻率", 0.5, 10, 0.5, 2), P("a", "幅度", 0, 200, 1, 30)],
      code: String.raw`wiggle({{f}}, {{a}})` },

    { group: "隨機與抖動", id: "posterwiggle", short: "停格抖動", name: "停格感抖動", en: "posterizeTime + wiggle",
      desc: "抖動只在每秒幾次更新，做出定格動畫、手繪抖線的頓挫感（12 = 一拍二）。",
      targets: ["position", "rotation", "scale", "selected"],
      params: [P("fps", "更新 fps", 1, 24, 1, 8), P("f", "頻率", 0.5, 10, 0.5, 4), P("a", "幅度", 0, 100, 1, 14)],
      code: String.raw`posterizeTime({{fps}});
wiggle({{f}}, {{a}})` },

    { group: "隨機與抖動", id: "loopwiggle", short: "循環抖動", name: "無縫循環抖動", en: "Looping wiggle",
      desc: "抖動在設定的秒數後回到起點，適合做可以無限循環的 GIF 或背景。",
      targets: ["position", "rotation", "scale", "selected"],
      params: [P("f", "頻率", 0.5, 6, 0.5, 1.5), P("a", "幅度", 0, 200, 1, 40), P("L", "循環秒數", 1, 10, 0.5, 3)],
      code: String.raw`freq = {{f}};
amp = {{a}};
loopTime = {{L}};
t = time % loopTime;
w1 = wiggle(freq, amp, 1, 0.5, t);
w2 = wiggle(freq, amp, 1, 0.5, t - loopTime);
linear(t, 0, loopTime, w1, w2)` },

    { group: "隨機與抖動", id: "flicker", short: "閃爍", name: "霓虹閃爍", en: "Flicker (random)",
      desc: "讓燈光或霓虹字不規則地閃爍、短暫變暗。搭配「內建效果 › 夢幻光暈」更有氛圍。",
      targets: ["opacity"],
      params: [P("p", "熄滅機率", 0, 0.5, 0.01, 0.15), P("lo", "熄滅亮度", 0, 100, 1, 15)],
      code: String.raw`seedRandom(Math.floor(time * 24), true);
(random() < {{p}}) ? {{lo}} : value` },

    // ---------- 循環與擺動 ----------
    { group: "循環與擺動", id: "loopout", short: "loopOut", name: "關鍵影格循環", en: "loopOut(type)",
      desc: "把已經打好的關鍵影格無限重複。cycle 從頭重播、pingpong 來回、offset 累加前進。",
      targets: ["selected", "position", "rotation", "scale", "opacity"], needsKeys: true,
      params: [C("m", "模式", ["cycle 重播", "pingpong 來回", "offset 累加"], ['"cycle"', '"pingpong"', '"offset"'])],
      code: String.raw`loopOut({{m}})` },

    { group: "循環與擺動", id: "spin", short: "持續旋轉", name: "持續旋轉", en: "value + time * n",
      desc: "每秒固定轉幾度，最簡單的無限旋轉。負數就是逆時針。",
      targets: ["rotation", "selected"],
      params: [P("s", "度/秒", -720, 720, 10, 120)],
      code: String.raw`value + time * {{s}}` },

    { group: "循環與擺動", id: "sine", short: "正弦擺動", name: "正弦波漂浮", en: "Math.sin(time)",
      desc: "平滑、規律的來回運動。位置只動上下（漂浮）；縮放會整體呼吸。",
      targets: ["position", "scale", "rotation", "opacity", "selected"],
      params: [P("f", "頻率 Hz", 0.1, 3, 0.1, 0.8), P("a", "幅度", 0, 200, 1, 40)],
      code: {
        "default": String.raw`o = Math.sin(time * {{f}} * Math.PI * 2) * {{a}};
if (value instanceof Array) {
  v = value.slice();
  v[1] += o;
  v;
} else {
  value + o;
}`,
        scale: String.raw`o = Math.sin(time * {{f}} * Math.PI * 2) * {{a}};
add(value, mul(value, o / 100))`
      } },

    { group: "循環與擺動", id: "pendulum", short: "鐘擺", name: "鐘擺衰減", en: "Pendulum",
      desc: "像掛牌、吊燈一樣擺盪後慢慢停下。記得先用錨點工具（Y）把錨點移到頂端。",
      targets: ["rotation", "selected"],
      params: [P("a", "擺幅 °", 5, 90, 1, 30), P("f", "頻率", 0.2, 4, 0.1, 1), P("d", "衰減", 0, 3, 0.05, 0.5)],
      code: String.raw`t = time - inPoint;
value + {{a}} * Math.sin(t * {{f}} * Math.PI * 2) / Math.exp({{d}} * t)` },

    { group: "循環與擺動", id: "orbit", short: "軌道", name: "圓周軌道", en: "Math.cos / Math.sin",
      desc: "以圖層目前的位置為中心繞圈；扁平度小於 1 就是有透視感的橢圓。",
      targets: ["position"],
      params: [P("r", "半徑", 10, 600, 5, 150), P("s", "速度", 0.1, 5, 0.1, 1.2), P("sq", "扁平度", 0.1, 1, 0.05, 0.6)],
      code: String.raw`a = time * {{s}};
v = value.slice();
v[0] += Math.cos(a) * {{r}};
v[1] += Math.sin(a) * {{r}} * {{sq}};
v` },

    // ---------- 彈性與物理 ----------
    { group: "彈性與物理", id: "inertia", short: "慣性回彈", name: "慣性回彈", en: "Inertial Bounce",
      desc: "物體停下時衝過頭再彈回，動畫立刻有重量感。只要兩個關鍵影格，回彈自動算。",
      targets: ["position", "scale", "rotation", "selected"], needsKeys: true,
      params: [P("amp", "振幅", 0.01, 0.15, 0.01, 0.06), P("freq", "頻率", 1, 6, 0.5, 2.5), P("decay", "衰減", 1, 12, 0.5, 5)],
      code: String.raw`amp = {{amp}};
freq = {{freq}};
decay = {{decay}};
n = 0;
if (numKeys > 0) {
  n = nearestKey(time).index;
  if (key(n).time > time) n--;
}
t = (n == 0) ? 0 : time - key(n).time;
if (n > 0 && t < 1) {
  v = velocityAtTime(key(n).time - thisComp.frameDuration / 10);
  add(value, mul(v, amp * Math.sin(freq * t * 2 * Math.PI) / Math.exp(decay * t)));
} else {
  value;
}` },

    { group: "彈性與物理", id: "bounce", short: "落地彈跳", name: "落地彈跳", en: "Bounce Back",
      desc: "球掉到地上後一次比一次低地彈跳。打「空中 → 地面」兩個關鍵影格即可。",
      targets: ["position"], needsKeys: true,
      params: [P("e", "彈性", 0.3, 0.9, 0.05, 0.65), P("g", "重力", 600, 6000, 100, 2500)],
      code: String.raw`e = {{e}};
g = {{g}};
nMax = 9;
n = 0;
if (numKeys > 0) {
  n = nearestKey(time).index;
  if (key(n).time > time) n--;
}
if (n > 0) {
  t = time - key(n).time;
  v = mul(velocityAtTime(key(n).time - .001), -e);
  vl = length(v);
  vu = (vl > 0) ? normalize(v) : mul(v, 0);
  tCur = 0; segDur = 2 * vl / g; tNext = segDur; nb = 1;
  while (tNext < t && nb <= nMax) {
    vl *= e; segDur *= e; tCur = tNext; tNext += segDur; nb++;
  }
  if (nb <= nMax) {
    delta = t - tCur;
    add(value, mul(vu, delta * (vl - g * delta / 2)));
  } else value;
} else value;` },

    { group: "彈性與物理", id: "markerbounce", short: "標記彈跳", name: "標記觸發彈跳", en: "Marker-triggered",
      desc: "在圖層上打標記（數字鍵盤 *），每個標記觸發一次 Q 彈。邊聽音樂邊按 * 就能卡拍。",
      targets: ["scale", "opacity"],
      params: [P("a", "彈跳幅度 %", 5, 80, 1, 30), P("f", "頻率", 1, 6, 0.5, 3), P("d", "衰減", 2, 12, 0.5, 6)],
      code: String.raw`m = marker;
n = 0;
if (m.numKeys > 0) {
  n = m.nearestKey(time).index;
  if (m.key(n).time > time) n--;
}
if (n > 0) {
  t = time - m.key(n).time;
  k = {{a}} * Math.sin({{f}} * t * 2 * Math.PI) / Math.exp({{d}} * t);
  add(value, mul(value, k / 100));
} else {
  value;
}` },

    { group: "彈性與物理", id: "squash", short: "擠壓拉伸", name: "速度擠壓拉伸", en: "Squash & Stretch",
      desc: "依移動速度自動拉長、壓扁，速度越快拉得越長。圖層的位置要先有動畫。",
      targets: ["scale"],
      params: [P("k", "強度", 0.01, 0.3, 0.01, 0.06)],
      code: String.raw`s = length(transform.position.velocity) * {{k}};
v = value.slice();
v[0] += s;
v[1] -= s / 2;
v` },

    // ---------- 文字 ----------
    { group: "文字", id: "counter", short: "數字跳動", name: "數字跳動", en: "Number Counter",
      desc: "數字從 0 跳到目標值並自動加千分位逗號。建議用等寬字體，跳動時才不會左右晃。",
      targets: ["sourceText"],
      params: [P("N", "目標數字", 0, 1000000, 100, 128500), P("d", "花費秒數", 0.5, 10, 0.1, 2)],
      code: String.raw`n = ease(time - inPoint, 0, {{d}}, 0, {{N}});
s = Math.round(n).toString();
s.replace(/\B(?=(\d{3})+(?!\d))/g, ",")` },

    { group: "文字", id: "typewriter", short: "打字機", name: "打字機", en: "Typewriter",
      desc: "文字一個字一個字出現，打字時有閃爍游標。會讀取你原本輸入的文字。",
      targets: ["sourceText"],
      params: [P("s", "字/秒", 1, 40, 1, 14)],
      code: String.raw`txt = "" + value;
n = Math.floor((time - inPoint) * {{s}});
cur = (Math.floor(time * 2) % 2 == 0) ? "|" : " ";
txt.substr(0, n) + (n < txt.length ? cur : "")` },

    { group: "文字", id: "scramble", short: "亂碼解碼", name: "亂碼解碼", en: "Text Scramble",
      desc: "文字先以隨機字元亂跳，再逐字定格成正確內容。科技感標題常用。",
      targets: ["sourceText"],
      params: [P("d", "解碼秒數", 0.5, 6, 0.1, 1.6)],
      code: String.raw`txt = "" + value;
chars = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789#$%&@";
p = linear(time - inPoint, 0, {{d}}, 0, txt.length);
seedRandom(Math.floor(time * 20), true);
out = "";
for (i = 0; i < txt.length; i++) {
  c = txt.charAt(i);
  out += (i < p || c == " ") ? c : chars.charAt(Math.floor(random(chars.length)));
}
out` },

    { group: "文字", id: "countdown", short: "倒數", name: "倒數計時", en: "Countdown",
      desc: "從設定的秒數倒數成 分:秒 格式，從圖層出現時開始算。",
      targets: ["sourceText"],
      params: [P("s", "起始秒數", 5, 3600, 5, 90)],
      code: String.raw`r = Math.max(0, {{s}} - (time - inPoint));
m = Math.floor(r / 60);
s = Math.floor(r % 60);
(m < 10 ? "0" : "") + m + ":" + (s < 10 ? "0" : "") + s` },

    // ---------- 排列與連動 ----------
    { group: "排列與連動", id: "ring", short: "環形排列", name: "依序排成圓形", en: "index",
      desc: "套用後按 Ctrl+D 複製圖層，每一層會依編號自動排成一圈（以合成中心為圓心）。",
      targets: ["position"],
      params: [P("n", "總數", 3, 60, 1, 12), P("r", "半徑", 20, 800, 5, 300), P("sp", "旋轉速度", 0, 2, 0.05, 0)],
      code: String.raw`n = Math.round({{n}});
a = (index - 1) / n * Math.PI * 2 + time * {{sp}};
v = value.slice();
v[0] = thisComp.width / 2 + Math.cos(a) * {{r}};
v[1] = thisComp.height / 2 + Math.sin(a) * {{r}};
v` },

    { group: "排列與連動", id: "scatter", short: "亂數分佈", name: "固定亂數分佈", en: "seedRandom + random",
      desc: "每個複製圖層得到一個固定不變的隨機位置。改種子就重新洗牌。",
      targets: ["position"],
      params: [P("seed", "種子", 0, 100, 1, 3)],
      code: String.raw`seedRandom(index + Math.round({{seed}}), true);
v = value.slice();
v[0] = random(thisComp.width);
v[1] = random(thisComp.height);
v` },

    { group: "排列與連動", id: "delay", short: "跟隨延遲", name: "跟隨上一層", en: "valueAtTime(time - d)",
      desc: "照抄上一個圖層的動作但晚一點點。先做好第 1 層的動畫，再對第 2 層套用並連續 Ctrl+D 複製。",
      targets: ["position", "rotation", "scale", "opacity"],
      params: [P("d", "延遲秒數", 0.01, 0.5, 0.01, 0.08)],
      code: {
        position: String.raw`index > 1 ? thisComp.layer(index - 1).transform.position.valueAtTime(time - {{d}}) : value`,
        rotation: String.raw`index > 1 ? thisComp.layer(index - 1).transform.rotation.valueAtTime(time - {{d}}) : value`,
        scale: String.raw`index > 1 ? thisComp.layer(index - 1).transform.scale.valueAtTime(time - {{d}}) : value`,
        opacity: String.raw`index > 1 ? thisComp.layer(index - 1).transform.opacity.valueAtTime(time - {{d}}) : value`
      } },

    // ---------- 其他 ----------
    { group: "顏色與形狀", id: "colorcycle", short: "顏色循環", name: "顏色循環", en: "hslToRgb()",
      desc: "讓顏色沿色環持續流動。請在時間軸點選一個「顏色」屬性（例如形狀的填色 › 顏色）。",
      targets: ["selected"],
      params: [P("s", "流動速度", 0, 1, 0.02, 0.2)],
      code: String.raw`h = (time * {{s}} + index * 0.08) % 1;
hslToRgb([h, 0.8, 0.6, 1])` },

    { group: "顏色與形狀", id: "strokefix", short: "固定描邊", name: "描邊不隨縮放變粗", en: "Constant Stroke Width",
      desc: "形狀放大縮小時，描邊寬度維持不變。請點選形狀圖層裡的「描邊寬度」屬性。",
      targets: ["selected"],
      params: [],
      code: String.raw`value / (length(toComp([0, 0]), toComp([0.7071, 0.7071])) || 0.001)` }
  ];

  if (window.FXLabCatalog) EXPR.forEach(function (x) {
    function vals(v) { return x.params.map(function (c) { return c.type === "choice" ? { key: c.key, label: c.label, literal: c.values[v[c.key]] } : { key: c.key, label: c.label, value: v[c.key] }; }); }
    window.FXLabCatalog.add({ id: "expr:" + x.id, group: "表達式", name: x.name, desc: x.desc + (x.needsKeys ? "（要先有關鍵影格）" : ""), params: x.params, targets: x.targets,
      run: function (v, o) {
        var t = o.target || x.targets[0];
        var spec = { name: x.name, short: x.short, target: t, targetLabel: TLABEL[t], code: typeof x.code === "string" ? x.code : (x.code[t] || x.code["default"]), params: vals(v), sliders: true, needsKeys: !!x.needsKeys };
        return UI.evalHost("FXLab.applyExpr(" + JSON.stringify(spec) + ")");
      },
      update: function (v) { return UI.evalHost("FXLab.updateExpr(" + JSON.stringify(x.short) + "," + JSON.stringify(vals(v).filter(function (p) { return p.literal === undefined; })) + ")"); } });
  });

  var list = document.getElementById("exprList");
  var search = document.getElementById("exprSearch");
  var optSliders = document.getElementById("optSliders");
  var el = UI.el;

  function fmt(c, v) { return c.step < 1 ? String(+(+v).toFixed(2)) : String(v); }

  function buildCard(x) {
    var card = el("div", "card");
    var head = el("div", "card-head");
    var titleBox = el("div");
    titleBox.appendChild(el("div", "card-title", x.name));
    titleBox.appendChild(el("div", "expr-en", x.en));
    head.appendChild(titleBox);
    head.appendChild(el("div", "chev", "▸"));
    card.appendChild(head);

    var body = el("div", "card-body");
    body.appendChild(el("div", "expr-desc", x.desc));

    // 套用到哪個屬性
    var trow = el("div", "ctrl");
    trow.appendChild(el("label", null, "套用到"));
    var tsel = el("select");
    x.targets.forEach(function (t) {
      var o = el("option", null, TLABEL[t]);
      o.value = t;
      tsel.appendChild(o);
    });
    trow.appendChild(tsel);
    body.appendChild(trow);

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

    if (x.needsKeys) body.appendChild(el("div", "expr-tip", "⚠ 要先在該屬性打好關鍵影格，效果才會出現。"));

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
      var target = tsel.value;
      var code = typeof x.code === "string" ? x.code : (x.code[target] || x.code["default"]);
      var spec = {
        name: x.name, short: x.short, target: target, targetLabel: TLABEL[target],
        code: code, params: readParams(), sliders: optSliders.checked, needsKeys: !!x.needsKeys
      };
      UI.evalHost("FXLab.applyExpr(" + JSON.stringify(spec) + ")").then(UI.showResult);
    });

    // 即時更新：只改滑桿數值（需要「用滑桿控制」）
    var timer;
    body.addEventListener("input", function (ev) {
      if (!UI.isLive() || !optSliders.checked || ev.target.type !== "range") return;
      clearTimeout(timer);
      timer = setTimeout(function () {
        var nums = readParams().filter(function (p) { return p.literal === undefined; })
                               .map(function (p) { return { label: p.label, value: p.value }; });
        UI.evalHost("FXLab.updateExpr(" + JSON.stringify(x.short) + "," + JSON.stringify(nums) + ")").then(function (res) {
          var r = UI.parse(res);
          if (!r.ok) UI.toast(r.msg, true);
        });
      }, 150);
    });

    card._hay = (x.name + " " + x.en + " " + x.desc + " " + x.group + " " +
                 x.targets.map(function (t) { return TLABEL[t]; }).join(" ")).toLowerCase();
    return card;
  }

  // 依群組排列
  var groups = {}, order = [];
  EXPR.forEach(function (x) {
    if (!groups[x.group]) {
      groups[x.group] = { head: el("div", "group-head", x.group), cards: [] };
      order.push(x.group);
    }
    groups[x.group].cards.push(buildCard(x));
  });
  order.forEach(function (g) {
    list.appendChild(groups[g].head);
    groups[g].cards.forEach(function (c) { list.appendChild(c); });
  });

  search.addEventListener("input", function () {
    var q = search.value.trim().toLowerCase();
    order.forEach(function (g) {
      var any = false;
      groups[g].cards.forEach(function (c) {
        var show = !q || q.split(/\s+/).every(function (w) { return c._hay.indexOf(w) >= 0; });
        c.style.display = show ? "" : "none";
        if (show) any = true;
      });
      groups[g].head.style.display = any ? "" : "none";
    });
  });
})();
