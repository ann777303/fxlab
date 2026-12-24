/*
 * FX Lab — 1.9「工具」分頁的主機端（ExtendScript / ES3）
 * 緩動、錨點、複製關鍵影格、錯開、形狀圖層整理。功能參考常見的動態工具面板，程式為 FX Lab 自己寫的。
 */
var FXLabTools = (function () {
    var PREFIX = "FXLab \u00B7 ";
    function isAV(L) { return !(L instanceof CameraLayer) && !(L instanceof LightLayer); }
    function ok(m) { return "ok|" + m; }
    function err(m) { return "error|" + m; }
    function run(label, fn) {
        var res;
        app.beginUndoGroup("FX Lab: " + label);
        try { res = fn(); } catch (e) { res = err(e.toString() + (e.line ? "（tools.jsx 第 " + e.line + " 行）" : "")); }
        try { app.endUndoGroup(); } catch (e2) {}
        return res;
    }
    function comp() {
        var c = app.project && app.project.activeItem;
        return (c && c instanceof CompItem) ? c : null;
    }
    var NOCOMP = "請先開啟一個合成 (Composition)";
    function tg(L) { return L.property("ADBE Transform Group"); }
    function T(L, n) { return tg(L).property(n); }
    function list(c) { var s = c.selectedLayers, o = []; for (var i = 0; i < s.length; i++) o.push(s[i]); return o; }
    function selectOnly(c, ls) {
        var s = list(c), i;
        for (i = 0; i < s.length; i++) s[i].selected = false;
        for (i = 0; i < ls.length; i++) ls[i].selected = true;
    }
    function tail(notes) { return notes.length ? "（" + notes.join("；") + "）" : ""; }

    // ---- 關鍵影格 ----
    // 選取的關鍵影格：[{ p: 屬性, keys: [編號] }]
    function selectedKeys(c) {
        var ps = c.selectedProperties, out = [];
        for (var i = 0; i < ps.length; i++) {
            var p = ps[i];
            if (p.propertyType !== PropertyType.PROPERTY || !p.numKeys) continue;
            var k = p.selectedKeys;
            if (k && k.length) out.push({ p: p, keys: k.slice(0) });
        }
        return out;
    }
    var NOKEYS = "請先在時間軸選取關鍵影格";
    function flat(old, inf) {
        var o = [];
        for (var i = 0; i < old.length; i++) o.push(new KeyframeEase(0, Math.max(0.1, Math.min(100, inf))));
        return o;
    }
    // side: "in" 進入、"out" 離開、"both"
    function ease(side, inf) {
        var c = comp();
        if (!c) return err(NOCOMP);
        var ks = selectedKeys(c);
        if (!ks.length) return err(NOKEYS);
        return run("緩動", function () {
            var n = 0, B = KeyframeInterpolationType.BEZIER;
            for (var i = 0; i < ks.length; i++) for (var j = 0; j < ks[i].keys.length; j++) {
                var p = ks[i].p, k = ks[i].keys[j], a = p.keyInTemporalEase(k), b = p.keyOutTemporalEase(k);
                var ti = p.keyInInterpolationType(k), to = p.keyOutInterpolationType(k);
                p.setInterpolationTypeAtKey(k, side === "out" ? ti : B, side === "in" ? to : B);
                p.setTemporalEaseAtKey(k, side === "out" ? a : flat(a, inf), side === "in" ? b : flat(b, inf));
                n++;
            }
            return ok("已調整 " + n + " 個關鍵影格");
        });
    }
    function interp(type) {
        var c = comp();
        if (!c) return err(NOCOMP);
        var ks = selectedKeys(c);
        if (!ks.length) return err(NOKEYS);
        var K = KeyframeInterpolationType, names = { linear: "Linear", bezier: "Auto Bezier", hold: "Hold" };
        return run(names[type], function () {
            var n = 0;
            for (var i = 0; i < ks.length; i++) for (var j = 0; j < ks[i].keys.length; j++) {
                var p = ks[i].p, k = ks[i].keys[j];
                if (type === "hold") p.setInterpolationTypeAtKey(k, p.keyInInterpolationType(k), K.HOLD);
                else if (type === "linear") p.setInterpolationTypeAtKey(k, K.LINEAR, K.LINEAR);
                else {
                    p.setInterpolationTypeAtKey(k, K.BEZIER, K.BEZIER);
                    p.setTemporalContinuousAtKey(k, true);
                    p.setTemporalAutoBezierAtKey(k, true);
                }
                n++;
            }
            return ok("已把 " + n + " 個關鍵影格改成 " + names[type]);
        });
    }
    function isSpatial(p) { var t = p.propertyValueType; return t === PropertyValueType.TwoD_SPATIAL || t === PropertyValueType.ThreeD_SPATIAL; }
    function readKey(p, k) {
        var o = { t: p.keyTime(k), v: p.keyValue(k), a: p.keyInInterpolationType(k), b: p.keyOutInterpolationType(k), ie: null };
        try {
            o.ie = p.keyInTemporalEase(k); o.oe = p.keyOutTemporalEase(k);
            o.auto = p.keyTemporalAutoBezier(k); o.cont = p.keyTemporalContinuous(k);
        } catch (e) {}
        if (isSpatial(p)) {
            o.si = p.keyInSpatialTangent(k); o.so = p.keyOutSpatialTangent(k);
            o.sa = p.keySpatialAutoBezier(k); o.sc = p.keySpatialContinuous(k); o.rove = p.keyRoving(k);
        }
        return o;
    }
    function writeAll(p, ks, dt) {
        var i, k;
        for (i = 0; i < ks.length; i++) p.setValueAtTime(ks[i].t + dt, ks[i].v);
        for (i = 0; i < ks.length; i++) {
            var o = ks[i];
            k = p.nearestKeyIndex(o.t + dt);
            if (o.si) {
                p.setSpatialContinuousAtKey(k, o.sc); p.setSpatialAutoBezierAtKey(k, o.sa);
                if (!o.sa) p.setSpatialTangentsAtKey(k, o.si, o.so);
            }
            if (o.ie) {
                p.setTemporalEaseAtKey(k, o.ie, o.oe);
                p.setTemporalContinuousAtKey(k, o.cont); p.setTemporalAutoBezierAtKey(k, o.auto);
                p.setInterpolationTypeAtKey(k, o.a, o.b);
            }
        }
        for (i = 0; i < ks.length; i++) if (ks[i].rove) { try { p.setRovingAtKey(p.nearestKeyIndex(ks[i].t + dt), true); } catch (e) {} }
        var sel = [];
        for (i = 0; i < ks.length; i++) sel.push(p.nearestKeyIndex(ks[i].t + dt));
        return sel;
    }
    function clone() {
        var c = comp();
        if (!c) return err(NOCOMP);
        var ks = selectedKeys(c), first = null, i, j;
        if (!ks.length) return err(NOKEYS);
        for (i = 0; i < ks.length; i++) {
            ks[i].data = [];
            for (j = 0; j < ks[i].keys.length; j++) {
                var d = readKey(ks[i].p, ks[i].keys[j]);
                if (first === null || d.t < first) first = d.t;
                ks[i].data.push(d);
            }
        }
        if (Math.abs(c.time - first) < c.frameDuration / 2) return err("請先把時間指標移到要貼上的位置");
        return run("複製關鍵影格", function () {
            var n = 0;
            for (i = 0; i < ks.length; i++) {
                var p = ks[i].p, sel = writeAll(p, ks[i].data, c.time - first), all = [];
                n += ks[i].data.length;
                for (j = 1; j <= p.numKeys; j++) p.setSelectedAtKey(j, false);
                for (j = 0; j < sel.length; j++) p.setSelectedAtKey(sel[j], true);
            }
            return ok("已把 " + n + " 個關鍵影格複製到時間指標");
        });
    }

    // ---- 錯開 ----
    function order(ls, how) {
        var a = ls.slice(0), i;
        a.sort(function (m, n) { return m.index - n.index; });
        if (how === "reverse") a.reverse();
        else if (how === "random") for (i = a.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)), t = a[i]; a[i] = a[j]; a[j] = t; }
        return a;
    }
    // what: "layers" 移動圖層、"keys" 只移動選取的關鍵影格
    function sequence(what, offset, step, how) {
        var c = comp();
        if (!c) return err(NOCOMP);
        var fd = c.frameDuration, i, j;
        step = Math.max(1, Math.round(step));
        if (what === "layers") {
            var ls = list(c);
            if (ls.length < 2) return err("請選取兩個以上的圖層");
            return run("錯開圖層", function () {
                var a = order(ls, how), base = null, locked = 0;
                for (i = 0; i < a.length; i++) if (base === null || a[i].inPoint < base) base = a[i].inPoint;
                for (i = 0; i < a.length; i++) {
                    if (a[i].locked) { locked++; continue; }
                    a[i].startTime += base + Math.floor(i / step) * offset * fd - a[i].inPoint;
                }
                return ok("已錯開 " + (a.length - locked) + " 個圖層，每" + (step > 1 ? " " + step + " " : "") + "層 " + offset + " 格" + (locked ? "（略過鎖定的 " + locked + " 個）" : ""));
            });
        }
        var ks = selectedKeys(c), by = {}, layers = [];
        for (i = 0; i < ks.length; i++) {
            var L = ks[i].p.propertyGroup(ks[i].p.propertyDepth), id = "L" + L.index;
            if (!by[id]) { by[id] = []; layers.push(L); }
            by[id].push(ks[i]);
        }
        if (layers.length < 2) return err("請在兩個以上的圖層選取關鍵影格");
        return run("錯開關鍵影格", function () {
            var a = order(layers, how), n = 0;
            for (i = 0; i < a.length; i++) {
                var dt = Math.floor(i / step) * offset * fd, g = by["L" + a[i].index];
                if (!dt) continue;
                for (j = 0; j < g.length; j++) {
                    var p = g[j].p, data = [], q;
                    for (q = 0; q < g[j].keys.length; q++) data.push(readKey(p, g[j].keys[q]));
                    for (q = g[j].keys.length - 1; q >= 0; q--) p.removeKey(g[j].keys[q]);
                    var sel = writeAll(p, data, dt);
                    for (q = 0; q < sel.length; q++) p.setSelectedAtKey(sel[q], true);
                    n += data.length;
                }
            }
            return ok("已錯開 " + a.length + " 個圖層上的關鍵影格");
        });
    }

    // ---- 錨點 ----
    function addTo(p, d) {                       // 整條動畫一起平移
        function plus(v) { if (!(v instanceof Array)) return v + d[0]; var o = v.slice(0); for (var i = 0; i < d.length && i < o.length; i++) o[i] += d[i]; return o; }
        if (!p.numKeys) { p.setValue(plus(p.value)); return; }
        for (var k = 1; k <= p.numKeys; k++) p.setValueAtKey(k, plus(p.keyValue(k)));
    }
    function moveAnchor(L, to, time) {           // to：圖層座標 [x, y]
        var A = T(L, "ADBE Anchor Point"), old = A.numKeys ? A.valueAtTime(time, true) : A.value;
        var dx = to[0] - old[0], dy = to[1] - old[1], s = T(L, "ADBE Scale").valueAtTime(time, true), r = T(L, "ADBE Rotate Z").valueAtTime(time, true) * Math.PI / 180;
        var x = dx * s[0] / 100, y = dy * s[1] / 100, d = [x * Math.cos(r) - y * Math.sin(r), x * Math.sin(r) + y * Math.cos(r)];
        addTo(A, [dx, dy]);
        var P = T(L, "ADBE Position");
        if (P.dimensionsSeparated) { addTo(T(L, "ADBE Position_0"), [d[0]]); addTo(T(L, "ADBE Position_1"), [d[1]]); }
        else addTo(P, d);
    }
    function tilted(L, time) {
        if (!L.threeDLayer) return false;
        var o = T(L, "ADBE Orientation").valueAtTime(time, true);
        return !!(T(L, "ADBE Rotate X").valueAtTime(time, true) || T(L, "ADBE Rotate Y").valueAtTime(time, true) || o[0] || o[1] || o[2]);
    }
    function rect(L, time) {
        var r = null;
        try { r = L.sourceRectAtTime(time, false); } catch (e) {}
        if (!r || !r.width && !r.height) r = { left: 0, top: 0, width: L.width || 0, height: L.height || 0 };
        return r;
    }
    function anchor(ax, ay) {
        var c = comp();
        if (!c) return err(NOCOMP);
        var ls = list(c);
        if (!ls.length) return err("請先選取圖層");
        return run("錨點", function () {
            var n = 0, notes = [];
            for (var i = 0; i < ls.length; i++) {
                var L = ls[i];
                if (!isAV(L) || L.locked) { notes.push("略過 " + L.name); continue; }
                if (tilted(L, c.time)) { notes.push("「" + L.name + "」在 3D 裡有傾斜，沒有動它"); continue; }
                var r = rect(L, c.time);
                moveAnchor(L, [r.left + r.width * ax, r.top + r.height * ay], c.time);
                n++;
            }
            return n ? ok("已移動 " + n + " 個圖層的錨點" + tail(notes)) : err(notes.join("；"));
        });
    }

    // ---- 形狀圖層 ----
    function shapes(c) { var s = list(c), o = []; for (var i = 0; i < s.length; i++) if (s[i] instanceof ShapeLayer) o.push(s[i]); return o; }
    var ROOT = "ADBE Root Vectors Group", GROUP = "ADBE Vector Group", INNER = "ADBE Vectors Group";
    function extract() {
        var c = comp();
        if (!c) return err(NOCOMP);
        var ls = shapes(c);
        if (!ls.length) return err("請先選取形狀圖層");
        return run("拆開形狀", function () {
            var made = [], notes = [];
            for (var i = 0; i < ls.length; i++) {
                var L = ls[i], root = L.property(ROOT), idx = [], names = [], k;
                for (k = 1; k <= root.numProperties; k++) if (root.property(k).matchName === GROUP) { idx.push(k); names.push(root.property(k).name); }
                if (idx.length < 2) { notes.push("「" + L.name + "」只有一個群組，不用拆"); continue; }
                // 群組 1 在最上面；每個新圖層都放在原圖層正上方，照順序做就會和原本一樣
                for (var q = 0; q < idx.length; q++) {
                    var D = L.duplicate(), dr = D.property(ROOT);
                    for (k = dr.numProperties; k >= 1; k--) if (dr.property(k).matchName === GROUP && k !== idx[q]) dr.property(k).remove();
                    D.name = names[q];
                    D.moveBefore(L);
                    if (!tilted(D, c.time)) { var b = rect(D, c.time); moveAnchor(D, [b.left + b.width / 2, b.top + b.height / 2], c.time); }
                    made.push(D);
                }
                L.enabled = false;
            }
            if (!made.length) return err(notes.join("；"));
            selectOnly(c, made);
            return ok("已拆成 " + made.length + " 個圖層，原圖層先關掉眼睛保留著" + tail(notes));
        });
    }
    function paint(g) {                          // 這個群組裡（含巢狀）有沒有填色或描邊
        for (var i = 1; i <= g.numProperties; i++) {
            var p = g.property(i), m = p.matchName;
            if (/^ADBE Vector Graphic - /.test(m)) return true;
            if (m === GROUP && paint(p.property(INNER))) return true;
        }
        return false;
    }
    function hasGradient(g) {
        for (var i = 1; i <= g.numProperties; i++) {
            var p = g.property(i), m = p.matchName;
            if (/^ADBE Vector Graphic - G-/.test(m)) return true;
            if (m === GROUP && hasGradient(p.property(INNER))) return true;
        }
        return false;
    }
    // 看不見的路徑：AI 的畫板邊框、裁切框
    function cleanBoard() {
        var c = comp();
        if (!c) return err(NOCOMP);
        var ls = shapes(c);
        if (!ls.length) return err("請先選取形狀圖層");
        function sweep(g) {
            var n = 0;
            for (var i = g.numProperties; i >= 1; i--) {
                var p = g.property(i);
                if (p.matchName !== GROUP) continue;
                if (!paint(p.property(INNER))) { p.remove(); n++; } else n += sweepDeep(p.property(INNER));
            }
            return n;
        }
        function sweepDeep(g) {                  // 裡層：同一層有填色就可能用到這些路徑，不動
            for (var i = 1; i <= g.numProperties; i++) if (/^ADBE Vector Graphic - |^ADBE Vector Filter - Merge/.test(g.property(i).matchName)) return 0;
            return sweep(g);
        }
        return run("清掉畫板", function () {
            var n = 0;
            for (var i = 0; i < ls.length; i++) {
                if (ls[i].locked) continue;
                n += sweepDeep(ls[i].property(ROOT));
                var r = rect(ls[i], c.time);
                if (!tilted(ls[i], c.time)) moveAnchor(ls[i], [r.left + r.width / 2, r.top + r.height / 2], c.time);
            }
            return ok((n ? "已清掉 " + n + " 個看不見的框" : "沒有找到畫板框") + "，錨點移到圖形中央");
        });
    }
    function toShape() {
        var c = comp();
        if (!c) return err(NOCOMP);
        var ls = list(c), go = [], i;
        for (i = 0; i < ls.length; i++) {
            var f = null;
            try { f = ls[i].source.mainSource.file; } catch (e) {}
            if (f && /\.(ai|eps|pdf|svg)$/i.test(f.name) && !ls[i].locked) go.push(ls[i]);
        }
        if (!go.length) return err("請先選取 Illustrator（.ai、.eps、.svg）圖層");
        return run("轉成形狀", function () {
            var id = 0;
            try { id = app.findMenuCommandId("Create Shapes from Vector Layer"); } catch (e) {}
            var before = c.numLayers;
            selectOnly(c, go);
            app.executeCommand(id || 3973);
            var n = c.numLayers - before;
            return n > 0 ? ok("已轉成 " + n + " 個形狀圖層，原圖層保留在下面") : err("AE 沒有轉換成功，請確認這是向量檔");
        });
    }

    // 逐項複製屬性。dst 用函式重新取得，因為 addProperty 之後舊的參照會失效
    function copyGroup(src, getDst, st) {
        for (var i = 1; i <= src.numProperties; i++) {
            var s = src.property(i), d = getDst(), at = null;
            if (s.propertyType === PropertyType.PROPERTY) {
                d = d.property(s.matchName);
                if (!d) continue;
                copyProp(s, d, st);
                continue;
            }
            if (src.propertyType === PropertyType.INDEXED_GROUP) {
                d.addProperty(s.matchName);
                at = (function (g, n) { return function () { return g().property(n); }; })(getDst, d.numProperties);
                at().name = s.name;
                if (!s.enabled) at().enabled = false;
            } else {
                if (!d.property(s.matchName)) continue;
                at = (function (g, m) { return function () { return g().property(m); }; })(getDst, s.matchName);
            }
            copyGroup(s, at, st);
        }
    }
    function copyProp(s, d, st) {
        try {
            if (s.numKeys) {
                var ks = [];
                for (var k = 1; k <= s.numKeys; k++) ks.push(readKey(s, k));
                writeAll(d, ks, 0);
            } else if (s.isModified) d.setValue(s.value);
            if (s.expression) { d.expression = s.expression; st.expr++; }
        } catch (e) { if (s.isModified) st.lost++; }
    }
    function merge() {
        var c = comp();
        if (!c) return err(NOCOMP);
        var ls = order(shapes(c), "layer"), i, why = "";
        if (ls.length < 2) return err("請選取兩個以上的形狀圖層");
        for (i = 0; i < ls.length; i++) {
            if (ls[i].parent) why = "有 Parent，請先解除";
            else if (ls[i].threeDLayer) why = "是 3D 圖層，請先關掉 3D";
            else if (T(ls[i], "ADBE Position").dimensionsSeparated) why = "的位置有分離尺寸，請先合併";
            else if (hasGradient(ls[i].property(ROOT))) why = "有漸層，AE 的腳本讀不到漸層顏色，合併會掉色";
            if (why) return err("「" + ls[i].name + "」" + why);
        }
        return run("合併形狀", function () {
            var M = c.layers.addShape(), st = { lost: 0, expr: 0 }, a = ls[0].inPoint, b = ls[0].outPoint, fx = 0;
            M.name = ls[0].name + " 合併";
            T(M, "ADBE Position").setValue([0, 0]);
            T(M, "ADBE Anchor Point").setValue([0, 0]);
            var TR = [["ADBE Anchor Point", "ADBE Vector Anchor"], ["ADBE Position", "ADBE Vector Position"], ["ADBE Scale", "ADBE Vector Scale"], ["ADBE Rotate Z", "ADBE Vector Rotation"], ["ADBE Opacity", "ADBE Vector Group Opacity"]];
            for (i = 0; i < ls.length; i++) {
                var L = ls[i], n;
                M.property(ROOT).addProperty(GROUP);
                n = M.property(ROOT).numProperties;
                M.property(ROOT).property(n).name = L.name;
                var inner = (function (m) { return function () { return M.property(ROOT).property(m).property(INNER); }; })(n);
                copyGroup(L.property(ROOT), inner, st);
                for (var q = 0; q < TR.length; q++) {
                    var s = T(L, TR[q][0]), d = M.property(ROOT).property(n).property("ADBE Vector Transform Group").property(TR[q][1]);
                    flatCopy(s, d, st);
                }
                a = Math.min(a, L.inPoint); b = Math.max(b, L.outPoint);
                if (L.property("ADBE Effect Parade").numProperties || (L.property("ADBE Mask Parade") && L.property("ADBE Mask Parade").numProperties)) fx++;
            }
            M.inPoint = a; M.outPoint = b;
            M.moveBefore(ls[0]);
            for (i = 0; i < ls.length; i++) ls[i].enabled = false;
            var r = rect(M, c.time);
            moveAnchor(M, [r.left + r.width / 2, r.top + r.height / 2], c.time);
            selectOnly(c, [M]);
            var notes = [];
            if (fx) notes.push(fx + " 個圖層的特效或遮色片沒有一起帶過去");
            if (st.expr) notes.push(st.expr + " 個表達式已照抄，請確認還正常");
            if (st.lost) notes.push(st.lost + " 個設定複製不了");
            return ok("已合併 " + ls.length + " 個圖層，原圖層先關掉眼睛保留著" + tail(notes));
        });
    }
    // 圖層 Transform（可能帶 Z）→ 群組 Transform（二維）
    function flatCopy(s, d, st) {
        function two(v) { return v instanceof Array ? [v[0], v[1]] : v; }
        try {
            if (!s.numKeys) { d.setValue(two(s.value)); }
            else {
                var ks = [];
                for (var k = 1; k <= s.numKeys; k++) {
                    var o = readKey(s, k), want = isSpatial(s) ? 1 : (o.v instanceof Array ? 2 : 1);
                    o.v = two(o.v);
                    if (o.si) { o.si = two(o.si); o.so = two(o.so); }
                    if (o.ie) { o.ie = o.ie.slice(0, want); o.oe = o.oe.slice(0, want); }
                    ks.push(o);
                }
                writeAll(d, ks, 0);
            }
            if (s.expression) { d.expression = s.expression; st.expr++; }
        } catch (e) { st.lost++; }
    }

    function addNull() {
        var c = comp();
        if (!c) return err(NOCOMP);
        var ls = list(c), i, top = null, three = false, sum = [0, 0, 0], roots = [];
        if (!ls.length) return err("請先選取圖層");
        return run("加 Null", function () {
            function inSel(L) { for (var q = 0; q < ls.length; q++) if (ls[q].index === L.index) return true; return false; }
            for (i = 0; i < ls.length; i++) {
                var L = ls[i];
                if (!top || L.index < top.index) top = L;
                if (L.parent && inSel(L.parent)) continue;      // 已經跟著選取的其他圖層走
                if (!L.locked) roots.push(L);
            }
            if (!roots.length) return err("選取的圖層都鎖定了");
            var par = roots[0].parent, same = true;
            for (i = 0; i < roots.length; i++) {
                if ((roots[i].parent ? roots[i].parent.index : 0) !== (par ? par.index : 0)) same = false;
                if (roots[i].threeDLayer || !isAV(roots[i])) three = true;
            }
            if (!same) return err("這些圖層的 Parent 不一樣，請分開做");
            for (i = 0; i < roots.length; i++) {
                var P = T(roots[i], "ADBE Position"), v = P.dimensionsSeparated ? [T(roots[i], "ADBE Position_0").valueAtTime(c.time, true), T(roots[i], "ADBE Position_1").valueAtTime(c.time, true), 0] : P.valueAtTime(c.time, true);
                for (var q = 0; q < 3; q++) sum[q] += (v[q] || 0) / roots.length;
            }
            var N = c.layers.addNull(c.duration);
            N.name = PREFIX + "控制 " + roots[0].name;
            if (three) N.threeDLayer = true;
            T(N, "ADBE Anchor Point").setValue([50, 50]);
            if (par) N.setParentWithJump(par);
            T(N, "ADBE Position").setValue(three ? sum : [sum[0], sum[1]]);
            N.moveBefore(top);
            for (i = 0; i < roots.length; i++) roots[i].parent = N;
            selectOnly(c, [N]);
            return ok("已加上 Null，" + roots.length + " 個圖層跟著它動");
        });
    }

    return { ping: function () { return ok("tools"); }, ease: ease, interp: interp, clone: clone, sequence: sequence, anchor: anchor,
             extract: extract, merge: merge, cleanBoard: cleanBoard, toShape: toShape, addNull: addNull };
})();
// AE 2027 的 $.evalFile 會把變數留在呼叫它的函式裡，所以要明確放到全域
$.global.FXLabTools = FXLabTools;
