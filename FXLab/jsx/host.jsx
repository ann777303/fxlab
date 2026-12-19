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
                    if (!setProp(fx, def.params[key], params[key], time)) failed.push(def.tag + "." + key);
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
        return adj;
    }

    return {
        ping: function () {
            return ok(app.version);
        },

        apply: function (presetId, params, useAdjustment, label) {
            var defs = PRESETS[presetId];
            if (!defs) return err("未知的預設：" + presetId);
            var comp = activeComp();
            if (!comp) return err("請先開啟一個合成 (Composition)");

            app.beginUndoGroup("FX Lab: " + label);
            try {
                var targets;
                if (useAdjustment) {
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
            var defs = PRESETS[presetId];
            var comp = activeComp();
            if (!defs || !comp) return ok("skip");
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
