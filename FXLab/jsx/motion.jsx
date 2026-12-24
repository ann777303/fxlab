/*
 * FX Lab — 1.8「動態」與 Claude 連線的主機端（ExtendScript / ES3）
 * 寫進去的是一般的關鍵影格，之後都能在圖表編輯器裡改。
 * 動過哪些屬性記在圖層的 Comment 欄（[FXL ...]），「移除動態」靠它還原，不會動到你自己打的關鍵影格。
 */
var FXLabMotion = (function () {
    var PREFIX = "FXLab \u00B7 ", FX = PREFIX + "動態 ";
    // AE 裡文字、形狀圖層不算 AVLayer，所以改成「不是攝影機、不是燈光」
    function isAV(L) { return !(L instanceof CameraLayer) && !(L instanceof LightLayer); }
    function ok(m) { return "ok|" + m; }
    function err(m) { return "error|" + m; }
    function run(label, fn) {
        var res;
        app.beginUndoGroup("FX Lab: " + label);
        try { res = fn(); } catch (e) { res = err(e.toString() + (e.line ? "（第 " + e.line + " 行）" : "")); }
        try { app.endUndoGroup(); } catch (e2) {}
        return res;
    }
    function comp() {
        var c = app.project && app.project.activeItem;
        return (c && c instanceof CompItem) ? c : null;
    }
    var NOCOMP = "請先開啟一個合成 (Composition)";
    function quote(s) {
        s = String(s); var out = '"';
        for (var i = 0; i < s.length; i++) {
            var c = s.charAt(i), n = s.charCodeAt(i);
            if (c === '"' || c === "\\") out += "\\" + c;
            else if (n < 32 || n === 0x2028 || n === 0x2029) out += "\\u" + ("000" + n.toString(16)).slice(-4);
            else out += c;
        }
        return out + '"';
    }
    function json(v) {
        if (v === null || v === undefined) return "null";
        if (typeof v === "number") return isFinite(v) ? String(Math.round(v * 10000) / 10000) : "null";
        if (typeof v === "boolean") return String(v);
        if (typeof v === "string") return quote(v);
        var p = [], i;
        if (v instanceof Array) { for (i = 0; i < v.length; i++) p.push(json(v[i])); return "[" + p.join(",") + "]"; }
        for (i in v) if (v.hasOwnProperty(i)) p.push(quote(i) + ":" + json(v[i]));
        return "{" + p.join(",") + "}";
    }
    function selected(c, avOnly) {
        var s = c.selectedLayers, out = [];
        for (var i = 0; i < s.length; i++) if (!avOnly || isAV(s[i])) out.push(s[i]);
        return out;
    }
    function tg(L) { return L.property("ADBE Transform Group"); }
    function isArr(v) { return v instanceof Array; }

    // ---- 特效（擦除、模糊）----
    var EFFECTS = {
        wipe: { match: "ADBE Linear Wipe", label: "擦除", prop: 1 },
        blur: { match: "ADBE Gaussian Blur 2", label: "模糊", prop: 1 }
    };
    function findFx(L, name) {
        var pr = L.property("ADBE Effect Parade");
        if (!pr) return null;
        for (var i = 1; i <= pr.numProperties; i++) if (pr.property(i).name === name) return pr.property(i);
        return null;
    }
    function fxProp(L, tr, kind) {
        var d = EFFECTS[tr.p], name = FX + d.label + " " + kind, fx = findFx(L, name);
        if (fx) fx.remove();
        var pr = L.property("ADBE Effect Parade");
        if (!pr || !pr.canAddProperty(d.match)) return null;
        pr.addProperty(d.match).name = name;
        fx = findFx(L, name);
        if (tr.p === "wipe") { fx.property(2).setValue(tr.angle || 0); fx.property(3).setValue(30); }
        else { try { fx.property(3).setValue(1); } catch (e) {} }
        return fx.property(d.prop);
    }

    // ---- 寫關鍵影格 ----
    function dims(prop, val) {
        var t = prop.propertyValueType;
        if (t === PropertyValueType.TwoD_SPATIAL || t === PropertyValueType.ThreeD_SPATIAL || t === PropertyValueType.COLOR) return 1;
        return isArr(val) ? val.length : 1;
    }
    function spatial(prop) {
        var t = prop.propertyValueType;
        return t === PropertyValueType.TwoD_SPATIAL || t === PropertyValueType.ThreeD_SPATIAL;
    }
    function mix(a, b, k) {
        if (!isArr(a)) return a + (b - a) * k;
        var o = [];
        for (var i = 0; i < a.length; i++) o.push(a[i] + (b[i] - a[i]) * k);
        return o;
    }
    function dist(a, b) {
        var s = 0;
        for (var i = 0; i < a.length; i++) s += (b[i] - a[i]) * (b[i] - a[i]);
        return Math.sqrt(s);
    }
    function ease(prop, a, b, slope, inf, dur, len) {
        var n = dims(prop, a), out = [];
        inf = Math.max(0.1, Math.min(100, inf));
        for (var i = 0; i < n; i++) {
            var sp;
            if (spatial(prop)) sp = Math.abs((len === undefined ? dist(a, b) : len) * slope / dur);
            else sp = (isArr(a) ? b[i] - a[i] : b - a) * slope / dur;
            out.push(new KeyframeEase(sp, inf));
        }
        return out;
    }
    function straight(prop, idx) {
        try {
            prop.setSpatialAutoBezierAtKey(idx, false);
            prop.setSpatialContinuousAtKey(idx, false);
        } catch (e) {}
        var z = prop.propertyValueType === PropertyValueType.TwoD_SPATIAL ? [0, 0] : [0, 0, 0];
        try { prop.setSpatialTangentsAtKey(idx, z, z); }
        catch (e1) { try { prop.setSpatialTangentsAtKey(idx, z.length === 2 ? [0, 0, 0] : [0, 0], z.length === 2 ? [0, 0, 0] : [0, 0]); } catch (e2) {} }
    }
    // a、b 是曲線 0 和 1 對應的數值；keys 是正規化的關鍵影格
    function writeKeys(prop, a, b, keys, start, dur) {
        var i, idx;
        for (i = 0; i < keys.length; i++) prop.setValueAtTime(start + keys[i].t * dur, mix(a, b, keys[i].v));
        for (i = 0; i < keys.length; i++) {
            var k = keys[i];
            idx = prop.nearestKeyIndex(start + k.t * dur);
            if (spatial(prop)) straight(prop, idx);
            prop.setInterpolationTypeAtKey(idx, KeyframeInterpolationType.BEZIER, KeyframeInterpolationType.BEZIER);
            try { prop.setTemporalAutoBezierAtKey(idx, false); prop.setTemporalContinuousAtKey(idx, false); } catch (e) {}
            prop.setTemporalEaseAtKey(idx, ease(prop, a, b, k.is, k.ii, dur), ease(prop, a, b, k.os, k.oi, dur));
        }
    }

    // ---- Comment 欄的紀錄：[FXL kind prop t0 t1 v,v,v]，時間相對於圖層起點 ----
    var REC = /\s?\[FXL (in|out|hit) ([a-zA-Z0-9]+) (-?[\d.]+) (-?[\d.]+) (-?[\d.]+(?:,-?[\d.]+)*)\]/g;
    function f4(v) { return String(Math.round(v * 10000) / 10000); }
    function addRec(L, kind, name, t0, t1, base) {
        var v = isArr(base) ? base : [base], s = [];
        for (var i = 0; i < v.length; i++) s.push(Number(v[i]).toFixed(4));
        L.comment = L.comment + " [FXL " + kind + " " + name + " " + f4(t0 - L.startTime) + " " + f4(t1 - L.startTime) + " " + s.join(",") + "]";
    }
    function propByName(L, name) {
        var g = tg(L);
        switch (name) {
            case "position": return g.property("ADBE Position");
            case "posX": return g.property("ADBE Position_0");
            case "posY": return g.property("ADBE Position_1");
            case "scale": return g.property("ADBE Scale");
            case "rotation": return g.property("ADBE Rotate Z");
            case "opacity": return g.property("ADBE Opacity");
        }
        return null;
    }
    // 還原紀錄：kind 留空 = 全部
    function restore(L, kind, only) {
        var recs = [], n = 0, m, c = L.comment, i;
        REC.lastIndex = 0;
        while ((m = REC.exec(c)) !== null) recs.push(m);
        if (!recs.length && !only) return 0;
        var keep = c.replace(REC, ""), kept = [];
        for (i = recs.length - 1; i >= 0; i--) {
            m = recs[i];
            if ((kind && m[1] !== kind) || (only && !only[m[2]])) { kept.unshift(m[0]); continue; }
            var p = propByName(L, m[2]);
            if (!p) continue;
            var t0 = parseFloat(m[3]) + L.startTime, t1 = parseFloat(m[4]) + L.startTime;
            for (var k = p.numKeys; k >= 1; k--) {
                var kt = p.keyTime(k);
                if (kt >= t0 - 0.002 && kt <= t1 + 0.002) p.removeKey(k);
            }
            if (p.numKeys === 0) {
                var v = m[5].split(","), b = [];
                for (var q = 0; q < v.length; q++) b.push(parseFloat(v[q]));
                try { p.setValue(b.length === 1 ? b[0] : b); } catch (e) {}
            }
            n++;
        }
        if (n) L.comment = keep + kept.join("");
        return n;
    }

    // ---- 套一個動態到一個圖層 ----
    function targetValue(tr, base, s, axis) {
        if (tr.p === "position") {
            if (axis !== undefined) return base + tr.off[axis] * s;
            var o = [base[0] + tr.off[0] * s, base[1] + tr.off[1] * s];
            if (base.length > 2) o.push(base[2]);
            return o;
        }
        if (tr.p === "rotation") return base + tr.off;
        if (tr.p === "scale") {
            var r = [base[0] * tr.f[0], base[1] * tr.f[1]];
            if (base.length > 2) r.push(base[2]);
            return r;
        }
        if (tr.p === "opacity") return base * tr.f;
        return tr.off;                                   // wipe、blur：原本是 0
    }
    // s：距離的縮放（場景模板會等比例放大縮小）
    function applyJob(L, job, start, s, notes) {
        var i, tr;
        for (i = 0; i < job.tracks.length; i++) {
            tr = job.tracks[i];
            var t0 = start + tr.t0 * job.dur, d = (tr.t1 - tr.t0) * job.dur, list = [];
            if (EFFECTS[tr.p]) {
                var fp = fxProp(L, tr, job.kind);
                if (!fp) { notes.push(L.name + " 不能加「" + EFFECTS[tr.p].label + "」"); continue; }
                writeKeys(fp, job.kind === "in" ? tr.off : 0, job.kind === "in" ? 0 : tr.off, tr.keys, t0, d);
                continue;
            }
            if (tr.p === "position" && tg(L).property("ADBE Position").dimensionsSeparated) list = [["posX", 0], ["posY", 1]];
            else list = [[tr.p, undefined]];
            for (var q = 0; q < list.length; q++) {
                var name = list[q][0], ax = list[q][1], p = propByName(L, name), only = {};
                if (!p || (ax !== undefined && !tr.off[ax])) continue;
                only[name] = true;
                restore(L, job.kind, only);              // 重套同一類動態：先拿掉上一次的
                // 靜止時的數值：進場看結束點、退場和強調看開始點
                var base = p.numKeys ? p.valueAtTime(job.kind === "in" ? t0 + d : t0, true) : p.value;
                // 範圍內原有的關鍵影格會被取代
                for (var k = p.numKeys; k >= 1; k--) {
                    var kt = p.keyTime(k);
                    if (kt > t0 - 0.002 && kt < t0 + d + 0.002) p.removeKey(k);
                }
                var far = targetValue(tr, base, s, ax);
                writeKeys(p, job.kind === "in" ? far : base, job.kind === "in" ? base : far, tr.keys, t0, d);
                addRec(L, job.kind, name, t0, t0 + d, base);
            }
        }
    }

    function order(layers, how, seed) {
        var a = layers.slice(0), i;
        if (how === "reverse") a.reverse();
        else if (how === "left" || how === "top") {
            var ax = how === "left" ? 0 : 1;
            a.sort(function (m, n) { return m.sourceRectAtTime ? pos(m)[ax] - pos(n)[ax] : 0; });
        } else if (how === "random") {
            var s = (seed || 7) >>> 0;
            for (i = a.length - 1; i > 0; i--) {
                s = (s * 1103 + 12345) % 65536;
                var j = s % (i + 1), t = a[i]; a[i] = a[j]; a[j] = t;
            }
        } else a.sort(function (m, n) { return m.index - n.index; });
        return a;
    }
    function pos(L) {
        var p = tg(L).property("ADBE Position");
        if (p.dimensionsSeparated) return [propByName(L, "posX").value, propByName(L, "posY").value];
        return p.value;
    }

    // o: { start: "cti"|"edge", stagger: 影格數, order, seed, blur }
    function apply(job, o) {
        var c = comp();
        if (!c) return err(NOCOMP);
        var layers = selected(c, true);
        if (!layers.length) return err("請先選取至少一個圖層");
        return run(job.name, function () {
            var notes = [], done = 0, locked = 0, ls = order(layers, o.order, o.seed), step = (o.stagger || 0) * c.frameDuration;
            for (var i = 0; i < ls.length; i++) {
                var L = ls[i];
                if (L.locked) { locked++; continue; }
                var t = c.time + i * step;
                if (o.start === "edge") t = job.kind === "out" ? L.outPoint - job.dur - (ls.length - 1 - i) * step : L.inPoint + i * step;
                applyJob(L, job, t, 1, notes);
                if (o.blur) L.motionBlur = true;
                done++;
            }
            if (o.blur) c.motionBlur = true;
            if (!done) return err("選取的圖層都鎖定了");
            var msg = "已套用「" + job.name + "」到 " + done + " 個圖層";
            if (locked) msg += "（略過鎖定的 " + locked + " 個）";
            if (notes.length) msg += "（" + notes.join("；") + "）";
            return ok(msg);
        });
    }

    function removeMotion(kind) {
        var c = comp();
        if (!c) return err(NOCOMP);
        var ls = selected(c, true);
        if (!ls.length) return err("請先選取圖層");
        return run("移除動態", function () {
            var n = 0;
            for (var i = 0; i < ls.length; i++) {
                if (ls[i].locked) continue;
                n += restore(ls[i], kind || "", null);
                var pr = ls[i].property("ADBE Effect Parade");
                for (var j = pr ? pr.numProperties : 0; j >= 1; j--) {
                    var nm = pr.property(j).name;
                    if (nm.indexOf(FX) === 0 && (!kind || nm.slice(-kind.length - 1) === " " + kind)) { pr.property(j).remove(); n++; }
                }
            }
            return n ? ok("已移除動態，圖層回到原本的樣子") : err("選取的圖層沒有 FX Lab 加的動態");
        });
    }

    // ---- 把曲線套到時間軸上選取的關鍵影格 ----
    function pathLen(p, t0, t1, a, b) {
        if (!spatial(p)) return undefined;
        var s = 0, prev = a, N = 60;
        for (var i = 1; i <= N; i++) { var v = i === N ? b : p.valueAtTime(t0 + (t1 - t0) * i / N, true); s += dist(prev, v); prev = v; }
        return s;
    }
    function applyCurve(keys, name) {
        var c = comp();
        if (!c) return err(NOCOMP);
        var props = c.selectedProperties, jobs = [], i, j;
        for (i = 0; i < props.length; i++) {
            var p = props[i];
            if (p.propertyType !== PropertyType.PROPERTY || p.numKeys < 2) continue;
            var t = p.propertyValueType;
            if (t === PropertyValueType.SHAPE || t === PropertyValueType.TEXT_DOCUMENT || t === PropertyValueType.MARKER ||
                t === PropertyValueType.CUSTOM_VALUE || t === PropertyValueType.NO_VALUE) continue;
            var sel = p.selectedKeys, pairs = [];
            if (sel.length < 2) { for (j = 1; j < p.numKeys; j++) pairs.push(j); }
            else for (j = 1; j < sel.length; j++) if (sel[j] === sel[j - 1] + 1) pairs.push(sel[j - 1]);
            if (pairs.length) jobs.push([p, pairs]);
        }
        if (!jobs.length) return err("請先在時間軸選取相鄰的關鍵影格（至少兩個）");
        return run("曲線 " + name, function () {
            var n = 0;
            for (i = 0; i < jobs.length; i++) {
                var p = jobs[i][0], pairs = jobs[i][1];
                for (j = pairs.length - 1; j >= 0; j--) {       // 從後面做，插入關鍵影格才不會弄亂編號
                    var k = pairs[j], t0 = p.keyTime(k), t1 = p.keyTime(k + 1), d = t1 - t0, a = p.keyValue(k), b = p.keyValue(k + 1);
                    var len = pathLen(p, t0, t1, a, b), q, idx;
                    var inA = p.keyInTemporalEase(k), outB = p.keyOutTemporalEase(k + 1);
                    var ty0 = p.keyInInterpolationType(k), ty1 = p.keyOutInterpolationType(k + 1);
                    for (q = 1; q < keys.length - 1; q++) {
                        p.setValueAtTime(t0 + keys[q].t * d, mix(a, b, keys[q].v));
                        if (spatial(p)) straight(p, p.nearestKeyIndex(t0 + keys[q].t * d));
                    }
                    for (q = 0; q < keys.length; q++) {
                        idx = k + q;
                        var first = q === 0, last = q === keys.length - 1;
                        if (keys.length > 2 && spatial(p)) straight(p, idx);
                        p.setInterpolationTypeAtKey(idx, first ? ty0 : KeyframeInterpolationType.BEZIER, last ? ty1 : KeyframeInterpolationType.BEZIER);
                        try { p.setTemporalContinuousAtKey(idx, false); } catch (e) {}
                        p.setTemporalEaseAtKey(idx, first ? inA : ease(p, a, b, keys[q].is, keys[q].ii, d, len),
                            last ? outB : ease(p, a, b, keys[q].os, keys[q].oi, d, len));
                    }
                    n++;
                }
            }
            return ok("已把「" + name + "」套到 " + n + " 段關鍵影格");
        });
    }

    // ---- 場景模板 ----
    function shapeLayer(c, o, w, h) {
        var L = c.layers.addShape();
        var g = L.property("ADBE Root Vectors Group").addProperty("ADBE Vector Group");
        var v = g.property("ADBE Vectors Group");
        var sh = v.addProperty(o.type === "ellipse" ? "ADBE Vector Shape - Ellipse" : "ADBE Vector Shape - Rect");
        var off = [(0.5 - o.ax) * w, (0.5 - o.ay) * h];
        if (o.type === "ellipse") {
            sh.property("ADBE Vector Ellipse Size").setValue([w, h]);
            sh.property("ADBE Vector Ellipse Position").setValue(off);
        } else {
            sh.property("ADBE Vector Rect Size").setValue([w, h]);
            sh.property("ADBE Vector Rect Position").setValue(off);
            if (o.radius) sh.property("ADBE Vector Rect Roundness").setValue(o.radius);
        }
        var fill = L.property("ADBE Root Vectors Group").property(1).property("ADBE Vectors Group").addProperty("ADBE Vector Graphic - Fill");
        fill.property("ADBE Vector Fill Color").setValue([o.color[0], o.color[1], o.color[2], 1]);
        return L;
    }
    function textLayer(c, o, size) {
        var L = c.layers.addText(o.text === "" ? " " : o.text.replace(/\r?\n/g, "\r"));
        var tp = L.property("ADBE Text Properties").property("ADBE Text Document"), d = tp.value;
        d.applyFill = true; d.fillColor = o.color; d.applyStroke = false;
        d.fontSize = Math.max(1, Math.min(1296, size)); d.tracking = o.tracking || 0;
        try { d.direction = ParagraphDirection.DIRECTION_LEFT_TO_RIGHT; } catch (e3) {}
        d.justification = o.align === "left" ? ParagraphJustification.LEFT_JUSTIFY : (o.align === "right" ? ParagraphJustification.RIGHT_JUSTIFY : ParagraphJustification.CENTER_JUSTIFY);
        // 不沿用 Character 面板上次的拉寬、位移和仿粗斜體；字型保留使用者目前選的
        try { d.horizontalScale = 1; d.verticalScale = 1; } catch (e0) {}
        try { d.baselineShift = 0; } catch (e1) {}
        try { d.fauxBold = false; d.fauxItalic = false; } catch (e2) {}
        if (o.font) { try { d.font = o.font; } catch (e) {} }
        tp.setValue(d);
        return L;
    }
    function place(L, x, y) { tg(L).property("ADBE Position").setValue([x, y]); }

    function scene(sc, o) {
        var c = comp();
        if (o.newComp) {
            var w = o.newComp[0], h = o.newComp[1];
            c = app.project.items.addComp(sc.name, w, h, 1, Math.max(sc.dur, 0.5), o.newComp[2] || 30);
            c.openInViewer();
        }
        if (!c) return err(NOCOMP + "，或改成建立新合成");
        var picked = selected(c, true);
        if (sc.photos && !picked.length) return err("請先選取要輪播的圖層");
        return run(sc.name, function () {
            var S = Math.min(c.width / sc.box[0], c.height / sc.box[1]);
            if (!sc.fill) S = Math.min(S, Math.max(c.width / 1920, c.height / 1920));    // 小模板不要撐滿整個畫面
            var t = o.newComp ? 0 : c.time, cx = c.width / 2, cy = c.height / 2, notes = [], made = [], i, L;
            for (i = 0; i < sc.layers.length; i++) {                                    // 陣列前面的在下面
                var d = sc.layers[i], start = t + d.t;
                if (d.type === "text") {
                    L = textLayer(c, d, d.size * S);
                    var r = L.sourceRectAtTime(0, false), ax = r.left + r.width / 2, ay = r.top + r.height / 2;
                    tg(L).property("ADBE Anchor Point").setValue([ax, ay]);
                    // 左右用量到的實際寬度來排，不管 Paragraph 面板目前的對齊和書寫方向
                    var shift = d.align === "left" ? r.width / 2 : (d.align === "right" ? -r.width / 2 : 0);
                    place(L, cx + d.x * S + shift, cy + d.y * S + ay);
                } else {
                    var W = d.w === "full" ? c.width : d.w * S, H = d.h === "full" ? c.height : d.h * S;
                    L = shapeLayer(c, d, W, H);
                    if (d.radius) L.property("ADBE Root Vectors Group").property(1).property("ADBE Vectors Group").property(1).property("ADBE Vector Rect Roundness").setValue(d.radius * S);
                    place(L, d.x === "left" ? 0 : (d.x === "right" ? c.width : cx + d.x * S), cy + d.y * S);
                }
                L.name = PREFIX + sc.name + " " + d.name;
                L.label = 9;
                if (d.rotation) tg(L).property("ADBE Rotate Z").setValue(d.rotation);
                if (d.opacity !== 100) tg(L).property("ADBE Opacity").setValue(d.opacity);
                L.startTime = start;
                L.inPoint = start;
                L.outPoint = Math.min(start + d.d, c.duration);
                if (d["in"]) applyJob(L, d["in"], start + d["in"].t, S, notes);
                if (d.hit) applyJob(L, d.hit, start + d.hit.t, S, notes);
                if (d.out) applyJob(L, d.out, start + d.d - d.out.dur - d.out.t, S, notes);
                made.push(L);
            }
            if (sc.photos) {
                var P = sc.photos, ls = order(picked, "layer");
                for (i = 0; i < ls.length; i++) {
                    L = ls[i];
                    if (L.locked) { notes.push("略過鎖定的 " + L.name); continue; }
                    restore(L, "", null);
                    var g0 = tg(L), pp = g0.property("ADBE Position");
                    if (pp.dimensionsSeparated || pp.numKeys || g0.property("ADBE Scale").numKeys || g0.property("ADBE Anchor Point").numKeys) {
                        notes.push("略過「" + L.name + "」：已經有自己的位置或縮放動畫"); continue;
                    }
                    var b = t + made.length * P.each, sw = L.width, sh = L.height, k = Math.min(c.width * P.fit / sw, c.height * P.fit / sh) * 100;
                    tg(L).property("ADBE Anchor Point").setValue([sw / 2, sh / 2]);
                    tg(L).property("ADBE Scale").setValue([k, k]);
                    place(L, cx, cy);
                    L.startTime = b;
                    L.inPoint = b;
                    L.outPoint = Math.min(b + P.each, c.duration);
                    applyJob(L, P["in"], b, S, notes);
                    applyJob(L, P.out, b + P.each - P.out.dur, S, notes);
                    made.push(L);
                }
            }
            if (!made.length) return err(notes.join("；"));
            var old = c.selectedLayers;
            for (i = 0; i < old.length; i++) old[i].selected = false;
            for (i = 0; i < made.length; i++) made[i].selected = true;
            var end = t + (sc.photos ? made.length * sc.photos.each : sc.dur);
            if (end > c.duration + 0.01) notes.push("合成只有 " + f4(c.duration) + " 秒，後面會被切掉");
            return ok("已建立「" + sc.name + "」，" + made.length + " 個圖層" + (notes.length ? "（" + notes.join("；") + "）" : ""));
        });
    }

    // ---- 給 Claude 看的資訊與基本操作 ----
    function kindOf(L) {
        if (L instanceof TextLayer) return "text";
        if (L instanceof ShapeLayer) return "shape";
        if (L instanceof CameraLayer) return "camera";
        if (L instanceof LightLayer) return "light";
        if (L.nullLayer) return "null";
        if (L.adjustmentLayer) return "adjustment";
        if (L.source instanceof CompItem) return "precomp";
        try { if (L.source.mainSource instanceof SolidSource) return "solid"; } catch (e) {}
        return L.hasVideo ? "footage" : "audio";
    }
    function info(limit) {
        var c = comp();
        if (!c) return ok(json({ comp: null, project: app.project && app.project.file ? app.project.file.displayName : null }));
        var ls = [], n = Math.min(c.numLayers, limit || 60);
        for (var i = 1; i <= n; i++) {
            var L = c.layer(i), o = { index: i, name: L.name, type: kindOf(L), "in": L.inPoint, out: L.outPoint, selected: L.selected };
            if (L.locked) o.locked = true;
            if (!L.enabled) o.hidden = true;
            if (L.threeDLayer) o.threeD = true;
            try {
                if (o.type === "text") o.text = String(L.property("ADBE Text Properties").property("ADBE Text Document").value.text).slice(0, 120);
                if (isAV(L)) { var q = pos(L); o.position = [q[0], q[1]]; o.scale = tg(L).property("ADBE Scale").value.slice(0, 2); }
                var names = ["position", "posX", "posY", "scale", "rotation", "opacity"], ks = {}, has = false;
                for (var j = 0; j < names.length; j++) {
                    var p = null;
                    try { p = propByName(L, names[j]); if (p && p.numKeys) { ks[names[j]] = p.numKeys; has = true; } } catch (e1) {}
                }
                if (has) o.keyframes = ks;
                var pr = L.property("ADBE Effect Parade"), fx = [];
                for (j = 1; pr && j <= pr.numProperties; j++) fx.push(pr.property(j).name);
                if (fx.length) o.effects = fx;
            } catch (e) {}
            ls.push(o);
        }
        return ok(json({ comp: { name: c.name, width: c.width, height: c.height, fps: c.frameRate, duration: c.duration, time: c.time, layerCount: c.numLayers }, layers: ls }));
    }
    // list：圖層編號或名稱
    function select(list) {
        var c = comp();
        if (!c) return err(NOCOMP);
        var hit = [], i, j;
        for (i = 0; i < list.length; i++) {
            var f = [];
            if (typeof list[i] === "number") { if (list[i] >= 1 && list[i] <= c.numLayers) f.push(c.layer(list[i])); }
            else for (j = 1; j <= c.numLayers; j++) if (c.layer(j).name === list[i]) f.push(c.layer(j));
            if (!f.length) return err("找不到圖層：" + list[i]);
            hit = hit.concat(f);
        }
        for (i = 1; i <= c.numLayers; i++) if (c.layer(i).selected) c.layer(i).selected = false;
        for (i = 0; i < hit.length; i++) hit[i].selected = true;
        return ok("已選取 " + hit.length + " 個圖層");
    }
    function setTime(t) {
        var c = comp();
        if (!c) return err(NOCOMP);
        c.time = Math.max(0, Math.min(c.duration - c.frameDuration, t));
        return ok("時間指標在 " + f4(c.time) + " 秒");
    }
    // 直接打關鍵影格：prop 限 position／scale／rotation／opacity，curve 是正規化的關鍵影格
    function setKeys(prop, keys, curve) {
        var c = comp();
        if (!c) return err(NOCOMP);
        var ls = selected(c, true);
        if (!ls.length) return err("請先選取圖層");
        return run("關鍵影格 " + prop, function () {
            for (var i = 0; i < ls.length; i++) {
                var L = ls[i], p = propByName(L, prop);
                if (L.locked) return err("「" + L.name + "」鎖定了");
                if (prop === "position" && p.dimensionsSeparated) return err("「" + L.name + "」的位置已分離尺寸");
                var cur = p.value, vals = [];
                for (var k = 0; k < keys.length; k++) {
                    var v = keys[k].v;
                    if (isArr(cur)) {
                        if (!isArr(v)) v = [v, v];
                        v = v.slice(0, cur.length);
                        for (var z = v.length; z < cur.length; z++) v.push(cur[z]);
                    } else if (isArr(v)) v = v[0];
                    vals.push(v);
                }
                if (keys.length === 1) { p.setValueAtTime(keys[0].t, vals[0]); continue; }
                for (k = p.numKeys; k >= 1; k--) {
                    var kt = p.keyTime(k);
                    if (kt > keys[0].t - 0.002 && kt < keys[keys.length - 1].t + 0.002) p.removeKey(k);
                }
                for (k = 1; k < keys.length; k++) {
                    var idx, back = k > 1 ? p.keyInTemporalEase(p.nearestKeyIndex(keys[k - 1].t)) : null;
                    writeKeys(p, vals[k - 1], vals[k], curve, keys[k - 1].t, keys[k].t - keys[k - 1].t);
                    if (back) {                             // 中間的關鍵影格保留前一段的進入速度
                        idx = p.nearestKeyIndex(keys[k - 1].t);
                        p.setTemporalEaseAtKey(idx, back, p.keyOutTemporalEase(idx));
                    }
                }
            }
            return ok("已在 " + ls.length + " 個圖層的 " + prop + " 打了 " + keys.length + " 個關鍵影格");
        });
    }
    function shot(path, t) {
        var c = comp();
        if (!c) return err(NOCOMP);
        try {
            var f = new File(path);
            if (f.exists) f.remove();
            c.saveFrameToPng(t === null ? c.time : Math.max(0, Math.min(c.duration - c.frameDuration, t)), f);
            return ok("saving");
        } catch (e) { return err("存不了畫面：" + e.toString()); }
    }
    function undo() {
        app.executeCommand(16);
        return ok("已復原上一步");
    }

    return { kit: { ok: ok, err: err, run: run, comp: comp, tg: tg, isAV: isAV, writeKeys: writeKeys, applyJob: applyJob, restore: restore, xy: function (p) { return [p[0], p[1]]; } },
             ping: function () { return ok("motion"); }, apply: apply, remove: removeMotion, curve: applyCurve, scene: scene,
             info: info, select: select, setTime: setTime, setKeys: setKeys, shot: shot, undo: undo };
})();
// AE 2027 的 $.evalFile 會把變數留在呼叫它的函式裡，所以要明確放到全域
$.global.FXLabMotion = FXLabMotion;
