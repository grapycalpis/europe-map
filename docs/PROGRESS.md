# 開發進度

## 基準及架構

- Fork 起點 `c30f5a9c44cebeeb11233a10f56c9030e7b6a2a2`。本機及遠端在開始工作時一致。
- 原版完整驗證通過 18 個朝代、224 個快照、25,699 個歷史多邊形。原版拓撲、來源、行政區、專題、回饋和流量 Worker、效能及三種螢幕尺寸的版面測試皆已執行。原版版面稽核需以能啟動 Chromium 的本機權限執行。
- 歐洲版採用獨立靜態建置，保留原版原始資料和測試供回歸。重用 SVG Mercator 投影、相對於指標的相機縮放和靜態專題架構。
- 正式發布狀態跟隨 [本 fork GitHub Actions](https://github.com/grapycalpis/europe-map/actions/workflows/deploy-pages.yml)。開始工作時，正式網址回傳 404，尚無 Actions 執行紀錄。發布版本可由 [version.json](https://grapycalpis.github.io/europe-map/version.json) 核對。

## 首版內容

- 已建立地圖、時間軸、歷史資料模型、來源稽核、搜尋索引與獨立文章。快照與文章逐批查核，數量以產物的資料頁和 `version.json` 為準。
- 已匯入七個歷史疆域快照。快照包含概略資料與覆蓋說明，地圖的現代參考幾何和歷史疆域是獨立可切換圖層。
- 下一批以北歐、東歐、巴爾幹與中世紀政權補齊。需補高程、政權沿革與統治者、歷史地名時段、人物行跡、完整英文長文與更深入的地理練習。
- 高精度疆界、歷史海岸線與快照未覆蓋年份仍待研究。未收錄的來源與事件不出現在發布資產。

## 0.1.0 本機驗收

- 工程文件提交 `ff19d38c6155534d55b6d23df7ac9a444d65b9a2`。
- 原版拼音搜尋 25 項測試通過。歐洲版 8 項資料、紀年、搜尋、幾何與靜態產物回歸測試通過。
- Chromium 的桌面 1366×900 和觸控 390×844 測試通過。測過搜尋、詳細文章、重新整理、英文介面、地圖重設、時間軸縮放、疆域比較、缺年回饋及 GeoJSON 下載。HTTP smoke 測試涵蓋 32 篇文章和七個疆域快照。
- 史料包含西元前 447 年到 2004 年的 32 個事件（Tier 1／2／3 為 3／7／22）、14 位人物、35 處地點、13 個政權與 67 筆歷史來源。七個快照共有 99 個政治疆域圖徵。
- 發布前以 GitHub API 驗證 Pages 已啟用、來源為 workflow，目標為指定網站。Actions 已啟用。最新正式部署的 SHA 由該次 workflow 及正式站 `version.json` 自動維護。

## GitHub Pages 首次發布

- 已確認 `main` 的 `df1ab32daf72fdddaa285366a5382f6514ddb207` 於 [Deploy GitHub Pages #46681815577](https://github.com/grapycalpis/europe-map/actions/runs/46681815577) 建置、測試與部署成功。
- 以正式 HTTPS 網址驗證同一 SHA、32 篇專題、七個快照。桌面與觸控 Chromium 操作流程通過，未發現 JavaScript 或 HTTP 錯誤。

## 0.2.0 歷史知識與教學功能

- 文章內容按事件載入，靜態專題入口、逐節來源及深層連結可各自使用。
- 地理測驗取用目錄中的史實與已收錄地點。答案可在地圖定位，或直接進入完整歷史文章。
- 選用 stdio MCP 提供唯讀的目錄、文章、年份與疆域查詢。GitHub Actions 增加 Chromium 桌面與觸控流程驗證。
- 新增 11 件史事，擴及古典希臘、黑海、北歐、波蘭及巴爾幹。新版目錄共有 43 個事件（Tier 1／2／3 為 3／12／28）、17 位人物、45 處地點、14 個政權及 93 筆歷史來源，事件涵蓋西元前 776 年至 2025 年。七個疆域快照共有 99 個政治疆域圖徵。
- 產物約 1.31 MiB，首次載入預算估計 214 KiB gzip。現行正式版提交與對應結果由 [version.json](https://grapycalpis.github.io/europe-map/version.json) 和 [Actions 執行記錄](https://github.com/grapycalpis/europe-map/actions/workflows/deploy-pages.yml) 提供。
