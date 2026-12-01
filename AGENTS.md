# 歐洲時序開發規範

- 正式網站由 `node scripts/europe/build.mjs` 產生至 `_site/`，發布目標是 `https://grapycalpis.github.io/europe-map/`。新增資源應在根路徑與子路徑環境都可使用。
- 優先使用原生 HTML、CSS、JavaScript、SVG 與靜態 JSON。以相對路徑連結網站資源。新功能需考慮鍵盤、觸控、手機版及缺資料的年份。
- 史料放在 `data/europe/`。查閱原始或可靠來源，再新增史料及具穩定識別碼的資料。正文主語言是臺灣繁體中文，專名保留英文和可查詢別名。
- 民用紀年使用帶符號整數。西元前為負數。年表不可出現 0 年。時間區間包含起訖兩年，精確度不足時另標示約略日期。
- 依 `docs/HISTORICAL_STYLE_GUIDE.md` 處理因果、來源及疆域。只發布有處理文件與授權的 GIS 來源。歷史快照只用於其記錄年份。
- 提交前執行 `node scripts/europe/build.mjs`、`node --test scripts/europe/*.test.mjs` 及 `git diff --check`。改動操作流程時，依 `docs/DEPLOYMENT.md` 驗證子路徑及桌面和行動瀏覽器。
- 正式網站僅發布歐洲版資產。原版檔案與測試供比對及移植。保留 DeanChensj 署名、衍生說明及 GPL-3.0 授權；未取得相容授權的素材不進發布產物。
- 提交採用 Conventional Commits。更新 `docs/PROGRESS.md` 與相關資料或架構文件，只將變更推送到本 fork。
