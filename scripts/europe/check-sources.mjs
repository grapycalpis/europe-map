import {readFileSync} from 'node:fs';
import {validateSources} from './schema.mjs';

const root = new URL('../../data/europe/', import.meta.url);
const read = path => JSON.parse(readFileSync(new URL(path, root), 'utf8'));
const sources = [...read('history.json').sources, ...read('geo/sources.json')];
validateSources(sources);
const requested = new Set(process.argv.slice(2));
const selected = requested.size ? sources.filter(source => requested.delete(source.id)) : sources;
if (requested.size) throw new Error('Unknown source IDs: ' + [...requested].join(', '));

const blocked = new Set([401, 403, 405, 408, 425, 429, 451, 503]);
const results = [];
for (let offset = 0; offset < selected.length; offset += 5) {
  const batch = await Promise.all(selected.slice(offset, offset + 5).map(async source => {
    let status = 'network';
    try {
      const response = await fetch(source.url, {redirect: 'follow', signal: AbortSignal.timeout(10000),
        headers: {Range: 'bytes=0-1023', 'User-Agent': 'Chronicles-of-Europe source verification'}});
      status = response.status;
      await response.body?.cancel();
      return {id: source.id, status, result: response.ok ? 'available' : blocked.has(status) ? 'manual' : 'retry'};
    } catch {
      return {id: source.id, status, result: 'manual'};
    }
  }));
  results.push(...batch);
}

for (const {id, status, result} of results) console.log(`${result}\t${status}\t${id}`);
console.log(`${results.filter(record => record.result === 'available').length}/${results.length} sources available via automated HTTP request`);
if (results.some(record => record.result === 'retry')) process.exitCode = 1;
