/*
 * FX Lab \u2014 1.7 \u65b0\u6548\u679c\uff08\u4e3b\u6a5f\u7aef\uff09\uff0c\u7531 js/extratab.js \u7b2c\u4e00\u6b21\u4f7f\u7528\u6642\u8f09\u5165\u3002
 * \u4f86\u6e90\uff1aSkill \u7d20\u6750\u5eab\u88e1\u5176\u4ed6\u8edf\u9ad4\u7684\u6548\u679c\uff0c\u6539\u7528 AE \u5167\u5efa\u529f\u80fd\u91cd\u73fe\u3002
 * \u7279\u6548\uff0f\u5716\u5c64\u540d\u7a31\u90fd\u7528 "FXLab \u00b7 " \u958b\u982d\u3001\u8868\u9054\u5f0f\u7528 "// FX Lab: " \u958b\u982d\uff0c
 * \u6240\u4ee5\u9762\u677f\u5e95\u90e8\u300c\u79fb\u9664\u9078\u53d6\u5716\u5c64\u7684 FX Lab \u7279\u6548\u8207\u8868\u9054\u5f0f\u300d\u4e5f\u6e05\u5f97\u6389\u3002
 * ES3\uff1a\u6c92\u6709 forEach / JSON\u3002\u56de\u50b3 "ok|\u8a0a\u606f" \u6216 "error|\u8a0a\u606f"\u3002
 */
