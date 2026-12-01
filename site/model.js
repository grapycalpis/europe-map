export const MIN_YEAR = -800;
export const MAX_YEAR = 2026;
export const START_YEAR = 1914;

export const categories = {
  politics: ['政治', 'Politics'], war: ['戰爭', 'War'], diplomacy: ['外交', 'Diplomacy'],
  treaty: ['條約', 'Treaty'], religion: ['宗教', 'Religion'], society: ['社會', 'Society'],
  economy: ['經濟', 'Economy'], trade: ['貿易', 'Trade'], science: ['科學', 'Science'],
  technology: ['科技', 'Technology'], philosophy: ['哲學', 'Philosophy'], art: ['藝術', 'Art'],
  literature: ['文學', 'Literature'], education: ['教育', 'Education'], health: ['公共衛生', 'Public health'],
  migration: ['遷徙', 'Migration'], revolution: ['革命', 'Revolution'],
  rights: ['人權', 'Human rights'], constitutional: ['憲政', 'Constitutional history'],
  culture: ['文化', 'Culture'], integration: ['歐洲整合', 'European integration'],
};
export const relationshipLabels = {
  direct: ['直接因果', 'Direct cause or effect'], influence: ['間接影響', 'Indirect influence'],
  context: ['共同背景', 'Shared context'], concurrent: ['同時發生', 'Concurrent'],
  aftermath: ['後續發展', 'Subsequent development'],
};

export const entityKinds = {event: 'events', person: 'people', place: 'places', polity: 'polities'};

export function validYear(year) {
  return Number.isInteger(year) && year !== 0;
}

export function supportedYear(year) {
  return validYear(year) && year >= MIN_YEAR && year <= MAX_YEAR;
}

export function toIndex(year) {
  if (!supportedYear(year)) throw new RangeError('Unsupported civil year');
  return year - MIN_YEAR - Number(year > 0);
}

export function fromIndex(index) {
  if (!Number.isInteger(index) || index < 0 || index > toIndex(MAX_YEAR)) {
    throw new RangeError('Unsupported timeline index');
  }
  const year = index + MIN_YEAR;
  return year >= 0 ? year + 1 : year;
}

export function formatYear(year, lang = 'zh-Hant') {
  if (!validYear(year)) return '—';
  if (lang === 'en') return year < 0 ? `${-year} BCE` : `${year} CE`;
  return year < 0 ? `西元前 ${-year} 年` : `${year} 年`;
}

export function formatSpan(start, end = start, lang = 'zh-Hant') {
  return start === end ? formatYear(start, lang) : `${formatYear(start, lang)}–${formatYear(end, lang)}`;
}

export function inYear(record, year) {
  return (record.start ?? record.born ?? -Infinity) <= year &&
    year <= (record.end ?? record.died ?? Infinity);
}

export function entityName(record, lang = 'zh-Hant', year) {
  const current = year && record.names?.find(name => inYear(name, year));
  if (current) return lang === 'en' ? current.en || current.name : current.name;
  return lang === 'en' ? record.en || record.name : record.name || record.en;
}

export function searchKey(value) {
  return value.normalize('NFKD').toLowerCase().replace(/\p{Mark}/gu, '').trim().replace(/\s+/g, ' ');
}

export function makeSearchIndex(history) {
  return Object.entries(entityKinds).flatMap(([kind, bucket]) =>
    history[bucket].map(record => ({
      kind, id: record.id,
      terms: [record.name, record.en, ...(record.aliases ?? []),
        ...(record.names ?? []).flatMap(name => [name.name, name.en])].filter(Boolean).map(searchKey),
    })));
}

export function searchIndex(index, query, limit = 10) {
  const key = searchKey(query);
  if (!key) return [];
  const tokens = key.split(' ');
  return index.flatMap((entry, order) => {
    const score = entry.terms.includes(key) ? 0
      : entry.terms.some(term => term.startsWith(key)) ? 1
      : tokens.every(token => entry.terms.some(term => term.includes(token))) ? 2 : 3;
    return score < 3 ? [{entry, order, score}] : [];
  }).sort((a, b) => a.score - b.score || a.order - b.order).slice(0, limit).map(match => match.entry);
}

export function readLink(query) {
  const params = new URLSearchParams(query);
  const lang = params.get('lang') === 'en' ? 'en' : 'zh-Hant';
  const rawYear = Number(params.get('year'));
  const year = supportedYear(rawYear) ? rawYear : null;
  const kind = [...Object.keys(entityKinds), 'territory'].find(key => params.has(key));
  const selection = kind ? {kind, id: params.get(kind)} : null;
  const rawCompare = Number(params.get('compare'));
  const compare = supportedYear(rawCompare) ? rawCompare : null;
  return {lang, year, selection, compare, query: params.get('q') ?? ''};
}

export function makeLink(state) {
  const params = new URLSearchParams();
  if (state.year != null) params.set('year', state.year);
  if (state.selection) params.set(state.selection.kind, state.selection.id);
  if (state.lang === 'en') params.set('lang', 'en');
  if (state.compare != null) params.set('compare', state.compare);
  return '?' + params.toString();
}

export function releaseUrl(value) {
  const url = new URL(value);
  const revision = new URL(import.meta.url).searchParams.get('v');
  if (revision) url.searchParams.set('v', revision);
  return url;
}
