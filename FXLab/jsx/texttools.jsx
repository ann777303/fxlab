/*
 * FX Lab \u2014 \u6587\u5b57\u5de5\u5177\uff08\u4e3b\u6a5f\u7aef\uff09
 * \u7531 js/texttab.js \u7b2c\u4e00\u6b21\u4f7f\u7528\u6642\u7528 $.evalFile \u8f09\u5165\u3002
 * \u529f\u80fd\uff1aLRC \u532f\u5165\u6b4c\u8a5e\u3001\u6587\u5b57\u5e95\u6688\u3001\u6587\u5b57\u5167\u6697\u89d2\u3001Multiply \u5e95\u5f71\u3002
 * ES3\uff1a\u6c92\u6709 forEach / JSON\u3002\u56de\u50b3\u683c\u5f0f\u548c host.jsx \u4e00\u6a23\uff1a"ok|\u8a0a\u606f" \u6216 "error|\u8a0a\u606f"\u3002
 */
var FXLabText = (function () {
    var GLOW1 = "\u5e95\u6688_\u8cbc\u5408", GLOW2 = "\u5e95\u6688_\u64f4\u6563", GLOW_CTRL = "\u6587\u5b57\u5e95\u6688\u63a7\u5236";
    var INNER = "\u5167\u6697\u89d2", INNER_CTRL = "\u6587\u5b57\u5167\u6697\u89d2\u63a7\u5236";
    var SHADOW_TAG = " [Multiply\u5e95\u5f71]";

    function ok(m) { return "ok|" + m; }
    function err(m) { return "error|" + m; }
    function trim(s) { return String(s).replace(/^\s+|\s+$/g, ""); }

    function run(name, fn) {
        var res;
        app.beginUndoGroup(name);
        try { res = fn(); } catch (e) { res = err((e.line ? "\u7b2c " + e.line + " \u884c\uff1a" : "") + e.toString()); }
        try { app.endUndoGroup(); } catch (e2) {}
        return res;
    }

    function activeComp() {
        var c = app.project.activeItem;
        return (c && c instanceof CompItem) ? c : null;
    }

    function collectComps(root, recursive) {
        var out = [], seen = {};
        function walk(c) {
            if (!c || seen[c.id]) return;
            seen[c.id] = true; out.push(c);
            if (!recursive) return;
            for (var i = 1; i <= c.numLayers; i++) {
                var l = c.layer(i);
                if (l.source && l.source instanceof CompItem) walk(l.source);
            }
        }
        walk(root);
        return out;
    }

    // scope: "all" | "selected" | "recursive"
    function eachTextLayer(root, scope, fn, stats) {
        var comps = collectComps(root, scope === "recursive");
        for (var c = 0; c < comps.length; c++) {
            var comp = comps[c], layers = [], i;
            if (scope === "selected") {
                for (i = 0; i < comp.selectedLayers.length; i++) layers.push(comp.selectedLayers[i]);
            } else {
                for (i = 1; i <= comp.numLayers; i++) layers.push(comp.layer(i));
            }
            for (i = 0; i < layers.length; i++) {
                var L = layers[i];
                if (!(L instanceof TextLayer)) continue;
                if (L.locked) { stats.locked++; continue; }
                fn(L, comp);
            }
        }
    }

    function findFx(layer, name) {
        var p = layer.property("ADBE Effect Parade");
        for (var i = 1; i <= p.numProperties; i++) if (p.property(i).name === name) return p.property(i);
        return null;
    }

    function setExpr(prop, expr) {
        try { if (prop && prop.canSetExpression) prop.expression = expr; } catch (e) {}
    }

    function compRef(comp, ctrlName) {
        return 'comp("' + comp.name.replace(/\\/g, "\\\\").replace(/"/g, '\\"') + '").layer("' + ctrlName + '")';
    }

    function findLayer(comp, name) {
        for (var i = 1; i <= comp.numLayers; i++) if (comp.layer(i).name === name) return comp.layer(i);
        return null;
    }

    function addSlider(fx, name, val) {
        var s = fx.addProperty("ADBE Slider Control"); s.name = name; s.property(1).setValue(val); return s;
    }

    function lockedNote(stats) { return stats.locked ? "\uff08\u7565\u904e\u9396\u5b9a\u5716\u5c64 " + stats.locked + " \u500b\uff09" : ""; }

    // =====================================================================
    // 1. LRC \u532f\u5165\u6b4c\u8a5e
    // =====================================================================
    var OPACITY_EXPR = "d = 0.3;\nt = Math.min(time - inPoint, outPoint - time);\nlinear(t, 0, d, 0, 100)";

    function parseLRC(text, maxDur, lastDur) {
        var lines = text.split(/\r\n|\r|\n/), offset = 0, items = [], i, j;
        var tagRe = /\[(\d+):(\d+(?:\.\d+)?)\]/g;
        for (i = 0; i < lines.length; i++) {
            var line = lines[i];
            var off = line.match(/^\s*\[offset:\s*([+-]?\d+)\s*\]/i);
            if (off) { offset = parseInt(off[1], 10) / 1000; continue; }
            var times = [], m;
            tagRe.lastIndex = 0;
            while ((m = tagRe.exec(line)) !== null) times.push(parseInt(m[1], 10) * 60 + parseFloat(m[2]));
            if (!times.length) continue;
            var lyric = trim(line.replace(/\[[^\]]*\]/g, ""));
            for (j = 0; j < times.length; j++) items.push({ t: times[j], text: lyric });
        }
        for (i = 0; i < items.length; i++) items[i].t = Math.max(0, items[i].t - offset);
        items.sort(function (a, b) { return a.t - b.t; });
        var out = [];
        for (i = 0; i < items.length; i++) {
            if (items[i].text === "") continue;
            var end = (i + 1 < items.length) ? items[i + 1].t : items[i].t + lastDur;
            if (end - items[i].t > maxDur) end = items[i].t + maxDur;
            out.push({ start: items[i].t, end: end, text: items[i].text });
        }
        return out;
    }

    function lrcImport(cfg) {
        var comp = activeComp();
        if (!comp) return err("\u8acb\u5148\u9ede\u958b\u8981\u653e\u6b4c\u8a5e\u7684\u5408\u6210");
        var raw;
        if (cfg.text) {
            raw = cfg.text;                       // \u9762\u677f\u5df2\u7d93\u8b80\u597d\u6a94\u6848\u5167\u5bb9
        } else {
            var filter = ($.os.indexOf("Windows") >= 0) ? "LRC \u6b4c\u8a5e:*.lrc;*.txt,\u6240\u6709\u6a94\u6848:*.*" : null;
            var f = File.openDialog("\u9078\u64c7 LRC \u6b4c\u8a5e\u6a94", filter);
            if (!f) return err("\u5df2\u53d6\u6d88");
            f.encoding = "UTF-8";
            if (!f.open("r")) return err("\u7121\u6cd5\u958b\u555f\u6a94\u6848");
            raw = f.read(); f.close();
        }
        if (raw.charCodeAt(0) === 0xFEFF) raw = raw.substring(1);
        var lyrics = parseLRC(raw, cfg.maxDur || 10, 5);
        if (!lyrics.length) return err("\u6c92\u6709\u8b80\u5230\u6b4c\u8a5e\u6642\u9593\u78bc\u3002\u8acb\u78ba\u8a8d\u662f LRC \u683c\u5f0f\u4e26\u5b58\u6210 UTF-8");

        var template = null;
        if (comp.selectedLayers.length === 1 && comp.selectedLayers[0] instanceof TextLayer) template = comp.selectedLayers[0];

        return run("FX Lab \u00b7 LRC \u532f\u5165\u6b4c\u8a5e", function () {
            var made = 0, shift = cfg.shift || 0;
            for (var i = lyrics.length - 1; i >= 0; i--) {
                var L = lyrics[i], s = L.start + shift, e = L.end + shift;
                if (s >= comp.duration) continue;
                if (e > comp.duration) e = comp.duration;
                var layer;
                if (template) {
                    layer = template.duplicate();
                    var doc = layer.property("Source Text").value;
                    doc.text = L.text;
                    layer.property("Source Text").setValue(doc);
                } else {
                    layer = comp.layers.addText(L.text);
                    var d2 = layer.property("Source Text").value;
                    d2.fontSize = 60;
                    d2.fillColor = [0.949, 0.929, 0.894];
                    d2.justification = ParagraphJustification.CENTER_JUSTIFY;
                    layer.property("Source Text").setValue(d2);
                    layer.property("Transform").property("Position").setValue([comp.width / 2, comp.height * 0.85]);
                }
                layer.moveToBeginning();
                layer.name = L.text;
                layer.enabled = true;
                layer.startTime = 0;
                layer.inPoint = s;
                layer.outPoint = e;
                if (cfg.fade) {
                    var tr = layer.property("Transform");
                    setExpr(tr.property("Opacity"), OPACITY_EXPR);
                    var pos = tr.property("Position");
                    if (pos.dimensionsSeparated) {
                        setExpr(tr.property("Y Position"), "d = 0.4;\nvalue + ease(time - inPoint, 0, d, 30, 0)");
                    } else {
                        setExpr(pos, "d = 0.4;\ny = ease(time - inPoint, 0, d, 30, 0);\nvalue + " + (layer.threeDLayer ? "[0, y, 0]" : "[0, y]"));
                    }
                }
                made++;
            }
            if (template) template.enabled = false;
            return ok("\u5df2\u5efa\u7acb " + made + " \u53e5\u6b4c\u8a5e" + (template ? "\uff08\u7167\u9078\u53d6\u7684\u6587\u5b57\u6a23\u5f0f\uff09" : ""));
        });
    }

    // =====================================================================
    // 2. \u6587\u5b57\u5e95\u6688\uff08\u5169\u500b Drop Shadow\uff0c\u52a0\u5728\u6587\u5b57\u5716\u5c64\u672c\u8eab\uff09
    // =====================================================================
    function setShadow(ds, rgb, op, soft, shadowOnly) {
        ds.property("ADBE Drop Shadow-0001").setValue(rgb);
        ds.property("ADBE Drop Shadow-0002").setValue(Math.round(op * 2.55));
        ds.property("ADBE Drop Shadow-0003").setValue(135);
        ds.property("ADBE Drop Shadow-0004").setValue(0);
        ds.property("ADBE Drop Shadow-0005").setValue(soft);
        ds.property("ADBE Drop Shadow-0006").setValue(shadowOnly ? 1 : 0);
    }

    function glowApply(cfg) {
        var root = activeComp();
        if (!root) return err("\u8acb\u5148\u9ede\u958b\u4e3b\u5408\u6210");
        return run("FX Lab \u00b7 \u6587\u5b57\u5e95\u6688", function () {
            var stats = { done: 0, locked: 0 }, ref = null;
            if (cfg.link) {
                if (!findLayer(root, GLOW_CTRL)) {
                    var n = root.layers.addNull(); n.name = GLOW_CTRL; n.label = 14;
                    var fx = n.property("ADBE Effect Parade");
                    addSlider(fx, "\u8cbc\u5408\u5f37\u5ea6 %", cfg.op1); addSlider(fx, "\u8cbc\u5408\u67d4\u7126 px", cfg.soft1);
                    addSlider(fx, "\u64f4\u6563\u5f37\u5ea6 %", cfg.op2); addSlider(fx, "\u64f4\u6563\u67d4\u7126 px", cfg.soft2);
                    var cc = fx.addProperty("ADBE Color Control"); cc.name = "\u5e95\u6688\u984f\u8272"; cc.property(1).setValue(cfg.color);
                }
                ref = compRef(root, GLOW_CTRL);
            }
            eachTextLayer(root, cfg.scope, function (L) {
                var pairs = [[GLOW1, cfg.op1, cfg.soft1, "\u8cbc\u5408\u5f37\u5ea6 %", "\u8cbc\u5408\u67d4\u7126 px"], [GLOW2, cfg.op2, cfg.soft2, "\u64f4\u6563\u5f37\u5ea6 %", "\u64f4\u6563\u67d4\u7126 px"]];
                for (var k = 0; k < 2; k++) {
                    var ds = findFx(L, pairs[k][0]);
                    if (!ds) { ds = L.property("ADBE Effect Parade").addProperty("ADBE Drop Shadow"); ds.name = pairs[k][0]; }
                    setShadow(ds, cfg.color, pairs[k][1], pairs[k][2], false);
                    if (ref) {
                        setExpr(ds.property("ADBE Drop Shadow-0001"), 'try{' + ref + '.effect("\u5e95\u6688\u984f\u8272")(1)}catch(e){value}');
                        setExpr(ds.property("ADBE Drop Shadow-0002"), 'try{' + ref + '.effect("' + pairs[k][3] + '")(1) * 2.55}catch(e){value}');
                        setExpr(ds.property("ADBE Drop Shadow-0005"), 'try{' + ref + '.effect("' + pairs[k][4] + '")(1)}catch(e){value}');
                    } else {
                        setExpr(ds.property("ADBE Drop Shadow-0001"), "");
                        setExpr(ds.property("ADBE Drop Shadow-0002"), "");
                        setExpr(ds.property("ADBE Drop Shadow-0005"), "");
                    }
                }
                stats.done++;
            }, stats);
            return ok("\u5e95\u6688\u5df2\u5957\u7528\u5230 " + stats.done + " \u500b\u6587\u5b57\u5716\u5c64" + lockedNote(stats));
        });
    }

    // =====================================================================
    // 3. \u6587\u5b57\u5167\u6697\u89d2\uff08Gradient Ramp\uff0c\u984f\u8272\u53d6\u81ea\u6587\u5b57\u672c\u8eab\uff09
    // =====================================================================
    var BASE = 'function base(){' +
        'try{return effect("Fill")("Color");}catch(e){}' +
        'try{var c=text.sourceText.style.fillColor;return [c[0],c[1],c[2],1];}catch(e){}' +
        'return [0.996,0.969,0.937,1];}';

    function innerApply(cfg) {
        var root = activeComp();
        if (!root) return err("\u8acb\u5148\u9ede\u958b\u4e3b\u5408\u6210");
        return run("FX Lab \u00b7 \u6587\u5b57\u5167\u6697\u89d2", function () {
            var stats = { done: 0, locked: 0 }, ref = null;
            if (cfg.link) {
                if (!findLayer(root, INNER_CTRL)) {
                    var n = root.layers.addNull(); n.name = INNER_CTRL; n.label = 11;
                    var fx = n.property("ADBE Effect Parade");
                    addSlider(fx, "\u6697\u5ea6 %", cfg.dark); addSlider(fx, "\u7bc4\u570d %", cfg.spread);
                }
                ref = compRef(root, INNER_CTRL);
            }
            var dk = ref ? '(function(){try{return ' + ref + '.effect("\u6697\u5ea6 %")(1);}catch(e){return ' + cfg.dark + ';}})()' : String(cfg.dark);
            var sp = ref ? '(function(){try{return ' + ref + '.effect("\u7bc4\u570d %")(1);}catch(e){return ' + cfg.spread + ';}})()' : String(cfg.spread);
            var mode = cfg.mode;
            var R = 'var r=sourceRectAtTime(time,false);var cx=r.left+r.width/2;';
            var startE = R + (mode === 1 ? '[cx, r.top + r.height/2]' : (mode === 2 ? '[cx, r.top]' : '[cx, r.top + r.height]'));
            var endE = R + 'var s=' + sp + '/100;' + (mode === 1
                ? 'var rad=Math.sqrt(r.width*r.width+r.height*r.height)/2*s;[cx+rad, r.top + r.height/2]'
                : (mode === 2 ? '[cx, r.top + r.height*s]' : '[cx, r.top + r.height - r.height*s]'));
            var c1 = BASE + 'base()';
            var c2 = BASE + 'var c=base();var k=1-(' + dk + ')/100;[c[0]*k*0.96, c[1]*k, c[2]*k*1.03, 1]';

            eachTextLayer(root, cfg.scope, function (L) {
                var fx = findFx(L, INNER);
                if (!fx) { fx = L.property("ADBE Effect Parade").addProperty("ADBE Ramp"); fx.name = INNER; }
                fx.property("ADBE Ramp-0005").setValue(mode === 1 ? 2 : 1);
                fx.property("ADBE Ramp-0006").setValue(8);
                fx.property("ADBE Ramp-0007").setValue(0);
                setExpr(fx.property("ADBE Ramp-0001"), startE);
                setExpr(fx.property("ADBE Ramp-0003"), endE);
                setExpr(fx.property("ADBE Ramp-0002"), c1);
                setExpr(fx.property("ADBE Ramp-0004"), c2);
                var sh = findFx(L, GLOW1);
                if (sh && sh.propertyIndex < fx.propertyIndex) fx.moveTo(sh.propertyIndex);
                stats.done++;
            }, stats);
            return ok("\u5167\u6697\u89d2\u5df2\u5957\u7528\u5230 " + stats.done + " \u500b\u6587\u5b57\u5716\u5c64" + lockedNote(stats));
        });
    }

    // =====================================================================
    // 4. Multiply \u5e95\u5f71\uff08\u8907\u88fd\u5230\u6b63\u4e0b\u65b9\uff0cMultiply \u6df7\u5408\uff09
    // =====================================================================
    function isShadowLayer(l) { return l.name.indexOf(SHADOW_TAG) !== -1; }

    function linkShadow(src, sh) {
        var ref = "thisComp.layer(index - 1)";
        function link(p, path) { setExpr(p, "try { " + ref + path + "; } catch(e) { value; }"); }
        var tp = sh.property("ADBE Text Properties");
        if (tp) link(tp.property("ADBE Text Document"), ".text.sourceText");
        var t = sh.transform;
        link(t.anchorPoint, ".transform.anchorPoint");
        link(t.scale, ".transform.scale");
        link(t.opacity, ".transform.opacity");
        if (src.transform.position.dimensionsSeparated) {
            link(t.xPosition, ".transform.xPosition"); link(t.yPosition, ".transform.yPosition");
            if (src.threeDLayer) link(t.zPosition, ".transform.zPosition");
        } else link(t.position, ".transform.position");
        if (src.threeDLayer) {
            link(t.orientation, ".transform.orientation"); link(t.xRotation, ".transform.xRotation");
            link(t.yRotation, ".transform.yRotation"); link(t.zRotation, ".transform.zRotation");
        } else link(t.rotation, ".transform.rotation");
    }

    function shadowApply(cfg) {
        var root = activeComp();
        if (!root) return err("\u8acb\u5148\u9ede\u958b\u4e3b\u5408\u6210");
        return run("FX Lab \u00b7 Multiply \u5e95\u5f71", function () {
            var stats = { done: 0, locked: 0, existing: 0 }, list = [];
            eachTextLayer(root, cfg.scope, function (L, comp) {
                if (isShadowLayer(L)) return;
                if (L.index < comp.numLayers && isShadowLayer(comp.layer(L.index + 1))) { stats.existing++; return; }
                list.push(L);
            }, stats);
            for (var i = 0; i < list.length; i++) {
                var src = list[i], sh = src.duplicate();
                sh.name = src.name + SHADOW_TAG;
                sh.moveAfter(src);
                sh.blendingMode = BlendingMode.MULTIPLY;
                sh.label = 14;
                var fxp = sh.property("ADBE Effect Parade");
                var d1 = fxp.addProperty("ADBE Drop Shadow"); d1.name = "\u5e95\u5f71_1_\u8cbc\u5408\u8f2a\u5ed3";
                setShadow(d1, cfg.color, cfg.op1, cfg.soft1, true);
                if (cfg.op2 > 0) {
                    var d2 = fxp.addProperty("ADBE Drop Shadow"); d2.name = "\u5e95\u5f71_2_\u5927\u7bc4\u570d\u64f4\u6563";
                    setShadow(d2, cfg.color, Math.min(100, cfg.op2 / Math.max(cfg.op1, 1) * 100), cfg.soft2, false);
                }
                if (cfg.ink) {
                    var td = fxp.addProperty("ADBE Turbulent Displace"); td.name = "\u5ba3\u7d19\u5fae\u6688";
                    td.property("ADBE Turbulent Displace-0002").setValue(4);
                    td.property("ADBE Turbulent Displace-0003").setValue(20);
                }
                if (cfg.link) linkShadow(src, sh);
                sh.selected = false;
                stats.done++;
            }
            return ok("\u5df2\u65b0\u589e " + stats.done + " \u500b\u5e95\u5f71\u5c64" + (stats.existing ? "\uff0c\u7565\u904e\u5df2\u6709\u5e95\u5f71 " + stats.existing + " \u500b" : "") + lockedNote(stats));
        });
    }

    // =====================================================================
    // \u79fb\u9664
    // =====================================================================
    function remove(kind, scope) {
        var root = activeComp();
        if (!root) return err("\u8acb\u5148\u9ede\u958b\u4e3b\u5408\u6210");
        return run("FX Lab \u00b7 \u79fb\u9664\u6587\u5b57\u6548\u679c", function () {
            var stats = { removed: 0, locked: 0 };
            if (kind === "shadow") {
                var comps = collectComps(root, scope === "recursive");
                for (var c = 0; c < comps.length; c++) {
                    for (var i = comps[c].numLayers; i >= 1; i--) {
                        var l = comps[c].layer(i);
                        if (!isShadowLayer(l)) continue;
                        if (l.locked) { stats.locked++; continue; }
                        l.remove(); stats.removed++;
                    }
                }
                return ok("\u5df2\u79fb\u9664 " + stats.removed + " \u500b\u5e95\u5f71\u5c64" + lockedNote(stats));
            }
            var names = kind === "glow" ? [GLOW1, GLOW2] : [INNER];
            eachTextLayer(root, scope === "selected" ? "selected" : scope, function (L) {
                var hit = false;
                for (var k = 0; k < names.length; k++) {
                    var f = findFx(L, names[k]);
                    if (f) { f.remove(); hit = true; }
                }
                if (hit) stats.removed++;
            }, stats);
            return ok("\u5df2\u5f9e " + stats.removed + " \u500b\u6587\u5b57\u5716\u5c64\u79fb\u9664" + lockedNote(stats));
        });
    }

    // =====================================================================
    // 5. \u7247\u5c3e\u540d\u55ae
    // =====================================================================
    function creditsParse(text) {
        var lines = String(text).split(/\r\n|\r|\n/), rows = [], i;
        for (i = 0; i < lines.length; i++) {
            var l = trim(lines[i]);
            if (l === "") { rows.push({ type: "gap" }); continue; }
            if (l.charAt(0) === "#") { rows.push({ type: "title", text: trim(l.replace(/^#+/, "")) }); continue; }
            var m = l.match(/^([^\uff1a:|\uff5c]+)\s*[\uff1a:|\uff5c]\s*(.*)$/);
            if (m) {
                var names = trim(m[2]) === "" ? [""] : m[2].split(/[\u3001,\uff0c\/\uff0f]/);
                for (var k = 0; k < names.length; k++) rows.push({ type: "pair", role: k === 0 ? trim(m[1]) : "", name: trim(names[k]) });
                continue;
            }
            rows.push({ type: "line", text: l });
        }
        var out = [];
        for (i = 0; i < rows.length; i++) {
            if (rows[i].type === "gap" && (out.length === 0 || out[out.length - 1].type === "gap")) continue;
            out.push(rows[i]);
        }
        while (out.length && out[out.length - 1].type === "gap") out.pop();
        return out;
    }

    function credits(cfg) {
        var main = activeComp();
        if (!main) return err("\u8acb\u5148\u9ede\u958b\u4e3b\u5408\u6210");
        var rows = creditsParse(cfg.text);
        if (!rows.length) return err("\u540d\u55ae\u662f\u7a7a\u7684");
        var dur = cfg.dur, size = cfg.size, gap = cfg.gap, lineH = cfg.size * cfg.lead;
        var template = null;
        if (main.selectedLayers.length === 1 && main.selectedLayers[0] instanceof TextLayer) template = main.selectedLayers[0];

        return run("FX Lab \u00b7 \u7247\u5c3e\u540d\u55ae", function () {
            var W = main.width, H = main.height, cx = W / 2;
            var comp = app.project.items.addComp("\u7247\u5c3e\u540d\u55ae", W, H, main.pixelAspect, dur, main.frameRate);

            function makeText(str, fontSize, just, x, y, alpha) {
                var L = comp.layers.addText(str === "" ? " " : str);
                var src = L.property("Source Text"), doc = src.value;
                if (template) {
                    var t = template.property("Source Text").value;
                    try { doc.font = t.font; } catch (e) {}
                    try { doc.fillColor = t.fillColor; } catch (e) {}
                    try { doc.tracking = t.tracking; } catch (e) {}
                    try { doc.applyStroke = false; } catch (e) {}
                } else {
                    doc.fillColor = [0.949, 0.929, 0.894];
                }
                doc.fontSize = fontSize;
                doc.justification = just;
                src.setValue(doc);
                L.property("Transform").property("Position").setValue([x, y]);
                if (alpha < 100) L.property("Transform").property("Opacity").setValue(alpha);
                L.name = str === "" ? "\uff08\u7a7a\uff09" : str;
                return L;
            }

            function layoutBlock(list, startY, onLayer) {
                var y = startY;
                for (var i = 0; i < list.length; i++) {
                    var r = list[i];
                    if (r.type === "gap") { y += lineH; continue; }
                    if (r.type === "title") {
                        y += size * 1.2;
                        onLayer(makeText(r.text, size * 2.2, ParagraphJustification.CENTER_JUSTIFY, cx, y, 100));
                        y += size * 2.2;
                        continue;
                    }
                    if (r.type === "line") {
                        onLayer(makeText(r.text, size, ParagraphJustification.CENTER_JUSTIFY, cx, y + size, 100));
                        y += lineH;
                        continue;
                    }
                    if (r.role !== "") onLayer(makeText(r.role, size * 0.78, ParagraphJustification.RIGHT_JUSTIFY, cx - gap / 2, y + size, 70));
                    if (r.name !== "") onLayer(makeText(r.name, size, ParagraphJustification.LEFT_JUSTIFY, cx + gap / 2, y + size, 100));
                    y += lineH;
                }
                return y - startY;
            }

            var pagesCount = 1;
            if (cfg.mode === "scroll") {
                var ctrl = comp.layers.addNull(dur);
                ctrl.name = "\u540d\u55ae\u6372\u52d5";
                ctrl.property("Transform").property("Anchor Point").setValue([0, 0]);
                ctrl.property("Transform").property("Position").setValue([0, 0]);
                var layers = [];
                var total = layoutBlock(rows, 0, function (L) { layers.push(L); });
                for (var i = 0; i < layers.length; i++) layers[i].parent = ctrl;
                ctrl.moveToBeginning();
                var p = ctrl.property("Transform").property("Position");
                p.setValueAtTime(0, [0, H + 20]);
                p.setValueAtTime(dur, [0, -total - 20]);
            } else {
                var ps = [[]], q;
                for (q = 0; q < rows.length; q++) {
                    if (rows[q].type === "gap") { if (ps[ps.length - 1].length) ps.push([]); continue; }
                    ps[ps.length - 1].push(rows[q]);
                }
                if (!ps[ps.length - 1].length) ps.pop();
                pagesCount = ps.length;
                var seg = dur / ps.length, fade = Math.min(0.6, seg / 4);
                var fadeExpr = "d = " + fade + ";\nt = Math.min(time - inPoint, outPoint - time);\nlinear(t, 0, d, 0, value)";
                for (var pi = 0; pi < ps.length; pi++) {
                    var pageLayers = [], h = 0;
                    for (var m2 = 0; m2 < ps[pi].length; m2++) h += ps[pi][m2].type === "title" ? size * 3.4 : lineH;
                    layoutBlock(ps[pi], (H - h) / 2 - size * 0.3, function (L) { pageLayers.push(L); });
                    for (var j = 0; j < pageLayers.length; j++) {
                        pageLayers[j].inPoint = pi * seg;
                        pageLayers[j].outPoint = (pi + 1) * seg;
                        setExpr(pageLayers[j].property("Transform").property("Opacity"), fadeExpr);
                    }
                }
            }

            var lay = main.layers.add(comp);
            if (cfg.atTime) lay.startTime = main.time;
            lay.moveToBeginning();
            return ok("\u5df2\u5efa\u7acb\u7247\u5c3e\u540d\u55ae\uff08" + dur + " \u79d2" + (cfg.mode === "scroll" ? "\uff0c\u6372\u52d5" : "\uff0c" + pagesCount + " \u9801") + "\uff09" + (template ? "\uff0c\u5b57\u578b\u7167\u9078\u53d6\u7684\u6587\u5b57" : ""));
        });
    }

    return {
        ping: function () { return ok("text"); },
        lrcImport: lrcImport,
        glow: glowApply,
        inner: innerApply,
        shadow: shadowApply,
        remove: remove,
        credits: credits
    };
})();
// AE 2027 的 $.evalFile 會把變數留在呼叫它的函式裡，所以要明確放到全域
$.global.FXLabText = FXLabText;
