// Projection, SVG ring drawing and pointer-relative zoom adapted from Jiangshan Atlas
// js/app.js by DeanChensj (GPL-3.0-only), modified for the Europe atlas in December 2026.
const DEG_TO_RAD = Math.PI / 180;
const RAD_TO_DEG = 180 / Math.PI;
const NS = 'http://www.w3.org/2000/svg';
const LIMIT = 84;

export function svgNode(name, attributes = {}, parent) {
  const node = document.createElementNS(NS, name);
  for (const [key, value] of Object.entries(attributes)) node.setAttribute(key, value);
  if (parent) parent.append(node);
  return node;
}

export class MercatorProjector {
  constructor(width, height, bounds) {
    this.bounds = bounds;
    const spanLng = bounds.east - bounds.west;
    const spanLat = (this.latToMerc(bounds.north) - this.latToMerc(bounds.south)) * RAD_TO_DEG;
    this.scale = Math.min(width / spanLng, height / spanLat);
    this.padX = (width - spanLng * this.scale) * .5;
    this.padY = (height - spanLat * this.scale) * .5;
    this.northMerc = this.latToMerc(bounds.north);
    this.paths = new WeakMap();
  }

  latToMerc(lat) {
    const clamped = Math.max(-LIMIT, Math.min(LIMIT, lat));
    return Math.log(Math.tan(Math.PI * .25 + clamped * DEG_TO_RAD * .5));
  }

  toScreen(lng, lat) {
    return [
      (lng - this.bounds.west) * this.scale + this.padX,
      (this.northMerc - this.latToMerc(lat)) * RAD_TO_DEG * this.scale + this.padY,
    ];
  }

  toGeo(x, y) {
    const lng = (x - this.padX) / this.scale + this.bounds.west;
    const merc = this.northMerc - (y - this.padY) / (this.scale * RAD_TO_DEG);
    return [lng, (2 * Math.atan(Math.exp(merc)) - Math.PI * .5) * RAD_TO_DEG];
  }

  lineToPath(line, close = false) {
    const points = line.map(([lng, lat], i) => {
      const [x, y] = this.toScreen(lng, lat);
      return (i === 0 ? 'M' : 'L') + x.toFixed(1) + ' ' + y.toFixed(1);
    }).join('');
    return points && close ? points + 'Z' : points;
  }

  shapeToPath(geometry) {
    if (this.paths.has(geometry)) return this.paths.get(geometry);
    const {type, coordinates} = geometry;
    const ringsToPath = rings => rings.map(ring => this.lineToPath(ring, true)).join('');
    let result = '';
    if (type === 'Polygon') result = ringsToPath(coordinates);
    if (type === 'MultiPolygon') result = coordinates.map(ringsToPath).join('');
    if (type === 'LineString') result = this.lineToPath(coordinates);
    if (type === 'MultiLineString') result = coordinates.map(line => this.lineToPath(line)).join('');
    this.paths.set(geometry, result);
    return result;
  }
}

export function zoomCamera(camera, factor, from, to, minWidth, maxWidth) {
  const w = Math.max(minWidth, Math.min(maxWidth, camera.w / factor));
  const ratio = w / camera.w;
  return {x: from[0] - to[0] * ratio, y: from[1] - to[1] * ratio, w, h: camera.h * ratio};
}

export class MapCamera {
  constructor(svg, projector, onMove) {
    this.svg = svg;
    this.projector = projector;
    this.onMove = onMove;
    this.pointers = new Map();
    this.zoom = 1;
    this.wide = false;
    this.gesture = null;
    this.didMove = false;
    this.reflow();
    new ResizeObserver(() => this.reflow()).observe(svg);
    this.bind();
  }

  reflow() {
    const bounds = this.svg.getBoundingClientRect();
    const aspect = bounds.width / Math.max(1, bounds.height);
    const [left, top] = this.projector.toScreen(this.wide ? -34 : -16, this.wide ? 74 : 69);
    const [right, bottom] = this.projector.toScreen(this.wide ? 64 : 44, this.wide ? 25 : 32);
    const mapWidth = right - left;
    const mapHeight = bottom - top;
    // Keep the western and eastern shores in view on portrait displays.
    const width = Math.max(mapWidth, mapHeight * aspect);
    const height = width / aspect;
    const middle = this.camera && this.zoom > 1
      ? [this.camera.x + this.camera.w / 2, this.camera.y + this.camera.h / 2]
      : [(left + right) / 2, (top + bottom) / 2];
    this.home = {w: width, h: height};
    this.set({x: middle[0] - width / this.zoom / 2, y: middle[1] - height / this.zoom / 2,
      w: width / this.zoom, h: height / this.zoom});
  }

