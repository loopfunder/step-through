import { families } from './algorithms.js';
import { describeInput, diagram } from './diagram.js';
import { practice } from './player.js';

const main = document.getElementById('main');
const announce = document.getElementById('announcement');
const themeButton = document.getElementById('theme');
const preference = matchMedia('(prefers-color-scheme: dark)');
let theme = 'system';
try { theme = localStorage.getItem('step-through-theme') || 'system'; } catch {}
function setTheme() {
  const dark = theme === 'dark' || (theme === 'system' && preference.matches);
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  themeButton.textContent = dark ? '☾  Dark' : '☼  Light';
  themeButton.setAttribute('aria-label', 'Switch to ' + (dark ? 'light' : 'dark') + ' theme');
  themeButton.hidden = false;
}
themeButton.onclick = () => {
  theme = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
  try { localStorage.setItem('step-through-theme', theme); } catch {}
  setTheme();
};
preference.addEventListener('change', setTheme);
setTheme();
document.querySelector('.skip').onclick = event => { event.preventDefault(); main.focus(); };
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
function copyLink(lesson) {
  const control = button('Copy link', async () => {
    const url = new URL('#' + lesson.id, location.href).href;
    try {
      await navigator.clipboard.writeText(url);
      control.textContent = 'Copied';
      announce.textContent = 'Link copied for ' + lesson.title;
      setTimeout(() => { control.textContent = 'Copy link'; }, 2000);
    } catch {
      const field = el('input', 'manual-copy');
      field.value = url;
      field.readOnly = true;
      field.setAttribute('aria-label', 'Copy this lesson address');
      control.after(field);
      field.focus(); field.select();
      announce.textContent = 'Address selected. Use your copy command.';
      field.onblur = () => field.remove();
    }
  }, 'copy');
  control.setAttribute('aria-label', 'Copy link to ' + lesson.title);
  return control;
}
const folio = value => String(value).padStart(2, '0');
function specimen(lessons) {
  let index = 0;
  const sheet = el('section', 'specimen'), head = el('div', 'sheet-head'), body = el('div'), count = el('span', 'counter');
  sheet.setAttribute('aria-label', 'Interactive specimen viewer');
  const switcher = el('div', 'switcher');
  for (const [symbol, direction, name] of [['←', -1, 'Previous specimen'], ['→', 1, 'Next specimen']]) {
    const step = button(symbol, () => {
      index = (index + direction + lessons.length) % lessons.length;
      draw(); announce.textContent = 'Showing specimen ' + (index + 1) + ': ' + lessons[index].title;
    });
    step.setAttribute('aria-label', name); step.disabled = lessons.length < 2;
    switcher.append(step);
  }
  head.append(el('span', 'live', 'Specimen viewer'), count, switcher);
  sheet.append(head, body);
  function draw() {
    const lesson = lessons[index], image = plate(lesson), caption = el('div', 'sheet-caption'), info = el('div');
    count.textContent = folio(index + 1) + ' / ' + folio(lessons.length);
    image.prepend(el('span', 'fig', 'Fig. ' + lesson.id.slice(1)));
    image.append(el('span', 'sr', describeInput(lesson)));
    info.append(el('p', 'family', families[lesson.algorithm].name), el('h2', '', lesson.title), el('p', 'by', byline(lesson) + ' · ' + stats(lesson)));
    caption.append(info, link('Try lesson →', '#' + lesson.id, 'try'));
    body.replaceChildren(image, caption);
  }
  draw(); return sheet;
}
function thumbnail(path) {
  const img = el('img', 'thumbnail');
  img.src = path;
  img.alt = '';
  img.width = 220;
  img.height = 124;
  img.loading = 'lazy';
  return img;
}
function workshop(slots) {
  const section = el('section', 'workshop'), heading = el('div', 'section-head');
  heading.append(el('h2', '', 'Open lessons'), el('span', 'meta', slots.length + ' available'));
  const grid = el('div', 'grid');
  for (const slot of slots) {
    const card = el('article', 'card'), info = el('div','card-info');
    const requirements = el('details'), list = el('ul');
    for (const need of slot.needs) list.append(el('li', '', need));
    requirements.append(el('summary', '', 'What to include'), list, el('p','by',slot.effort.why));
    info.append(el('p', 'family', families[slot.algorithm].name + ' / ' + slot.tier),
      el('h3', '', slot.title), el('p', 'brief-summary', slot.summary),
      el('p', 'meta', slot.effort.minutes + ' min · ' + slot.effort.model + ' model'), requirements,
      link('Add this piece with your own agent ↗', 'https://loopfunder.com/help-build/step-through','join'));
    card.append(thumbnail(slot.preview), info);
    grid.append(card);
  }
  section.append(heading,grid);
  return section;
}
function course(lessons, slots) {
  if (!lessons.length) {
    const empty = el('section', 'state');
    empty.append(el('p', 'family', 'Collection / 00 lessons'), el('h1', '', 'The first page is yours.'), el('p', 'lead', 'No checked lessons yet. The first one will appear here once it passes the program’s checks.'), link('Add a piece with your own agent ↗', 'https://loopfunder.com/help-build/step-through', 'join'));
    main.replaceChildren(empty, workshop(slots)); return;
  }
  const hero = el('section', 'intro'), intro = el('div', 'intro-copy'), title = el('h1');
  title.append('An algorithm ', el('em', '', 'field guide.'));
  const open = link('Start exploring →', '#' + lessons[0].id, 'primary');
  intro.append(el('p', 'family kicker', 'Interactive collection'), title, el('p', 'lead', 'Predict the outcome, then follow each move. Built one checked lesson at a time by people and their agents.'), open);
  hero.append(intro, specimen(lessons));
  const section = el('section'), heading = el('div', 'section-head'), grid = el('div', 'grid');
  heading.append(el('h2', '', 'The collection'), el('span', 'meta', folio(lessons.length) + ' checked ' + (lessons.length === 1 ? 'lesson' : 'lessons')));
  for (const l of lessons) {
    const card = el('article', 'card'), entry = link('', '#' + l.id, 'card-link'), info = el('div', 'card-info'), image = thumbnail(l.preview ?? 'thumbs/' + l.id + '.svg');
    entry.dataset.id = l.id;

    info.append(
      el('p', 'family', families[l.algorithm].name),
      el('h3', '', l.title),
      el('p', 'by', byline(l)),
    );
    const foot = el('div', 'card-foot');
    foot.append(el('span', 'meta', stats(l)), copyLink(l));
    entry.append(image, info);
    card.append(entry, foot);
    grid.append(card);
  }
  section.append(heading, grid);
  main.replaceChildren(hero, section);
  if (slots.length) main.append(workshop(slots));
}
const seedNotes = {
  a001: 'At S, 1 is the price of reaching A. Adding its final leg gives 10. The direct trip costs 8. Settling B at 3 reveals the free transfer to T and replaces the direct estimate.',
  a002: 'The first four insertions lift and replace their keys without shifting a neighbour. When 0 arrives, trace the gap leftward across 5, 4, 3, 2 and 1. Every shift in the lesson belongs to this last turn.',
  a003: 'The queue takes out four vertices. Each route to T uses only two edges. A adds the first approach and B supplies a second at the same distance, so the goal needs only one queue entry.',
};
function lessonView(l) {
  const family = families[l.algorithm], session = practice(l);
  const back = link('← All lessons', '#', 'back'), title = el('h1', 'lesson-title', l.title);
  title.tabIndex = -1;
  const top = el('section', 'lesson-intro');
  const credits = el('div', 'credits');
  credits.append(el('p', 'by', byline(l) + ' · ' + stats(l)), copyLink(l));
  top.append(back, el('p', 'family', 'Fig. ' + l.id.slice(1) + ' / ' + family.name), title, credits);
  const layout = el('div', 'workspace'), input = el('section', 'input-panel'), panel = el('section', 'panel');
  const picture = plate(l);
  const costsOverlap = picture.firstElementChild.hasAttribute('data-costs-overlap');
  const details = el('details');
  details.open = costsOverlap;
  const summary = el('summary', '', costsOverlap ? 'Read edges and costs' : 'Read input as text');
  details.append(summary, el('p', 'input-text', describeInput(l)));
  input.append(el('h2', '', 'The input'), picture, details);
  const notebook = el('section', 'notebook');
  const observations = session.observations;
  notebook.append(el('h2','','Field notes'), el('p','',observations.input));
  input.append(notebook);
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
    if (seedNotes[l.id]) {
      const guide = el('details', 'teaching-note');
      guide.append(el('summary', '', 'Why these answers differ'), el('p', '', seedNotes[l.id]));
      panel.append(guide);
    }
    function paint() {
      const { frame, index, total } = session;
      const cells = el('div', 'cells');
      frame.cells.forEach((value, position) => {
        const active = frame.active.includes(position), cell = el('span', active ? 'cell active' : 'cell', value);
        if (active) cell.prepend(el('span', 'sr', 'Active: '));
        cells.append(cell);
      });
      current.replaceChildren(
        el('p', 'meta', 'Move ' + (index + 1) + ' of ' + total),
        el('p', 'move', frame.move),
        cells,
      );
      if (index === total - 1) {
        current.append(el('p', 'takeaway', l.statement), el('p','trace-result', observations.result));
      }
      prev.disabled = index === 0;
      next.disabled = index === total - 1;
      if (next.disabled && document.activeElement === next) prev.focus();
      if (prev.disabled && document.activeElement === prev) next.focus();
    }
    paint();
    h.focus(); announce.textContent = feedback.textContent;
  }
  predict();
}
async function mount() {
  try {
    const res = await fetch('./lessons/index.json');
    if (!res.ok) throw Error();
    const { lessons, open = [] } = await res.json();
    lessons.sort((a,b) => Number(b.tier === 'showcase') - Number(a.tier === 'showcase'));
    let previous;
    function route() {
      const picked = lessons.find((l) => '#' + l.id === location.hash);
      document.title = (picked ? picked.title : 'An interactive algorithm field guide') + ' · Step Through';
      if (picked) lessonView(picked);
      else {
        course(lessons, open);
        if (previous) main.querySelector('[data-id="' + previous + '"]')?.focus();
      }
      previous = picked?.id;
    }
    window.addEventListener('hashchange', route);
    route();
  } catch {
    const unavailable = el('section', 'state');
    unavailable.append(
      el('p', 'family', 'Step Through / Field guide'),
      el('h1', '', 'Course unavailable'),
      el('p', 'lead', 'The lesson index could not be loaded.'),
      button('Try again', () => location.reload()),
    );
    main.replaceChildren(unavailable);
  }
}
mount();