var FXLabExtra = (function () {
    var PREFIX = "FXLab \u00B7 ";
    var MARK = "// FX Lab: ";

    // AE 裡文字、形狀圖層不算 AVLayer，所以改成「不是攝影機、不是燈光」
    function isAV(L) { return !(L instanceof CameraLayer) && !(L instanceof LightLayer); }
    function ok(m) { return "ok|" + m; }
    function err(m) { return "error|" + m; }
    function run(label, fn) {
        var res;
        app.beginUndoGroup("FX Lab: " + label);
        try { res = fn(); } catch (e) { res = err((e.line ? "\u7b2c " + e.line + " \u884c\uff1a" : "") + e.toString()); }
        try { app.endUndoGroup(); } catch (e2) {}
        return res;
    }
    function comp() {
        var c = app.project && app.project.activeItem;
        return (c && c instanceof CompItem) ? c : null;
    }
    function selAV(c) {
        var out = [], s = c.selectedLayers;
        for (var i = 0; i < s.length; i++) if (isAV(s[i])) out.push(s[i]);
        return out;
    }
    function q(s) { return '"' + String(s).replace(/\\/g, "\\\\").replace(/"/g, '\\"').replace(/\r/g, "\\r").replace(/\n/g, "\\n").replace(/\u2028/g, "\\u2028").replace(/\u2029/g, "\\u2029") + '"'; }
    function findFx(L, name) {
        var p = L.property("ADBE Effect Parade");
        for (var i = 1; i <= p.numProperties; i++) if (p.property(i).name === name) return p.property(i);
        return null;
    }
    function getFx(L, match, name, create) {
        var fx = findFx(L, name);
        if (fx || !create) return fx;
        var p = L.property("ADBE Effect Parade");
        if (!p.canAddProperty(match)) return null;
        p.addProperty(match).name = name;
        return findFx(L, name);
    }
    // \u4f9d\u7d22\u5f15\u6216\u82f1\u6587\u540d\u7a31\u8a2d\u5b9a\u53c3\u6578\uff08\u82f1\u6587\u7248 AE \u7528\u540d\u7a31\u6700\u6e96\uff1b\u540d\u7a31\u627e\u4e0d\u5230\u518d\u7528\u7d22\u5f15\uff09
    function setP(fx, keys, v) {
        if (!fx) return false;
        if (!(keys instanceof Array)) keys = [keys];
        for (var i = 0; i < keys.length; i++) {
            try {
                var p = fx.property(keys[i]);
                if (!p) continue;
                if (p.numKeys > 0) p.setValueAtTime(comp().time, v); else p.setValue(v);
                return true;
            } catch (e) {}
        }
        return false;
    }
    function setE(prop, code, tag) {
        try { if (prop && prop.canSetExpression) { prop.expression = MARK + tag + "\n" + code; return true; } } catch (e) {}
        return false;
    }
    function layerByName(c, name) {
        for (var i = 1; i <= c.numLayers; i++) if (c.layer(i).name === name) return c.layer(i);
        return null;
    }
    function ensureSlider(L, name, v) {
        var fx = getFx(L, "ADBE Slider Control", name, true);
        if (fx) setP(fx, 1, v);
        return fx;
    }
    function makeAdjust(c, label) {
        var top = null, s = c.selectedLayers;
        for (var i = 0; i < s.length; i++) if (!top || s[i].index < top.index) top = s[i];
        var a = c.layers.addSolid([1, 1, 1], PREFIX + label, c.width, c.height, c.pixelAspect, c.duration);
        a.adjustmentLayer = true; a.label = 9;
        if (top) a.moveBefore(top);
        return a;
    }
    function selectOnly(c, L) {
        var s = c.selectedLayers;
        for (var i = 0; i < s.length; i++) s[i].selected = false;
        L.selected = true;
    }
    function transformOf(L) { return L.property("ADBE Transform Group"); }

    // =====================================================================
    // 1. \u985e\u6bd4\u6383\u63cf\u7dda\uff1a\u8abf\u6574\u5716\u5c64\uff08\u92b3\u5229\u5316\u3001\u9846\u7c92\u3001\u93e1\u982d\u8b8a\u5f62\u3001\u6697\u89d2\u3001\u67d4\u5149\uff09\uff0b\u9ed1\u8272\u6383\u63cf\u7dda\u5716\u5c64
    // =====================================================================
    function analogLayers(c, create) {
        var adj = layerByName(c, PREFIX + "\u985e\u6bd4\u756b\u9762"), lines = layerByName(c, PREFIX + "\u6383\u63cf\u7dda");
        if (create && !adj) adj = makeAdjust(c, "\u985e\u6bd4\u756b\u9762");
        if (create && !lines) {
            lines = c.layers.addSolid([0, 0, 0], PREFIX + "\u6383\u63cf\u7dda", c.width, c.height + 64, c.pixelAspect, c.duration);
            lines.label = 9;
            lines.blendingMode = BlendingMode.MULTIPLY;
            lines.moveBefore(adj);
        }
        return { adj: adj, lines: lines };
    }
    function analogSet(c, p, create) {
        var L = analogLayers(c, create);
        if (!L.adj || !L.lines) return 0;
        var a = L.adj;
        setP(getFx(a, "ADBE Sharpen", PREFIX + "\u985e\u6bd4 \u92b3\u5229", create), 1, p.sharp);
        var nz = getFx(a, "ADBE Noise", PREFIX + "\u985e\u6bd4 \u9846\u7c92", create);
        setP(nz, 1, p.grain); setP(nz, 2, 0);
        setP(getFx(a, "ADBE Optics Compensation", PREFIX + "\u985e\u6bd4 \u93e1\u982d\u8b8a\u5f62", create), 1, p.distort);
        var vg = getFx(a, "CC Vignette", PREFIX + "\u985e\u6bd4 \u6697\u89d2", create);
        setP(vg, ["Amount", 1], p.vig);
        var gl = getFx(a, "ADBE Glo2", PREFIX + "\u985e\u6bd4 \u67d4\u5149", create);
        if (create) { setP(gl, 2, 65); setP(gl, 3, 25); }
        setP(gl, 4, p.bloom);
        var vb = getFx(L.lines, "ADBE Venetian Blinds", PREFIX + "\u6383\u63cf\u7dda", create);
        setP(vb, 1, 50); setP(vb, 2, p.angle); setP(vb, 3, p.spacing); setP(vb, 4, Math.max(0, p.spacing * 0.3));
        try { transformOf(L.lines).property("ADBE Opacity").setValue(p.lineOp); } catch (e) {}
        setE(transformOf(L.lines).property("ADBE Position"),
             "w = " + (p.spacing * 2) + ";\n[value[0], value[1] - 32 + (time * " + p.roll + ") % w]", "\u985e\u6bd4\u6383\u63cf\u7dda");
        return 1;
    }

    // =====================================================================
    // 2. \u7db2\u9ede\uff08CC Ball Action\uff09
    // =====================================================================
    function halftoneSet(L, p, create) {
        var n = 0;
        if (p.mono) {
            var t = getFx(L, "ADBE Tint", PREFIX + "\u7db2\u9ede \u55ae\u8272", create);
            if (t && create) { setP(t, 1, [0.08, 0.07, 0.07]); setP(t, 2, [1, 1, 1]); }
            setP(t, 3, 100);
        }
        var b = getFx(L, "CC Ball Action", PREFIX + "\u7db2\u9ede", create);
        if (b) {
            setP(b, ["Grid Spacing", 6], p.spacing);
            setP(b, ["Ball Size", 7], p.size);
            n++;
        }
        return n;
    }

    // =====================================================================
    // 3. RGB \u8272\u5f69\u5206\u96e2\uff1a\u539f\u5716\u5c64\u53ea\u7559\u7da0\uff0c\u8907\u88fd\u5169\u5c64\u53ea\u7559\u7d05\uff0f\u85cd\uff0c\u7528 Add \u758a\u56de\u53bb\u4e26\u932f\u958b
    // =====================================================================
    var MIX = { R: [["Green-Green", 6], ["Blue-Blue", 11]], G: [["Red-Red", 1], ["Blue-Blue", 11]], B: [["Red-Red", 1], ["Green-Green", 6]] };
    function isolate(L, ch) {
        var fx = getFx(L, "ADBE CHANNEL MIXER", PREFIX + "RGB \u53ea\u7559" + ch, true);
        if (!fx) return false;
        for (var i = 0; i < MIX[ch].length; i++) setP(fx, MIX[ch][i], 0);
        return true;
    }
    function linkRGB(dup, src, sign, ch) {
        var o = "o = thisComp.layer(" + q(src.name) + ");\n";
        var off = o + "d = o.effect(" + q(PREFIX + "RGB \u5206\u96e2\u8ddd\u96e2") + ")(1);\n" +
            "a = degreesToRadians(o.effect(" + q(PREFIX + "RGB \u5206\u96e2\u89d2\u5ea6") + ")(1));\n" +
            "j = o.effect(" + q(PREFIX + "RGB \u6296\u52d5") + ")(1);\n" +
            "posterizeTime(12);\nd = (d + random(-j, j)) * " + sign + ";\n";
        var T = transformOf(dup), tag = "RGB " + ch;
        function link(prop, path) { setE(prop, "try { thisComp.layer(" + q(src.name) + ")" + path + "; } catch (e) { value; }", tag); }
        var P = T.property("ADBE Position");
        if (P.dimensionsSeparated) {
            setE(T.property("ADBE Position_0"), "try {\n" + off + "o.transform.xPosition + Math.cos(a) * d;\n} catch (e) { value; }", tag);
            setE(T.property("ADBE Position_1"), "try {\n" + off + "o.transform.yPosition + Math.sin(a) * d;\n} catch (e) { value; }", tag);
        } else {
            setE(P, "try {\n" + off + "p = o.transform.position;\nv = [p[0] + Math.cos(a) * d, p[1] + Math.sin(a) * d];\n" +
                 "(p.length > 2) ? [v[0], v[1], p[2]] : v;\n} catch (e) { value; }", tag);
        }
        link(T.property("ADBE Anchor Point"), ".transform.anchorPoint");
        link(T.property("ADBE Scale"), ".transform.scale");
        link(T.property("ADBE Opacity"), ".transform.opacity");
        if (src.threeDLayer) {
            link(T.property("ADBE Orientation"), ".transform.orientation");
            link(T.property("ADBE Rotate X"), ".transform.xRotation");
            link(T.property("ADBE Rotate Y"), ".transform.yRotation");
            link(T.property("ADBE Rotate Z"), ".transform.zRotation");
        } else {
            link(T.property("ADBE Rotate Z"), ".transform.rotation");
        }
    }
    function rgbApply(c, p) {
        var Ls = selAV(c);
        if (!Ls.length) return err("\u8acb\u5148\u9078\u53d6\u8981\u505a RGB \u5206\u96e2\u7684\u5716\u5c64");
        var n = 0;
        for (var i = 0; i < Ls.length; i++) {
            var L = Ls[i];
            if (L.name.indexOf(PREFIX + "RGB ") === 0) continue;
            if (findFx(L, PREFIX + "RGB \u53ea\u7559G")) { rgbUpdate(L, p); n++; continue; }
            ensureSlider(L, PREFIX + "RGB \u5206\u96e2\u8ddd\u96e2", p.dist);
            ensureSlider(L, PREFIX + "RGB \u5206\u96e2\u89d2\u5ea6", p.angle);
            ensureSlider(L, PREFIX + "RGB \u6296\u52d5", p.jitter);
            var r = L.duplicate(), b = L.duplicate();
            r.name = PREFIX + "RGB R \u00b7 " + L.name; b.name = PREFIX + "RGB B \u00b7 " + L.name;
            r.blendingMode = BlendingMode.ADD; b.blendingMode = BlendingMode.ADD;
            r.label = 11; b.label = 11;
            // \u8907\u88fd\u51fa\u4f86\u7684\u5716\u5c64\u4e0d\u9700\u8981\u539f\u5716\u5c64\u7684\u63a7\u5236\u6ed1\u687f
            var rm = [PREFIX + "RGB \u5206\u96e2\u8ddd\u96e2", PREFIX + "RGB \u5206\u96e2\u89d2\u5ea6", PREFIX + "RGB \u6296\u52d5"];
            for (var k = 0; k < rm.length; k++) { var f1 = findFx(r, rm[k]); if (f1) f1.remove(); var f2 = findFx(b, rm[k]); if (f2) f2.remove(); }
            isolate(L, "G"); isolate(r, "R"); isolate(b, "B");
            linkRGB(r, L, -1, "R"); linkRGB(b, L, 1, "B");
            n++;
        }
        return ok("RGB \u5206\u96e2\u5df2\u5957\u7528\u5230 " + n + " \u500b\u5716\u5c64\u3002\u4e4b\u5f8c\u9078\u539f\u5716\u5c64\uff0c\u5728\u6548\u679c\u63a7\u5236\u9805\u8abf\u300cRGB \u5206\u96e2\u8ddd\u96e2\u300d");
    }
    function rgbUpdate(L, p) {
        setP(findFx(L, PREFIX + "RGB \u5206\u96e2\u8ddd\u96e2"), 1, p.dist);
        setP(findFx(L, PREFIX + "RGB \u5206\u96e2\u89d2\u5ea6"), 1, p.angle);
        setP(findFx(L, PREFIX + "RGB \u6296\u52d5"), 1, p.jitter);
    }

    // =====================================================================
    // 4. \u7acb\u9ad4\u66f8\u7ffb\u958b\uff1a\u9328\u9ede\u79fb\u5230\u647a\u7dda\uff0c3D \u65cb\u8f49\u5f9e\u5e73\u8eba\u8f49\u5230\u7acb\u8d77\uff08\u53ef\u932f\u958b\uff09
    // =====================================================================
    function popupApply(c, p) {
        var Ls = selAV(c);
        if (!Ls.length) return err("\u8acb\u5148\u9078\u53d6\u8981\u7ffb\u958b\u7684\u5716\u5c64\uff08\u4e00\u5c64\u4e00\u500b\u7d19\u7247\uff0c\u7167\u9078\u53d6\u9806\u5e8f\u932f\u958b\uff09");
        var warn = 0, n = 0, t0 = c.time;
        for (var i = 0; i < Ls.length; i++) {
            var L = Ls[i], T = transformOf(L);
            try { if (!L.threeDLayer) L.threeDLayer = true; } catch (e) { continue; }
            var r = L.sourceRectAtTime(c.time, false);
            var A = T.property("ADBE Anchor Point"), P = T.property("ADBE Position"), S = T.property("ADBE Scale");
            var oa = A.value, na;
            if (p.mode === "page") na = [r.left, r.top + r.height / 2, oa[2] || 0];
            else na = [r.left + r.width / 2, r.top + r.height, oa[2] || 0];
            var movable = A.numKeys === 0 && !A.expressionEnabled;
            var posFree = !P.dimensionsSeparated ? (P.numKeys === 0 && !P.expressionEnabled) : false;
            if (movable && posFree) {
                var s = S.value, pv = P.value;
                var dx = (na[0] - oa[0]) * s[0] / 100, dy = (na[1] - oa[1]) * s[1] / 100;
                A.setValue(na);
                P.setValue([pv[0] + dx, pv[1] + dy, pv[2] || 0]);
            } else { warn++; }
            var rot = (p.mode === "page") ? T.property("ADBE Rotate Y") : T.property("ADBE Rotate X");
            var other = (p.mode === "page") ? T.property("ADBE Rotate X") : T.property("ADBE Rotate Y");
            try { if (other.expression.indexOf(MARK + "\u7acb\u9ad4\u66f8\u7ffb\u958b") === 0) other.expression = ""; } catch (e) {}
            var from = (p.mode === "page") ? -Math.abs(p.angle) * 2 : -Math.abs(p.angle);
            var code = "t0 = " + (t0 + i * p.delay).toFixed(3) + "; d = " + p.dur + "; a = " + from + "; o = " + p.over + ";\n" +
                "k = clamp((time - t0) / d, 0, 1);\nc = 1.70158 * o;\n" +
                "v = (k >= 1) ? 1 : 1 + (c + 1) * Math.pow(k - 1, 3) + c * Math.pow(k - 1, 2);\n" +
                "value + a * (1 - v)";
            setE(rot, code, "\u7acb\u9ad4\u66f8\u7ffb\u958b");
            n++;
        }
        var msg = "\u5df2\u8a2d\u5b9a " + n + " \u500b\u5716\u5c64\uff0c\u5f9e\u76ee\u524d\u6642\u9593\u958b\u59cb\u7ffb\u958b";
        if (warn) msg += "\uff08" + warn + " \u500b\u5716\u5c64\u7684\u4f4d\u7f6e\u6216\u9328\u9ede\u6709\u95dc\u9375\u5f71\u683c\uff0c\u6c92\u6709\u79fb\u52d5\u9328\u9ede\uff0c\u8ef8\u5fc3\u53ef\u80fd\u4e0d\u5728\u908a\u4e0a\uff09";
        return ok(msg);
    }

    // =====================================================================
    // 5. \u526a\u7d19\u98a8\uff1a\u6495\u908a\uff0b\u7acb\u9ad4\u9670\u5f71\uff0b\u7d19\u7d0b\u9846\u7c92\uff08\u53ef\u9078\u5b9a\u683c\u6296\u52d5\uff09
    // =====================================================================
    function papercutSet(L, p, create) {
        var re = getFx(L, "ADBE Roughen Edges", PREFIX + "\u526a\u7d19 \u6495\u908a", create);
        if (!re) return 0;
        if (create) setP(re, 1, 3);
        setP(re, 3, p.rough);
        if (p.jitter > 0) setE(re.property(10), "posterizeTime(" + p.jitter + ");\ntime * 400", "\u526a\u7d19\u98a8");
        else { try { re.property(10).expression = ""; } catch (e) {} }
        var ds = getFx(L, "ADBE Drop Shadow", PREFIX + "\u526a\u7d19 \u9670\u5f71", create);
        if (ds) {
            setP(ds, 1, [0.09, 0.07, 0.06]); setP(ds, 2, Math.round(p.shadow * 2.55));
            setP(ds, 3, 135); setP(ds, 4, p.depth); setP(ds, 5, p.depth * 1.6);
        }
        var nz = getFx(L, "ADBE Noise", PREFIX + "\u526a\u7d19 \u7d19\u7d0b", create);
        setP(nz, 1, p.grain); setP(nz, 2, 0);
        return 1;
    }

    // =====================================================================
    // 6. \u6c34\u9762\u5012\u5f71\uff1a\u8907\u88fd\u4e00\u5c64\u7ffb\u8f49\u5230\u4e0b\u65b9\uff0c\u6ce2\u6d6a\u3001\u6a21\u7cca\u3001\u67d3\u8272\u3001\u6f38\u6de1
    // =====================================================================
    function reflectApply(c, p) {
        var Ls = selAV(c);
        if (!Ls.length) return err("\u8acb\u5148\u9078\u53d6\u8981\u505a\u5012\u5f71\u7684\u5716\u5c64");
        var n = 0, made = [];
        for (var i = 0; i < Ls.length; i++) {
            var L = Ls[i];
            if (L.name.indexOf(PREFIX) === 0) continue;
            var R = L.duplicate();
            made.push(R);
            R.name = PREFIX + "\u6c34\u9762\u5012\u5f71 \u00b7 " + L.name;
            R.moveAfter(L);
            R.label = 14;
            // \u6e05\u6389\u5f9e\u539f\u5716\u5c64\u8907\u88fd\u4f86\u7684\u95dc\u9375\u5f71\u683c\uff0c\u6539\u7528\u8868\u9054\u5f0f\u8ddf\u8457\u539f\u5716\u5c64
            var T = transformOf(R), names = ["ADBE Anchor Point", "ADBE Position", "ADBE Scale", "ADBE Rotate Z", "ADBE Opacity"];
            for (var k = 0; k < names.length; k++) {
                var pr = T.property(names[k]);
                try { while (pr.numKeys > 0) pr.removeKey(1); } catch (e) {}
            }
            var o = "o = thisComp.layer(" + q(L.name) + ");\nr = o.sourceRectAtTime(time, false);\n";
            setE(T.property("ADBE Anchor Point"), "try {\nr = sourceRectAtTime(time, false);\n[r.left + r.width / 2, r.top + r.height];\n} catch (e) { value; }", "\u6c34\u9762\u5012\u5f71");
            var posCode = "try {\n" + o + "a = o.transform.anchorPoint; s = o.transform.scale; p = o.transform.position;\n" +
                "v = [p[0] + (r.left + r.width / 2 - a[0]) * s[0] / 100, p[1] + (r.top + r.height - a[1]) * s[1] / 100 + " + p.gap + "];\n" +
                "(value.length > 2) ? [v[0], v[1], value[2]] : v;\n} catch (e) { value; }";
            if (T.property("ADBE Position").dimensionsSeparated) {
                try { T.property("ADBE Position").dimensionsSeparated = false; } catch (e) {}
            }
            setE(T.property("ADBE Position"), posCode, "\u6c34\u9762\u5012\u5f71");
            setE(T.property("ADBE Scale"), "try {\ns = thisComp.layer(" + q(L.name) + ").transform.scale;\n" +
                 "v = [s[0], -s[1] * " + (p.squash / 100) + "];\n(value.length > 2) ? [v[0], v[1], value[2]] : v;\n} catch (e) { value; }", "\u6c34\u9762\u5012\u5f71");
            try { T.property("ADBE Rotate Z").expression = ""; T.property("ADBE Rotate Z").setValue(0); } catch (e) {}
            setE(T.property("ADBE Opacity"), "try { thisComp.layer(" + q(L.name) + ").transform.opacity * " + (p.opacity / 100) + "; } catch (e) { value; }", "\u6c34\u9762\u5012\u5f71");
            reflectFx(R, p, true);
            // \u9060\u7aef\u6f38\u6de1\uff1a\u906e\u8272\u7247\u84cb\u4f4f\u9760\u8fd1\u6c34\u9762\u7684\u90e8\u5206\uff0c\u9060\u7aef\u7fbd\u5316
            var r = L.sourceRectAtTime(c.time, false), feather = r.height * p.fade / 100;
            try {
                var m = R.property("ADBE Mask Parade").addProperty("ADBE Mask Atom");
                m.name = PREFIX + "\u5012\u5f71\u6f38\u6de1";
                var sh = new Shape(), top = r.top + r.height * (1 - p.length / 100), bot = r.top + r.height + feather;
                sh.vertices = [[r.left - 200, top], [r.left + r.width + 200, top], [r.left + r.width + 200, bot], [r.left - 200, bot]];
                sh.closed = true;
                m.property("ADBE Mask Shape").setValue(sh);
                m.property("ADBE Mask Feather").setValue([0, feather]);
            } catch (e) {}
            n++;
        }
        if (made.length) {
            var cur = c.selectedLayers;
            for (var z = 0; z < cur.length; z++) cur[z].selected = false;
            for (z = 0; z < made.length; z++) made[z].selected = true;   // \u9078\u53d6\u5012\u5f71\uff0c\u9762\u677f\u6ed1\u687f\u624d\u8abf\u5f97\u5230
        }
        return ok("\u5df2\u5efa\u7acb " + n + " \u500b\u5012\u5f71\uff08\u5df2\u9078\u53d6\uff09\uff0c\u6703\u81ea\u52d5\u8ddf\u8457\u539f\u5716\u5c64\u79fb\u52d5");
    }
    function reflectFx(R, p, create) {
        var w = getFx(R, "ADBE Wave Warp", PREFIX + "\u5012\u5f71 \u6ce2\u6d6a", create);
        if (w) { if (create) { setP(w, 1, 1); setP(w, 4, 0); } setP(w, 2, p.wave); setP(w, 3, 70); setP(w, 5, p.speed); }
        var b = getFx(R, "ADBE Gaussian Blur 2", PREFIX + "\u5012\u5f71 \u6a21\u7cca", create);
        if (b) { setP(b, 1, p.blur); setP(b, 3, 1); }
        var t = getFx(R, "ADBE Tint", PREFIX + "\u5012\u5f71 \u6c34\u8272", create);
        if (t) { setP(t, 1, [0.04, 0.08, 0.12]); setP(t, 2, p.color); setP(t, 3, p.tint); }
        if (p.pixel > 0) {
            var mo = getFx(R, "ADBE Mosaic", PREFIX + "\u5012\u5f71 \u50cf\u7d20", true);
            setP(mo, 1, Math.max(2, Math.round(R.width / p.pixel))); setP(mo, 2, Math.max(2, Math.round(R.height / p.pixel)));
        } else { var old = findFx(R, PREFIX + "\u5012\u5f71 \u50cf\u7d20"); if (old) old.remove(); }
    }

    // =====================================================================
    // 7. \u885d\u64ca\u74b0\uff1a\u5f62\u72c0\u5716\u5c64\u5713\u74b0\u5411\u5916\u64f4\u6563\u3001\u8b8a\u7d30\u3001\u6de1\u51fa\uff0c\u52a0\u5149\u6688\uff08\u53ef\u591a\u5708\uff09
    // =====================================================================
    function shockApply(c, p) {
        var s = selAV(c), pos = [c.width / 2, c.height / 2];
        if (s.length) { try { var v = transformOf(s[0]).property("ADBE Position").value; pos = [v[0], v[1]]; } catch (e) {} }
        var made = [];
        for (var i = 0; i < p.count; i++) {
            var L = c.layers.addShape();
            L.name = PREFIX + "\u885d\u64ca\u74b0 " + (i + 1);
            L.label = 9;
            L.blendingMode = BlendingMode.ADD;
            var g = L.property("ADBE Root Vectors Group").addProperty("ADBE Vector Group");
            var ct = g.property("ADBE Vectors Group");
            ct.addProperty("ADBE Vector Shape - Ellipse").property("ADBE Vector Ellipse Size").setValue([100, 100]);
            var st = ct.addProperty("ADBE Vector Graphic - Stroke");
            st.property("ADBE Vector Stroke Color").setValue(p.color);
            var T = transformOf(L);
            T.property("ADBE Position").setValue(pos);
            var start = c.time + i * p.gap;
            L.inPoint = Math.min(start, c.duration - 0.05);
            L.outPoint = Math.min(start + p.dur, c.duration);
            var tk = "t = clamp((time - inPoint) / " + p.dur + ", 0, 1);\n";
            setE(T.property("ADBE Scale"), tk + "k = 1 - Math.pow(1 - t, 3);\nv = " + (p.size * (1 - i * 0.18)) + " * k;\n[v, v]", "\u885d\u64ca\u74b0");
            setE(T.property("ADBE Opacity"), tk + "linear(t, 0.45, 1, 100, 0)", "\u885d\u64ca\u74b0");
            setE(st.property("ADBE Vector Stroke Width"),
                 tk + "s = Math.max(thisLayer.transform.scale[0] / 100, 0.01);\n" + p.width + " * (1 - t) / s", "\u885d\u64ca\u74b0");
            var gl = getFx(L, "ADBE Glo2", PREFIX + "\u885d\u64ca\u74b0 \u5149\u6688", true);
            setP(gl, 2, 30); setP(gl, 3, 30); setP(gl, 4, p.glow);
            made.push(L);
        }
        if (made.length) selectOnly(c, made[0]);
        return ok("\u5df2\u5728\u76ee\u524d\u6642\u9593\u5efa\u7acb " + made.length + " \u5708\u885d\u64ca\u74b0" + (s.length ? "\uff08\u4f4d\u7f6e\u5728\u9078\u53d6\u5716\u5c64\u4e0a\uff09" : "\uff08\u756b\u9762\u4e2d\u592e\uff09"));
    }

    // =====================================================================
    // \u79fb\u9664\u67d0\u4e00\u985e\u65b0\u589e\u7684\u5716\u5c64\uff0f\u7279\u6548\uff08\u6574\u500b\u5408\u6210\uff09
    // =====================================================================
    function removeKind(kind) {
        var c = comp();
        if (!c) return err("\u8acb\u5148\u958b\u555f\u4e00\u500b\u5408\u6210");
        return run("\u79fb\u9664 " + kind, function () {
            var heads = { analog: ["\u985e\u6bd4\u756b\u9762", "\u6383\u63cf\u7dda"], rgb: ["RGB "], reflect: ["\u6c34\u9762\u5012\u5f71"], shock: ["\u885d\u64ca\u74b0"] }[kind] || [];
            var n = 0, i, k;
            for (i = c.numLayers; i >= 1; i--) {
                var L = c.layer(i);
                for (k = 0; k < heads.length; k++) {
                    if (L.name.indexOf(PREFIX + heads[k]) === 0) { if (!L.locked) { L.remove(); n++; } break; }
                }
            }
            if (kind === "rgb") {
                for (i = 1; i <= c.numLayers; i++) {
                    var P = c.layer(i).property("ADBE Effect Parade");
                    if (!P) continue;
                    for (k = P.numProperties; k >= 1; k--) if (P.property(k).name.indexOf(PREFIX + "RGB") === 0) { P.property(k).remove(); n++; }
                }
            }
            return ok("\u5df2\u79fb\u9664 " + n + " \u500b\u9805\u76ee");
        });
    }

    // =====================================================================
    // \u5916\u639b\u5075\u6e2c\uff1aScriptUI Panels\u3001Scripts\u3001\u4f7f\u7528\u8005\u8173\u672c\u8cc7\u6599\u593e\u3001CEP \u64f4\u5145\u8cc7\u6599\u593e
    // =====================================================================
    function scanScripts() {
        var out = [], seen = {};
        function add(n) { n = File.decode(n).toLowerCase(); if (!seen[n]) { seen[n] = true; out.push(n); } }
        function walk(f, depth, scriptsOnly) {
            if (depth > 4 || !f || !f.exists) return;
            var items = f.getFiles();
            if (!items) return;
            for (var i = 0; i < items.length; i++) {
                var it = items[i];
                if (it instanceof Folder) { add(it.name); walk(it, depth + 1, scriptsOnly); }
                else if (!scriptsOnly || /\.(jsx|jsxbin|ffx)$/i.test(it.name)) add(it.name);
            }
        }
        var roots = [];
        try { roots.push([new Folder(Folder.appPackage.fsName + "/Scripts"), true]); } catch (e) {}
        try { roots.push([new Folder(Folder.userData.fsName + "/Adobe/After Effects"), true]); } catch (e) {}
        try { roots.push([new Folder(Folder.appPackage.fsName + "/Presets"), true]); } catch (e) {}
        try {
            var docs = new Folder(Folder.myDocuments.fsName + "/Adobe");
            if (docs.exists) {
                var dl = docs.getFiles();
                for (var di = 0; di < dl.length; di++) if (dl[di] instanceof Folder && /^After Effects/i.test(File.decode(dl[di].name))) roots.push([dl[di], true]);
            }
        } catch (e) {}
        var cepRoots = [Folder.userData.fsName + "/Adobe/CEP/extensions", "C:/Program Files (x86)/Common Files/Adobe/CEP/extensions",
                        "C:/Program Files/Common Files/Adobe/CEP/extensions", "/Library/Application Support/Adobe/CEP/extensions"];
        for (var i = 0; i < cepRoots.length; i++) {
            try { var f = new Folder(cepRoots[i]); if (f.exists) { var it = f.getFiles(); for (var j = 0; j < it.length; j++) if (it[j] instanceof Folder) add(it[j].name); } } catch (e) {}
        }
        for (var r = 0; r < roots.length; r++) { try { walk(roots[r][0], 0, roots[r][1]); } catch (e) {} }
        var s = "[";
        for (var k = 0; k < out.length; k++) s += (k ? "," : "") + q(out[k]);
        return ok(s + "]");
    }

    // =====================================================================
    // \u5c0d\u5916\u4ecb\u9762
    // =====================================================================
    function apply(id, p, useAdjust) {
        var c = comp();
        if (!c) return err("\u8acb\u5148\u958b\u555f\u4e00\u500b\u5408\u6210 (Composition)");
        var labels = { analog: "\u985e\u6bd4\u6383\u63cf\u7dda", halftone: "\u7db2\u9ede", rgb: "RGB \u5206\u96e2", popup: "\u7acb\u9ad4\u66f8\u7ffb\u958b",
                       papercut: "\u526a\u7d19\u98a8", reflect: "\u6c34\u9762\u5012\u5f71", shock: "\u885d\u64ca\u74b0" };
        return run(labels[id] || id, function () {
            if (id === "analog") { analogSet(c, p, true); selectOnly(c, layerByName(c, PREFIX + "\u985e\u6bd4\u756b\u9762")); return ok("\u5df2\u5efa\u7acb\u300c\u985e\u6bd4\u756b\u9762\u300d\u8abf\u6574\u5716\u5c64\u548c\u300c\u6383\u63cf\u7dda\u300d\u5716\u5c64"); }
            if (id === "rgb") return rgbApply(c, p);
            if (id === "popup") return popupApply(c, p);
            if (id === "reflect") return reflectApply(c, p);
            if (id === "shock") return shockApply(c, p);
            var targets = useAdjust ? [makeAdjust(c, labels[id])] : selAV(c);
            if (!targets.length) return err("\u8acb\u5148\u9078\u53d6\u81f3\u5c11\u4e00\u500b\u5716\u5c64\uff0c\u6216\u52fe\u9078\u300c\u5efa\u7acb\u8abf\u6574\u5716\u5c64\u300d");
            var n = 0;
            for (var i = 0; i < targets.length; i++) {
                if (id === "halftone") n += halftoneSet(targets[i], p, true);
                if (id === "papercut") n += papercutSet(targets[i], p, true);
            }
            if (!n) return err("\u6c92\u6709\u5957\u7528\u6210\u529f\uff08\u9019\u500b AE \u53ef\u80fd\u6c92\u6709\u9700\u8981\u7684\u5167\u5efa\u7279\u6548\uff09");
            if (useAdjust) selectOnly(c, targets[0]);
            return ok("\u5df2\u5957\u7528\u5230 " + n + " \u500b\u5716\u5c64");
        });
    }

    // \u5373\u6642\u66f4\u65b0\uff1a\u53ea\u6539\u5df2\u7d93\u5b58\u5728\u7684\uff0c\u4e0d\u65b0\u589e
    function update(id, p) {
        var c = comp();
        if (!c) return ok("skip");
        app.beginUndoGroup("FX Lab: \u8abf\u6574\u53c3\u6578");
        var n = 0;
        try {
            if (id === "analog") n = analogSet(c, p, false);
            else {
                var Ls = selAV(c);
                for (var i = 0; i < Ls.length; i++) {
                    var L = Ls[i];
                    if (id === "halftone") n += halftoneSet(L, p, false);
                    if (id === "papercut" && findFx(L, PREFIX + "\u526a\u7d19 \u6495\u908a")) n += papercutSet(L, p, false);
                    if (id === "rgb" && findFx(L, PREFIX + "RGB \u5206\u96e2\u8ddd\u96e2")) { rgbUpdate(L, p); n++; }
                    if (id === "reflect" && L.name.indexOf(PREFIX + "\u6c34\u9762\u5012\u5f71") === 0) { reflectFx(L, p, false); n++; }
                }
            }
        } catch (e) {}
        try { app.endUndoGroup(); } catch (e2) {}
        return ok(n ? "\u5df2\u66f4\u65b0" : "skip");
    }

    function openVRCompEditor() {
        var names = ["VR Comp Editor.jsx", "VR Comp Editor"];
        for (var i = 0; i < names.length; i++) {
            var id = 0;
            try { id = app.findMenuCommandId(names[i]); } catch (e) {}
            if (id) { app.executeCommand(id); return ok("\u5df2\u6253\u958b VR Comp Editor"); }
        }
        return err("\u627e\u4e0d\u5230 VR Comp Editor\uff0c\u8acb\u5f9e Window \u9078\u55ae\u6253\u958b\u300cVR Comp Editor.jsx\u300d");
    }

    return {
        ping: function () { return ok("extra"); },
        apply: apply,
        update: update,
        remove: removeKind,
        scanScripts: scanScripts,
        openVR: openVRCompEditor
    };
})();
// AE 2027 的 $.evalFile 會把變數留在呼叫它的函式裡，所以要明確放到全域
$.global.FXLabExtra = FXLabExtra;
