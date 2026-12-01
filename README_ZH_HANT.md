# 歐洲時序 · Chronicles of Europe

以互動地圖和時間軸閱讀有來源的歐洲歷史。可搜尋事件、城市、人物與政權，沿著相關條目探索歷史背景與影響，並比較已整理年份的疆域。網站介面使用臺灣繁體中文及英文，歷史文章以繁體中文為主。

[正式網站](https://grapycalpis.github.io/europe-map/) · [English](README.md) · [資料與授權](docs/DATA_SOURCES.md)

## 本機執行

使用 Node.js 24 以上及 Python 3。

```sh
node scripts/europe/build.mjs
node --test scripts/europe/*.test.mjs
python3 -m http.server 8000 --directory _site
```

開啟 [localhost:8000](http://localhost:8000/)。輸入年份時，負數代表西元前。點選地圖標記、疆域或搜尋結果可閱讀原文、查閱來源及分享選取年月。疆域圖例提供其政治關係與來源，圖層可切換當代國界、比較快照以及下載 GeoJSON。也可以從選單開啟地理測驗，並從答案回到有來源的事件與地圖。

[架構與原版稽核](docs/ARCHITECTURE.md) · [開發計畫](docs/DEVELOPMENT_PLAN.md) · [開發進度](docs/PROGRESS.md) · [歷史撰寫規範](docs/HISTORICAL_STYLE_GUIDE.md) · [部署](docs/DEPLOYMENT.md)

## 選用本地 MCP

在 MCP 用戶端以 `node` 啟動 `scripts/europe/mcp-server.mjs`，參數使用此檔案的絕對路徑。支援目錄搜尋、含書目的文章查閱、指定年份的事件與疆域快照。工具透過標準輸出入讀取本機資料。

## 原版及授權

本專案衍生自 [DeanChensj 的 Jiangshan Atlas](https://github.com/DeanChensj/jiangshan-map)。原版程式著作權 © 2026 DeanChensj。歐洲版於 2026 年 12 月改造地圖引擎與介面，建置歐洲地圖、歷史文章及歷史資料。程式及歐洲時序原創文字使用 [GPL-3.0](LICENSE)，底圖與歷史幾何沿用各自的授權。
