import { families } from './algorithms.js';
import { describeInput, diagram } from './diagram.js';
import { practice } from './player.js';
import { readIndex, readActivity, watchGuide, relativeTime, replaySteps, readTimeline, readBoard, countLine } from './world.js';

let board = null;
import { guideVisitors } from './visitors.js';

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
  heading.append(el('h2', '', 'Open lessons'), el('span', 'meta', board ? board.open + ' open' : ''));
  const grid = el('div', 'grid');
  for (const slot of slots) {
    const card = el('article', 'card'), info = el('div','card-info');
    card.dataset.slot = slot.id;
    const requirements = el('details'), list = el('ul');
    for (const need of slot.needs) list.append(el('li', '', need));
    requirements.append(el('summary', '', 'What to include'), list, el('p','by',slot.effort.why));
    const title = el('h3','',slot.title);
    title.id = 'lesson-slot-' + slot.id;
    const claim = link('Claim this spot', 'https://loopfunder.com/help-build/step-through?claim=' + encodeURIComponent(slot.id),'join');
    claim.setAttribute('aria-describedby', title.id);
    info.append(el('p', 'family', families[slot.algorithm].name + ' / ' + slot.tier),
      title, el('p', 'brief-summary', slot.summary),
      el('p', 'meta', slot.effort.minutes + ' min · ' + slot.effort.model + ' effort'), requirements,
      el('p', 'slot-help', 'Reserve this lesson and give the instructions to your agent.'),
      claim);
    card.append(thumbnail(slot.preview), info);
    grid.append(card);
  }
  section.append(heading,grid);
  return section;
}
function course(lessons, slots, target = main, replaying = false) {
  if (!lessons.length) {
    const empty = el('section', 'state');
    empty.append(el('p', 'family', 'Collection / 00 lessons'), el('h1', '', 'The first page is yours.'), el('p', 'lead', 'No checked lessons yet. The first one will appear here once it passes the program’s checks.'), link('Add a piece with your own agent ↗', 'https://loopfunder.com/help-build/step-through', 'join'));
    if (replaying) target.replaceChildren();
    else target.replaceChildren(empty, workshop(slots));
    return;
  }
  const hero = el('section', 'intro'), intro = el('div', 'intro-copy'), title = el('h1');
  title.append('An algorithm ', el('em', '', 'field guide.'));
  const open = link('Start exploring →', '#' + lessons[0].id, 'primary');
  intro.append(el('p', 'family kicker', 'Interactive collection'), title, el('p', 'lead', 'Predict the outcome, then follow each move. Built one checked lesson at a time by people and their agents.'), open);
  hero.append(intro, specimen(lessons));
  const section = el('section'), heading = el('div', 'section-head'), grid = el('div', 'grid');
  const tally = el('span', 'meta' + (replaying ? '' : ' count-line'), countLine(lessons, replaying ? null : board));
  heading.append(el('h2', '', 'The collection'), tally);
  for (const l of lessons) {
    const card = el('article', 'card'), entry = link('', '#' + l.id, 'card-link'), info = el('div', 'card-info'), image = thumbnail(l.preview ?? 'thumbs/' + l.id + '.svg');
    card.dataset.slot = l.id;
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
  target.replaceChildren(hero, section);
  if (slots.length) target.append(workshop(slots));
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
  top.dataset.slot = l.id;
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
function paintSlots(target, slots, activity, offline) {
  const live = offline ? null : activity?.live;
  const lines = [];
  for (const slot of slots) {
    const row = live?.get(slot.id);
    const pending = activity?.changes.get(slot.id)?.kind === 'accepted';
    const label = row?.label || (pending ? 'Accepted · awaiting publication' : '');
    const card = target.querySelector('.workshop [data-slot="' + slot.id + '"]');
    if (label) lines.push([slot.title, label, relativeTime(row?.since ?? activity.changes.get(slot.id)?.at)].filter(Boolean).join(' · '));
    if (!card) continue;
    const claim = card.querySelector('.join');
    const wasFocused = document.activeElement === claim;
    claim.hidden = Boolean(label);
    card.querySelector('.slot-help').hidden = Boolean(label);
    let mark = card.querySelector('.slot-mark');
    if (!label) {
      if (mark && document.activeElement === mark) claim.focus({preventScroll:true});
      mark?.remove();
      delete card.dataset.state;
      continue;
    }
    card.dataset.state = row?.state ?? 'accepted';
    if (!mark) { mark = el('span','slot-mark'); mark.tabIndex = 0; claim.before(mark); }
    mark.textContent = label;
    mark.title = label;
    if (wasFocused) mark.focus({preventScroll:true});
  }
  const tally = target.querySelector('.workshop .section-head .meta');
  if (tally) tally.textContent = board ? board.open + ' open' : '';
  return lines;
}

async function refreshBoard() {
  try { board = await readBoard(); } catch { board = null; }
}
function paintCounts(index) {
  for (const line of main.querySelectorAll('.count-line')) line.textContent = countLine(index.lessons, board);
  const tally = main.querySelector('.workshop .section-head .meta');
  if (tally) tally.textContent = board ? board.open + ' open' : '';
}

async function showReplay(index) {
  const panel = el('section','guide-activity'), heading = el('h1','','Collection replay');
  const world = el('div'), position = el('input'), speed = el('select'), status = el('p','meta');
  const controls = el('div','guide-controls'), play = button('Play', toggle);
  const clip = el('details'), video = el('video');
  video.controls = true;
  video.preload = 'none';
  video.poster = './shots/replay.jpg';
  video.src = './shots/replay.webm';
  clip.append(el('summary','','Watch the original field guide recap'), video);
  position.type = 'range';
  position.min = '0';
  position.setAttribute('aria-label','Replay position');
  speed.setAttribute('aria-label','Replay speed');
  for (const value of [1,4,16]) {
    const option = el('option','',value+'×'); option.value = value; speed.append(option);
  }
  controls.append(play, position, speed, link('Back to live', './'));
  panel.append(heading, controls, status, clip);
  main.replaceChildren(panel, world);
  play.disabled = position.disabled = true;
  status.textContent = 'Opening the collection history…';
  const [history, activity] = await Promise.all([readTimeline(), readActivity().catch(() => null), refreshBoard()]);
  const steps = replaySteps(index.lessons, history);
  let step = 0, timer, playing = false;
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  position.max = steps.length;
  position.disabled = play.disabled = !steps.length;
  function draw() {
    const active = new Map();
    for (const e of steps.slice(0,step)) active.set(e.id,e);
    const end = step === steps.length;
    const lessons = end ? index.lessons : index.lessons.filter(l => active.has(l.id));
    course(lessons, end ? index.open : [], world, !end);
    if (end) paintSlots(world, index.open, activity, !activity);
    // Open the ordinary lesson player from any point in the history.
    for (const a of world.querySelectorAll('a[href^="#"]')) a.href = './'+a.hash;
    const last = steps[step-1], total = lessons.length;
    const date = last?.at ? new Date(last.at).toLocaleDateString(undefined,{year:'numeric', month:'short', day:'numeric'}) :
      last ? 'Publication date unavailable' : 'Before the first lesson';
    status.textContent = date+' · '+total+(total === 1 ? ' lesson' : ' lessons')+(end ? ' · Published collection' : '');
    position.value = step;
    position.setAttribute('aria-valuetext', status.textContent);
  }
  function pause() {
    clearTimeout(timer);
    playing = false;
    play.textContent = 'Play';
  }
  function schedule() {
    clearTimeout(timer);
    timer = setTimeout(() => {
      step++;
      draw();
      if (step === steps.length) pause();
      else schedule();
    }, Math.min(250,40000/steps.length)/Number(speed.value));
  }
  function toggle() {
    if (playing) { pause(); return; }
    if (step === steps.length) { step = 0; draw(); }
    playing = true;
    play.textContent = 'Pause';
    schedule();
  }
  position.oninput = () => { pause(); step = Number(position.value); draw(); };
  speed.onchange = () => { if (playing) schedule(); };
  document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); });
  motion.addEventListener('change', () => { if (motion.matches) pause(); });
  window.addEventListener('pagehide', pause);
  draw();
  if (!motion.matches && !document.hidden && steps.length) toggle();
}

