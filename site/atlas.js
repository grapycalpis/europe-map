import {MapView} from './map-view.js';
import {svgNode} from './map-engine.js';
import {roles, strings, territoryRelations} from './labels.js';
import {
  categories, entityKinds, entityName, formatSpan, formatYear, fromIndex, inYear, makeLink, MAX_YEAR,
  MIN_YEAR, readLink, relationshipLabels, releaseUrl, searchIndex, START_YEAR, supportedYear, toIndex,
} from './model.js';

const get = id => document.getElementById(id);
const geoRoot = new URL('./data/geo/', import.meta.url);
const base = new URL('./', import.meta.url);
const fullRange = [0, toIndex(MAX_YEAR)];
const resourceCache = new Map();

function json(url) {
  const key = releaseUrl(url).href;
  if (resourceCache.has(key)) return resourceCache.get(key);
  const response = fetch(key).then(result => {
    if (!result.ok) throw new Error(`${result.status} ${url}`);
    return result.json();
  }).catch(error => {
    resourceCache.delete(key);
    throw error;
  });
  resourceCache.set(key, response);
  return response;
}

function element(tag, value, parent, className) {
  const node = document.createElement(tag);
  if (value != null) node.textContent = value;
  if (className) node.className = className;
  if (parent) parent.append(node);
  return node;
}

function link(text, href, parent) {
  const node = element('a', text, parent);
  node.href = href;
  return node;
}

function button(text, parent, callback, className) {
  const node = element('button', text, parent, className);
  node.type = 'button';
  node.addEventListener('click', callback);
  return node;
}

function boundarySwatch(parent, role, color, lineOnly = false) {
  const svg = svgNode('svg', {viewBox: '0 0 24 14', 'aria-hidden': 'true'}, parent);
  const d = lineOnly ? 'M1 7H23' : 'M1 1H23V13H1Z';
  if (color) svgNode('path', {d, fill: color}, svg);
  if (role === 'disputed' || role === 'occupation') svgNode('path', {d, fill: 'url(#disputed-pattern)'}, svg);
  if (role) svgNode('path', {d, class: `territory-boundary map-swatch-${role}`, 'data-role': role}, svg);
}

class EuropeAtlas {
  constructor(data, index, snapshots, geographicSources) {
    this.data = data;
    this.index = index;
    this.snapshots = new Map(snapshots.map(snapshot => [snapshot.year, snapshot]));
    this.sources = new Map([...data.sources, ...geographicSources].map(source => [source.id, source]));
    this.entities = Object.fromEntries(Object.entries(entityKinds).map(([kind, key]) =>
      [kind, new Map(data[key].map(record => [record.id, record]))]));
    this.years = [...new Set([...data.events.flatMap(event => [event.start, event.end]), ...this.snapshots.keys()])]
      .sort((a, b) => a - b);
    this.state = {lang: 'zh-Hant', year: START_YEAR, selection: null, compare: null};
    this.range = fullRange;
    this.map = new MapView((kind, id) => this.select(kind, id, {focus: false}));
    this.reading = false;
    this.current = null;
    this.comparison = null;
    this.pending = 0;
    this.bind();
    this.readLocation();
    this.loadBase();
  }

  get lang() { return this.state.lang; }
  t(key) { return strings[this.lang][key] ?? key; }
  word(pair) { return pair?.[Number(this.lang === 'en')]; }
  name(record) { return entityName(record, this.lang, this.state.year); }
  summary(record) { return this.lang === 'en' ? record.summaryEn || record.summary : record.summary; }
  format(year) { return formatYear(year, this.lang); }
  tier(event) { return this.t({1: 'major', 2: 'significant', 3: 'supporting'}[event.tier]); }
  role(role) { return this.word(roles[role]) ?? role; }

  async loadBase() {
    const layers = [['land', 'land'], ['relief', 'relief'], ['borders', 'borders'],
      ['water', 'rivers', 'river'], ['water', 'lakes', 'lake']];
    const results = await Promise.allSettled(layers.map(async ([layer, file, className]) => {
      this.map.drawLayer(layer, await json(new URL(`${file}.geojson`, geoRoot)), className);
    }));
    if (results.some(result => result.status === 'rejected')) this.showMapError();
  }

  showMapError() {
    const status = get('map-message');
    status.textContent = this.t('dataLoadError');
    status.hidden = false;
  }

