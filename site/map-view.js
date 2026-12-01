import {MapCamera, MercatorProjector, svgNode} from './map-engine.js';
import {entityName} from './model.js';
import {territoryLabel} from './territory-labels.js';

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

function projectedArea(geometry, projector) {
  const polygons = geometry.type === 'Polygon' ? [geometry.coordinates] : geometry.coordinates;
  return polygons.reduce((total, [ring]) => {
    const points = ring.map(coord => projector.toScreen(...coord));
    const doubleArea = points.slice(1).reduce((sum, [x, y], i) => sum + points[i][0] * y - points[i][1] * x, 0);
    return total + Math.abs(doubleArea) / 2;
  }, 0);
}

const paddedBox = (x, y, w, h) => ({left: x - w, right: x + w, top: y - h, bottom: y + h});
const overlaps = (a, b) => a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;

export class MapView {
  constructor(onSelect) {
    this.svg = document.getElementById('map');
    this.onSelect = onSelect;
    this.projector = new MercatorProjector(1000, 650, {west: -35, east: 65, south: 21, north: 75.5});
    this.fixed = [];
    this.polityLabels = [];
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

  drawTerritories(current, compared, lang, selected, formatRole, enabled) {
    const territory = document.getElementById('territory');
    const boundaries = document.getElementById('territory-boundaries');
    const selection = document.getElementById('territory-selection');
    const compare = document.getElementById('compare-layer');
    const labels = document.getElementById('polity-labels');
    const focused = territory.contains(document.activeElement) ? document.activeElement.dataset.id : null;
    for (const group of [territory, boundaries, selection, compare, labels]) group.replaceChildren();
    const visible = enabled && Boolean(current?.features.length);
    this.svg.classList.toggle('has-snapshot', visible);
    this.polityLabels = [];
    const features = visible ? current.features : [];
    const selectedPolity = selected?.kind === 'territory'
      ? features.find(feature => feature.properties.id === selected.id)?.properties.polityId
      : selected?.kind === 'polity' ? selected.id : null;
    const ordered = features.map(feature => ({feature, area: projectedArea(feature.geometry, this.projector)}))
      .sort((a, b) => b.area - a.area);
    for (const {feature, area} of ordered) {
      const properties = feature.properties;
      const {id, polityId, name, nameZh, color, role} = properties;
      const display = lang === 'en' ? name : nameZh || name;
      const d = this.projector.shapeToPath(feature.geometry);
      const active = polityId === selectedPolity;
      const node = svgNode('path', {d, fill: color, 'data-role': role, 'data-id': id,
        'aria-pressed': String(active), class: active ? 'active' : ''}, territory);
      this.interactive(node, `${display} · ${formatRole(role)}`, () => this.onSelect('territory', id));
      if (role === 'disputed' || role === 'occupation') svgNode('path', {d, fill: 'url(#disputed-pattern)', class: 'territory-pattern'}, boundaries);
      svgNode('path', {d, class: 'territory-boundary', 'data-role': role}, boundaries);
      if (active) {
        svgNode('path', {d, class: 'selection-halo'}, selection);
        svgNode('path', {d, class: 'territory-boundary selection-edge', 'data-role': role}, selection);
      }
      this.addPolityLabel(labels, node, properties, area, lang, active);
      if (focused === id) node.focus({preventScroll: true});
    }
    if (focused && !features.some(feature => feature.properties.id === focused)) this.svg.focus({preventScroll: true});
    if (compared) this.drawLayer('compare-layer', compared);
    this.resizeMarkers(this.camera.camera);
  }

  addPolityLabel(parent, path, properties, area, lang, active) {
    const {lines, anchor} = territoryLabel(properties, lang);
    const node = svgNode('g', {class: active ? 'polity-label active' : 'polity-label', 'data-id': properties.id}, parent);
    const leader = svgNode('line', {class: 'polity-leader'}, node);
    const point = svgNode('circle', {class: 'polity-anchor', r: 2.6}, node);
    const pointHit = svgNode('circle', {class: 'polity-point-hit', r: 10}, node);
    const caption = svgNode('g', {class: 'polity-caption'}, node);
    const hit = svgNode('rect', {class: 'polity-hit', rx: 4}, caption);
    const text = svgNode('text', {}, caption);
    lines.forEach((line, index) => {
      svgNode('tspan', {x: 0, y: (index - (lines.length - 1) / 2) * 14}, text).textContent = line;
    });
    const select = () => this.onSelect('territory', properties.id);
    caption.addEventListener('click', select);
    pointHit.addEventListener('click', select);
    this.polityLabels.push({node, leader, point, pointHit, caption, hit, path, area, active,
      anchors: [anchor, properties.coord].map(coord => this.projector.toScreen(...coord)),
      height: Math.max(12, lines.length * 7), width: Math.max(...Array.from(text.children, line => line.getComputedTextLength())) / 2});
  }

  layoutPolityLabels(camera, width, scale) {
    const height = this.svg.clientHeight;
    const blocked = [
      {left: width - 52, right: width, top: 0, bottom: 161},
      {left: 0, right: width, top: height - 43, bottom: height},
    ];
    const inside = (x, y, box) => x >= box.left && x <= box.right && y >= box.top && y <= box.bottom;
    const viewport = {left: 5, right: width - 5, top: 8, bottom: height - 43};
    const at = (x, y) => new DOMPoint(camera.x + x * scale, camera.y + y * scale);
    const toPixel = ([x, y]) => [(x - camera.x) / scale, (y - camera.y) / scale];
    const zoomed = this.camera?.zoom >= 1.55;
    const smallPoints = zoomed ? this.polityLabels.filter(label => label.area / scale ** 2 < 380)
      .map(label => ({label, point: toPixel(label.anchors.at(-1))}))
      .filter(({label, point: [x, y]}) => inside(x, y, viewport) && label.path.isPointInFill(at(x, y))) : [];
    const insideOffsets = [[0, 0], [0, -9], [0, 9], [-8, 0], [8, 0]];
    const leaderOffsets = [[17, -22], [-17, -22], [0, 24], [37, 5], [-37, 5], [0, -38]];
    const ordered = [...this.polityLabels].sort((a, b) => Number(b.active) - Number(a.active));
    for (const label of ordered) {
      const {node, leader, point, pointHit, caption, hit, path, area, active, anchors} = label;
      const w = Math.max(12, label.width + 5);
      const h = Math.max(12, label.height + 1);
      const pixelArea = area / scale ** 2;
      node.toggleAttribute('hidden', true);
      if (!active && pixelArea < (zoomed ? 1 : width < 500 ? 660 : 390)) continue;
      const candidates = anchors.map(toPixel);
      // At close zoom the original anchor can be off screen while a large region remains visible.
      if (zoomed && pixelArea >= 380) candidates.push([width / 2, height / 2]);
      const position = pixelArea >= 25 || active ? candidates.flatMap(([x, y]) => [
        ...insideOffsets.map(([dx, dy]) => ({x: x + dx, y: y + dy, dx: 0, dy: 0})),
        ...leaderOffsets.map(([dx, dy]) => ({x, y, dx, dy})),
      ]).find(({x, y, dx, dy}) => {
          if (!inside(x, y, viewport) || !path.isPointInFill(at(x, y))) return false;
          const box = paddedBox(x + dx, y + dy, w, h);
          if (!inside(box.left, box.top, viewport) || !inside(box.right, box.bottom, viewport) ||
            blocked.some(other => overlaps(box, other)) ||
            smallPoints.some(other => other.label !== label && inside(...other.point, box))) return false;
          if (dx || dy) return active || pixelArea >= 60 || zoomed;
          return [x - w * .72, x + w * .72].every(edge => path.isPointInFill(at(edge, y)));
        }) : null;
      const fallback = position ? null : smallPoints.find(other => other.label === label &&
        !blocked.some(box => inside(...other.point, box)));
      if (!position && !fallback) continue;
      const {x, y, dx, dy} = position ?? {x: fallback.point[0], y: fallback.point[1], dx: 0, dy: 0};
      const hasLeader = Boolean(position && (dx || dy));
      const [mapX, mapY] = [camera.x + x * scale, camera.y + y * scale];
      node.setAttribute('transform', `translate(${mapX} ${mapY}) scale(${scale})`);
      node.toggleAttribute('hidden', false);
      node.classList.toggle('has-leader', hasLeader);
      leader.toggleAttribute('hidden', !hasLeader);
      point.toggleAttribute('hidden', !hasLeader && !fallback);
      pointHit.toggleAttribute('hidden', !fallback && !hasLeader);
      caption.toggleAttribute('hidden', Boolean(fallback));
      leader.setAttribute('x2', dx);
      leader.setAttribute('y2', dy);
      caption.setAttribute('transform', `translate(${dx} ${dy})`);
      hit.setAttribute('x', -w);
      hit.setAttribute('y', -h);
      hit.setAttribute('width', w * 2);
      hit.setAttribute('height', h * 2);
      blocked.push(fallback ? paddedBox(x, y, 8, 8) : paddedBox(x + dx, y + dy, w, h));
    }
    return blocked;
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
    const hasSnapshot = this.svg.classList.contains('has-snapshot');
    document.getElementById('no-coverage-pattern').setAttribute('patternTransform', `scale(${scale})`);
    const labelPositions = this.layoutPolityLabels(camera, width, scale);
    for (const {node, point: [x, y], offset: [dx, dy]} of this.fixed) {
      node.setAttribute('transform', `translate(${x + dx * scale} ${y + dy * scale}) scale(${scale})`);
      const place = node.classList.contains('place');
      const active = node.classList.contains('active');
      node.classList.toggle('quiet-place', hasSnapshot && place && !active && this.camera.zoom < 1.55);
      const label = node.querySelector('text');
      if (!label) continue;
      const screenX = (x - camera.x) / scale + dx;
      const screenY = (y - camera.y) / scale + dy;
      const estimatedWidth = label.textContent.length * 9;
      const box = paddedBox(screenX + estimatedWidth / 2, screenY, estimatedWidth / 2 + 7, 8);
      const visible = active || ((!hasSnapshot || this.camera.zoom >= 1.55) &&
        !labelPositions.some(other => overlaps(other, box)));
      label.toggleAttribute('hidden', !visible);
      if (visible) labelPositions.push(box);
    }
  }

  setLayer(layer, visible) {
    const ids = {places: 'place-layer', events: 'event-layer'};
    document.getElementById(ids[layer] ?? layer).style.display = visible ? '' : 'none';
  }
}
