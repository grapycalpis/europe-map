# 專案架構與原版稽核

## 原版基準

稽核對象是 fork 的起始提交 `c30f5a9c44cebeeb11233a10f56c9030e7b6a2a2`，使用工作樹內的 README、授權、程式、資料、工人服務與部署設定。

| 面向 | 原版行為與遷移判斷 |
| --- | --- |
| 投影與鏡頭 | `js/app.js` 的 Mercator 投影將經緯度轉成 SVG 路徑。鏡頭以 `viewBox` 控制，縮放以指標為錨，另有觸控與鍵盤控制。歐洲版保留其投影和縮放算法，依歐洲範圍重新設定鏡頭和資料。 |
| 空間底圖 | `js/china_geo_data.js` 含現代省界、地理索引與水系，`assets/terrain/` 的 WebP 圖磚覆蓋中國區域。`geojson/` 提供 Leaflet 示例與定位輔助。歐洲版使用 Natural Earth 的公共領域向量資料。 |
| 快照 | `data/atlas/index.json` 將朝代鍵對到區間與快照。`scripts/build_atlas.js` 將來源編碼為拓撲去重、VLQ 格式，再由 `js/atlas_boot.js`、`js/atlas_snapshots.js` 與 `js/snapshots/` 延遲解碼。資料量較小的歐洲版直接使用按年分割的 GeoJSON。 |
| 政權與年份 | `js/map_data.js` 的年段、年號、在位者、階段、里程碑與聚落以主要朝代為中心，其他政權由快照附帶。歐洲版資料以各自存續時間的政權和有明確年份的快照表達並立實體。 |
| 地點與事件 | 原版里程碑和地點軼事分散於 `map_data.js`、`lore_core.js`、`lore_detail.js` 與人工來源表，常用朝代、年及座標識別。歐洲版以事件、城市、政權與來源的穩定 ID 連結。 |
| 人物與沿革 | `atlas_person.js`、`atlas_genealogy.js` 結合人物路線、沿革、聚落、年號與史事。歐洲版先建立可搜尋且可定位的人物與地點資料，路線、政權行政層級及君主繼承等待可用史料。 |
| 搜尋與語言 | `atlas_search.js` 搜尋朝代、拼音、年號、人物與地點。`i18n_dict.js` 和 `zh_hant.js` 主要處理中國地名與內容翻譯。歐洲版保留本地索引和快速排序概念，使用明確的臺灣正體標籤與可重音折疊的別名。 |
| 文章 | `scripts/build_seo_topics.js` 使用 `scripts/topics/` 與 `data/topics/` 產生朝代、故事、人物及地點頁，同步中國版首頁、sitemap、llms.txt。歐洲版沿用建置期模板與純靜態文章、相對深層連結及跳轉地圖模式。 |
| 來源 | `js/milestone_sources.js` 與 `data/sources/` 維護里程碑書目、人物、行跡及稽核基準。歐洲版將逐節引用放進史料，GIS 有獨立授權目錄。 |
| 測試 | `scripts/validate_atlas.js`、`scripts/tests/` 測試來源、拓撲、搜尋、API、相容性與互動。另有 pinyin、效能、SEO、版面及 Worker 稽核。舊測試仍可重跑，歐洲版 CI 執行對應驗證。 |
| API、音訊與測驗 | `atlas_api.js`、`scripts/mcp_server.js` 提供面向原版的查詢。原版亦有語音導覽與找圖測驗。首版提供本地瀏覽器 API、瀏覽器摘要朗讀、資料與搜尋索引，另提供地理測驗與選用的本地 MCP。 |
| SEO、PWA 與部署 | 原版 `index.html`、`manifest.webmanifest`、`llms.txt`、`robots.txt`、`sitemap.xml` 深度依賴 `deanchen.me/jiangshan-map`。原 Pages 工作流程會打包大量原版資產，Docker 則用 Node 產生文章後以 Nginx 提供。歐洲版以明確的檔案清單建置、重建標準網址與索引、以相對路徑支援 GitHub Pages 和本地部署。 |
| 外部服務與版權 | `atlas_track.js`、`atlas_feedback.js`、`workers/` 帶有原站端點。CHGIS 地區邊界受獨立條款約束，DataV 省界亦另有條款。歐洲版產物排除這些服務、圖層與其他原版歷史資產，保留作者及原版連結。 |

## 歐洲版

- `site/index.html` 與 `site/atlas.css` 提供地圖、閱讀欄、搜尋及年表。瀏覽器僅載入同源靜態資源。
- `site/map-engine.js` 是純地理投影與相機控制。SVG 地圖渲染和標記在 `site/map-view.js`。資料與 UI 狀態由 `site/atlas.js` 綁定。
- 歷史疆域面、邊界輪廓、選取輪廓和政權標籤使用同一快照幾何。選取時以政權 ID 為單位繪出該年的所有圖形分部。標籤以地圖比例與可用空間決定顯示順序，常用短名及代表點在 `site/territory-labels.js` 維護。現代國界仍是獨立的預設關閉圖層。
- `site/model.js` 處理紀年、篩選、搜尋索引及深層連結。政權可在同一時期共存。各記錄用 ID 關聯，文章內因果類型與單純共時分開表示。
- `data/europe/history.json` 存放歷史記錄。GIS 來源與快照存放於 `data/europe/geo/`，可由 `scripts/europe/import-geo.py` 重現。
- `scripts/europe/schema.mjs` 實作資料合約與參照檢查。`build.mjs` 建立文章頁、搜尋索引、版本及發布產物。歷史疆域逐年請求，文章正文於詳細閱讀時按事件請求。首次載入的歷史目錄保留雙語摘要、索引和來源書目，已載入的資料在瀏覽器工作階段重用。發布的樣式、模組及 JSON 請求帶有同一版 Git 提交標記，讓升版後的瀏覽器載入同一個版本的相依資源。
- `window.atlasAPI` 提供 `getYear()`、`setYear(year)`、`search(query)`、`eventsAt(year)`、`snapshots()` 及非同步 `snapshot(year)` 和 `article(id)`。未收錄年份的快照回傳 `null`。
- 深層連結使用 `?year=1648&event=peace-of-westphalia` 形式。可選 `place`、`person`、`polity` 或快照內的 `territory`，並透過 `lang=en`、`compare=1815` 指定介面和比較年份。靜態文章使用實際目錄。

- `scripts/europe/mcp-server.mjs` 提供唯讀 stdio MCP 查詢。使用版本 2025-06-18 的協定，從本機工作樹讀取文章與書目。
