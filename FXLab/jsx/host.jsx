/*
 * FX Lab — ExtendScript 主機端
 * 面板透過 evalScript 呼叫 FXLab.xxx()。
 * 注意：ExtendScript 是 ES3，沒有 forEach / JSON / let。
 * 特效用 matchName 新增，所以中文版、英文版 AE 都能用。
 * 參數用「屬性索引」設定（第幾個參數），每一個都包 try/catch。
 */
var FXLab = (function () {
    var PREFIX = "FXLab \u00B7 ";

    // 每個預設 = 一組 AE 內建特效。params: 面板傳來的 key -> 特效第幾個屬性
    var PRESETS = {
        glow: [
            { match: "ADBE Glo2", tag: "Glow",
              params: { threshold: 2, radius: 3, intensity: 4 } }
        ],
        film: [
            { match: "ADBE Tint", tag: "Film Tint",
              fixed: { 1: [0.10, 0.06, 0.03], 2: [1.0, 0.94, 0.82] },
              params: { tint: 3 } },
            { match: "ADBE Noise", tag: "Film Grain",
              fixed: { 2: 0 },               // 關閉「使用彩色雜訊」，顆粒是單色的
              params: { grain: 1 } }
        ],
        duotone: [
            { match: "ADBE Tint", tag: "Duotone",
              params: { shadow: 1, highlight: 2, amount: 3 } }
        ],
        glitch: [
            { match: "ADBE Wave Warp", tag: "Glitch Warp",
              fixed: { 1: 2, 4: 0 },          // 方波、方向 0°（水平撕裂）
              params: { height: 2, width: 3, speed: 5 } },
            { match: "ADBE Noise", tag: "Glitch Noise",
              params: { noise: 1 } }
        ],
        pixel: [
            { match: "ADBE Mosaic", tag: "Pixelate",
              params: { blocksH: 1, blocksV: 2 } }
        ],
        poster: [
            { match: "ADBE Posterize", tag: "Posterize",
              params: { levels: 1 } }
        ],
        soften: [
            { match: "ADBE Gaussian Blur 2", tag: "Soft Blur",
              fixed: { 3: 1 },               // 重複邊緣像素
              params: { blur: 1 } }
        ],

        /* ---- 1.3.0 新增 ----
         * layer: "adjust" 一律建立調整圖層；"solid" 建立黑色純色（增加模式），不需要先選圖層
         * params 的值可以是陣列（同時設定好幾個參數）
         * expr: { 參數索引: 表達式 }，{{key}} 會換成面板傳來的數值
         */
        rain: { layer: "adjust", effects: [
            { match: "CC Rainfall", tag: "Rain", params: { drops: 1, speed: 4, wind: 5 } }
        ] },
        snow: { layer: "adjust", effects: [
            { match: "CC Snowfall", tag: "Snow", params: { flakes: 1, size: 2, speed: 5, wind: 7 } }
        ] },
        sweep: [
            { match: "CC Light Sweep", tag: "Light Sweep", params: { dir: 2, width: 4, intensity: 5 },
              expr: { 1: "p = {{period}};\nt = time % p;\n[linear(t, 0, p * 0.7, -thisLayer.width * 0.3, thisLayer.width * 1.3), thisLayer.height / 2]" } }
        ],
        lightning: { layer: "solid", effects: [
            { match: "ADBE Lightning 2", tag: "Lightning",
              expr: { 2: "[thisLayer.width / 2, 0]",
                      3: "[thisLayer.width / 2 + Math.sin(time * 0.7) * {{sway}}, thisLayer.height]",
                      4: "posterizeTime({{rate}});\ntime * 10" } }
        ] },
        ripple: [
            { match: "ADBE Ripple", tag: "Ripple", params: { radius: 1, speed: 4, width: 5, height: 6 } }
        ],
        flag: [
            { match: "ADBE Wave Warp", tag: "Flag Wave", fixed: { 1: 1 }, params: { height: 2, width: 3, speed: 5 } }
        ],
        kaleida: [
            { match: "CC Kaleida", tag: "Kaleida", params: { size: 2 }, expr: { 4: "time * {{spin}}" } }
        ],
        bulge: [
            { match: "ADBE Bulge", tag: "Bulge", params: { radius: [1, 2], height: 4 } }
        ],
        echo: [
            { match: "ADBE Echo", tag: "Echo", params: { etime: 1, count: 2, intensity: 3, decay: 4 } }
        ],
        huerot: [
            { match: "ADBE HUE SATURATION", tag: "Hue Rotate", params: { sat: 4 }, expr: { 3: "value + time * {{speed}}" } }
        ],
        tritone: [
            { match: "ADBE Tritone", tag: "Tritone", params: { hi: 1, mid: 2, sh: 3, blend: 4 } }
        ],
        leave: [
            { match: "ADBE Leave Color", tag: "Leave Color", fixed: { 1: 100 }, params: { color: 2, tol: 3, soft: 4 } }
        ],

        /* ---- 1.4.0 新增：「圖鑑」分頁（文字質感、黏黏球、文字登場、特殊鏡頭） ----
         * post: 新建特效後再呼叫一次（例如加遮色片）
         */
        goo: [
            { match: "ADBE Gaussian Blur 2", tag: "Goo Blur", params: { blur: 1 } },
            { match: "ADBE Simple Choker", tag: "Goo Choke", params: { choke: 2 } }
        ],
        chrome: [
            { match: "ADBE Bevel Alpha", tag: "Chrome Bevel", fixed: { 4: 0.8 }, params: { depth: 1 } },
            { match: "CC Light Sweep", tag: "Chrome Sweep", fixed: { 4: 40, 5: 100 },
              expr: { 1: "p = {{period}};\nt = time % p;\n[linear(t, 0, p * 0.7, -thisLayer.width * 0.3, thisLayer.width * 1.3), thisLayer.height / 2]" } }
        ],
        grunge: [
            { match: "ADBE Roughen Edges", tag: "Grunge Edges", fixed: { 1: 4 }, params: { border: 3 },
              expr: { 10: "posterizeTime({{fps}});\ntime * 360" } }
        ],
        glitter: [
            { match: "ADBE Tint", tag: "Gold Foil", fixed: { 1: [0.45, 0.28, 0.05], 2: [1, 0.93, 0.66], 3: 100 } },
            { match: "ADBE Noise", tag: "Glitter Grain", fixed: { 2: 0 }, params: { grain: 1 } },
            { match: "ADBE Glo2", tag: "Glitter Glow", fixed: { 2: 70, 3: 8, 4: 0.8 } }
        ],
        chalk: [
            { match: "ADBE Roughen Edges", tag: "Chalk Edges", fixed: { 1: 2 }, params: { rough: 3 },
              expr: { 10: "posterizeTime({{fps}});\ntime * 500" } },
            { match: "ADBE Turbulent Displace", tag: "Chalk Jitter", fixed: { 3: 5 }, params: { amount: 2 },
              expr: { 6: "posterizeTime({{fps}});\ntime * 500" } }
        ],
        emboss: [
            { match: "ADBE Bevel Alpha", tag: "Emboss", fixed: { 4: 0.6 }, params: { depth: 1 },
              expr: { 2: "{{ang}} + Math.sin(time * 0.8) * 25" } }
        ],
        // ---- 1.4.1：自發光與更多材質 ----
        neon: [
            { match: "ADBE Fill", tag: "Neon Color", params: { color: 3 } },
            { match: "ADBE Glo2", tag: "Neon Core Glow", fixed: { 2: 40, 3: 10, 4: 2 } },
            { match: "ADBE Glo2", tag: "Neon Spill Glow", fixed: { 2: 30, 4: 1 }, params: { r: 3 },
              expr: { 4: "value + Math.sin(time * 2.2) * {{br}}" } }
        ],
        neontube: [
            { match: "ADBE Fill", tag: "Tube Color", params: { color: 3 } },
            { match: "ADBE Glo2", tag: "Tube Core Glow", fixed: { 2: 30, 3: 8, 4: 2.5 },
              expr: { 4: "posterizeTime(14);\nseedRandom(Math.floor(time * 14), true);\n(random() < {{fl}}) ? 0 : value" } },
            { match: "ADBE Glo2", tag: "Tube Spill Glow", fixed: { 2: 30, 3: 60, 4: 1 },
              expr: { 4: "posterizeTime(14);\nseedRandom(Math.floor(time * 14), true);\n(random() < {{fl}}) ? 0 : value" } }
        ],
        plasma: [
            { match: "ADBE Turbulent Displace", tag: "Plasma Jitter", fixed: { 3: 7 }, params: { amount: 2 },
              expr: { 6: "posterizeTime({{sp}});\ntime * 800" } },
            { match: "ADBE Fill", tag: "Plasma Color", params: { color: 3 } },
            { match: "ADBE Glo2", tag: "Plasma Glow", fixed: { 2: 30, 3: 12, 4: 2 } },
            { match: "ADBE Glo2", tag: "Plasma Spill", fixed: { 2: 30, 3: 50, 4: 1 } }
        ],
        holo: [
            { match: "ADBE Bevel Alpha", tag: "Holo Bevel", fixed: { 1: 4, 4: 0.9 } },
            { match: "ADBE Tritone", tag: "Holo Colors", fixed: { 1: [0.85, 0.95, 1], 2: [1, 0.7, 0.9], 3: [0.62, 0.55, 0.95] } },
            { match: "ADBE HUE SATURATION", tag: "Holo Shift", expr: { 3: "value + time * {{speed}}" } },
            { match: "CC Light Sweep", tag: "Holo Sweep", fixed: { 4: 40 }, params: { sw: 5 },
              expr: { 1: "t = time % 2.4;\n[linear(t, 0, 1.6, -thisLayer.width * 0.3, thisLayer.width * 1.3), thisLayer.height / 2]" } }
        ],
        fire: [
            { match: "ADBE Turbulent Displace", tag: "Fire Turbulence", fixed: { 3: 30 }, params: { amount: 2 },
              expr: { 4: "[value[0], value[1] - time * {{speed}}]" } },
            { match: "ADBE Fill", tag: "Fire Color", params: { color: 3 } },
            { match: "ADBE Glo2", tag: "Fire Glow", fixed: { 2: 20, 3: 30, 4: 1.5 } }
        ],
        ice: [
            { match: "ADBE Roughen Edges", tag: "Frost Edges", fixed: { 1: 3, 2: [1, 1, 1] }, params: { frost: 3 } },
            { match: "ADBE Bevel Alpha", tag: "Ice Bevel", fixed: { 1: 3, 4: 0.8 } },
            { match: "ADBE Tint", tag: "Ice Tint", fixed: { 1: [0.1, 0.35, 0.65], 2: [0.9, 0.97, 1], 3: 100 } },
            { match: "ADBE Glo2", tag: "Ice Glow", fixed: { 2: 60, 3: 20, 4: 0.5 } }
        ],
        jtdistort: [
            { match: "ADBE Turbulent Displace", tag: "Distort In", params: { size: 3 },
              expr: { 2: "ease(time - inPoint, 0, {{dur}}, {{amt}}, 2)", 6: "time * 120" } }
        ],
        fisheye: [
            { match: "ADBE Optics Compensation", tag: "Fisheye", params: { fov: 1 } }
        ],
        tiltshift: { layer: "adjust", post: function (layer, params, comp) {
                var H = layer.height, W = layer.width;
                var c = params.pos / 100 * H, half = params.band / 100 * H;
                var m = addMask(layer, "移軸清晰帶", rectShape(-20, c - half, W + 20, c + half), true);
                if (m) try { m.property("ADBE Mask Feather").setValue([0, H * 0.12]); } catch (e) {}
            }, effects: [
            { match: "ADBE Gaussian Blur 2", tag: "Tilt-shift Blur", fixed: { 3: 1 }, params: { blur: 1 } },
            { match: "ADBE HUE SATURATION", tag: "Miniature Saturation", params: { sat: 4 } }
        ] },

        /* ---- 1.5.0：付費外掛的免費替代（全部用 AE 內建特效） ---- */
        // Trapcode Particular → CC Particle World + 擾亂置換（流動感）+ 光暈
        particles: { layer: "solid", effects: [
            { match: "CC Particle World", tag: "Particles", params: { birth: 2, life: 3, vel: "5.2", grav: "5.4" } },
            { match: "ADBE Turbulent Displace", tag: "Particle Flow", fixed: { 3: 80 }, params: { tb: 2 },
              expr: { 6: "time * 120" } },
            { match: "ADBE Glo2", tag: "Particle Glow", fixed: { 2: 40, 3: 15, 4: 1 } }
        ] },
        // Trapcode Shine → CC Light Rays（光源左右掃動）
        shine: [
            { match: "CC Light Rays", tag: "Light Rays", params: { intensity: 1, radius: 3 },
              expr: { 2: "[thisLayer.width / 2 + Math.sin(time * {{sp}}) * thisLayer.width * 0.3, thisLayer.height * 0.42]" } }
        ],
        // Deep Glow → 三層光暈，半徑由小到大、強度遞減
        deepglow: [
            { match: "ADBE Glo2", tag: "Deep Glow S", fixed: { 2: 30 },
              expr: { 3: "{{r}} * 0.12", 4: "{{ex}} * 1.0" } },
            { match: "ADBE Glo2", tag: "Deep Glow M", fixed: { 2: 30 },
              expr: { 3: "{{r}} * 0.45", 4: "{{ex}} * 0.6" } },
            { match: "ADBE Glo2", tag: "Deep Glow L", fixed: { 2: 30 },
              expr: { 3: "{{r}} * 1.6", 4: "{{ex}} * 0.35" } }
        ],
        // Optical Flares → 鏡頭光暈（黑色純色、增加模式）+ 光暈
        flares: { layer: "solid", effects: [
            { match: "ADBE Lens Flare", tag: "Lens Flare", params: { br: 2 },
              expr: { 1: "[thisLayer.width * (0.5 + 0.35 * Math.sin(time * {{sp}})), thisLayer.height * 0.3]" } },
            { match: "ADBE Glo2", tag: "Flare Glow", fixed: { 2: 50, 3: 40, 4: 0.6 } }
        ] },
        // Twitch → 變形（跳位、跳縮放）+ 方向模糊 + 亮度閃光，用同一組亂數決定這一格觸發哪一種
        twitch: [
            { match: "ADBE Geometry2", tag: "Twitch Move",
              expr: { 2: "posterizeTime({{fps}});\nseedRandom(Math.floor(time * {{fps}}), true);\nhit = random() < {{amt}};\nty = Math.floor(random(4));\n(hit && ty == 0) ? value + [random(-1, 1) * {{amp}}, random(-0.3, 0.3) * {{amp}}] : value",
                      4: "posterizeTime({{fps}});\nseedRandom(Math.floor(time * {{fps}}), true);\nhit = random() < {{amt}};\nty = Math.floor(random(4));\n(hit && ty == 1) ? value * random(1.1, 1.5) : value" } },
            { match: "ADBE Motion Blur", tag: "Twitch Blur",
              expr: { 2: "posterizeTime({{fps}});\nseedRandom(Math.floor(time * {{fps}}), true);\nhit = random() < {{amt}};\nty = Math.floor(random(4));\n(hit && ty == 2) ? random(40, 160) : 0" } },
            { match: "ADBE Brightness & Contrast 2", tag: "Twitch Flash",
              expr: { 1: "posterizeTime({{fps}});\nseedRandom(Math.floor(time * {{fps}}), true);\nhit = random() < {{amt}};\nty = Math.floor(random(4));\n(hit && ty == 3) ? 90 : 0" } }
        ],
        // ReelSmart Motion Blur → 像素動態模糊（手動快門）
        rsmb: [
            { match: "ADBE Pixel Motion Blur", tag: "Pixel Motion Blur", fixed: { 1: 2 }, params: { angle: 2, samples: 3 } }
        ]
    };

    // ---- 遮色片、形狀 ----
    function rectShape(x0, y0, x1, y1) {
        var s = new Shape();
        s.vertices = [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
        s.closed = true;
        return s;
    }
    function ellipseShape(cx, cy, r) {
        var s = new Shape(), k = r * 0.5523;
        s.vertices = [[cx, cy - r], [cx + r, cy], [cx, cy + r], [cx - r, cy]];
        s.inTangents = [[-k, 0], [0, -k], [k, 0], [0, k]];
        s.outTangents = [[k, 0], [0, k], [-k, 0], [0, -k]];
        s.closed = true;
        return s;
    }
    function addMask(layer, name, shape, inverted) {
        try {
            var m = layer.property("ADBE Mask Parade").addProperty("ADBE Mask Atom");
            m.name = PREFIX + name;
            m.property("ADBE Mask Shape").setValue(shape);
            if (inverted) m.inverted = true;
            return m;
        } catch (e) { return null; }
    }

    // AE 裡文字、形狀圖層不算 AVLayer，所以改成「不是攝影機、不是燈光」
    function isAV(L) { return !(L instanceof CameraLayer) && !(L instanceof LightLayer); }
    function ok(msg) { return "ok|" + msg; }

    // ExtendScript 的 bug：在有 finally 的 try 裡 return，回傳值會變成 undefined（面板顯示「沒有回應」）。
    // 所以需要中途 return 的操作都包在這裡：不用 finally。
    function undoWrap(label, fn) {
        var res;
        app.beginUndoGroup(label);
        try { res = fn(); } catch (e) { res = err(e.toString()); }
        try { app.endUndoGroup(); } catch (e2) {}
        return res;
    }
    function err(msg) { return "error|" + msg; }

    // ---- ExtendScript 沒有 JSON，自己寫一個簡單的序列化 ----
    function quote(s) {
        s = String(s);
        var out = '"';
        for (var i = 0; i < s.length; i++) {
            var c = s.charAt(i), code = s.charCodeAt(i);
            if (c === '"' || c === "\\") out += "\\" + c;
            else if (code < 32) out += "\\u" + ("000" + code.toString(16)).slice(-4);
            else out += c;
        }
        return out + '"';
    }
    function toJSON(v) {
        if (v === null || v === undefined) return "null";
        if (typeof v === "number") return isFinite(v) ? String(v) : "null";
        if (typeof v === "boolean") return v ? "true" : "false";
        if (typeof v === "string") return quote(v);
        var parts = [], i;
        if (v instanceof Array) {
            for (i = 0; i < v.length; i++) parts.push(toJSON(v[i]));
            return "[" + parts.join(",") + "]";
        }
        for (i in v) if (v.hasOwnProperty(i)) parts.push(quote(i) + ":" + toJSON(v[i]));
        return "{" + parts.join(",") + "}";
    }

    // 可以存起來、再設回去的參數類型（數字、座標、顏色、下拉選單、勾選框）
    function storable(p) {
        var t = p.propertyValueType;
        return t === PropertyValueType.OneD || t === PropertyValueType.TwoD ||
               t === PropertyValueType.ThreeD || t === PropertyValueType.TwoD_SPATIAL ||
               t === PropertyValueType.ThreeD_SPATIAL || t === PropertyValueType.COLOR;
    }

    // 走訪一個特效的所有參數，記下 [路徑, 數值]
    function collect(group, path, out, time) {
        for (var i = 1; i <= group.numProperties; i++) {
            var p = group.property(i), here = path.concat([i]);
            try {
                if (p.propertyType === PropertyType.PROPERTY) {
                    if (storable(p)) out.push([here, p.numKeys > 0 ? p.valueAtTime(time, false) : p.value]);
                } else {
                    collect(p, here, out, time);
                }
            } catch (e) { /* 有些參數讀不到（隱藏或停用），略過 */ }
        }
    }

    function activeComp() {
        var item = app.project && app.project.activeItem;
        return (item && item instanceof CompItem) ? item : null;
    }

    function effectLayers(comp) {
        var out = [], sel = comp.selectedLayers;
        for (var i = 0; i < sel.length; i++) {
            if (isAV(sel[i])) out.push(sel[i]);
        }
        return out;
    }

    function findEffect(layer, name) {
        var parade = layer.property("ADBE Effect Parade");
        for (var i = 1; i <= parade.numProperties; i++) {
            if (parade.property(i).name === name) return parade.property(i);
        }
        return null;
    }

    // 參數索引可以是數字，或 "5.2" 這種路徑（第 5 個群組裡的第 2 個參數）
    function fxProp(effect, key) {
        if (typeof key === "number") return effect.property(key);
        var parts = String(key).split("."), cur = effect;
        for (var i = 0; i < parts.length && cur; i++) cur = cur.property(parseInt(parts[i], 10));
        return cur;
    }

    function setProp(effect, index, value, time) {
        try {
            var p = fxProp(effect, index);
            if (!p) return false;
            // 型別檢查：數字只設給單一數值的參數，陣列只設給座標／顏色，避免參數順序不同時設錯
            var t = p.propertyValueType;
            if (typeof value === "number" && t !== PropertyValueType.OneD) return false;
            if (value instanceof Array && (t === PropertyValueType.OneD || t === PropertyValueType.NO_VALUE ||
                t === PropertyValueType.CUSTOM_VALUE)) return false;
            if (p.hasMin && typeof value === "number" && value < p.minValue) return false;
            if (p.hasMax && typeof value === "number" && value > p.maxValue) return false;
            if (p.numKeys > 0) p.setValueAtTime(time, value);
            else p.setValue(value);
            return true;
        } catch (e) { return false; }
    }

    // 把一個預設套到一個圖層；create=false 時只更新已存在的特效
    function applyToLayer(layer, defs, params, create, time) {
        var touched = 0, failed = [];
        for (var d = 0; d < defs.length; d++) {
            var def = defs[d], name = PREFIX + def.tag;
            var fx = findEffect(layer, name);
            if (!fx) {
                if (!create) continue;
                var parade = layer.property("ADBE Effect Parade");
                if (!parade.canAddProperty(def.match)) { failed.push(def.tag); continue; }
                fx = parade.addProperty(def.match);
                fx.name = name;
                fx = findEffect(layer, name); // addProperty 後重新取參照較安全
                if (def.fixed) {
                    for (var fi in def.fixed) setProp(fx, fi, def.fixed[fi], time);
                }
            }
            for (var key in def.params) {
                if (params.hasOwnProperty(key)) {
                    var idxs = (def.params[key] instanceof Array) ? def.params[key] : [def.params[key]];
                    for (var q = 0; q < idxs.length; q++) {
                        if (!setProp(fx, idxs[q], params[key], time)) failed.push(def.tag + "." + key);
                    }
                }
            }
            if (def.expr) {
                for (var ei in def.expr) {
                    var code = def.expr[ei].replace(/\{\{(\w+)\}\}/g, function (m, k) {
                        return params.hasOwnProperty(k) ? String(params[k]) : m;
                    });
                    try {
                        var ep = fxProp(fx, ei);
                        if (ep && ep.canSetExpression) ep.expression = EXPR_MARK + def.tag + "\n" + code;
                        else failed.push(def.tag + " 表達式#" + ei);
                    } catch (x) { failed.push(def.tag + " 表達式#" + ei); }
                }
            }
            touched++;
        }
        return { touched: touched, failed: failed };
    }

    // ---- 表達式分頁用 ----
    var EXPR_MARK = "// FX Lab: ";
    var TARGETS = {
        position: function (L) { return L.property("ADBE Transform Group").property("ADBE Position"); },
        scale:    function (L) { return L.property("ADBE Transform Group").property("ADBE Scale"); },
        rotation: function (L) { return L.property("ADBE Transform Group").property("ADBE Rotate Z"); },
        opacity:  function (L) { return L.property("ADBE Transform Group").property("ADBE Opacity"); },
        sourceText: function (L) {
            var t = L.property("ADBE Text Properties");
            return t ? t.property("ADBE Text Document") : null;
        }
    };

    // 屬性在圖層裡的「索引路徑」。加了滑桿特效後舊的參照可能失效，用路徑重新取回
    function propPath(p) {
        var path = [], cur = p;
        for (var d = p.propertyDepth; d > 0; d--) {
            path.unshift(cur.propertyIndex);
            cur = cur.parentProperty;
        }
        return path;
    }
    function resolvePath(layer, path) {
        var q = layer;
        for (var i = 0; i < path.length; i++) q = q.property(path[i]);
        return q;
    }
    function exprString(s) {
        return '"' + String(s).replace(/\\/g, "\\\\").replace(/"/g, '\\"').replace(/\r/g, "\\r").replace(/\n/g, "\\n").replace(/\u2028/g, "\\u2028").replace(/\u2029/g, "\\u2029") + '"';
    }
    function ensureSlider(layer, name, value, time) {
        var parade = layer.property("ADBE Effect Parade");
        if (!parade) return false;
        var fx = findEffect(layer, name);
        if (!fx) {
            if (!parade.canAddProperty("ADBE Slider Control")) return false;
            parade.addProperty("ADBE Slider Control").name = name;
            fx = findEffect(layer, name);
        }
        setProp(fx, 1, value, time);
        return true;
    }

    // 走訪圖層所有屬性，清掉 FX Lab 加的表達式
    function clearExpressions(group) {
        var n = 0;
        for (var i = 1; i <= group.numProperties; i++) {
            var p = group.property(i);
            try {
                if (p.propertyType === PropertyType.PROPERTY) {
                    if (p.canSetExpression && p.expression.indexOf(EXPR_MARK) === 0) {
                        p.expression = "";
                        n++;
                    }
                } else {
                    n += clearExpressions(p);
                }
            } catch (e) {}
        }
        return n;
    }

    function makeAdjustmentLayer(comp, label) {
        var sel = comp.selectedLayers;
        var top = null;
        for (var i = 0; i < sel.length; i++) {
            if (!top || sel[i].index < top.index) top = sel[i];
        }
        var adj = comp.layers.addSolid([1, 1, 1], PREFIX + label, comp.width, comp.height,
                                       comp.pixelAspect, comp.duration);
        adj.adjustmentLayer = true;
        adj.label = 9; // 綠色標籤，方便辨識
        if (top) adj.moveBefore(top);
        selectOnly(comp, adj);   // 選取新圖層，面板的「即時更新」才調得到它
        return adj;
    }

    // 黑色純色＋「增加」混合模式：黑色會消失，只留下特效畫出來的東西（閃電等）
    function makeSolidLayer(comp, label) {
        var sel = comp.selectedLayers, top = null;
        for (var i = 0; i < sel.length; i++) {
            if (!top || sel[i].index < top.index) top = sel[i];
        }
        var s = comp.layers.addSolid([0, 0, 0], PREFIX + label, comp.width, comp.height,
                                     comp.pixelAspect, comp.duration);
        s.blendingMode = BlendingMode.ADD;
        s.label = 9;
        if (top) s.moveBefore(top);
        selectOnly(comp, s);
        return s;
    }

    function selectOnly(comp, layer) {
        var sel = comp.selectedLayers;
        for (var i = 0; i < sel.length; i++) sel[i].selected = false;
        layer.selected = true;
    }

    // ---- 攝影機運鏡用 ----
    var CAM_CTRL = PREFIX + "運鏡控制";
    var CAM_NAME = PREFIX + "攝影機";
    var RIG_KEYS = ["ctrl.position", "ctrl.rotX", "ctrl.rotY", "ctrl.rotZ",
                    "cam.position", "cam.rotZ", "cam.zoom", "cam.focus", "cam.aperture"];

    function layerByName(comp, name) {
        for (var i = 1; i <= comp.numLayers; i++) {
            if (comp.layer(i).name === name) return comp.layer(i);
        }
        return null;
    }

    function getRig(comp) {
        var ctrl = layerByName(comp, CAM_CTRL), cam = layerByName(comp, CAM_NAME);
        if (!ctrl) {
            ctrl = comp.layers.addNull(comp.duration);
            ctrl.name = CAM_CTRL;
            ctrl.threeDLayer = true;
            ctrl.label = 9;
            ctrl.property("ADBE Transform Group").property("ADBE Position").setValue([comp.width / 2, comp.height / 2, 0]);
        }
        if (!cam) {
            cam = comp.layers.addCamera(CAM_NAME, [comp.width / 2, comp.height / 2]);
            cam.autoOrient = AutoOrientType.NO_AUTO_ORIENT;   // 單節點攝影機，不會被目標點拉著轉
            cam.parent = ctrl;
            cam.label = 9;
        }
        if (!ctrl.threeDLayer) ctrl.threeDLayer = true;
        if (!cam.parent || cam.parent.index !== ctrl.index) cam.parent = ctrl;   // 控制 Null 被刪過又重建時重新綁定
        return { ctrl: ctrl, cam: cam };
    }

    function rigProp(rig, key) {
        var parts = key.split("."), L = parts[0] === "cam" ? rig.cam : rig.ctrl;
        var tg = L.property("ADBE Transform Group");
        var opts = L.property("ADBE Camera Options Group");
        switch (parts[1]) {
            case "position": return tg.property("ADBE Position");
            case "rotX": return tg.property("ADBE Rotate X");
            case "rotY": return tg.property("ADBE Rotate Y");
            case "rotZ": return tg.property("ADBE Rotate Z");
            case "zoom": return opts ? opts.property("ADBE Camera Zoom") : null;
            case "focus": return opts ? opts.property("ADBE Camera Focus Distance") : null;
            case "aperture": return opts ? opts.property("ADBE Camera Aperture") : null;
        }
        return null;
    }

    // 找出目前還在用的運鏡名稱，刪掉沒人用的滑桿
    function cleanupRig(rig) {
        var used = {}, names = [], i;
        for (i = 0; i < RIG_KEYS.length; i++) {
            var p = rigProp(rig, RIG_KEYS[i]);
            if (!p) continue;
            var ex = "";
            try { ex = p.expression; } catch (e) {}
            if (ex.indexOf(EXPR_MARK) === 0) {
                var nm = ex.substring(EXPR_MARK.length, ex.indexOf("\n") < 0 ? ex.length : ex.indexOf("\n"));
                if (!used[nm]) { used[nm] = true; names.push(nm); }
            }
        }
        var parade = rig.ctrl.property("ADBE Effect Parade");
        for (i = parade.numProperties; i >= 1; i--) {
            var fname = parade.property(i).name;
            if (fname.indexOf(PREFIX) !== 0) continue;
            var mv = fname.substring(PREFIX.length).split(" \u00B7 ")[0];
            if (!used[mv]) parade.property(i).remove();
        }
        return names;
    }

    // ================= 1.4.0：「圖鑑」分頁的多步驟做法（文字動畫器、遮色片、形狀圖層） =================
    function textLayers(comp) {
        var out = [], sel = comp.selectedLayers;
        for (var i = 0; i < sel.length; i++) if (sel[i] instanceof TextLayer) out.push(sel[i]);
        return out;
    }
    function textAnimators(L) {
        return L.property("ADBE Text Properties").property("ADBE Text Animators");
    }
    // 新增一個文字動畫器，props = { matchName: 數值 }；回傳動畫器的索引
    function addAnimator(L, name, props, fails) {
        var anims = textAnimators(L);
        var an = anims.addProperty("ADBE Text Animator");
        an.name = PREFIX + name;
        var idx = an.propertyIndex;
        for (var m in props) {
            if (!props.hasOwnProperty(m)) continue;
            try {
                var ap = anims.property(idx).property("ADBE Text Animator Properties");
                var p = ap.addProperty(m);
                p.setValue(props[m]);
            } catch (e) { fails.push(name + "：" + m); }
        }
        return idx;
    }
    function addExprSelector(L, idx, name, code, fails) {
        try {
            var sel = textAnimators(L).property(idx).property("ADBE Text Selectors").addProperty("ADBE Text Expressible Selector");
            sel.property("ADBE Text Expressible Amount").expression = EXPR_MARK + name + "\n" + code;
        } catch (e) { fails.push(name + " 選取器"); }
    }
    function addWigglySelector(L, idx, name, freq, fails) {
        try {
            var sel = textAnimators(L).property(idx).property("ADBE Text Selectors").addProperty("ADBE Text Wiggly Selector");
            try { sel.property("ADBE Text Temporal Freq").setValue(freq); } catch (e1) { fails.push("擺動/秒"); }
            try { sel.property("ADBE Text Character Correlation").setValue(0); } catch (e2) { fails.push("關聯性"); }
        } catch (e) { fails.push(name + " 擺動選取器"); }
    }
    function num(v) { return String(Math.round(v * 1000) / 1000); }
    // 每個字依序延遲：t = 這個字自己的時間，k = 0~1 進度
    function staggerHead(d, dur) {
        return "d = " + num(d) + ";\nt = time - inPoint - (textIndex - 1) * d;\nk = clamp(t / " + num(dur) + ", 0, 1);\n";
    }
    var CURVE_BACK = "s = 1.70158; x = k - 1;\ne = 1 + (s + 1) * x * x * x + s * x * x;   // easeOutBack\n(1 - e) * 100";
    var CURVE_OUT = "Math.pow(1 - k, 3) * 100   // easeOutCubic";

    function makeShapeGroup(layer) {
        var grp = layer.property("ADBE Root Vectors Group").addProperty("ADBE Vector Group");
        return grp.propertyIndex;
    }
    function vectors(layer, gi) {
        return layer.property("ADBE Root Vectors Group").property(gi).property("ADBE Vectors Group");
    }

    var RECIPES = {
        "jt-one": { text: true, run: function (L, p, comp, f) {
            var i = addAnimator(L, "一字一字登場", { "ADBE Text Position 3D": [0, -p.h, 0], "ADBE Text Opacity": 0,
                                                    "ADBE Text Rotation": p.rot }, f);
            addExprSelector(L, i, "一字一字登場", staggerHead(p.d, 0.45) + CURVE_BACK, f);
        } },
        "jt-scale": { text: true, run: function (L, p, comp, f) {
            var big = p.mode >= 1;
            var props = big ? { "ADBE Text Scale 3D": [320, 320, 100], "ADBE Text Opacity": 0 }
                            : { "ADBE Text Scale 3D": [0, 0, 100] };
            var i = addAnimator(L, "放大登場", props, f);
            addExprSelector(L, i, "放大登場", "seedRandom(textIndex + " + num(p.seed) + ", true);\n" +
                "t = time - inPoint - random(0, " + num(p.spread) + ");\nk = clamp(t / 0.4, 0, 1);\n" +
                (big ? CURVE_OUT : CURVE_BACK), f);
        } },
        "jt-stretch": { text: true, run: function (L, p, comp, f) {
            var s = p.s * 100;
            var i = addAnimator(L, "拉長登場", { "ADBE Text Scale 3D": p.mode >= 1 ? [100, s, 100] : [s, 100, 100] }, f);
            addExprSelector(L, i, "拉長登場", staggerHead(p.d, 0.5) + CURVE_OUT, f);
        } },
        "jt-blink": { text: true, run: function (L, p, comp, f) {
            var i = addAnimator(L, "閃爍登場", { "ADBE Text Opacity": 0 }, f);
            addExprSelector(L, i, "閃爍登場",
                "seedRandom(textIndex + " + num(p.seed) + ", true);\nstart = random(0, 1.2);\n" +
                "t = time - inPoint - start;\nif (t < 0) 100;\nelse if (t > " + num(p.dur) + ") 0;\nelse {\n" +
                "  seedRandom(Math.floor(time * 20) + textIndex * 100 + " + num(p.seed) + ", true);\n" +
                "  (random() < 0.5) ? 100 : 0;\n}", f);
            var r = applyToLayer(L, [{ match: "ADBE Glo2", tag: "Neon Glow", fixed: { 2: 50, 3: 25, 4: 1.5 } }], {}, true, comp.time);
            for (var k = 0; k < r.failed.length; k++) f.push(r.failed[k]);
        } },
        "jt-boing": { text: true, run: function (L, p, comp, f) {
            var head = "d = " + num(p.d) + ";\nt = time - inPoint - (textIndex - 1) * d;\n";
            var a = addAnimator(L, "Q 彈登場 · 縮放", { "ADBE Text Scale 3D": [0, 0, 0] }, f);
            addExprSelector(L, a, "Q 彈登場", head +
                "if (t < 0) [100, 100, 100];\nelse {\n  g = Math.min(t / 0.12, 1);\n" +
                "  w = " + num(p.k * 0.45) + " * Math.sin(t * 16) * Math.exp(-t * 5);\n" +
                "  [100 * (1 - g * (1 - w)), 100 * (1 - g * (1 + w)), 100 * (1 - g)];\n}", f);
            var b = addAnimator(L, "Q 彈登場 · 位置", { "ADBE Text Position 3D": [0, p.h, 0], "ADBE Text Opacity": 0 }, f);
            addExprSelector(L, b, "Q 彈登場", head + "(t < 0) ? 100 : Math.pow(1 - clamp(t / 0.25, 0, 1), 3) * 100", f);
        } },
        "jt-tilt": { text: true, run: function (L, p, comp, f) {
            try { L.threeDPerChar = true; } catch (e) { f.push("逐字 3D"); }
            var i = addAnimator(L, "3D 傾斜登場", { "ADBE Text Rotation X": p.a, "ADBE Text Rotation Y": -Math.round(p.a * 0.7),
                "ADBE Text Rotation": Math.round(p.a * 0.4), "ADBE Text Opacity": 0 }, f);
            addExprSelector(L, i, "3D 傾斜登場", staggerHead(p.d, 0.6) + CURVE_OUT, f);
        } },
        "jt-shake": { text: true, run: function (L, p, comp, f) {
            var amp = Math.round(p.a * 2.5);
            var i = addAnimator(L, "文字震動", { "ADBE Text Position 3D": [amp, amp, 0], "ADBE Text Rotation": Math.round(p.a * 0.7) }, f);
            addWigglySelector(L, i, "文字震動", p.f, f);
        } },
        "jt-circle": { text: true, run: function (L, p, comp, f) {
            var m = addMask(L, "環狀路徑", ellipseShape(0, 0, p.R), false);
            if (!m) { f.push("遮色片"); return; }
            m.maskMode = MaskMode.NONE;   // 只當路徑用，不要裁切文字
            var mi = m.propertyIndex;
            try {
                var po = L.property("ADBE Text Properties").property("ADBE Text Path Options");
                po.property("ADBE Text Path").setValue(mi);
                try { po.property("ADBE Text Reverse Path").setValue(1); } catch (e1) { f.push("反轉路徑"); }
                try { po.property("ADBE Text Perpendicular To Path").setValue(1); } catch (e2) {}
                po.property("ADBE Text First Margin").expression = EXPR_MARK + "環狀排列文字\ntime * " + num(p.s);
            } catch (e) { f.push("路徑選項"); }
            var i = addAnimator(L, "環狀排列文字", { "ADBE Text Opacity": 0 }, f);
            addExprSelector(L, i, "環狀排列文字", "p = linear(time - inPoint, 0, 1.2, 0, 1);\n((textIndex - 1) / textTotal < p) ? 0 : 100", f);
        } },
        "jt-bgbar": { text: true, run: function (L, p, comp, f) {
            var bar = comp.layers.addShape();
            bar.name = PREFIX + "背景色條";
            bar.label = 9;
            bar.moveAfter(L);
            bar.inPoint = L.inPoint; bar.outPoint = L.outPoint;
            try {
                var gi = makeShapeGroup(bar);
                vectors(bar, gi).addProperty("ADBE Vector Shape - Group").property("ADBE Vector Shape").expression =
                    EXPR_MARK + "背景色條\nL = thisComp.layer(" + exprString(L.name) + ");\n" +
                    "r = L.sourceRectAtTime(time, false);\npad = " + Math.round(p.h * 0.4) + ";\n" +
                    "a = L.toComp([r.left - pad, r.top + r.height / 2]);\n" +
                    "b = L.toComp([r.left + r.width + pad, r.top + r.height / 2]);\n" +
                    "createPath([fromComp(a), fromComp(b)], [], [], false)";
                var st = vectors(bar, gi).addProperty("ADBE Vector Graphic - Stroke");
                st.property("ADBE Vector Stroke Color").setValue(p.color);
                st.property("ADBE Vector Stroke Width").setValue(p.h);
                try { st.property("ADBE Vector Stroke Line Cap").setValue(2); } catch (e1) {}
                var tr = vectors(bar, gi).addProperty("ADBE Vector Filter - Trim");
                tr.property("ADBE Vector Trim End").expression = EXPR_MARK + "背景色條\nease(time - inPoint, 0, " + num(p.d) + ", 0, 100)";
            } catch (e) { f.push("色條：" + e.toString()); }
            var i = addAnimator(L, "背景色條字", { "ADBE Text Position 3D": [0, Math.round(p.h * 0.8), 0], "ADBE Text Opacity": 0 }, f);
            addExprSelector(L, i, "背景色條字", "t = time - inPoint - " + num(p.d * 0.6) + ";\nk = clamp(t / 0.4, 0, 1);\n" + CURVE_OUT, f);
        } },
        "tx-glass": { text: true, run: function (L, p, comp, f) {
            // 由上到下：原文字（只留高光）→ 文字複本（遮罩）→ 調整圖層（模糊背景）
            var matte = L.duplicate();
            matte.name = PREFIX + "玻璃遮罩";
            matte.moveAfter(L);
            var adj = comp.layers.addSolid([1, 1, 1], PREFIX + "玻璃", comp.width, comp.height, comp.pixelAspect, comp.duration);
            adj.adjustmentLayer = true;
            adj.label = 9;
            adj.moveAfter(matte);
            try { adj.setTrackMatte(matte, TrackMatteType.ALPHA); }
            catch (e1) { try { adj.trackMatteType = TrackMatteType.ALPHA; } catch (e2) { f.push("軌道遮罩"); } }
            var r1 = applyToLayer(adj, [{ match: "ADBE Gaussian Blur 2", tag: "Glass Blur", fixed: { 3: 1 }, params: { b: 1 } }], { b: p.b * 3 }, true, comp.time);
            var r2 = applyToLayer(L, [{ match: "ADBE Bevel Alpha", tag: "Glass Edge", fixed: { 1: 3, 4: 1 } }], {}, true, comp.time);
            var all = r1.failed.concat(r2.failed);
            for (var k = 0; k < all.length; k++) f.push(all[k]);
            try { L.property("ADBE Transform Group").property("ADBE Opacity").setValue(p.op); } catch (e3) {}
        } },
        "goo-balls": { text: false, run: function (L, p, comp, f) {
            var sub = app.project.items.addComp(PREFIX + "黏黏球", comp.width, comp.height, comp.pixelAspect,
                                                comp.duration, comp.frameRate);
            var n = Math.round(p.n);
            for (var b = 0; b < n; b++) {
                var s = sub.layers.addShape();
                s.name = "Ball " + (b + 1);
                var gi = makeShapeGroup(s), r = Math.round(comp.height * (0.06 + 0.05 * ((b * 7) % 5) / 4));
                vectors(s, gi).addProperty("ADBE Vector Shape - Ellipse").property("ADBE Vector Ellipse Size").setValue([r * 2, r * 2]);
                vectors(s, gi).addProperty("ADBE Vector Graphic - Fill").property("ADBE Vector Fill Color").setValue(p.color);
                s.property("ADBE Transform Group").property("ADBE Position").expression = EXPR_MARK + "黏黏球\n" +
                    "seedRandom(index, true);\nr = random(0.12, 0.25) * thisComp.height;\n" +
                    "s = random(0.6, 1.4) * " + num(p.sp) + ";\na = time * s + index;\n" +
                    "c = [thisComp.width / 2, thisComp.height / 2];\n" +
                    "[c[0] + Math.cos(a) * r * 1.4, c[1] + Math.sin(a * 1.3) * r * 0.75]";
            }
            var core = sub.layers.addShape();
            core.name = "Core";
            var cg = makeShapeGroup(core), cr = Math.round(comp.height * 0.12);
            vectors(core, cg).addProperty("ADBE Vector Shape - Ellipse").property("ADBE Vector Ellipse Size").setValue([cr * 2, cr * 2]);
            vectors(core, cg).addProperty("ADBE Vector Graphic - Fill").property("ADBE Vector Fill Color").setValue(p.color);
            var lay = comp.layers.add(sub);
            lay.label = 9;
            var r2 = applyToLayer(lay, PRESETS.goo, { blur: p.blur, choke: p.choke }, true, comp.time);
            for (var k = 0; k < r2.failed.length; k++) f.push(r2.failed[k]);
            selectOnly(comp, lay);
        } },
        "bars": { text: false, run: function (L, p, comp, f) {
            var ratio = [2.39, 2.0, 1.85][p.ratio] || 2.39;
            var H = comp.height, W = comp.width, keep = W / ratio;
            if (keep >= H) { f.push("這個合成本來就比 " + ratio + ":1 還寬，不需要黑邊"); return; }
            var s = comp.layers.addSolid([0, 0, 0], PREFIX + ratio + ":1 黑邊", W, H, comp.pixelAspect, comp.duration);
            s.label = 9;
            var top = (H - keep) / 2;
            addMask(s, "寬銀幕", rectShape(-10, top, W + 10, top + keep), true);
            selectOnly(comp, s);
        } },

        /* ---- 1.5.0：付費外掛的免費替代 ---- */
        // Plexus → 一個形狀圖層：點用 noise() 漂移，每兩點之間一條線，距離越遠越淡
        "pl-plexus": { text: false, run: function (L, p, comp, f) {
            var n = Math.max(3, Math.min(14, Math.round(p.n)));
            var s = comp.layers.addShape();
            s.name = PREFIX + "Plexus 連線";
            s.label = 9;
            try { s.property("ADBE Transform Group").property("ADBE Position").setValue([0, 0]); } catch (e0) {}
            var sname = PREFIX + "連線距離";
            ensureSlider(s, sname, p.d, comp.time);
            var FN = "function P(i) {\n  seedRandom(i, true);\n" +
                "  var x = random(0.06, 0.94) * thisComp.width, y = random(0.08, 0.92) * thisComp.height, s = random(1000);\n" +
                "  var a = thisComp.width * 0.12;\n" +
                "  return [x + noise([s, time * " + num(p.sp) + "]) * a, y + noise([s + 77, time * " + num(p.sp) + "]) * a];\n}\n";
            var i, j, gi;
            try {
                for (i = 1; i <= n; i++) {
                    for (j = i + 1; j <= n; j++) {
                        gi = makeShapeGroup(s);
                        s.property("ADBE Root Vectors Group").property(gi).name = "Line " + i + "-" + j;
                        vectors(s, gi).addProperty("ADBE Vector Shape - Group").property("ADBE Vector Shape").expression =
                            EXPR_MARK + "Plexus\n" + FN + "createPath([P(" + i + "), P(" + j + ")], [], [], false)";
                        var st = vectors(s, gi).addProperty("ADBE Vector Graphic - Stroke");
                        st.property("ADBE Vector Stroke Color").setValue(p.color);
                        st.property("ADBE Vector Stroke Width").setValue(1.5);
                        st.property("ADBE Vector Stroke Opacity").expression = EXPR_MARK + "Plexus\n" + FN +
                            "d = length(P(" + i + "), P(" + j + "));\nmd = effect(" + exprString(sname) + ")(1);\nlinear(d, 0, md, 100, 0)";
                    }
                }
                for (i = 1; i <= n; i++) {
                    gi = makeShapeGroup(s);
                    s.property("ADBE Root Vectors Group").property(gi).name = "Point " + i;
                    var el = vectors(s, gi).addProperty("ADBE Vector Shape - Ellipse");
                    el.property("ADBE Vector Ellipse Size").setValue([p.dot, p.dot]);
                    el.property("ADBE Vector Ellipse Position").expression = EXPR_MARK + "Plexus\n" + FN + "P(" + i + ")";
                    vectors(s, gi).addProperty("ADBE Vector Graphic - Fill").property("ADBE Vector Fill Color").setValue(p.color);
                }
            } catch (e) { f.push("形狀：" + e.toString()); }
            var r = applyToLayer(s, [{ match: "ADBE Glo2", tag: "Plexus Glow", fixed: { 2: 40, 3: 12, 4: 0.8 } }], {}, true, comp.time);
            for (var k = 0; k < r.failed.length; k++) f.push(r.failed[k]);
            selectOnly(comp, s);
        } },
        // Element 3D → 改用內建 3D 算圖器把文字擠出厚度，加兩盞燈，Y 軸來回轉
        "pl-3dtext": { text: true, run: function (L, p, comp, f) {
            var want = ["ADBE Calder", "ADBE Ernst"], set = false;
            try {
                var have = comp.renderers;
                for (var w = 0; w < want.length && !set; w++) {
                    for (var h = 0; h < have.length; h++) if (have[h] === want[w]) { comp.renderer = want[w]; set = true; break; }
                }
            } catch (e1) {}
            if (!set) f.push("3D 算圖器（請到 合成設定 › 3D 算圖器 手動改成「進階 3D」或「Cinema 4D」）");
            try { L.threeDLayer = true; } catch (e2) { f.push("3D 圖層"); }
            try { L.property("ADBE Extrsn Options Group").property("ADBE Extrsn Depth").setValue(p.depth); }
            catch (e3) { f.push("擠出深度"); }
            try {
                L.property("ADBE Transform Group").property("ADBE Rotate Y").expression =
                    EXPR_MARK + "3D 擠出文字\nMath.sin(time * " + num(p.sp) + ") * " + num(p.ang);
            } catch (e4) { f.push("Y 旋轉"); }
            var hasLight = false;
            try { hasLight = !!comp.layer(PREFIX + "主光"); } catch (e6) {}
            if (!hasLight) {
                try {
                    var key = comp.layers.addLight(PREFIX + "主光", [comp.width * 0.3, comp.height * 0.2]);
                    key.lightType = LightType.POINT;
                    key.property("ADBE Transform Group").property("ADBE Position").setValue([comp.width * 0.2, comp.height * 0.1, -600]);
                    var amb = comp.layers.addLight(PREFIX + "環境光", [comp.width / 2, comp.height / 2]);
                    amb.lightType = LightType.AMBIENT;
                    amb.property("ADBE Light Options Group").property("ADBE Light Intensity").setValue(40);
                } catch (e5) { f.push("燈光"); }
            }
        } },
        // Trapcode Mir → 合成 80 年代網格地景：格線特效 + 擾亂置換做起伏，平放成 3D 地板往前流動
        "pl-synth": { text: false, run: function (L, p, comp, f) {
            var W = comp.width * 4, H = comp.height * 4;
            var s = comp.layers.addSolid([0, 0, 0], PREFIX + "網格地景", W, H, comp.pixelAspect, comp.duration);
            s.label = 9;
            try {
                s.threeDLayer = true;
                var tg = s.property("ADBE Transform Group");
                tg.property("ADBE Position").setValue([comp.width / 2, comp.height * 0.62, comp.height * 1.2]);
                tg.property("ADBE Rotate X").setValue(80);
            } catch (e1) { f.push("3D 擺放"); }
            var cell = Math.round(p.cell);
            var r = applyToLayer(s, [
                { match: "ADBE Grid", tag: "Synth Grid", fixed: { 2: 2, 4: cell, 6: 3, 9: p.color } ,
                  expr: { 1: "[value[0], value[1] + (time * " + num(p.sp) + ") % " + cell + "]" } },
                { match: "ADBE Turbulent Displace", tag: "Synth Hills", fixed: { 3: 300 }, params: { hill: 2 } },
                { match: "ADBE Glo2", tag: "Synth Glow", fixed: { 2: 30, 3: 25, 4: 1.2 } }
            ], { hill: p.hill }, true, comp.time);
            for (var k = 0; k < r.failed.length; k++) f.push(r.failed[k]);
            selectOnly(comp, s);
        } },
        // Newton → 選取的圖層從上方掉下來、在原位彈跳停住（重力 + 彈性表達式）
        "pl-drop": { text: false, run: function (L, p, comp, f) {
            var sel = comp.selectedLayers;
            if (!sel.length) { f.push("請先選取要掉落的圖層"); return; }
            var code = EXPR_MARK + "重力掉落\n" +
                "g = " + num(p.g) + "; e = " + num(p.b) + "; h = " + num(p.h) + ";\n" +
                "seedRandom(index, true);\nt = time - inPoint - random(0, " + num(p.spread) + ");\n" +
                "y = h;\nif (t >= 0) {\n  v = Math.sqrt(2 * g * h); tf = v / g;\n" +
                "  if (t < tf) y = h - 0.5 * g * t * t;\n  else {\n    t -= tf; v *= e; y = 0;\n" +
                "    while (v > 20) {\n      tb = 2 * v / g;\n      if (t < tb) { y = v * t - 0.5 * g * t * t; break; }\n" +
                "      t -= tb; v *= e;\n    }\n  }\n}\nvalue - [0, y]";
            var n = 0;
            for (var i = 0; i < sel.length; i++) {
                try {
                    var pos = sel[i].property("ADBE Transform Group").property("ADBE Position");
                    if (pos.dimensionsSeparated) { f.push(sel[i].name + "（位置已分離維度）"); continue; }
                    pos.expression = code;
                    n++;
                } catch (e) { f.push(sel[i].name); }
            }
            if (!n) f.push("沒有圖層可以套用");
        } },
        // Trapcode Tao → 形狀圖層畫一條流動的正弦曲線，用中繼器複製、旋轉成扭轉的緞帶
        "pl-ribbon": { text: false, run: function (L, p, comp, f) {
            var s = comp.layers.addShape();
            s.name = PREFIX + "流動緞帶";
            s.label = 9;
            try { s.property("ADBE Transform Group").property("ADBE Position").setValue([0, 0]); } catch (e0) {}
            try {
                var gi = makeShapeGroup(s);
                vectors(s, gi).addProperty("ADBE Vector Shape - Group").property("ADBE Vector Shape").expression =
                    EXPR_MARK + "流動緞帶\nn = 48; pts = [];\nfor (i = 0; i <= n; i++) {\n  u = i / n;\n" +
                    "  x = -0.05 * thisComp.width + u * thisComp.width * 1.1;\n" +
                    "  y = thisComp.height / 2 + Math.sin(u * Math.PI * 2 * " + num(p.w) + " + time * " + num(p.sp) + ") * thisComp.height * 0.18\n" +
                    "      + noise([u * 2, time * 0.3]) * thisComp.height * 0.12;\n  pts.push([x, y]);\n}\ncreatePath(pts, [], [], false)";
                var st = vectors(s, gi).addProperty("ADBE Vector Graphic - Stroke");
                st.property("ADBE Vector Stroke Color").setValue(p.color);
                st.property("ADBE Vector Stroke Width").setValue(2);
                var rp = s.property("ADBE Root Vectors Group").addProperty("ADBE Vector Filter - Repeater");
                rp.property("ADBE Vector Repeater Copies").setValue(Math.round(p.n));
                rp.property("ADBE Vector Repeater Offset").expression = EXPR_MARK + "流動緞帶\nMath.sin(time * 0.7) * 2";
                var rt = rp.property("ADBE Vector Repeater Transform");
                rt.property("ADBE Vector Repeater Anchor").setValue([comp.width / 2, comp.height / 2]);
                rt.property("ADBE Vector Repeater Position").setValue([0, 0]);
                rt.property("ADBE Vector Repeater Rotation").setValue(p.tw);
                rt.property("ADBE Vector Repeater Opacity 1").setValue(15);
                rt.property("ADBE Vector Repeater Opacity 2").setValue(100);
            } catch (e) { f.push("緞帶：" + e.toString()); }
            var r = applyToLayer(s, [{ match: "ADBE Glo2", tag: "Ribbon Glow", fixed: { 2: 40, 3: 20, 4: 0.8 } }], {}, true, comp.time);
            for (var k = 0; k < r.failed.length; k++) f.push(r.failed[k]);
            selectOnly(comp, s);
        } },
        // Flow / Ease and Wizz → 對時間軸上選取的屬性寫入緩動曲線表達式（每兩個關鍵影格之間）
        "pl-ease": { text: false, run: function (L, p, comp, f) {
            var curves = [
                "s = 1.70158 * " + num(p.amt) + "; x = t - 1;\ne = 1 + (s + 1) * x * x * x + s * x * x;",
                "e = (t == 0) ? 0 : Math.pow(2, -10 * t) * Math.sin((t * 10 - 0.75) * (2 * Math.PI / 3) * " + num(p.amt) + ") + 1;",
                "e = (t == 1) ? 1 : 1 - Math.pow(2, -10 * t);",
                "n1 = 7.5625; d1 = 2.75; x = t;\nif (x < 1 / d1) e = n1 * x * x;\n" +
                "else if (x < 2 / d1) { x -= 1.5 / d1; e = n1 * x * x + 0.75; }\n" +
                "else if (x < 2.5 / d1) { x -= 2.25 / d1; e = n1 * x * x + 0.9375; }\n" +
                "else { x -= 2.625 / d1; e = n1 * x * x + 0.984375; }"
            ];
            var names = ["Back 回彈", "Elastic 彈簧", "Expo 急停", "Bounce 落地彈跳"];
            var c = Math.max(0, Math.min(3, Math.round(p.curve)));
            var code = EXPR_MARK + "緩動 " + names[c] + "\n" +
                "n = 0;\nif (numKeys > 1) { n = nearestKey(time).index; if (key(n).time > time) n--; }\n" +
                "if (n > 0 && n < numKeys) {\n  k1 = key(n); k2 = key(n + 1);\n" +
                "  t = (time - k1.time) / (k2.time - k1.time);\n" + curves[c] + "\n" +
                "  add(k1.value, mul(sub(k2.value, k1.value), e));\n} else value;";
            var props = comp.selectedProperties, n = 0;
            for (var i = 0; i < props.length; i++) {
                var pr = props[i];
                try {
                    if (pr.propertyType !== PropertyType.PROPERTY || pr.numKeys < 2 || !pr.canSetExpression) continue;
                    if (pr.propertyValueType === PropertyValueType.SHAPE || pr.propertyValueType === PropertyValueType.TEXT_DOCUMENT) continue;
                    pr.expression = code;
                    n++;
                } catch (e) {}
            }
            if (!n) f.push("請先在時間軸選取有 2 個以上關鍵影格的屬性（例如按 P 展開位置後點一下「位置」）");
        } }
    };

    // 刪掉 FX Lab 加的文字動畫器與遮色片
    function removeNamed(L) {
        var n = 0, j;
        try {
            if (L instanceof TextLayer) {
                var anims = textAnimators(L);
                for (j = anims.numProperties; j >= 1; j--) {
                    if (anims.property(j).name.indexOf(PREFIX) === 0) { anims.property(j).remove(); n++; }
                }
            }
            var masks = L.property("ADBE Mask Parade");
            for (j = masks.numProperties; j >= 1; j--) {
                if (masks.property(j).name.indexOf(PREFIX) === 0) { masks.property(j).remove(); n++; }
            }
        } catch (e) {}
        return n;
    }

    function presetDefs(id) {
        var p = PRESETS[id];
        if (!p) return null;
        return { effects: p.effects || p, layer: p.layer || "", post: p.post || null };
    }

    return {
        ping: function () {
            return ok(app.version);
        },

        apply: function (presetId, params, useAdjustment, label) {
            var pd = presetDefs(presetId);
            if (!pd) return err("未知的預設：" + presetId);
            var defs = pd.effects;
            var comp = activeComp();
            if (!comp) return err("請先開啟一個合成 (Composition)");

            return undoWrap("FX Lab: " + label, function () {
                var targets;
                if (pd.layer === "solid") {
                    targets = [makeSolidLayer(comp, label)];
                } else if (useAdjustment || pd.layer === "adjust") {
                    targets = [makeAdjustmentLayer(comp, label)];
                } else {
                    targets = effectLayers(comp);
                    if (!targets.length) return err("請先選取至少一個圖層，或勾選「建立調整圖層」");
                }
                var failed = [];
                for (var i = 0; i < targets.length; i++) {
                    var r = applyToLayer(targets[i], defs, params, true, comp.time);
                    failed = failed.concat(r.failed);
                    if (pd.post) {
                        try { pd.post(targets[i], params, comp); } catch (pe) { failed.push(pe.toString()); }
                    }
                }
                var msg = "已套用到 " + targets.length + " 個圖層";
                if (failed.length) msg += "（部分參數未設定：" + failed.join(", ") + "）";
                return ok(msg);
            });
        },

        // 即時更新：只改選取圖層上已存在的 FX Lab 特效，不新增
        update: function (presetId, params) {
            var pd = presetDefs(presetId);
            var comp = activeComp();
            if (!pd || !comp) return ok("skip");
            var defs = pd.effects;
            var layers = effectLayers(comp), n = 0;
            app.beginUndoGroup("FX Lab: 調整參數");
            try {
                for (var i = 0; i < layers.length; i++) {
                    n += applyToLayer(layers[i], defs, params, false, comp.time).touched;
                }
            } finally {
                app.endUndoGroup();
            }
            return ok(n ? "已更新" : "skip");
        },

        // 列出 AE 目前載入的所有特效（含第三方外掛）。每次呼叫都即時讀取，新裝的外掛重開 AE 後就會出現
        listEffects: function () {
            var list = [], fx = app.effects;
            for (var i = 0; i < fx.length; i++) {
                if (fx[i].category === "") continue; // 沒有分類的是 AE 內部用的隱藏特效
                list.push([fx[i].displayName, fx[i].category, fx[i].matchName]);
            }
            return ok(toJSON(list));
        },

        /*
         * 攝影機運鏡：建立（或沿用）一組「控制 Null ＋ 攝影機」，攝影機的父層是 Null。
         * spec: { name, params:[{key,label,value,literal}], exprs:{ "ctrl.rotY": code, ... }, dof, marker, make3D }
         * 參數變成控制 Null 上的滑桿；同一個屬性的舊運鏡會被取代，不同屬性的運鏡會疊加。
         */
        makeCamera: function (spec) {
            var comp = activeComp();
            if (!comp) return err("請先開啟一個合成 (Composition)");
            return undoWrap("FX Lab: " + spec.name, function () {
                var rig = getRig(comp), i, made3D = 0;
                if (spec.make3D) {
                    var sel = comp.selectedLayers;
                    for (i = 0; i < sel.length; i++) {
                        var L = sel[i];
                        if (L.index === rig.ctrl.index || L.index === rig.cam.index || !isAV(L) || L.threeDLayer) continue;
                        try { L.threeDLayer = true; made3D++; } catch (e) {}
                    }
                }
                var ctrlRef = "thisComp.layer(" + exprString(rig.ctrl.name) + ")", vals = {};
                for (i = 0; i < spec.params.length; i++) {
                    var prm = spec.params[i];
                    if (prm.literal !== undefined) { vals[prm.key] = prm.literal; continue; }
                    var sname = PREFIX + spec.name + " \u00B7 " + prm.label;
                    ensureSlider(rig.ctrl, sname, prm.value, comp.time);
                    vals[prm.key] = ctrlRef + ".effect(" + exprString(sname) + ")(1)";
                }
                var errors = [];
                for (var key in spec.exprs) {
                    if (!spec.exprs.hasOwnProperty(key)) continue;
                    var code = spec.exprs[key].replace(/\{\{(\w+)\}\}/g, function (m, k) {
                        return vals.hasOwnProperty(k) ? vals[k] : m;
                    });
                    var prop = rigProp(rig, key);
                    if (!prop) { errors.push(key); continue; }
                    prop.expression = EXPR_MARK + spec.name + "\n" + code;
                    try { if (prop.expressionError) errors.push(prop.expressionError); } catch (x) {}
                }
                if (spec.dof) {
                    try { rig.cam.property("ADBE Camera Options Group").property("ADBE Camera Depth of Field").setValue(1); } catch (e) {}
                }
                if (spec.marker) {
                    try { rig.ctrl.property("ADBE Marker").setValueAtTime(comp.time, new MarkerValue(spec.name)); } catch (e) {}
                }
                var active = cleanupRig(rig);
                var has3D = false;
                for (i = 1; i <= comp.numLayers; i++) {
                    var cl = comp.layer(i);
                    if (i !== rig.ctrl.index && i !== rig.cam.index && cl.threeDLayer) { has3D = true; break; }
                }
                if (errors.length) return err("運鏡表達式有錯誤：" + errors[0]);
                var msg = "已套用「" + spec.name + "」。目前運鏡：" + active.join(" + ");
                if (made3D) msg += "（已把 " + made3D + " 個圖層設成 3D）";
                if (!has3D) msg += "。注意：合成裡還沒有 3D 圖層，畫面不會動，請把要入鏡的圖層設成 3D";
                return ok(msg);
            });
        },

        updateCamera: function (name, params) {
            var comp = activeComp();
            if (!comp) return ok("skip");
            var ctrl = layerByName(comp, CAM_CTRL);
            if (!ctrl) return ok("skip");
            app.beginUndoGroup("FX Lab: 調整運鏡");
            try {
                for (var i = 0; i < params.length; i++) {
                    var fx = findEffect(ctrl, PREFIX + name + " \u00B7 " + params[i].label);
                    if (fx) setProp(fx, 1, params[i].value, comp.time);
                }
            } finally {
                app.endUndoGroup();
            }
            return ok("已更新");
        },

        removeCamera: function () {
            var comp = activeComp();
            if (!comp) return err("請先開啟一個合成");
            var cam = layerByName(comp, CAM_NAME), ctrl = layerByName(comp, CAM_CTRL);
            if (!cam && !ctrl) return err("這個合成裡沒有 FX Lab 的運鏡");
            app.beginUndoGroup("FX Lab: 移除運鏡");
            try {
                if (cam) cam.remove();
                if (ctrl) ctrl.remove();
            } finally {
                app.endUndoGroup();
            }
            return ok("已移除 FX Lab 的攝影機和控制 Null");
        },

        // 掃描這個 AE 的外掛資料夾，找出不在特效清單裡的工具型外掛（例如 FX Console、Animation Composer）
        scanPlugins: function () {
            var out = [], seen = {}, roots = [];
            function add(n) {
                n = File.decode(n).replace(/\.(aex|plugin)$/i, "").toLowerCase();
                if (!seen[n]) { seen[n] = true; out.push(n); }
            }
            function walk(f, depth) {
                if (depth > 5 || !f || !f.exists) return;
                var items = f.getFiles();
                if (!items) return;
                for (var i = 0; i < items.length; i++) {
                    var it = items[i];
                    if (it instanceof Folder) {
                        if (/\.plugin$/i.test(it.name)) add(it.name);
                        else walk(it, depth + 1);
                    } else if (/\.aex$/i.test(it.name)) {
                        add(it.name);
                    }
                }
            }
            try { roots.push(new Folder(Folder.appPackage.fsName + "/Plug-ins")); } catch (e) {}
            try { roots.push(new Folder(Folder.appPackage.parent.parent.fsName + "/Common/Plug-ins/7.0/MediaCore")); } catch (e) {}
            for (var r = 0; r < roots.length; r++) {
                try { walk(roots[r], 0); } catch (e) {}
            }
            return ok(toJSON(out));
        },

        // 直接加一個特效（就像從「效果」選單加）
        applyEffect: function (matchName, displayName, useAdjustment) {
            var comp = activeComp();
            if (!comp) return err("請先開啟一個合成 (Composition)");
            return undoWrap("FX Lab: " + displayName, function () {
                var targets = useAdjustment ? [makeAdjustmentLayer(comp, displayName)] : effectLayers(comp);
                if (!targets.length) return err("請先選取至少一個圖層，或勾選「建立調整圖層」");
                for (var i = 0; i < targets.length; i++) {
                    var parade = targets[i].property("ADBE Effect Parade");
                    if (!parade.canAddProperty(matchName)) return err("這個圖層不能加入「" + displayName + "」");
                    parade.addProperty(matchName);
                }
                return ok("已加入「" + displayName + "」到 " + targets.length + " 個圖層");
            });
        },

        // 把選取圖層上的所有特效（含外掛）和目前參數記錄下來，交給面板存成預設
        capture: function () {
            var comp = activeComp();
            if (!comp) return err("請先開啟一個合成");
            var layers = effectLayers(comp);
            if (!layers.length) return err("請先選取一個有特效的圖層");
            var parade = layers[0].property("ADBE Effect Parade"), effects = [];
            for (var i = 1; i <= parade.numProperties; i++) {
                var fx = parade.property(i), name = fx.name, values = [];
                if (name.indexOf(PREFIX) === 0) name = name.substring(PREFIX.length);
                collect(fx, [], values, comp.time);
                effects.push({ match: fx.matchName, name: name, values: values });
            }
            if (!effects.length) return err("選取的圖層上沒有任何特效");
            return ok(toJSON(effects));
        },

        // 套用面板存下來的預設
        applyCustom: function (effects, useAdjustment, label) {
            var comp = activeComp();
            if (!comp) return err("請先開啟一個合成 (Composition)");
            return undoWrap("FX Lab: " + label, function () {
                var targets = useAdjustment ? [makeAdjustmentLayer(comp, label)] : effectLayers(comp);
                if (!targets.length) return err("請先選取至少一個圖層，或勾選「建立調整圖層」");
                var missing = [], failed = 0;
                for (var t = 0; t < targets.length; t++) {
                    var parade = targets[t].property("ADBE Effect Parade");
                    for (var e = 0; e < effects.length; e++) {
                        var def = effects[e];
                        if (!parade.canAddProperty(def.match)) {
                            if (t === 0) missing.push(def.name);
                            continue;
                        }
                        var idx = parade.addProperty(def.match).propertyIndex;
                        try { parade.property(idx).name = PREFIX + def.name; } catch (x) {}
                        for (var v = 0; v < def.values.length; v++) {
                            try {
                                var p = parade.property(idx), path = def.values[v][0];
                                for (var k = 0; k < path.length; k++) p = p.property(path[k]);
                                if (p.numKeys > 0) p.setValueAtTime(comp.time, def.values[v][1]);
                                else p.setValue(def.values[v][1]);
                            } catch (x) { failed++; }
                        }
                    }
                }
                var msg = "已套用「" + label + "」到 " + targets.length + " 個圖層";
                if (missing.length) msg += "（找不到外掛：" + missing.join(", ") + "）";
                return ok(msg);
            });
        },

        /*
         * 套用表達式。spec 由面板傳來：
         * { name, short, target, targetLabel, code, sliders, needsKeys,
         *   params: [{ key, label, value, literal }] }
         * code 裡的 {{key}} 會換成滑桿參照 effect("…")(1)，或直接換成數字
         */
        applyExpr: function (spec) {
            var comp = activeComp();
            if (!comp) return err("請先開啟一個合成 (Composition)");
            var jobs = [], skipped = 0, i, j;

            if (spec.target === "selected") {
                var props = comp.selectedProperties;
                for (i = 0; i < props.length; i++) {
                    var sp = props[i];
                    if (sp.propertyType === PropertyType.PROPERTY && sp.canSetExpression) {
                        jobs.push({ layer: sp.propertyGroup(sp.propertyDepth), path: propPath(sp), label: sp.name });
                    }
                }
                if (!jobs.length) return err("請先在時間軸點選要套用的屬性（例如按 P 展開位置，再點一下「位置」）");
            } else {
                var getter = TARGETS[spec.target], layers = comp.selectedLayers;
                if (!layers.length) return err("請先選取至少一個圖層");
                for (i = 0; i < layers.length; i++) {
                    var tp = null;
                    try { tp = getter(layers[i]); } catch (e) {}
                    if (!tp || !tp.canSetExpression) { skipped++; continue; }
                    if (tp.dimensionsSeparated) return err("「" + layers[i].name + "」的位置已分離尺寸，請先取消「分離尺寸」");
                    jobs.push({ layer: layers[i], path: propPath(tp), label: spec.targetLabel });
                }
                if (!jobs.length) {
                    return err(spec.target === "sourceText" ? "請選取文字圖層" : "選取的圖層沒有「" + spec.targetLabel + "」屬性");
                }
            }

            return undoWrap("FX Lab: " + spec.name, function () {
                var errors = [], noKeys = 0;
                for (i = 0; i < jobs.length; i++) {
                    var job = jobs[i], vals = {};
                    for (j = 0; j < spec.params.length; j++) {
                        var prm = spec.params[j];
                        if (prm.literal !== undefined) {
                            vals[prm.key] = prm.literal;
                        } else {
                            var sname = PREFIX + spec["short"] + " \u00B7 " + prm.label + " [" + job.label + "]";
                            if (spec.sliders && ensureSlider(job.layer, sname, prm.value, comp.time)) {
                                vals[prm.key] = "effect(" + exprString(sname) + ")(1)";
                            } else {
                                vals[prm.key] = String(prm.value);
                            }
                        }
                    }
                    var code = spec.code.replace(/\{\{(\w+)\}\}/g, function (m, k) {
                        return vals.hasOwnProperty(k) ? vals[k] : m;
                    });
                    var prop = resolvePath(job.layer, job.path);
                    prop.expression = EXPR_MARK + spec.name + "\n" + code;
                    try { if (prop.expressionError) errors.push(job.layer.name + "：" + prop.expressionError); } catch (x) {}
                    if (spec.needsKeys && prop.numKeys < 1) noKeys++;
                }
                var msg = "已套用「" + spec.name + "」到 " + jobs.length + " 個屬性";
                if (skipped) msg += "（略過 " + skipped + " 個不適用的圖層）";
                if (noKeys) msg += "。這個表達式要搭配關鍵影格：請先在該屬性打至少兩個關鍵影格";
                if (errors.length) return err("表達式有錯誤：" + errors[0]);
                return ok(msg);
            });
        },

        // 即時更新：只改選取圖層上這個表達式的滑桿數值
        updateExpr: function (shortName, params) {
            var comp = activeComp();
            if (!comp) return ok("skip");
            var layers = effectLayers(comp), n = 0;
            app.beginUndoGroup("FX Lab: 調整表達式參數");
            try {
                for (var i = 0; i < layers.length; i++) {
                    var parade = layers[i].property("ADBE Effect Parade");
                    for (var e = 1; e <= parade.numProperties; e++) {
                        var fx = parade.property(e);
                        for (var j = 0; j < params.length; j++) {
                            var head = PREFIX + shortName + " \u00B7 " + params[j].label + " [";
                            if (fx.name.indexOf(head) === 0 && setProp(fx, 1, params[j].value, comp.time)) n++;
                        }
                    }
                }
            } finally {
                app.endUndoGroup();
            }
            return ok(n ? "已更新" : "skip");
        },

        // 「圖鑑」分頁：多步驟的做法（文字動畫器、遮色片、形狀圖層、示範合成）
        recipe: function (id, params, label) {
            var r = RECIPES[id];
            if (!r) return err("未知的做法：" + id);
            var comp = activeComp();
            if (!comp) return err("請先開啟一個合成 (Composition)");
            var layers = [null];
            if (r.text) {
                layers = textLayers(comp);
                if (!layers.length) return err("請先選取文字圖層");
            }
            var fails = [], bad = null;
            app.beginUndoGroup("FX Lab: " + label);
            try {
                for (var i = 0; i < layers.length; i++) r.run(layers[i], params, comp, fails);
            } catch (e) {
                bad = err(e.toString());
            } finally {
                app.endUndoGroup();
            }
            if (bad) return bad;
            var msg = r.text ? "已套用到 " + layers.length + " 個文字圖層" : "已建立「" + label + "」";
            if (fails.length) msg += "（部分項目未設定：" + fails.join(", ") + "）";
            return ok(msg);
        },

        removeAll: function () {
            var comp = activeComp();
            if (!comp) return err("請先開啟一個合成");
            var layers = effectLayers(comp);
            if (!layers.length) return err("請先選取圖層");
            var n = 0, nExpr = 0;
            app.beginUndoGroup("FX Lab: 移除特效");
            try {
                for (var i = 0; i < layers.length; i++) {
                    nExpr += clearExpressions(layers[i]);   // 先清表達式，免得滑桿刪掉後表達式報錯
                    n += removeNamed(layers[i]);
                    var parade = layers[i].property("ADBE Effect Parade");
                    for (var j = parade.numProperties; j >= 1; j--) {
                        if (parade.property(j).name.indexOf(PREFIX) === 0) {
                            parade.property(j).remove();
                            n++;
                        }
                    }
                }
            } finally {
                app.endUndoGroup();
            }
            return ok("已移除 " + n + " 個 FX Lab 特效／動畫器、" + nExpr + " 個表達式");
        }
    };
})();
// AE 2027 的 $.evalFile 會把變數留在呼叫它的函式裡，所以要明確放到全域
$.global.FXLab = FXLab;
$.global.FXLabBuild = "111";
