import assert from 'node:assert/strict';
import {readFileSync, readdirSync} from 'node:fs';
import {test} from 'node:test';
import {fromIndex, inYear, makeLink, makeSearchIndex, MAX_YEAR, MIN_YEAR, readLink, searchIndex, toIndex} from '../../site/model.js';
import {MercatorProjector, zoomCamera} from '../../site/map-engine.js';
import {baseLayers, validateFeatureCollection, validateHistory, validateSnapshots, validateSources} from './schema.mjs';

const json = path => JSON.parse(readFileSync(new URL(path, import.meta.url), 'utf8'));
const history = json('../../data/europe/history.json');
const snapshots = json('../../data/europe/geo/snapshots/index.json');

test('civil timeline sweeps every valid year and skips year zero', () => {
  const years = Array.from({length: toIndex(MAX_YEAR) + 1}, (_, index) => fromIndex(index));
  assert.equal(years.at(0), MIN_YEAR);
  assert.equal(years.at(-1), MAX_YEAR);
  assert(!years.includes(0));
  assert.equal(fromIndex(toIndex(-1) + 1), 1);
  assert.throws(() => toIndex(0), RangeError);
  assert.throws(() => fromIndex(toIndex(MAX_YEAR) + 1), RangeError);
  for (const [i, year] of years.entries()) assert.equal(toIndex(year), i);
});

test('intervals are inclusive and polities can coexist', () => {
  const period = history.events.find(event => event.id === 'thirty-years-war');
  assert(inYear(period, 1618) && inYear(period, 1648) && !inYear(period, 1649));
  assert(history.polities.filter(polity => inYear(polity, 1648)).length >= 2);
});

test('readable query deep links round-trip identifiers and BCE years', () => {
  const state = {year: -447, compare: 1648, lang: 'en', selection: {kind: 'event', id: 'parthenon-construction'}};
  assert.deepEqual(readLink(makeLink(state)), {...state, query: ''});
  assert.equal(readLink('?year=0&compare=0').year, null);
  assert.deepEqual(readLink('?year=117&territory=rome-117').selection, {kind: 'territory', id: 'rome-117'});
  assert.equal(readLink('?year=3000').year, null);
});

test('search returns English, Traditional Chinese, aliases, people and places', () => {
  const index = makeSearchIndex(history);
  for (const query of ['Peace of Westphalia', '威斯特伐利亞', 'French Revolution']) {
    assert.equal(searchIndex(index, query)[0].kind, 'event');
  }
  assert(searchIndex(index, 'Münster').some(entry => entry.kind === 'place'));
  assert(searchIndex(index, 'munster').some(entry => entry.kind === 'place'));
  assert(searchIndex(index, 'Luther').some(entry => entry.kind === 'person'));
  assert(searchIndex(index, 'Roman Empire').some(entry => entry.kind === 'polity'));
  assert.deepEqual(searchIndex(index, 'not-a-real-record'), []);
});

test('history validates each article, source and reference; invalid references fail', () => {
  validateHistory(history);
  const variation = structuredClone(history);
  variation.events[0].sources = ['missing-source'];
  assert.throws(() => validateHistory(variation), /missing-source/);
  const duplicates = structuredClone(history);
  duplicates.events.push(duplicates.events[0]);
  assert.throws(() => validateHistory(duplicates), /duplicate/);
});

test('base layers and snapshots validate exact historical years', () => {
  const ids = validateSources(json('../../data/europe/geo/sources.json'), true);
  validateSnapshots(snapshots, ids);
  for (const [file, types] of Object.entries(baseLayers)) {
    validateFeatureCollection(json(`../../data/europe/geo/${file}.geojson`), types, ids);
  }
  for (const {year, path} of snapshots) {
    const layer = json(`../../data/europe/geo/snapshots/${path}`);
    validateFeatureCollection(layer, baseLayers.land, ids, year);
    assert(layer.features.length > 1);
  }
  assert(snapshots.some(snapshot => snapshot.year === 1648));
  assert(!snapshots.some(snapshot => snapshot.year === 1649));
  const bad = json('../../data/europe/geo/snapshots/1648.geojson');
  bad.features[0].properties.sourceFromYear = 1649;
  assert.throws(() => validateFeatureCollection(bad, baseLayers.land, ids, 1648));
});

test('Mercator coordinates reverse within tolerance and SVG paths preserve holes', () => {
  const projection = new MercatorProjector(1000, 650, {west: -35, east: 65, south: 21, north: 75.5});
  const coord = [14.4378, 50.0755];
  const point = projection.toScreen(...coord);
  assert(projection.toGeo(...point).every((value, i) => Math.abs(value - coord[i]) < 1e-9));
  const ring = [[0, 45], [10, 45], [10, 50], [0, 45]];
  assert.equal(projection.shapeToPath({type: 'Polygon', coordinates: [ring, ring]}).match(/Z/g).length, 2);
  assert(!projection.lineToPath(ring).endsWith('Z'));
  assert.deepEqual(zoomCamera({x: 0, y: 0, w: 100, h: 50}, 2, [60, 40], [60, 40], 10, 100),
    {x: 30, y: 20, w: 50, h: 25});
});

test('the generated release has only whitelisted modules and deployable relative URLs', () => {
  const output = new URL('../../_site/', import.meta.url);
  const files = readdirSync(output, {recursive: true});
  assert(files.includes('404.html'));
  assert(files.includes('LICENSE'));
  assert(files.includes('.nojekyll'));
  for (const name of files) assert(!/^(js|scripts|workers|assets|\.git)\//.test(name), name);
  const home = readFileSync(new URL('index.html', output), 'utf8');
  assert.match(home, /src="\.\/atlas\.js\?v=[0-9a-f]+"/);
  const revision = /atlas\.js\?v=([0-9a-f]+)/.exec(home)[1];
  const application = readFileSync(new URL('atlas.js', output), 'utf8');
  assert(application.includes(`'./map-view.js?v=${revision}'`));
  assert(application.includes(`'./model.js?v=${revision}'`));
  assert.doesNotMatch(home, /deanchen\.me|china_geo_data|\/jiangshan-map\/\?/);
  const article = readFileSync(new URL('topics/events/peace-of-westphalia/index.html', output), 'utf8');
  assert.match(article, /\.\.\/\.\.\/\.\.\/\?year=1648&amp;event=peace-of-westphalia/);
  assert.match(article, /https:\/\/grapycalpis\.github\.io\/europe-map\/topics\/events\/peace-of-westphalia\//);
});
