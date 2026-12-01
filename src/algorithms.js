// This module is shared by the browser and the trusted checker. Each runner receives
// validated data. Collection sizes below bound every pass, sort and trace snapshot.
export const families = {
  'binary-search': {
    name: 'Binary search',
    kind: 'last-probe',
    prompt: 'Which index is probed last? Count from zero.',
    properties: ['deep-hit', 'deep-miss'],
  },
  'insertion-sort': {
    name: 'Insertion sort',
    kind: 'last-shifts',
    prompt: 'How many values shift right while inserting the last key?',
    properties: ['shifts'],
  },
  bfs: {
    name: 'Breadth-first search',
    kind: 'hops',
    prompt: 'How many edges are in a shortest route from start to goal?',
    properties: ['routes'],
  },
  dijkstra: {
    name: 'Dijkstra’s shortest path',
    kind: 'cost',
    prompt: 'What is the cheapest total cost from start to goal?',
    properties: ['saving'],
  },
  'union-find': {
    name: 'Union-find',
    kind: 'merges',
    prompt: 'How many pairs actually merge two different groups?',
    properties: ['redundant'],
  },
  'interval-schedule': {
    name: 'Interval scheduling',
    kind: 'selected',
    prompt: 'How many intervals does the earliest-finish schedule select?',
    properties: ['skips'],
  },
};
export function need(ok, message) {
  if (!ok) throw new Error(message);
}
export function fields(value, keys, where) {
  need(
    value && typeof value === 'object' && !Array.isArray(value) &&
      Object.keys(value).length === keys.length && keys.every((k) => Object.hasOwn(value, k)),
    where + ' must contain exactly ' + keys.join(', '),
  );
}
export const integer = (n, lo, hi) => Number.isSafeInteger(n) && n >= lo && n <= hi;
const label = (s) => typeof s === 'string' && s.length === 1 && s >= 'A' && s <= 'Z';
function list(value, min, max, name) {
  need(
    Array.isArray(value) && value.length >= min && value.length <= max,
    name + ' needs ' + min + ' to ' + max + ' entries (too large to verify above this limit)',
  );
}
function validate(algorithm, input) {
  need(
    typeof algorithm === 'string' && Object.hasOwn(families, algorithm),
    'choose one of the six listed algorithms',
  );
  if (algorithm === 'binary-search' || algorithm === 'insertion-sort') {
    const search = algorithm === 'binary-search';
    fields(input, search ? ['values', 'target'] : ['values'], 'input');
    list(input.values, 4, 12, 'values');
    need(input.values.every((v) => integer(v, -99, 99)), 'values must be integers from -99 to 99');
    if (search) {
      need(integer(input.target, -99, 99), 'target must be an integer from -99 to 99');
      need(
        input.values.every((v, i, a) => !i || a[i - 1] < v),
        'binary search values must be strictly increasing',
      );
    }
    return input.values.length;
  }
  if (algorithm === 'interval-schedule') {
    fields(input, ['intervals'], 'input');
    list(input.intervals, 4, 12, 'intervals');
    for (const p of input.intervals) {
      need(
        Array.isArray(p) && p.length === 2 && p.every((t) => integer(t, 0, 99)) && p[0] < p[1],
        'each interval needs [start,end] with 0 <= start < end <= 99',
      );
    }
    need(
      new Set(input.intervals.map((p) => p.join())).size === input.intervals.length,
      'remove repeated intervals',
    );
    return input.intervals.length;
  }
  const union = algorithm === 'union-find', weighted = algorithm === 'dijkstra';
  fields(input, union ? ['pairs'] : ['start', 'goal', 'edges'], 'input');
  const edges = union ? input.pairs : input.edges;
  list(edges, union ? 4 : 2, union ? 12 : 21, union ? 'pairs' : 'edges');
  const names = new Set(), seen = new Set();
  for (const edge of edges) {
    need(
      Array.isArray(edge) && edge.length === (weighted ? 3 : 2),
      'use the required edge or pair tuple length',
    );
    const [u, v, w] = edge;
    need(label(u) && label(v) && u !== v, 'endpoints must be distinct single uppercase letters');
    if (weighted) need(integer(w, 0, 30), 'edge costs must be integers from 0 to 30');
    const key = union ? [u, v].sort().join('') : u + v;
    need(!seen.has(key), 'remove the repeated pair or parallel edge');
    seen.add(key);
    names.add(u);
    names.add(v);
  }
  need(names.size >= 3 && names.size <= 7, 'use 3 to 7 different vertices (too large to verify above seven)');
  if (union) return edges.length;
  need(
    names.has(input.start) && names.has(input.goal) && input.start !== input.goal,
    'start and goal must be distinct vertices in the edges',
  );
  // A single source and sink in a DAG ensure every vertex lies on a start-goal path.
  const remaining = new Set(names);
  const indegree = Object.fromEntries([...names].map((v) => [v, edges.filter((e) => e[1] === v).length]));
  need(
    [...names].every((v) =>
      (indegree[v] === 0) === (v === input.start) &&
      edges.some((e) => e[0] === v) === (v !== input.goal)
    ),
    'every vertex must lie on a route from start to goal',
  );
  for (let i = 0; i < names.size; i++) {
    const u = [...remaining].find((v) => indegree[v] === 0);
    need(u, 'remove directed cycles');
    remaining.delete(u);
    for (const [a, b] of edges) if (a === u) indegree[b]--;
  }
  if (weighted) need(seen.has(input.start + input.goal), 'include a direct edge from start to goal');
  return names.size;
}

