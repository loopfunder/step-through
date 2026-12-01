import test from 'node:test';
import assert from 'node:assert/strict';

const { run } = await import('../src/algorithms.js');
const { checkOriginalLesson: checkLesson } = await import('../tools/desk-check/lesson.mjs');

// Probes taken from a tree of all search pivots, without following the query.
function probeTree(values, target) {
  const paths = new Map();
  function visit(slice, offset, path) {
    if (!slice.length) {
      paths.set('gap' + offset, path);
      return;
    }
    const mid = Math.floor((slice.length - 1) / 2);
    const probes = [...path, offset + mid];
    paths.set(slice[mid], probes);
    visit(slice.slice(0, mid), offset, probes);
    visit(slice.slice(mid + 1), offset + mid + 1, probes);
  }
  visit(values, 0, []);
  const hit = paths.has(target);
  const path = paths.get(target) ?? paths.get('gap' + values.filter((v) => v < target).length);
  const deepest = path.length === Math.max(...[...paths.values()].map((p) => p.length));
  return [path.at(-1), { 'deep-hit': Number(deepest && hit), 'deep-miss': Number(deepest && !hit) }];
}

function allPaths(edges, u, goal) {
  if (u === goal) return [0];
  return edges.filter(([a]) => a === u).flatMap(([, v, w = 1]) => allPaths(edges, v, goal).map((d) => d + w));
}

function oracle(algorithm, x) {
  if (algorithm === 'binary-search') return probeTree(x.values, x.target);
  if (algorithm === 'insertion-sort') {
    const inversions = x.values.map((v, i) => x.values.slice(0, i).filter((a) => a > v).length);
    return [inversions.at(-1), { shifts: inversions.reduce((a, b) => a + b, 0) }];
  }
  if (algorithm === 'bfs' || algorithm === 'dijkstra') {
    const lengths = allPaths(x.edges, x.start, x.goal);
    const best = Math.min(...lengths);
    if (algorithm === 'bfs') return [best, { routes: lengths.filter((v) => v === best).length }];
    return [best, { saving: x.edges.find(([u, v]) => u === x.start && v === x.goal)[2] - best }];
  }
  if (algorithm === 'union-find') {
    const labels = [...new Set(x.pairs.flat())];
    // Transitive closure of an undirected relation.
    const linked = labels.map((a) =>
      labels.map((b) => a === b || x.pairs.some((p) => p.includes(a) && p.includes(b)))
    );
    for (const k of labels.keys()) {
      for (const i of labels.keys()) {
        for (const j of labels.keys()) {
          linked[i][j] ||= linked[i][k] && linked[k][j];
        }
      }
    }
    const components = new Set(linked.map((row) => row.join())).size;
    const merges = labels.length - components;
    return [merges, { redundant: x.pairs.length - merges }];
  }
  // Search every subset for a largest pairwise-compatible schedule.
  let best = 0;
  for (let mask = 1; mask < 2 ** x.intervals.length; mask++) {
    const pick = x.intervals.filter((_, i) => mask & (1 << i));
    if (pick.every(([s, e], i) => pick.slice(i + 1).every(([a, b]) => e <= a || b <= s))) {
      best = Math.max(best, pick.length);
    }
  }
  return [best, { skips: x.intervals.length - best }];
}

let seed = 1987;
const draw = (n) => {
  seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
  return Math.floor(seed / 2 ** 32 * n);
};
function sample(algorithm) {
  const n = 4 + draw(4);
  if (algorithm === 'binary-search') {
    return { values: Array.from({ length: n }, (_, i) => 2 * i), target: draw(2 * n + 1) - 1 };
  }
  if (algorithm === 'insertion-sort') return { values: Array.from({ length: n }, () => draw(7)) };
  if (algorithm === 'interval-schedule') {
    const intervals = Array.from({ length: n }, (_, i) => [i, i + 1 + draw(5)]);
    return { intervals };
  }
  const labels = [...'ABCDEFG'].slice(0, n);
  const edges = [];
  for (let i = 0; i < n; i++) {
    for (let j = i + 1; j < n; j++) {
      if (j === i + 1 || (algorithm === 'dijkstra' && !i && j === n - 1) || draw(5) === 0) {
        edges.push(algorithm === 'dijkstra' ? [labels[i], labels[j], draw(10)] : [labels[i], labels[j]]);
      }
    }
  }
  if (algorithm === 'union-find' && edges.length < 4) edges.push(['A', 'D']);
  return algorithm === 'union-find'
    ? { pairs: edges.slice(0, 12) }
    : { start: labels[0], goal: labels.at(-1), edges };
}

