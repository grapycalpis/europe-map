// Local stdio tooling adapted from Jiangshan Atlas scripts/mcp_server.js.
// Original copyright © 2026 DeanChensj. GPL-3.0-only. Adapted in December 2026.
import {readFileSync} from 'node:fs';
import {createInterface} from 'node:readline';
import {entityKinds, entityName, inYear, makeLink, makeSearchIndex, MAX_YEAR, MIN_YEAR, searchIndex, supportedYear} from '../../site/model.js';

const baseUrl = 'https://grapycalpis.github.io/europe-map/';
const contentUrl = new URL('../../data/europe/', import.meta.url);
const load = path => JSON.parse(readFileSync(new URL(path, contentUrl), 'utf8'));
const history = load('history.json');
const index = makeSearchIndex(history);
const snapshotIndex = new Map(load('geo/snapshots/index.json').map(entry => [entry.year, entry]));
const sources = new Map([...history.sources, ...load('geo/sources.json')].map(source => [source.id, source]));
const entityByKind = Object.fromEntries(Object.entries(entityKinds).map(([kind, bucket]) =>
  [kind, new Map(history[bucket].map(record => [record.id, record]))]));

const yearInput = {type: 'integer', minimum: MIN_YEAR, maximum: MAX_YEAR, not: {const: 0}};
const localeInput = {type: 'string', enum: ['zh-Hant', 'en']};
const entryId = {type: 'string', pattern: '^[a-z0-9]+(?:-[a-z0-9]+)*$'};

function specification(name, description, properties, required) {
  return {name, description, inputSchema: {type: 'object', properties, required, additionalProperties: false},
    annotations: {readOnlyHint: true, destructiveHint: false, openWorldHint: false}};
}

const tools = [
  specification('search_atlas', 'Search European events, people, places and polities by name or alias.',
    {query: {type: 'string', minLength: 1, maxLength: 200}, lang: localeInput}, ['query']),
  specification('inspect_record', 'Read a European atlas record and the sources that support it.',
    {kind: {type: 'string', enum: Object.keys(entityKinds)}, id: entryId, lang: localeInput}, ['kind', 'id']),
  specification('events_at_year', 'List curated events active in a civil year. BCE years are negative.',
    {year: yearInput, lang: localeInput}, ['year']),
  specification('territory_snapshot', 'Inspect one dated historical map, or report that no snapshot is available in that year.',
    {year: yearInput}, ['year']),
];

function summary(kind, record, lang) {
  return {
    id: record.id, kind, name: entityName(record, lang), englishName: record.en,
    year: record.start ?? record.born, end: record.end ?? record.died,
    summary: lang === 'en' ? record.summaryEn || record.summary : record.summary,
    mapUrl: baseUrl + makeLink({selection: {kind, id: record.id}, lang}),
  };
}

function detail(kind, id, lang) {
  if (!Object.hasOwn(entityByKind, kind)) throw new Error('Unknown record kind');
  const record = entityByKind[kind].get(id);
  if (!record) throw new Error('Record not found');
  return {
    ...record, ...summary(kind, record, lang),
    articleUrl: kind === 'event' ? new URL(`topics/events/${id}/`, baseUrl).href : undefined,
    references: record.sources.map(source => sources.get(source)),
  };
}

function execute(name, {query, kind, id, year, lang = 'zh-Hant'}) {
  if (!localeInput.enum.includes(lang)) throw new Error('Unsupported language');
  switch (name) {
    case 'search_atlas':
      if (typeof query !== 'string' || !query.trim() || query.length > 200) throw new Error('Invalid query');
      return searchIndex(index, query).map(hit => summary(hit.kind, entityByKind[hit.kind].get(hit.id), lang));
    case 'inspect_record':
      return detail(kind, id, lang);
    case 'events_at_year':
      if (!supportedYear(year)) throw new Error('Invalid civil year');
      return history.events.filter(record => inYear(record, year)).map(record => summary('event', record, lang));
    case 'territory_snapshot': {
      if (!supportedYear(year)) throw new Error('Invalid civil year');
      const snapshot = snapshotIndex.get(year);
      if (!snapshot) return {year, available: false, availableYears: [...snapshotIndex.keys()]};
      return {year, available: true, precision: snapshot.precision, coverage: snapshot.coverage,
        coverageZh: snapshot.coverageZh, source: sources.get(snapshot.sourceId),
        geojson: new URL(`data/geo/snapshots/${snapshot.path}`, baseUrl).href,
        mapUrl: new URL(`?year=${year}`, baseUrl).href};
    }
    default:
      throw new Error('Unknown tool');
  }
}

const rpcError = (code, message) => ({error: {code, message}});
const textResult = (value, isError = false) => ({content: [{type: 'text', text: JSON.stringify(value)}], isError});
let phase = 'initial';
const protocolVersion = '2025-06-18';

function reply(message) {
  const {id, method, params} = message;
  if (id == null) return null;
  if (method === 'ping') return {result: {}};
  if (method === 'initialize' && phase === 'initial') {
    phase = 'initializing';
    return {result: {protocolVersion, capabilities: {tools: {}},
      serverInfo: {name: 'chronicles-of-europe', version: '0.2.0'}}};
  }
  if (phase !== 'ready') return rpcError(-32002, 'Server is not initialized');
  if (method === 'tools/list') return {result: {tools}};
  if (method !== 'tools/call') return rpcError(-32601, 'Method not found');
  if (!params || !tools.some(tool => tool.name === params.name)) return rpcError(-32602, 'Unknown tool');
  try {
    return {result: textResult(execute(params.name, params.arguments ?? {}))};
  } catch (error) {
    return {result: textResult({message: error.message}, true)};
  }
}

const stream = createInterface({input: process.stdin, crlfDelay: Infinity});
for await (const line of stream) {
  let message;
  try {
    message = JSON.parse(line);
  } catch {
    process.stdout.write(JSON.stringify({jsonrpc: '2.0', id: null, ...rpcError(-32700, 'Parse error')}) + '\n');
    continue;
  }
  if (message?.jsonrpc !== '2.0' || typeof message.method !== 'string') {
    process.stdout.write(JSON.stringify({jsonrpc: '2.0', id: null, ...rpcError(-32600, 'Invalid request')}) + '\n');
    continue;
  }
  if (message.method === 'notifications/initialized' && message.id == null && phase === 'initializing') {
    phase = 'ready';
    continue;
  }
  const result = reply(message);
  if (result) process.stdout.write(JSON.stringify({jsonrpc: '2.0', id: message.id, ...result}) + '\n');
}
