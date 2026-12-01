# 歷史與地理資料來源

## 歷史資料

`data/europe/history.json` 為歷史目錄。每筆事件、地點、人物與政權均連到來源。來源記錄包含組織、原始網址、查閱日期、類型和支持的論述。文章每一節引用其使用的來源，重大事件記錄至少兩個獨立組織。正文以原創文字整理，個別史料由原館藏、機構、作者或出版者持有權利。網站的資料頁列出完整書目。

早期近代交叉查核使用 German History in Documents and Images 的地圖與原始文獻。近代事件使用檔案館、博物館、政府與大學研究資料。研究中的日期、採用的表述和語言規範見 [歷史撰寫規範](HISTORICAL_STYLE_GUIDE.md)。

## 地理資料

| 來源 | 用途及授權 |
| --- | --- |
| [Natural Earth 1:50m](https://www.naturalearthdata.com/downloads/50m-physical-vectors/) | 標準海岸線、島嶼、河川、湖泊與山系面。現代參考國界來自 [1:50m 文化向量](https://www.naturalearthdata.com/downloads/50m-cultural-vectors/)。版本 v5.1.2，[公共領域](https://www.naturalearthdata.com/about/terms-of-use/)。邊界線保留來源的爭議標記。 |
| [Cliopatria v0.2.2](https://github.com/Seshat-Global-History-Databank/cliopatria/tree/v0.2.2) | 選取 117、800、1517、1648、1815、1914、1989 七個研究資料切片。作者與版本由資料目錄列出。授權為 [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)。依 [研究資料論文](https://doi.org/10.1038/s41597-025-04516-9) 的用法呈現為概略重建。 |

`scripts/europe/import-geo.py` 固定來源版本及 SHA-256，篩選圖徵、裁切歐洲周邊範圍、簡化幾何並產生標籤點。配色在每個快照依相鄰與接近的幾何，從共用色票選擇色差較大的填色。執行 `uv run --script scripts/europe/import-geo.py --cache /tmp/europe-source-gis` 可重現圖層。建置網站使用已提交的產物。匯入結果以 GEOS 驗證幾何有效性。

歷史快照僅呈現有來源的選定政權或政體組成部分。底圖為現代通用基準。山系範圍可輔助定位，尚無數值高程或陰影地形。以下來源曾用來核對地區與時段，個別幾何有明確限制。

- 1648 年補入涵蓋該年的 Cliopatria 薩伏依、托斯卡尼、教宗國與克里米亞汗國幾何。英倫三國正值內戰，現有幾何無法可靠呈現當年各方控制範圍。神聖羅馬帝國使用來源已辨識的邦國集合，邊界精度不足以定位史特拉斯堡等城市歸屬。交叉查核於 2026-12-02 完成。[德國歷史研究所的 1648 年中歐地圖](https://germanhistorydocs.org/en/from-the-reformations-to-the-thirty-years-war-1500-1648/central-europe-1648)、[彼得・威爾遜的 1648 年地圖](https://cdn.penguin.co.uk/dam-assets/books/9780141047478/9780141047478-sample.pdf#page=30)、[史丹佛人文中心的克里米亞汗國專題](https://shc.stanford.edu/stanford-humanities-center/events/ottoman-empire-and-crimean-khanate-symbiotic-alliance-or-veiled)、[英國國會的內戰史](https://www.parliament.uk/about/living-heritage/evolutionofparliament/legislativescrutiny/act-of-union-1707/overview/revolution-and-civil-war/)
- 1815 年德意志邦聯僅顯示來源分列的小邦國及個別成員。Cliopatria 的同期普魯士面僅涵蓋納沙泰爾一帶，普魯士本土維持未涵蓋標示。[德國歷史研究所的 1815 年後中歐地圖](https://germanhistorydocs.org/en/from-vormaerz-to-prussian-dominance-1815-1866/central-europe-1815-1866)
- 1914 年收錄 Cliopatria 同期的盧森堡大公國幾何。快照顯示政治疆域，軍事佔領與戰線超出本圖層範圍。盧森堡的法律地位於 2026-12-02 以官方史料核對。[Osher Map Library 的第一次世界大戰地圖展](https://oshermaps.org/exhibitions/great-war/section-3/)、[盧森堡政府的一戰史](https://luxembourg.public.lu/en/society-and-culture/history/premire-guerre-mondiale.html)
- 1989 年圖層排除來源誤併布拉格、布拉提斯拉瓦的蘇聯幾何，移除法國幾何中的盟軍柏林管區。部分中東歐邊界因此暫缺，仍可比較當年的東德與西德。

OpenHistoricalMap、World Historical Gazetteer、Pleiades、CShapes 與其他研究資料可供後續查核與採用。引入新幾何時記錄資料版本、圖徵授權、政治關係、精確度及裁切處理。

## 驗證來源網址

建置時會檢查識別碼、引用、URL 與查閱日期。執行 `node scripts/europe/check-sources.mjs` 可選用 HTTP 檢查，命令末尾亦可列出指定的來源 ID。回傳 `manual` 時需要以瀏覽器確認。網站能回應 HTTP 請求，仍需人工比對文章內容與論述引用。