function search({ values, target }, step) {
  let lo = 0, hi = values.length - 1, probes = 0, mid, hit = false;
  while (lo <= hi) { // each probe removes at least one of at most twelve candidates
    mid = Math.floor((lo + hi) / 2);
    probes++;
    hit = values[mid] === target;
    const window = '[' + lo + ', ' + hi + ']';
    let decision = 'Found the target.';
    if (!hit) {
      if (values[mid] < target) {
        lo = mid + 1;
        decision = 'Keep the right half.';
      } else {
        hi = mid - 1;
        decision = 'Keep the left half.';
      }
      if (lo > hi) decision = 'The window is empty. The target is absent.';
    }
    step('Probe index ' + mid + ' in ' + window + '. ' + decision, values, [mid]);
    if (hit) break;
  }
  const deep = probes === Math.floor(Math.log2(values.length)) + 1;
  return { answer: mid, metrics: { 'deep-hit': Number(deep && hit), 'deep-miss': Number(deep && !hit) } };
}
function insertion({ values }, step) {
  const row = [...values];
  let shifts = 0, last = 0;
  for (let i = 1; i < row.length; i++) {
    let j = i;
    const key = row[i];
    last = 0;
    step('Lift ' + key + ' from index ' + i + '.', row.map((v, k) => k === i ? '·' : v), [i]);
    while (j > 0 && row[j - 1] > key) {
      row[j] = row[j - 1];
      j--;
      last++;
      shifts++;
      step('Shift ' + row[j] + ' one place right. Hold ' + key + '.', row.map((v, k) => k === j ? '·' : v), [
        j + 1,
      ]);
    }
    row[j] = key;
    step('Place ' + key + ' at index ' + j + '.', row, [j]);
  }
  return { answer: last, metrics: { shifts } };
}
function routes({ edges, start, goal }, weighted, step) {
  const nodes = [...new Set(edges.flatMap(([a, b]) => [a, b]))].sort();
  const distances = new Map(nodes.map((v) => [v, Infinity])), ways = new Map(nodes.map((v) => [v, 0]));
  distances.set(start, 0);
  ways.set(start, 1);
  const pending = [start], done = new Set();
  const snapshot = (message, v) =>
    step(message, nodes.map((n) => n + ' ' + (distances.get(n) === Infinity ? '∞' : distances.get(n))), [
      nodes.indexOf(v),
    ]);
  // Each vertex enters pending once. BFS uses FIFO, weighted search extracts minimum.
  while (pending.length) {
    if (weighted) {
      pending.sort((a, b) => distances.get(a) - distances.get(b) || a.charCodeAt(0) - b.charCodeAt(0));
    }
    const u = pending.shift();
    done.add(u);
    snapshot((weighted ? 'Settle ' : 'Dequeue ') + u + ' at distance ' + distances.get(u) + '.', u);
    if (u === goal) break;
    for (const [a, v, w = 1] of [...edges].sort((e, f) => e[1].charCodeAt(0) - f[1].charCodeAt(0))) {
      if (a !== u) continue;
      const cost = distances.get(u) + w;
      let description = 'Keep the previous distance.';
      if (cost < distances.get(v)) {
        distances.set(v, cost);
        ways.set(v, ways.get(u));
        if (!done.has(v) && !pending.includes(v)) pending.push(v);
        description = 'Record distance ' + cost + '.';
      } else if (!weighted && cost === distances.get(v)) {
        ways.set(v, ways.get(v) + ways.get(u));
        description = 'Count another shortest approach (' + ways.get(v) + ' routes).';
      }
      snapshot('Examine ' + u + ' → ' + v + '. ' + description, v);
    }
  }
  const answer = distances.get(goal);
  const metrics = weighted
    ? { saving: edges.find(([a, b]) => a === start && b === goal)[2] - answer }
    : { routes: ways.get(goal) };
  return { answer, metrics };
}
function unite({ pairs }, step) {
  const nodes = [...new Set(pairs.flat())].sort(), parent = new Map(nodes.map((v) => [v, v]));
  function root(v) {
    for (let i = 0; i < nodes.length; i++) {
      if (parent.get(v) === v) return v;
      v = parent.get(v);
    }
    throw new Error('too large to verify union forest');
  }
  let redundant = 0;
  for (const [a, b] of pairs) {
    const x = root(a), y = root(b);
    if (x === y) redundant++;
    else parent.set(y, x);
    const groups = nodes.filter((v) => root(v) === v).map((r) =>
      nodes.filter((v) => root(v) === r).join(' ')
    );
    step(a + ' + ' + b + (x === y ? ' already share a group.' : ' join two groups.'), groups, [
      groups.findIndex((g) => g.includes(a)),
    ]);
  }
  return { answer: pairs.length - redundant, metrics: { redundant } };
}
function schedule({ intervals }, step) {
  const sorted = [...intervals].sort(([a, b], [c, d]) => b - d || a - c);
  let end = -1, selected = 0;
  const status = sorted.map(([a, b]) => '[' + a + ', ' + b + ')');
  for (const [i, [a, b]] of sorted.entries()) {
    const fits = a >= end;
    if (fits) {
      end = b;
      selected++;
    }
    const description = (fits ? 'Select ' : 'Skip ') + status[i] +
      (fits ? '. Free again at ' + end + '.' : '. It starts before ' + end + '.');
    status[i] += fits ? ' ✓' : ' ×';
    step(description, status, [i]);
  }
  return { answer: selected, metrics: { skips: intervals.length - selected } };
}
export function run(algorithm, input) {
  const size = validate(algorithm, input), trace = [];
  function step(move, cells, active) {
    need(trace.length < 100, 'trace too large to verify');
    trace.push({ move, cells: cells.map(String), active });
  }
  let result;
  switch (algorithm) {
    case 'binary-search':
      result = search(input, step);
      break;
    case 'insertion-sort':
      result = insertion(input, step);
      break;
    case 'bfs':
    case 'dijkstra':
      result = routes(input, algorithm === 'dijkstra', step);
      break;
    case 'union-find':
      result = unite(input, step);
      break;
    case 'interval-schedule':
      result = schedule(input, step);
      break;
  }
  return { ...result, size, trace };
}
