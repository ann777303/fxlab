/*
 * FX Lab — 1.11「轉場」與「疊加」的主機端（ExtendScript / ES3）
 * 鏡頭、模糊、光、故障：在剪接點上方加調整圖層或形狀圖層，不動你的圖層。
 * 露出、推移：需要前後兩個圖層，會把兩段拉長重疊；原本的長度記在 Comment 欄（[FXLT ...]），移除時還原。
 */
var FXLabTrans = (function () {
    var K = FXLabMotion.kit, PRE = "FXLab \u00B7 ", TAG = PRE + "轉場 ";
    var ok = K.ok, err = K.err, run = K.run, comp = K.comp, tg = K.tg;
    var MARK = /\s?\[FXLT ([\w\-]+) (-?[\d.]+)\]/, OVER = /\s?\[FXLO ([\w\-]+)\]/;
    function num4(v) { return (Math.round(v * 10000) / 10000).toFixed(4); }

    // ---- 座標（和 js/transcore.js 的 pt 相同）----
    function pt(u, p, W, H) {
        if (u === "r") { var R = Math.sqrt(W * W + H * H) / 2; return [p[0] * R, p[1] * R]; }
        if (u === "i") { var m = Math.min(W, H); return [p[0] * (W / 2 - p[2] * m), p[1] * (H / 2 - p[3] * m)]; }
        return [p[0] * W / 2, p[1] * H / 2];
    }
    function shapeOf(path, W, H, map) {
        var s = new Shape(), v = [], a = [], b = [], i;
        for (i = 0; i < path.pts.length; i++) {
            var p = pt(path.u, path.pts[i], W, H), q = map ? map(p) : p, x = [0, 0], y = [0, 0];
            v.push(q);
            if (path.o) {
                x = pt(path.u, path.i[i], W, H); y = pt(path.u, path.o[i], W, H);
                if (map) { x = map([p[0] + x[0], p[1] + x[1]]); y = map([p[0] + y[0], p[1] + y[1]]); x = [x[0] - q[0], x[1] - q[1]]; y = [y[0] - q[0], y[1] - q[1]]; }
            }
            a.push(x); b.push(y);
        }
        s.vertices = v; s.inTangents = a; s.outTangents = b; s.closed = true;
        return s;
    }

    // ---- 把一條軌寫成關鍵影格 ----
    function same(a, b) {
        if (!(a instanceof Array)) return Math.abs(a - b) < 1e-6;
        for (var i = 0; i < a.length; i++) if (Math.abs(a[i] - b[i]) > 1e-6) return false;
        return true;
    }
    function write(p, tr, conv, start, dur, fr, ease) {
        var HOLD = KeyframeInterpolationType.HOLD, BEZ = KeyframeInterpolationType.BEZIER, idx;
        for (var i = 0; i < tr.length; i++) {
            var s = tr[i], n = tr[i + 1], t0 = start + s.t0 * dur, t1 = start + s.t1 * dur;
            var jump = n && !same(s.b, n.a);
            if (s.c === "h") {
                p.setValueAtTime(t0, conv(s.a));
                idx = p.nearestKeyIndex(t0);
                p.setInterpolationTypeAtKey(idx, p.keyInInterpolationType(idx), HOLD);
                if (!n) p.setValueAtTime(t1, conv(s.b));
                continue;
            }
            if (jump) t1 -= fr * 0.25;                          // 剪接點前一瞬間到位，剪接點換成另一邊的數值
            var back = null, inT = null;
            if (i > 0 && same(tr[i - 1].b, s.a) && tr[i - 1].c !== "h") back = p.keyInTemporalEase(p.nearestKeyIndex(t0));
            K.writeKeys(p, conv(s.a), conv(s.b), ease[s.c], t0, t1 - t0);
            if (back) { idx = p.nearestKeyIndex(t0); p.setTemporalEaseAtKey(idx, back, p.keyOutTemporalEase(idx)); }
            if (jump) { idx = p.nearestKeyIndex(t1); p.setInterpolationTypeAtKey(idx, BEZ, HOLD); }
        }
    }

    // ---- 圖層 ----
    function solidLayer(c, name, dur) {
        var src = null, nm = PRE + "調整層 " + c.width + "×" + c.height, i, it;
        for (i = 1; i <= app.project.numItems; i++) {
            it = app.project.item(i);
            if (it.name === nm && it instanceof FootageItem && it.width === c.width && it.height === c.height) { src = it; break; }
        }
        var L = src ? c.layers.add(src) : c.layers.addSolid([1, 1, 1], nm, c.width, c.height, 1);
        L.name = name;
        return L;
    }
    function span(L, a, b) { L.startTime = a; L.inPoint = a; L.outPoint = b; }
    function addFx(L, match, name) {
        var pr = L.property("ADBE Effect Parade");
        if (!pr.canAddProperty(match)) throw new Error("這個版本的 AE 沒有內建特效 " + match);
        pr.addProperty(match).name = PRE + name;
        return pr.numProperties;                                 // 加下一個特效後舊的參照會失效，所以只記編號
    }
    function fx(L, i, m) { return L.property("ADBE Effect Parade").property(i).property(m); }

    function adjLayer(c, s, name, start, end) {
        var W = c.width, H = c.height, L = solidLayer(c, name, end - start), A = s.adj || {}, S = s.still || {}, d = s.dur, fr = c.frameDuration, i, e = s.ease;
        L.adjustmentLayer = true; span(L, start, end);
        function id(v) { return v; }
        if (s.tile) {
            i = addFx(L, "ADBE Tile", "延伸邊緣");
            fx(L, i, "ADBE Tile-0004").setValue(300); fx(L, i, "ADBE Tile-0005").setValue(300); fx(L, i, "ADBE Tile-0006").setValue(1);
        }
        if (A.warp) {
            i = addFx(L, "ADBE Wave Warp", "錯位");
            fx(L, i, "ADBE Wave Warp-0001").setValue(2); fx(L, i, "ADBE Wave Warp-0003").setValue(Math.max(8, H / 14)); fx(L, i, "ADBE Wave Warp-0004").setValue(0); fx(L, i, "ADBE Wave Warp-0005").setValue(3);
            write(fx(L, i, "ADBE Wave Warp-0002"), A.warp, function (v) { return v * W / 1920; }, start, d, fr, e);
        }
        if (A.pos || A.zoom || A.rot || A.sx || A.sy) {
            i = addFx(L, "ADBE Geometry2", "鏡頭");
            if (A.pos) write(fx(L, i, "ADBE Geometry2-0002"), A.pos, function (v) { return [W / 2 + v[0] * W, H / 2 + v[1] * H]; }, start, d, fr, e);
            if (A.zoom) write(fx(L, i, "ADBE Geometry2-0003"), A.zoom, function (v) { return v * 100; }, start, d, fr, e);
            if (A.sx || A.sy) {
                fx(L, i, "ADBE Geometry2-0011").setValue(0);
                if (A.sy) write(fx(L, i, "ADBE Geometry2-0003"), A.sy, function (v) { return v * 100; }, start, d, fr, e);
                if (A.sx) write(fx(L, i, "ADBE Geometry2-0004"), A.sx, function (v) { return v * 100; }, start, d, fr, e);
            }
            if (A.rot) write(fx(L, i, "ADBE Geometry2-0007"), A.rot, id, start, d, fr, e);
            try { fx(L, i, "ADBE Geometry2-0009").setValue(0); fx(L, i, "ADBE Geometry2-0010").setValue(A.warp || A.sy ? 0 : 180); } catch (e0) {}
        }
        if (A.lens) {
            i = addFx(L, "ADBE Optics Compensation", "魚眼");
            fx(L, i, "ADBE Optics Compensation-0002").setValue(1);
            write(fx(L, i, "ADBE Optics Compensation-0001"), A.lens, id, start, d, fr, e);
        }
        if (A.dir) {
            i = addFx(L, "ADBE Motion Blur", "速度模糊");
            fx(L, i, "ADBE Motion Blur-0001").setValue(90);
            write(fx(L, i, "ADBE Motion Blur-0002"), A.dir, function (v) { return v * W / 1920; }, start, d, fr, e);
        }
        if (A.blur) {
            i = addFx(L, "ADBE Gaussian Blur 2", "模糊");
            fx(L, i, "ADBE Gaussian Blur 2-0003").setValue(1);
            write(fx(L, i, "ADBE Gaussian Blur 2-0001"), A.blur, function (v) { return v * W / 1920; }, start, d, fr, e);
        }
        if (A.mosaic) {
            i = addFx(L, "ADBE Mosaic", "馬賽克");
            // 格數：1200 格等於看不出來，數字越小格子越大
            var cells = function (k) { return function (v) { return Math.max(2, Math.min(4000, Math.pow(1200 / 14, 1 - Math.min(1.5, v)) * 14 * k)); }; };
            write(fx(L, i, "ADBE Mosaic-0001"), A.mosaic, cells(1), start, d, fr, e);
            write(fx(L, i, "ADBE Mosaic-0002"), A.mosaic, cells(H / W), start, d, fr, e);
        }
        if (A.expo || S.expo) {
            i = addFx(L, "ADBE Exposure2", "曝光");
            var ex = fx(L, i, "ADBE Exposure2-0003");
            if (A.expo) write(ex, A.expo, id, start, d, fr, e); else ex.setValue(S.expo);
        }
        if (S.tint) {
            i = addFx(L, "ADBE Tint", "色調");
            var kb = S.tint[0], kw = S.tint[1];
            fx(L, i, "ADBE Tint-0001").setValue([kb[0], kb[1], kb[2], 1]); fx(L, i, "ADBE Tint-0002").setValue([kw[0], kw[1], kw[2], 1]); fx(L, i, "ADBE Tint-0003").setValue(S.tint[2]);
        }
        if (S.noise) { i = addFx(L, "ADBE Noise", "顆粒"); fx(L, i, "ADBE Noise-0001").setValue(S.noise); fx(L, i, "ADBE Noise-0002").setValue(0); }
        return L;
    }

    function shapeLayer(c, s, name, start, end) {
        var W = c.width, H = c.height, L = c.layers.addShape(), root, i, j, d = s.dur, fr = c.frameDuration, e = s.ease;
        L.name = name; span(L, start, end);
        tg(L).property("ADBE Position").setValue([W / 2, H / 2]);
        for (i = 0; i < s.groups.length; i++) {
            var g = s.groups[i], paths = [];
            root = L.property("ADBE Root Vectors Group");
            root.addProperty("ADBE Vector Group").name = "色塊 " + (i + 1);
            if (g.bars) {
                var h = (H - W / g.bars) / 2;
                if (h < 1) throw new Error("這個合成已經比 " + g.bars + ":1 還寬，不用加黑邊");
                var yy = [[-H / 2 - 2, -H / 2 + h], [H / 2 - h, H / 2 + 2]];
                for (j = 0; j < 2; j++) { var bs = new Shape(); bs.vertices = [[-W / 2 - 2, yy[j][0]], [W / 2 + 2, yy[j][0]], [W / 2 + 2, yy[j][1]], [-W / 2 - 2, yy[j][1]]]; bs.closed = true; paths.push(bs); }
            } else for (j = 0; j < g.path.length; j++) paths.push(shapeOf(g.path[j], W, H, null));
            for (j = 0; j < paths.length; j++) {
                L.property("ADBE Root Vectors Group").property(i + 1).property("ADBE Vectors Group").addProperty("ADBE Vector Shape - Group").property("ADBE Vector Shape").setValue(paths[j]);
            }
            var fill = L.property("ADBE Root Vectors Group").property(i + 1).property("ADBE Vectors Group").addProperty("ADBE Vector Graphic - Fill");
            fill.property("ADBE Vector Fill Color").setValue([g.c[0], g.c[1], g.c[2], 1]);
            if (paths.length > 1) fill.property("ADBE Vector Fill Rule").setValue(2);
            var T = L.property("ADBE Root Vectors Group").property(i + 1).property("ADBE Vector Transform Group");
            var pos = T.property("ADBE Vector Position"), cp = function (v) { return pt(g.pu, v, W, H); };
            if (g.pos) write(pos, g.pos, cp, start, d, fr, e); else if (g.at) pos.setValue(cp(g.at));
            if (g.scale) write(T.property("ADBE Vector Scale"), g.scale, function (v) { return [v[0] * 100, v[1] * 100]; }, start, d, fr, e);
            if (g.rot) T.property("ADBE Vector Rotation").setValue(g.rot);
            if (g.op) write(T.property("ADBE Vector Group Opacity"), g.op, function (v) { return v; }, start, d, fr, e);
            if (g.ex) { if (g.ex.pos) pos.expression = g.ex.pos; if (g.ex.op) T.property("ADBE Vector Group Opacity").expression = g.ex.op; }
        }
        var op = tg(L).property("ADBE Opacity");
        if (s.op) write(op, s.op, function (v) { return v; }, start, d, fr, e); else op.setValue(s.op1);
        if (s.blend) L.blendingMode = BlendingMode[s.blend];
        if (s.soft) { i = addFx(L, "ADBE Gaussian Blur 2", "柔邊"); fx(L, i, "ADBE Gaussian Blur 2-0001").setValue(s.soft * H); }
        if (s.noise) { i = addFx(L, "ADBE Noise", "雜訊"); fx(L, i, "ADBE Noise-0001").setValue(s.noise); fx(L, i, "ADBE Noise-0002").setValue(0); }
        return L;
    }

    // 在剪接點 T 加圖層；top 有給就放在它上面
    function addLayers(c, s, T, top) {
        var a = T - s.dur / 2, b = T + s.dur / 2, n = [], nm = TAG + s.name, i;
        if (s.adj) n.push(adjLayer(c, s, nm, a, b));
        if (s.groups) n.push(shapeLayer(c, s, nm + " 圖形", a, b));
        for (i = 0; i < n.length; i++) {
            if (top) n[i].moveBefore(top);
            n[i].label = 9;
            n[i].comment = "[FXLT " + s.id + " " + num4(T) + "]";
        }
        return n.length;
    }
    function clearCut(c, T) {
        var n = 0;
        for (var i = c.numLayers; i >= 1; i--) {
            var m = MARK.exec(c.layer(i).comment);
            if (m && m[1] !== "in" && m[1] !== "out" && Math.abs(parseFloat(m[2]) - T) < c.frameDuration * 0.6 && !c.layer(i).locked) { c.layer(i).remove(); n++; }
        }
        return n;
    }

    // ---- 前後兩個圖層 ----
    var SIDE = { "in": /\s?\[FXLT in (-?[\d.]+)\]/, out: /\s?\[FXLT out (-?[\d.]+)\]/ }, MOVED = { "in": /\s?\[FXLT-in\]/, out: /\s?\[FXLT-out\]/ };
    function unpair(L, side) {
        var m = SIDE[side].exec(L.comment), i, pr;
        if (!m) return 0;
        if (MOVED[side].test(L.comment)) { L.comment = L.comment.replace(MOVED[side], ""); K.restore(L, side, null); }
        pr = L.property("ADBE Mask Parade");
        for (i = pr ? pr.numProperties : 0; i >= 1; i--) if (pr.property(i).name.indexOf(TAG + side) === 0) pr.property(i).remove();
        L.comment = L.comment.replace(SIDE[side], "");
        if (side === "in") setIn(L, L.startTime + parseFloat(m[1])); else setOut(L, L.startTime + parseFloat(m[1]));
        return 1;
    }
    function note(L, side) {
        L.comment = L.comment + " [FXLT " + side + " " + num4((side === "in" ? L.inPoint : L.outPoint) - L.startTime) + "]";
    }
    function sorted(c) {
        var s = c.selectedLayers, o = [], i;
        for (i = 0; i < s.length; i++) if (K.isAV(s[i]) && s[i].hasVideo && !MARK_NEW(s[i])) o.push(s[i]);
        o.sort(function (a, b) { return a.inPoint - b.inPoint || b.index - a.index; });
        return o;
    }
    function MARK_NEW(L) { var m = MARK.exec(L.comment); return !!(m && m[1] !== "in" && m[1] !== "out") || OVER.test(L.comment); }
    // 看得到的剪接點：後一段在上面就是它的開頭，在下面就是前一段的結尾
    function cutOf(A, B) { return (B.index < A.index || B.inPoint >= A.outPoint) ? B.inPoint : A.outPoint; }
    // AE 改開頭時會連帶移動結尾（反過來也是），所以另一端要記住再放回去
    function setIn(L, t) { var o = L.outPoint; try { L.inPoint = t; } catch (e) {} if (Math.abs(L.outPoint - o) > 0.0005) { try { L.outPoint = o; } catch (e1) {} } return L.inPoint; }
    function setOut(L, t) { var a = L.inPoint; try { L.outPoint = t; } catch (e) {} if (Math.abs(L.inPoint - a) > 0.0005) { try { L.inPoint = a; L.outPoint = t; } catch (e1) {} } return L.outPoint; }

    function pairUp(c, s, A, B, T) {
        var bTop = B.index < A.index, top = bTop ? B : A, side = bTop ? "in" : "out", d = s.dur, a, b, i;
        if (A.locked || B.locked) throw new Error("「" + (A.locked ? A : B).name + "」鎖定了");
        if (B.outPoint - T < 0.1 || T - A.inPoint < 0.1) throw new Error("「" + A.name + "」和「" + B.name + "」幾乎整段重疊，先把後一段往後移");
        note(A, "out"); note(B, "in");
        a = setIn(B, T - d / 2); b = setOut(A, a + d);           // 素材不夠長時，從另一邊補
        if (b - a < d - 0.001) a = setIn(B, b - d);
        // 重疊的長度才是實際的轉場時間；本來就重疊很多時，只用剪接點附近
        var lo = Math.max(a, B.inPoint), hi = Math.min(b, A.outPoint);
        if (hi - lo < Math.max(0.1, c.frameDuration * 2)) {
            unpair(A, "out"); unpair(B, "in");
            throw new Error("「" + A.name + "」和「" + B.name + "」在剪接點前後沒有多的畫面可以重疊。先把其中一段修短一點，或改用鏡頭、色塊、光這幾類");
        }
        d = hi - lo;
        if (s.fade || s.move) {
            var W = c.width, H = c.height, ks = s.ease.s, job = function (kind, x, y) {
                return { name: s.name, kind: kind, dur: d, tracks: [s.fade ? { p: "opacity", f: 0, t0: 0, t1: 1, keys: ks } : { p: "position", off: [x, y], t0: 0, t1: 1, keys: ks }] };
            };
            if (s.fade) mv(top, side, job(side, 0, 0));
            else {
                if (s.both || bTop) mv(B, "in", job("in", -s.move[0] * W, -s.move[1] * H));
                if (s.both || !bTop) mv(A, "out", job("out", s.move[0] * W, s.move[1] * H));
            }
        } else {
            var pr = top.property("ADBE Mask Parade"), own = pr.numProperties, keep = c.time;
            if (own && s.masks.length > 1) throw new Error("「" + top.name + "」已經有遮色片，先把它 Pre-compose，或改用單一形狀的轉場");
            c.time = Math.max(0, Math.min(c.duration - c.frameDuration, (lo + hi) / 2));
            var map = function (p) { var q = [p[0] + c.width / 2, p[1] + c.height / 2]; return top.compPointToSource ? K.xy(top.compPointToSource(q)) : q; };
            for (i = 0; i < s.masks.length; i++) {
                var m = s.masks[i], mk = pr.addProperty("ADBE Mask Atom"), t0 = lo + m.t0 * d, t1 = lo + Math.min(1, m.t1) * d;
                mk.name = TAG + side + " " + (i + 1);
                mk.maskMode = bTop ? (own ? MaskMode.INTERSECT : MaskMode.ADD) : MaskMode.SUBTRACT;
                var sh = mk.property("ADBE Mask Shape"), E = [new KeyframeEase(0, 70)];
                sh.setValueAtTime(t0, shapeOf(m.a, c.width, c.height, map));
                sh.setValueAtTime(t1, shapeOf(m.b, c.width, c.height, map));
                sh.setTemporalEaseAtKey(1, E, E); sh.setTemporalEaseAtKey(2, E, E);
                if (s.feather) mk.property("ADBE Mask Feather").setValue([s.feather, s.feather]);
                if (!bTop) { var mo = mk.property("ADBE Mask Opacity"); mo.setValueAtTime(t0 - c.frameDuration, 0); mo.setValueAtTime(t0, 100); }
            }
            c.time = keep;
        }
        return d;
        function mv(L, sd, j) {
            var notes = [];
            K.restore(L, sd, null); K.applyJob(L, j, lo, 1, notes);
            L.comment = L.comment + " [FXLT-" + sd + "]";
        }
    }

    function apply(s) {
        var c = comp();
        if (!c) return err("請先開啟一個合成 (Composition)");
        var ls = sorted(c), i, T, less = 0, n = 0;
        if (s.pair && ls.length < 2) return err("「" + s.name + "」要選取前後兩個圖層（可以一次選很多個，每個剪接點都會加）");
        return run("轉場 " + s.name, function () {
            if (ls.length < 2) {
                clearCut(c, c.time);
                addLayers(c, s, c.time, null);
                pick(c, []);
                return ok("已在時間指標加入「" + s.name + "」。選取前後兩個圖層的話，會自動對準剪接點");
            }
            for (i = 1; i < ls.length; i++) {
                var A = ls[i - 1], B = ls[i];
                unpair(A, "out"); unpair(B, "in");
                T = cutOf(A, B);
                clearCut(c, T);
                if (s.pair) { if (pairUp(c, s, A, B, T) < s.dur - 0.01) less++; }
                else addLayers(c, s, T, A.index < B.index ? A : B);
                n++;
            }
            pick(c, ls);
            return ok("已在 " + n + " 個剪接點加入「" + s.name + "」" + (less ? "（其中 " + less + " 個素材不夠長，轉場時間比較短）" : ""));
        });
    }
    function pick(c, ls) {
        var o = c.selectedLayers, i;
        for (i = 0; i < o.length; i++) o[i].selected = false;
        for (i = 0; i < ls.length; i++) ls[i].selected = true;
    }

    function remove() {
        var c = comp();
        if (!c) return err("請先開啟一個合成 (Composition)");
        var sel = c.selectedLayers, ls = sorted(c), cuts = [], i, j, m;
        for (i = 0; i < sel.length; i++) { m = MARK.exec(sel[i].comment); if (m && MARK_NEW(sel[i]) && !OVER.test(sel[i].comment)) cuts.push(parseFloat(m[2])); }
        if (!sel.length) for (i = 1; i <= c.numLayers; i++) { var L = c.layer(i); m = MARK.exec(L.comment); if (m && MARK_NEW(L) && !OVER.test(L.comment) && c.time >= L.inPoint - 0.001 && c.time <= L.outPoint) cuts.push(parseFloat(m[2])); }
        return run("移除轉場", function () {
            var n = 0;
            for (i = 0; i < ls.length; i++) { n += unpair(ls[i], "in"); n += unpair(ls[i], "out"); }
            for (i = 1; i < ls.length; i++) cuts.push(cutOf(ls[i - 1], ls[i]));
            for (j = 0; j < cuts.length; j++) n += clearCut(c, cuts[j]);
            return n ? ok("已移除轉場，圖層恢復原本的長度") : err("這裡沒有 FX Lab 加的轉場。選取前後兩個圖層，或把時間指標移到轉場上");
        });
    }

    // ---- 疊加 ----
    function overlay(s) {
        var c = comp();
        if (!c) return err("請先開啟一個合成 (Composition)");
        var ls = c.selectedLayers, a = 0, b = c.duration, i, m, use = [];
        for (i = 0; i < ls.length; i++) if (K.isAV(ls[i]) && !OVER.test(ls[i].comment)) use.push(ls[i]);
        if (use.length) { a = use[0].inPoint; b = use[0].outPoint; for (i = 1; i < use.length; i++) { a = Math.min(a, use[i].inPoint); b = Math.max(b, use[i].outPoint); } }
        a = Math.max(0, a); b = Math.min(c.duration, b);
        return run("疊加 " + s.name, function () {
            for (i = c.numLayers; i >= 1; i--) { m = OVER.exec(c.layer(i).comment); if (m && m[1] === s.id && !c.layer(i).locked && Math.abs(c.layer(i).inPoint - a) < 0.05) c.layer(i).remove(); }
            var nm = PRE + "疊加 " + s.name, L = s.still ? adjLayer(c, s, nm, a, b) : shapeLayer(c, s, nm, a, b);
            L.comment = "[FXLO " + s.id + "]"; L.label = 9;
            pick(c, use);
            return ok("已加上「" + s.name + "」" + (use.length ? "，長度對齊選取的圖層" : "，蓋住整個合成"));
        });
    }
    function removeOverlay() {
        var c = comp();
        if (!c) return err("請先開啟一個合成 (Composition)");
        var hit = [], i, s = c.selectedLayers;
        for (i = 0; i < s.length; i++) if (OVER.test(s[i].comment)) hit.push(s[i]);
        if (!hit.length) for (i = 1; i <= c.numLayers; i++) if (OVER.test(c.layer(i).comment)) hit.push(c.layer(i));
        if (!hit.length) return err("這個合成沒有 FX Lab 加的疊加");
        return run("移除疊加", function () {
            var n = 0;
            for (i = 0; i < hit.length; i++) if (!hit[i].locked) { hit[i].remove(); n++; }
            return ok("已移除 " + n + " 個疊加圖層");
        });
    }
    return { apply: apply, remove: remove, overlay: overlay, removeOverlay: removeOverlay };
})();
$.global.FXLabTrans = FXLabTrans;
