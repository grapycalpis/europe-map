import assert from 'node:assert/strict';
import {categories, entityKinds, relationshipLabels, supportedYear, validYear} from '../../site/model.js';
import {roles} from '../../site/labels.js';

export const slug = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
export const baseLayers = {
  land: ['Polygon', 'MultiPolygon'],
  borders: ['LineString', 'MultiLineString'],
  rivers: ['LineString', 'MultiLineString'],
  lakes: ['Polygon', 'MultiPolygon'],
  relief: ['Polygon', 'MultiPolygon'],
};

const requireText = (value, field) => assert(typeof value === 'string' && value.trim(), field);

function list(items, label) {
  assert(Array.isArray(items), `${label} must be an array`);
  return items;
}

function unique(items, label) {
  assert.equal(new Set(items).size, items.length, `${label} contains duplicates`);
  return items;
}

function indexed(items, label) {
  const ids = list(items, label).map(record => {
    assert(record && slug.test(record.id ?? ''), `${label} has an invalid ID`);
    return record.id;
  });
  return new Set(unique(ids, `${label} IDs`));
}

function safeUrl(value) {
  try { return new URL(value).protocol === 'https:'; }
  catch { return false; }
}

export function validateSources(sources, requireLicence = false) {
  const ids = indexed(sources, 'sources');
  for (const source of sources) {
    for (const field of ['title', 'organization', 'type']) requireText(source[field], `${source.id}.${field}`);
    assert(safeUrl(source.url), `${source.id}: HTTPS source URL required`);
    const accessed = source.accessed ?? source.accessDate;
    assert(/^\d{4}-\d{2}-\d{2}$/.test(accessed ?? '') &&
      Number.isFinite(Date.parse(accessed)) && new Date(accessed).toISOString().startsWith(accessed),
    `${source.id}: ISO access date required`);
    if (requireLicence) requireText(source.license, `${source.id}.license`);
    if (source.licenseUrl) assert(safeUrl(source.licenseUrl), `${source.id}: invalid licence URL`);
  }
  return ids;
}

function references(ids, known, label, minimum = 0) {
  assert(list(ids, label).length >= minimum, `${label}: expected at least ${minimum} reference(s)`);
  for (const id of unique(ids, label)) assert(known.has(id), `${label}: unknown ID ${id}`);
}

function span(start, end, label, validateYear = validYear) {
  assert(validateYear(start) && validateYear(end) && start <= end,
    `${label} has an invalid civil year or reversed range (${start}–${end})`);
}

export function validCoordinate(coord, bounds = [-35, 21, 65, 75.5]) {
  return Array.isArray(coord) && coord.length === 2 && coord.every(Number.isFinite) &&
    coord[0] >= bounds[0] - 1e-7 && coord[0] <= bounds[2] + 1e-7 &&
    coord[1] >= bounds[1] - 1e-7 && coord[1] <= bounds[3] + 1e-7;
}

export function validateHistory(history) {
  const sourceIds = validateSources(history.sources);
  const ids = Object.fromEntries(Object.values(entityKinds).map(key => [key, indexed(history[key], key)]));
  indexed(history.periods, 'periods');
  for (const bucket of [...Object.values(entityKinds), 'periods']) {
    for (const entry of history[bucket]) {
      const {id} = entry;
      requireText(entry.name, `${id}.name`);
      requireText(entry.en, `${id}.en`);
      if (bucket !== 'periods') {
        requireText(entry.summary, `${id}.summary`);
        references(entry.sources, sourceIds, `${id}.sources`, 1);
      }
      if (entry.aliases) {
        for (const alias of unique(list(entry.aliases, `${id}.aliases`), `${id}.aliases`)) {
          requireText(alias, `${id} empty alias`);
        }
      }
      for (const kind of Object.values(entityKinds)) {
        if (entry[kind]) references(entry[kind], ids[kind], `${id}.${kind}`);
      }
    }
  }
  for (const period of history.periods) span(period.start, period.end, period.id, supportedYear);
  for (const polity of history.polities) span(polity.start, polity.end, polity.id);
  for (const person of history.people) span(person.born, person.died, person.id);
  for (const place of history.places) {
    assert(validCoordinate(place.coord), `${place.id}: point outside the atlas extent`);
    if (place.start != null) assert(validYear(place.start), `${place.id}: invalid appearance year`);
    if (place.end != null) assert(validYear(place.end) && (place.start ?? -Infinity) <= place.end, `${place.id}: invalid place end`);
    for (const name of place.names ?? []) {
      requireText(name.name, `${place.id}: empty historical name`);
      span(name.start, name.end, place.id);
    }
  }
  for (const event of history.events) {
    const {id, start, end, tier, related = []} = event;
    span(start, end, id, supportedYear);
    assert(Object.hasOwn(categories, event.category), `${id}: unknown category ${event.category}`);
    assert([1, 2, 3].includes(tier), `${id}: invalid tier`);
    references(event.places, ids.places, `${id}.places`, 1);
    references(event.sources, sourceIds, `${id}.sources`, tier === 1 ? 2 : 1);
    if (tier === 1) {
      const organizations = history.sources.filter(source => event.sources.includes(source.id)).map(source => source.organization);
      assert(new Set(organizations).size >= 2, `${id}: tier 1 requires independent organizations`);
    }
    for (const section of list(event.sections, `${id}.sections`)) {
      requireText(section.title, `${id} article heading`);
      requireText(section.text, `${id} article text`);
      references(section.sources, new Set(event.sources), `${id} article heading "${section.title}" source`, 1);
    }
    assert(event.sections.length >= (tier === 1 ? 3 : 1), `${id}: article missing sourced sections`);
    references(related.map(relation => relation.id), ids.events, `${id} related events`);
    for (const relation of related) {
      assert(relation.id !== id && Object.hasOwn(relationshipLabels, relation.type), `${id}: invalid event relationship`);
    }
  }
}