  readLocation() {
    const parsed = readLink(location.search);
    const record = this.entities[parsed.selection?.kind]?.get(parsed.selection.id);
    const anchorYear = this.recordYear(parsed.selection?.kind, record);
    this.state = {lang: parsed.lang, year: parsed.year ?? anchorYear ?? START_YEAR,
      compare: this.snapshots.has(parsed.compare) ? parsed.compare : null,
      selection: record || parsed.selection?.kind === 'territory' ? parsed.selection : null};
    this.state.selection = this.selectionAt(this.state.year);
    this.applyLanguage();
    this.update();
    const coord = record && this.state.selection && this.coordinates(this.state.selection.kind, record);
    if (coord) this.map.camera.locate(coord);
    if (parsed.query) {
      get('search').value = parsed.query;
      this.renderSearch();
    }
  }

  applyLanguage() {
    document.documentElement.lang = this.lang;
    document.title = this.lang === 'en' ? 'Chronicles of Europe · Historical Atlas of Europe' : '歐洲時序 · Chronicles of Europe';
    for (const node of document.querySelectorAll('[data-text]')) node.textContent = this.t(node.dataset.text);
    for (const node of document.querySelectorAll('[data-label]')) node.setAttribute('aria-label', this.t(node.dataset.label));
    for (const node of document.querySelectorAll('.map-controls button')) node.title = this.t(node.dataset.label);
    const locale = get('language');
    locale.textContent = this.lang === 'en' ? '繁中' : 'EN';
    locale.lang = this.lang === 'en' ? 'zh-Hant' : 'en';
    locale.setAttribute('aria-label', this.lang === 'en' ? '切換為繁體中文' : 'Switch to English');
    const search = get('search');
    search.placeholder = this.t('searchPlaceholder');
    search.setAttribute('aria-label', this.t('search'));
    get('year-input').title = this.t('yearPrompt');
    const homeLink = this.lang === 'en' ? './?lang=en' : './';
    for (const home of document.querySelectorAll('.brand, [data-home-link]')) home.href = homeLink;
    get('quiz-link').href = './topics/quiz/' + (this.lang === 'en' ? '?lang=en' : '');
    const period = get('period');
    const previous = period.value;
    period.replaceChildren(new Option(this.t('allYears'), ''), ...this.data.periods.map(record =>
      new Option(this.name(record), record.id)));
    period.value = previous;
    const compare = get('compare');
    compare.replaceChildren(new Option(this.t('noCompare'), ''), ...[...this.snapshots.keys()].map(year =>
      new Option(this.format(year), year)));
    compare.value = this.state.compare ?? '';
    this.updatePlayButton();
  }

  saveLink(push = false) {
    const query = makeLink(this.state);
    if (location.search !== query) history[push ? 'pushState' : 'replaceState'](null, '', query);
  }

  recordYear(kind, record) {
    if (!record) return null;
    if (kind === 'event') return record.start;
    const firstEvent = this.data.events.find(event => event[entityKinds[kind]]?.includes(record.id));
    if (firstEvent) return firstEvent.start;
    const raw = record.start ?? record.born;
    return raw == null ? null : Math.max(MIN_YEAR, Math.min(MAX_YEAR, raw));
  }

  coordinates(kind, record) {
    if (kind === 'territory') return record.coord;
    if (kind === 'place') return record.coord;
    return record.places?.map(id => this.entities.place.get(id)?.coord).find(Boolean);
  }

  locateSelected() {
    const selected = this.selectedRecord();
    if (!selected) return;
    const coord = this.coordinates(selected.kind, selected.record);
    if (!coord) return;
    this.map.camera.locate(coord);
    if (window.matchMedia('(max-width: 660px)').matches) get('map').scrollIntoView({block: 'nearest'});
  }

  selectedRecord() {
    const {selection} = this.state;
    if (!selection) return null;
    const {kind, id} = selection;
    if (kind === 'territory') {
      const feature = this.current?.features.find(feature => feature.properties.id === id);
      if (!feature) return null;
      const record = feature.properties;
      return {kind, record: {...record, en: record.name, name: record.nameZh ?? record.name}};
    }
    return {kind, record: this.entities[kind].get(id)};
  }

  selectionAt(year) {
    const {selection} = this.state;
    if (!selection) return null;
    if (selection.kind === 'territory') return this.snapshots.has(year) && year === this.state.year ? selection : null;
    const record = this.entities[selection.kind].get(selection.id);
    return record && (selection.kind !== 'event' || inYear(record, year)) ? selection : null;
  }