for (
  const [algorithm, kind] of Object.entries({
    'binary-search': 'last-probe',
    'insertion-sort': 'last-shifts',
    bfs: 'hops',
    dijkstra: 'cost',
    'union-find': 'merges',
    'interval-schedule': 'selected',
  })
) {
  test(
    algorithm +
      ' agrees with an independent oracle on 384 cases and rejects wrong predictions and properties',
    () => {
      assert.equal(typeof run, 'function', 'reference runner is available');
      assert.equal(typeof checkLesson, 'function', 'content check is available');
      for (let i = 0; i < 384; i++) {
        const input = sample(algorithm);
        const [answer, metrics] = oracle(algorithm, input);
        const result = run(algorithm, input);
        assert.equal(result.answer, answer, JSON.stringify(input));
        assert.deepEqual(result.metrics, metrics);
        const size = input.values?.length ?? input.pairs?.length ?? input.intervals?.length ??
          new Set(input.edges.flatMap(([u, v]) => [u, v])).size;
        assert.equal(result.size, size);
        const [property, target] = Object.entries(metrics).sort((a, b) => b[1] - a[1])[0];
        const spec = { algorithm, property, target, size };
        const options = [
          answer,
          ...Array.from({ length: 4 }, (_, i) => i).filter((v) => v !== answer).slice(0, 3),
        ];
        const doc = {
          id: 'a004',
          title: 'Consider the next move',
          statement: 'The order of these choices changes the working state.',
          algorithm,
          input,
          question: { kind, answers: options, correct: 0 },
        };
        const check = (obj, s) => checkLesson(JSON.stringify(obj), 'a004', s);
        // Zero events do not meet our lesson threshold. The raw oracle above still checks those traces.
        if (target < 1) continue;
        assert.doesNotThrow(() => check(doc, spec), JSON.stringify(doc));
        assert.throws(() => check({ ...doc, question: { ...doc.question, correct: 1 } }, spec), /answer/i);
        assert.throws(() => check(doc, { ...spec, target: target + 1 }));
      }
    },
  );
}

// Independent isomorphism oracle: find a bijection mapping one instance
// directly onto the other. It never computes a canonical representative.
import { fingerprint } from '../tools/desk-check/lib/fingerprint.mjs';
function equivalent(a, left, right) {
  const union = a === 'union-find', edges = union ? 'pairs' : 'edges';
  const names = (x) => [...new Set(x[edges].flatMap(([u, v]) => [u, v]))];
  const src = names(left), dst = names(right);
  if (src.length !== dst.length || left[edges].length !== right[edges].length) return false;
  const map = new Map();
  function search(i, unused) {
    if (i === src.length) {
      const rows = left[edges].map(([u, v, w]) => [map.get(u), map.get(v), w]);
      if (union) return rows.every(([u, v], j) => right.pairs[j].includes(u) && right.pairs[j].includes(v));
      const leftTotal = left.edges.reduce((s, e) => s + (e[2] ?? 0), 0);
      const rightTotal = right.edges.reduce((s, e) => s + (e[2] ?? 0), 0);
      if ((leftTotal === 0) !== (rightTotal === 0)) return false;
      return rows.every(([u, v, w]) =>
        right.edges.some(([p, q, c]) =>
          p === u && q === v &&
          (a === 'bfs' || w * rightTotal === c * leftTotal)
        )
      );
    }
    for (const n of unused) {
      if (
        !union &&
        ((src[i] === left.start) !== (n === right.start) || (src[i] === left.goal) !== (n === right.goal))
      ) continue;
      map.set(src[i], n);
      if (search(i + 1, unused.filter((v) => v !== n))) return true;
    }
    return false;
  }
  return search(0, dst);
}
for (const a of ['bfs', 'dijkstra', 'union-find']) {
  test(a + ' exact copy judgement matches direct bijection search on 360 pairs', () => {
    let same = 0, different = 0;
    for (let i = 0; i < 360; i++) {
      const x = sample(a), field = a === 'union-find' ? 'pairs' : 'edges';
      let y;
      if (i % 3 === 0) y = sample(a);
      else {
        const rename = (v) => 'ZYXWVUT'[v.charCodeAt(0) - 65];
        const rows = x[field].map(([u, v, ...rest]) => [rename(u), rename(v), ...rest]);
        if (a === 'union-find') {
          for (const p of rows) if (draw(2)) p.reverse();
          if (i % 3 === 2) rows.reverse();
          y = { pairs: rows };
        } else {
          if (i % 3 === 1 && a === 'dijkstra') { for (const e of rows) e[2] *= 2; }
          if (i % 3 === 2 && a === 'dijkstra') rows[0][2]++;
          y = { start: rename(x.start), goal: rename(x.goal), edges: rows.reverse() };
        }
      }
      const expected = equivalent(a, x, y);
      if (expected) same++;
      else different++;
      assert.equal(fingerprint(a, x) === fingerprint(a, y), expected, JSON.stringify({ a, x, y }));
    }
    assert.ok(same >= 120 && different >= 40);
  });
}
