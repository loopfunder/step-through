import { families, run } from './algorithms.js';

const validSlot = id => typeof id === 'string' && /^a\d{3}$/.test(id);
const knownStates = new Set(['claimed', 'submitted', 'checked', 'agreeing']);
const desk = 'https://loopfunder.com/api/desk';

export function activityState(previous, page) {
  if (typeof page?.cursor !== 'string' || !Array.isArray(page.live) || !Array.isArray(page.events)) {
    throw Error('Invalid activity');
  }
  const live = new Map(), changes = new Map(previous?.changes);
  for (const row of page.live.slice(0, 200)) {
    if (!validSlot(row?.item_id) || !knownStates.has(row.state)) continue;
    const handle = typeof row.handle === 'string' && /^[~@]?[a-z\d][a-z\d-]{0,38}$/i.test(row.handle ?? '') ? row.handle : '';
    const label = row.state === 'claimed' ? 'Claimed' + (handle ? ' by ' + handle : '')
      : 'Being checked' + (handle ? ' · ' + handle : '');
    live.set(row.item_id, {state: row.state, since: row.since, label});
  }
  let seq = previous?.seq ?? -1;
  for (const event of page.events.slice(-200)) {
    if (!validSlot(event?.item_id) || !Number.isSafeInteger(event.seq) || event.seq <= seq) continue;
    seq = event.seq;
    if (event.kind === 'accepted' || event.kind === 'removed') {
      changes.set(event.item_id, {kind: event.kind, at: event.at, seq});
    }
  }
  return {live, changes, seq, cursor: page.cursor};
}

// A removed lesson never appears in the replay. A refilled slot arrives like any other lesson.
export function replaySteps(lessons, history) {
  const built = new Set(lessons.map(l => l.id)), dated = new Set(), steps = [];
  for (const [installation, row] of history.slice(0, 5000).entries()) {
    if (!validSlot(row?.item_id) || !Number.isFinite(Date.parse(row.accepted_at))) continue;
    const id = row.item_id;
    if (row.removed_at || !built.has(id) || dated.has(id)) continue;
    steps.push({id, installation, kind:'accepted', at:row.accepted_at});
    dated.add(id);
  }
  steps.sort((a,b) => Date.parse(a.at) - Date.parse(b.at) || a.id.localeCompare(b.id) || a.installation - b.installation);
  for (const id of [...built].sort()) {
    if (!dated.has(id)) steps.push({id, kind:'published', at:null});
  }
  return steps;
}

export function relativeTime(at) {
  const minutes = Math.floor(Math.max(0, Date.now() - Date.parse(at)) / 60000);
  if (!Number.isFinite(minutes)) return '';
  if (minutes === 0) return 'just now';
  if (minutes < 60) return minutes + ' min ago';
  if (minutes < 1440) return Math.floor(minutes / 60) + ' hr ago';
  const days = Math.floor(minutes / 1440);
  return days + (days === 1 ? ' day ago' : ' days ago');
}

async function json(url, signal) {
  const timeout = AbortSignal.timeout(8000);
  const response = await fetch(url, {credentials:'omit', cache:'no-cache',
    signal:signal ? AbortSignal.any([signal, timeout]) : timeout});
  if (!response.ok) throw Error('Unavailable');
  return response.json();
}

export async function readIndex(signal) {
  const index = await json('./lessons/index.json', signal);
  if (!Array.isArray(index?.lessons) || (index.open !== undefined && !Array.isArray(index.open))) throw Error('Invalid collection');
  const open = index.open ?? [];
  const ids = new Set();
  for (const row of [...index.lessons, ...open]) {
    if (!validSlot(row?.id) || ids.has(row.id) || !Object.hasOwn(families,row.algorithm) || typeof row.title !== 'string') {
      throw Error('Invalid lesson slot');
    }
    if (row.preview !== undefined && !['thumbs/'+row.id+'.svg','thumbs/slot-'+row.id+'.svg'].includes(row.preview)) {
      throw Error('Invalid lesson picture');
    }
    ids.add(row.id);
  }
  for (const lesson of index.lessons) {
    if (!Array.isArray(lesson.question?.answers) || typeof lesson.author !== 'string') throw Error('Incomplete lesson');
    run(lesson.algorithm, lesson.input);
  }
  for (const slot of open) {
    if (!Array.isArray(slot.needs) || !Number.isFinite(slot.effort?.minutes) || !slot.preview) throw Error('Incomplete slot');
  }
  return {lessons:index.lessons.sort((a,b) => Number(b.tier === 'showcase') - Number(a.tier === 'showcase')), open};
}

