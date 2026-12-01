import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {test} from 'node:test';
import {fileURLToPath} from 'node:url';

test('optional stdio MCP negotiates, returns sourced records and flags unavailable map years', () => {
  const server = fileURLToPath(new URL('./mcp-server.mjs', import.meta.url));
  const messages = [
    {id: 1, method: 'initialize', params: {protocolVersion: '2025-06-18'}},
    {method: 'notifications/initialized'},
    {id: 2, method: 'tools/list'},
    {id: 3, method: 'tools/call', params: {name: 'search_atlas', arguments: {query: 'Westphalia', lang: 'en'}}},
    {id: 4, method: 'tools/call', params: {name: 'inspect_record', arguments: {kind: 'event', id: 'peace-of-westphalia'}}},
    {id: 5, method: 'tools/call', params: {name: 'territory_snapshot', arguments: {year: 1649}}},
    {id: 6, method: 'tools/call', params: {name: 'territory_snapshot', arguments: {year: 0}}},
  ];
  const input = messages.map(message => JSON.stringify({jsonrpc: '2.0', ...message})).join('\n') + '\n';
  const response = spawnSync(process.execPath, [server], {input, encoding: 'utf8', timeout: 4000});
  assert.equal(response.status, 0, response.stderr);
  const rows = response.stdout.trim().split('\n').map(JSON.parse);
  assert.deepEqual(rows.map(row => row.id), [1, 2, 3, 4, 5, 6]);
  assert.equal(rows[0].result.protocolVersion, '2025-06-18');
  assert.equal(rows[1].result.tools.length, 4);
  const result = index => JSON.parse(rows[index].result.content[0].text);
  assert.equal(result(2)[0].name, 'Peace of Westphalia');
  assert.equal(result(3).articleUrl, 'https://grapycalpis.github.io/europe-map/topics/events/peace-of-westphalia/');
  assert(result(3).references.length >= 2);
  assert.equal(result(4).available, false);
  assert.equal(rows[5].result.isError, true);
});