  select(kind, id, {focus = true, locate = false} = {}) {
    const record = this.entities[kind]?.get(id);
    if (!record && kind !== 'territory') return;
    this.stop();
    this.state.selection = {kind, id};
    if (record && !inYear(record, this.state.year)) {
      const anchorYear = this.recordYear(kind, record);
      if (anchorYear != null) this.state.year = anchorYear;
    }
    this.saveLink(true);
    this.update();
    if (locate) this.locateSelected();
    if (focus) {
      get('detail-panel').focus({preventScroll: true});
      if (window.matchMedia('(max-width: 660px)').matches) get('detail-panel').scrollIntoView({block: 'nearest'});
    }
  }

  changeYear(year, {fromControl = false} = {}) {
    if (!supportedYear(year)) return;
    this.state.selection = this.selectionAt(year);
    this.state.year = year;
    this.saveLink(fromControl);
    this.update();
  }

  async loadSnapshots() {
    const requested = [this.snapshots.get(this.state.year), this.snapshots.get(this.state.compare)];
    if (requested[0]?.year === this.loadedYear && requested[1]?.year === this.loadedComparison) return;
    const next = ++this.pending;
    this.loadedYear = requested[0]?.year;
    this.loadedComparison = requested[1]?.year;
    this.current = null;
    this.comparison = null;
    const results = await Promise.allSettled(requested.map(entry =>
      entry ? json(new URL(`snapshots/${entry.path}`, geoRoot)) : null));
    if (next !== this.pending) return;
    if (results.some(result => result.status === 'rejected')) {
      this.showMapError();
      this.loadedYear = this.loadedComparison = null;
    }
    this.current = results[0].value ?? null;
    this.comparison = results[1].value ?? null;
    this.updateTerritories();
    this.renderDetail();
  }

  update() {
    this.loadSnapshots();
    const {year, selection} = this.state;
    this.events = this.data.events.filter(event => inYear(event, year))
      .sort((a, b) => a.tier - b.tier || a.start - b.start);
    const activePlaces = this.data.places.filter(place => inYear(place, year) || selection?.id === place.id);
    this.map.drawMarkers({places: activePlaces, events: this.events, byPlace: this.entities.place, selected: selection, year, lang: this.lang});
    this.renderYear();
    this.updateTerritories();
    this.renderTime();
    this.renderDetail();
  }

  renderYear() {
    const {year} = this.state;
    get('active-year').textContent = Math.abs(year);
    get('active-era').textContent = this.lang === 'en' ? (year < 0 ? 'BCE' : 'CE') : (year < 0 ? '西元前' : '西元');
    get('active-period').textContent = this.data.periods.filter(record => inYear(record, year))
      .map(record => this.name(record)).join(' · ') || this.t('allYears');
    const eventsArea = get('year-events');
    eventsArea.replaceChildren();
    get('event-count').textContent = this.events.length || '';
    if (!this.events.length) {
      element('p', this.t('noEvents'), eventsArea, 'empty');
      const nearest = [...this.data.events].sort((a, b) =>
        Math.abs(a.start - year) - Math.abs(b.start - year)).slice(0, 2);
      if (nearest.length) {
        const list = element('div', null, eventsArea, 'detail-content-section');
        element('h3', this.t('nearEvents'), list);
        for (const event of nearest) {
          element('p', null, list).append(button(
            `${this.format(event.start)} · ${this.name(event)}`, null,
            () => this.select('event', event.id, {locate: true}), 'text-link'));
        }
      }
    }
    for (const event of this.events) {
      const card = button(null, eventsArea, () => this.select('event', event.id, {locate: true}), 'event-card');
      card.setAttribute('aria-label', this.name(event));
      const label = this.word(categories[event.category]) ?? event.category;
      element('small', `${label} · ${this.tier(event)}`, card);
      element('strong', this.name(event), card);
      const summary = element('p', this.summary(event), card);
      if (this.lang === 'en' && !event.summaryEn) summary.lang = 'zh-Hant';
    }
  }

