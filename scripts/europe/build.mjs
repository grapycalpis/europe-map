import {execFileSync} from 'node:child_process';
import {copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, renameSync, rmSync, statSync, writeFileSync} from 'node:fs';
import {dirname, join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {gzipSync} from 'node:zlib';
import assert from 'node:assert/strict';
import {categories, formatSpan, formatYear, makeLink, makeSearchIndex, START_YEAR} from '../../site/model.js';
import {baseLayers, validateFeatureCollection, validateHistory, validateSnapshots, validateSources} from './schema.mjs';

const repository = fileURLToPath(new URL('../../', import.meta.url));
const project = 'https://github.com/grapycalpis/europe-map';
const upstream = 'https://github.com/DeanChensj/jiangshan-map';
const canonical = 'https://grapycalpis.github.io/europe-map/';
const version = '0.2.0';
const historyDir = join(repository, 'data/europe');
const geoDir = join(historyDir, 'geo');
const output = join(repository, '_site');
const json = path => JSON.parse(readFileSync(path, 'utf8'));

const history = json(join(historyDir, 'history.json'));
const geographicSources = json(join(geoDir, 'sources.json'));
const snapshots = json(join(geoDir, 'snapshots/index.json'));
validateHistory(history);
const geoSources = validateSources(geographicSources, true);
validateSnapshots(snapshots, geoSources);
const sources = [...history.sources, ...geographicSources];
assert.equal(new Set(sources.map(source => source.id)).size, sources.length, 'Duplicate source ID across catalogs');
for (const [file, types] of Object.entries(baseLayers)) {
  validateFeatureCollection(json(join(geoDir, file + '.geojson')), types, geoSources);
}
for (const {year, path, sourceId} of snapshots) {
  const layer = json(join(geoDir, 'snapshots', path));
  validateFeatureCollection(layer, baseLayers.land, geoSources, year);
  assert(layer.features.every(feature => feature.properties.sourceId === sourceId),
    `${year}: snapshot and feature sources must agree`);
}

const sourceById = new Map(sources.map(source => [source.id, source]));
const events = [...history.events].sort((a, b) => a.start - b.start || a.name.localeCompare(b.name, 'zh-Hant'));
const eventById = new Map(events.map(event => [event.id, event]));

function escape(value) {
  // Adapted from the original static topic generator (DeanChensj, GPL-3.0-only).
  return String(value ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

function anchor(href, text) { return `<a href="${escape(href)}">${escape(text)}</a>`; }

function page({title, path, root, description, body, publish = true}) {
  const fullUrl = new URL(path, canonical).href;
  const pageTitle = `${title} · 歐洲時序`;
  return `<!doctype html>
<html lang="zh-Hant">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="theme-color" content="#f8f5ec">
  <meta name="description" content="${escape(description)}">
  ${publish ? `<link rel="canonical" href="${fullUrl}">` : '<meta name="robots" content="noindex">'}
  <meta property="og:type" content="article">
  <meta property="og:title" content="${escape(pageTitle)}">
  <meta property="og:description" content="${escape(description)}">
  <meta property="og:url" content="${fullUrl}">
  <link rel="icon" href="${root}favicon.svg" type="image/svg+xml">
  <link rel="stylesheet" href="${root}atlas.css">
  <title>${escape(pageTitle)}</title>
</head>
<body>
  <main class="reading">
    <nav aria-label="網站導覽">${anchor(root, '互動地圖')} ${anchor(root + 'topics/', '歷史專題')} ${anchor(root + 'sources/', '資料與授權')}</nav>
    ${body}
    <footer>歐洲時序 · Chronicles of Europe · ${anchor(project, '原始碼')} · 衍生自 ${anchor(upstream, 'Jiangshan Atlas')} · ${anchor(root + 'LICENSE', 'GPL-3.0')}</footer>
  </main>
</body>
</html>
`;
}

function sourceItems(ids, withAnchor = false) {
  return ids.map(id => {
    const source = sourceById.get(id);
    return `<li${withAnchor ? ` id="source-${id}"` : ''}>${anchor(source.url, source.title)} · ${escape(source.organization)}</li>`;
  }).join('');
}

function eventPage(event) {
  const root = '../../../';
  const sections = event.sections.map((section, index) => {
    const citations = section.sources.map(id => {
      const source = sourceById.get(id);
      return `<a href="#source-${id}" class="source-number" title="${escape(source.title)}">[${event.sources.indexOf(id) + 1}]</a>`;
    }).join('');
    const paragraphs = section.text.split(/\n+/).filter(Boolean).map(text => `<p>${escape(text)}</p>`).join('');
    return `<section id="section-${index + 1}"><h2>${escape(section.title)}</h2>${paragraphs}<p>${citations}</p></section>`;
  }).join('');
  const related = event.related?.map(({id}) => `<li>${anchor(`../${id}/`, eventById.get(id).name)}</li>`).join('');
  const entities = [
    ['place', 'places', history.places], ['person', 'people', history.people], ['polity', 'polities', history.polities],
  ].flatMap(([kind, field, records]) => (event[field] ?? []).map(id =>
    `<li>${anchor(root + makeLink({selection: {kind, id}, year: event.start}), records.find(record => record.id === id).name)}</li>`));
  const date = event.dateLabel || formatSpan(event.start, event.end);
  const mapLink = root + makeLink({selection: {kind: 'event', id: event.id}, year: event.start});
  return page({title: event.name, path: `topics/events/${event.id}/`, root, description: event.summary, body: `
    <article>
      <p class="detail-meta">${escape(date)} · ${escape(categories[event.category][0])}</p>
      <h1>${escape(event.name)}</h1>
      <p class="detail-translation" lang="en">${escape(event.en)}</p>
      <p>${escape(event.summary)}</p>
      <p>${anchor(mapLink, '在地圖開啟這個事件')}</p>
      <h2>文章目錄</h2>
      <ol>${event.sections.map((section, index) => `<li>${anchor(`#section-${index + 1}`, section.title)}</li>`).join('')}</ol>
      ${sections}
      ${entities.length ? `<h2>相關地點、人物與政權</h2><ul>${entities.join('')}</ul>` : ''}
      ${related ? `<h2>相關事件</h2><ul>${related}</ul>` : ''}
      <h2>參考資料</h2><ol>${sourceItems(event.sources, true)}</ol>
    </article>`});
}

function sourcesPage() {
  const tiers = tierCounts();
  const entries = sources.map(source => {
    const license = source.licenseUrl ? anchor(source.licenseUrl, source.license) : escape(source.license);
    const claims = source.supportedClaims ?? source.claims;
    return `<li id="${source.id}"><strong>${anchor(source.url, source.title)}</strong>
      <div>${escape(source.organization)} · 查閱 ${escape(source.accessed ?? source.accessDate)}${license ? ' · ' + license : ''}</div>
      ${Array.isArray(claims) ? `<ul>${claims.map(claim => `<li>${escape(claim)}</li>`).join('')}</ul>` : claims ? `<p>${escape(claims)}</p>` : ''}</li>`;
  }).join('');
  return page({title: '資料、涵蓋範圍與授權', path: 'sources/', root: '../',
    description: '歐洲歷史地圖的底圖、疆域快照與史料來源。', body: `
      <h1>資料、涵蓋範圍與授權</h1>
      <p>歐洲時序是基於 DeanChensj 的 Jiangshan Atlas 開發的衍生專案。歐洲版於 2026 年 12 月修改投影設定、鏡頭互動、介面及靜態網站建置，並建立歐洲地理與歷史資料。</p>
      <p>原版程式著作權 © 2026 DeanChensj。本專案的程式與原創歷史文字依 ${anchor('../LICENSE', 'GPL-3.0')} 發布。底圖與歷史幾何各自沿用下列授權。</p>
      <h2>內容涵蓋</h2>
      <p>${events.length} 個已查閱來源的事件（重大 ${tiers[1]}、重要 ${tiers[2]}、時間軸補充 ${tiers[3]}），${history.people.length} 位人物、${history.places.length} 處地點，以及 ${snapshots.length} 個歷史疆域快照。介面年表從西元前 800 年延伸至 2026 年，涵蓋密度依時期而異。介面支援繁體中文與英文，完整文章主要使用繁體中文。</p>
      <p>歷史多邊形只套用於列出的資料年份。來源是小比例尺研究重建，範圍只含選定的政權。現代國界為參考層，圖層中含爭議線段。山區資料是山脈範圍示意，以同一套現代海岸線輔助定位。</p>
      <ul>${snapshots.map(snapshot => `<li>${anchor('../?year=' + snapshot.year, formatYear(snapshot.year))} · ${escape(snapshot.coverageZh)}</li>`).join('')}</ul>
      <p>${anchor(project + '/blob/main/docs/DATA_SOURCES.md', '地理資料處理與史料選擇紀錄')} · ${anchor('../version.json', '部署版本資訊')}</p>
      <h2>完整來源清單</h2><ul class="topic-list">${entries}</ul>`});
}

function tierCounts() {
  return Object.fromEntries([1, 2, 3].map(tier => [tier, events.filter(event => event.tier === tier).length]));
}

function metadata() {
  let commit = process.env.GITHUB_SHA;
  if (!commit) {
    try { commit = execFileSync('git', ['rev-parse', 'HEAD'], {cwd: repository, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore']}).trim(); }
    catch { commit = 'unknown'; }
  }
  assert(/^(?:[a-f0-9]{40}|unknown)$/.test(commit), 'Unexpected Git commit value');
  const date = process.env.SOURCE_DATE_EPOCH ? new Date(Number(process.env.SOURCE_DATE_EPOCH) * 1000) : new Date();
  return {version, commit, builtAt: date.toISOString(), dataUpdated: '2026-12-01', source: project, upstream,
    coverage: {events: events.length, tiers: tierCounts(), people: history.people.length, places: history.places.length,
      polities: history.polities.length, eventRange: [events[0].start, Math.max(...events.map(event => event.end))],
      snapshots: snapshots.map(entry => entry.year)}};
}

const versionInfo = metadata();
const revision = versionInfo.commit === 'unknown' ? versionInfo.builtAt.replace(/\D/g, '') : versionInfo.commit.slice(0, 12);
const stampHTML = html => html.replace(/(\b(?:href|src)="(?:\.\.?\/)+[^"?]+\.(?:css|js|svg))"/g,
  `$1?v=${revision}"`);
const stampImports = code => code.replace(/(\bfrom\s+['"]\.\/[a-z-]+\.js)(['"])/g, `$1?v=${revision}$2`);
const stage = mkdtempSync(join(repository, '_site-build-'));
const target = (name) => {
  const path = join(stage, name);
  mkdirSync(dirname(path), {recursive: true});
  return path;
};
const write = (name, contents) => writeFileSync(target(name), name.endsWith('.html') ? stampHTML(contents) : contents);
const copy = (name, from) => copyFileSync(from, target(name));
const writeJSON = (name, value) => write(name, JSON.stringify(value) + '\n');
try {
  const siteDir = join(repository, 'site');
  for (const file of readdirSync(siteDir)) {
    const path = join(siteDir, file);
    if (file.endsWith('.html')) write(file, readFileSync(path, 'utf8'));
    else if (file.endsWith('.js')) write(file, stampImports(readFileSync(path, 'utf8')));
    else copy(file, path);
  }
  copy('LICENSE', join(repository, 'LICENSE'));
  write('.nojekyll', '');
  writeJSON('version.json', versionInfo);
  writeJSON('data/history.json', {...history, events: history.events.map(({sections, ...summary}) => summary)});
  writeJSON('data/search.json', makeSearchIndex(history));
  const geographicFiles = ['sources.json', 'snapshots/index.json', ...Object.keys(baseLayers).map(file => file + '.geojson'),
    ...snapshots.map(({path}) => 'snapshots/' + path)];
  for (const file of geographicFiles) copy('data/geo/' + file, join(geoDir, file));
  for (const event of events) {
    write(`topics/events/${event.id}/index.html`, eventPage(event));
    writeJSON(`data/articles/${event.id}.json`, {id: event.id, sections: event.sections});
  }
  write('topics/index.html', page({
    title: '歷史專題', root: '../', path: 'topics/', description: '依年代閱讀歐洲歷史事件文章與逐節文獻。',
    body: `<h1>歷史專題</h1><ul class="topic-list">${events.map(event =>
      `<li><strong>${anchor(`events/${event.id}/`, event.name)}</strong><span>${escape(formatSpan(event.start, event.end))}</span><p>${escape(event.summary)}</p></li>`).join('')}</ul>`,
  }));
  write('sources/index.html', sourcesPage());
  write('topics/quiz/index.html', page({
    title: '歷史地理測驗', root: '../../', path: 'topics/quiz/', description: '從史料中的事件辨認相關地點。',
    body: `<h1 id="quiz-title">歷史地理測驗</h1><p id="quiz-description">從史料中的事件辨認相關地點。</p>
      <section id="quiz"><noscript><p>互動測驗需要 JavaScript。</p></noscript></section>
      <script type="module" src="../../quiz.js"></script>`,
  }));
  write('404.html', page({
    title: '找不到頁面', root: '/europe-map/', path: '404.html', description: '返回歐洲時序互動地圖。',
    publish: false, body: '<h1>找不到頁面</h1><p>請從互動地圖或歷史專題繼續探索。</p>',
  }));
  const paths = ['', 'topics/', 'topics/quiz/', 'sources/', ...events.map(({id}) => `topics/events/${id}/`)];
  write('sitemap.xml', '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' +
    paths.map(path => `  <url><loc>${canonical}${path}</loc></url>`).join('\n') + '\n</urlset>\n');
  write('robots.txt', `User-agent: *\nAllow: /europe-map/\nSitemap: ${canonical}sitemap.xml\n`);
  write('llms.txt', `# Chronicles of Europe · 歐洲時序\n\n> An interactive European history atlas with Traditional Chinese articles and original source references.\n\n- [Map](${canonical})\n- [Articles](${canonical}topics/)\n- [Historical geography quiz](${canonical}topics/quiz/)\n- [Sources and licences](${canonical}sources/)\n`);
  const filePaths = readdirSync(stage, {recursive: true}).filter(file => statSync(join(stage, file)).isFile());
  const total = filePaths.reduce((sum, file) => sum + statSync(join(stage, file)).size, 0);
  const core = filePaths.filter(file => (file.startsWith('data/') && !file.startsWith('data/geo/snapshots/') && !file.startsWith('data/articles/')) ||
    ['data/geo/snapshots/index.json', `data/geo/snapshots/${START_YEAR}.geojson`, 'index.html', 'version.json'].includes(file) ||
    file.endsWith('.js') || file.endsWith('.css'));
  const initialGzip = core.reduce((sum, file) => sum + gzipSync(readFileSync(join(stage, file))).length, 0);
  assert(total < 3_000_000, `Release size budget exceeded (${total} bytes)`);
  assert(initialGzip < 240_000, `Initial transfer budget exceeded (${initialGzip} gzip bytes)`);
  if (existsSync(output)) rmSync(output, {recursive: true});
  renameSync(stage, output);
  console.log(`Built ${filePaths.length} files (${Math.round(total / 1024)} KiB), initial transfer budget ${Math.round(initialGzip / 1024)}/234 KiB gzip`);
} finally {
  if (existsSync(stage)) rmSync(stage, {recursive: true});
}
