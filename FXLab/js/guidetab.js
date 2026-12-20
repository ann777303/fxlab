/* FX Lab — 「圖鑑」分頁：整理自「AE 特效圖鑑」的文字登場、文字質感、黏黏球、特殊鏡頭
 * 每張卡片都有：說明、製作步驟、可複製的表達式；能自動化的再附一鍵套用。
 * run.fn = "apply"  → 用 host.jsx 的 PRESETS（特效組合，支援即時更新）
 * run.fn = "recipe" → 用 host.jsx 的 RECIPES（文字動畫器、遮色片、形狀圖層等多步驟做法）
 */
(function () {
  "use strict";
  var UI = window.FXLabUI;
  var el = UI.el;

  var MTP = "影片裡拆字、錯開時間用的是免費擴充套件 Motion Tools Pro（拆字、Stagger 錯開、錨點按鈕、Layout 排列）；沒有它也能用文字動畫器或下面的表達式做出來。";
  var SPLIT = "把整句拆成「一個字一個圖層」：Motion Tools Pro 的拆字功能，或 aescripts 的 Decompose Text 類腳本";
  var TEXT_ONLY = "先選取文字圖層再按套用。會加上名稱以「FXLab ·」開頭的文字動畫器，「移除」按鈕可以一併刪掉。";
  var GOO1 = "全部預合成（Ctrl/Cmd+Shift+C），對預合成套 效果 › 模糊與銳利化 › 高斯模糊";
  var GOO2 = "再套 效果 › 遮色片 › 簡單阻塞工具（Simple Choker），把糊掉的邊緣收回銳利，球靠近時就會黏成一團；也可以改用「色階」只調 Alpha 頻道（輸入黑 ≈ 110、輸入白 ≈ 140）";
  var GOO_RUN = { fn: "apply", id: "goo", label: "套用黏黏效果（模糊＋阻塞）",
    note: "選取裝著球的預合成（或形狀圖層）再按套用。",
    controls: [
      { key: "blur", label: "黏稠度", min: 2, max: 80, step: 1, value: 24 },
      { key: "choke", label: "阻塞", min: 0, max: 60, step: 0.5, value: 10 }
    ] };

  var G = [
    /* ================= 文字登場 ================= */
    { group: "文字登場", id: "jt-one", name: "一字一字登場", en: "Per-character Drop In",
      swatch: "linear-gradient(180deg, #2b2f45 0 40%, #f2ecff 40% 60%, #2b2f45 60%)",
      desc: "每個字各自從上方掉下來、帶一點回彈和旋轉，依序錯開出現。全部字同一個方向會單調，方向、角度稍微錯開更好看。",
      run: { fn: "recipe", note: TEXT_ONLY, controls: [
        { key: "d", label: "每字延遲", min: 0.03, max: 0.3, step: 0.01, value: 0.12, unit: "s" },
        { key: "h", label: "掉落距離", min: 20, max: 300, step: 5, value: 150 },
        { key: "rot", label: "起始旋轉", min: -90, max: 90, step: 1, value: 25, unit: "°" }] },
      how: [SPLIT, "對第一個字的位置（由上往下）、旋轉、不透明度打關鍵影格，按 F9 再到圖表編輯器做「急停」",
            "把關鍵影格貼到所有字，選取全部字圖層，用 Motion Tools 的 Stagger 或手動往後拖，每字錯開 2~4 格",
            "不想拆字：用文字動畫器 + 表達式選取器（一鍵套用就是這個做法）"],
      code: "// 每個字圖層 › 位置（貼到全部字，依圖層順序自動錯開）\nd = 0.12;\nt = time - inPoint - (index - 1) * d;\nk = Math.min(Math.max(t / 0.45, 0), 1);\ns = 1.70158; x = k - 1;\ne = 1 + (s + 1) * x * x * x + s * x * x;   // easeOutBack\n[value[0], value[1] - (1 - e) * 150]\n\n// 不透明度\n// linear(time - inPoint - (index - 1) * 0.12, 0, 0.2, 0, 100)",
      tip: MTP },

    { group: "文字登場", id: "jt-scale", name: "放大登場", en: "Random Scale Pop",
      swatch: "radial-gradient(circle, #fff 0 18%, #6a5cff 19% 40%, #1e1b33 41%)",
      desc: "大字一個個「蹦」出來，出現順序打亂、帶回彈；也可以反過來從超大縮回定位。適合標題、綜藝字卡。",
      run: { fn: "recipe", note: TEXT_ONLY, controls: [
        { key: "mode", label: "方向", type: "choice", labels: ["由小放大", "由大縮小"], value: 0 },
        { key: "spread", label: "錯開範圍", min: 0.2, max: 1.5, step: 0.05, value: 0.7, unit: "s" },
        { key: "seed", label: "順序種子", min: 0, max: 20, step: 1, value: 3 }] },
      how: [SPLIT + "，或直接做幾個文字圖層", "每個字縮放打關鍵影格 0% → 100%（大縮小版：300% → 100%，同時不透明度 0 → 100）",
            "關鍵影格緩動後，把各字圖層隨機往後拖一點，順序故意打亂", "或用下方表達式：每個字自動得到一個隨機的出場時間"],
      code: "// 每個字 › 縮放\nseedRandom(index + 3, true);\ndelay = random(0, 0.7);\nt = time - inPoint - delay;\nk = clamp(t / 0.4, 0, 1);\ns = 1.70158; x = k - 1;\nv = 100 * (1 + (s + 1) * x * x * x + s * x * x);   // 回彈放大\n[v, v]",
      tip: MTP },

    { group: "文字登場", id: "jt-stretch", name: "拉長登場", en: "Stretch In",
      swatch: "linear-gradient(90deg, #fff 0 20%, rgba(255,255,255,.35) 20% 100%), #222",
      desc: "每個字一開始被拉得超長（約 800~1300%），再「咻」地縮回原本大小。可以水平或垂直。",
      run: { fn: "recipe", note: TEXT_ONLY + "想讓字從同一側長出來：文字 › 更多選項 › 群組對齊 的 X 調成負值。", controls: [
        { key: "s", label: "起始倍率", min: 2, max: 14, step: 0.5, value: 8, unit: "×" },
        { key: "d", label: "每字延遲", min: 0.02, max: 0.2, step: 0.01, value: 0.08, unit: "s" },
        { key: "mode", label: "方向", type: "choice", labels: ["水平", "垂直"], value: 0 }] },
      how: [SPLIT, "把每個字的錨點移到字的左邊緣（垂直版移到底邊）：Motion Tools 有一鍵錨點按鈕，或用錨點工具 Y",
            "解除縮放的比例鎖定，X 縮放 1300% → 100% 打關鍵影格，緩動用「減速」",
            "所有字錯開幾格；打開圖層動態模糊（M 開關）更有速度感"],
      code: "// 每個字 › 縮放（錨點在字的左邊緣）\nd = 0.08;\nt = time - inPoint - (index - 1) * d;\nk = ease(t, 0, 0.5, 800, 100);\n[k, 100]",
      tip: "重點是「動的方向」要統一，看起來才俐落；錨點放錯邊，字會往反方向長。" },

    { group: "文字登場", id: "jt-bgbar", name: "背景色條字", en: "Text with Background Bar",
      swatch: "linear-gradient(180deg, transparent 32%, #2b4bff 32% 68%, transparent 68%), #1c1c22",
      desc: "先拉出一條圓角色條，文字再從色條裡冒出來。綜藝字卡、重點標示最常見。一鍵版會在文字下方建立一層「FXLab · 背景色條」形狀圖層，長度自動跟文字一樣。",
      run: { fn: "recipe", note: "先選取文字圖層再按套用。", controls: [
        { key: "h", label: "色條粗細", min: 20, max: 160, step: 1, value: 70 },
        { key: "d", label: "拉出秒數", min: 0.3, max: 1.2, step: 0.05, value: 0.6, unit: "s" },
        { key: "color", label: "顏色", type: "color", value: "#2b4bff" }] },
      how: ["先建立文字圖層", "新增形狀圖層，用鋼筆畫一條水平直線，只留描邊：描邊寬度 = 色條高度，線端選「圓端點」",
            "新增 修剪路徑：結束 0% → 100% 打關鍵影格（色條拉出）；出場時對「開始」0% → 100%",
            "文字放在色條上面，軌道遮罩設成一份色條的複製（Alpha 遮罩），文字位置由下往上，字就只會在色條範圍內冒出來"],
      code: "// 色條 › 路徑：自動跟文字一樣長\nL = thisComp.layer(\"Text\");\nr = L.sourceRectAtTime(time, false);\npad = 24;\na = L.toComp([r.left - pad, r.top + r.height / 2]);\nb = L.toComp([r.left + r.width + pad, r.top + r.height / 2]);\ncreatePath([fromComp(a), fromComp(b)], [], [], false)\n\n// 修剪路徑 › 結束\nease(time - inPoint, 0, 0.6, 0, 100)" },

    { group: "文字登場", id: "jt-circle", name: "環狀排列文字", en: "Circular Text Rings",
      swatch: "radial-gradient(circle, #1e1e26 0 30%, #fff 31% 36%, #1e1e26 37% 55%, #4cc9f0 56% 61%, #1e1e26 62%)",
      desc: "文字沿著圓形路徑排列，字頭朝外並持續旋轉；多複製幾層、半徑不同、方向相反就是多圈。",
      run: { fn: "recipe", note: TEXT_ONLY + "圓心在文字圖層的錨點上。", controls: [
        { key: "R", label: "半徑", min: 50, max: 800, step: 10, value: 240 },
        { key: "s", label: "轉速", min: -120, max: 120, step: 5, value: 30, unit: "°/s" }] },
      how: ["選取文字圖層，用橢圓工具畫一個圓形遮色片（按住 Shift 保持正圓）",
            "文字 › 路徑選項 › 路徑 選「遮色片 1」，開啟「反轉路徑」讓字頭朝外、「垂直於路徑」開啟",
            "「第一個邊界」加表達式讓它轉；Ctrl/Cmd+D 複製圖層，遮色片縮小，做出多圈",
            "出場：文字動畫器 › 不透明度 + 選取器，讓字沿著圓一個個出現"],
      code: "// 路徑選項 › 第一個邊界（奇數圈順轉、偶數圈逆轉）\ntime * 30 * ((index % 2) ? 1 : -1)" },

    { group: "文字登場", id: "jt-distort", name: "扭曲登場", en: "Turbulent Distort In",
      swatch: "repeating-linear-gradient(80deg, #fff 0 2px, #222 2px 6px)",
      desc: "字一開始被扭成一條條碎線，接著慢慢收回成清楚的字；停留時還在微微蠕動。量和大小怎麼搭，多試幾組最有趣。",
      run: { fn: "apply", id: "jtdistort", note: "選取文字圖層（細字體最明顯）再按套用。", controls: [
        { key: "amt", label: "起始量", min: 20, max: 300, step: 5, value: 140 },
        { key: "size", label: "扭曲大小", min: 10, max: 200, step: 1, value: 54 },
        { key: "dur", label: "收回秒數", min: 0.5, max: 3, step: 0.1, value: 1.5, unit: "s" }] },
      how: ["建立文字圖層（細字體效果最明顯）", "套 效果 › 扭曲 › 擾亂置換（Turbulent Displace）",
            "「量」從很大（100 以上）打到 0；「大小」調小（10~30）字會碎成線條，調大則是整塊扭動",
            "「演變」加 time 讓字停留時也輕微流動"],
      code: "// 擾亂置換 › 量\nease(time - inPoint, 0, 1.5, 140, 2)\n\n// 擾亂置換 › 大小\n54\n\n// 擾亂置換 › 演變\ntime * 120" },

    { group: "文字登場", id: "jt-blink", name: "閃爍登場（霓虹）", en: "Flicker On per Character",
      swatch: "radial-gradient(circle, #f2ecff 0 20%, #9d6bff 40%, #0b0816 75%)",
      desc: "每個字在不同時間「啪啪」閃幾下才亮起來，像霓虹燈通電。換種子就換一種閃法。一鍵版會順便加上光暈。",
      run: { fn: "recipe", note: TEXT_ONLY, controls: [
        { key: "dur", label: "閃爍時間", min: 0.2, max: 1.5, step: 0.05, value: 0.6, unit: "s" },
        { key: "seed", label: "種子", min: 0, max: 30, step: 1, value: 1 }] },
      how: ["文字圖層 › 動畫 › 不透明度，數值設 0%", "刪掉範圍選取器，新增 › 選取器 › 表達式，在「量」貼下方表達式",
            "套 效果 › 風格化 › 光暈（或 Deep Glow），光暈顏色選紫、粉等霓虹色", "想要不同的閃爍節奏，只改 seed 數字就好"],
      code: "// 表達式選取器 › 量（100 = 熄滅、0 = 亮）\nseedRandom(textIndex + 1, true);\nstart = random(0, 1.2);\nt = time - inPoint - start;\nif (t < 0) 100;\nelse if (t > 0.6) 0;\nelse {\n  seedRandom(Math.floor(time * 20) + textIndex * 100 + 1, true);\n  (random() < 0.5) ? 100 : 0;\n}" },

    { group: "文字登場", id: "jt-boing", name: "Q 彈登場", en: "Boing / Bouncy Pop",
      swatch: "radial-gradient(ellipse 60% 40% at 50% 70%, #ffd166 0 60%, transparent 62%), #23202e",
      desc: "粗體大字從下面彈出來，落定時壓扁、拉高、再晃幾下才停住，像果凍一樣 Q 彈。",
      run: { fn: "recipe", note: TEXT_ONLY + "想讓字從底部壓扁：文字 › 更多選項 › 群組對齊 的 Y 調成正值。", controls: [
        { key: "d", label: "每字延遲", min: 0.03, max: 0.25, step: 0.01, value: 0.09, unit: "s" },
        { key: "k", label: "彈性", min: 0, max: 1, step: 0.05, value: 0.6 },
        { key: "h", label: "起跳高度", min: 0, max: 300, step: 5, value: 120 }] },
      how: [SPLIT + "，每個字錨點移到底邊中央", "縮放 0 → 100%（帶過衝），位置由下往上；影片用 Motion Tools Pro 的彈跳曲線一鍵套用",
            "或直接在縮放貼下方表達式：寬高相反地晃動，就有擠壓拉伸", "所有字錯開幾格，最後一個字可以故意更大、更慢"],
      code: "// 每個字 › 縮放（錨點在底邊）\nd = 0.09;\nt = time - inPoint - (index - 1) * d;\nif (t < 0) [0, 0];\nelse {\n  g = Math.min(t / 0.12, 1);\n  w = 0.27 * Math.sin(t * 16) * Math.exp(-t * 5);\n  [100 * g * (1 - w), 100 * g * (1 + w)];\n}",
      tip: "也可以把「表達式」分頁的「慣性回彈」套在縮放上。" + MTP },

    { group: "文字登場", id: "jt-rgb", name: "色偏登場", en: "Color Offset Fly-in",
      swatch: "linear-gradient(90deg, #2f5bff 0 30%, #fff 30% 70%, #ffd23f 70%)",
      desc: "每個字從不同方向飛進來，後面拖著藍、黃兩層色偏殘影，停下時三層重合成白字。加上方向模糊，速度感和時髦感都有。這個需要複製預合成，請照步驟做。",
      how: ["每個字拆成圖層，位置、旋轉由畫面外不同方向飛入（最後幾個字可以放大一點）",
            "把這組字預合成，複製 3 份：最上層白、下面兩份套「填色」改成藍、黃",
            "藍、黃兩層用下方「時間重映射」表達式，一層晚 2 格、一層早 2 格，飛行時就會錯開成色偏，停下時重合",
            "新增調整圖層套「方向模糊」，方向對著飛行方向；最後再加一點「銳利化」讓停下的字清楚"],
      code: "// 藍色層（預合成）› 時間重映射：比本體晚 2 格\ntime - thisComp.frameDuration * 2\n\n// 黃色層 › 時間重映射：比本體早 2 格\n// time + thisComp.frameDuration * 2",
      tip: "色層的混合模式用「增加」或「螢幕」，重疊處會變亮成白，色偏只在動的時候出現。" },

    { group: "文字登場", id: "jt-tile", name: "並排登場", en: "Tiled Rows Slide",
      swatch: "repeating-linear-gradient(180deg, #9a8cff 0 5px, #1c1c22 5px 9px, #fff 9px 14px, #1c1c22 14px 18px)",
      desc: "同一句字複製成很多行，奇數行從右、偶數行從左滑進來鋪滿畫面，之後持續緩慢捲動，很適合當背景字牆。",
      how: ["做一行文字（可以加「・」當分隔），複製很多行往下排：影片用 Motion Tools Pro 的 Layout 一鍵排列",
            "每一行位置起點在畫面外、終點在畫面內，奇偶行方向相反", "各行錯開 2 格開始，就會有一波一波鋪滿的感覺",
            "之後要持續捲動：位置加 time，或預合成後套「動態拼貼」+「偏移」做無縫循環（「表達式」分頁可直接套下方表達式到位置）"],
      code: "// 每一行 › 位置（複製很多層，自動往下排、奇偶行反向滑入後持續捲動）\ni = index - 1;\ndir = (i % 2 == 0) ? -1 : 1;\nt = time - inPoint - i * 0.08;\nk = ease(t, 0, 0.6, 1, 0);\nx = value[0] + dir * k * thisComp.width + dir * time * 60;\n[x, 80 + i * 90]",
      tip: MTP },

    { group: "文字登場", id: "jt-tilt", name: "3D 傾斜登場", en: "Per-character 3D Tilt",
      swatch: "linear-gradient(120deg, #1c1c22 0 30%, #fff 30% 45%, #9a8cff 45% 60%, #1c1c22 60%)",
      desc: "每個字在 X、Y、Z 三個方向都歪著，依序轉正落定，有種紙片翻進來的立體感。一鍵版會開啟逐字 3D。",
      run: { fn: "recipe", note: TEXT_ONLY, controls: [
        { key: "a", label: "起始角度", min: 20, max: 90, step: 1, value: 70, unit: "°" },
        { key: "d", label: "每字延遲", min: 0.03, max: 0.2, step: 0.01, value: 0.08, unit: "s" }] },
      how: ["文字圖層 › 動畫 › 啟用逐字 3D（Enable Per-character 3D），圖層也開 3D",
            "同一個動畫器 › 新增 › 屬性 › 旋轉，把 X、Y、Z 旋轉都設一個角度（例如 70°、-50°、30°）",
            "範圍選取器「偏移」從 0% 打到 100%，進階 › 形狀選「上斜坡」讓字依序轉正", "加一台攝影機稍微斜著拍，立體感更明顯"],
      code: "// 表達式選取器 › 量\nd = 0.08;\nt = time - inPoint - textIndex * d;\nk = Math.min(Math.max(t / 0.6, 0), 1);\nMath.pow(1 - k, 3) * 100   // 100 = 全歪、0 = 轉正\n\n// 動畫器旋轉數值：X 70°　Y -49°　Z 28°" },

    { group: "文字登場", id: "jt-shake", name: "文字震動", en: "Wiggly Selector Shake",
      swatch: "repeating-linear-gradient(20deg, #ff4f8b 0 3px, #1c1c22 3px 7px)",
      desc: "每個字各自亂抖，像在發抖、生氣或被嚇到。用文字動畫器的「擺動選取器」，連表達式都不用寫。",
      run: { fn: "recipe", note: TEXT_ONLY, controls: [
        { key: "f", label: "擺動/秒", min: 1, max: 20, step: 1, value: 10 },
        { key: "a", label: "幅度", min: 1, max: 12, step: 0.5, value: 4 }] },
      how: ["文字圖層 › 動畫 › 位置，數值設一個小數字（例如 [10, 10]）",
            "刪掉範圍選取器，動畫器 › 新增 › 選取器 › 擺動選取器（Wiggly Selector）",
            "「擺動/秒」決定抖的速度；「關聯性」調低，每個字才會各抖各的", "同一個動畫器再新增「旋轉」幾度，抖起來更生動"],
      code: "動畫器 › 位置 ........ [10, 10]\n擺動選取器 › 擺動/秒 .. 10\n擺動選取器 › 關聯性 ... 0%\n\n// 拆字後的版本：每個字 › 位置\nwiggle(10, 10)" },

    /* ================= 文字質感 ================= */
    { group: "文字質感", id: "tx-chrome", name: "金屬鉻字", en: "Chrome / Metal Text",
      swatch: "linear-gradient(180deg, #fff 0, #b8c0cc 44%, #2a2f38 52%, #5b6574 56%, #f0f4f8 100%)",
      desc: "上亮下亮、中間一條深色反射線的鉻金屬漸層，加亮邊與掃過的光帶，80 年代金屬字、高級感片頭的質感。",
      run: { fn: "apply", id: "chrome", label: "套用簡易版（斜角＋掃光）",
        note: "簡易版只加「斜角 Alpha」和會自動重複的「CC Light Sweep」。鉻金屬的漸層要照步驟 1 用圖層樣式加（腳本沒辦法加圖層樣式）。",
        controls: [
          { key: "depth", label: "斜角厚度", min: 1, max: 12, step: 0.5, value: 4 },
          { key: "period", label: "掃光間隔", min: 1, max: 6, step: 0.1, value: 2.2, unit: "s" }] },
      how: ["選取文字圖層 › 圖層 › 圖層樣式 › 漸層覆蓋：顏色做「白 → 灰 → 深色（窄）→ 灰藍 → 白」，深色那一格就是反射線",
            "同一層再加 圖層樣式 › 斜角和浮雕（內斜角、深度 100~300%、大小 3~6），以及 1~2px 的淺色「描邊」",
            "字後面複製一層深色、往下偏 3~4px 當厚度", "最後套 效果 › 生成 › CC Light Sweep 做掃光"],
      code: "漸層覆蓋 › 顏色停駐點：0% 白、44% 淺灰、52% 深灰、56% 灰藍、100% 白\n斜角和浮雕 › 樣式：內斜角　深度：200%　大小：4\n描邊 › 大小：1　顏色：#FFFFFF　不透明度：40%\n\n// CC Light Sweep › Center：每 2.2 秒掃一次\nt = time % 2.2;\nx = linear(t, 0, 1.6, -200, thisComp.width + 200);\n[x, thisComp.height / 2]",
      tip: "圖層樣式要先「圖層 › 圖層樣式 › 顯示全部」才看得到全部選項；套在文字上，改字時質感會自動跟著。" },

    { group: "文字質感", id: "tx-grunge", name: "做舊磨損字", en: "Grunge / Distressed Text",
      swatch: "radial-gradient(circle at 30% 40%, #191612 0 6%, transparent 7%), radial-gradient(circle at 70% 60%, #191612 0 4%, transparent 5%), #efe4cc",
      desc: "字面上有斑駁的掉漆、刮痕和粗糙邊緣，像老招牌、蓋章、網版印刷。調高抖動就成了逐格「沸騰」的手作感。",
      run: { fn: "apply", id: "grunge", label: "套用粗糙邊緣（生鏽）",
        note: "一鍵版是「粗糙邊緣」（生鏽）＋逐格沸騰。字面斑駁要照步驟 2、3 加雜訊遮罩。",
        controls: [
          { key: "border", label: "邊界", min: 1, max: 30, step: 0.5, value: 6 },
          { key: "fps", label: "沸騰 fps", min: 1, max: 24, step: 1, value: 6 }] },
      how: ["文字預合成，套 效果 › 風格化 › 粗糙邊緣（Roughen Edges），邊緣類型選「生鏽」或「粗糙化」，邊界 3~8",
            "新增純色套 碎形雜訊（縮放 30~60、對比 300 以上），放在文字預合成上方",
            "文字預合成的軌道遮罩選這層雜訊，模式「亮度反轉遮罩」，暗的地方就會被挖掉成斑駁",
            "再疊一張紙張／水泥紋理，混合模式「色彩增值」；想要沸騰感，把粗糙邊緣和雜訊的「演變」加 posterizeTime"],
      code: "// 粗糙邊緣 › 演變（碎形雜訊 › 演變 也一樣）\nposterizeTime(6);\ntime * 360\n\n// 粗糙邊緣 › 邊界\n6",
      tip: "磨損不要平均：用大羽化的遮色片讓雜訊只在字的邊角比較重，看起來才像真的用舊了。" },

    { group: "文字質感", id: "tx-glitter", name: "閃粉燙金字", en: "Glitter / Gold Foil Text",
      swatch: "radial-gradient(circle at 30% 30%, #fff 0 2px, transparent 3px), radial-gradient(circle at 70% 60%, #fff 0 1.5px, transparent 2.5px), linear-gradient(180deg, #fff0b8, #d9a43a 50%, #8a5a12)",
      desc: "金色漸層字面上布滿會一閃一閃的細碎亮點，再加幾顆十字星芒，婚禮、節慶、頒獎字卡的質感。",
      run: { fn: "apply", id: "glitter", label: "套用簡易版（金色＋閃粉）",
        note: "簡易版：濃淡染成金色＋逐格變化的雜訊顆粒＋光暈。白字效果最好；星芒照步驟 4 加。",
        controls: [{ key: "grain", label: "閃粉量", min: 0, max: 60, step: 1, value: 18, unit: "%" }] },
      how: ["文字套 圖層樣式 › 漸層覆蓋：淡金 → 金 → 深金，做出燙金底色",
            "新增純色套 碎形雜訊：縮放 3~8（顆粒很細）、對比 400、亮度往下拉到只剩少數亮點；演變加表達式讓亮點閃動",
            "把這層放在文字上方，軌道遮罩選文字（Alpha 遮罩），混合模式「增加」",
            "星芒：形狀圖層畫四芒星（星形工具、點數 4、內半徑很小），縮放貼下方表達式後複製幾顆，再加光暈"],
      code: "// 碎形雜訊 › 演變：亮點閃爍\ntime * 1500\n\n// 星芒 › 縮放：每顆隨機時間閃一下\nseedRandom(index, true);\nt = (time + random(3)) % 1.5;\ns = (t < 0.5) ? Math.sin(t / 0.5 * Math.PI) * 100 : 0;\n[s, s]",
      tip: "閃粉層用「增加」混合會很亮，不透明度通常降到 40~70% 才不會一片白。" },

    { group: "文字質感", id: "tx-chalk", name: "粉筆手繪字", en: "Chalk Text",
      swatch: "repeating-linear-gradient(100deg, #f4f1ea 0 2px, #1e3a2f 2px 5px)",
      desc: "黑板上的粉筆字：邊緣粗糙、字面有沒塗滿的顆粒，還會逐格微微抖動，像手寫出來的一樣。",
      run: { fn: "apply", id: "chalk", label: "套用粗糙邊緣＋逐格抖動",
        note: "一鍵版是粗糙邊緣（粗糙化）＋擾亂置換，兩個都逐格抖動。字面顆粒照步驟 3 加。",
        controls: [
          { key: "rough", label: "粗糙度", min: 1, max: 12, step: 0.5, value: 3 },
          { key: "amount", label: "抖動量", min: 0, max: 10, step: 0.2, value: 2.4 },
          { key: "fps", label: "抖動 fps", min: 1, max: 12, step: 1, value: 6 }] },
      how: ["文字選一個手寫或圓體字型，預合成", "套 效果 › 風格化 › 粗糙邊緣（粗糙化、邊界 2~4、碎形影響 1）",
            "套 效果 › 雜訊與顆粒 › 雜訊，再用一層細顆粒的碎形雜訊當「亮度遮罩」挖出沒塗滿的顆粒",
            "套 擾亂置換（量 2~4、大小 5），演變加 posterizeTime 做出逐格抖動"],
      code: "// 擾亂置換 › 演變（粗糙邊緣 › 演變 也貼同一段）\nposterizeTime(6);\ntime * 500\n\n// 擾亂置換 › 量\n2.4",
      tip: "背景黑板可以用深綠純色 + 一層大縮放的碎形雜訊（不透明度 10%）做出擦過的痕跡。" },

    { group: "文字質感", id: "tx-emboss", name: "浮雕凸印字", en: "Emboss / Letterpress",
      swatch: "linear-gradient(135deg, #fff 0 20%, #e2dbcf 20% 80%, #8c7b62 80%)",
      desc: "字和紙同一個顏色，只靠一邊亮、一邊暗的邊緣做出凸起（浮雕）或壓進去（凹印）的立體感，名片、喜帖、高級包裝的質感。",
      run: { fn: "apply", id: "emboss", label: "套用斜角 Alpha（光源會流動）",
        controls: [
          { key: "depth", label: "深度", min: 0.5, max: 12, step: 0.5, value: 3 },
          { key: "ang", label: "光源角度", min: -180, max: 180, step: 5, value: -135, unit: "°" }] },
      how: ["背景放紙張紋理或淺色純色，文字填成跟背景幾乎一樣的顏色",
            "文字套 圖層樣式 › 斜角和浮雕：樣式選「浮雕」（凸起）或「枕狀浮雕」；方向「下」就變成凹陷壓印",
            "或用效果：效果 › 透視 › 斜角 Alpha（Bevel Alpha），邊緣厚度 2~4、光源強度 0.6",
            "光源角度做一點點動畫，光影會在字上流動，靜態字卡也有生命"],
      code: "// 斜角 Alpha › 光源角度（斜角和浮雕 › 角度 也可以）\n-135 + Math.sin(time * 0.8) * 25\n\n// 斜角 Alpha › 邊緣厚度\n3",
      tip: "浮雕字要低調才高級：字和紙的顏色差不要超過 5%，主要靠亮邊和暗邊撐出形狀。" },

    { group: "文字質感", id: "tx-riso", name: "錯版印刷字", en: "Risograph Misprint",
      swatch: "linear-gradient(90deg, #ff48b0 0 45%, #7a4bc8 45% 55%, #2a8be0 55%)",
      desc: "螢光粉和藍兩色油墨疊印，各自錯開一點、交疊處變深紫，再加上紙張顆粒，像孔版印刷（Riso）的獨立刊物、海報質感。",
      how: ["文字複製成兩層，填色分別改成螢光粉（#FF48B0）與藍（#0078BF）", "上面那層混合模式改「色彩增值」，交疊的地方自然變深紫",
            "兩層位置各貼下方表達式，製造微小、逐格跳動的套印錯位（可以用「表達式」分頁的套用方式）",
            "最上面疊一層紙張紋理（色彩增值），或用細顆粒碎形雜訊當遮罩挖出沒吃到墨的白點"],
      code: "// 粉色層 › 位置（藍色層把 seed 的 +1 改成 +2）\nposterizeTime(4);\nseedRandom(index + 1, false);\no = 12;\n[value[0] + random(-o, o), value[1] + random(-o, o)]",
      tip: "錯位不用大，3~8px 就夠；要的是「沒對準」的感覺，不是重影。" },

    /* ================= 黏黏球 ================= */
    { group: "黏黏球", id: "gooballs", name: "黏黏球融合", en: "Gooey Metaballs",
      swatch: "radial-gradient(circle at 35% 50%, #9a8cff 0 22%, transparent 23%), radial-gradient(circle at 62% 50%, #9a8cff 0 18%, transparent 19%), linear-gradient(90deg, transparent 38%, #9a8cff 38% 60%, transparent 60%) center/100% 18% no-repeat, #15151c",
      desc: "幾顆球四處漂動，一靠近就像水銀、黏液一樣黏在一起，拉開時牽出脖子再斷開。核心只有兩個效果：高斯模糊 + 簡單阻塞工具。一鍵版會直接建立一個裝好球的示範預合成。",
      run: { fn: "recipe", id: "goo-balls", label: "建立黏黏球示範合成",
        note: "會建立「FXLab · 黏黏球」預合成（裡面每顆球都已寫好漂動表達式）並放進目前合成，不用先選圖層。",
        controls: [
          { key: "n", label: "球數", min: 2, max: 8, step: 1, value: 5 },
          { key: "sp", label: "漂動速度", min: 0.2, max: 2, step: 0.05, value: 0.7 },
          { key: "blur", label: "黏稠度", min: 2, max: 80, step: 1, value: 24 },
          { key: "choke", label: "阻塞", min: 0, max: 60, step: 0.5, value: 10 },
          { key: "color", label: "顏色", type: "color", value: "#9a8cff" }] },
      how: ["形狀圖層畫幾個圓（同一個顏色），每顆位置貼下方表達式，或自己打關鍵影格讓它們靠近、分開",
            "背景先關掉（或放在預合成外面），預合成裡只留球", GOO1, GOO2,
            "想要果凍光澤：預合成外再套 CC Glass 或「斜角 Alpha」，加一點內陰影與高光"],
      code: "// 每顆球 › 位置（複製圖層會依 index 自動錯開）\nseedRandom(index, true);\nr = random(130, 270);\ns = random(0.6, 1.4) * 0.7;\na = time * s + index;\nc = [thisComp.width / 2, thisComp.height / 2];\n[c[0] + Math.cos(a) * r * 1.4, c[1] + Math.sin(a * 1.3) * r * 0.75]\n\n// 預合成 › 高斯模糊 › 模糊度\n24\n// 預合成 › 簡單阻塞工具 › 阻塞遮罩：約 10（數值越大邊越銳利）",
      tip: "模糊越大，球在越遠的距離就開始互相吸過去；阻塞值要跟著加大，邊緣才不會糊。顏色要等阻塞完再上（填色效果或三色調），否則邊緣會發灰。" },

    { group: "黏黏球", id: "goostretch", name: "黏液拉絲", en: "Gooey Stretch",
      swatch: "radial-gradient(circle at 25% 50%, #ffb36b 0 18%, transparent 19%), radial-gradient(circle at 75% 50%, #ffb36b 0 15%, transparent 16%), linear-gradient(#ffb36b, #ffb36b) center/60% 6% no-repeat, #15151c",
      desc: "兩個物件靠近時融成一團、拉開時中間牽出越來越細的黏絲，最後斷開。像起司、糖漿、液態金屬。",
      run: GOO_RUN,
      how: ["用形狀圖層畫兩個圓（或任何物件），同一個顏色，做靠近 → 拉開的動畫",
            "中間再畫一條細線連接兩圓（端點用表達式綁在兩圓中心），線寬隨距離變細", GOO1, GOO2,
            "最後可加 CC Glass 或斜角做出黏液光澤"],
      code: "// 連接線的描邊寬度：兩圓越遠越細，太遠就斷\na = thisComp.layer(\"Blob A\").transform.position;\nb = thisComp.layer(\"Blob B\").transform.position;\nd = length(a, b);\nlinear(d, 60, 440, 24, 0)\n\n// 連接線路徑：用 createPath 綁兩端\n// createPath([fromComp(a), fromComp(b)], [], [], false)",
      tip: "經典的 Goo 組合：高斯模糊 + 色階（只調 Alpha 頻道：輸入黑 100、輸入白 140）效果和簡單阻塞工具一樣，邊緣更好控制。" },

    { group: "黏黏球", id: "gootrail", name: "黏黏拖尾", en: "Gooey Follow Trail",
      swatch: "radial-gradient(circle at 25% 50%, #06d6a0 0 16%, transparent 17%), radial-gradient(circle at 45% 50%, #06d6a0 0 12%, transparent 13%), radial-gradient(circle at 62% 50%, #06d6a0 0 8%, transparent 9%), #15151c",
      desc: "一串大小遞減的球跟著領頭球走，因為模糊融合，整串看起來像一條會流動的黏液蟲，游標特效、Loading 動畫常用。",
      run: GOO_RUN,
      how: ["做好第 1 顆球（領頭）的移動動畫", "第 2 顆球的位置與縮放貼下方表達式，接著 Ctrl/Cmd+D 複製出一整串", GOO1, GOO2],
      code: "// 位置：照抄上一顆，但晚一點\nthisComp.layer(index - 1).transform.position.valueAtTime(time - 0.08)\n\n// 縮放：越後面越小\ns = Math.max(100 - (index - 1) * 10, 20);\n[s, s]" },

    { group: "黏黏球", id: "goomenu", name: "黏黏選單展開", en: "Gooey Menu Split",
      swatch: "radial-gradient(circle at 50% 50%, #f72585 0 22%, transparent 23%), radial-gradient(circle at 50% 15%, #f72585 0 10%, transparent 11%), radial-gradient(circle at 82% 60%, #f72585 0 10%, transparent 11%), radial-gradient(circle at 18% 60%, #f72585 0 10%, transparent 11%), #15151c",
      desc: "中間的大球按下去，小球從裡面黏糊糊地分裂彈出，收回時又被吸回去融成一顆。UI 動效的經典黏液按鈕。",
      run: GOO_RUN,
      how: ["畫一顆大球（Main）與幾顆小球，小球一開始都疊在大球正中央",
            "新增 Null 命名 Ctrl，加 效果 › 表達式控制項 › 滑桿控制，改名 Open",
            "小球位置貼下方表達式；對 Open 打 0 → 100 關鍵影格（套「慣性回彈」會更 Q）", GOO1,
            GOO2 + "；「+」圖示放在預合成外面，才不會被模糊吃掉"],
      code: "// 小球 › 位置（小球圖層排在最上面，index 1~5）\nopen = thisComp.layer(\"Ctrl\").effect(\"Open\")(\"Slider\") / 100;\nn = 5;\na = (index - 1) / n * Math.PI * 2 - Math.PI / 2;\nc = thisComp.layer(\"Main\").transform.position;\nd = 210 * open;\n[c[0] + Math.cos(a) * d, c[1] + Math.sin(a) * d]" },

    { group: "黏黏球", id: "goomelt", name: "融化滴落字", en: "Melting / Dripping Text",
      swatch: "linear-gradient(180deg, #ffaa3c 0 45%, transparent 45%), linear-gradient(90deg, transparent 20%, #ffaa3c 20% 28%, transparent 28% 55%, #ffaa3c 55% 61%, transparent 61%) 0 0/100% 85% no-repeat, #15151c",
      desc: "文字底部像糖漿、蠟燭一樣慢慢往下滴，水滴拉長後底端鼓成圓珠。同樣是「模糊 + 阻塞」讓字和水滴黏在一起。",
      run: GOO_RUN,
      how: ["建立文字圖層，再用形狀圖層畫幾條細長圓角矩形當水滴，頂端藏在字的底部",
            "每條水滴的「大小」貼下方表達式讓它往下伸長；底端再放一顆小圓（位置跟著長度走）", GOO1, GOO2,
            "最後加 CC Glass 或「斜角 Alpha」+ 高光，就有蠟、糖漿的光澤"],
      code: "// 水滴矩形 › 大小（錨點放在頂端）\nseedRandom(index, true);\ndelay = random(0, 1.2);\nspd = random(40, 130);\nL = Math.max(0, time - inPoint - delay) * spd;\n[value[0], L]\n\n// 預合成 › 高斯模糊 › 模糊度：10" },

    /* ================= 特殊鏡頭 ================= */
    { group: "特殊鏡頭", id: "lens-fisheye", name: "魚眼鏡頭", en: "Fisheye (Optics Compensation)",
      swatch: "radial-gradient(circle, #4cc9f0 0 20%, #33206e 55%, #000 72%)",
      desc: "畫面中央被放大、四周往內彎，像透過門上的貓眼或極限運動的魚眼鏡頭看。",
      run: { fn: "apply", id: "fisheye", note: "選取圖層，或勾「建立調整圖層」套在整個畫面。",
        controls: [{ key: "fov", label: "魚眼強度", min: 0, max: 170, step: 1, value: 60 }] },
      how: ["在素材（或調整圖層）套 效果 › 扭曲 › 光學補償（Optics Compensation）",
            "加大「視野（FOV）」就會出現魚眼桶狀變形；「反轉鏡頭扭曲」不要勾（勾了是反過來把魚眼拉平）",
            "四周被拉出去的空白：先把素材放大一點，或先套「動態拼貼」勾鏡像邊緣",
            "圓形魚眼：再加一個圓形遮色片（羽化 5~20），外面留黑；想要更強可改用 CC Lens 或「凸出」"],
      code: "// 光學補償 › 視野（FOV）：從平常慢慢變魚眼\nease(time - inPoint, 0, 1, 0, 64)",
      tip: "魚眼很適合搭配「撞擊震動」或滑板、跑酷素材；文字字卡套一點點（FOV 20 左右）就會有鏡頭感。" },

    { group: "特殊鏡頭", id: "lens-tiltshift", name: "移軸微縮", en: "Tilt-shift Miniature",
      swatch: "linear-gradient(180deg, #7a6a99 0 30%, #f6c27a 42% 58%, #3d5f8a 70%)",
      desc: "只留中間一條清楚、上下都模糊，再把色彩調豔，真實的城市、街景就像桌上的模型玩具。",
      run: { fn: "apply", id: "tiltshift", label: "建立移軸調整圖層",
        note: "會建立調整圖層：高斯模糊＋色相/飽和度，並加一個反轉、羽化的遮色片當清晰帶。清晰帶位置建立後可直接拖遮色片調整。",
        controls: [
          { key: "blur", label: "模糊", min: 2, max: 60, step: 1, value: 20 },
          { key: "pos", label: "焦點位置", min: 20, max: 80, step: 1, value: 60, unit: "%" },
          { key: "band", label: "清晰帶", min: 3, max: 40, step: 1, value: 12, unit: "%" },
          { key: "sat", label: "飽和度", min: 0, max: 60, step: 1, value: 25 }] },
      how: ["素材最好是從高處往下拍的街景、廣場",
            "新增純色套「漸層」：中間黑、上下白，預合成成 Blur Map 並關閉顯示",
            "素材套 效果 › 模糊與銳利化 › 攝影機鏡頭模糊（Camera Lens Blur），模糊圖層選 Blur Map：白的地方模糊、黑的地方清楚",
            "再用 Lumetri 拉高飽和度與對比；影片加快 2~4 倍、或 posterizeTime(12) 讓動作一頓一頓，模型感更強"],
      code: "// 攝影機鏡頭模糊 › 模糊半徑\n21\n\n// 讓移動中的人車有「定格模型」感：\n// 素材預合成後啟用時間重映射，貼上：\nposterizeTime(12);\ntime * 3   // 3 倍速",
      tip: "沒有俯拍素材效果會大打折扣；平視拍攝的畫面做移軸，只會看起來像對焦失敗。" },

    { group: "特殊鏡頭", id: "lens-anamorphic", name: "變形寬銀幕鏡頭", en: "Anamorphic Look",
      swatch: "linear-gradient(180deg, #000 0 18%, transparent 18% 82%, #000 82%), linear-gradient(180deg, transparent 47%, #5b8cff 49% 51%, transparent 53%), #151a33",
      desc: "電影感三件套：上下黑邊做成 2.39:1、亮點拉出長長的水平藍色光條、背景散景是直立的橢圓。一鍵版先幫你加黑邊。",
      run: { fn: "recipe", id: "bars", label: "加上寬銀幕黑邊",
        note: "會在最上層建立黑色純色＋反轉遮色片，不用先選圖層。光條照步驟 2 做。",
        controls: [{ key: "ratio", label: "比例", type: "choice", labels: ["2.39:1", "2.0:1", "1.85:1"], value: 0 }] },
      how: ["黑邊：新增黑色純色，畫一個置中的矩形遮色片並反轉（或用下方表達式算出上下黑條高度）",
            "光條：複製素材一層，套「色階」只留最亮的光點 → 「方向模糊」方向 90°、長度很大 → 「濃淡」或三色調染成藍色，混合模式「增加」",
            "直立橢圓散景：用 攝影機鏡頭模糊，「光圈形狀」選圓形，並把「長寬比」調成 0.7 左右",
            "一鍵版光條：Optical Flares 有很多 Anamorphic 預設"],
      code: "// 黑條形狀圖層 › 矩形大小（上、下各一條）\nh = (thisComp.height - thisComp.width / 2.39) / 2;\n[thisComp.width, h]\n\n// 方向模糊 › 模糊長度（光條長度）\n400" },

    { group: "特殊鏡頭", id: "lens-prism", name: "稜鏡鏡頭", en: "Prism Lens FX",
      swatch: "linear-gradient(90deg, #c9786a 0 40%, rgba(255,120,200,.6) 45%, rgba(180,220,255,.6) 50%, rgba(255,220,120,.6) 55%, #c9786a 60%)",
      desc: "像在鏡頭前放一塊稜鏡：畫面一側出現半透明的重複殘影，邊緣帶彩虹色散，夢幻、MV、時尚片常用。需要複製預合成，請照步驟做。",
      how: ["素材預合成後複製 2 份，混合模式改「濾色」，不透明度 30~50%",
            "複本往旁邊偏移，其中一份水平翻轉（縮放 [-100, 100]）當鏡射，再用大羽化遮色片只留畫面一側",
            "三份分別套「移位頻道」或濃淡，各偏一點點，邊緣就出現彩虹色散",
            "複本位置加慢速 wiggle，殘影會跟著呼吸飄動；內建 CC Kaleida 小量也能做出多面稜鏡"],
      code: "// 殘影複本 › 位置：偏移 + 緩慢飄動\nw = wiggle(0.4, 12);\n[w[0] + 160, w[1]]\n\n// 殘影複本 › 不透明度\n35" }
  ];

  function hexToRgb01(hex) {
    var n = parseInt(hex.slice(1), 16);
    return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
  }
  function fmt(c, v) { return v + (c.unit || ""); }

  function copyText(txt) {
    var ta = document.createElement("textarea");
    ta.value = txt;
    ta.style.position = "fixed"; ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.select();
    var okc = false;
    try { okc = document.execCommand("copy"); } catch (e) {}
    ta.remove();
    UI.toast(okc ? "已複製，回到 AE 貼上即可" : "複製失敗，請手動選取", !okc);
  }

  function buildCard(x) {
    var card = el("div", "card");
    var head = el("div", "card-head");
    var sw = el("div", "swatch");
    sw.style.background = x.swatch;
    head.appendChild(sw);
    var titleBox = el("div");
    titleBox.appendChild(el("div", "card-title", x.name));
    titleBox.appendChild(el("div", "expr-en", x.en + (x.run ? "" : " · 照步驟做")));
    head.appendChild(titleBox);
    head.appendChild(el("div", "chev", "▸"));
    card.appendChild(head);

    var body = el("div", "card-body");
    body.appendChild(el("div", "expr-desc", x.desc));

    var inputs = {};
    if (x.run) {
      x.run.controls.forEach(function (c) {
        var row = el("div", "ctrl");
        row.appendChild(el("label", null, c.label));
        var input;
        if (c.type === "choice") {
          input = el("select");
          c.labels.forEach(function (lb, i) { var o = el("option", null, lb); o.value = i; input.appendChild(o); });
          input.value = c.value;
        } else if (c.type === "color") {
          input = el("input"); input.type = "color"; input.value = c.value;
          row.appendChild(input);
          row.appendChild(el("span"));
          inputs[c.key] = input;
          body.appendChild(row);
          return;
        } else {
          input = el("input");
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
          body.appendChild(row);
          return;
        }
        row.appendChild(input);
        inputs[c.key] = input;
        body.appendChild(row);
      });
      if (x.run.note) body.appendChild(el("div", "expr-tip", x.run.note));
      var btn = el("button", null, x.run.label || "套用「" + x.name + "」");
      body.appendChild(btn);

      var readParams = function () {
        var out = {};
        x.run.controls.forEach(function (c) {
          var v = inputs[c.key].value;
          out[c.key] = c.type === "color" ? hexToRgb01(v) : c.type === "choice" ? parseInt(v, 10) : parseFloat(v);
        });
        return out;
      };
      var runId = x.run.id || x.id;
      btn.addEventListener("click", function () {
        var script = x.run.fn === "apply"
          ? "FXLab.apply(" + JSON.stringify(runId) + "," + JSON.stringify(readParams()) + "," + UI.useAdjust() + "," + JSON.stringify(x.name) + ")"
          : "FXLab.recipe(" + JSON.stringify(runId) + "," + JSON.stringify(readParams()) + "," + JSON.stringify(x.name) + ")";
        UI.evalHost(script).then(UI.showResult);
      });

      // 即時更新：只有特效組合（apply）才有
      if (x.run.fn === "apply") {
        var timer;
        body.addEventListener("input", function () {
          if (!UI.isLive()) return;
          clearTimeout(timer);
          timer = setTimeout(function () {
            UI.evalHost("FXLab.update(" + JSON.stringify(runId) + "," + JSON.stringify(readParams()) + ")").then(function (res) {
              var r = UI.parse(res);
              if (!r.ok) UI.toast(r.msg, true);
            });
          }, 150);
        });
      }
    }

    // 製作步驟（可收合）
    var howBtn = el("button", "ghost", x.run ? "▸ 看製作步驟與表達式" : "▾ 製作步驟與表達式");
    var howBox = el("div", "how-box");
    if (x.run) howBox.hidden = true;
    howBtn.addEventListener("click", function () {
      howBox.hidden = !howBox.hidden;
      howBtn.textContent = (howBox.hidden ? "▸ 看" : "▾ ") + "製作步驟與表達式";
    });
    var ol = el("ol", "how-steps");
    x.how.forEach(function (s) { ol.appendChild(el("li", null, s)); });
    howBox.appendChild(ol);
    if (x.code) {
      var pre = el("pre", "how-code", x.code);
      howBox.appendChild(pre);
      var cp = el("button", "ghost mini-copy", "複製表達式");
      cp.addEventListener("click", function () { copyText(x.code); });
      howBox.appendChild(cp);
    }
    if (x.tip) howBox.appendChild(el("div", "expr-tip", "💡 " + x.tip));
    body.appendChild(howBtn);
    body.appendChild(howBox);

    card.appendChild(body);
    head.addEventListener("click", function () { card.classList.toggle("open"); });
    card._hay = (x.name + " " + x.en + " " + x.desc + " " + x.group).toLowerCase();
    return card;
  }

  var list = document.getElementById("guideList");
  var search = document.getElementById("guideSearch");
  var groups = {}, order = [];
  G.forEach(function (x) {
    if (!groups[x.group]) {
      groups[x.group] = { head: el("div", "group-head", x.group), cards: [] };
      order.push(x.group);
    }
    groups[x.group].cards.push(buildCard(x));
  });
  order.forEach(function (g) {
    groups[g].head.textContent = g + "（" + groups[g].cards.length + "）";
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