const count = value => Number.isSafeInteger(value) && value >= 0;

// Board numbers come only from the desk. Without them the line states built lessons only.
export async function readBoard(signal) {
  const data = await json(desk + '?action=board&project=step-through', signal);
  const open = data?.counters?.open, merged = data?.counters?.merged;
  if (!count(open) || !count(merged) || !Array.isArray(data.items)) throw Error('Invalid board');
  const tickets = new Set(data.items.map(item => item?.item_id).filter(validSlot));
  return {open, merged, total: tickets.size, tickets};
}

// Founding lessons are published lessons that are not desk tickets.
export function countLine(lessons, board) {
  const plural = n => n + (n === 1 ? ' lesson' : ' lessons');
  if (!board) return plural(lessons.length) + ' built';
  const founding = lessons.filter(l => !board.tickets.has(l.id)).length;
  return plural(founding + board.merged) + ' built: ' + founding + ' founding, ' + board.merged +
    ' by contributors · ' + board.open + ' open of ' + board.total + ' lesson slots';
}

export async function readActivity(state, signal) {
  const url = new URL(desk + '?action=activity&project=step-through');
  if (state?.cursor) url.searchParams.set('since', state.cursor);
  return activityState(state, await json(url, signal));
}

export async function readTimeline() {
  try {
    const data = await json(desk + '?action=timeline&project=step-through');
    if (data.project === 'step-through' && Array.isArray(data.items)) return data.items;
  } catch {}
  return [];
}

// The desk supplies transitions. Only the published index can add or remove a playable lesson.
export function watchGuide(initialIndex, update) {
  let index = initialIndex, state, request, timer, failures = 0, remainingReads = 0;
  let previousSeq = -1;
  function schedule(delay) {
    if (!document.hidden && failures < 3) timer = setTimeout(poll, delay);
  }
  async function poll() {
    if (document.hidden || failures >= 3 || request) return;
    const controller = new AbortController();
    request = controller;
    let offline = false;
    try {
      const next = await readActivity(state, controller.signal);
      if (controller.signal.aborted) return;
      state = next;
      failures = 0;
      if ([...state.changes.values()].some(e => e.seq > previousSeq)) remainingReads = 3;
      previousSeq = state.seq;
    } catch {
      if (controller.signal.aborted) return;
      failures++;
      offline = true;
    }
    const drift = () => [...(state?.changes ?? [])].some(([id,e]) =>
      index.lessons.some(l => l.id === id) !== (e.kind === 'accepted'));
    if (offline || (remainingReads > 0 && drift())) {
      remainingReads = Math.max(0, remainingReads - 1);
      try {
        const fresh = await readIndex(controller.signal);
        if (!controller.signal.aborted && JSON.stringify(fresh) !== JSON.stringify(index)) index = fresh;
      } catch { /* Keep the last playable collection. */ }
    }
    if (controller.signal.aborted) return;
    request = null;
    update(index, state, offline);
    schedule(15000 * 2 ** failures);
  }
  function stop() {
    clearTimeout(timer);
    request?.abort();
    request = null;
  }
  function visibility() { stop(); if (!document.hidden) poll(); }
  document.addEventListener('visibilitychange', visibility);
  poll();
  return () => { stop(); document.removeEventListener('visibilitychange', visibility); };
}
