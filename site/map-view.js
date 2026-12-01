import {MapCamera, MercatorProjector, svgNode} from './map-engine.js';
import {entityName} from './model.js';

const WATER_LABELS = [
  ['北大西洋', 'North Atlantic', -20, 52],
  ['挪威海', 'Norwegian Sea', -1, 65],
  ['北海', 'North Sea', 3.2, 56.9],
  ['波羅的海', 'Baltic Sea', 20, 56.1],
  ['地中海', 'Mediterranean Sea', 17.5, 34.4],
  ['黑海', 'Black Sea', 34.4, 43.4],
  ['比斯開灣', 'Bay of Biscay', -6.9, 45.1],
  ['里海', 'Caspian Sea', 50.5, 41.9],
];

export class MapView {
  constructor(onSelect) {
    this.svg = document.getElementById('map');
    this.onSelect = onSelect;
    this.projector = new MercatorProjector(1000, 650, {west: -35, east: 65, south: 21, north: 75.5});
    this.fixed = [];
    this.drawGrid();
    this.camera = new MapCamera(this.svg, this.projector, camera => this.resizeMarkers(camera));
  }

  drawGrid() {
    const group = document.getElementById('grid');
    for (let lon = -50; lon <= 80; lon += 10) {
      svgNode('path', {d: this.projector.lineToPath([[lon, 12], [lon, 82]])}, group);
    }
    for (let lat = 15; lat <= 80; lat += 5) {
      svgNode('path', {d: this.projector.lineToPath([[-55, lat], [85, lat]])}, group);
    }
  }

  interactive(node, name, callback) {
    node.setAttribute('role', 'button');
    node.setAttribute('tabindex', '0');
    node.setAttribute('aria-label', name);
    svgNode('title', {}, node).textContent = name;
    node.addEventListener('click', callback);
    node.addEventListener('keydown', event => {
      if (event.key !== 'Enter' && event.key !== ' ') return;
      event.preventDefault();
      callback();
    });
  }

  drawLayer(id, geo, className) {
    const group = document.getElementById(id);
    const container = className ? svgNode('g', {}, group) : group;
    for (const feature of geo.features) {
      svgNode('path', {d: this.projector.shapeToPath(feature.geometry), class: className ?? '',
        'fill-rule': 'evenodd', ...(feature.properties?.disputed ? {'data-disputed': 'true'} : {})}, container);
    }
  }

  drawTerritories(current, compared, lang, selected, formatRole) {
    const territory = document.getElementById('territory');
    const compare = document.getElementById('compare-layer');
    territory.replaceChildren();
    compare.replaceChildren();
    for (const feature of current?.features ?? []) {
      const {id, polityId, name, nameZh, color, role} = feature.properties;
      const display = lang === 'en' ? name : nameZh || name;
      const node = svgNode('path', {d: this.projector.shapeToPath(feature.geometry),
        fill: color, stroke: color, 'data-role': role, 'data-id': id,
        class: selected?.id === id || selected?.id === polityId ? 'active' : ''}, territory);
      this.interactive(node, `${display} · ${formatRole(role)}`, () => this.onSelect('territory', id));
    }
    if (compared) this.drawLayer('compare-layer', compared);
  }

  drawMarkers({places, events, byPlace, selected, year, lang}) {
    const groups = ['map-labels', 'place-layer', 'event-layer'].map(id => document.getElementById(id));
    groups.forEach(group => group.replaceChildren());
    this.fixed = [];
    for (const [name, en, lon, lat] of WATER_LABELS) {
      const group = this.fixedGroup([lon, lat], groups[0]);
      svgNode('text', {'font-size': 12}, group).textContent = lang === 'en' ? en : name;
    }
    const eventLocations = new Map();
    const eventGroups = new Map();
    for (const event of events) {
      const place = byPlace.get(event.places[0]);
      if (!place) continue;
      const stack = eventLocations.get(place.id) ?? 0;
      eventLocations.set(place.id, stack + 1);
      eventGroups.set(event.id, {place, stack});
    }
    for (const place of places) {
      const show = selected?.id === place.id || (!eventLocations.has(place.id) && place.major !== false);
      const name = entityName(place, lang, year);
      this.marker('place', place.id, name, place.coord, groups[1], selected, show);
    }
    for (const event of events) {
      const position = eventGroups.get(event.id);
      if (!position) continue;
      const name = entityName(event, lang);
      this.marker('event', event.id, name, position.place.coord, groups[2], selected,
        position.stack === 0 || selected?.id === event.id, [position.stack * 12, -11 - position.stack * 8],
        entityName(position.place, lang, year));
    }
    this.resizeMarkers(this.camera.camera);
  }

  marker(kind, id, name, coord, parent, selected, show, offset = [0, 0], label = name) {
    const node = this.fixedGroup(coord, parent, offset);
    node.setAttribute('class', `marker ${kind}${selected?.id === id ? ' active' : ''}`);
    node.setAttribute('data-id', id);
    this.interactive(node, name, () => this.onSelect(kind, id));
    svgNode('circle', {r: 12, class: 'hit'}, node);
    svgNode('circle', {r: kind === 'event' ? 5.8 : 3, class: 'pin'}, node);
    if (show) svgNode('text', {x: 8, y: 4, 'font-size': 11}, node).textContent = label;
  }

  fixedGroup(coord, parent, offset = [0, 0]) {
    const node = svgNode('g', {}, parent);
    this.fixed.push({node, point: this.projector.toScreen(...coord), offset});
    return node;
  }

  resizeMarkers(camera) {
    const width = this.svg.clientWidth;
    if (!width) return;
    const scale = camera.w / width;
    const labelPositions = [];
    for (const {node, point: [x, y], offset: [dx, dy]} of this.fixed) {
      node.setAttribute('transform', `translate(${x + dx * scale} ${y + dy * scale}) scale(${scale})`);
      const label = node.querySelector('text');
      if (!label || !node.classList.contains('place')) continue;
      const visible = node.classList.contains('active') || !labelPositions.some(point =>
        Math.abs(point[0] - x) < 52 * scale && Math.abs(point[1] - y) < 13 * scale);
      label.style.display = visible ? '' : 'none';
      if (visible) labelPositions.push([x, y]);
    }
  }

  setLayer(layer, visible) {
    const ids = {places: 'place-layer', events: 'event-layer'};
    document.getElementById(ids[layer] ?? layer).style.display = visible ? '' : 'none';
  }
}