export function validateFeatureCollection(collection, types, sourceIds, year = null) {
  assert.equal(collection.type, 'FeatureCollection');
  const features = list(collection.features, 'FeatureCollection.features');
  assert(features.length, 'GeoJSON layer must contain features');
  const label = year ?? 'geographic layer';
  indexed(features.map(feature => feature.properties), label);
  for (const feature of features) {
    assert.equal(feature.type, 'Feature');
    const props = feature.properties;
    assert(sourceIds.has(props.sourceId), `${props.id}: unknown geographic source`);
    const {type, coordinates} = feature.geometry;
    assert(types.includes(type), `${props.id}: unsupported geometry type ${type}`);
    const line = (coords, ring = false) => {
      assert(list(coords, props.id).length >= (ring ? 4 : 2), `${props.id}: too few positions`);
      assert(coords.every(coord => validCoordinate(coord)), `${props.id}: out-of-range coordinate`);
      if (ring) {
        assert.deepEqual(coords[0], coords.at(-1), `${props.id}: open polygon ring`);
        const area = coords.slice(1).reduce((sum, [x, y], i) => sum + coords[i][0] * y - coords[i][1] * x, 0);
        assert(Math.abs(area) > 1e-10, `${props.id}: degenerate polygon ring`);
      }
    };
    const polygon = rings => {
      assert(list(rings, props.id).length, `${props.id}: missing polygon rings`);
      rings.forEach(ring => line(ring, true));
    };
    assert(list(coordinates, props.id).length, `${props.id}: missing coordinates`);
    if (type === 'Polygon') polygon(coordinates);
    if (type === 'MultiPolygon') coordinates.forEach(polygon);
    if (type === 'LineString') line(coordinates);
    if (type === 'MultiLineString') coordinates.forEach(part => line(part));
    if (year != null) {
      assert(slug.test(props.polityId ?? ''), `${props.id}: missing polity ID`);
      requireText(props.name, `${props.id}: missing name`);
      assert(/^#[0-9a-f]{6}$/i.test(props.color), `${props.id}: invalid colour`);
      assert(Object.hasOwn(roles, props.role), `${props.id}: unknown political relationship`);
      assert.equal(props.precision, 'approximate');
      assert(validCoordinate(props.coord), `${props.id}: invalid representative point`);
      span(props.sourceFromYear, props.sourceToYear, props.id);
      assert(props.sourceFromYear <= year && year <= props.sourceToYear, `${props.id}: outside documented dates`);
    }
  }
}

export function validateSnapshots(snapshots, sourceIds) {
  assert(list(snapshots, 'snapshots').length, 'No historical territories');
  unique(snapshots.map(entry => entry.year), 'snapshot years');
  for (const entry of snapshots) {
    const {year} = entry;
    assert(supportedYear(year), 'Invalid snapshot year');
    assert.equal(entry.path, `${year}.geojson`, 'Snapshot paths must belong to their year');
    assert(sourceIds.has(entry.sourceId), `${year}: unknown geographic source`);
    assert.equal(entry.precision, 'approximate');
    requireText(entry.coverage, `${year}: missing English coverage notice`);
    requireText(entry.coverageZh, `${year}: missing Traditional Chinese coverage notice`);
  }
}