  updateTerritories() {
    const {year, compare, selection} = this.state;
    const metadata = this.snapshots.get(year);
    const territoryEnabled = document.querySelector('[data-layer="territory"]').checked;
    const coverage = get('coverage');
    const legend = get('legend');
    legend.replaceChildren();
    get('legend-count').textContent = this.current?.features.length || '';
    get('export').hidden = !metadata;
    if (metadata) get('export').href = releaseUrl(new URL(`snapshots/${metadata.path}`, geoRoot)).href;
    const compareEntry = this.snapshots.get(compare);
    const compared = compare === year ? null : this.comparison;
    this.map.drawTerritories(this.current, compared, this.lang, selection, role => this.role(role), territoryEnabled);
    const showKey = territoryEnabled && Boolean(this.current);
    get('coverage-key').hidden = !showKey;
    const boundaryKey = get('boundary-key');
    boundaryKey.replaceChildren();
    boundaryKey.hidden = !showKey;
    if (showKey) {
      const present = new Set(this.current.features.map(({properties}) => properties.role));
      for (const role of Object.keys(roles)) {
        if (!['sovereign', 'vassal', 'personal-union', 'disputed'].includes(role) && !present.has(role)) continue;
        const item = element('li', null, boundaryKey);
        boundarySwatch(item, role, '#ecdfcb');
        item.append(this.role(role));
      }
      const modern = element('li', null, boundaryKey);
      boundarySwatch(modern, 'modern', null, true);
      modern.append(this.t('modern'));
    }
    if (metadata) {
      const description = this.lang === 'en' ? metadata.coverage : metadata.coverageZh || metadata.coverage;
      coverage.textContent = `${this.t('approximate')} · ${description}`;
      const source = this.sources.get(metadata.sourceId);
      if (source) {
        coverage.append(document.createTextNode(' '));
        link(source.id === 'cliopatria' ? 'Cliopatria' : source.organization, './sources/#' + source.id, coverage);
      }
      if (showKey) coverage.append(document.createElement('br'), this.t('unmapped'));
    } else {
      coverage.textContent = this.t('noMap');
      const nearest = [...this.snapshots.keys()].sort((a, b) => Math.abs(a - year) - Math.abs(b - year))[0];
      if (nearest) {
        coverage.append(document.createTextNode(' '));
        button(this.format(nearest), coverage, () => this.changeYear(nearest, {fromControl: true}), 'text-link');
      }
    }
    if (compareEntry && compare !== year) {
      coverage.append(document.createElement('br'), `${this.t('compareKey')} · ${this.format(compare)}`);
    }
    if (!territoryEnabled) element('p', this.t('hiddenTerritory'), legend, 'empty');
    else if (this.current) {
      const ordered = [...this.current.features].sort((a, b) =>
        (a.properties[this.lang === 'en' ? 'name' : 'nameZh'] ?? a.properties.name)
          .localeCompare(b.properties[this.lang === 'en' ? 'name' : 'nameZh'] ?? b.properties.name, this.lang));
      for (const {properties} of ordered) {
        const row = button(null, legend, () => this.select('territory', properties.id), 'legend-entry');
        boundarySwatch(row, properties.role, properties.color);
        const name = this.lang === 'en' ? properties.name : properties.nameZh || properties.name;
        row.append(`${name} · ${this.role(properties.role)}`);
      }
    } else element('p', metadata ? '…' : this.t('noLegend'), legend, 'empty');
  }

  sourceList(ids, parent) {
    if (!ids.length) return;
    const section = element('section', null, parent, 'detail-content-section');
    element('h3', this.t('reference'), section);
    const list = element('ol', null, section);
    for (const id of ids) {
      const source = this.sources.get(id);
      if (!source) continue;
      const item = element('li', null, list);
      item.id = `detail-source-${id}`;
      link(source.title, source.url, item);
      item.append(` · ${source.organization}`);
    }
  }

