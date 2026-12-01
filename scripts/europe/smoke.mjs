import assert from 'node:assert/strict';

const [url, expectedCommit] = process.argv.slice(2);
assert(url && url.endsWith('/'), 'Usage: node scripts/europe/smoke.mjs <site URL ending in /> [expected commit]');
const base = new URL(url);

async function load(path) {
  const response = await fetch(new URL(path, base), {signal: AbortSignal.timeout(10000)});
  assert(response.ok, `${path}: HTTP ${response.status}`);
  return response;
}

const checkHTML = async path => {
  const html = await (await load(path)).text();
  assert.match(html, /歐洲時序/);
  assert.doesNotMatch(html, /deanchen\.me|china_geo_data|stats\.deanchen|\/jiangshan-map\/\?/);
  return html;
};

const [home, deepLink, index, about, version, manifest, snapshots, events, search, sitemap] = await Promise.all([
  checkHTML(''), checkHTML('?year=1648&event=peace-of-westphalia'),
  checkHTML('topics/'), checkHTML('sources/'),
  load(`version.json${expectedCommit ? '?sha=' + expectedCommit : ''}`).then(result => result.json()),
  load('manifest.webmanifest').then(result => result.json()),
  load('data/geo/snapshots/index.json').then(result => result.json()),
  load('data/history.json').then(result => result.json()),
  load('data/search.json').then(result => result.json()),
  load('sitemap.xml').then(result => result.text()),
]);
assert.equal(deepLink, home);
assert.match(home, /href="https:\/\/grapycalpis\.github\.io\/europe-map\/"|<title>歐洲時序/);
assert.match(home, /src="\.\/atlas\.js\?v=[0-9a-f]+"/);
assert.match(index, /events\/peace-of-westphalia\//);
assert.match(about, /Cliopatria/);
assert.equal(manifest.scope, './');
assert.equal(manifest.start_url, './');
assert.equal(version.coverage.events, events.events.length);
assert.deepEqual(version.coverage.snapshots, snapshots.map(snapshot => snapshot.year));
if (expectedCommit) assert.equal(version.commit, expectedCommit, 'Expected deployed commit');
assert(search.some(record => record.kind === 'event' && record.id === 'peace-of-westphalia'));
assert.match(sitemap, /https:\/\/grapycalpis\.github\.io\/europe-map\/topics\/events\/peace-of-westphalia\//);

await checkHTML('topics/quiz/');
const core = ['quiz.js', 'atlas.js', 'atlas.css', 'favicon.svg', 'labels.js', 'map-engine.js', 'map-view.js', 'model.js',
  'data/geo/land.geojson', 'data/geo/borders.geojson', 'data/geo/rivers.geojson',
  'data/geo/lakes.geojson', 'data/geo/relief.geojson', 'data/geo/sources.json', 'LICENSE', 'llms.txt', 'robots.txt', '404.html'];
for (const asset of core) {
  const response = await load(asset);
  const contentType = response.headers.get('content-type') ?? '';
  if (asset.endsWith('.js')) assert.match(contentType, /javascript/, `${asset}: unexpected content-type`);
  if (asset.endsWith('.css')) assert.match(contentType, /text\/css/, `${asset}: unexpected content-type`);
  if (asset.endsWith('.geojson')) assert.equal((await response.json()).type, 'FeatureCollection');
  else await response.body.cancel();
}
for (const {year, path} of snapshots) {
  const geo = await (await load(`data/geo/snapshots/${path}`)).json();
  assert.equal(geo.type, 'FeatureCollection');
  assert(geo.features.length > 0, `Empty territory snapshot ${year}`);
}
const articles = await Promise.all(events.events.map(async event => {
  const path = `topics/events/${event.id}/`;
  const article = await checkHTML(path);
  assert(article.includes(`https://grapycalpis.github.io/europe-map/${path}`));
  assert(article.includes('在地圖開啟這個事件'));
  assert(article.includes('參考資料'));
  assert.equal(event.sections, undefined, 'The first load should omit the long article');
  const detail = await (await load(`data/articles/${event.id}.json`)).json();
  assert.equal(detail.id, event.id);
  assert(detail.sections.length > 0);
  assert.match(article, /href="#section-1"/);
  return path;
}));
console.log(`HTTP smoke passed at ${base.href}, ${articles.length} articles and ${snapshots.length} snapshots, commit ${version.commit}`);