  set(camera) {
    const [left, top] = this.projector.toScreen(-53, 82);
    const [right, bottom] = this.projector.toScreen(83, 12);
    const clamp = (value, a, b) => a > b ? (a + b) / 2 : Math.min(b, Math.max(a, value));
    this.camera = {...camera,
      x: clamp(camera.x, left - camera.w * .36, right - camera.w * .64),
      y: clamp(camera.y, top - camera.h * .36, bottom - camera.h * .64)};
    const {x, y, w, h} = this.camera;
    this.svg.setAttribute('viewBox', `${x} ${y} ${w} ${h}`);
    this.zoom = this.home.w / w;
    this.onMove?.(this.camera);
  }

  point(x, y, camera = this.camera) {
    const bounds = this.svg.getBoundingClientRect();
    return [(x - bounds.left) * camera.w / bounds.width, (y - bounds.top) * camera.h / bounds.height];
  }

  zoomBy(factor, x, y) {
    const camera = this.camera;
    const offset = x == null ? [camera.w / 2, camera.h / 2] : this.point(x, y);
    this.set(zoomCamera(camera, factor, [camera.x + offset[0], camera.y + offset[1]], offset,
      this.home.w / 12, this.home.w * 1.25));
  }

  reset(wide = false) {
    this.wide = wide;
    this.zoom = 1;
    this.reflow();
  }

  locate(coord) {
    const [x, y] = this.projector.toScreen(...coord);
    const w = Math.min(this.camera.w, this.home.w * .42);
    const h = w * this.home.h / this.home.w;
    this.set({x: x - w / 2, y: y - h / 2, w, h});
  }

  measure() {
    const [a, b] = this.pointers.values();
    return b ? {x: (a.x + b.x) / 2, y: (a.y + b.y) / 2,
      distance: Math.max(10, Math.hypot(a.x - b.x, a.y - b.y))}
      : {x: a.x, y: a.y, distance: 1};
  }

  startGesture() {
    const {x, y, distance} = this.measure();
    this.gesture = {x, y, distance, camera: this.camera};
  }

  bind() {
    const surface = this.svg;
    surface.addEventListener('wheel', event => {
      event.preventDefault();
      this.zoomBy(Math.exp(-Math.sign(event.deltaY) * .17), event.clientX, event.clientY);
    }, {passive: false});
    surface.addEventListener('pointerdown', event => {
      if (event.button !== 0 || this.pointers.size >= 2) return;
      if (!this.pointers.size) this.didMove = false;
      this.pointers.set(event.pointerId, {x: event.clientX, y: event.clientY});
      this.startGesture();
    });
    surface.addEventListener('pointermove', event => {
      if (!this.pointers.has(event.pointerId)) return;
      this.pointers.set(event.pointerId, {x: event.clientX, y: event.clientY});
      const {x, y, distance} = this.measure();
      const start = this.gesture;
      if (!this.didMove && this.pointers.size === 1 && Math.hypot(x - start.x, y - start.y) < 5) return;
      this.didMove = true;
      surface.setPointerCapture(event.pointerId);
      surface.classList.add('is-panning');
      const from = this.point(start.x, start.y, start.camera);
      this.set(zoomCamera(start.camera, distance / start.distance,
        [start.camera.x + from[0], start.camera.y + from[1]], this.point(x, y, start.camera),
        this.home.w / 12, this.home.w * 1.25));
    });
    const release = event => {
      if (!this.pointers.delete(event.pointerId)) return;
      if (this.pointers.size) this.startGesture();
      else surface.classList.remove('is-panning');
    };
    window.addEventListener('pointerup', release);
    window.addEventListener('pointercancel', release);
    surface.addEventListener('click', event => {
      if (!this.didMove) return;
      this.didMove = false;
      event.stopPropagation();
    }, {capture: true});
    surface.addEventListener('keydown', event => {
      if (event.target !== surface) return;
      const directions = {ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1]};
      const movement = directions[event.key];
      if (movement) {
        const {x, y, w, h} = this.camera;
        this.set({x: x + movement[0] * w / 12, y: y + movement[1] * h / 12, w, h});
      } else if (event.key === '+' || event.key === '=') this.zoomBy(1.3);
      else if (event.key === '-') this.zoomBy(1 / 1.3);
      else if (event.key === 'Home') this.reset();
      else return;
      event.preventDefault();
    });
  }
}