  renderDetail() {
    const selected = this.selectedRecord();
    const panel = get('detail-panel');
    this.renderMapInspection(selected);
    get('year-panel').hidden = Boolean(selected);
    panel.hidden = !selected;
    if (!selected) {
      this.lastDetail = '';
      return;
    }
    const {kind, record} = selected;
    const profile = kind === 'territory' ? this.entities.polity.get(record.polityId) : null;
    const key = `${kind}/${record.id}/${this.lang}/${kind === 'event' ? '' : this.state.year}`;
    if (key === this.lastDetail) return;
    this.lastDetail = key;
    const target = get('detail-content');
    target.replaceChildren();
    panel.closest('.sidebar').scrollTop = 0;
    if (panel.contains(document.activeElement)) panel.focus({preventScroll: true});
    get('locate').hidden = !this.coordinates(kind, record);
    const dates = kind === 'event' || kind === 'polity'
      ? (this.lang === 'en' ? record.dateLabelEn : record.dateLabel) || formatSpan(record.start, record.end, this.lang)
      : kind === 'person' ? formatSpan(record.born, record.died, this.lang)
      : kind === 'territory' ? `${this.format(this.state.year)} · ${this.t('snapshotYear')}` : '';
    const description = kind === 'event'
      ? `${this.word(categories[record.category]) ?? record.category} · ${this.tier(record)}`
      : kind === 'territory' ? this.role(record.role) : this.t(kind);
    element('p', [description, dates].filter(Boolean).join(' · '), target, 'detail-meta');
    element('h2', this.name(record), target);
    const alternate = this.lang === 'en' ? record.name : record.en;
    if (alternate && alternate !== this.name(record)) {
      const translation = element('p', alternate, target, 'detail-translation');
      translation.lang = this.lang === 'en' ? 'zh-Hant' : 'en';
    }
    const summary = this.summary(record) || (profile && this.summary(profile));
    const relation = kind === 'territory' && this.word(territoryRelations[record.polityId]);
    if (relation) element('p', relation, target, 'detail-summary');
    if (summary) {
      const paragraph = element('p', summary, target, 'detail-summary');
      if (this.lang === 'en' && !(profile ?? record).summaryEn) paragraph.lang = 'zh-Hant';
    }
    const actions = element('div', null, target, 'detail-actions');
    if (kind === 'event') link(this.t('fullArticle'), `./topics/events/${record.id}/`, actions);
    if (kind === 'territory' && profile) button(this.t('polity'), actions, () => this.select('polity', profile.id), 'text-link');
    if (summary && 'speechSynthesis' in window && 'SpeechSynthesisUtterance' in window) {
      const speak = button(this.t('readAloud'), actions, () => this.speak(summary, speak,
        this.lang === 'en' && (profile ?? record).summaryEn ? 'en' : 'zh-TW'), 'text-link');
    }
    const sourceIds = Array.from(new Set([...(record.sources ?? [record.sourceId]), ...(profile?.sources ?? [])].filter(Boolean)));
    if (kind === 'event') this.renderArticle(record, element('div', null, target));
    if (kind === 'place' && record.names?.length) {
      const section = element('section', null, target, 'detail-content-section');
      element('h3', this.t('endonym'), section);
      const list = element('ul', null, section);
      for (const name of record.names) element('li', `${this.name(name)} · ${formatSpan(name.start, name.end, this.lang)}`, list);
    }
    const related = [];
    for (const [entityKind, bucket] of Object.entries(entityKinds)) {
      const references = record[bucket] ?? profile?.[bucket] ?? [];
      for (const id of references) related.push({kind: entityKind, id});
      if (kind !== 'event' && kind !== 'territory' && entityKind === 'event') {
        for (const event of this.data.events) {
          if (event[entityKinds[kind]]?.includes(record.id) && !references.includes(event.id)) {
            related.push({kind: 'event', id: event.id});
          }
        }
      }
    }
    this.relatedList(this.t('aboutEntity'), related, target);
    this.relatedList(this.t('related'), (record.related ?? []).map(entry => ({...entry, kind: 'event'})), target);
    this.sourceList(sourceIds, target);
  }

  renderMapInspection(selected) {
    const panel = get('map-inspection');
    const territoryEnabled = document.querySelector('[data-layer="territory"]').checked;
    panel.hidden = selected?.kind !== 'territory' || !territoryEnabled;
    if (panel.hidden) return;
    const {record} = selected;
    get('map-inspection-name').textContent = this.name(record);
    get('map-inspection-meta').textContent = `${this.format(this.state.year)} · ${this.role(record.role)}`;
    const source = this.sources.get(record.sourceId);
    const sourceLink = get('map-inspection-source');
    sourceLink.textContent = source ? `${this.t('data')} · ${source.id === 'cliopatria' ? 'Cliopatria' : source.organization}` : this.t('data');
    sourceLink.href = source ? `./sources/#${source.id}` : './sources/';
  }


