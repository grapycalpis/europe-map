# GitHub Pages 部署

正式站網址為 [https://grapycalpis.github.io/europe-map/](https://grapycalpis.github.io/europe-map/)。發布來源為 `grapycalpis/europe-map` 的 `main` 分支，部署環境為 `github-pages`。

## 本機重現

使用 Node.js 24。建置程式會驗證資料並將發布檔案集中到 `_site/`。透過 HTTP 執行，讓瀏覽器能正常載入模組與 GeoJSON。

```sh
node scripts/europe/build.mjs
node --test scripts/europe/*.test.mjs
python3 -m http.server 4173 --bind 127.0.0.1 --directory _site
```

在本機開啟 `http://127.0.0.1:4173/`。執行下列命令以重現 GitHub Pages 的專案子路徑。

```sh
preview_dir=$(mktemp -d)
ln -s "$(pwd)/_site" "$preview_dir/europe-map"
python3 -m http.server 4173 --bind 127.0.0.1 --directory "$preview_dir"
```

在另一個終端機驗證 `http://127.0.0.1:4173/europe-map/`。

```sh
node scripts/europe/smoke.mjs http://127.0.0.1:4173/europe-map/
node scripts/europe/browser-check.mjs http://127.0.0.1:4173/europe-map/
```

瀏覽器測試需要 Playwright 1.62.1 與 Chromium。若採用已安裝的工具，可用 `PLAYWRIGHT_MODULE` 及 `CHROMIUM_EXECUTABLE` 指定模組及瀏覽器路徑。
地圖回歸使用 1280px 桌面及 390px 觸控視窗，涵蓋預設 1914 年、政權標籤語言、現代國界切換、鍵盤選取、縮放後點選小型政權，以及切換至 1648 年和 1815 年。

也可選用 `docker compose up --build`，再開啟 `http://127.0.0.1:8008/`。

## GitHub Actions

`Deploy GitHub Pages` 會在推送到 `main`、向 `main` 發出 Pull Request 或手動執行時，建置資料、靜態網頁與搜尋索引，再執行回歸測試、專案子路徑的 HTTP 驗證及 Chromium 的桌面和觸控流程。檢查通過後，只有指定 fork 的 `main` 能上傳並發布 `_site/`。部署工作確認 GitHub 設定的站址與正式站吻合，接著透過 HTTPS 測試已發布的資源，核對 `version.json` 裡的提交 SHA。同一分支每次只執行一個發布流程，GitHub 可能以新的執行取代等待中的執行。

建置工作的 GitHub Token 具備 `contents: read`。部署工作另具備 `pages: write` 和 `id-token: write`。標準部署使用 GitHub 自動簽發的 Token 與 OIDC。Legacy Atlas Integrity CI 保留了上游的資料與功能回歸測試，可以手動執行。

發布時只上傳 `_site/`。網址使用相對路徑載入網站資源，獨立文章以實際目錄提供，版本識別不依賴路由重寫。GitHub Pages 限制部署大小為 1 GB，部署時限為 10 分鐘。地理資料收錄及網頁效能檢查應保留足夠餘裕。[GitHub Pages 限制](https://docs.github.com/en/pages/getting-started-with-github-pages/github-pages-limits)

## 首次設定與查核

1. 具有設定權限的管理者前往 [Settings → Pages](https://github.com/grapycalpis/europe-map/settings/pages)，將 **Build and deployment → Source** 設定為 **GitHub Actions**。確認顯示的站址是上述 `github.io` 網址。
2. 若 fork 的 Actions 尚待啟用，前往 [Actions](https://github.com/grapycalpis/europe-map/actions) 依頁面提示啟用工作流程。也可以從 [Actions 設定](https://github.com/grapycalpis/europe-map/settings/actions) 確認官方 Actions 可用。
3. 在 [Deploy GitHub Pages](https://github.com/grapycalpis/europe-map/actions/workflows/deploy-pages.yml) 選擇 **Run workflow**，以 `main` 執行。`github-pages` 環境可以從 [Environments](https://github.com/grapycalpis/europe-map/settings/environments) 查核。工作流程已設有 `main` 分支及目標 fork 的發布條件。
4. 檢查 build、deploy 與發布後的驗證步驟。成功時，執行摘要會列出站址與 SHA。正式站須另外實測瀏覽器的地圖、時間軸、搜尋、文章與手機版。

有 GitHub CLI 及適當權限時，可透過下列指令查核狀態。

```sh
gh auth status
gh api repos/grapycalpis/europe-map/pages
gh run list --repo grapycalpis/europe-map --workflow deploy-pages.yml
node scripts/europe/smoke.mjs https://grapycalpis.github.io/europe-map/ EXPECTED_COMMIT_SHA
```

Pages REST API 的建立與更新都支援 `build_type: workflow`。先用已授權的身分確認現有發布設定，再依回應使用設定頁或 API 更新。[GitHub Pages REST API](https://docs.github.com/en/rest/pages/pages) · [GitHub Pages 自訂工作流程](https://docs.github.com/en/pages/getting-started-with-github-pages/using-custom-workflows-with-github-pages)
