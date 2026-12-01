import { families } from './algorithms.js';
import { describeInput, diagram } from './diagram.js';
import { practice } from './player.js';

const main = document.getElementById('main');
function el(tag, cls, text) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = text;
  return e;
}
function link(label, url, cls) {
  const a = el('a', cls, label);
  a.href = url;
  return a;
}
function button(label, action, cls) {
  const b = el('button', cls, label);
  b.onclick = action;
  return b;
}
const units = {
  bfs: 'vertices',
  dijkstra: 'vertices',
  'union-find': 'pairs',
  'interval-schedule': 'intervals',
  'binary-search': 'values',
  'insertion-sort': 'values',
};
const stats = (l) => l.size + ' ' + units[l.algorithm] + ' · ' + l.moves + ' moves';
const byline = (l) => 'By ' + l.author;
function plate(l) {
  const div = el('div', 'plate ' + l.algorithm);
  div.append(diagram(l));
  return div;
}
function course(lessons) {
  const hero = el('section', 'intro');
  hero.append(
    el('h1', '', 'The algorithm course.'),
    el('p', 'lead', 'Make a prediction, then follow each move to see how the algorithm gets there.'),
  );
  const section = el('section'), heading = el('div', 'section-head'), grid = el('div', 'grid');
  heading.append(el('h2', '', 'Lessons'), el('span', 'meta', lessons.length + ' in the course'));
  for (const l of lessons) {
    const card = link('', '#' + l.id, 'card'), info = el('div', 'card-info');
    card.dataset.id = l.id;
    info.append(
      el('p', 'family', families[l.algorithm].name),
      el('h3', '', l.title),
      el('p', 'by', byline(l)),
    );
    const foot = el('div', 'card-foot');
    foot.append(el('span', 'meta', stats(l)), el('span', 'go', '↗'));
    card.append(plate(l), info, foot);
    grid.append(card);
  }
  section.append(heading, grid);
  main.replaceChildren(hero, section);
}
function lessonView(l) {
  const family = families[l.algorithm], session = practice(l);
  const back = link('← All lessons', '#', 'back'), title = el('h1', 'lesson-title', l.title);
  title.tabIndex = -1;
  const top = el('section', 'lesson-intro');
  top.append(back, el('p', 'family', family.name), title, el('p', 'by', byline(l) + ' · ' + stats(l)));
  const layout = el('div', 'workspace'), input = el('section', 'input-panel'), panel = el('section', 'panel');
  const picture = plate(l);
  const costsOverlap = picture.firstElementChild.hasAttribute('data-costs-overlap');
  const details = el('details');
  details.open = costsOverlap;
  const summary = el('summary', '', costsOverlap ? 'Read edges and costs' : 'Read input as text');
  details.append(summary, el('p', 'input-text', describeInput(l)));
  input.append(el('h2', '', 'The input'), picture, details);
  layout.append(input, panel);
  main.replaceChildren(top, layout);
  window.scrollTo(0, 0);
  title.focus({ preventScroll: true });
  function predict() {
    const answers = el('div', 'answers');
    for (const [i, v] of l.question.answers.entries()) {
      const b = button('', () => {
        const correct = session.predict(i);
        replay(correct, v);
      }, 'answer');
      b.append(el('span', 'letter', 'ABCD'[i]), document.createTextNode(String(v)));
      answers.append(b);
    }
    panel.replaceChildren(el('p', 'family', 'Prediction'), el('h2', 'question', family.prompt), answers);
  }
  function replay(correct, chosen) {
    const feedback = el(
      'p',
      'feedback',
      correct
        ? 'Correct · ' + chosen
        : 'You chose ' + chosen + ' · Answer ' + l.question.answers[l.question.correct],
    );
    const h = el('h2', '', 'Trace'), current = el('div', 'current');
    current.setAttribute('aria-live', 'polite');
    current.setAttribute('aria-atomic', 'true');
    h.tabIndex = -1;
    const nav = el('div', 'controls'),
      prev = button('← Back', () => {
        session.move(-1);
        paint();
      }),
      next = button('Next →', () => {
        session.move(1);
        paint();
      });
    const restart = button('Predict again', () => {
      session.reset();
      predict();
      panel.querySelector('button').focus();
    }, 'restart');
    nav.append(prev, next);
    panel.replaceChildren(feedback, h, current, nav, restart);
    function paint() {
      const { frame, index, total } = session;
      const cells = el('div', 'cells');
      frame.cells.forEach((c, i) =>
        cells.append(el('span', frame.active.includes(i) ? 'cell active' : 'cell', c))
      );
      current.replaceChildren(
        el('p', 'meta', 'Move ' + (index + 1) + ' of ' + total),
        el('p', 'move', frame.move),
        cells,
      );
      if (index === total - 1) current.append(el('p', 'takeaway', l.statement));
      prev.disabled = index === 0;
      next.disabled = index === total - 1;
      if (next.disabled && document.activeElement === next) prev.focus();
      if (prev.disabled && document.activeElement === prev) next.focus();
    }
    paint();
    h.focus();
  }
  predict();
}
async function mount() {
  try {
    const res = await fetch('./lessons/index.json');
    if (!res.ok) throw Error();
    const { lessons } = await res.json();
    let previous;
    function route() {
      const picked = lessons.find((l) => '#' + l.id === location.hash);
      document.title = (picked ? picked.title : 'The algorithm course') + ' · Step Through';
      if (picked) lessonView(picked);
      else {
        course(lessons);
        if (previous) main.querySelector('[data-id="' + previous + '"]')?.focus();
      }
      previous = picked?.id;
    }
    window.addEventListener('hashchange', route);
    route();
  } catch {
    main.replaceChildren(
      el('h1', '', 'Course unavailable'),
      el('p', 'lead', 'The lesson index could not be loaded.'),
      button('Try again', () => location.reload()),
    );
  }
}
mount();