  async renderArticle(event, target) {
    target.replaceChildren();
    const notice = element('p', this.t('articleLoading'), target, 'detail-content-section empty');
    notice.setAttribute('role', 'status');
    try {
      const {sections} = await this.article(event.id);
      if (!target.isConnected) return;
      target.replaceChildren();
      if (this.lang === 'en' && !sections.every(section => section.textEn)) {
        element('p', this.t('primaryContent'), target, 'detail-content-section empty');
      }
      const toc = element('section', null, target, 'detail-content-section');
      element('h3', this.t('contents'), toc);
      const list = element('ol', null, toc);
      sections.forEach((section, index) => {
        const title = this.lang === 'en' ? section.titleEn || section.title : section.title;
        const text = this.lang === 'en' ? section.textEn || section.text : section.text;
        const id = `detail-section-${index + 1}`;
        const item = element('li', null, list);
        button(title, item, () => {
          const sectionHeading = get(id).querySelector('h3');
          sectionHeading.scrollIntoView({block: 'nearest'});
          sectionHeading.focus({preventScroll: true});
        }, 'text-link');
        const part = element('section', null, target, 'detail-content-section');
        part.id = id;
        if (this.lang === 'en' && !section.textEn) part.lang = 'zh-Hant';
        element('h3', title, part).tabIndex = -1;
        for (const paragraph of text.split(/\n+/).filter(Boolean)) element('p', paragraph, part);
        for (const source of section.sources) {
          const match = this.sources.get(source);
          const cite = link(`[${event.sources.indexOf(source) + 1}]`, match.url, part);
          cite.className = 'source-number';
          cite.title = match.title;
        }
      });
    } catch {
      if (!target.isConnected) return;
      notice.textContent = this.t('articleError');
      button(this.t('tryAgain'), target, () => this.renderArticle(event, target), 'text-link');
    }
  }

  article(id) {
    if (!this.entities.event.has(id)) return Promise.resolve(null);
    return json(new URL(`data/articles/${id}.json`, base));
  }

  relatedList(title, relations, parent) {
    const valid = relations.filter(({kind, id}) => this.entities[kind]?.has(id));
    if (!valid.length) return;
    const section = element('section', null, parent, 'detail-content-section');
    element('h3', title, section);
    const list = element('ul', null, section);
    for (const {kind, id, type} of valid) {
      const row = element('li', null, list);
      const record = this.entities[kind].get(id);
      button(this.name(record), row, () => this.select(kind, id, {locate: true}), 'text-link');
      if (type && relationshipLabels[type]) row.append(` · ${this.word(relationshipLabels[type])}`);
    }
  }

  speak(summary, control, lang) {
    if (this.reading) {
      this.stopReading();
      return;
    }
    const utterance = new SpeechSynthesisUtterance(summary);
    utterance.lang = lang;
    const finish = () => {
      if (this.reading?.utterance !== utterance) return;
      this.reading = false;
      control.textContent = this.t('readAloud');
    };
    utterance.onend = finish;
    utterance.onerror = finish;
    this.reading = {utterance, control};
    control.textContent = this.t('stopReading');
    speechSynthesis.speak(utterance);
  }

  stopReading() {
    if (!this.reading) return;
    this.reading.control.textContent = this.t('readAloud');
    this.reading = false;
    speechSynthesis.cancel();
  }

  renderTime() {
    const index = toIndex(this.state.year);
    if (index < this.range[0] || index > this.range[1]) {
      this.rangeAround(this.range[1] - this.range[0]);
    }
    const [start, end] = this.range;
    const input = get('year-range');
    input.min = start;
    input.max = end;
    input.value = index;
    input.setAttribute('aria-valuetext', this.format(this.state.year));
    get('year-input').value = this.state.year;
    get('year-input').setCustomValidity('');
    get('timeline-in').disabled = end - start <= 15;
    get('timeline-out').disabled = end - start >= fullRange[1];
    get('prev').disabled = !this.years.some(year => year < this.state.year);
    get('next').disabled = !this.years.some(year => year > this.state.year);
    const rangeKey = `${start}/${end}/${this.lang}`;
    if (this.renderedRange === rangeKey) return;
    this.renderedRange = rangeKey;
    const pins = get('timeline-pins');
    const labels = get('timeline-labels');
    pins.replaceChildren();
    labels.replaceChildren();
    const markers = new Map();
    for (const year of this.years) {
      const at = toIndex(year);
      if (at < start || at > end) continue;
      const pos = (at - start) * 100 / (end - start);
      const slot = Math.round(pos);
      const prior = markers.get(slot);
      if (!prior || this.snapshots.has(year)) markers.set(slot, {year, pos});
    }
    for (const {year, pos} of markers.values()) {
      const node = button('', pins, () => this.changeYear(year, {fromControl: true}),
        this.snapshots.has(year) ? 'time-pin is-snapshot' : 'time-pin');
      node.title = [this.format(year), this.data.events.filter(event => event.start === year)
        .map(event => this.name(event)).join(' · ')].filter(Boolean).join(' · ');
      node.setAttribute('aria-label', node.title);
      node.style.left = `${pos}%`;
    }
    const count = 5;
    for (let i = 0; i < count; i++) {
      const step = start + Math.round((end - start) * i / (count - 1));
      const year = fromIndex(step);
      const label = year < 0 && this.lang !== 'en' ? `前 ${-year}` : year < 0 ? `${-year} BCE` : String(year);
      element('span', label, labels);
    }
  }

