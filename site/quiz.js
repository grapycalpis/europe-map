import {entityName, formatSpan, inYear, makeLink, releaseUrl} from './model.js';

const en = new URLSearchParams(location.search).get('lang') === 'en';
const lang = en ? 'en' : 'zh-Hant';
const wording = en ? {
  title: 'Historical Geography Quiz', description: 'Choose a place connected with the event.',
  question: 'Which place is associated with this event?', next: 'Next question', finish: 'See results',
  replay: 'Play again', correct: 'Correct', answer: 'The answer is', map: 'Open on the map',
  article: 'Read the article', progress: (n, total) => `Question ${n} of ${total}`,
  score: (n, total) => `You answered ${n} of ${total} questions correctly.`,
  error: 'The quiz could not be loaded. Reload the page to try again.',
} : {
  title: '歷史地理測驗', description: '從史料中的事件辨認相關地點。',
  question: '下列哪個地點與這起事件有關？', next: '下一題', finish: '查看結果',
  replay: '再玩一次', correct: '答對了', answer: '正確答案是', map: '在地圖定位',
  article: '閱讀事件文章', progress: (n, total) => `第 ${n} 題，共 ${total} 題`,
  score: (n, total) => `答對 ${n} 題，共作答 ${total} 題。`,
  error: '測驗資料載入失敗，請重新整理頁面。',
};
const quiz = document.getElementById('quiz');
const root = new URL('./', import.meta.url);

function shuffled(items) {
  const list = [...items];
  for (let i = list.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [list[i], list[j]] = [list[j], list[i]];
  }
  return list;
}

function add(parent, tag, value, className) {
  const node = document.createElement(tag);
  if (value) node.textContent = value;
  if (className) node.className = className;
  parent.append(node);
  return node;
}

function quizLink(parent, url, label) {
  const link = add(parent, 'a', label);
  link.href = url;
  return link;
}

async function start() {
  document.getElementById('quiz-title').textContent = wording.title;
  document.getElementById('quiz-description').textContent = wording.description;
  if (en) {
    document.documentElement.lang = lang;
    document.title = wording.title + ' · Chronicles of Europe';
    const nav = document.querySelector('.reading > nav');
    nav.setAttribute('aria-label', 'Site navigation');
    const [atlas, articles, sources] = nav.querySelectorAll('a');
    atlas.textContent = 'Interactive atlas';
    atlas.href = new URL('?lang=en', root);
    articles.textContent = 'Articles';
    sources.textContent = 'Sources and licences';
  }
  const response = await fetch(releaseUrl(new URL('data/history.json', root)));
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  const history = await response.json();
  const places = new Map(history.places.map(place => [place.id, place]));
  const eligible = history.events.filter(event => event.places[0] && places.has(event.places[0]));
  let questions;
  let position;
  let score;

  function restart() {
    questions = shuffled(eligible).slice(0, 6);
    position = 0;
    score = 0;
    showQuestion();
  }

  function showQuestion(refocus = false) {
    const event = questions[position];
    const right = places.get(event.places[0]);
    const invalid = history.places.filter(place => !event.places.includes(place.id));
    const contemporaries = invalid.filter(place => inYear(place, event.start));
    const choices = shuffled([right, ...shuffled(contemporaries.length >= 3 ? contemporaries : invalid).slice(0, 3)]);
    quiz.replaceChildren();
    add(quiz, 'p', wording.progress(position + 1, questions.length), 'detail-meta');
    const name = add(quiz, 'h2', entityName(event, lang));
    name.tabIndex = -1;
    if (refocus) name.focus({preventScroll: true});
    add(quiz, 'p', formatSpan(event.start, event.end, lang), 'detail-translation');
    add(quiz, 'p', wording.question);
    const controls = add(quiz, 'div', '', 'quiz-choices');
    const result = add(quiz, 'p', '', 'quiz-result');
    result.setAttribute('role', 'status');
    const after = add(quiz, 'div', '', 'quiz-after');
    for (const place of choices) {
      const option = add(controls, 'button', entityName(place, lang, event.start));
      option.type = 'button';
      option.addEventListener('click', () => {
        if (option.getAttribute('aria-disabled') === 'true') return;
        const correct = right.id === place.id;
        if (correct) score++;
        result.textContent = `${correct ? wording.correct + ' · ' : ''}${wording.answer} ${entityName(right, lang, event.start)}`;
        for (const choice of controls.querySelectorAll('button')) choice.setAttribute('aria-disabled', 'true');
        const rightChoice = controls.children[choices.indexOf(right)];
        rightChoice.classList.add('quiz-correct');
        if (!correct) option.classList.add('quiz-incorrect');
        const selection = {kind: 'event', id: event.id};
        quizLink(after, new URL(makeLink({year: event.start, selection, lang}), root), wording.map);
        quizLink(after, new URL(`topics/events/${event.id}/`, root), wording.article);
        const hasMore = position + 1 < questions.length;
        const next = add(after, 'button', hasMore ? wording.next : wording.finish);
        next.type = 'button';
        next.addEventListener('click', () => {
          position++;
          if (hasMore) showQuestion(true);
          else {
            quiz.replaceChildren();
            const heading = add(quiz, 'h2', wording.score(score, questions.length));
            heading.tabIndex = -1;
            heading.focus({preventScroll: true});
            const again = add(quiz, 'button', wording.replay);
            again.type = 'button';
            again.addEventListener('click', () => {
              restart();
              quiz.querySelector('h2').focus({preventScroll: true});
            });
          }
        });
      });
    }
  }
  restart();
}

start().catch(() => {
  quiz.textContent = wording.error;
  quiz.setAttribute('role', 'status');
});
