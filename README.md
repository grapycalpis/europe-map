# Chronicles of Europe · 歐洲時序

An interactive historical atlas for exploring European events, places, people and polities. The interface supports Traditional Chinese and English. Historical articles are primarily in Traditional Chinese.

[GitHub Pages](https://grapycalpis.github.io/europe-map/) · [繁體中文](README_ZH_HANT.md) · [Data sources and licences](docs/DATA_SOURCES.md)

## Run and verify locally

Use Node.js 24 or later and Python 3.

```sh
node scripts/europe/build.mjs
node --test scripts/europe/*.test.mjs
python3 -m http.server 8000 --directory _site
```

Open [localhost:8000](http://localhost:8000/). The built site is fully static. For a GitHub Pages project path preview and release checks, see [Deployment](docs/DEPLOYMENT.md).

- Use the timeline or type a signed year. Negative years are BCE. The civil calendar skips year zero.
- Search in Traditional Chinese, English or available aliases and jump to a place or an event. Select the territory or a marker to open its record.
- Use **Layers** to compare published territory years, display modern borders or download a snapshot as GeoJSON.
- Use **Share** to copy the selected year and entry. Standalone articles link back to the same point on the timeline. The geography quiz links each answer to its event and map location.

Explore the [architecture](docs/ARCHITECTURE.md), [development progress](docs/PROGRESS.md) and [editorial guide](docs/HISTORICAL_STYLE_GUIDE.md). The legacy Jiangshan project is kept as reference and covered by opt-in legacy validation. Serve the `_site` build output to preview the Europe edition.

## Optional local MCP

Run `node scripts/europe/mcp-server.mjs` as a standard-input and standard-output command in an MCP client. Configure the script with an absolute path to this checkout. It can search the catalogue, read full event articles with sources, list events for a year, and report territory snapshot availability and GeoJSON links. It reads the local dataset and needs no API token.

## Credits and licence

This is a derivative of [Jiangshan Atlas by DeanChensj](https://github.com/DeanChensj/jiangshan-map). Copyright © 2026 DeanChensj for the original code. This fork adapted the SVG map, camera and static publishing approach, and added European cartography, articles and timeline data in December 2026. Code and original text are available under [GPL-3.0](LICENSE). Natural Earth is public domain and the Cliopatria geometry is CC BY 4.0. See the [source and processing notes](docs/DATA_SOURCES.md) for attribution and scope.