  rangeAround(size) {
    const index = toIndex(this.state.year);
    const width = Math.min(fullRange[1], Math.max(15, Math.round(size)));
    const start = Math.max(0, Math.min(fullRange[1] - width, index - Math.floor(width / 2)));
    this.range = [start, start + width];
  }

  step(direction, fromControl = false) {
    const year = direction > 0 ? this.years.find(value => value > this.state.year)
      : this.years.findLast(value => value < this.state.year);
    if (year == null) {
      this.stop();
      return;
    }
    this.changeYear(year, {fromControl});
  }

  updatePlayButton() {
    const play = get('play');
    play.textContent = this.timer ? 'Ⅱ' : '▶';
    play.setAttribute('aria-label', this.t(this.timer ? 'pause' : 'play'));
    play.setAttribute('aria-pressed', String(Boolean(this.timer)));
    play.title = play.getAttribute('aria-label');
  }

  stop() {
    clearInterval(this.timer);
    this.timer = null;
    this.updatePlayButton();
    this.stopReading();
  }

  renderSearch(focusFirst = false) {
    const search = get('search');
    const results = get('search-results');
    const query = search.value.trim();
    results.replaceChildren();
    const entries = searchIndex(this.index, query);
    results.hidden = !query;
    search.setAttribute('aria-expanded', String(Boolean(query)));
    for (const {kind, id} of entries) {
      const record = this.entities[kind].get(id);
      const node = button(null, results, () => {
        this.hideSearch();
        this.select(kind, id, {locate: true});
      });
      const names = element('span', this.name(record), node);
      const alternate = this.lang === 'en' ? record.name : record.en;
      if (alternate !== this.name(record)) element('small', alternate, names);
      element('small', this.t(kind), node);
    }
    if (!entries.length && query) element('p', this.t('searchEmpty'), results, 'empty');
    if (focusFirst) results.querySelector('button')?.focus();
  }

  hideSearch() {
    get('search-results').hidden = true;
    get('search').setAttribute('aria-expanded', 'false');
  }

