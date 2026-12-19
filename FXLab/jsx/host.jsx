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
        ]
    };

    function ok(msg) { return "ok|" + msg; }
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
            if (sel[i] instanceof AVLayer) out.push(sel[i]);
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

    function setProp(effect, index, value, time) {
        try {
            var p = effect.property(index);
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
                    for (var fi in def.fixed) setProp(fx, parseInt(fi, 10), def.fixed[fi], time);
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
                        var ep = fx.property(parseInt(ei, 10));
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
        return '"' + String(s).replace(/\\/g, "\\\\").replace(/"/g, '\\"') + '"';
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

    function presetDefs(id) {
        var p = PRESETS[id];
        if (!p) return null;
        return { effects: p.effects || p, layer: p.layer || "" };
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

            app.beginUndoGroup("FX Lab: " + label);
            try {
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
                }
                var msg = "已套用到 " + targets.length + " 個圖層";
                if (failed.length) msg += "（部分參數未設定：" + failed.join(", ") + "）";
                return ok(msg);
            } catch (e) {
                return err(e.toString());
            } finally {
                app.endUndoGroup();
            }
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
            app.beginUndoGroup("FX Lab: " + spec.name);
            try {
                var rig = getRig(comp), i, made3D = 0;
                if (spec.make3D) {
                    var sel = comp.selectedLayers;
                    for (i = 0; i < sel.length; i++) {
                        var L = sel[i];
                        if (L.index === rig.ctrl.index || L.index === rig.cam.index || !(L instanceof AVLayer) || L.threeDLayer) continue;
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
            } catch (e) {
                return err(e.toString());
            } finally {
                app.endUndoGroup();
            }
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
            app.beginUndoGroup("FX Lab: " + displayName);
            try {
                var targets = useAdjustment ? [makeAdjustmentLayer(comp, displayName)] : effectLayers(comp);
                if (!targets.length) return err("請先選取至少一個圖層，或勾選「建立調整圖層」");
                for (var i = 0; i < targets.length; i++) {
                    var parade = targets[i].property("ADBE Effect Parade");
                    if (!parade.canAddProperty(matchName)) return err("這個圖層不能加入「" + displayName + "」");
                    parade.addProperty(matchName);
                }
                return ok("已加入「" + displayName + "」到 " + targets.length + " 個圖層");
            } catch (e) {
                return err(e.toString());
            } finally {
                app.endUndoGroup();
            }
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
            app.beginUndoGroup("FX Lab: " + label);
            try {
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
            } catch (e) {
                return err(e.toString());
            } finally {
                app.endUndoGroup();
            }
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

            app.beginUndoGroup("FX Lab: " + spec.name);
            try {
                var errors = [], noKeys = 0;
                for (i = 0; i < jobs.length; i++) {
                    var job = jobs[i], vals = {};
                    for (j = 0; j < spec.params.length; j++) {
                        var prm = spec.params[j];
                        if (prm.literal !== undefined) {
                            vals[prm.key] = prm.literal;
                        } else {
                            var sname = PREFIX + spec.short + " \u00B7 " + prm.label + " [" + job.label + "]";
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
            } catch (e) {
                return err(e.toString());
            } finally {
                app.endUndoGroup();
            }
        },

        // 即時更新：只改選取圖層上這個表達式的滑桿數值
        updateExpr: function (short, params) {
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
                            var head = PREFIX + short + " \u00B7 " + params[j].label + " [";
                            if (fx.name.indexOf(head) === 0 && setProp(fx, 1, params[j].value, comp.time)) n++;
                        }
                    }
                }
            } finally {
                app.endUndoGroup();
            }
            return ok(n ? "已更新" : "skip");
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
            return ok("已移除 " + n + " 個 FX Lab 特效、" + nExpr + " 個表達式");
        }
    };
})();
