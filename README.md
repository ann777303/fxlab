# FX Lab：After Effects CEP 特效面板

一個停靠在 AE 介面裡的 HTML 面板。點一下就能把整組特效套到選取的圖層上，再用滑桿調整參數。

## 內建的 7 種效果

| 預設 | 用到的 AE 內建特效 |
|---|---|
| 夢幻光暈 | Glow |
| 復古底片 | Tint + Noise |
| 雙色調 | Tint（自訂暗部、亮部顏色） |
| 數位故障 | Wave Warp（方波）+ Noise |
| 像素化 | Mosaic |
| 色調分離 | Posterize |
| 柔焦 | Gaussian Blur |

## 安裝

1. 在這個資料夾裡用 PowerShell 執行 `install.ps1`。它會開啟 CEP 除錯模式，並把面板複製到 `%APPDATA%\Adobe\CEP\extensions\FXLab`。
2. 重新啟動 After Effects。
3. 從 **視窗 > 擴充功能 > FX Lab** 開啟面板。

## 使用

- **套用**：先選取圖層，展開一種效果，按「套用」。
- **建立調整圖層**：勾選後不會改動原本的圖層，而是在選取圖層上方新增一個調整圖層來放特效。
- **即時更新**：選取已經套用過效果的圖層，拖動滑桿時 AE 畫面會跟著變化。
- **雙擊滑桿**：回到預設值。
- **移除**：刪掉選取圖層上所有名稱以 `FXLab ·` 開頭的特效。
- 所有操作都能用 Ctrl+Z 復原。

### 「我的外掛」分頁

- **已安裝的特效**：每次開啟面板時，都會向 AE 讀取目前載入的全部特效（包含第三方外掛）。新裝的外掛重開 AE 後會自動出現；按「重新整理」也能重新讀取。點一下就會加到選取的圖層上。
- **存成我的預設**：先在 AE 裡把特效調好（可以混用多個外掛），選取那個圖層，取名後按「儲存」。之後就能一鍵套用到其他圖層。預設存在面板裡，重開 AE 也會保留。
- **限制**：外掛內部的自訂資料（例如外掛自己的預設、曲線、圖層選擇器）沒辦法存，只會存數字、顏色、座標、勾選和下拉選單。

### 自動更新

面板每次開啟時，會去 GitHub 讀 `FXLab/version.json`。如果版本號比本機新，就下載 `files` 清單裡的所有檔案、覆蓋舊檔，然後重新載入面板。頁尾會顯示目前版本，也可以按「檢查更新」手動檢查。

- 更新來源設定在 `js/updater.js` 的 `REPO`（格式是 `帳號/儲存庫`）。儲存庫必須是公開的。
- 發佈新版的步驟：改好程式 → 把 `version.json` 的版本號加大 → 推送到 GitHub。
- 如果新版改到 `CSXS/manifest.xml`，面板會提示要重新啟動 AE。

## 專案結構

```
FXLab/
├─ CSXS/manifest.xml   擴充功能設定（ID、支援的 AE 版本、面板大小）
├─ index.html          面板介面
├─ css/style.css
├─ js/main.js          面板邏輯；用 evalScript 呼叫 AE
├─ jsx/host.jsx        ExtendScript，實際操作 AE 的圖層與特效
└─ .debug              遠端除錯設定
```

## 新增自己的效果

1. 在 `jsx/host.jsx` 的 `PRESETS` 裡新增一個項目，填入特效的 matchName，以及「參數名稱 → 第幾個屬性」的對應。
2. 在 `js/main.js` 的 `PRESETS` 裡加上同一個 `id` 和滑桿設定。

要查特效的 matchName，可以在 AE 裡選一個已套用的特效，到 **檔案 > 指令碼 > 執行指令碼檔案** 執行：
`alert(app.project.activeItem.selectedProperties[0].matchName)`

## 除錯

AE 開著面板時，用 Chrome 開 `http://localhost:8088`，就能使用 DevTools（Console、Elements）。

## 限制

CEP 面板本身不能處理像素，所以這裡的「特效」是把 AE 內建特效組合起來。如果想寫全新的像素演算法，就需要用 C++ 的 AE SDK 做 `.aex` 插件。
另外，Adobe 正逐步改用 UXP 取代 CEP，不過到目前為止 AE 仍然支援 CEP。