  bind() {
    get('language').addEventListener('click', () => {
      this.stopReading();
      this.state.lang = this.lang === 'en' ? 'zh-Hant' : 'en';
      this.saveLink(true);
      this.applyLanguage();
      this.update();
    });
    get('zoom-in').addEventListener('click', () => this.map.camera.zoomBy(1.35));
    get('zoom-out').addEventListener('click', () => this.map.camera.zoomBy(1 / 1.35));
    get('reset-map').addEventListener('click', () => this.map.camera.reset());
    get('scale-view').addEventListener('click', () => this.map.camera.reset(!this.map.camera.wide));
    get('locate').addEventListener('click', () => this.locateSelected());
    get('map-inspection-details').addEventListener('click', () => {
      const panel = get('detail-panel');
      panel.focus({preventScroll: true});
      panel.scrollIntoView({block: 'nearest'});
    });
    get('back-to-year').addEventListener('click', () => {
      this.stop();
      this.state.selection = null;
      this.saveLink(true);
      this.update();
      get('year-range').focus({preventScroll: true});
    });
    get('year-form').addEventListener('submit', event => {
      event.preventDefault();
      const year = Number(get('year-input').value);
      if (!supportedYear(year)) {
        get('year-input').setCustomValidity(this.t('invalidYear'));
        get('year-input').reportValidity();
        return;
      }
      this.stop();
      this.changeYear(year, {fromControl: true});
    });
    get('year-input').addEventListener('input', event => event.target.setCustomValidity(''));
    get('year-range').addEventListener('input', event => {
      this.stop();
      this.changeYear(fromIndex(Number(event.target.value)));
    });
    for (const [id, direction] of [['prev', -1], ['next', 1]]) {
      get(id).addEventListener('click', () => {
        this.stop();
        this.step(direction, true);
      });
    }
    get('play').addEventListener('click', () => {
      if (this.timer) {
        this.stop();
      } else {
        this.stopReading();
        this.timer = setInterval(() => this.step(1), 1050);
        this.updatePlayButton();
        if (this.state.year >= this.years.at(-1)) this.changeYear(this.years[0]);
      }
    });
    for (const [id, factor] of [['timeline-in', .5], ['timeline-out', 2]]) {
      get(id).addEventListener('click', () => {
        this.rangeAround((this.range[1] - this.range[0]) * factor);
        this.renderTime();
      });
    }
    get('period').addEventListener('change', event => {
      this.stop();
      const period = this.data.periods.find(record => record.id === event.target.value);
      if (!period) {
        this.range = fullRange;
        this.renderTime();
        return;
      }
      const start = Math.max(MIN_YEAR, period.start);
      const end = Math.min(MAX_YEAR, period.end);
      this.range = [toIndex(start), toIndex(end)];
      if (!inYear(period, this.state.year)) this.changeYear(
        this.years.find(year => inYear(period, year)) ?? start, {fromControl: true});
      else this.renderTime();
    });
    get('layer-options').addEventListener('change', event => {
      const {layer} = event.target.dataset;
      if (!layer) return;
      this.map.setLayer(layer, event.target.checked);
      if (layer === 'territory') {
        this.updateTerritories();
        this.renderMapInspection(this.selectedRecord());
      }
    });
    this.map.setLayer('borders', false);
    get('compare').addEventListener('change', event => {
      this.state.compare = Number(event.target.value) || null;
      this.saveLink(true);
      this.update();
    });
    const search = get('search');
    search.addEventListener('input', () => this.renderSearch());
    search.addEventListener('focus', () => this.renderSearch());
    search.addEventListener('keydown', event => {
      if (event.key === 'ArrowDown') {
        event.preventDefault();
        this.renderSearch(true);
      }
    });
    get('search-form').addEventListener('submit', event => {
      event.preventDefault();
      get('search-results').querySelector('button')?.click();
    });
    get('search-results').addEventListener('keydown', event => {
      if (!['ArrowUp', 'ArrowDown'].includes(event.key)) return;
      event.preventDefault();
      const target = event.key === 'ArrowDown' ? event.target.nextElementSibling : event.target.previousElementSibling;
      (target ?? (event.key === 'ArrowUp' ? search : event.target)).focus();
    });
    document.addEventListener('click', event => {
      if (!event.target.closest('.search-wrap')) this.hideSearch();
      if (!event.target.closest('#layers')) get('layers').open = false;
    });
    document.addEventListener('keydown', event => {
      if (event.key === 'Escape') {
        if (document.activeElement.closest('#search-results')) search.focus();
        this.hideSearch();
        get('layers').open = false;
      }
      if (event.key === '/' && !event.target.matches('input, select, textarea, [contenteditable]')) {
        event.preventDefault();
        search.focus();
      }
    });
    let shareTimeout;
    get('share').addEventListener('click', async () => {
      const url = new URL(makeLink(this.state), base).href;
      try {
        await navigator.clipboard.writeText(url);
        get('share-status').textContent = this.t('copied');
        clearTimeout(shareTimeout);
        shareTimeout = setTimeout(() => { get('share-status').textContent = ''; }, 2400);
      } catch {
        window.prompt(this.t('sharePrompt'), url);
      }
    });
    window.addEventListener('popstate', () => {
      this.stop();
      this.readLocation();
    });
  }

  exposeAPI() {
    const snapshot = year => {
      const entry = this.snapshots.get(year);
      return entry ? json(new URL(`snapshots/${entry.path}`, geoRoot)).then(value => structuredClone(value)) : Promise.resolve(null);
    };
    window.atlasAPI = Object.freeze({
      getYear: () => this.state.year,
      setYear: year => {
        if (!supportedYear(year)) return false;
        this.stop();
        this.changeYear(year, {fromControl: true});
        return true;
      },
      search: query => searchIndex(this.index, query).map(({kind, id}) => ({
        kind, id, name: this.name(this.entities[kind].get(id)),
      })),
      eventsAt: year => supportedYear(year) ? structuredClone(this.data.events.filter(event => inYear(event, year))) : [],
      snapshot,
      article: id => this.article(id).then(value => structuredClone(value)),
      snapshots: () => structuredClone([...this.snapshots.values()]),
    });
  }
}

async function start() {
  const [history, index, snapshots, sources, version] = await Promise.all([
    json(new URL('./data/history.json', base)),
    json(new URL('./data/search.json', base)),
    json(new URL('snapshots/index.json', geoRoot)),
    json(new URL('sources.json', geoRoot)),
    json(new URL('./version.json', base)),
  ]);
  const atlas = new EuropeAtlas(history, index, snapshots, sources);
  atlas.exposeAPI();
  get('site-version').textContent = `v${version.version} · ${version.commit.slice(0, 7)}`;
}

start().catch(error => {
  get('coverage').textContent = strings['zh-Hant'].fatal;
  console.error(error);
});