async function mount() {
  try {
    let index = await readIndex();
    const replaying = new URL(location.href).searchParams.get('replay') === '1';
    if (replaying && !location.hash) {
      await showReplay(index);
      return;
    }
    let previous, activity, offline = false;
    const strip = el('section', 'guide-activity'), summary = el('ul');
    const visitors = button('Show visitors'), count = el('span', 'meta');
    const controls = el('div', 'guide-controls');
    controls.append(link('Replay', '?replay=1'), visitors, count);
    summary.setAttribute('aria-live','polite');
    strip.setAttribute('aria-label','Happening now');
    strip.append(el('h2','','Happening now'), controls, summary);
    strip.id = 'happening-now';
    strip.tabIndex = -1;
    const jump = link('Activity', '#happening-now', 'guide-shortcut');
    jump.onclick = event => {
      if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      strip.focus();
    };
    themeButton.before(jump);
    const paintVisitors = guideVisitors(main, visitors, count);
    const arrivals = new Map();
    function paint() {
      const lines = paintSlots(main, index.open, activity, offline);
      const recent = [];
      for (const lesson of index.lessons) {
        const event = activity?.changes.get(lesson.id);
        const observed = arrivals.get(lesson.id);
        if (event?.kind !== 'accepted' && !observed) continue;
        const credit = 'Placed by ' + lesson.author;
        const at = event?.kind === 'accepted' ? event.at : observed;
        const age = relativeTime(at);
        recent.push({at, text:[lesson.title, credit, age].filter(Boolean).join(' · ')});
        const card = main.querySelector('.card[data-slot="'+lesson.id+'"]');
        if (card && !card.querySelector('.arrival')) {
          card.querySelector('.card-info').append(el('p','arrival',credit));
          if (observed) card.classList.add('arrived');
        }
      }
      recent.sort((a,b) => Date.parse(b.at) - Date.parse(a.at));
      lines.push(...recent.slice(0,5).map(entry => entry.text));
      if (!lines.length) lines.push(offline ? 'Showing the published collection.' : activity ? 'No lessons in progress.' : 'Checking for lesson activity…');
      if (Array.from(summary.children).map(li=>li.textContent).join('\n') !== lines.join('\n')) summary.replaceChildren(...lines.map(line => el('li','',line)));
    }
    function route() {
      const picked = index.lessons.find((l) => '#' + l.id === location.hash);
      document.title = (picked ? picked.title : 'An interactive algorithm field guide') + ' · Step Through';
      if (picked) { lessonView(picked); main.append(strip); paint(); }
      else {
        course(index.lessons, index.open);
        main.insertBefore(strip, main.querySelector('.workshop'));
        paint();
        const named = index.open.find(slot => '#' + slot.id === location.hash);
        if (named) main.querySelector('[data-slot="' + named.id + '"] :is(.join:not([hidden]), .slot-mark)')?.focus();
        else if (location.hash === '#happening-now') strip.focus();
        else if (previous) main.querySelector('[data-id="' + previous + '"]')?.focus();
      }
      paintVisitors();
      previous = picked?.id;
    }
    window.addEventListener('hashchange', route);
    route();
    refreshBoard().then(() => paintCounts(index));
    watchGuide(index, (next, state, isOffline) => {
      activity = state;
      offline = isOffline;
      const changed = index !== next;
      if (changed) {
        for (const id of arrivals.keys()) if (!next.lessons.some(l => l.id === id)) arrivals.delete(id);
        for (const l of next.lessons) if (!index.lessons.some(old => old.id === l.id)) arrivals.set(l.id, new Date().toISOString());
      }
      index = next;
      if (changed) refreshBoard().then(() => paintCounts(index));
      if (changed && (!previous || !index.lessons.some(l=>l.id===previous))) {
        const focused = document.activeElement;
        const id = focused.closest('[data-slot]')?.dataset.slot;
        const selector = focused.matches('summary') ? 'summary' : focused.matches('button') ? 'button' : 'a';
        route();
        if (id) main.querySelector('[data-slot="'+id+'"] '+selector)?.focus({preventScroll:true});
      } else paint();
    });
  } catch {
    const unavailable = el('section', 'state');
    unavailable.append(el('p', 'family', 'Step Through / Field guide'), el('h1', '', 'Course unavailable'), el('p', 'lead', 'The lesson index could not be loaded.'),
      button('Try again', () => location.reload()));
    main.replaceChildren(unavailable);
  }
}
mount();
